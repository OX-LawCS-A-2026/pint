import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { smokeRequest } from "./smoke-http.mjs";
export async function persistenceRoundTrip(
  origin,
  headers = {},
  { startupGraceMs = 0 } = {},
) {
  const key = `smoke-${crypto.randomUUID()}`;
  let noteId;
  const cleanup = new Set();
  const deadline = Date.now() + startupGraceMs;
  async function call(path, init = {}, expected = 200) {
    const response = await smokeRequest(
      `${origin}${path}`,
      {
        ...init,
        headers: { ...headers, ...init.headers },
      },
      { deadline },
    );
    assert.equal(
      response.status,
      expected,
      `${init.method ?? "GET"} ${path}: expected HTTP ${expected}, got ${response.status}; content-type=${response.headers.get("content-type") ?? "<none>"}; cf-ray=${response.headers.get("cf-ray") ?? "<none>"}; body=${(await response.clone().text()) || "<empty>"}`,
    );
    return response;
  }
  const errors = [];
  try {
    assert.equal((await (await call("/api/health")).json()).status, "ok");
    const note = await (
      await call(
        "/api/notes",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: key }),
        },
        201,
      )
    ).json();
    noteId = note.id;
    cleanup.add(`/api/notes/${noteId}`);
    assert.deepEqual(await (await call(`/api/notes/${noteId}`)).json(), note);
    const updatedText = `${key}-updated`;
    const updated = await (
      await call(`/api/notes/${noteId}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: updatedText }),
      })
    ).json();
    assert.equal(updated.text, updatedText);
    assert.equal(updated.createdAt, note.createdAt);
    assert.equal(
      (await (await call(`/api/notes/${noteId}`)).json()).text,
      updatedText,
    );
    const preferencePath = `/api/preferences/${key}/setting`;
    const otherPartitionPath = `/api/preferences/${key}-other/setting`;
    cleanup.add(preferencePath);
    await call(preferencePath, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value: key }),
    });
    cleanup.add(otherPartitionPath);
    await call(otherPartitionPath, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value: "other partition" }),
    });
    assert.deepEqual(await (await call(preferencePath)).json(), {
      partitionKey: key,
      rowKey: "setting",
      value: key,
    });
    assert.equal(
      (await (await call(otherPartitionPath)).json()).value,
      "other partition",
    );
    await call(preferencePath, { method: "DELETE" }, 204);
    await call(preferencePath, {}, 404);
    assert.equal(
      (await (await call(otherPartitionPath)).json()).value,
      "other partition",
    );
    cleanup.add(`/api/objects/${key}`);
    await call(
      `/api/objects/${key}`,
      { method: "PUT", body: key, headers: { "content-type": "text/plain" } },
      204,
    );
    assert.equal(await (await call(`/api/objects/${key}`)).text(), key);
    await call(
      "/api/notes",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      },
      400,
    );
    const missing = await call(`/api/notes/${key}`, {}, 404);
    assert.equal((await missing.json()).error.code, "not_found");
  } catch (error) {
    errors.push(error);
  }
  {
    const paths = [...cleanup];
    const results = await Promise.allSettled(
      paths.map((path) => call(path, { method: "DELETE" }, 204)),
    );
    const failures = results.filter((result) => result.status === "rejected");
    errors.push(...failures.map((result) => result.reason));
  }
  if (errors.length)
    throw new AggregateError(errors, "Persistence smoke or cleanup failed.");
}
export async function smoke(origin, apiOrigin) {
  const page = await fetch(origin, { signal: AbortSignal.timeout(60_000) });
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-type") ?? "", /text\/html/);
  const html = await page.text();
  assert.match(html, /<div id="root"><\/div>/);
  const asset = html.match(/src="([^"]+\.js)"/)?.[1];
  assert.ok(asset, "Frontend JavaScript asset missing.");
  assert.equal((await fetch(new URL(asset, origin))).status, 200);
  // Allow a bounded startup window after deployment without replaying an
  // entire write sequence or accepting application-level errors.
  await persistenceRoundTrip(origin, {}, { startupGraceMs: 120_000 });
  if (apiOrigin) {
    const response = await fetch(`${apiOrigin}/api/health`);
    assert.equal(
      response.status,
      401,
      "Azure origin must require a Function key.",
    );
  }
  console.log(
    "Smoke passed: assets, proxy, health, all persistence stores, cleanup, and origin authentication.",
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const origin = process.env.SMOKE_ORIGIN;
  if (!origin) throw new Error("Set SMOKE_ORIGIN to the deployed Worker URL.");
  await smoke(origin.replace(/\/$/, ""), process.env.API_ORIGIN);
}
