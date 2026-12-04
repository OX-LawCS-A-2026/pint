import { beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../src/App";

const market = {
  id: "polymarket-demo-launch",
  source: "polymarket",
  title: "Demo launch market",
  provenance: "synthetic",
  outcomes: ["Yes", "No"],
  description: "Invented fixture.",
};
const legal = {
  id: "us-framework",
  title: "US legal framework",
  status: "placeholder",
  description: "Criteria remain undefined.",
};
const capabilities = [
  {
    id: "public-information-search",
    title: "Public-information search",
    description: "Synthetic search.",
    input: { field: "query", label: "Search query", example: "Demo launch" },
    status: "mock",
  },
  {
    id: "participant-profile",
    title: "Participant profile",
    description: "Synthetic profile.",
    input: {
      field: "participantId",
      label: "Participant ID",
      example: "participant-demo-01",
    },
    status: "mock",
  },
  {
    id: "activity-summary",
    title: "Activity summary",
    description: "Synthetic activity.",
    input: { field: "marketId", label: "Market ID", example: market.id },
    status: "mock",
  },
  {
    id: "storage-examples",
    title: "Storage examples",
    description: "Working notes, preferences, and files.",
    status: "persistence",
  },
];
function stubApi(
  extra?: (
    url: string,
    init?: RequestInit,
  ) => Response | Promise<Response> | undefined,
) {
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const custom = extra?.(url, init);
    if (custom) return custom;
    if (url === "/api/health")
      return Response.json({ status: "ok", service: "pint-api" });
    if (url === "/api/data/sources")
      return Response.json([
        {
          id: "polymarket",
          title: "Polymarket",
          status: "placeholder",
          description: "Reserved source adapter.",
        },
        {
          id: "kalshi",
          title: "Kalshi",
          status: "placeholder",
          description: "Reserved source adapter.",
        },
      ]);
    if (url.startsWith("/api/data/markets?")) return Response.json([]);
    if (url === "/api/data/markets") return Response.json([market]);
    if (url === `/api/data/markets/${market.id}`) return Response.json(market);
    if (url === "/api/legal-modules") return Response.json([legal]);
    if (url === "/api/legal-modules/us-framework") return Response.json(legal);
    if (url === "/api/capabilities") return Response.json(capabilities);
    if (url === "/api/core")
      return Response.json({
        status: "not_implemented",
        title: "Signal coordinator",
        description: "Algorithm undefined.",
        dependencies: [
          "Data layer",
          "Legal Registry",
          "Capabilities",
          "Persistence",
        ],
      });
    if (url === "/api/persistence")
      return Response.json({ implementation: "azure", resources: [] });
    return Response.json(
      { error: { code: "not_found", message: "Record not found." } },
      { status: 404 },
    );
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
beforeEach(() => {
  vi.stubGlobal("scrollTo", vi.fn());
  window.history.replaceState(null, "", "/");
});
async function navigate(
  user: ReturnType<typeof userEvent.setup>,
  title: string,
) {
  await user.click(screen.getByRole("link", { name: title }));
  await screen.findByRole("heading", { level: 1, name: `${title}.` });
}
async function navigateStorage(user: ReturnType<typeof userEvent.setup>) {
  await navigate(user, "Capabilities");
  await user.click(
    await screen.findByRole("button", { name: /Storage examples/ }),
  );
  await screen.findByRole("heading", { name: "Notes" });
}
describe("service playground", () => {
  it("opens Data with explicit synthetic fixtures and inspects a response", async () => {
    const fetch = stubApi();
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByText("API connected")).toBeInTheDocument();
    expect(
      screen.getByText("Synthetic", { selector: ".badge" }),
    ).toBeInTheDocument();
    await user.click(
      await screen.findByRole("button", { name: "Inspect Demo launch market" }),
    );
    expect(await screen.findByText("Fixture loaded.")).toBeInTheDocument();
    expect(
      within(
        screen.getByRole("region", { name: "Fixture response" }),
      ).getByText(/"provenance": "synthetic"/),
    ).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Source"), "kalshi");
    expect(
      await screen.findByText("No fixtures for this source."),
    ).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      "/api/data/markets?source=kalshi",
      undefined,
    );
  });
  it("supports hash navigation, back navigation and placeholder-only Legal/Core views", async () => {
    stubApi();
    const user = userEvent.setup();
    render(<App />);
    await navigate(user, "Legal Registry");
    await user.click(
      await screen.findByRole("button", { name: "Inspect US legal framework" }),
    );
    expect(
      await screen.findByText("Module descriptor loaded."),
    ).toBeInTheDocument();
    await navigate(user, "Core");
    expect(
      await screen.findByText("Not implemented", { selector: ".badge" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /run/i }),
    ).not.toBeInTheDocument();
    window.location.hash = "legal";
    expect(
      await screen.findByRole("heading", { level: 1, name: "Legal Registry." }),
    ).toBeInTheDocument();
    expect(screen.getByText("Module descriptor loaded.")).toBeInTheDocument();
  });
  it("runs all three mocks independently and preserves form state across navigation", async () => {
    const fetch = stubApi((url) =>
      url.endsWith("/run")
        ? Response.json({
            status: "mock",
            provenance: "synthetic",
            capability: url.split("/")[3],
            output: { example: true },
          })
        : undefined,
    );
    const user = userEvent.setup();
    render(<App />);
    await navigate(user, "Capabilities");
    const query = await screen.findByLabelText("Search query");
    await user.clear(query);
    await user.type(query, "My sample query");
    await user.click(screen.getByRole("button", { name: "Run mock" }));
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("status")
          .some((element) => element.textContent === "Mock response received."),
      ).toBe(true),
    );
    expect(fetch).toHaveBeenCalledWith(
      "/api/capabilities/public-information-search/run",
      expect.objectContaining({
        method: "POST",
        body: '{"query":"My sample query"}',
      }),
    );
    await user.click(
      screen.getByRole("button", { name: /Participant profile/ }),
    );
    await user.click(screen.getByRole("button", { name: "Run mock" }));
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("status")
          .some((element) => element.textContent === "Mock response received."),
      ).toBe(true),
    );
    expect(fetch).toHaveBeenCalledWith(
      "/api/capabilities/participant-profile/run",
      expect.objectContaining({
        body: '{"participantId":"participant-demo-01"}',
      }),
    );
    await user.click(screen.getByRole("button", { name: /Activity summary/ }));
    await user.click(screen.getByRole("button", { name: "Run mock" }));
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("status")
          .some((element) => element.textContent === "Mock response received."),
      ).toBe(true),
    );
    expect(fetch).toHaveBeenCalledWith(
      "/api/capabilities/activity-summary/run",
      expect.objectContaining({
        body: JSON.stringify({ marketId: market.id }),
      }),
    );
    await navigate(user, "Core");
    await navigate(user, "Capabilities");
    await user.click(
      screen.getByRole("button", { name: /Public-information search/ }),
    );
    expect(screen.getByLabelText("Search query")).toHaveValue(
      "My sample query",
    );
  });
  it("creates, updates, reads and deletes notes through the existing endpoint", async () => {
    let text = "remember me";
    const fetch = stubApi((url, init) => {
      if (!url.startsWith("/api/notes")) return;
      if (init?.method === "DELETE") return new Response(null, { status: 204 });
      if (init?.method === "PUT") text = JSON.parse(init.body as string).text;
      return Response.json(
        { id: "note-1", text, createdAt: "2026-12-03" },
        { status: init?.method === "POST" ? 201 : 200 },
      );
    });
    const user = userEvent.setup();
    render(<App />);
    await navigateStorage(user);
    await user.type(screen.getByLabelText("Note text"), "remember me");
    await user.click(screen.getByRole("button", { name: "Create note" }));
    expect(await screen.findByText("Note created.")).toBeInTheDocument();
    expect(screen.getByLabelText("Note ID")).toHaveValue("note-1");
    await user.clear(screen.getByLabelText("Note text"));
    await user.type(screen.getByLabelText("Note text"), "updated");
    await user.click(screen.getByRole("button", { name: "Update note" }));
    expect(await screen.findByText("Note updated.")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      "/api/notes/note-1",
      expect.objectContaining({ method: "PUT", body: '{"text":"updated"}' }),
    );
    await user.click(screen.getByRole("button", { name: "Read note" }));
    expect(await screen.findByText("Note read.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete note" }));
    expect(await screen.findByText("Note deleted.")).toBeInTheDocument();
  });
  it("keeps storage actions independent and recovers from network errors", async () => {
    let reject!: (error: Error) => void;
    let calls = 0;
    stubApi((url) => {
      if (url !== "/api/preferences/demo/demo") return;
      if (calls++ > 0)
        return Response.json({
          partitionKey: "demo",
          rowKey: "demo",
          value: "restored",
        });
      return new Promise<Response>((_resolve, rejectRequest) => {
        reject = rejectRequest;
      });
    });
    const user = userEvent.setup();
    render(<App />);
    await navigateStorage(user);
    await user.click(screen.getByRole("button", { name: "Read value" }));
    expect(screen.getByRole("button", { name: "Read value" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Read file" })).toBeEnabled();
    reject(new Error("Network unavailable"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Network unavailable",
    );
    await user.click(screen.getByRole("button", { name: "Read value" }));
    expect(await screen.findByText("Value read.")).toBeInTheDocument();
    expect(screen.getByLabelText("Value")).toHaveValue("restored");
  });
  it("writes and deletes a keyed value using caller-selected partition and row keys", async () => {
    const fetch = stubApi((url, init) =>
      url === "/api/preferences/team/research"
        ? init?.method === "DELETE"
          ? new Response(null, { status: 204 })
          : Response.json({
              partitionKey: "team",
              rowKey: "research",
              value: "sample",
            })
        : undefined,
    );
    const user = userEvent.setup();
    render(<App />);
    await navigateStorage(user);
    await user.clear(screen.getByLabelText("Partition key"));
    expect(screen.getByRole("button", { name: "Read value" })).toBeDisabled();
    await user.type(screen.getByLabelText("Partition key"), "team");
    await user.clear(screen.getByLabelText("Row key"));
    await user.type(screen.getByLabelText("Row key"), "research");
    await user.type(screen.getByLabelText("Value"), "sample");
    await user.click(screen.getByRole("button", { name: "Write value" }));
    expect(await screen.findByText("Value written.")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      "/api/preferences/team/research",
      expect.objectContaining({ method: "PUT", body: '{"value":"sample"}' }),
    );
    await user.click(screen.getByRole("button", { name: "Delete value" }));
    expect(await screen.findByText("Value deleted.")).toBeInTheDocument();
  });
  it("uploads, reads and deletes a file with a same-origin download", async () => {
    const fetch = stubApi((url, init) =>
      url === "/api/objects/demo"
        ? init?.method
          ? new Response(null, { status: 204 })
          : new Response("hello", { headers: { "content-type": "text/plain" } })
        : undefined,
    );
    const user = userEvent.setup();
    render(<App />);
    await navigateStorage(user);
    await user.upload(
      screen.getByLabelText("File · up to 1 MiB"),
      new File(["hello"], "hello.txt", { type: "text/plain" }),
    );
    await user.click(screen.getByRole("button", { name: "Write file" }));
    expect(
      await screen.findByRole("link", { name: "Download file ↗" }),
    ).toHaveAttribute("href", "/api/objects/demo");
    expect(fetch).toHaveBeenCalledWith(
      "/api/objects/demo",
      expect.objectContaining({ method: "PUT", body: expect.any(File) }),
    );
    await user.click(screen.getByRole("button", { name: "Read file" }));
    expect(
      await screen.findByText("File read. Download is ready."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete file" }));
    expect(await screen.findByText("File deleted.")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Download file ↗" }),
    ).not.toBeInTheDocument();
  });
  it("links from the persistence catalogue to the Storage examples capability", async () => {
    stubApi();
    const user = userEvent.setup();
    render(<App />);
    await navigate(user, "Persistence");
    expect(
      await screen.findByRole("region", { name: "Persistence catalogue" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Create note" }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("link", { name: "Open Storage examples ↗" }),
    );
    expect(
      await screen.findByRole("heading", { name: "Notes" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Read value" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Read file" })).toBeEnabled();
  });
  it("offers retry after a discovery failure and reports API availability separately", async () => {
    let failed = false;
    stubApi((url) => {
      if (url === "/api/health") return Promise.reject(new Error("offline"));
      if (url === "/api/data/sources" && !failed) {
        failed = true;
        return Response.json(
          { error: { message: "Sources unavailable" } },
          { status: 500 },
        );
      }
    });
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByText("API unavailable")).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Sources unavailable",
    );
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
    );
    expect(
      await screen.findByRole("heading", { name: "Polymarket" }),
    ).toBeInTheDocument();
  });
});
