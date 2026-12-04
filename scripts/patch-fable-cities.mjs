import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const game = path.join(root, "vendor", "fable-cities");

async function patchFile(relativePath, transform) {
  const file = path.join(game, relativePath);
  const before = await readFile(file, "utf8");
  const after = transform(before);
  if (after !== before) await writeFile(file, after, "utf8");
}

function insertAfter(source, anchor, addition, label) {
  if (source.includes(addition.trim())) return source;
  if (!source.includes(anchor)) {
    throw new Error(`Fable Cities integration patch could not find expected anchor in ${label}; review the pinned upstream revision before continuing.`);
  }
  return source.replace(anchor, anchor + addition);
}

await patchFile("src/main.js", (source) => {
  let next = insertAfter(
    source,
    "import { Config } from './core/Config.js';\n",
    "import { detectHardware, recommendQuality } from './shared/quality.js';\n",
    "src/main.js imports",
  );

  next = insertAfter(
    next,
    "  const config = new Config();\n",
    `  // Select hardware-appropriate quality BEFORE Engine and city modules are created.
  // This lets baked density, texture, vegetation and shadow settings match the device.
  if (!config.params.has('quality')) {
    try {
      config.quality = recommendQuality(detectHardware()).name;
    } catch (err) {
      console.warn('[main] hardware quality detection failed; using medium', err);
      config.quality = 'medium';
    }
  }
`,
    "src/main.js configuration",
  );
  return next;
});

await patchFile("src/modules/registry.js", (source) => insertAfter(
  source,
  "export const MODULES = [\n",
  "  { name: 'perfguard', order: 1, load: () => import('./perfguard/index.js') },\n",
  "src/modules/registry.js",
));

console.log("Applied idempotent Fable Cities hardware-quality and early perfguard integration patches.");
