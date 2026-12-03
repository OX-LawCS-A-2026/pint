import { mkdir, writeFile, access } from "node:fs/promises";
const key = "cGludC1sb2NhbC1kZXZlbG9wbWVudC1vbmx5LWFjY291bnQta2V5";
export const localValues = {
  FUNCTIONS_WORKER_RUNTIME: "node",
  PINT_ENVIRONMENT: "local",
  AzureWebJobsStorage: `DefaultEndpointsProtocol=http;AccountName=pint;AccountKey=${key};BlobEndpoint=http://127.0.0.1:10000/pint;QueueEndpoint=http://127.0.0.1:10001/pint;TableEndpoint=http://127.0.0.1:10002/pint;`,
  DATA_STORAGE_CONNECTION_STRING: `DefaultEndpointsProtocol=http;AccountName=pint;AccountKey=${key};BlobEndpoint=http://127.0.0.1:10000/pint;TableEndpoint=http://127.0.0.1:10002/pint;`,
  COSMOS_ENDPOINT: "http://127.0.0.1:8081",
  COSMOS_KEY: key,
};
export async function setup() {
  await mkdir("apps/api", { recursive: true });
  for (const [path, content] of [
    [
      "apps/api/local.settings.json",
      JSON.stringify({ IsEncrypted: false, Values: localValues }, null, 2),
    ],
    ["apps/web/.dev.vars", 'AZURE_FUNCTION_KEY=""\n'],
  ]) {
    try {
      await access(path);
    } catch {
      await writeFile(path, `${content}\n`);
    }
  }
}
if (process.argv[1]?.endsWith("local-setup.mjs")) {
  await setup();
  console.log("Local settings are ready; existing files were preserved.");
}
