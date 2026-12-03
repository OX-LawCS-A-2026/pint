import type { Note } from "@pint/contracts";
import type {
  Document,
  DocumentCollection,
  DocumentDatabase,
  NoSqlStorage,
  KeyValueStorage,
  ObjectStorage,
  StoredObject,
} from "../src/domain/core/persistence.js";
import { notes } from "../src/domain/capabilities/notes.js";
import { preferences } from "../src/domain/capabilities/preferences.js";
import { objects } from "../src/domain/capabilities/objects.js";
export function fakeServices() {
  const documents = new Map<string, Note>();
  const values = new Map<string, string>();
  const files = new Map<string, StoredObject>();
  const collection: DocumentCollection<Note> = {
    async create(note) {
      documents.set(note.id, note);
    },
    async get(id) {
      return documents.get(id);
    },
    async delete(id) {
      documents.delete(id);
    },
  };
  // The generic collection is the only cast: this fake deliberately supports the notes collection only.
  const database: DocumentDatabase = {
    async createOrGetContainer<T extends Document>() {
      return collection as unknown as DocumentCollection<T>;
    },
  };
  const nosql: NoSqlStorage = {
    async createOrGetDatabase() {
      return database;
    },
  };
  const kv: KeyValueStorage = {
    async createOrGetTable() {
      return {
        async set(key, value) {
          values.set(key, value);
        },
        async get(key) {
          return values.get(key);
        },
        async delete(key) {
          values.delete(key);
        },
      };
    },
  };
  const storage: ObjectStorage = {
    async createOrGetContainer() {
      return {
        async put(key, value) {
          files.set(key, value);
        },
        async get(key) {
          return files.get(key);
        },
        async delete(key) {
          files.delete(key);
        },
      };
    },
  };
  return {
    notes: notes(
      nosql,
      () => "note-1",
      () => new Date("2026-12-03T00:00:00Z"),
    ),
    preferences: preferences(kv),
    objects: objects(storage),
  };
}
