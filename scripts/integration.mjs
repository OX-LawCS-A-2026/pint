import assert from "node:assert/strict";
import { setup, localValues } from "./local-setup.mjs";
import { run, start, ready } from "./process.mjs";
import { persistenceRoundTrip } from "./smoke.mjs";
await setup();
await run("docker", ["compose", "up", "-d"]);
await ready("http://127.0.0.1:8080/ready", undefined, 180_000);
await run("npm", ["run", "build", "-w", "@pint/contracts"]);
await run("npm", ["run", "build", "-w", "@pint/api"]);
const child = start("func", ["start", "--port", "7072"], {
  cwd: "apps/api",
  env: { ...process.env, ...localValues },
});
try {
  await ready("http://127.0.0.1:7072/api/health", child);
  // Exercise native Azure route selection, including the JSON fallback.
  for (const [path, method, status] of [
    ["health", "PATCH", 405],
    ["notes", "PATCH", 405],
    ["data/markets", "POST", 405],
    ["core", "POST", 405],
    ["capabilities/unknown/run", "POST", 404],
    ["does-not-exist", "GET", 404],
  ]) {
    const response = await fetch(`http://127.0.0.1:7072/api/${path}`, {
      method,
    });
    assert.equal(response.status, status, `${method} ${path}`);
    assert.equal(
      (await response.json()).error.code,
      status === 405 ? "method_not_allowed" : "not_found",
    );
    if (status === 405) assert.ok(response.headers.get("allow"));
  }
  await persistenceRoundTrip("http://127.0.0.1:7072");
  async function json(path, init) {
    const response = await fetch(`http://127.0.0.1:7072/api/${path}`, init);
    assert.equal(
      response.status,
      200,
      `${path}: expected 200, got ${response.status}`,
    );
    return response.json();
  }
  const markets = await json("data/markets?source=kalshi");
  assert.equal(markets.length, 1);
  assert.equal(markets[0].provenance, "synthetic");
  assert.equal((await json(`data/markets/${markets[0].id}`)).id, markets[0].id);
  assert.equal((await json("data/sources")).length, 2);
  const modules = await json("legal-modules");
  assert.equal(
    (await json(`legal-modules/${modules[0].id}`)).status,
    "placeholder",
  );
  const capabilities = await json("capabilities");
  assert.equal(capabilities.length, 4);
  assert.equal(
    capabilities.find((capability) => capability.id === "storage-examples")
      .status,
    "persistence",
  );
  for (const capability of capabilities.filter(
    (entry) => entry.status === "mock",
  )) {
    const result = await json(`capabilities/${capability.id}/run`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        [capability.input.field]: capability.input.example,
      }),
    });
    assert.equal(result.status, "mock");
    assert.equal(result.provenance, "synthetic");
  }
  assert.equal((await json("core")).status, "not_implemented");
  assert.equal((await json("persistence")).resources.length, 3);
  console.log(
    "Backend HTTP integration passed: persistence CRUD, fixtures, registry, mocks, and Core discovery.",
  );
} finally {
  child.kill("SIGTERM");
}
