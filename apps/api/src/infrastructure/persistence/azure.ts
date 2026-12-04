import { BlobServiceClient } from "@azure/storage-blob";
import { TableServiceClient, TableClient } from "@azure/data-tables";
import { CosmosClient } from "@azure/cosmos";
import { CosmosDBManagementClient } from "@azure/arm-cosmosdb";
import { DefaultAzureCredential } from "@azure/identity";
import type { Configuration } from "../config.js";
import type {
  Document,
  DocumentCollection,
  NoSqlStorage,
  ObjectStorage,
  KeyValueStorage,
} from "./ports.js";
import { initializer, isMissing } from "./initialize.js";

export function azurePersistence(config: Configuration) {
  const credential = new DefaultAzureCredential({
    managedIdentityClientId: config.clientId,
  });
  const blobs = config.local
    ? BlobServiceClient.fromConnectionString(config.storageConnection)
    : new BlobServiceClient(config.blobEndpoint, credential);
  const tables = config.local
    ? TableServiceClient.fromConnectionString(config.storageConnection, {
        allowInsecureConnection: true,
      })
    : new TableServiceClient(config.tableEndpoint, credential);
  const cosmos = new CosmosClient({
    endpoint: config.cosmosEndpoint,
    ...(config.local
      ? { key: config.cosmosKey }
      : { aadCredentials: credential }),
  });
  const management = config.local
    ? undefined
    : new CosmosDBManagementClient(credential, config.subscription);
  const database = cosmos.database(config.database);
  const initializeContainer = initializer(async (name) => {
    if (config.local)
      await database.containers.createIfNotExists({
        id: name,
        partitionKey: { paths: ["/id"] },
      });
    else {
      // Entra data-plane credentials cannot create Cosmos resources. Use ARM.
      try {
        await database.container(name).read();
      } catch (error) {
        if (!isMissing(error)) throw error;
        await management!.sqlResources.beginCreateUpdateSqlContainerAndWait(
          config.cosmosResourceGroup,
          config.cosmosAccount,
          config.database,
          name,
          {
            resource: {
              id: name,
              partitionKey: { paths: ["/id"], kind: "Hash" },
            },
            options: {},
          },
        );
      }
    }
    return database.container(name);
  });
  const nosql: NoSqlStorage = {
    createOrGetDatabase: initializer(async () => {
      if (config.local)
        await cosmos.databases.createIfNotExists({ id: config.database });
      else await database.read(); // Database is created by the code provisioning command before deployment.
      return {
        async createOrGetContainer<T extends Document>(
          name: string,
        ): Promise<DocumentCollection<T>> {
          const container = await initializeContainer(name);
          return {
            async create(document) {
              await container.items.create(document);
            },
            async update(id, document) {
              try {
                await container.item(id, id).replace(document);
                return true;
              } catch (error) {
                if (isMissing(error)) return false;
                throw error;
              }
            },
            async get(id) {
              try {
                const { resource } = await container.item(id, id).read<T>();
                if (!resource) return undefined;
                // Cosmos metadata is an adapter detail, not application data.
                const document = { ...resource };
                for (const key of [
                  "_rid",
                  "_self",
                  "_etag",
                  "_attachments",
                  "_ts",
                ])
                  Reflect.deleteProperty(document, key);
                return document;
              } catch (error) {
                if (isMissing(error)) return undefined;
                throw error;
              }
            },
            async delete(id) {
              try {
                await container.item(id, id).delete();
              } catch (error) {
                if (!isMissing(error)) throw error;
              }
            },
          };
        },
      };
    }).bind(null, config.database),
  };
  const objectStorage: ObjectStorage = {
    createOrGetContainer: initializer(async (name) => {
      const container = blobs.getContainerClient(name);
      await container.createIfNotExists();
      return {
        async put(key, object) {
          await container.getBlockBlobClient(key).uploadData(object.bytes, {
            blobHTTPHeaders: { blobContentType: object.contentType },
          });
        },
        async get(key) {
          try {
            const blob = container.getBlobClient(key);
            const response = await blob.download();
            const chunks: Buffer[] = [];
            for await (const chunk of response.readableStreamBody!)
              chunks.push(Buffer.from(chunk));
            return {
              bytes: Buffer.concat(chunks),
              contentType: response.contentType ?? "application/octet-stream",
            };
          } catch (error) {
            if (isMissing(error)) return undefined;
            throw error;
          }
        },
        async delete(key) {
          await container.deleteBlob(key).catch((error: unknown) => {
            if (!isMissing(error)) throw error;
          });
        },
      };
    }),
  };
  const kv: KeyValueStorage = {
    createOrGetTable: initializer(async (name) => {
      await tables.createTable(name);
      const table = config.local
        ? TableClient.fromConnectionString(config.storageConnection, name, {
            allowInsecureConnection: true,
          })
        : new TableClient(config.tableEndpoint, name, credential);
      return {
        async set(partitionKey, rowKey, value) {
          await table.upsertEntity({ partitionKey, rowKey, value }, "Replace");
        },
        async get(partitionKey, rowKey) {
          try {
            return (
              await table.getEntity<{ value: string }>(partitionKey, rowKey)
            ).value;
          } catch (error) {
            if (isMissing(error)) return undefined;
            throw error;
          }
        },
        async delete(partitionKey, rowKey) {
          try {
            await table.deleteEntity(partitionKey, rowKey);
          } catch (error) {
            if (!isMissing(error)) throw error;
          }
        },
      };
    }),
  };
  return { nosql, objects: objectStorage, kv };
}
