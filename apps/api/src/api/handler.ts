import type {
  HttpRequest,
  HttpResponseInit,
  InvocationContext,
} from "@azure/functions";
import { MAX_OBJECT_BYTES } from "@pint/contracts";
import type { Services } from "../composition.js";
import { DomainError } from "../domain/core/errors.js";

async function body(request: HttpRequest, limit: number): Promise<Uint8Array> {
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
async function json(request: HttpRequest): Promise<Record<string, unknown>> {
  try {
    const value: unknown = JSON.parse(
      new TextDecoder().decode(await body(request, 16_384)),
    );
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new Error("Expected an object.");
    return value as Record<string, unknown>;
  } catch (error) {
    if (error instanceof DomainError) throw error;
    throw new DomainError("invalid_input", "Provide a JSON object.");
  }
}
export function handler(getServices: () => Services) {
  return async (
    request: HttpRequest,
    context: Pick<InvocationContext, "error">,
  ): Promise<HttpResponseInit> => {
    const headers = {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    };
    try {
      const path = new URL(request.url).pathname.replace(/^\/api\/?/, "");
      const [resource, key, ...extra] = path.split("/");
      const method = request.method;
      if (resource === "health" && !key && !extra.length && method === "GET")
        return { headers, jsonBody: { status: "ok", service: "pint-api" } };
      if (
        extra.length ||
        !["notes", "preferences", "objects"].includes(resource ?? "")
      )
        throw new DomainError("not_found", "Endpoint not found.");
      // Resolve dependencies lazily: health does not initialize persistence clients.
      const services = getServices();
      if (resource === "notes") {
        if (!key && method === "POST")
          return {
            status: 201,
            headers,
            jsonBody: await services.notes.create((await json(request)).text),
          };
        if (key && method === "GET")
          return { headers, jsonBody: await services.notes.get(key) };
        if (key && method === "DELETE") {
          await services.notes.delete(key);
          return { status: 204, headers };
        }
      }
      if (resource === "preferences" && key) {
        if (method === "PUT")
          return {
            headers,
            jsonBody: await services.preferences.set(
              key,
              (await json(request)).value,
            ),
          };
        if (method === "GET")
          return { headers, jsonBody: await services.preferences.get(key) };
        if (method === "DELETE") {
          await services.preferences.delete(key);
          return { status: 204, headers };
        }
      }
      if (resource === "objects" && key) {
        if (method === "PUT") {
          await services.objects.put(key, {
            bytes: await body(request, MAX_OBJECT_BYTES),
            contentType:
              request.headers.get("content-type") ?? "application/octet-stream",
          });
          return { status: 204, headers };
        }
        if (method === "GET") {
          const object = await services.objects.get(key);
          return {
            headers: {
              ...headers,
              "content-type": object.contentType,
              "content-disposition": "attachment",
            },
            body: object.bytes,
          };
        }
        if (method === "DELETE") {
          await services.objects.delete(key);
          return { status: 204, headers };
        }
      }
      return {
        status: 405,
        headers,
        jsonBody: {
          error: { code: "method_not_allowed", message: "Method not allowed." },
        },
      };
    } catch (error) {
      if (error instanceof DomainError)
        return {
          status: error.code === "not_found" ? 404 : 400,
          headers,
          jsonBody: { error: { code: error.code, message: error.message } },
        };
      context.error("Request failed", error);
      return {
        status: 500,
        headers,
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
