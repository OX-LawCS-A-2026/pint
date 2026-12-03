import { mkdir } from "node:fs/promises";
import { run } from "./process.mjs";
await mkdir(".local/infra", { recursive: true });
for (const name of ["main", "shared", "cosmos-access"])
  await run("az", [
    "bicep",
    "build",
    "--file",
    `infra/${name}.bicep`,
    "--outfile",
    `.local/infra/${name}.json`,
  ]);
