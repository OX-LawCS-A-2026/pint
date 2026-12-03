const TIMEOUT_MS = 30_000;
export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api" && !url.pathname.startsWith("/api/"))
      return env.ASSETS.fetch(request);
    const upstream = new URL(env.API_ORIGIN);
    upstream.pathname = url.pathname;
    upstream.search = url.search;
    upstream.searchParams.delete("code");
    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.delete("authorization");
    headers.delete("cookie");
    headers.delete("x-functions-key");
    if (env.AZURE_FUNCTION_KEY)
      headers.set("x-functions-key", env.AZURE_FUNCTION_KEY);
    try {
      const response = await fetch(upstream, {
        method: request.method,
        headers,
        body:
          request.method === "GET" || request.method === "HEAD"
            ? undefined
            : request.body,
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const responseHeaders = new Headers(response.headers);
      responseHeaders.set("cache-control", "no-store");
      responseHeaders.set("x-content-type-options", "nosniff");
      responseHeaders.delete("set-cookie");
      // Never send the browser to the Azure origin to follow redirects without the proxy credential.
      if (response.status >= 300 && response.status < 400)
        return Response.json(
          {
            error: { code: "bad_gateway", message: "Unexpected API redirect." },
          },
          { status: 502, headers: { "cache-control": "no-store" } },
        );
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      });
    } catch (error) {
      const timeout =
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError");
      console.error(
        JSON.stringify({
          message: "API proxy failed",
          path: url.pathname,
          timeout,
        }),
      );
      return Response.json(
        {
          error: {
            code: timeout ? "gateway_timeout" : "bad_gateway",
            message: timeout ? "The API timed out." : "The API is unavailable.",
          },
        },
        {
          status: timeout ? 504 : 502,
          headers: { "cache-control": "no-store" },
        },
      );
    }
  },
} satisfies ExportedHandler<Env>;
