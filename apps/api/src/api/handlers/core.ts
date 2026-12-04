import type { EndpointHandler } from "../http.js";

export const describeCore: EndpointHandler = (_request, getServices) => ({
  jsonBody: getServices().core.describe(),
});
