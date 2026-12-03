import type { ApiError, Note, Preference, Health } from "@pint/contracts";
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, init);
  if (!response.ok) {
    const body = (await response.json().catch(() => undefined)) as
      ApiError | undefined;
    throw new Error(
      body?.error?.message ?? `Request failed (${response.status}).`,
    );
  }
  return response.status === 204
    ? (undefined as T)
    : (response.json() as Promise<T>);
}
export const api = {
  health: () => request<Health>("/health"),
  createNote: (text: string) =>
    request<Note>("/notes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    }),
  getNote: (id: string) => request<Note>(`/notes/${encodeURIComponent(id)}`),
  deleteNote: (id: string) =>
    request<void>(`/notes/${encodeURIComponent(id)}`, { method: "DELETE" }),
  setPreference: (value: string) =>
    request<Preference>("/preferences/demo", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value }),
    }),
  getPreference: () => request<Preference>("/preferences/demo"),
  async putObject(file: File) {
    const response = await fetch("/api/objects/demo", {
      method: "PUT",
      headers: { "content-type": file.type || "application/octet-stream" },
      body: file,
    });
    if (!response.ok) {
      const body = (await response.json()) as ApiError;
      throw new Error(body.error?.message ?? "Upload failed.");
    }
  },
};
