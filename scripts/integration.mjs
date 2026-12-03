import { setup, localValues } from "./local-setup.mjs";
import { run, start, ready } from "./process.mjs";
import { persistenceRoundTrip } from "./smoke.mjs";
await setup();
await run("docker", ["compose", "up", "-d"]);
await ready("http://127.0.0.1:8080/ready", undefined, 180_000);
await run("npm", ["run", "build", "-w", "@pint/contracts"]);
await run("npm", ["run", "build", "-w", "@pint/api"]);
const child = start("func", ["start", "--port", "7072"], {
  cwd: "apps/api",
  env: { ...process.env, ...localValues },
});
try {
  await ready("http://127.0.0.1:7072/api/health", child);
  await persistenceRoundTrip("http://127.0.0.1:7072");
  console.log("Backend HTTP integration passed against Azurite and Cosmos.");
} finally {
  child.kill("SIGTERM");
}
