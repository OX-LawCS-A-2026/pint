import type { EndpointHandler } from "../http.js";

export const health: EndpointHandler = () => ({
  jsonBody: { status: "ok", service: "pint-api" },
});
