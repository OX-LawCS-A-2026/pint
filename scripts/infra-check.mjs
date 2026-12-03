import { mkdir, readFile } from "node:fs/promises";
import { run } from "./process.mjs";
import {
  assertNoUnscopedCopyIndex,
  assertNoRoleDefinitionWrites,
} from "./arm-validation.mjs";
await mkdir(".local/infra", { recursive: true });
for (const name of ["main", "shared", "cosmos-access", "bootstrap-roles"]) {
  await run("az", [
    "bicep",
    "build",
    "--file",
    `infra/${name}.bicep`,
    "--outfile",
    `.local/infra/${name}.json`,
  ]);

  const template = JSON.parse(
    await readFile(`.local/infra/${name}.json`, "utf8"),
  );
  assertNoUnscopedCopyIndex(template, name);
  if (name !== "bootstrap-roles") assertNoRoleDefinitionWrites(template, name);
}
