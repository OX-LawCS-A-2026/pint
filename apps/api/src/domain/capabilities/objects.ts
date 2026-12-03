import { MAX_OBJECT_BYTES } from "@pint/contracts";
import type { ObjectStorage, StoredObject } from "../core/persistence.js";
import { DomainError, validKey } from "../core/errors.js";
export function objects(storage: ObjectStorage) {
  return {
    async put(key: string, object: StoredObject) {
      key = validKey(key);
      if (object.bytes.byteLength > MAX_OBJECT_BYTES)
        throw new DomainError(
          "invalid_input",
          "Objects must be at most 1 MiB.",
        );
      await (await storage.createOrGetContainer("objects")).put(key, object);
    },
    async get(key: string) {
      key = validKey(key);
      const object = await (
        await storage.createOrGetContainer("objects")
      ).get(key);
      if (!object) throw new DomainError("not_found", "Object not found.");
      return object;
    },
    async delete(key: string) {
      await (
        await storage.createOrGetContainer("objects")
      ).delete(validKey(key));
    },
  };
}
