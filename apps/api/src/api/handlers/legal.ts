import { parameter, type EndpointHandler } from "../http.js";

export const listModules: EndpointHandler = (_request, getServices) => ({
  jsonBody: getServices().legal.list(),
});
export const getModule: EndpointHandler = (request, getServices) => ({
  jsonBody: getServices().legal.get(parameter(request, "id")),
});
