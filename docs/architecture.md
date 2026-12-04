# Architecture

PINT explores how prediction-market activity, public information, and legal
criteria might support future insider-trading research. The application is a
**scaffold**, with working persistence and independently inspectable domain stubs.
It does not detect insider trading or make legal determinations.

## Components and dependency direction

```mermaid
flowchart LR
    Browser[React service playground] -->|same-origin /api| Worker[Cloudflare Worker]
    Worker -->|HTTPS + Function key| HTTP[Functions HTTP API]
    HTTP --> Data[Data layer: fixtures]
    HTTP --> Legal[Legal Registry: metadata]
    HTTP --> Capabilities[Capabilities: three mocks and Storage examples]
    HTTP --> Inspect[Core: status only]
    Core[Future Core algorithm] -.-> Data
    Core -.-> Legal
    Core -.-> Capabilities
    Data -.-> Sources[Future Polymarket / Kalshi adapters]
    Core -.-> Persistence[Shared persistence facade]
    Data -.-> Persistence
    Legal -.-> Persistence
    Capabilities --> Persistence
    Persistence --> Azure[Azure adapters]
    Azure --> Stores[Cosmos DB / Table / Blob]
```

Solid arrows represent working calls; dashed arrows describe future use. Core
inspection returns a descriptor without calling its dependencies.

| Area           | Responsibility                                         | Current implementation                                                              |
| -------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| Data layer     | Own access to prediction-market source data            | Source descriptors and two invented market fixtures; no ingestion or provider calls |
| Legal Registry | Let Core discover legal criteria modules               | Metadata-only placeholders; module content and evaluation interfaces are undefined  |
| Capabilities   | Independent services with one responsibility each      | Three mock services plus Storage examples, a working persistence-backed capability  |
| Core           | Coordinate the future algorithm and signal calculation | Dependency interfaces and a `not_implemented` descriptor only                       |
| Persistence    | Give any component a clean storage interface           | Working Cosmos, Table, and Blob adapters behind a typed resource catalogue          |

The four domain areas are siblings under `apps/api/src/domain`. Everything that
implements the persistence service lives together in
`apps/api/src/infrastructure/persistence`: `service.ts` contains the shared facade
and named resource catalogue, `ports.ts` defines its adapter contracts, `azure.ts`
implements them, and `initialize.ts` handles resource initialization. Shared errors
and validation live in `shared`. Domain components import no Azure SDKs.

`domain/capabilities/storage-examples.ts` is the working example of a consumer.
It groups notes, preferences, and files into one capability. Every method simply
calls the corresponding shared persistence resource; it adds no extra storage
implementation or business algorithm. HTTP handlers validate external inputs,
construct note metadata, and translate missing records into HTTP 404 responses.

`composition.ts` is the wiring point. It creates the components and passes the
same persistence instance to consumers. The Functions worker caches composed
services per process; this is not a distributed singleton. A component needing
storage should receive the facade (preferably just its required resource), never
construct an SDK client or import another component's internal implementation.

Configuration and Azure clients are resolved on the first persistence operation,
not during composition. Health, fixtures, registry discovery, mock capability
execution, Core inspection, and resource-catalogue discovery do not initialize
storage or require storage credentials. Failed adapter creation can be retried.

## Request path and HTTP interfaces

React uses relative `/api` URLs. The Worker receives `/api` and `/api/*` before SPA
fallback, preserves requests and responses, and adds a secret Function key.
Caller credentials are discarded, upstream redirects are rejected, and responses
are not cached. Other requests use Workers Static Assets with SPA navigation
fallback. No cross-origin frontend configuration is needed.

Start at [`apps/api/src/api/routes.ts`](../apps/api/src/api/routes.ts) to see every
endpoint's HTTP method, path, and named handler in one place. `functions.ts`
registers each row as a native Azure Functions endpoint. Azure supplies route
parameters and selects the handler; there is no generic explorer dispatcher.

HTTP code is grouped by service under `api/handlers`: data, legal, capabilities,
core, persistence, and health. `http.ts` contains only shared body limits,
response/error handling, and route-parameter access. A fallback supplies consistent
JSON 404/405 responses for unmatched requests; it never dispatches service calls.

The HTTP boundary bounds request bodies, validates external inputs, maps shared
errors, and calls explicitly registered service operations. Contracts are shared
through `@pint/contracts`; the playground contracts are provisional examples,
not a production ingestion schema or an agreed legal-module schema.

| Method             | Path                                              | Behaviour                                                                   |
| ------------------ | ------------------------------------------------- | --------------------------------------------------------------------------- |
| GET                | `/api/health`                                     | API process health only; does not check storage                             |
| GET                | `/api/data/sources`                               | Polymarket/Kalshi placeholder descriptors                                   |
| GET                | `/api/data/markets?source=kalshi`                 | Synthetic fixtures; optional `polymarket` or `kalshi` filter                |
| GET                | `/api/data/markets/{id}`                          | One synthetic market fixture                                                |
| GET                | `/api/legal-modules`                              | Legal-module placeholder descriptors                                        |
| GET                | `/api/legal-modules/{id}`                         | One descriptor; no legal content or execution                               |
| GET                | `/api/capabilities`                               | Three mock descriptors plus the working Storage examples capability         |
| POST               | `/api/capabilities/public-information-search/run` | `{query}` to a synthetic announcement result                                |
| POST               | `/api/capabilities/participant-profile/run`       | `{participantId}` to a fixed synthetic activity profile                     |
| POST               | `/api/capabilities/activity-summary/run`          | `{marketId}` to fixed synthetic activity counts                             |
| GET                | `/api/core`                                       | `not_implemented` status and intended dependencies                          |
| GET                | `/api/persistence`                                | Resource catalogue, not a storage connection check                          |
| POST               | `/api/notes`                                      | `{text}` to a new note; returns 201                                         |
| GET / PUT / DELETE | `/api/notes/{id}`                                 | Read / update text with `{text}` / delete; updating preserves creation time |
| PUT / GET / DELETE | `/api/preferences/{partitionKey}/{rowKey}`        | Write `{value}` / read / delete using both keys                             |
| PUT / GET / DELETE | `/api/objects/{key}`                              | Write raw bytes / download / delete                                         |

The three mock capability outputs contain `status: "mock"` and
`provenance: "synthetic"`. Storage examples is listed with `status: "persistence"`
and uses the existing `/api/notes`, `/api/preferences/{partitionKey}/{rowKey}`, and
`/api/objects/{key}` endpoints. Its operations use real configured storage.
Participant and market identifiers are echoed; they do not select real records.
Search text allows 1,000 characters. Keys/IDs contain 1-100 letters, numbers,
underscores or hyphens. Notes allow 2,000 characters; preferences allow 1,000;
JSON bodies allow 16 KiB; uploaded files allow 1 MiB. Non-empty text is required.
Invalid input returns 400, missing records/routes 404, unsupported methods 405,
and unexpected failures 500 with details only in logs. Blob downloads use
attachment disposition and `nosniff`. No arbitrary storage resources or module
execution methods are exposed over HTTP.

## Shared persistence facade

```ts
await persistence.documents.notes.create(note);
const existing = await persistence.documents.notes.read(note.id);
await persistence.documents.notes.update(note.id, { ...note, text: "Updated" });
await persistence.documents.notes.delete(note.id);

await persistence.keyValue.preferences.write("team-a", "sample", "value");
await persistence.keyValue.preferences.read("team-a", "sample");
await persistence.keyValue.preferences.delete("team-a", "sample");

await persistence.objects.files.write("sample", { bytes, contentType });
await persistence.objects.files.read("sample");
await persistence.objects.files.delete("sample");
```

The catalogue declares named, typed resources. The initial resources are playground
examples; add production-domain resources once their data contracts are agreed.
The `files` property still maps to the existing Blob container named `objects`;
`notes` and `preferences` retain their original physical names. Existing Table
rows remain in their original partitions. Preference URLs now require both keys;
use partition `preferences` to access rows written by the original starter.

- Document `create` inserts a new document; duplicate IDs fail. `update` fully
  replaces an existing document, rejects a changed ID, and reports `not_found`
  when absent. Cosmos system metadata is removed by the adapter on reads. There
  is no patch, versioning, or optimistic concurrency contract.
- Key-value `write(partitionKey, rowKey, value)` creates or overwrites that exact
  pair. `read(partitionKey, rowKey)` and `delete(partitionKey, rowKey)` use the
  same pair. There is no service-chosen partition or implicit default; the caller
  supplies both keys. Values are strings. The same row key in different
  partitions identifies independent records.
- Object `write` creates or overwrites a key. Reads preserve bytes and content type.
- All facade `read` methods return `undefined` when absent. HTTP-facing playground
  services translate missing results to 404 responses.
- Deletes are idempotent. Resource names belong to application code, not callers.

Low-level adapter contracts live in `infrastructure/persistence/ports.ts`. Their
`createOrGetDatabase`, `createOrGetContainer`, and `createOrGetTable` methods are
infrastructure-facing; consumers use the facade above. Initialization coalesces
concurrent calls, caches success, and retries failures. Cosmos uses `/id` as its
partition key, so point reads, replacements, and deletes use the ID for both values.

In Azure, deployment code uses the Cosmos management SDK to create `pint-dev` or
`pint-prod` if missing with 400 RU/s shared throughput. A Bicep access template
assigns the Function identity data access and container read/write management
permissions scoped to that database. Runtime missing containers are created
through ARM; ordinary document operations use the Cosmos data SDK. Containers
inherit database throughput. Runtime identities cannot create databases, change
throughput, or read account keys. Locally the emulator uses the data SDK's
create-if-missing operations because it has no ARM endpoint.

Blob/Table access uses managed identity in Azure, with shared keys disabled.
Local-only configuration enables HTTP and an intentionally public emulator key;
no Azure credentials are used by PR tests.

## Playground UI

Hash navigation selects one service workspace. Capabilities includes the three
mock services and Storage examples, with all three storage forms grouped together.
The Persistence workspace describes the service and catalogue, with a direct link
to `#capabilities/storage-examples` for trying it. Visited panels and capability
forms retain independent local state; nothing runs through Core. Request results,
loading states, errors, and retry actions are shared UI primitives. Synthetic,
placeholder, and real-persistence labels distinguish behaviour. API health does
not imply storage connectivity.

The deck's white/charcoal/teal palette, monospace headings, numbered sections, and
thin dividers guide the visual design. System fonts avoid an external font service.
On small screens, the sidebar becomes horizontally scrollable navigation.

For a guided code tour and extension recipes, see [Contributing](contributing.md).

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
