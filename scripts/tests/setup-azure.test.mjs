import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  cp,
  chmod,
  rm,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const execute = promisify(execFile);
test("setup resumes partial provisioning and repeats without duplicate grants or global registration waits", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pint-setup-"));
  const config = JSON.parse(
    await readFile(new URL("../../infra/config.json", import.meta.url), "utf8"),
  );
  const scope = `/subscriptions/${config.subscriptionId}`;
  const dev = {
    displayName: "pint-github-dev",
    id: "dev-object",
    appId: "dev-client",
  };
  const fixture = join(dir, "state.json");
  try {
    await mkdir(join(dir, "bin"));
    await mkdir(join(dir, "infra"));
    await writeFile(join(dir, "infra/config.json"), JSON.stringify(config));
    await cp(
      new URL("./fixtures/azure-cli.mjs", import.meta.url),
      join(dir, "bin/az"),
    );
    await chmod(join(dir, "bin/az"), 0o755);
    await writeFile(
      fixture,
      JSON.stringify({
        calls: [],
        providers: [
          { namespace: "Microsoft.App", registrationState: "NotRegistered" },
          ...[
            "Microsoft.Web",
            "Microsoft.Storage",
            "Microsoft.DocumentDB",
            "Microsoft.Network",
            "Microsoft.ManagedIdentity",
            "Microsoft.OperationalInsights",
            "microsoft.insights",
          ].map((namespace) => ({
            namespace,
            registrationState: "Registered",
          })),
        ],
        role: {
          id: `${scope}/providers/Microsoft.Authorization/roleDefinitions/deployment-role`,
        },
        apps: [dev],
        principals: [{ id: "dev-principal", appId: dev.appId }],
        credentials: {
          [dev.id]: [
            {
              name: "github-environment",
              subject: "repo:OX-LawCS-A-2026/pint:environment:dev",
            },
          ],
        },
        assignments: [
          {
            principalId: "dev-principal",
            scope,
            roleDefinitionId: `${scope}/providers/Microsoft.Authorization/roleDefinitions/deployment-role`,
          },
        ],
      }),
    );
    const options = {
      cwd: dir,
      env: {
        ...process.env,
        PATH: `${join(dir, "bin")}:${process.env.PATH}`,
        PINT_SETUP_FIXTURE: fixture,
      },
      timeout: 30_000,
    };
    const script = resolve("scripts/setup-azure.mjs");
    const first = await execute(process.execPath, [script], options);
    assert.match(first.stdout, /\[setup\] az role assignment list/);
    assert.match(first.stdout, /microsoft\.insights|Microsoft\.Insights/);
    const once = JSON.parse(await readFile(fixture, "utf8"));
    assert.equal(once.assignments.length, 14);
    assert.equal(once.apps.length, 3);
    assert.equal(once.principals.length, 3);
    assert.equal(
      once.calls.filter(
        (args) => args[0] === "provider" && args[1] === "register",
      ).length,
      1,
    );
    const grants = once.calls.filter(
      (args) => args.slice(0, 3).join(" ") === "role assignment create",
    ).length;
    await execute(process.execPath, [script], options);
    const twice = JSON.parse(await readFile(fixture, "utf8"));
    assert.equal(
      twice.calls.filter(
        (args) => args.slice(0, 3).join(" ") === "role assignment create",
      ).length,
      grants,
    );
    assert.equal(
      twice.calls.filter(
        (args) => args[0] === "provider" && args[1] === "register",
      ).length,
      1,
    );
    assert.equal(twice.assignments.length, 14);
    assert.equal(twice.apps.length, 3);
    assert.ok(
      JSON.parse(
        await readFile(join(dir, ".local/deployment-identities.json"), "utf8"),
      ).prod.clientId,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
