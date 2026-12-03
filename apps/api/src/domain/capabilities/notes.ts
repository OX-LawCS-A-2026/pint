import type { Note } from "@pint/contracts";
import type { NoSqlStorage } from "../core/persistence.js";
import { DomainError, validKey, validText } from "../core/errors.js";
export function notes(
  storage: NoSqlStorage,
  id: () => string = () => crypto.randomUUID(),
  now = () => new Date(),
) {
  const collection = async () =>
    (await storage.createOrGetDatabase()).createOrGetContainer<Note>("notes");
  return {
    async create(text: unknown): Promise<Note> {
      const note = {
        id: id(),
        text: validText(text, 2000),
        createdAt: now().toISOString(),
      };
      await (await collection()).create(note);
      return note;
    },
    async get(id: string): Promise<Note> {
      const note = await (await collection()).get(validKey(id));
      if (!note) throw new DomainError("not_found", "Note not found.");
      return note;
    },
    async delete(id: string) {
      await (await collection()).delete(validKey(id));
    },
  };
}
