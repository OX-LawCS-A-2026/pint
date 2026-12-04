import type {
  ApiError,
  Note,
  Preference,
  Health,
  SourceDescriptor,
  SourceId,
  FixtureMarket,
  LegalModuleDescriptor,
  CapabilityDescriptor,
  MockCapabilityId,
  CapabilityInputs,
  CapabilityResult,
  CoreDescriptor,
  PersistenceInfo,
} from "@pint/contracts";
async function check(response: Response) {
  if (response.ok) return response;
  const body = (await response.json().catch(() => undefined)) as
    ApiError | undefined;
  throw new Error(
    body?.error?.message ?? `Request failed (${response.status}).`,
  );
}
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await check(await fetch(`/api${path}`, init));
  return response.status === 204
    ? (undefined as T)
    : (response.json() as Promise<T>);
}
export const api = {
  health: () => request<Health>("/health"),
  sources: () => request<SourceDescriptor[]>("/data/sources"),
  markets: (source?: SourceId) =>
    request<FixtureMarket[]>(
      `/data/markets${source ? `?source=${source}` : ""}`,
    ),
  market: (id: string) =>
    request<FixtureMarket>(`/data/markets/${encodeURIComponent(id)}`),
  legalModules: () => request<LegalModuleDescriptor[]>("/legal-modules"),
  legalModule: (id: string) =>
    request<LegalModuleDescriptor>(`/legal-modules/${encodeURIComponent(id)}`),
  capabilities: () => request<CapabilityDescriptor[]>("/capabilities"),
  runCapability: <K extends MockCapabilityId>(
    id: K,
    input: CapabilityInputs[K],
  ) =>
    request<CapabilityResult<K>>(`/capabilities/${id}/run`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  core: () => request<CoreDescriptor>("/core"),
  persistence: () => request<PersistenceInfo>("/persistence"),
  createNote: (text: string) =>
    request<Note>("/notes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    }),
  getNote: (id: string) => request<Note>(`/notes/${encodeURIComponent(id)}`),
  updateNote: (id: string, text: string) =>
    request<Note>(`/notes/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    }),
  deleteNote: (id: string) =>
    request<void>(`/notes/${encodeURIComponent(id)}`, { method: "DELETE" }),
  setPreference: (partitionKey: string, rowKey: string, value: string) =>
    request<Preference>(
      `/preferences/${encodeURIComponent(partitionKey)}/${encodeURIComponent(rowKey)}`,
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ value }),
      },
    ),
  getPreference: (partitionKey: string, rowKey: string) =>
    request<Preference>(
      `/preferences/${encodeURIComponent(partitionKey)}/${encodeURIComponent(rowKey)}`,
    ),
  deletePreference: (partitionKey: string, rowKey: string) =>
    request<void>(
      `/preferences/${encodeURIComponent(partitionKey)}/${encodeURIComponent(rowKey)}`,
      { method: "DELETE" },
    ),
  objectUrl: (key: string) => `/api/objects/${encodeURIComponent(key)}`,
  deleteObject: (key: string) =>
    request<void>(`/objects/${encodeURIComponent(key)}`, { method: "DELETE" }),
  async getObject(key: string) {
    return (await check(await fetch(api.objectUrl(key)))).blob();
  },
  async putObject(key: string, file: File) {
    await check(
      await fetch(api.objectUrl(key), {
        method: "PUT",
        headers: { "content-type": file.type || "application/octet-stream" },
        body: file,
      }),
    );
  },
};
