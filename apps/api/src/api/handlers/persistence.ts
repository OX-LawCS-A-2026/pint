import type { EndpointHandler } from "../http.js";

export const describePersistence: EndpointHandler = (
  _request,
  getServices,
) => ({
  jsonBody: getServices().persistence.describe(),
});
