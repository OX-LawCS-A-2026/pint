import { bindings, defineConfig } from "cf/config";
export default defineConfig(({ mode }) => {
  const target = mode ?? "development";
  if (!["development", "test", "dev", "prod"].includes(target))
    throw new Error(
      `Unsupported mode: ${target}. Use development, dev or prod explicitly.`,
    );
  const local = target === "development" || target === "test";
  const origin = local ? "http://127.0.0.1:7071" : process.env.API_ORIGIN;
  if (!origin)
    throw new Error("Set API_ORIGIN to the Azure Function App HTTPS origin.");
  const url = new URL(origin);
  if (
    !local &&
    (url.protocol !== "https:" ||
      !url.hostname.endsWith(".azurewebsites.net") ||
      url.username ||
      url.password ||
      url.port ||
      url.pathname !== "/" ||
      url.search ||
      url.hash)
  ) {
    throw new Error(
      "API_ORIGIN must be an Azure Function App HTTPS origin without a path or credentials.",
    );
  }

  return {
    worker: {
      name: local ? "pint-local" : `pint-${target}`,
      entrypoint: "./worker/index.ts",
      compatibilityDate: "2026-12-03",
      compatibilityFlags: ["nodejs_compat"],
      workersDev: true,
      assets: {
        notFoundHandling: "single-page-application",
        runWorkerFirst: ["/api", "/api/*"],
      },
      env: {
        API_ORIGIN: bindings.text(origin),
        AZURE_FUNCTION_KEY: bindings.secret(),
        ASSETS: bindings.assets(),
      },
      observability: {
        enabled: true,
        logs: { enabled: true, headSamplingRate: 1 },
        traces: { enabled: true, headSamplingRate: 0.01 },
      },
    },
  };
});
