import { setTimeout as delay } from "node:timers/promises";

// A freshly deployed Functions instance can temporarily have no HTTP routes.
// Only its empty 404 is retried; application JSON errors and other statuses
// remain failures. One deadline is shared by the entire persistence check.
export async function smokeRequest(
  url,
  init,
  { deadline = 0, now = Date.now, wait = delay, log = console.warn } = {},
) {
  for (;;) {
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(60_000),
    });
    if (
      response.status !== 404 ||
      (await response.clone().text()).trim() !== ""
    )
      return response;
    const remaining = deadline - now();
    if (remaining <= 0) return response;
    log(
      `[smoke] ${init.method ?? "GET"} ${new URL(url).pathname}: empty 404 while API routes settle; retrying (${Math.ceil(remaining / 1000)}s remaining).`,
    );
    await wait(Math.min(2000, remaining));
  }
}
