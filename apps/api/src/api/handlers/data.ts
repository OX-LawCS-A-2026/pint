import { parameter, type EndpointHandler } from "../http.js";

export const listSources: EndpointHandler = (_request, getServices) => ({
  jsonBody: getServices().data.listSources(),
});
export const listMarkets: EndpointHandler = (request, getServices) => ({
  jsonBody: getServices().data.listMarkets(
    request.query.get("source") ?? undefined,
  ),
});
export const getMarket: EndpointHandler = (request, getServices) => ({
  jsonBody: getServices().data.getMarket(parameter(request, "id")),
});
