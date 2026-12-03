import { describe, it, expect, vi } from "vitest";
import { HttpRequest } from "@azure/functions";
import { handler } from "../src/api/handler.js";
import { fakeServices } from "./fakes.js";
function request(path: string, method = "GET", body?: string) {
  return new HttpRequest({
    url: `http://localhost/api/${path}`,
    method,
    ...(body === undefined ? {} : { body: { string: body } }),
  });
}
describe("HTTP boundary", () => {
  it("serves health without resolving cloud dependencies", async () => {
    const getServices = vi.fn(() => {
      throw new Error("should not initialize");
    });
    expect(
      (await handler(getServices)(request("health"), { error: vi.fn() }))
        .jsonBody,
    ).toEqual({ status: "ok", service: "pint-api" });
    expect(getServices).not.toHaveBeenCalled();
  });
  it("maps validation, missing records and unsupported methods", async () => {
    const handle = handler(fakeServices);
    const context = { error: vi.fn() };
    expect(
      (await handle(request("notes", "POST", "{broken"), context)).status,
    ).toBe(400);
    expect(
      (await handle(request("notes", "POST", "null"), context)).status,
    ).toBe(400);
    expect((await handle(request("notes/missing"), context)).status).toBe(404);
    expect((await handle(request("not-an-endpoint"), context)).status).toBe(
      404,
    );
    expect((await handle(request("notes", "PATCH"), context)).status).toBe(405);
    expect(
      (
        await handle(
          request("objects/big", "PUT", "x".repeat(1024 * 1024 + 1)),
          context,
        )
      ).status,
    ).toBe(400);
  });
  it("does not leak infrastructure exceptions", async () => {
    const error = vi.fn();
    const response = await handler(() => {
      throw new Error("secret connection string");
    })(request("notes", "POST", '{"text":"ok"}'), { error });
    expect(response.status).toBe(500);
    expect(JSON.stringify(response.jsonBody)).not.toContain("secret");
    expect(error).toHaveBeenCalledOnce();
  });
});
