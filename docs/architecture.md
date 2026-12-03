# Architecture

## Request path

```mermaid
flowchart LR
    Browser[React] -->|same-origin /api| Worker[Cloudflare Worker]
    Worker -->|HTTPS + Function key| HTTP[Functions HTTP API]
    HTTP --> Domain[Domain capability]
    Domain --> Port[Persistence interface]
    Port --> Azure[Azure adapter]
    Azure --> Cosmos[Cosmos DB]
    Azure --> Table[Table Storage]
    Azure --> Blob[Blob Storage]
```

React uses relative `/api` URLs. The Worker receives `/api` and `/api/*` before SPA fallback, preserves requests and responses, and adds a secret Function key. Caller credentials are discarded, upstream redirects are rejected, and responses are not cached. Other requests use Workers Static Assets with SPA navigation fallback. No cross-origin frontend configuration is needed.

The HTTP boundary bounds request bodies and maps domain errors. The domain contains validation and application behavior and imports no Azure SDKs. Infrastructure contains the SDK clients; the composition root wires them together. The module interface in `domain/core/modules.ts` is a future extension point only.

## Example API

| Method             | Path                     | Body / result                                                     |
| ------------------ | ------------------------ | ----------------------------------------------------------------- |
| GET                | `/api/health`            | `{status:"ok",service:"pint-api"}`; no persistence initialization |
| POST               | `/api/notes`             | `{text}` → 201 `{id,text,createdAt}`                              |
| GET / DELETE       | `/api/notes/{id}`        | Note / 204                                                        |
| PUT / GET / DELETE | `/api/preferences/{key}` | `{value}` → `{key,value}` / 204                                   |
| PUT / GET / DELETE | `/api/objects/{key}`     | Raw bytes with Content-Type / raw download / 204                  |

Keys contain 1–100 letters, numbers, underscores or hyphens. Notes allow 2,000 characters; preferences allow 1,000; JSON bodies allow 16 KiB; files allow 1 MiB. Invalid input returns 400, missing records 404, unsupported methods 405, and unexpected failures 500 with details only in logs. Deletes are idempotent. Blob downloads use attachment disposition and `nosniff`.

## Persistence APIs

- `ObjectStorage.createOrGetContainer(name)` returns `put/get/delete` operations.
- `KeyValueStorage.createOrGetTable(name)` returns `set/get/delete` operations.
- `NoSqlStorage.createOrGetDatabase()` selects the configured environment database; its `createOrGetContainer<T>(name)` returns document operations.

Names are application-owned constants, not HTTP input. Initialization coalesces concurrent calls, caches success, and retries failures. Azure clients are shared per Functions worker process. Storage SDKs handle already-existing containers/tables; Cosmos uses `/id` as its partition key, so point reads supply the ID as both ID and partition key.

In Azure, deployment code uses the Cosmos management SDK to create `pint-dev` or `pint-prod` if missing with 400 RU/s shared throughput. A Bicep access template then assigns the Function identity data access and container read/write management permissions scoped to that database. At runtime, missing containers are created through ARM; ordinary document operations use the Cosmos data SDK. Containers inherit database throughput. Runtime identities cannot create databases, change throughput or read account keys. Locally the emulator uses the data SDK's create-if-missing operations because it has no ARM endpoint.

Blob/Table access uses managed identity in Azure, with shared keys disabled. Local-only configuration enables HTTP and an intentionally public emulator key; no Azure credentials are used by PR tests.

## Environments and networking

The subscription is `d48b6f70-5ae3-415d-bd02-b3d43573bae6`, in Switzerland North. Each environment has its own Function App, managed identity, host storage, application storage, VNet and monitoring in `rg-pint-dev` or `rg-pint-prod`.

`rg-pint-shared` holds the one Cosmos free-tier account. Dev/prod databases have separate runtime permissions, but share account-level capacity, availability and the 25 GB allowance. Each uses 400 RU/s; the account caps total provisioned throughput at 1,000 RU/s. Sharing this account is the explicit exception to environment infrastructure isolation.

Each Functions subnet is delegated to `Microsoft.App/environments`. Storage and Cosmos service endpoints restrict data access to the intended subnets without private endpoints or a NAT gateway. Service endpoints still use public service hostnames. The Function endpoint remains publicly reachable over HTTPS and requires its Function key; Cloudflare holds that key server-side.

Microsoft's [Flex networking guide](https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-how-to#configure-virtual-network-integration) has ambiguous service-endpoint wording; [Microsoft's support clarification](https://learn.microsoft.com/en-us/answers/questions/5783889/design-clarification-service-endpoints-on-subnet-u) explains that these endpoints work on a dedicated Flex subnet. The post-deployment persistence smoke test is the acceptance check for this configuration.

## Deployment behavior

Validation runs without cloud credentials. The environment release logs in through OIDC, checks that shared infrastructure matches the release, deploys environment Bicep when its content hash differs from the last successful release, initializes the database in code, applies access grants, then deploys the API and Worker. Infrastructure hashes are recorded only after smoke tests succeed, so a failed release cannot hide pending changes.

Manual shared deployments first create both environment networks, then create/update the Cosmos account with both subnet IDs. All cloud release workflows share a concurrency group. Shared changes require a manual workflow; a dev release never silently updates infrastructure used by prod.

Function deployment uses OneDeploy and managed-identity deployment storage. GitHub-hosted runners call the public deployment endpoint rather than connecting to firewalled Blob storage directly. The packaged API installs production dependencies from the committed lockfile and materializes the contracts workspace.

References: [Azure sample](https://github.com/Azure-Samples/functions-quickstart-typescript-azd), [Cosmos free tier](https://learn.microsoft.com/en-us/azure/cosmos-db/free-tier), [Cosmos managed-identity resource creation](https://learn.microsoft.com/en-us/azure/cosmos-db/troubleshoot-forbidden), [Cloudflare CLI](https://developers.cloudflare.com/cf/projects/).
