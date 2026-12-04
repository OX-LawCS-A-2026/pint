import { describe, expect, it, vi } from "vitest";
import { createPersistence } from "../src/infrastructure/persistence/service.js";
import { fakeAdapters } from "./fakes.js";

const note = {
  id: "same-key",
  text: "initial",
  createdAt: "2026-11-01T00:00:00Z",
};
describe("shared persistence facade", () => {
  it("keeps construction and discovery storage-free, then shares one adapter instance", async () => {
    const factory = vi.fn(fakeAdapters);
    const persistence = createPersistence(factory);
    expect(persistence.describe().resources).toHaveLength(3);
    expect(factory).not.toHaveBeenCalled();
    await Promise.all([
      persistence.documents.notes.read("missing"),
      persistence.keyValue.preferences.read("partition-a", "missing"),
      persistence.objects.files.read("missing"),
    ]);
    expect(factory).toHaveBeenCalledOnce();
  });
  it("retries failed adapter creation without swallowing errors", async () => {
    const factory = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new Error("configuration missing");
      })
      .mockImplementation(fakeAdapters);
    const persistence = createPersistence(factory);
    await expect(persistence.documents.notes.read("missing")).rejects.toThrow(
      "configuration missing",
    );
    expect(await persistence.documents.notes.read("missing")).toBeUndefined();
    expect(factory).toHaveBeenCalledTimes(2);
  });
  it("preserves physical resource names and keeps the same key isolated across stores", async () => {
    const adapters = fakeAdapters();
    const database = await adapters.nosql.createOrGetDatabase();
    await (await database.createOrGetContainer("notes")).create(note);
    await (
      await adapters.kv.createOrGetTable("preferences")
    ).set("partition-a", note.id, "setting");
    const object = {
      bytes: new Uint8Array([0, 255]),
      contentType: "application/octet-stream",
    };
    await (
      await adapters.objects.createOrGetContainer("objects")
    ).put(note.id, object);
    const persistence = createPersistence(() => adapters);
    expect(await persistence.documents.notes.read(note.id)).toEqual(note);
    expect(
      await persistence.keyValue.preferences.read("partition-a", note.id),
    ).toBe("setting");
    expect(await persistence.objects.files.read(note.id)).toEqual(object);
    await persistence.documents.notes.delete(note.id);
    expect(
      await persistence.keyValue.preferences.read("partition-a", note.id),
    ).toBe("setting");
    expect(await persistence.objects.files.read(note.id)).toEqual(object);
  });
  it("isolates the same row key across caller-selected partitions", async () => {
    const values = createPersistence(fakeAdapters).keyValue.preferences;
    await values.write("team-a", "theme", "green");
    await values.write("team-b", "theme", "blue");
    await values.write("team-a", "theme", "teal");
    expect(await values.read("team-a", "theme")).toBe("teal");
    expect(await values.read("team-b", "theme")).toBe("blue");
    expect(await values.read("team-c", "theme")).toBeUndefined();
    await values.delete("team-a", "theme");
    await values.delete("team-a", "theme");
    expect(await values.read("team-a", "theme")).toBeUndefined();
    expect(await values.read("team-b", "theme")).toBe("blue");
  });
  it("replaces existing documents without creating missing IDs or changing IDs", async () => {
    const { notes } = createPersistence(fakeAdapters).documents;
    await notes.create(note);
    await expect(notes.create(note)).rejects.toThrow("already exists");
    await notes.update(note.id, { ...note, text: "replacement" });
    expect(await notes.read(note.id)).toEqual({ ...note, text: "replacement" });
    await expect(
      notes.update(note.id, { ...note, id: "other" }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    await expect(
      notes.update("missing", { ...note, id: "missing" }),
    ).rejects.toMatchObject({ code: "not_found" });
    expect(await notes.read("missing")).toBeUndefined();
  });
  it("overwrites keyed values and binary objects; missing deletes are idempotent", async () => {
    const persistence = createPersistence(fakeAdapters);
    const values = persistence.keyValue.preferences;
    const files = persistence.objects.files;
    await values.write("partition-a", "sample", "one");
    await values.write("partition-a", "sample", "two");
    expect(await values.read("partition-a", "sample")).toBe("two");
    await files.write("sample", {
      bytes: new Uint8Array([1]),
      contentType: "text/plain",
    });
    const replacement = {
      bytes: new Uint8Array([0, 255, 2]),
      contentType: "application/octet-stream",
    };
    await files.write("sample", replacement);
    expect(await files.read("sample")).toEqual(replacement);
    for (let attempt = 0; attempt < 2; attempt++) {
      await values.delete("partition-a", "sample");
      await files.delete("sample");
      await persistence.documents.notes.delete("sample");
    }
    expect(await values.read("partition-a", "sample")).toBeUndefined();
    expect(await files.read("sample")).toBeUndefined();
  });
});
