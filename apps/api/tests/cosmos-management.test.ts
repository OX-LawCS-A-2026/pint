import { describe, it, expect, vi, beforeEach } from "vitest";
const mocks = vi.hoisted(() => ({
  readDatabase: vi.fn(),
  readContainer: vi.fn(),
  createContainer: vi.fn(),
  createLocal: vi.fn(),
  read: vi.fn(),
  replace: vi.fn(),
}));
vi.mock("@azure/cosmos", () => ({
  CosmosClient: class {
    database() {
      return {
        read: mocks.readDatabase,
        container: () => ({
          read: mocks.readContainer,
          items: { create: vi.fn() },
          item: () => ({ read: mocks.read, replace: mocks.replace }),
        }),
        containers: { createIfNotExists: mocks.createLocal },
      };
    }
  },
}));
vi.mock("@azure/arm-cosmosdb", () => ({
  CosmosDBManagementClient: class {
    sqlResources = {
      beginCreateUpdateSqlContainerAndWait: mocks.createContainer,
    };
  },
}));
import { azurePersistence } from "../src/infrastructure/persistence/azure.js";
import { configuration } from "../src/infrastructure/config.js";
const config = configuration({
  PINT_ENVIRONMENT: "dev",
  COSMOS_ENDPOINT: "https://example.documents.azure.com",
  COSMOS_ACCOUNT: "example",
  AZURE_SUBSCRIPTION_ID: "test",
  BLOB_ENDPOINT: "https://example.blob.core.windows.net",
  TABLE_ENDPOINT: "https://example.table.core.windows.net",
});
beforeEach(() => {
  vi.resetAllMocks();
  mocks.readDatabase.mockResolvedValue({});
  mocks.readContainer.mockRejectedValue({ code: 404 });
  mocks.createContainer.mockResolvedValue({});
});
describe("Cosmos managed identity provisioning", () => {
  it("creates a missing container through ARM with inherited throughput", async () => {
    const database = await azurePersistence(config).nosql.createOrGetDatabase();
    await Promise.all([
      database.createOrGetContainer("notes"),
      database.createOrGetContainer("notes"),
    ]);
    expect(mocks.createContainer).toHaveBeenCalledExactlyOnceWith(
      "rg-pint-shared",
      "example",
      "pint-dev",
      "notes",
      {
        resource: {
          id: "notes",
          partitionKey: { paths: ["/id"], kind: "Hash" },
        },
        options: {},
      },
    );
    expect(mocks.createLocal).not.toHaveBeenCalled();
  });
  it("does not provision over permission failures or existing containers", async () => {
    mocks.readContainer.mockResolvedValue({});
    await (
      await azurePersistence(config).nosql.createOrGetDatabase()
    ).createOrGetContainer("notes");
    expect(mocks.createContainer).not.toHaveBeenCalled();
    mocks.readContainer.mockRejectedValue({ code: 403 });
    await expect(
      (
        await azurePersistence(config).nosql.createOrGetDatabase()
      ).createOrGetContainer("notes"),
    ).rejects.toEqual({ code: 403 });
    expect(mocks.createContainer).not.toHaveBeenCalled();
  });
  it("keeps provider metadata out of application reads", async () => {
    const note = { id: "sample", text: "example", createdAt: "2026-11-01" };
    const resource = {
      ...note,
      _rid: "provider-id",
      _self: "provider-path",
      _etag: "version",
      _attachments: "attachments/",
      _ts: 123,
    };
    mocks.read.mockResolvedValue({ resource });
    const collection = await (
      await azurePersistence(config).nosql.createOrGetDatabase()
    ).createOrGetContainer<typeof note>("notes");
    expect(await collection.get(note.id)).toEqual(note);
    expect(resource._rid).toBe("provider-id");
  });
  it("replaces existing documents and distinguishes missing records from permission failures", async () => {
    const note = { id: "sample", text: "replacement" };
    const collection = await (
      await azurePersistence(config).nosql.createOrGetDatabase()
    ).createOrGetContainer<typeof note>("notes");
    mocks.replace.mockResolvedValue({});
    expect(await collection.update(note.id, note)).toBe(true);
    expect(mocks.replace).toHaveBeenCalledWith(note);
    mocks.replace.mockRejectedValue({ code: 404 });
    expect(await collection.update(note.id, note)).toBe(false);
    mocks.replace.mockRejectedValue({ code: 403 });
    await expect(collection.update(note.id, note)).rejects.toEqual({
      code: 403,
    });
  });
});
