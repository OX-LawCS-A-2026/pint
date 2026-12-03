import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
export async function persistenceRoundTrip(origin, headers = {}) {
  const key = `smoke-${crypto.randomUUID()}`;
  let noteId;
  async function call(path, init = {}, expected = 200) {
    const response = await fetch(`${origin}${path}`, {
      ...init,
      headers: { ...headers, ...init.headers },
      signal: AbortSignal.timeout(60_000),
    });
    assert.equal(
      response.status,
      expected,
      `${init.method ?? "GET"} ${path}: ${await response.clone().text()}`,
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
    assert.equal((await (await call(`/api/notes/${noteId}`)).json()).text, key);
    await call(`/api/preferences/${key}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value: key }),
    });
    assert.equal(
      (await (await call(`/api/preferences/${key}`)).json()).value,
      key,
    );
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
    await call(`/api/notes/${key}`, {}, 404);
  } catch (error) {
    errors.push(error);
  }
  {
    const paths = [
      `/api/preferences/${key}`,
      `/api/objects/${key}`,
      ...(noteId ? [`/api/notes/${noteId}`] : []),
    ];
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
  await persistenceRoundTrip(origin);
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
