# Developer walkthrough

PINT is a place for the team to explore an architecture before committing to a
detection algorithm. You can work on one component without understanding the
whole system. The playground lets you exercise those components independently.

## First local run

Use Node.js 22.23 or newer in the 22.x line (`.nvmrc` records the project version).
Install Docker Desktop and start it. No Azure account or cloud credentials are
needed for local development.

From the repository root:

```sh
npm ci
npm run local:setup
npm run emulators:up
npm run dev
```

Open <http://127.0.0.1:5173>. The web app proxies `/api` requests to Azure Functions
on port 7071. Azurite supplies local Table/Blob storage; a Cosmos emulator supplies
document storage. All are local. First downloads can take a few minutes.

`local:setup` creates ignored local configuration, preserves existing settings,
and does not deploy anything. Leave generated connection settings out of Git.
Use Ctrl+C to stop development servers, then `npm run emulators:down` to stop the
emulators. Data in these disposable emulators should not be treated as durable.

If setup stalls, check Docker is running and ports 5173, 7071, 8080, and the
emulator storage ports are free. An API-connected label only confirms the health
endpoint; a successful persistence operation confirms that particular store works.
The fixtures and mocks never need an Azure connection, although the standard
`npm run dev` launcher waits for local emulators before starting the app.

## A ten-minute tour

1. **Data layer:** inspect either invented market and filter by source. These are
   examples, not real listings retrieved from Polymarket or Kalshi.
2. **Legal Registry:** inspect a descriptor. There are no criteria or legal
   conclusions behind it yet.
3. **Capabilities:** run the three mock services. The inputs are echoed and the
   outputs are synthetic. Then select **Storage examples**: create/update/read/delete
   a note, write/read/delete a preference, and upload/read/download/delete a small
   file. This capability really calls shared persistence. Each form keeps its own state.
4. **Core:** inspect the intended dependencies. There is no execution button
   because no algorithm has been implemented.
5. **Persistence:** inspect the resource catalogue and follow its link back to
   Storage examples. The catalogue does not probe storage connectivity.

Use unique sample keys when sharing a running instance. Preference rows with the
same partition/row pair and files with the same object key are overwritten, and anyone using the playground can delete them.
There is no authentication or per-person workspace in this scaffold.

## Where to look in the code

| Location                                   | Start here when working on...                                       |
| ------------------------------------------ | ------------------------------------------------------------------- |
| `apps/web/src/App.tsx`                     | Navigation, panel registration, overall shell                       |
| `apps/web/src/panels/`                     | Each service's independent playground                               |
| `apps/web/src/components/explorer.tsx`     | Loading/error/retry handling, actions, JSON results                 |
| `apps/web/src/api.ts`                      | Browser calls; all URLs stay relative to `/api`                     |
| `packages/contracts/src/`                  | Types shared by browser and API                                     |
| `apps/api/src/api/routes.ts`               | Complete endpoint inventory: method, path, handler                  |
| `apps/api/src/api/handlers/`               | HTTP handlers grouped by service                                    |
| `apps/api/src/api/http.ts`                 | Shared request validation, body limits, response/error handling     |
| `apps/api/src/composition.ts`              | Constructing and connecting services                                |
| `apps/api/src/domain/data/`                | Fixture readers and the future source-data boundary                 |
| `apps/api/src/domain/legal/`               | Metadata registry and reserved legal modules                        |
| `apps/api/src/domain/capabilities/`        | Three mock services and the working Storage examples capability     |
| `apps/api/src/domain/core/`                | The future algorithm's dependency contract                          |
| `apps/api/src/shared/`                     | Errors and validation used across components                        |
| `apps/api/src/infrastructure/persistence/` | Facade, ports, Azure adapters, resource initialization in one place |
| `apps/api/src/infrastructure/config.ts`    | Environment configuration                                           |
| `apps/api/tests/fakes.ts`                  | Test-only storage adapters; not a runtime persistence mode          |
| `infra/`, `scripts/`, `.github/workflows/` | Provisioning, local tooling, checks, releases                       |

A request travels from a panel, through `api.ts` and the Worker proxy, into an HTTP
handler. The handler validates it and calls a service from `composition.ts`.
For storage, the service uses a named persistence resource; only infrastructure
knows how Cosmos/Table/Blob work.

**Vocabulary:** a capability performs one job. The legal registry holds future
legal modules. The data layer owns source-data access. Core will coordinate them
to calculate signals. Persistence serves all of them and does not belong to Core.

## Add a mock capability

1. Add its input/output types and ID to the capability contracts in
   `packages/contracts/src/playground.ts`. Keep these example contracts small.
2. Create one service file under `domain/capabilities`. Validate its input and
   return an explicitly synthetic, deterministic result. Do not add a real API
   client or model invocation as part of scaffolding.
3. Add its descriptor and method in the capability factory. A future stateful
   service can use a factory closure; pass dependencies explicitly from the
   composition root rather than importing global mutable state.
4. Add a named handler in `api/handlers/capabilities.ts`, then add its method,
   path, and handler to `api/routes.ts`. Each row is registered with Azure Functions;
   descriptors do not dynamically execute code.
5. Add its input form dispatch in `CapabilitiesPanel.tsx`. The descriptor supplies
   the label/example for the current simple one-field forms. Use a dedicated form
   if a future capability needs richer inputs.
6. Cover a successful mock call, invalid inputs, and independence from storage.

## Follow the working Storage examples capability

Start at `domain/capabilities/storage-examples.ts`. It receives the shared
persistence service and exposes three groups of thin wrappers:

```ts
await services.capabilities.storageExamples.notes.create(note);
await services.capabilities.storageExamples.preferences.write(
  "team-a",
  "sample",
  "value",
);
await services.capabilities.storageExamples.files.write("sample", {
  bytes,
  contentType,
});
```

Each wrapper immediately returns the corresponding persistence operation.
The capability neither creates SDK clients nor duplicates storage logic.
External-input validation, note IDs/timestamps, and HTTP status codes belong in
`api/handlers/capabilities.ts`. Preference URLs explicitly include both partition and row keys:
`/api/preferences/{partitionKey}/{rowKey}`. In the UI all three forms live under **Capabilities → Storage examples**.

## Add or find an HTTP endpoint

`api/routes.ts` is the source of truth. Every endpoint has an explicit row:

```ts
{ name: "listSources", method: "GET", path: "data/sources", handler: data.listSources }
```

The Functions host adds the `/api` prefix. `api/functions.ts` registers the table
with `app.http`, applying Function-key authentication and common error handling.
Keep the reserved `zzUnmatchedEndpoint` fallback name: the host orders registrations
by function name, so it must follow the public endpoints. Real-host integration
tests guard against it shadowing valid requests.

The handler implementation is in `api/handlers/data.ts` in this example. Azure
fills `request.params` from placeholders such as `{id}`; query strings are read
from `request.query`.

To add an operation, write a named handler in the appropriate service file, add
its table row, and update the architecture endpoint reference. Use `readJson` or
`readBody` for bounded inputs. Return an `HttpResponseInit`; shared code supplies
headers and maps errors. Run backend unit tests and real Functions HTTP integration
tests when changing routes. The latter verify the platform's actual route selection.

## Add a legal placeholder

Add a descriptor in `domain/legal/index.ts` with a unique ID, title, description,
and `status: "placeholder"`. The list/detail endpoints and panel will discover it.
The `domain/legal/modules` directory reserves space for eventual module content.

Do not invent criteria, schemas, or an `execute()` method yet. Agree those with
the team first. The current descriptors are organisational placeholders, not
assertions that a particular rule applies to any trade or platform.

## Add a named persistence resource

The public catalogue is in `apps/api/src/infrastructure/persistence/service.ts`. Its helper factories
hide resource initialization. The three initial resources demonstrate the pattern:

```ts
const note = await persistence.documents.notes.read(id);
await persistence.keyValue.preferences.write(
  "team-a",
  "research-demo",
  "sample",
);
await persistence.objects.files.write("research-demo", { bytes, contentType });
```

1. Agree the stored data type. Shared browser/API types belong in contracts;
   backend-only stored types can stay with their owning component.
2. Add an application-owned physical resource name and a typed property to the
   catalogue, using the existing document, key-value, or object helper. Add the
   corresponding discovery metadata in `describe()`.
3. Inject that resource into the consuming service from `composition.ts`. Follow
   the Storage examples capability as an example. SDK imports belong only in infrastructure.
4. Test the resource using `createPersistence(fakeAdapters)` or a narrow resource
   fake. Add an emulator check if you change adapter behaviour.

Do not accept container or table names from browser input. A new HTTP operation
needs its own validation and route. Declaring a new resource does not itself make
it public or create cloud infrastructure. Resource initialization runs on first
use with the existing environment permissions.

Document updates replace the whole existing document and cannot change its ID.
Key-value operations require a partition key and row key; writes overwrite only
that pair. Object writes overwrite the selected object key. Reads return
`undefined` when missing, and deletes are idempotent. See
[architecture](architecture.md#shared-persistence-facade) for the full contract.

## Add a playground panel

Create a component in `apps/web/src/panels`, then add its ID, title, description,
and component to the `sections` catalogue in `App.tsx`. The shell supplies hash
navigation and preserves visited panels. Use `useResource`, `useAction`,
`ResourceState`, `Feedback`, and `JsonResult` for ordinary request handling.

Keep inputs labelled, buttons keyboard accessible, and results local to the
service. Label fixtures, mocks, placeholders, and real persistence accurately.
Use the existing CSS variables and system fonts; avoid adding a design framework
for a single panel.

## Check a change

```sh
npm run test:unit -w @pint/api   # backend and facade tests, no Docker
npm run test:unit -w @pint/web   # UI behaviour, no Docker
npm run check                  # lint, types, unit/script tests, production builds
npm run test:integration        # Worker runtime + Functions HTTP against local emulators
npm run emulators:down          # stop disposable integration-test emulators
```

After changing shared contracts, `npm run build -w @pint/contracts` refreshes the
compiled workspace package before focused tests. The full check does this for you.

Integration checks cover persistence CRUD, cleanup, source fixtures, registry
discovery, the three mock operations, and Core status. Also inspect a changed UI
at a desktop width and a narrow phone width. Prefer tests of observable behaviour
over tests that simply repeat the implementation.

Keep small changes focused. Read [architecture](architecture.md) when changing
boundaries. Publishing and cloud changes are separate work: see
[deployment](deployment.md) before touching a release. Existing workflows deploy
dev when a validated change reaches `main`; running local checks does not deploy.
