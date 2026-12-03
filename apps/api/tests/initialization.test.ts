import { describe, it, expect, vi } from "vitest";
import { initializer } from "../src/infrastructure/persistence/initialize.js";
describe("idempotent resource initialization", () => {
  it("coalesces concurrent calls and caches successful initialization", async () => {
    const create = vi.fn(async (name: string) => ({ name }));
    const get = initializer(create);
    const [a, b] = await Promise.all([get("notes"), get("notes")]);
    expect(a).toBe(b);
    await get("notes");
    expect(create).toHaveBeenCalledTimes(1);
  });
  it("retries failed initialization without hiding permission failures", async () => {
    const create = vi
      .fn()
      .mockRejectedValueOnce(new Error("forbidden"))
      .mockResolvedValue("ok");
    const get = initializer(create);
    await expect(get("notes")).rejects.toThrow("forbidden");
    expect(await get("notes")).toBe("ok");
    expect(create).toHaveBeenCalledTimes(2);
  });
});
