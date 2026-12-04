import type { Note, PersistenceInfo } from "@pint/contracts";
import { DomainError } from "../../shared/errors.js";
import type { Document, PersistenceAdapters, StoredObject } from "./ports.js";

export type { StoredObject } from "./ports.js";

export interface DocumentResource<T extends Document> {
  create(document: T): Promise<void>;
  read(id: string): Promise<T | undefined>;
  /** Full replacement. The ID cannot change; a missing document is an error. */
  update(id: string, document: T): Promise<void>;
  delete(id: string): Promise<void>;
}
export interface KeyValueResource {
  write(partitionKey: string, rowKey: string, value: string): Promise<void>;
  read(partitionKey: string, rowKey: string): Promise<string | undefined>;
  delete(partitionKey: string, rowKey: string): Promise<void>;
}
export interface ObjectResource {
  write(key: string, object: StoredObject): Promise<void>;
  read(key: string): Promise<StoredObject | undefined>;
  delete(key: string): Promise<void>;
}

// The catalogue is application-owned. These names preserve the starter's data.
const resources = {
  notes: "notes",
  preferences: "preferences",
  files: "objects",
} as const;

export function createPersistence(factory: () => PersistenceAdapters) {
  let adapters: PersistenceAdapters | undefined;
  // Configuration and clients are resolved only on the first storage operation.
  // If configuration fails, the next operation can retry.
  const storage = () => (adapters ??= factory());
  function documents<T extends Document>(name: string): DocumentResource<T> {
    const collection = async () =>
      (await storage().nosql.createOrGetDatabase()).createOrGetContainer<T>(
        name,
      );
    return {
      async create(document) {
        await (await collection()).create(document);
      },
      async read(id) {
        return (await collection()).get(id);
      },
      async update(id, document) {
        if (document.id !== id)
          throw new DomainError("invalid_input", "Document IDs cannot change.");
        if (!(await (await collection()).update(id, document)))
          throw new DomainError("not_found", "Document not found.");
      },
      async delete(id) {
        await (await collection()).delete(id);
      },
    };
  }
  function keyValue(name: string): KeyValueResource {
    const table = () => storage().kv.createOrGetTable(name);
    return {
      async write(partitionKey, rowKey, value) {
        await (await table()).set(partitionKey, rowKey, value);
      },
      async read(partitionKey, rowKey) {
        return (await table()).get(partitionKey, rowKey);
      },
      async delete(partitionKey, rowKey) {
        await (await table()).delete(partitionKey, rowKey);
      },
    };
  }
  function objects(name: string): ObjectResource {
    const container = () => storage().objects.createOrGetContainer(name);
    return {
      async write(key, object) {
        await (await container()).put(key, object);
      },
      async read(key) {
        return (await container()).get(key);
      },
      async delete(key) {
        await (await container()).delete(key);
      },
    };
  }
  return {
    documents: { notes: documents<Note>(resources.notes) },
    keyValue: { preferences: keyValue(resources.preferences) },
    objects: { files: objects(resources.files) },
    describe(): PersistenceInfo {
      return {
        implementation: "azure",
        description:
          "Real storage operations. Local development uses Azure emulators.",
        resources: [
          {
            path: "documents.notes",
            store: "Cosmos DB",
            resource: resources.notes,
            operations: ["create", "read", "update", "delete"],
          },
          {
            path: "keyValue.preferences",
            store: "Table Storage",
            resource: resources.preferences,
            operations: ["write", "read", "delete"],
          },
          {
            path: "objects.files",
            store: "Blob Storage",
            resource: resources.files,
            operations: ["write", "read", "delete"],
          },
        ],
      };
    },
  };
}
export type Persistence = ReturnType<typeof createPersistence>;
