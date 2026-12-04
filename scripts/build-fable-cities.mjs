import { cp, mkdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const game = path.join(root, "vendor", "fable-cities");
const emptyPublic = path.join(root, ".cache", "fable-empty-public");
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

await mkdir(emptyPublic, { recursive: true });
if (!existsSync(path.join(game, "node_modules", "vite"))) {
  run("npm", ["ci"], game);
}

// Keep the upstream Vite config and source intact. The empty publicDir prevents
// the 216 MB upstream texture/model library from being copied into this deploy;
// those unchanged assets are served through the same-origin rewrite in next.config.ts.
run("npm", ["run", "build", "--", "--publicDir", emptyPublic], game);

if (!existsSync(path.join(dist, "index.html"))) {
  throw new Error("Fable Cities build did not produce dist/index.html");
}
await rm(output, { recursive: true, force: true });
await mkdir(path.dirname(output), { recursive: true });
await cp(dist, output, { recursive: true });
await rm(emptyPublic, { recursive: true, force: true });
console.log("Fable Cities original source built into public/iran-farda-city.");
