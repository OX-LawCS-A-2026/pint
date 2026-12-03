import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../src/App";
function stubApi(
  extra: (url: string, init?: RequestInit) => Response | Promise<Response>,
) {
  const fetch = vi.fn((url: string, init?: RequestInit) =>
    url === "/api/health"
      ? Promise.resolve(Response.json({ status: "ok", service: "pint-api" }))
      : Promise.resolve(extra(url, init)),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
describe("persistence demo", () => {
  it("shows its initial empty state and connection status", async () => {
    stubApi(() => new Response(null, { status: 404 }));
    render(<App />);
    expect(
      screen.getByText("No note saved in this session."),
    ).toBeInTheDocument();
    expect(await screen.findByText("API connected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save note" })).toBeDisabled();
  });
  it("sends a note through the relative API client, reads and deletes it", async () => {
    const fetch = stubApi((_url, init) =>
      init?.method === "DELETE"
        ? new Response(null, { status: 204 })
        : Response.json(
            { id: "note-1", text: "remember me", createdAt: "2026-12-03" },
            { status: init?.method === "POST" ? 201 : 200 },
          ),
    );
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText("Your note"), "remember me");
    await user.click(screen.getByRole("button", { name: "Save note" }));
    expect(await screen.findByText("Note saved.")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      "/api/notes",
      expect.objectContaining({
        method: "POST",
        body: '{"text":"remember me"}',
      }),
    );
    await user.click(screen.getByRole("button", { name: "Read again" }));
    expect(
      await screen.findByText("Note read from storage."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Note deleted.")).toBeInTheDocument();
  });
  it("reports backend errors and remains usable", async () => {
    stubApi(() =>
      Response.json(
        { error: { code: "not_found", message: "Preference not found." } },
        { status: 404 },
      ),
    );
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Load value" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Preference not found.",
    );
    expect(screen.getByRole("button", { name: "Load value" })).toBeEnabled();
  });
  it("shows loading and handles network failures", async () => {
    let reject!: (error: Error) => void;
    stubApi(
      () =>
        new Promise<Response>((_resolve, rejectRequest) => {
          reject = rejectRequest;
        }),
    );
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Load value" }));
    expect(screen.getByText("Working…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load value" })).toBeDisabled();
    reject(new Error("Network unavailable"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Network unavailable",
    );
  });
  it("uploads a small file and offers a same-origin download", async () => {
    const fetch = stubApi(() => new Response(null, { status: 204 }));
    const user = userEvent.setup();
    render(<App />);
    await user.upload(
      screen.getByLabelText("File · up to 1 MiB"),
      new File(["hello"], "hello.txt", { type: "text/plain" }),
    );
    await user.click(screen.getByRole("button", { name: "Upload file" }));
    expect(
      await screen.findByRole("link", { name: "Download file ↗" }),
    ).toHaveAttribute("href", "/api/objects/demo");
    expect(fetch).toHaveBeenCalledWith(
      "/api/objects/demo",
      expect.objectContaining({ method: "PUT", body: expect.any(File) }),
    );
  });
});
