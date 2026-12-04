# pint

Prediction markets INsider Trading — a research scaffold and service playground.

React assets and an API proxy run on Cloudflare Workers. The proxy calls a keyed Azure Functions API; a shared persistence facade uses Azure Cosmos DB, Table Storage, and Blob Storage. Data, Legal Registry, Capabilities, and Core have separate extension points.

## Run locally

Install Node.js 22.23 or newer within the 22.x line and start Docker Desktop. Then:

```sh
npm ci
npm run local:setup
npm run emulators:up
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Local Functions run at port 7071. Stop the app with Ctrl+C; stop the disposable emulators with `npm run emulators:down`. The first emulator download and Functions Core Tools install are large and can take a few minutes. Local settings are generated and ignored by Git; existing settings are preserved.

Explore the five workspaces independently:

| Workspace      | What works today                                                                      |
| -------------- | ------------------------------------------------------------------------------------- |
| Data layer     | Browse two synthetic market fixtures and source adapter placeholders                  |
| Legal Registry | Inspect metadata-only module placeholders                                             |
| Capabilities   | Run three mocks, plus Storage examples for real note, preference, and file operations |
| Core           | Inspect the future coordinator's dependencies and unimplemented status                |
| Persistence    | Inspect the shared storage resource catalogue and open Storage examples               |

This scaffold does not ingest market data, evaluate legal criteria, or calculate
signals. Market fixtures and the three analysis mocks are explicitly synthetic.
Storage examples and persistence operations are
real and records are shared among visitors; there is no user sign-in. Use sample
data and keys only.

New to the project? Start with the [developer walkthrough](docs/contributing.md).

## Check changes

```sh
npm run check             # lint, types, frontend/backend unit tests, builds
npm run test:integration  # Worker runtime tests + real Functions HTTP tests with Azure emulators
npm run infra:check       # requires Azure CLI/Bicep; no Azure login or deployment
```

Integration tests exercise the playground API and create, update, read, and clean up uniquely named records across all three stores. They start disposable emulators automatically; use `npm run emulators:down` afterward. The Cosmos emulator exercises persistence behavior, while mocked management tests exercise managed-identity container provisioning. Azure networking and RBAC are checked by deployed smoke tests.

## Structure

```text
apps/web/                                 React, relative API client, Worker
apps/api/src/api/routes.ts                explicit method/path/handler inventory
apps/api/src/api/handlers/                HTTP handlers grouped by service
apps/api/src/api/http.ts                  shared HTTP body limits and errors
apps/api/src/domain/                      data, legal, capabilities, future core
apps/api/src/shared/                      shared errors and validation
apps/api/src/infrastructure/persistence/  facade, ports, Azure adapters together
apps/api/src/infrastructure/config.ts     environment configuration
packages/contracts/                       shared API types and size limit
infra/                                    Azure Bicep and environment parameters
scripts/                                  local tooling, tests and deployment
.github/workflows/                        validation and releases
```

The composition root connects components through explicit dependency injection.
All components can receive the same typed persistence service. Storage examples
is a working capability that delegates notes, preference, and file operations to
that service, for example
`persistence.documents.notes.read(id)`. SDK clients are created lazily on actual
storage use. See [architecture](docs/architecture.md) for boundaries, endpoints,
persistence semantics, and the resource-creation flow.

## Deploy

Follow [the manual deployment checklist](docs/deployment.md). It includes the exact subscription, resource groups, identity setup, GitHub settings, Cloudflare credentials, and first-release sequence.

- PRs require `CI / required` after branch protection is configured.
- Pushes to `main` validate and automatically deploy dev.
- Prod and shared Cosmos infrastructure use manual workflows on `main`.
- Every deployment runs validation before cloud changes and persistence smoke tests after code deployment.

Nothing is deployed simply by cloning or installing the project.
