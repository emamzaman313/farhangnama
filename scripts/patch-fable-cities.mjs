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

  const readyAnchor = "  events.emit('game:ready');";
  const readyAddition = "";
  next = insertAfter(next, readyAnchor, readyAddition, "game ready event");
  return next;
});

await patchFile("src/main.js", (source) => {
  const start = source.indexOf("  // --- load modules in order ---");
  const end = source.indexOf("  // An empty world has no city to look at.", start);
  if (start < 0 || end < 0) {
    if (source.includes("const criticalNames = new Set(['terrain']);")) return source;
    throw new Error("Could not locate the original module boot section for staged startup.");
  }

  const staged = `  // --- staged boot: show a live terrain scene before optional systems initialise ---
  const list = [...MODULES].sort((a, b) => a.order - b.order).filter((m) => !config.focus || config.focus.includes(m.name));
  const criticalNames = new Set(['perfguard', 'terrain']);
  const critical = list.filter((entry) => criticalNames.has(entry.name));
  const deferred = list.filter((entry) => !criticalNames.has(entry.name));

  async function loadEntries(entries) {
    for (const entry of entries) {
      // Yield a frame between module initialisers so input and rendering stay responsive.
      // This changes scheduling only; visual quality, geometry, shadows and effects stay intact.
      await new Promise((resolve) => requestAnimationFrame(resolve));
      setLoading(0.35, \`Preparing \${entry.name}\`);
      const t0 = performance.now();
      try {
        const mod = await entry.load();
        ctx.modules[entry.name] = mod;
        if (typeof mod.init === 'function') await mod.init(ctx);
        if (typeof mod.update === 'function') {
          const fn = (dt, elapsed) => mod.update(dt, elapsed);
          fn.moduleName = entry.name;
          engine.onUpdate(fn);
        }
        ctx.moduleStatus[entry.name] = { ok: true, ms: Math.round(performance.now() - t0) };
        events.emit(\`module:ready:\${entry.name}\`, mod);
      } catch (err) {
        console.error(\`[main] module "\${entry.name}" failed to initialise\`, err);
        ctx.moduleStatus[entry.name] = { ok: false, error: String(err && err.stack || err) };
        debug.errors.push(\`module \${entry.name}: \${err && err.message}\`);
      }
      // Let the browser process input and paint between expensive subsystem initializers.
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
  }

  await loadEntries(critical);

  if (config.demo) {
    try {
      ({ buildDemoCity: demoCityBuilder } = await import('./demo/DemoCity.js'));
    } catch (err) {
      console.error('[main] demo city module failed to load', err);
      ctx.moduleStatus.demo = { ok: false, error: String(err && err.stack || err) };
      debug.errors.push('demo import: ' + (err && err.message));
    }
  }

  // The world is now rendered and controllable. Load editor, simulation, traffic, effects,
  // audio and interface systems after first entry, without blocking the loading overlay.
`;
  let next = source.slice(0, start) + staged + source.slice(end);

  // Showcase execution is moved behind the first playable frame as well.
  const showcaseStart = next.indexOf("  // --- module showcases");
  const emptyWorld = next.indexOf("  // An empty world has no city to look at.", showcaseStart);
  if (showcaseStart >= 0 && emptyWorld >= 0) {
    next = next.slice(0, showcaseStart) + next.slice(emptyWorld);
  }

  const readyAnchor = "  events.emit('game:ready');";
  const deferredStart = `  setTimeout(() => {
    (async () => {
      await loadEntries(deferred);
      events.emit('modules:ready');

      if (config.showcase) {
        const showcases = import.meta.glob('./modules/*/showcase.js');
        for (const name of config.showcase) {
          const key = \`./modules/\${name}/showcase.js\`;
          try {
            if (!showcases[key]) throw new Error(\`no showcase.js for module "\${name}"\`);
            const mod = await showcases[key]();
            await mod.showcase(ctx);
            ctx.moduleStatus[\`showcase:\${name}\`] = { ok: true };
          } catch (err) {
            ctx.moduleStatus[\`showcase:\${name}\`] = { ok: false, error: String(err && err.stack || err) };
            debug.errors.push(\`showcase \${name}: \${err && err.message}\`);
          }
        }
      }

      if (demoCityBuilder) {
        setLoading(0.92, 'Finishing city');
        await demoCityBuilder(ctx);
        ctx.moduleStatus.demo = { ok: true };
        debug.setCamera(config.cam, true) || debug.setCamera('city', true);
        events.emit('demo:ready');
      }
    })().catch((err) => {
      console.error('[main] deferred startup failed', err);
      debug.errors.push('deferred startup: ' + (err && err.message));
    });
  }, 0);
`;
  if (next.includes(deferredStart.trim())) return next;
  if (!next.includes(readyAnchor)) throw new Error("Could not find game:ready event for staged startup.");
  return next.replace(readyAnchor, readyAnchor + "\n" + deferredStart);
});


await patchFile("src/modules/simulation/index.js", (source) => {
  const anchor = "  fastForward(gameSeconds) { api.tick(Math.round(gameSeconds / 60)); },\n";
  const addition = `  /** Same deterministic minute-by-minute simulation, but yield between batches so rendering and input stay responsive. */
  async fastForwardBatched(gameSeconds, chunkMinutes = 720) {
    const total = Math.max(0, Math.round(gameSeconds / 60));
    const batchSize = Math.max(1, Math.floor(chunkMinutes));
    if (!total) return;
    clock.resetPending();
    const reportBefore = economy.lastBudget();
    economy.quiet = true;
    try {
      for (let offset = 0; offset < total; offset += batchSize) {
        const end = Math.min(total, offset + batchSize);
        for (let i = offset; i < end; i++) { clock.advance(60); simMinute(true); }
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
    } finally {
      economy.quiet = false;
      clock.resetPending();
    }
    const report = economy.lastBudget();
    if (report && report !== reportBefore) economy.notifyBudget(report);
    emitSimTick(true);
  },
`;
  return insertAfter(source, anchor, addition, "simulation batched fast-forward API");
});

await patchFile("src/modules/buildings/index.js", (source) => {
  let next = insertAfter(
    source,
    "let bulk = false;\n",
    "let batching = false;\n",
    "buildings batched fast-forward state",
  );
  next = insertAfter(
    next,
    "    fastForward,\n",
    "    fastForwardBatched,\n",
    "buildings API",
  );
  const updateAnchor = "export function update(dt) {\n  if (!ctxRef || !renderer) return;\n";
  next = insertAfter(
    next,
    updateAnchor,
    "  if (batching) return;\n",
    "buildings update batching guard",
  );
  const detailAnchor = "// ------------------------------------------------------------------------------------------------\n// detail streaming (LOD)\n";
  const fn = `async function fastForwardBatched(gameSeconds, stepsPerFrame = 12) {
  if (!Number.isFinite(gameSeconds) || gameSeconds <= 0) return;
  const total = Math.min(gameSeconds, 400 * DAY);
  const batchSize = Math.max(1, Math.floor(stepsPerFrame));
  batching = true;
  bulk = true;
  try {
    growthAcc += total;
    let guard = 24 * 365;
    let batch = 0;
    while (growthAcc >= BULK_STEP && guard-- > 0) {
      growthStep(BULK_STEP);
      growthAcc -= BULK_STEP;
      batch++;
      if (batch >= batchSize) {
        batch = 0;
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
    }
    if (guard <= 0) growthAcc = 0;
  } finally {
    bulk = false;
    batching = false;
  }
  refreshDetail(true);
  try {
    if (ctxRef.renderer.compileAsync) await ctxRef.renderer.compileAsync(ctxRef.scene, ctxRef.camera);
    else ctxRef.renderer.compile(ctxRef.scene, ctxRef.camera);
  } catch (err) { /* non-fatal shader warm-up */ }
}

`;
  next = insertAfter(next, detailAnchor, fn, "buildings batched fast-forward implementation");
  return next;
});

await patchFile("src/demo/DemoCity.js", (source) => {
  let next = source;
  if (!next.includes("await sim.fastForwardBatched(")) {
    next = next.replaceAll("sim.fastForward(", "await sim.fastForwardBatched(");
  }
  if (!next.includes("await buildings?.fastForwardBatched?.(")) {
    next = next.replaceAll("buildings?.fastForward?.(", "await buildings?.fastForwardBatched?.(");
  }
  if (next === source) return source;
  return next;
});

await patchFile("src/modules/perfguard/index.js", (source) => replaceOnce(
  source,
  "  S.auto = enabled && autoPref !== '0';",
  "  S.auto = enabled && (force || autoPref !== '0');",
  "force-enable runtime performance guard",
));

await patchFile("src/modules/perfguard/guard.js", (source) => {
  let next = replaceOnce(source, "targetFps: 45,", "targetFps: 35,", "performance guard target FPS");
  next = replaceOnce(next, "recoverFps: 55,", "recoverFps: 48,", "performance guard recovery FPS");
  next = replaceOnce(next, "sustainMs: 4000,", "sustainMs: 1800,", "performance guard sustain window");
  next = replaceOnce(next, "cooldownMs: 8000,", "cooldownMs: 5000,", "performance guard cooldown");
  next = replaceOnce(next, "warmupMs: 6000,", "warmupMs: 2500,", "performance guard warmup");
  return next;
});

await patchFile("src/modules/registry.js", (source) => insertAfter(
  source,
  "export const MODULES = [\n",
  "  { name: 'perfguard', order: 1, load: () => import('./perfguard/index.js') },\n",
  "src/modules/registry.js",
));

await patchFile("src/core/Engine.js", (source) => {
  let next = insertAfter(
    source,
    "    this._registeredList = new Set();\n",
    "    this._envSpecDirty = true;\n",
    "Engine environment-material cache state",
  );
  next = insertAfter(
    next,
    "    this._registeredList.add(material);\n",
    "    this._envSpecDirty = true;\n",
    "Engine material registration dirty flag",
  );
  const refreshEnd = "      if (u.value !== v) u.value = v;\n    }\n  }\n  setFog(color, density) {";
  const refreshReplacement = "      if (u.value !== v) u.value = v;\n    }\n    this._envSpecDirty = false;\n  }\n  setFog(color, density) {";
  next = replaceOnce(next, refreshEnd, refreshReplacement, "Engine environment-material refresh end");
  const oldTick = "    if (this._materialsDirty || this.frame % 180 === 0) this._scanMaterials();\n    this._refreshEnvSpec();";
  const newTick = "    // Explicit registrations mark the material cache dirty. Keep a slower safety sweep for\n    // dynamically-added scene objects, and refresh environment uniforms only when needed.\n    if (this._materialsDirty || this.frame % 600 === 0) this._scanMaterials();\n    if (this._envSpecDirty || this.frame % 120 === 0) this._refreshEnvSpec();";
  next = replaceOnce(next, oldTick, newTick, "Engine per-frame material maintenance");
  return next;
});

await patchFile("src/main.js", (source) => replaceOnce(
  source,
  "if (!config.demo && !config.showcase) {",
  "if (!config.demo && !config.showcase && !(config.params && config.params.has('cam'))) {",
  "skip expensive buildable-start scan for pinned camera",
));

console.log("Applied idempotent Fable Cities hardware-quality, early perfguard, and deferred demo-city startup patches.");
