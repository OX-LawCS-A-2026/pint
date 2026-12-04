import { test } from "node:test";
import assert from "node:assert/strict";
import { smokeRequest } from "../smoke-http.mjs";
import { persistenceRoundTrip } from "../smoke.mjs";

test("retries an empty startup 404, then returns the actual API response", async (t) => {
  const responses = [
    new Response(null, { status: 404 }),
    Response.json({ id: "note" }, { status: 201 }),
  ];
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    responses.shift(),
  );
  let now = 0;
  const logs = [];
  const response = await smokeRequest(
    "https://example.test/api/notes",
    { method: "POST", body: '{"text":"test"}' },
    {
      deadline: 10_000,
      now: () => now,
      wait: async (ms) => {
        now += ms;
      },
      log: (message) => logs.push(message),
    },
  );
  assert.equal(response.status, 201);
  assert.equal(fetch.mock.calls.length, 2);
  assert.equal(logs.length, 1);
});

for (const [status, body] of [
  [404, '{"error":{"code":"not_found"}}'],
  [401, ""],
  [403, ""],
  [500, ""],
]) {
  test(`does not retry a permanent/application ${status} response`, async (t) => {
    const response = new Response(body, { status });
    const fetch = t.mock.method(globalThis, "fetch", async () => response);
    assert.equal(
      await smokeRequest(
        "https://example.test/api/notes",
        {},
        { deadline: Date.now() + 10_000 },
      ),
      response,
    );
    assert.equal(fetch.mock.calls.length, 1);
  });
}

test("stops retrying empty 404s at the shared startup deadline", async (t) => {
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 404 }),
  );
  let now = 0;
  const response = await smokeRequest(
    "https://example.test/api/notes",
    {},
    {
      deadline: 3000,
      now: () => now,
      wait: async (ms) => {
        now += ms;
      },
      log: () => {},
    },
  );
  assert.equal(response.status, 404);
  assert.equal(now, 3000);
  assert.equal(fetch.mock.calls.length, 3);
});

test("a failed create is reported with diagnostics and does not clean up untouched stores", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    requests.push({ url, method: init.method ?? "GET" });
    return url.endsWith("/health")
      ? Response.json({ status: "ok" })
      : new Response(null, { status: 404, headers: { "cf-ray": "test-ray" } });
  });
  await assert.rejects(
    persistenceRoundTrip("https://example.test"),
    (error) => {
      assert.equal(error.errors.length, 1);
      assert.match(error.errors[0].message, /POST \/api\/notes.*body=<empty>/);
      assert.match(error.errors[0].message, /cf-ray=test-ray/);
      return true;
    },
  );
  assert.deepEqual(
    requests.map((request) => request.method),
    ["GET", "POST"],
  );
});

test("cleans up an attempted preference write and the created note on later failure", async (t) => {
  const requests = [];
  let note;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const path = new URL(url).pathname;
    const method = init.method ?? "GET";
    requests.push({ path, method });
    if (method === "DELETE") return new Response(null, { status: 204 });
    if (path === "/api/health") return Response.json({ status: "ok" });
    if (path === "/api/notes" && method === "POST") {
      note = { id: "created-note", text: JSON.parse(init.body).text };
      return Response.json(note, { status: 201 });
    }
    if (path === "/api/notes/created-note") {
      if (method === "PUT") note.text = JSON.parse(init.body).text;
      return Response.json(note);
    }
    return Response.json(
      { error: { code: "internal_error" } },
      { status: 500 },
    );
  });
  await assert.rejects(
    persistenceRoundTrip("https://example.test"),
    /Persistence smoke or cleanup failed/,
  );
  const deleted = requests
    .filter((request) => request.method === "DELETE")
    .map((request) => request.path);
  assert.equal(deleted.length, 2);
  assert.ok(deleted.includes("/api/notes/created-note"));
  assert.ok(deleted.some((path) => path.startsWith("/api/preferences/smoke-")));
  assert.ok(
    !requests.some((request) => request.path.startsWith("/api/objects/")),
  );
});
