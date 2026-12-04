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
    throw new Error("Fable Cities integration patch could not find expected anchor in " + label + "; review the pinned upstream revision before continuing.");
  }
  return source.replace(anchor, anchor + addition);
}

function replaceOnce(source, before, after, label) {
  if (source.includes(after.trim())) return source;
  const first = source.indexOf(before);
  if (first < 0 || source.indexOf(before, first + before.length) >= 0) {
    throw new Error("Fable Cities integration patch could not uniquely locate " + label + "; review the pinned upstream revision before continuing.");
  }
  return source.slice(0, first) + after + source.slice(first + before.length);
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
    "let menuModule = null;\n",
    "let demoCityBuilder = null;\n",
    "src/main.js demo builder state",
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

  const oldDemo = [
    "  if (config.demo) {",
    "    setLoading(0.92, 'Building city');",
    "    try {",
    "      const { buildDemoCity } = await import('./demo/DemoCity.js');",
    "      await buildDemoCity(ctx);",
    "      ctx.moduleStatus.demo = { ok: true };",
    "    } catch (err) {",
    "      console.error('[main] demo city failed', err);",
    "      ctx.moduleStatus.demo = { ok: false, error: String(err && err.stack || err) };",
    "      debug.errors.push(`demo: ${err && err.message}`);",
    "    }",
    "  }",
    "",
  ].join("\n");
  const newDemo = `  if (config.demo) {
    // Import the city builder now, but do not build the entire showcase city before first entry.
    // The user gets a live, controllable world first; the demo city is populated immediately after
    // the first rendered frames, without keeping the loading screen over the whole simulation.
    setLoading(0.92, 'Preparing city');
    try {
      ({ buildDemoCity: demoCityBuilder } = await import('./demo/DemoCity.js'));
      ctx.moduleStatus.demo = { ok: true, pending: true };
    } catch (err) {
      console.error('[main] demo city module failed to load', err);
      ctx.moduleStatus.demo = { ok: false, error: String(err && err.stack || err) };
      debug.errors.push('demo import: ' + (err && err.message));
    }
  }
`;
  next = replaceOnce(next, oldDemo, newDemo, "demo city startup block");

  const readyAnchor = "  events.emit('game:ready');\n";
  const readyAddition = `  if (demoCityBuilder) {
    // Yield to the browser so the first frame and controls are visible before expensive city
    // generation/simulation begins. The build remains part of the same live world.
    setTimeout(() => {
      Promise.resolve()
        .then(() => demoCityBuilder(ctx))
        .then(() => {
          ctx.moduleStatus.demo = { ok: true };
          debug.setCamera(config.cam, true) || debug.setCamera('city', true);
          events.emit('demo:ready');
        })
        .catch((err) => {
          console.error('[main] demo city failed', err);
          ctx.moduleStatus.demo = { ok: false, error: String(err && err.stack || err) };
          debug.errors.push('demo: ' + (err && err.message));
        });
    }, 0);
  }
`;
  next = insertAfter(next, readyAnchor, readyAddition, "game ready event");
  return next;
});

await patchFile("src/modules/registry.js", (source) => insertAfter(
  source,
  "export const MODULES = [\n",
  "  { name: 'perfguard', order: 1, load: () => import('./perfguard/index.js') },\n",
  "src/modules/registry.js",
));

console.log("Applied idempotent Fable Cities hardware-quality, early perfguard, and deferred demo-city startup patches.");
