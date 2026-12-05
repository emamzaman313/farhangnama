import { cp, mkdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const game = path.join(root, "vendor", "fable-cities");
const config = path.join(root, "scripts", "fable-cities.vite.config.mjs");
const patcher = path.join(root, "scripts", "patch-fable-cities.mjs");
const output = path.join(root, "public", "iran-farda-city");
const dist = path.join(game, "dist");

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed with exit code ${result.status}`);
  }
}

if (!existsSync(path.join(game, "src", "main.js"))) {
  throw new Error("Fable Cities submodule is missing. Ensure Vercel checks out public Git submodules.");
}

// Keep upstream source pinned and pristine in Git; apply only deterministic integration patches
// inside the build workspace so quality is selected before the engine and city are initialized.
run(process.execPath, [patcher], root);

if (!existsSync(path.join(game, "node_modules", "vite"))) {
  run("npm", ["ci"], game);
}

// Build the upstream project with its own Vite version and config, but disable
// copying the 216 MB public/assets directory. Those unchanged assets are served
// by the same-origin rewrite configured in next.config.ts.
run("npm", ["run", "build", "--", "--config", config], game);

if (!existsSync(path.join(dist, "index.html"))) {
  throw new Error("Fable Cities build did not produce dist/index.html");
}
await rm(output, { recursive: true, force: true });
await mkdir(path.dirname(output), { recursive: true });
await cp(dist, output, { recursive: true });
console.log("Original Fable Cities source built into public/iran-farda-city.");
