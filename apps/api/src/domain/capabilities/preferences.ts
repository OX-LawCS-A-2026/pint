import type { KeyValueStorage } from "../core/persistence.js";
import { DomainError, validKey, validText } from "../core/errors.js";
export function preferences(storage: KeyValueStorage) {
  return {
    async set(key: string, value: unknown) {
      key = validKey(key);
      const text = validText(value, 1000);
      await (await storage.createOrGetTable("preferences")).set(key, text);
      return { key, value: text };
    },
    async get(key: string) {
      key = validKey(key);
      const value = await (
        await storage.createOrGetTable("preferences")
      ).get(key);
      if (value === undefined)
        throw new DomainError("not_found", "Preference not found.");
      return { key, value };
    },
    async delete(key: string) {
      await (
        await storage.createOrGetTable("preferences")
      ).delete(validKey(key));
    },
  };
}
