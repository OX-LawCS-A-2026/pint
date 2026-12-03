export function required(
  name: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const value = env[name];
  if (!value) throw new Error(`Missing configuration: ${name}`);
  return value;
}
export function configuration(env: NodeJS.ProcessEnv = process.env) {
  const environment = required("PINT_ENVIRONMENT", env);
  if (!["local", "dev", "prod"].includes(environment))
    throw new Error("Invalid PINT_ENVIRONMENT.");
  return {
    local: environment === "local",
    database: `pint-${environment}`,
    cosmosEndpoint: required("COSMOS_ENDPOINT", env),
    cosmosAccount:
      environment === "local" ? "" : required("COSMOS_ACCOUNT", env),
    subscription:
      environment === "local" ? "" : required("AZURE_SUBSCRIPTION_ID", env),
    cosmosResourceGroup: "rg-pint-shared",
    storageConnection:
      environment === "local"
        ? required("DATA_STORAGE_CONNECTION_STRING", env)
        : "",
    cosmosKey: environment === "local" ? required("COSMOS_KEY", env) : "",
    blobEndpoint: environment === "local" ? "" : required("BLOB_ENDPOINT", env),
    tableEndpoint:
      environment === "local" ? "" : required("TABLE_ENDPOINT", env),
    clientId: env.AZURE_CLIENT_ID,
  };
}
export type Configuration = ReturnType<typeof configuration>;
