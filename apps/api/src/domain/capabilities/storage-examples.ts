import type { Note } from "@pint/contracts";
import type {
  Persistence,
  StoredObject,
} from "../../infrastructure/persistence/service.js";

/** Working example capability: each operation simply calls shared persistence. */
export function createStorageExamples(persistence: Persistence) {
  return {
    notes: {
      create: (note: Note) => persistence.documents.notes.create(note),
      read: (id: string) => persistence.documents.notes.read(id),
      update: (id: string, note: Note) =>
        persistence.documents.notes.update(id, note),
      delete: (id: string) => persistence.documents.notes.delete(id),
    },
    preferences: {
      write: (partitionKey: string, rowKey: string, value: string) =>
        persistence.keyValue.preferences.write(partitionKey, rowKey, value),
      read: (partitionKey: string, rowKey: string) =>
        persistence.keyValue.preferences.read(partitionKey, rowKey),
      delete: (partitionKey: string, rowKey: string) =>
        persistence.keyValue.preferences.delete(partitionKey, rowKey),
    },
    files: {
      write: (key: string, object: StoredObject) =>
        persistence.objects.files.write(key, object),
      read: (key: string) => persistence.objects.files.read(key),
      delete: (key: string) => persistence.objects.files.delete(key),
    },
  };
}
