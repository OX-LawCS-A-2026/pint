import { spawn } from "node:child_process";
export function start(command, args, options = {}) {
  const child = spawn(command, args, { stdio: "inherit", ...options });
  child.on("error", (error) => {
    console.error(error);
    process.exitCode = 1;
  });
  return child;
}
export async function ready(url, child, timeout = 120_000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    if (child && child.exitCode !== null)
      throw new Error(`Process exited before ${url} became ready.`);
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (response.ok) return;
    } catch {
      /* Retry until the readiness deadline. */
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Timed out waiting for ${url}.`);
}
export function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = start(command, args, options);
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} exited ${code}.`)),
    );
  });
}
