// Run manually as a subscription Owner (or User Access Administrator plus Contributor) with app-registration rights.
// Creates deployment identities and permissions only; it does not deploy the application.
import { execFileSync } from "node:child_process";
import { readFile, mkdir, writeFile } from "node:fs/promises";
const config = JSON.parse(await readFile("infra/config.json", "utf8"));
const subscription = `/subscriptions/${config.subscriptionId}`;
const repository = "OX-LawCS-A-2026/pint";
// Verified repository IDs; GitHub's immutable OIDC subject includes both IDs.
const ownerId = "364501678";
const repositoryId = "1482431642";
const [owner, repositoryName] = repository.split("/");
const immutableRepository = `${owner}@${ownerId}/${repositoryName}@${repositoryId}`;
const federationOnly = process.argv[2] === "--federation-only";
if (process.argv.length > (federationOnly ? 3 : 2)) {
  throw new Error("Usage: node scripts/setup-azure.mjs [--federation-only]");
}
function az(args) {
  const command = `az ${args.join(" ")}`;
  const started = Date.now();
  console.log(`[setup] ${command}`);
  try {
    const result = execFileSync("az", [...args, "--output", "json"], {
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
      stdio: ["ignore", "pipe", "inherit"],
      timeout: 120_000,
    });
    console.log(
      `[setup] Done (${((Date.now() - started) / 1000).toFixed(1)}s)`,
    );
    return result.trim() ? JSON.parse(result) : undefined;
  } catch (error) {
    if (error.code === "ETIMEDOUT") {
      throw new Error(
        `${command} exceeded two minutes. Check Azure connectivity and rerun setup; existing resources are reused.`,
        { cause: error },
      );
    }
    throw error;
  }
}
az(["account", "set", "--subscription", config.subscriptionId]);
async function provisionResourcesAndRole() {
  const providers = new Map(
    az([
      "provider",
      "list",
      "--query",
      "[].{namespace:namespace,registrationState:registrationState}",
    ]).map((provider) => [
      provider.namespace.toLowerCase(),
      provider.registrationState,
    ]),
  );
  for (const provider of [
    "Microsoft.Web",
    "Microsoft.App",
    "Microsoft.Storage",
    "Microsoft.DocumentDB",
    "Microsoft.Network",
    "Microsoft.ManagedIdentity",
    "Microsoft.OperationalInsights",
    "Microsoft.Insights",
  ]) {
    const state = providers.get(provider.toLowerCase());
    if (state === "Registered" || state === "Registering") {
      console.log(`[setup] ${provider}: ${state}; continuing.`);
      continue;
    }
    // Registration runs region by region. Identity setup does not need to wait
    // for global registration to finish, and reruns must not restart it.
    az(["provider", "register", "--namespace", provider]);
    console.log(`[setup] ${provider}: registration requested; continuing.`);
  }
  for (const name of [
    config.sharedResourceGroup,
    ...Object.values(config.environments).map((env) => env.resourceGroup),
  ])
    az(["group", "create", "--name", name, "--location", config.location]);
  await mkdir(".local", { recursive: true });
  const rolePath = ".local/subscription-deployment-role.json";
  await writeFile(
    rolePath,
    JSON.stringify({
      Name: "Pint subscription deployment",
      IsCustom: true,
      Description:
        "Submit subscription Bicep deployments and manage resource-group metadata, without granting resource access.",
      Actions: [
        "Microsoft.Resources/deployments/*",
        "Microsoft.Resources/subscriptions/resourceGroups/read",
        "Microsoft.Resources/subscriptions/resourceGroups/write",
      ],
      NotActions: [],
      AssignableScopes: [subscription],
    }),
  );
  const roles = az([
    "role",
    "definition",
    "list",
    "--name",
    "Pint subscription deployment",
    "--scope",
    subscription,
  ]);
  const deploymentRole = roles.length
    ? roles[0]
    : az(["role", "definition", "create", "--role-definition", rolePath]);
  // Defining a custom role requires roleDefinitions/write, which the CI
  // deployment identities intentionally do not have.
  az([
    "deployment",
    "group",
    "create",
    "--resource-group",
    config.sharedResourceGroup,
    "--name",
    "pint-bootstrap-roles",
    "--template-file",
    "infra/bootstrap-roles.bicep",
  ]);
  return deploymentRole;
}

function assign(principalId, role, scope) {
  const existing = az([
    "role",
    "assignment",
    "list",
    "--assignee-object-id",
    principalId,
    "--scope",
    scope,
    "--fill-principal-name",
    "false",
  ]);
  if (
    !existing.some(
      (assignment) =>
        assignment.scope.toLowerCase() === scope.toLowerCase() &&
        (assignment.roleDefinitionName === role ||
          assignment.roleDefinitionId.toLowerCase() === role.toLowerCase()),
    )
  ) {
    az([
      "role",
      "assignment",
      "create",
      "--assignee-object-id",
      principalId,
      "--assignee-principal-type",
      "ServicePrincipal",
      "--role",
      role,
      "--scope",
      scope,
    ]);
  }
}
const deploymentRole = federationOnly
  ? undefined
  : await provisionResourcesAndRole();
const identities = {};
for (const environment of ["dev", "prod", "shared"]) {
  const displayName = `pint-github-${environment}`;
  const applications = az(["ad", "app", "list", "--display-name", displayName]);
  if (applications.length > 1)
    throw new Error(
      `Multiple apps named ${displayName}; resolve the duplicate before retrying.`,
    );
  if (federationOnly && !applications.length) {
    throw new Error(
      `Missing application ${displayName}; run full setup first.`,
    );
  }
  const app =
    applications[0] ??
    az(["ad", "app", "create", "--display-name", displayName]);
  const principals = az([
    "ad",
    "sp",
    "list",
    "--filter",
    `appId eq '${app.appId}'`,
  ]);
  if (federationOnly && !principals.length) {
    throw new Error(
      `Missing service principal for ${displayName}; run full setup first.`,
    );
  }
  const principal =
    principals[0] ?? az(["ad", "sp", "create", "--id", app.appId]);
  const name = "github-environment";
  const credentials = az([
    "ad",
    "app",
    "federated-credential",
    "list",
    "--id",
    app.id,
  ]);
  const subject = `repo:${immutableRepository}:environment:${environment}`;
  const legacySubject = `repo:${repository}:environment:${environment}`;
  const issuer = "https://token.actions.githubusercontent.com";
  const audiences = ["api://AzureADTokenExchange"];
  const existing = credentials.find((credential) => credential.name === name);
  if (
    existing &&
    (![legacySubject, subject].includes(existing.subject) ||
      existing.issuer !== issuer ||
      existing.audiences?.length !== 1 ||
      existing.audiences[0] !== audiences[0])
  ) {
    throw new Error(
      `Unexpected federated credential on ${displayName}; refusing to replace its trust policy.`,
    );
  }
  if (federationOnly && !existing) {
    throw new Error(
      `Missing federated credential on ${displayName}; run full setup first.`,
    );
  }
  if (!existing || existing.subject !== subject) {
    const credentialPath = `.local/${environment}-federation.json`;
    await mkdir(".local", { recursive: true });
    await writeFile(
      credentialPath,
      JSON.stringify({
        ...(existing ? {} : { name }),
        issuer,
        subject,
        audiences,
      }),
    );
    if (existing) {
      console.log(
        `[setup] Migrating ${environment} to the immutable GitHub subject: ${subject}`,
      );
      az([
        "ad",
        "app",
        "federated-credential",
        "update",
        "--id",
        app.id,
        "--federated-credential-id",
        existing.id,
        "--parameters",
        credentialPath,
      ]);
    } else {
      az([
        "ad",
        "app",
        "federated-credential",
        "create",
        "--id",
        app.id,
        "--parameters",
        credentialPath,
      ]);
    }
  } else {
    console.log(
      `[setup] ${environment}: federated credential already matches ${subject}`,
    );
  }

  if (!federationOnly) {
    assign(principal.id, deploymentRole.id, subscription);
    const groups =
      environment === "shared"
        ? [config.sharedResourceGroup, "rg-pint-dev", "rg-pint-prod"]
        : [
            config.sharedResourceGroup,
            config.environments[environment].resourceGroup,
          ];
    for (const group of groups) {
      const scope = `${subscription}/resourceGroups/${group}`;
      assign(principal.id, "Contributor", scope);
      if (environment !== "shared")
        assign(principal.id, "Role Based Access Control Administrator", scope);
    }
  }
  identities[environment] = { clientId: app.appId, principalId: principal.id };
}
const tenantId = az(["account", "show"]).tenantId;
await mkdir(".local", { recursive: true });
await writeFile(
  ".local/deployment-identities.json",
  JSON.stringify({ tenantId, ...identities }, null, 2),
);
console.log(JSON.stringify({ tenantId, ...identities }, null, 2));
console.log(
  "Set the clientId and tenantId as AZURE_CLIENT_ID and AZURE_TENANT_ID in each matching GitHub environment.",
);
