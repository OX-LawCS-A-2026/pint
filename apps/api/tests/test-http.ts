import type { HttpRequest, InvocationContext } from "@azure/functions";
import {
  withHttp,
  unmatchedEndpoint,
  type GetServices,
} from "../src/api/http.js";
import { routes } from "../src/api/routes.js";

/** Test-only stand-in for Azure's route selection. Real HTTP tests use the host. */
export function testApi(getServices: GetServices) {
  return async (
    request: HttpRequest,
    context: Pick<InvocationContext, "error">,
  ) => {
    const path = new URL(request.url).pathname.replace(/^\/api\/?/, "");
    for (const route of routes) {
      if (route.method !== request.method) continue;
      const names: string[] = [];
      const pattern = route.path.replace(
        /\{([^}]+)\}/g,
        (_match, name: string) => {
          names.push(name);
          return "([^/]+)";
        },
      );
      const match = new RegExp(`^${pattern}$`).exec(path);
      if (!match) continue;
      names.forEach((name, index) => {
        request.params[name] = match[index + 1]!;
      });
      return withHttp(route.handler, getServices)(request, context);
    }
    return withHttp(
      (incoming) => unmatchedEndpoint(incoming, routes),
      getServices,
    )(request, context);
  };
}
