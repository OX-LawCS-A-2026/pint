import { describe, it, expect, afterEach, vi } from "vitest";
import { env, exports } from "cloudflare:workers";
import worker from "../worker/index";
afterEach(() => vi.restoreAllMocks());
describe("Worker API proxy", () => {
  it("forwards method, body and query and replaces caller credentials", async () => {
    const upstream = vi
      .spyOn(globalThis, "fetch")
      .mockImplementationOnce(async (input, init) => {
        expect(String(input)).toBe(
          "https://api.example.test/api/notes?view=full",
        );
        expect(init?.method).toBe("POST");
        const headers = new Headers(init?.headers);
        expect(headers.get("x-functions-key")).toBe("test-key");
        expect(headers.has("authorization")).toBe(false);
        expect(await new Response(init?.body).text()).toBe('{"text":"hello"}');
        return Response.json({ id: "1" }, { status: 201 });
      });
    const response = await worker.fetch(
      new Request("https://pint.example/api/notes?view=full&code=attacker", {
        method: "POST",
        body: '{"text":"hello"}',
        headers: {
          "x-functions-key": "attacker",
          authorization: "Bearer attacker",
          "content-type": "application/json",
        },
      }),
      env,
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ id: "1" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(upstream).toHaveBeenCalledOnce();
  });
  it("routes bare /api upstream and preserves backend errors through the deployed handler", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementationOnce(async (input) => {
      expect(String(input)).toBe("https://api.example.test/api");
      return Response.json({ error: "missing" }, { status: 404 });
    });
    const entry = exports.default;
    if (!entry) throw new Error("Worker entrypoint missing.");
    const response = await entry.fetch("https://pint.example/api");
    expect(response.status).toBe(404);
    expect(await response.text()).toContain("missing");
  });
  it("streams binary responses", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(new Uint8Array([0, 255, 12])),
    );
    const response = await worker.fetch(
      new Request("https://pint.example/api/objects/example"),
      env,
    );
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array([0, 255, 12]),
    );
  });
  it("handles upstream connection failures and timeouts", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new TypeError("connect failed"))
      .mockRejectedValueOnce(new DOMException("timed out", "TimeoutError"));
    expect(
      (await worker.fetch(new Request("https://pint.example/api/health"), env))
        .status,
    ).toBe(502);
    expect(
      (await worker.fetch(new Request("https://pint.example/api/health"), env))
        .status,
    ).toBe(504);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("rejects origin redirects", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: "https://other.example" },
      }),
    );
    expect(
      (
        await worker.fetch(
          new Request("https://pint.example/api/redirect"),
          env,
        )
      ).status,
    ).toBe(502);
  });
  it("serves non-API routes through the asset binding", async () => {
    const assets = {
      connect: () => {
        throw new Error("Unused asset socket");
      },
      fetch: vi.fn(
        async () =>
          new Response("<html>assets</html>", {
            headers: { "content-type": "text/html" },
          }),
      ),
    };
    const response = await worker.fetch(
      new Request("https://pint.example/api-example"),
      { ...env, ASSETS: assets },
    );
    expect(await response.text()).toContain("assets");
    expect(assets.fetch).toHaveBeenCalledOnce();
  });
});
