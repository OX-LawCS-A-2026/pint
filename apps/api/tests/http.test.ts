import { describe, it, expect, vi } from "vitest";
import { HttpRequest } from "@azure/functions";
import { testApi } from "./test-http.js";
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
      (await testApi(getServices)(request("health"), { error: vi.fn() }))
        .jsonBody,
    ).toEqual({ status: "ok", service: "pint-api" });
    expect(getServices).not.toHaveBeenCalled();
  });
  it("maps validation, missing records and unsupported methods", async () => {
    const handle = testApi(fakeServices);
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
  it("validates Storage examples at the HTTP boundary", async () => {
    const services = fakeServices();
    const handle = testApi(() => services);
    const context = { error: vi.fn() };
    for (const text of ["", "  ", 42, "x".repeat(2001)]) {
      expect(
        (
          await handle(
            request("notes", "POST", JSON.stringify({ text })),
            context,
          )
        ).status,
      ).toBe(400);
    }
    for (const value of ["", 42, "x".repeat(1001)]) {
      expect(
        (
          await handle(
            request(
              "preferences/team-a/sample",
              "PUT",
              JSON.stringify({ value }),
            ),
            context,
          )
        ).status,
      ).toBe(400);
    }
    expect(
      (
        await handle(
          request("preferences/team-a/bad%20key", "PUT", '{"value":"ok"}'),
          context,
        )
      ).status,
    ).toBe(400);
    expect(
      (await handle(request("preferences/team-a/missing"), context)).status,
    ).toBe(404);
    expect((await handle(request("objects/missing"), context)).status).toBe(
      404,
    );
    expect(
      (await handle(request("notes/missing", "PUT", '{"text":"ok"}'), context))
        .status,
    ).toBe(404);
  });
  it("requires and preserves both preference keys", async () => {
    const services = fakeServices();
    const handle = testApi(() => services);
    const context = { error: vi.fn() };
    for (const [partition, value] of [
      ["team-a", "green"],
      ["team-b", "blue"],
    ]) {
      const response = await handle(
        request(
          `preferences/${partition}/theme`,
          "PUT",
          JSON.stringify({ value }),
        ),
        context,
      );
      expect(response.jsonBody).toEqual({
        partitionKey: partition,
        rowKey: "theme",
        value,
      });
    }
    expect(
      (await handle(request("preferences/team-a/theme"), context)).jsonBody,
    ).toMatchObject({ value: "green" });
    await handle(request("preferences/team-a/theme", "DELETE"), context);
    expect(
      (await handle(request("preferences/team-b/theme"), context)).jsonBody,
    ).toMatchObject({ value: "blue" });
    expect((await handle(request("preferences/theme"), context)).status).toBe(
      404,
    );
    expect(
      (
        await handle(
          request("preferences/bad%20partition/theme", "PUT", '{"value":"ok"}'),
          context,
        )
      ).status,
    ).toBe(400);
  });
  it("does not leak infrastructure exceptions", async () => {
    const error = vi.fn();
    const response = await testApi(() => {
      throw new Error("secret connection string");
    })(request("notes", "POST", '{"text":"ok"}'), { error });
    expect(response.status).toBe(500);
    expect(JSON.stringify(response.jsonBody)).not.toContain("secret");
    expect(error).toHaveBeenCalledOnce();
  });
});
