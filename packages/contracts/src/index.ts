export interface Note {
  id: string;
  text: string;
  createdAt: string;
}
export interface Preference {
  partitionKey: string;
  rowKey: string;
  value: string;
}
export interface ApiError {
  error: { code: string; message: string };
}
export interface Health {
  status: "ok";
  service: "pint-api";
}
export const MAX_OBJECT_BYTES = 1024 * 1024;
export * from "./playground.js";
