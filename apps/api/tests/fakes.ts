import { compose } from "../src/composition.js";
import { createPersistence } from "../src/infrastructure/persistence/service.js";
import type {
  Document,
  DocumentCollection,
  PersistenceAdapters,
  StoredObject,
} from "../src/infrastructure/persistence/ports.js";

/** Test-only adapters. Resource maps are isolated; reads behave like serialized storage. */
export function fakeAdapters(): PersistenceAdapters {
  const collections = new Map<string, Map<string, Document>>();
  const tables = new Map<string, Map<string, Map<string, string>>>();
  const containers = new Map<string, Map<string, StoredObject>>();
  return {
    nosql: {
      async createOrGetDatabase() {
        return {
          async createOrGetContainer<T extends Document>(
            name: string,
          ): Promise<DocumentCollection<T>> {
            let records = collections.get(name);
            if (!records) collections.set(name, (records = new Map()));
            const data = records;
            return {
              async create(document) {
                if (data.has(document.id))
                  throw new Error("Document already exists.");
                data.set(document.id, structuredClone(document));
              },
              async get(id) {
                // A collection's generic type is fixed by the application catalogue.
                return structuredClone(data.get(id)) as T | undefined;
              },
              async update(id, document) {
                if (!data.has(id)) return false;
                data.set(id, structuredClone(document));
                return true;
              },
              async delete(id) {
                data.delete(id);
              },
            };
          },
        };
      },
    },
    kv: {
      async createOrGetTable(name) {
        let values = tables.get(name);
        if (!values) tables.set(name, (values = new Map()));
        const data = values;
        return {
          async set(partitionKey, rowKey, value) {
            let rows = data.get(partitionKey);
            if (!rows) data.set(partitionKey, (rows = new Map()));
            rows.set(rowKey, value);
          },
          async get(partitionKey, rowKey) {
            return data.get(partitionKey)?.get(rowKey);
          },
          async delete(partitionKey, rowKey) {
            data.get(partitionKey)?.delete(rowKey);
          },
        };
      },
    },
    objects: {
      async createOrGetContainer(name) {
        let objects = containers.get(name);
        if (!objects) containers.set(name, (objects = new Map()));
        const data = objects;
        return {
          async put(key, value) {
            data.set(key, structuredClone(value));
          },
          async get(key) {
            return structuredClone(data.get(key));
          },
          async delete(key) {
            data.delete(key);
          },
        };
      },
    },
  };
}
export function fakeServices() {
  return compose({
    persistence: createPersistence(fakeAdapters),
  });
}
