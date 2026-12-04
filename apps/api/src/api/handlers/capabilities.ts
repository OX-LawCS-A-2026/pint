import { MAX_OBJECT_BYTES } from "@pint/contracts";
import { DomainError, validKey, validText } from "../../shared/errors.js";
import {
  parameter,
  readBody,
  readJson,
  type EndpointHandler,
} from "../http.js";

export const listCapabilities: EndpointHandler = (_request, getServices) => ({
  jsonBody: getServices().capabilities.list(),
});
export const searchPublicInformation: EndpointHandler = async (
  request,
  getServices,
) => {
  const input = await readJson(request);
  return {
    jsonBody: await getServices().capabilities.publicInformationSearch({
      query: validText(input.query, 1000),
    }),
  };
};
export const profileParticipant: EndpointHandler = async (
  request,
  getServices,
) => {
  const input = await readJson(request);
  return {
    jsonBody: await getServices().capabilities.participantProfile({
      participantId: validText(input.participantId, 100),
    }),
  };
};
export const summarizeActivity: EndpointHandler = async (
  request,
  getServices,
) => {
  const input = await readJson(request);
  return {
    jsonBody: await getServices().capabilities.activitySummary({
      marketId: validText(input.marketId, 100),
    }),
  };
};

// Storage examples is a real persistence-backed capability. HTTP handlers
// validate payloads and supply record metadata; the capability only delegates.
export const createNote: EndpointHandler = async (request, getServices) => {
  const text = validText((await readJson(request)).text, 2000);
  const note = {
    id: crypto.randomUUID(),
    text,
    createdAt: new Date().toISOString(),
  };
  await getServices().capabilities.storageExamples.notes.create(note);
  return { status: 201, jsonBody: note };
};
export const getNote: EndpointHandler = async (request, getServices) => {
  const id = validKey(parameter(request, "id"));
  const note = await getServices().capabilities.storageExamples.notes.read(id);
  if (!note) throw new DomainError("not_found", "Note not found.");
  return { jsonBody: note };
};
export const updateNote: EndpointHandler = async (request, getServices) => {
  const id = validKey(parameter(request, "id"));
  const text = validText((await readJson(request)).text, 2000);
  const notes = getServices().capabilities.storageExamples.notes;
  const existing = await notes.read(id);
  if (!existing) throw new DomainError("not_found", "Note not found.");
  const note = { id, text, createdAt: existing.createdAt };
  await notes.update(id, note);
  return { jsonBody: note };
};
export const deleteNote: EndpointHandler = async (request, getServices) => {
  await getServices().capabilities.storageExamples.notes.delete(
    validKey(parameter(request, "id")),
  );
  return { status: 204 };
};

export const writePreference: EndpointHandler = async (
  request,
  getServices,
) => {
  const partitionKey = validKey(parameter(request, "partitionKey"));
  const rowKey = validKey(parameter(request, "rowKey"));
  const value = validText((await readJson(request)).value, 1000);
  await getServices().capabilities.storageExamples.preferences.write(
    partitionKey,
    rowKey,
    value,
  );
  return { jsonBody: { partitionKey, rowKey, value } };
};
export const getPreference: EndpointHandler = async (request, getServices) => {
  const partitionKey = validKey(parameter(request, "partitionKey"));
  const rowKey = validKey(parameter(request, "rowKey"));
  const value =
    await getServices().capabilities.storageExamples.preferences.read(
      partitionKey,
      rowKey,
    );
  if (value === undefined)
    throw new DomainError("not_found", "Preference not found.");
  return { jsonBody: { partitionKey, rowKey, value } };
};
export const deletePreference: EndpointHandler = async (
  request,
  getServices,
) => {
  const partitionKey = validKey(parameter(request, "partitionKey"));
  const rowKey = validKey(parameter(request, "rowKey"));
  await getServices().capabilities.storageExamples.preferences.delete(
    partitionKey,
    rowKey,
  );
  return { status: 204 };
};
export const writeObject: EndpointHandler = async (request, getServices) => {
  const key = validKey(parameter(request, "key"));
  const object = {
    bytes: await readBody(request, MAX_OBJECT_BYTES),
    contentType:
      request.headers.get("content-type") ?? "application/octet-stream",
  };
  await getServices().capabilities.storageExamples.files.write(key, object);
  return { status: 204 };
};
export const getObject: EndpointHandler = async (request, getServices) => {
  const key = validKey(parameter(request, "key"));
  const object =
    await getServices().capabilities.storageExamples.files.read(key);
  if (!object) throw new DomainError("not_found", "Object not found.");
  return {
    headers: {
      "content-type": object.contentType,
      "content-disposition": "attachment",
    },
    body: object.bytes,
  };
};
export const deleteObject: EndpointHandler = async (request, getServices) => {
  await getServices().capabilities.storageExamples.files.delete(
    validKey(parameter(request, "key")),
  );
  return { status: 204 };
};
