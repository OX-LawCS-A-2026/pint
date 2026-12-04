import type {
  HttpRequest,
  HttpResponseInit,
  InvocationContext,
} from "@azure/functions";
import type { Services } from "../composition.js";
import { DomainError } from "../shared/errors.js";

export type GetServices = () => Services;
export type EndpointHandler = (
  request: HttpRequest,
  getServices: GetServices,
) => HttpResponseInit | Promise<HttpResponseInit>;
const responseHeaders = {
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
};

/** Shared response/error handling only. Azure Functions selects the endpoint. */
export function withHttp(operation: EndpointHandler, getServices: GetServices) {
  return async (
    request: HttpRequest,
    context: Pick<InvocationContext, "error">,
  ): Promise<HttpResponseInit> => {
    try {
      const response = await operation(request, getServices);
      return {
        ...response,
        headers: { ...responseHeaders, ...response.headers },
      };
    } catch (error) {
      if (error instanceof DomainError)
        return {
          status: error.code === "not_found" ? 404 : 400,
          headers: responseHeaders,
          jsonBody: { error: { code: error.code, message: error.message } },
        };
      context.error("Request failed", error);
      return {
        status: 500,
        headers: responseHeaders,
        jsonBody: {
          error: {
            code: "internal_error",
            message: "An unexpected error occurred.",
          },
        },
      };
    }
  };
}

export async function readBody(
  request: HttpRequest,
  limit: number,
): Promise<Uint8Array> {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      length += chunk.value.byteLength;
      if (length > limit) {
        await reader.cancel();
        throw new DomainError("invalid_input", "Request body is too large.");
      }
      chunks.push(chunk.value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}
export async function readJson(
  request: HttpRequest,
): Promise<Record<string, unknown>> {
  try {
    const value: unknown = JSON.parse(
      new TextDecoder().decode(await readBody(request, 16_384)),
    );
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new Error("Expected an object.");
    return value as Record<string, unknown>;
  } catch (error) {
    if (error instanceof DomainError) throw error;
    throw new DomainError("invalid_input", "Provide a JSON object.");
  }
}
export function parameter(request: HttpRequest, name: string): string {
  // Azure populates params from the registered route template, e.g. notes/{id}.
  const value = request.params[name];
  if (value === undefined) throw new Error(`Missing route parameter: ${name}`);
  return value;
}

/** Fallback responses only: this never dispatches operations or resolves services. */
export function unmatchedEndpoint(
  request: HttpRequest,
  routes: readonly { path: string; method: string }[],
): HttpResponseInit {
  const path = new URL(request.url).pathname.replace(/^\/api\/?/, "");
  const allowed = routes.filter((route) =>
    new RegExp(`^${route.path.replace(/\{[^}]+\}/g, "[^/]+")}$`).test(path),
  );
  return allowed.length
    ? {
        status: 405,
        headers: { allow: allowed.map((route) => route.method).join(", ") },
        jsonBody: {
          error: { code: "method_not_allowed", message: "Method not allowed." },
        },
      }
    : {
        status: 404,
        jsonBody: {
          error: { code: "not_found", message: "Endpoint not found." },
        },
      };
}
