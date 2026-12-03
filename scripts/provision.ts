import { CosmosDBManagementClient } from "@azure/arm-cosmosdb";
import { DefaultAzureCredential } from "@azure/identity";
import { readFile } from "node:fs/promises";
const config = JSON.parse(
  await readFile(new URL("../infra/config.json", import.meta.url), "utf8"),
) as { subscriptionId: string; sharedResourceGroup: string };
export async function createOrGetDatabase(
  client: CosmosDBManagementClient,
  account: string,
  environment: string,
) {
  const database = `pint-${environment}`;
  try {
    return await client.sqlResources.getSqlDatabase(
      config.sharedResourceGroup,
      account,
      database,
    );
  } catch (error) {
    if (!(
      error &&
      typeof error === "object" &&
      "statusCode" in error &&
      error.statusCode === 404
    ))
      throw error;
    // Shared throughput belongs to the database, never to individual containers.
    return client.sqlResources.beginCreateUpdateSqlDatabaseAndWait(
      config.sharedResourceGroup,
      account,
      database,
      { resource: { id: database }, options: { throughput: 400 } },
    );
  }
}
const environment = process.env.PINT_ENVIRONMENT;
const account = process.env.COSMOS_ACCOUNT;
if (!environment || !["dev", "prod"].includes(environment) || !account)
  throw new Error("Set PINT_ENVIRONMENT=dev|prod and COSMOS_ACCOUNT.");
await createOrGetDatabase(
  new CosmosDBManagementClient(
    new DefaultAzureCredential(),
    config.subscriptionId,
  ),
  account,
  environment,
);
console.log(`Database pint-${environment} is ready.`);
