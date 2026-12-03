import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { run } from "./process.mjs";
const dest = ".local/api-package";
await rm(dest, { recursive: true, force: true });
await mkdir(dest, { recursive: true });
for (const path of [
  "package.json",
  "package-lock.json",
  "apps/api/package.json",
  "apps/web/package.json",
  "packages/contracts/package.json",
  "apps/api/dist",
  "packages/contracts/dist",
]) {
  await mkdir(`${dest}/${path.slice(0, path.lastIndexOf("/") + 1)}`, {
    recursive: true,
  });
  await cp(path, `${dest}/${path}`, { recursive: true });
}
// Install production dependencies from the same committed lockfile validated in CI.
await run(
  "npm",
  [
    "ci",
    "--omit=dev",
    "--ignore-scripts",
    "--workspace=@pint/api",
    "--workspace=@pint/contracts",
  ],
  { cwd: dest },
);
// Materialize the workspace package so deployment archives never depend on symlink handling.
await rm(`${dest}/node_modules/@pint/contracts`, {
  recursive: true,
  force: true,
});
await cp(`${dest}/packages/contracts`, `${dest}/node_modules/@pint/contracts`, {
  recursive: true,
});
await rm(`${dest}/node_modules/@pint/api`, { recursive: true, force: true });
await cp("apps/api/host.json", `${dest}/host.json`);
const source = JSON.parse(await readFile("apps/api/package.json", "utf8"));
await writeFile(
  `${dest}/package.json`,
  JSON.stringify(
    {
      name: "pint-function-package",
      version: source.version,
      private: true,
      type: "module",
      main: "apps/api/dist/api/functions.js",
    },
    null,
    2,
  ),
);
console.log(`Function package ready: ${dest}`);
