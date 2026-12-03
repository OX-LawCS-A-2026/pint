import { setup } from "./local-setup.mjs";
import { start, run, ready } from "./process.mjs";
await setup();
await run("npm", ["run", "build", "-w", "@pint/contracts"]);
await run("npm", ["run", "build", "-w", "@pint/api"]);
await ready("http://127.0.0.1:8080/ready");
const children = [
  start("func", ["start", "--port", "7071"], { cwd: "apps/api" }),
];
function stop() {
  for (const child of children) child.kill("SIGTERM");
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
await ready("http://127.0.0.1:7071/api/health", children[0]);
children.push(start("npm", ["run", "watch", "-w", "@pint/api"]));
children.push(start("npm", ["run", "dev", "-w", "@pint/web"]));
for (const child of children)
  child.on("exit", () => {
    stop();
  });
