import { describe, it, expect } from "vitest";
import { fakeServices } from "./fakes.js";
import { MAX_OBJECT_BYTES } from "@pint/contracts";
describe("persistence capabilities", () => {
  it("creates, reads and deletes a note with deterministic metadata", async () => {
    const services = fakeServices();
    const note = await services.notes.create("hello");
    expect(note).toEqual({
      id: "note-1",
      text: "hello",
      createdAt: "2026-12-03T00:00:00.000Z",
    });
    expect(await services.notes.get(note.id)).toEqual(note);
    await services.notes.delete(note.id);
    await expect(services.notes.get(note.id)).rejects.toMatchObject({
      code: "not_found",
    });
  });
  it("rejects invalid notes and keys", async () => {
    const services = fakeServices();
    for (const text of ["", "  ", 42, "x".repeat(2001)])
      await expect(services.notes.create(text)).rejects.toMatchObject({
        code: "invalid_input",
      });
    await expect(
      services.preferences.set("../bad", "value"),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });
  it("replaces and removes a preference", async () => {
    const { preferences } = fakeServices();
    await preferences.set("color", "green");
    await preferences.set("color", "blue");
    expect(await preferences.get("color")).toEqual({
      key: "color",
      value: "blue",
    });
    await preferences.delete("color");
    await expect(preferences.get("color")).rejects.toMatchObject({
      code: "not_found",
    });
  });
  it("round-trips binary objects and enforces the size limit", async () => {
    const { objects } = fakeServices();
    const object = {
      bytes: new Uint8Array([0, 255, 12]),
      contentType: "application/octet-stream",
    };
    await objects.put("example", object);
    expect(await objects.get("example")).toEqual(object);
    await expect(
      objects.put("large", {
        ...object,
        bytes: new Uint8Array(MAX_OBJECT_BYTES + 1),
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    await objects.delete("example");
    await objects.delete("example");
    await expect(objects.get("example")).rejects.toMatchObject({
      code: "not_found",
    });
  });
});
