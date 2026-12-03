import { execFileSync } from "node:child_process";
import {
  readFile,
  readdir,
  appendFile,
  mkdir,
  writeFile,
  rm,
} from "node:fs/promises";
import { createHash } from "node:crypto";
import { run, ready } from "./process.mjs";
const config = JSON.parse(await readFile("infra/config.json", "utf8"));
const [operation, target] = process.argv.slice(2);
if (!["prepare", "worker", "complete", "shared", "what-if"].includes(operation))
  throw new Error(
    "Usage: deployment.mjs prepare|worker|complete|what-if dev|prod, or shared",
  );
if (operation !== "shared" && !["dev", "prod"].includes(target))
  throw new Error("Select dev or prod.");
function az(args) {
  const output = execFileSync(
    "az",
    [...args, "--subscription", config.subscriptionId, "--output", "json"],
    {
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  return output.trim() ? JSON.parse(output) : undefined;
}
async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (
    await Promise.all(
      entries.map((entry) =>
        entry.isDirectory()
          ? files(`${dir}/${entry.name}`)
          : `${dir}/${entry.name}`,
      ),
    )
  )
    .flat()
    .sort();
}
async function hash(shared = false) {
  const selected = shared
    ? [
        "infra/shared.bicep",
        "infra/modules/cosmos.bicep",
        "infra/modules/network.bicep",
        "infra/config.json",
        "infra/bicepconfig.json",
      ]
    : await files("infra");
  const digest = createHash("sha256");
  for (const path of selected) {
    digest.update(path);
    digest.update(await readFile(path));
  }
  return digest.digest("hex");
}
function tag(group, key, value) {
  az([
    "tag",
    "update",
    "--resource-id",
    `/subscriptions/${config.subscriptionId}/resourceGroups/${group}`,
    "--operation",
    "Merge",
    "--tags",
    `${key}=${value}`,
  ]);
}
function account() {
  const accounts = az([
    "cosmosdb",
    "list",
    "--resource-group",
    config.sharedResourceGroup,
  ]);
  if (accounts.length !== 1)
    throw new Error(
      "Run the manual Shared infrastructure workflow first; expected one Cosmos account in rg-pint-shared.",
    );
  return accounts[0];
}
async function output(name, value) {
  if (process.env.GITHUB_OUTPUT)
    await appendFile(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}
const deploymentName = `pint-${target}-infra`;
function environmentOutputs() {
  const raw = az(["deployment", "sub", "show", "--name", deploymentName])
    .properties.outputs;
  return Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [key, value.value]),
  );
}
if (operation === "shared") {
  // Shared networking and Cosmos changes are deliberately manual and serialized with releases.
  az([
    "deployment",
    "sub",
    "what-if",
    "--location",
    config.location,
    "--template-file",
    "infra/shared.bicep",
    "--no-pretty-print",
  ]);
  az([
    "deployment",
    "sub",
    "create",
    "--name",
    "pint-shared-infra",
    "--location",
    config.location,
    "--template-file",
    "infra/shared.bicep",
  ]);
  tag(config.sharedResourceGroup, "pintSharedInfraHash", await hash(true));
  console.log(
    "Shared Cosmos infrastructure and both environment networks are ready.",
  );
} else if (operation === "prepare" || operation === "what-if") {
  const shared = az(["group", "show", "--name", config.sharedResourceGroup]);
  if (shared.tags?.pintSharedInfraHash !== (await hash(true)))
    throw new Error(
      "Shared infrastructure is missing or out of date. Run the manual Shared infrastructure workflow for this commit first.",
    );
  const cosmos = account();
  const group = config.environments[target].resourceGroup;
  const tags = az(["group", "show", "--name", group]).tags ?? {};
  const desiredHash = await hash();
  const parameters = [
    "environment=" + target,
    "cosmosAccountName=" + cosmos.name,
    "cosmosEndpoint=" + cosmos.documentEndpoint,
  ];
  const args = [
    "--name",
    deploymentName,
    "--location",
    config.location,
    "--template-file",
    "infra/main.bicep",
    "--parameters",
    ...parameters,
  ];
  if (operation === "what-if") {
    console.log(
      JSON.stringify(
        az(["deployment", "sub", "what-if", ...args, "--no-pretty-print"]),
        null,
        2,
      ),
    );
  } else {
    if (
      tags.pintInfraHash !== desiredHash ||
      process.env.FORCE_INFRA === "true"
    ) {
      console.log(
        JSON.stringify(
          az(["deployment", "sub", "what-if", ...args, "--no-pretty-print"]),
          null,
          2,
        ),
      );
      az(["deployment", "sub", "create", ...args]);
    }
    const outputs = environmentOutputs();
    await run("npm", ["run", "provision"], {
      env: {
        ...process.env,
        PINT_ENVIRONMENT: target,
        COSMOS_ACCOUNT: cosmos.name,
      },
    });
    az([
      "deployment",
      "group",
      "create",
      "--resource-group",
      config.sharedResourceGroup,
      "--name",
      `pint-${target}-cosmos-access`,
      "--template-file",
      "infra/cosmos-access.bicep",
      "--parameters",
      ...[
        "cosmosAccountName=" + cosmos.name,
        "environment=" + target,
        "principalId=" + outputs.principalId,
      ],
    ]);
    await mkdir(".local", { recursive: true });
    await writeFile(
      `.local/${target}-release.json`,
      JSON.stringify({ ...outputs, infraHash: desiredHash }),
    );
    await output("function_name", outputs.functionName);
    await output("api_origin", outputs.apiOrigin);
    console.log(
      "Azure infrastructure, database, and runtime permissions are ready.",
    );
  }
} else if (operation === "worker") {
  const outputs = JSON.parse(
    await readFile(`.local/${target}-release.json`, "utf8"),
  );
  // Keys are captured, masked, and written to a temporary secret file; never printed or passed in arguments.
  const keys = az([
    "functionapp",
    "keys",
    "list",
    "--resource-group",
    config.environments[target].resourceGroup,
    "--name",
    outputs.functionName,
  ]);
  const key = keys.functionKeys?.default;
  if (!key)
    throw new Error(
      "Default Function key is unavailable; retry after the Functions host starts.",
    );
  if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${key}`);
  const secretFile = ".local/worker-secrets.json";
  await writeFile(secretFile, JSON.stringify({ AZURE_FUNCTION_KEY: key }), {
    mode: 0o600,
  });
  const env = { ...process.env, API_ORIGIN: outputs.apiOrigin };
  try {
    await run(
      "npm",
      ["exec", "-w", "@pint/web", "--", "cf", "build", "--mode", target],
      { env },
    );
    await run(
      "npm",
      [
        "exec",
        "-w",
        "@pint/web",
        "--",
        "cf",
        "deploy",
        "--prebuilt",
        "--mode",
        target,
        "--secrets-file",
        "../../" + secretFile,
      ],
      { env },
    );
  } finally {
    await rm(secretFile, { force: true });
  }
  if (!process.env.CLOUDFLARE_WORKERS_SUBDOMAIN)
    throw new Error(
      "Set CLOUDFLARE_WORKERS_SUBDOMAIN to the account workers.dev subdomain.",
    );
  const origin = `https://pint-${target}.${process.env.CLOUDFLARE_WORKERS_SUBDOMAIN}.workers.dev`;
  await ready(`${origin}/api/health`, undefined, 180_000);
  await run("node", ["scripts/smoke.mjs"], {
    env: {
      ...process.env,
      API_ORIGIN: outputs.apiOrigin,
      SMOKE_ORIGIN: origin,
    },
  });
  await output("worker_url", origin);
} else if (operation === "complete") {
  const release = JSON.parse(
    await readFile(`.local/${target}-release.json`, "utf8"),
  );
  tag(
    config.environments[target].resourceGroup,
    "pintInfraHash",
    release.infraHash,
  );
  tag(
    config.environments[target].resourceGroup,
    "pintReleaseSha",
    process.env.GITHUB_SHA ??
      execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  );
  console.log("Successful release recorded.");
}
