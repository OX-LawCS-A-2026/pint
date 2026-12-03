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
              id: "dev-credential",
              issuer: "https://token.actions.githubusercontent.com",
              audiences: ["api://AzureADTokenExchange"],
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
    assert.ok(
      once.calls.some(
        (args) =>
          args.slice(0, 3).join(" ") === "deployment group create" &&
          args.includes("infra/bootstrap-roles.bicep"),
      ),
    );
    for (const environment of ["dev", "prod", "shared"]) {
      const app = once.apps.find(
        (app) => app.displayName === `pint-github-${environment}`,
      );
      const credential = once.credentials[app.id][0];
      assert.equal(
        credential.subject,
        `repo:OX-LawCS-A-2026@364501678/pint@1482431642:environment:${environment}`,
      );
      assert.equal(once.credentials[app.id].length, 1);
    }
    const federationWrites = once.calls.filter(
      (args) =>
        args.slice(0, 3).join(" ") === "ad app federated-credential" &&
        ["create", "update"].includes(args[3]),
    ).length;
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
    assert.equal(
      twice.calls.filter(
        (args) =>
          args.slice(0, 3).join(" ") === "ad app federated-credential" &&
          ["create", "update"].includes(args[3]),
      ).length,
      federationWrites,
    );
    assert.ok(
      JSON.parse(
        await readFile(join(dir, ".local/deployment-identities.json"), "utf8"),
      ).prod.clientId,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

async function withFederationFixture(check) {
  const dir = await mkdtemp(join(tmpdir(), "pint-federation-"));
  try {
    await mkdir(join(dir, "bin"));
    await mkdir(join(dir, "infra"));
    await cp(
      new URL("../../infra/config.json", import.meta.url),
      join(dir, "infra/config.json"),
    );
    await cp(
      new URL("./fixtures/azure-cli.mjs", import.meta.url),
      join(dir, "bin/az"),
    );
    await chmod(join(dir, "bin/az"), 0o755);
    const environments = ["dev", "prod", "shared"];
    const initial = {
      calls: [],
      apps: environments.map((environment) => ({
        displayName: `pint-github-${environment}`,
        id: `${environment}-object`,
        appId: `${environment}-client`,
      })),
      principals: environments.map((environment) => ({
        id: `${environment}-principal`,
        appId: `${environment}-client`,
      })),
      credentials: Object.fromEntries(
        environments.map((environment) => [
          `${environment}-object`,
          [
            {
              id: `${environment}-credential`,
              name: "github-environment",
              issuer: "https://token.actions.githubusercontent.com",
              audiences: ["api://AzureADTokenExchange"],
              subject: `repo:OX-LawCS-A-2026/pint:environment:${environment}`,
            },
          ],
        ]),
      ),
      assignments: [{ id: "keep-existing-grants" }],
    };
    const path = join(dir, "state.json");
    await writeFile(path, JSON.stringify(initial));
    const run = () =>
      execute(
        process.execPath,
        [resolve("scripts/setup-azure.mjs"), "--federation-only"],
        {
          cwd: dir,
          env: {
            ...process.env,
            PATH: `${join(dir, "bin")}:${process.env.PATH}`,
            PINT_SETUP_FIXTURE: path,
          },
          timeout: 30_000,
        },
      );
    await check({
      run,
      initial,
      read: async () => JSON.parse(await readFile(path, "utf8")),
      write: (state) => writeFile(path, JSON.stringify(state)),
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("federation-only migrates each existing credential in place and is idempotent without provisioning resources or grants", async () => {
  await withFederationFixture(async ({ run, initial, read }) => {
    await run();
    const once = await read();
    assert.deepEqual(once.assignments, initial.assignments);
    assert.deepEqual(once.apps, initial.apps);
    assert.deepEqual(once.principals, initial.principals);
    assert.ok(once.calls.every((args) => ["account", "ad"].includes(args[0])));
    assert.equal(once.calls.filter((args) => args[3] === "update").length, 3);
    assert.equal(
      once.calls.filter((args) => args.includes("create")).length,
      0,
    );
    for (const environment of ["dev", "prod", "shared"]) {
      assert.deepEqual(once.credentials[`${environment}-object`], [
        {
          ...initial.credentials[`${environment}-object`][0],
          subject: `repo:OX-LawCS-A-2026@364501678/pint@1482431642:environment:${environment}`,
        },
      ]);
    }
    await run();
    assert.equal(
      (await read()).calls.filter((args) => args[3] === "update").length,
      3,
    );
  });
});

for (const [field, value] of [
  ["subject", "repo:another-owner/pint:environment:dev"],
  ["issuer", "https://unexpected.example"],
  ["audiences", ["unexpected-audience"]],
]) {
  test(`federation repair rejects an unexpected ${field} without changing trust`, async () => {
    await withFederationFixture(async ({ run, initial, write, read }) => {
      initial.credentials["dev-object"][0][field] = value;
      await write(initial);
      await assert.rejects(run(), (error) => {
        assert.match(error.stderr, /refusing to replace its trust policy/);
        return true;
      });
      const after = await read();
      assert.deepEqual(after.credentials, initial.credentials);
      assert.deepEqual(after.assignments, initial.assignments);
      assert.equal(
        after.calls.filter((args) => args[3] === "update").length,
        0,
      );
    });
  });
}
