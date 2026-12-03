# pint

Prediction markets INsider Trading — full-stack starter.

React assets and an API proxy run on Cloudflare Workers. The proxy calls a keyed Azure Functions API; domain capabilities use Azure Cosmos DB, Table Storage, and Blob Storage through small persistence interfaces.

## Run locally

Install Node.js 22.23 or newer within the 22.x line and start Docker Desktop. Then:

```sh
npm ci
npm run local:setup
npm run emulators:up
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Local Functions run at port 7071. Stop the app with Ctrl+C; stop the disposable emulators with `npm run emulators:down`. The first emulator download and Functions Core Tools install are large and can take a few minutes. Local settings are generated and ignored by Git; existing settings are preserved.

The page demonstrates a Cosmos note, a Table preference, and a Blob upload/download. The demo preference and file are intentionally shared among visitors; there is no user sign-in. Only use sample data.

## Check changes

```sh
npm run check             # lint, types, frontend/backend unit tests, builds
npm run test:integration  # Worker runtime tests + real Functions HTTP tests with Azure emulators
npm run infra:check       # requires Azure CLI/Bicep; no Azure login or deployment
```

Integration tests create and clean up uniquely named records in all three stores. They start disposable emulators automatically; use `npm run emulators:down` afterward. The Cosmos emulator exercises persistence behavior, while mocked management tests exercise managed-identity container provisioning. Azure networking and RBAC are checked by deployed smoke tests.

## Structure

```text
apps/web/                 React, relative API client, Cloudflare Worker
apps/api/src/api/         HTTP registration, validation and responses
apps/api/src/domain/      core interfaces and independent capabilities
apps/api/src/infrastructure/  Azure adapters and configuration
packages/contracts/       shared API response types and size limit
infra/                    Azure Bicep and environment parameters
scripts/                  local development, tests, packaging and deployment
.github/workflows/        validation, automatic dev, manual prod/shared
```

The API composition root connects domain interfaces to adapters without a DI framework. The module strategy interface is a placeholder; there is no dynamic registry yet. See [architecture](docs/architecture.md) for the persistence API and resource-creation flow.

## Deploy

Follow [the manual deployment checklist](docs/deployment.md). It includes the exact subscription, resource groups, identity setup, GitHub settings, Cloudflare credentials, and first-release sequence.

- PRs require `CI / required` after branch protection is configured.
- Pushes to `main` validate and automatically deploy dev.
- Prod and shared Cosmos infrastructure use manual workflows on `main`.
- Every deployment runs validation before cloud changes and persistence smoke tests after code deployment.

Nothing is deployed simply by cloning or installing the project.

