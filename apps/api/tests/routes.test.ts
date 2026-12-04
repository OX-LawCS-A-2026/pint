import { describe, expect, it, vi } from "vitest";
import { HttpRequest } from "@azure/functions";
import { compose } from "../src/composition.js";
import { testApi } from "./test-http.js";
import { createPersistence } from "../src/infrastructure/persistence/service.js";
import { fakeServices } from "./fakes.js";

function request(path: string, method = "GET", input?: unknown) {
  return new HttpRequest({
    url: `http://localhost/api/${path}`,
    method,
    ...(input === undefined ? {} : { body: { string: JSON.stringify(input) } }),
  });
}
describe("registered service HTTP endpoints", () => {
  it("serves discovery, fixtures, placeholders and mock execution without resolving storage", async () => {
    const factory = vi.fn(() => {
      throw new Error("storage must remain lazy");
    });
    const services = compose({ persistence: createPersistence(factory) });
    const handle = testApi(() => services);
    const context = { error: vi.fn() };
    for (const path of [
      "data/sources",
      "data/markets",
      "data/markets?source=kalshi",
      "data/markets/polymarket-demo-launch",
      "legal-modules",
      "legal-modules/us-framework",
      "capabilities",
      "core",
      "persistence",
    ]) {
      const response = await handle(request(path), context);
      expect(response.status ?? 200, path).toBe(200);
    }
    const inputs = {
      "public-information-search": { query: "Demo launch" },
      "participant-profile": { participantId: "participant-demo-01" },
      "activity-summary": { marketId: "polymarket-demo-launch" },
    };
    for (const [id, input] of Object.entries(inputs)) {
      const first = await handle(
        request(`capabilities/${id}/run`, "POST", input),
        context,
      );
      const second = await handle(
        request(`capabilities/${id}/run`, "POST", input),
        context,
      );
      expect(first.status ?? 200).toBe(200);
      expect(first.jsonBody).toMatchObject({
        capability: id,
        status: "mock",
        provenance: "synthetic",
      });
      expect(first.jsonBody).toEqual(second.jsonBody);
    }
    expect(factory).not.toHaveBeenCalled();
    expect(context.error).not.toHaveBeenCalled();
    expect(services.core.describe().status).toBe("not_implemented");
    expect(
      services.legal.list().every((entry) => entry.status === "placeholder"),
    ).toBe(true);
  });
  it("filters synthetic markets and does not let callers mutate fixture or registry state", () => {
    const services = compose();
    const kalshi = services.data.listMarkets("kalshi");
    expect(kalshi).toHaveLength(1);
    expect(kalshi[0]).toMatchObject({
      source: "kalshi",
      provenance: "synthetic",
    });
    kalshi[0]!.title = "changed";
    expect(services.data.getMarket(kalshi[0]!.id).title).not.toBe("changed");
    services.legal.get("us-framework").title = "changed";
    expect(services.legal.get("us-framework").title).not.toBe("changed");
  });
  it("validates input and distinguishes unknown paths from unsupported methods", async () => {
    const services = compose();
    const handle = testApi(() => services);
    const context = { error: vi.fn() };
    for (const path of [
      "data/unknown",
      "data/markets/missing",
      "legal-modules/missing",
      "core/run",
      "core/extra/path",
      "persistence/arbitrary-container",
    ]) {
      expect((await handle(request(path), context)).status, path).toBe(404);
    }
    expect(
      (await handle(request("data/markets?source=unknown"), context)).status,
    ).toBe(400);
    expect((await handle(request("core", "POST", {}), context)).status).toBe(
      405,
    );
    expect(
      (await handle(request("capabilities/missing/run", "POST", {}), context))
        .status,
    ).toBe(404);
    for (const [id, field] of [
      ["public-information-search", "query"],
      ["participant-profile", "participantId"],
      ["activity-summary", "marketId"],
    ]) {
      for (const value of [undefined, null, 42, "", " ", "x".repeat(1001)]) {
        expect(
          (
            await handle(
              request(`capabilities/${id}/run`, "POST", { [field!]: value }),
              context,
            )
          ).status,
        ).toBe(400);
      }
    }
    expect(
      (
        await handle(
          request("capabilities/participant-profile/run", "POST", {
            participantId: "../invalid",
          }),
          context,
        )
      ).status,
    ).toBe(400);
  });
  it("preserves the note API and adds updating without changing creation metadata", async () => {
    const services = fakeServices();
    const handle = testApi(() => services);
    const context = { error: vi.fn() };
    const created = await handle(
      request("notes", "POST", { text: "initial" }),
      context,
    );
    expect(created.status).toBe(201);
    const updated = await handle(
      request(`notes/${(created.jsonBody as { id: string }).id}`, "PUT", {
        text: "replacement",
      }),
      context,
    );
    const note = created.jsonBody as {
      id: string;
      text: string;
      createdAt: string;
    };
    expect(updated.jsonBody).toEqual({ ...note, text: "replacement" });
    expect(
      (await handle(request(`notes/${note.id}`), context)).jsonBody,
    ).toEqual(updated.jsonBody);
  });
});
