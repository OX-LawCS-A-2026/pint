import { describe, it, expect } from "vitest";
import { fakeServices } from "./fakes.js";

describe("Storage examples capability", () => {
  it("delegates document CRUD to the same shared persistence instance", async () => {
    const services = fakeServices();
    const { notes } = services.capabilities.storageExamples;
    const note = {
      id: "note-1",
      text: "hello",
      createdAt: "2026-12-03T00:00:00.000Z",
    };
    await notes.create(note);
    expect(await services.persistence.documents.notes.read(note.id)).toEqual(
      note,
    );
    await notes.update(note.id, { ...note, text: "updated" });
    expect(await notes.read(note.id)).toEqual({ ...note, text: "updated" });
    await notes.delete(note.id);
    expect(await notes.read(note.id)).toBeUndefined();
    await expect(notes.update(note.id, note)).rejects.toMatchObject({
      code: "not_found",
    });
  });
  it("delegates keyed-value overwrites, reads and deletes to shared persistence", async () => {
    const services = fakeServices();
    const { preferences } = services.capabilities.storageExamples;
    await preferences.write("team-a", "color", "green");
    await preferences.write("team-a", "color", "blue");
    expect(
      await services.persistence.keyValue.preferences.read("team-a", "color"),
    ).toBe("blue");
    expect(await preferences.read("team-a", "color")).toBe("blue");
    await preferences.delete("team-a", "color");
    expect(await preferences.read("team-a", "color")).toBeUndefined();
  });
  it("delegates binary objects without transforming bytes or content type", async () => {
    const services = fakeServices();
    const { files } = services.capabilities.storageExamples;
    const object = {
      bytes: new Uint8Array([0, 255, 12]),
      contentType: "application/octet-stream",
    };
    await files.write("example", object);
    expect(await services.persistence.objects.files.read("example")).toEqual(
      object,
    );
    expect(await files.read("example")).toEqual(object);
    await files.delete("example");
    await files.delete("example");
    expect(await files.read("example")).toBeUndefined();
  });
});
