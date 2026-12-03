import { mkdir, readFile } from "node:fs/promises";
import { run } from "./process.mjs";
import { assertNoUnscopedCopyIndex } from "./arm-validation.mjs";
await mkdir(".local/infra", { recursive: true });
for (const name of ["main", "shared", "cosmos-access"]) {
  await run("az", [
    "bicep",
    "build",
    "--file",
    `infra/${name}.bicep`,
    "--outfile",
    `.local/infra/${name}.json`,
  ]);

  assertNoUnscopedCopyIndex(
    JSON.parse(await readFile(`.local/infra/${name}.json`, "utf8")),
    name,
  );
}
