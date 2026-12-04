# Manual deployment checklist

The scaffold does not change GitHub visibility, create cloud resources or deploy code automatically from your workstation. Complete the following steps once before the first release. All commands run from the repository root unless stated otherwise.

The application is currently a service playground: Data and Capabilities return
synthetic examples, Legal Registry contains placeholders, and Core is
unimplemented. Persistence actions use real environment storage. The existing
release smoke test includes note updates as well as reads, writes, and cleanup
across the three stores, including isolation of identical row keys in different
Table partitions. No new infrastructure resources are required for this
architecture scaffold.

## 1. Prepare the repository and tools

1. Review the repository for anything that must remain private. In **GitHub → Settings → General → Danger Zone**, change `OX-LawCS-A-2026/pint` to **Public**, as agreed. This enables required checks on the current GitHub plan.
2. Install Node.js 22.23+ within the 22.x line, Azure CLI with Bicep, GitHub CLI, and Docker Desktop. Start Docker Desktop.
3. Sign in and validate locally:

```sh
az login
az account set --subscription d48b6f70-5ae3-415d-bd02-b3d43573bae6
gh auth login
npm ci
npm run check
npm run test:integration
npm run infra:check
npm run emulators:down
```

The Azure user doing initial setup needs app-registration rights and subscription Owner permissions, or User Access Administrator plus Contributor. Role Based Access Control Administrator alone cannot define custom roles. The setup script uses no client secrets and does not save access tokens in this repository.

## 2. Create Azure deployment identities

Run the provided, idempotent setup script manually:

```sh
node scripts/setup-azure.mjs
```

The script prints each Azure command before running it and its elapsed time afterward. Each command has a two-minute timeout. Already registered/registering providers are skipped; new registrations are requested without waiting for every Azure region to finish. If a run fails, correct the reported issue and rerun the same command: existing applications, federated credentials and exact-scope role assignments are reused.

It registers the resource providers, creates `rg-pint-dev`, `rg-pint-prod` and `rg-pint-shared` in `switzerlandnorth`, and creates three app registrations/service principals:

| GitHub environment | App registration     | OIDC subject                                                        |
| ------------------ | -------------------- | ------------------------------------------------------------------- |
| dev                | `pint-github-dev`    | `repo:OX-LawCS-A-2026@364501678/pint@1482431642:environment:dev`    |
| prod               | `pint-github-prod`   | `repo:OX-LawCS-A-2026@364501678/pint@1482431642:environment:prod`   |
| shared             | `pint-github-shared` | `repo:OX-LawCS-A-2026@364501678/pint@1482431642:environment:shared` |

The issuer is `https://token.actions.githubusercontent.com`; audience is `api://AzureADTokenExchange`. No long-lived Azure secrets are needed.

GitHub uses [immutable subject claims](https://docs.github.com/en/actions/reference/security/oidc#immutable-subject-claims) for this repository, so the owner and repository IDs are required. Subjects, issuer, and audience must match the workflow's **Federated token details** exactly. The separate `job_workflow_ref` claim does not need to be added to the default subject.

For an existing setup created with the old name-only subjects, repair only the federated credentials with:

```sh
node scripts/setup-azure.mjs --federation-only
```

This updates the three existing records in place, preserves their issuer/audience and all Azure role assignments, and refuses unexpected trust policies. Full setup also migrates the known old subjects. After repair, rerun the failed GitHub Actions job; changing your local `az login` does not correct the workflow's OIDC trust.

The manual setup also creates the **Pint Cosmos container provisioner** custom role from `infra/bootstrap-roles.bicep`. CI only assigns this existing role to a Function identity; it does not create or modify role definitions.

The script assigns a narrow subscription deployment role, resource-group Contributor permissions, and role-administration permissions where the Bicep access modules need them. Dev/prod deployment identities can administer the shared group to create databases and permissions; **runtime Function identities are restricted to their own database**. The shared identity can provision both networks but has no role-administration grant. Review the script if this subscription contains other applications.

Copy the tenant and client IDs printed by the script (also saved in ignored `.local/deployment-identities.json`). Do not use the managed identity client ID from a Function App for GitHub login.

## 3. Configure GitHub environments

In **Settings → Environments**, create `dev`, `prod`, and `shared`. For each environment, add these **variables**:

| Variable          | Value                                               |
| ----------------- | --------------------------------------------------- |
| `AZURE_CLIENT_ID` | The matching app registration client ID from step 2 |
| `AZURE_TENANT_ID` | The tenant ID from step 2                           |

The subscription ID is already fixed in the workflows and infrastructure configuration.

For `dev` and `prod`, also add:

| Variable / secret              | Kind     | Value                                                                |
| ------------------------------ | -------- | -------------------------------------------------------------------- |
| `CLOUDFLARE_ACCOUNT_ID`        | Variable | Your Cloudflare account ID                                           |
| `CLOUDFLARE_WORKERS_SUBDOMAIN` | Variable | The account subdomain only, e.g. `your-team`, without `.workers.dev` |
| `CLOUDFLARE_API_TOKEN`         | Secret   | Account-scoped Worker deployment token                               |

Set each environment's deployment branch policy to **Selected branches and tags → main**. Prod/shared are already manual-only workflows; optionally add required reviewers. No Azure publish profile, Cosmos key, Storage key or Function key belongs in GitHub secrets.

## 4. Prepare Cloudflare

1. Open **Workers & Pages** in the intended Cloudflare account and enable/choose the account's `workers.dev` subdomain.
2. Under **My Profile → API Tokens**, create an API token scoped to that account with **Account / Workers Scripts / Edit** and **Account / Account Settings / Read** (the standard Edit Cloudflare Workers template is a useful starting point). No zone permissions are needed for `workers.dev` deployments.
3. Put the token in the `CLOUDFLARE_API_TOKEN` secret in both GitHub environments, and set the account ID/subdomain variables above. Separate account-scoped tokens per environment make later rotation easier; Cloudflare account tokens are not scoped to individual Workers.

Workers `pint-dev` and `pint-prod` are created by deployment. The workflow reads the Function key through Azure, masks it and uploads it as a Worker secret in a temporary file that is removed afterward. It never reaches the React bundle.

## 5. Enable the required merge check

Push the scaffold to a branch and open a PR. CI does not need cloud credentials; wait for `CI / required` to appear and pass. Then configure **Settings → Branches → Add branch protection rule** for `main`:

- Require a pull request before merging.
- Require status checks to pass; select **CI / required**.
- Require branches to be up to date before merging.
- Enable **Do not allow bypassing the above settings**.
- Leave force pushes and deletions disabled.

Check names must match exactly. The aggregate check fails if validation fails, is cancelled or is skipped. It includes both frontend and backend integration tests.

## 6. Bootstrap shared infrastructure and release dev

Merge the passing scaffold PR to `main`. The first automatic dev run may stop with “Run the manual Shared infrastructure workflow first.” This is expected before bootstrap.

1. In **Actions → Shared infrastructure → Run workflow**, select `main` and run it. It first runs all validation, then provisions the two environment networks and the shared free-tier Cosmos account. The free-tier slot was available when this scaffold was prepared; if another account has since claimed it, resolve that conflict before retrying.
2. In **Actions → Deploy dev → Run workflow**, select `main` and run it. Leave `force-infra` off for the first run; missing infrastructure is detected automatically.
3. Open the Worker URL printed in the workflow summary: `https://pint-dev.lwlawson.workers.dev`.
4. Open **Capabilities → Storage examples**, verify notes/preferences/files, and check the successful smoke-test step.

Each environment gets its own code/storage/monitoring. Code creates the Cosmos database with 400 RU/s shared throughput, then the access template grants the Function identity access. Containers/tables are created by application code when first used. If managed-identity permissions are still propagating, allow a few minutes and rerun the failed release; do not delete the Cosmos account or application data.

## 7. Release prod

After dev smoke tests pass, open **Actions → Deploy prod → Run workflow**, select `main` and run it. Validation runs again before prod changes. The resulting URL is `https://pint-prod.lwlawson.workers.dev`.

Future merges deploy dev automatically. Prod remains manual. If shared Cosmos or shared network definitions change, run **Shared infrastructure** for that commit before releasing either environment. The environment workflow deliberately refuses an outdated shared configuration.

## Repair an existing setup missing the Cosmos role definition

If deployment fails on `Microsoft.Authorization/roleDefinitions/write`, use the updated access template and run the following once as the setup Owner:

```sh
az deployment group create --subscription d48b6f70-5ae3-415d-bd02-b3d43573bae6 --resource-group rg-pint-shared --name pint-bootstrap-roles --template-file infra/bootstrap-roles.bicep
```

Full setup now performs this step automatically. Merge the fix and start a new deployment workflow on `main`; rerunning an old job uses its original access template. CI keeps its existing permissions. What-if entries marked `Unsupported` for role assignments mean their generated IDs depend on a newly created identity; they are separate from an authorization failure.

## Routine operations

- **Infrastructure:** environment deployments compare the entire infrastructure content hash with the last successful release, so multi-commit merges and earlier failed deployments do not lose changes. Set `force-infra` when manually rerunning a release to repair drift. Compile locally with `npm run infra:check`; inspect Azure changes without applying them with `node scripts/deployment.mjs what-if dev` after logging in.
- **Smoke:** rerun `SMOKE_ORIGIN=https://pint-dev.<subdomain>.workers.dev API_ORIGIN=https://<function-name>.azurewebsites.net npm run test:smoke`. It checks HTML/JS assets, health, all three persistence round trips and cleanup, and rejects unkeyed access to Azure. It creates uniquely named sample records only. After deployment, empty HTTP 404 responses are retried within a shared two-minute startup window while Azure loads its routes. Application JSON errors and other HTTP statuses fail immediately; local integration checks have no startup grace period.
- **Logs:** use Application Insights / Log Analytics in the matching environment group and Cloudflare Workers → Logs/Traces. Logs retain 30 days, with a small ingestion cap and sampling. Caps are usage controls, not spending guarantees.
- **Function-key rotation:** rotate the default host Function key in the Azure portal, then rerun that environment's deployment to update the Worker secret. There can be a short proxy outage between rotation and Worker deployment.
- **Cloudflare-token rotation:** replace the GitHub environment secret and rerun the release.
- **Code rollback:** Flex Consumption has no deployment slots in this scaffold. Revert the bad commit through a PR, merge after CI, and use the normal dev/manual-prod pipeline. Do not rerun an old workflow after infrastructure changes without checking compatibility. Code rollback does not restore data.
- **Costs:** Cosmos dev/prod share 800 RU/s and the free account's 25 GB allowance. Flex, storage, logs and other usage are not all free. The account has a 1,000 RU/s provisioned-throughput cap, zero always-ready Functions instances, and no private endpoints or NAT gateway.

## Validation boundary

Local verification covers source checks, real Workers runtime behavior, Functions HTTP integration with Azurite/Cosmos, packaging, and Bicep compilation. The first cloud release must verify real managed identity, subnet restrictions, subscription policy and quota, and telemetry ingestion. Deployment smoke tests exercise the actual persistence network path. No cloud infrastructure was deployed while creating this scaffold.
