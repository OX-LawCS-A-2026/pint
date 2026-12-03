import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
export default defineConfig({
  plugins: [
    cloudflareTest({
      config: true,
      miniflare: {
        bindings: {
          API_ORIGIN: "https://api.example.test",
          AZURE_FUNCTION_KEY: "test-key",
        },
      },
    }),
  ],
  test: { include: ["tests/**/*.worker.test.ts"] },
});
