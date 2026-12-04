import { app } from "@azure/functions";
import { compose, type Services } from "../composition.js";
import { unmatchedEndpoint, withHttp } from "./http.js";
import { routes } from "./routes.js";

let services: Services | undefined;
const getServices = () => (services ??= compose());

// See routes.ts for every method/path and handlers/ for each service's HTTP code.
for (const route of routes) {
  app.http(route.name, {
    route: route.path,
    methods: [route.method],
    authLevel: "function",
    handler: withHttp(route.handler, getServices),
  });
}

// The host registers functions by name. Keep this catch-all last so it cannot
// shadow update/write endpoints. It only returns JSON 404/405; no service runs.
app.http("zzUnmatchedEndpoint", {
  route: "{*path}",
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"],
  authLevel: "function",
  handler: withHttp(
    (request) => unmatchedEndpoint(request, routes),
    getServices,
  ),
});
