import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(path.join(process.cwd(), "vendor/fable-cities/package.json"));
const puppeteer = require("puppeteer-core");
const origin = process.env.SMOKE_ORIGIN || "http://127.0.0.1:3000";
const errors = [];
const badResponses = [];
const failedRequests = [];
const navigations = [];

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
  protocolTimeout: 30000,
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--mute-audio",
  ],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  page.setDefaultTimeout(30000);
  page.on("console", (message) => {
    if (message.type() === "error") errors.push({ type: "console", text: message.text() });
  });
  page.on("pageerror", (error) => errors.push({ type: "pageerror", text: String(error) }));
  page.on("requestfailed", (request) => failedRequests.push({
    url: request.url(),
    error: request.failure()?.errorText || "request failed",
  }));
  page.on("framenavigated", (frame) => navigations.push(frame.url()));
  page.on("response", (response) => {
    const url = response.url();
    if (response.status() >= 400 && (url.includes("/iran-farda-city/assets/") || /\/assets\//.test(url))) {
      badResponses.push({ status: response.status(), url });
    }
  });

  const response = await page.goto(`${origin}/iran-farda/city`, {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });
  if (!response || !response.ok()) throw new Error(`CultureNama route returned ${response?.status() ?? "no response"}`);

  await page.waitForSelector('[aria-label="تنظیم کیفیت گرافیکی"]', { timeout: 30000 });
  await page.waitForSelector('button[aria-pressed="true"]', { timeout: 30000 });
  await page.click('[data-testid="launch-city"]');
  await page.waitForSelector('iframe[title="Fable Cities — بازی اصلی شهرسازی سه‌بعدی"]', { timeout: 30000 });
  await page.waitForFunction(() => {
    const frame = document.querySelector('iframe[title="Fable Cities — بازی اصلی شهرسازی سه‌بعدی"]');
    return frame && frame.contentWindow && frame.contentWindow.location.href.includes("/iran-farda-city/");
  }, { timeout: 30000 });

  const frame = page.frames().find((item) => item.url().includes("/iran-farda-city/index.html"));
  if (!frame) throw new Error("Fable Cities iframe did not navigate to its built index.html");

  try {
    await frame.waitForFunction(
      () => window.__game && window.__game.ready === true,
      { timeout: 180000, polling: 250 },
    );
  } catch (error) {
    const snapshot = await frame.evaluate(() => ({
      href: location.href,
      title: document.title,
      loading: document.querySelector("#loading-status")?.textContent || null,
      gamePresent: !!window.__game,
      ready: window.__game?.ready ?? null,
      modules: window.__game?.moduleStatus || null,
      errors: window.__game?.stats?.().errors || null,
      canvas: (() => {
        const c = document.querySelector("#game");
        return c ? { width: c.width, height: c.height, webgl: !!c.getContext("webgl2") || !!c.getContext("webgl") } : null;
      })(),
    })).catch((e) => ({ snapshotError: String(e) }));
    console.error(JSON.stringify({ readyWaitError: String(error), snapshot, consoleErrors: errors, badResponses, failedRequests, navigations }, null, 2));
    throw error;
  }

  // Verify every deferred gameplay subsystem after the first playable frame; this route
  // intentionally skips the expensive automatic showcase-city simulation.
  const requiredModules = [
    "terrain", "perfguard", "roads", "zoning", "buildings", "props", "traffic",
    "effects", "simulation", "tools", "ui", "audio",
  ];
  await frame.waitForFunction(
    (required) => {
      const status = window.__game && window.__game.moduleStatus;
      return !!status && required.every((name) => status[name]);
    },
    { timeout: 300000, polling: 500 },
    requiredModules,
  );

  // Sample a sustained run after all gameplay systems are initialised. The menu is intentionally disabled on this direct-entry route, and the demo city is intentionally skipped.
  const firstFrame = await frame.evaluate(() => window.__game.stats().frame);
  await frame.waitForFunction(
    (startFrame) => window.__game.stats().frame >= startFrame + 120,
    { timeout: 30000, polling: 250 },
    firstFrame,
  );

  const result = await frame.evaluate(() => ({
    ready: window.__game.ready,
    moduleStatus: window.__game.moduleStatus,
    errors: window.__game.stats().errors,
    stats: window.__game.stats(),
    moduleNames: Object.keys(window.__game.moduleStatus || {}),
    hasScene: !!window.__game.scene,
    canvas: (() => {
      const c = document.querySelector("#game");
      return c ? { width: c.width, height: c.height } : null;
    })(),
  }));

  const failedModules = Object.entries(result.moduleStatus || {}).filter(([, status]) => !status.ok);
  console.log(JSON.stringify({ route: response.url(), result, consoleErrors: errors, badResponses, failedRequests, navigations }, null, 2));
  if (!result.ready || !result.hasScene || failedModules.length || result.errors.length || errors.length || badResponses.length) {
    throw new Error(`Fable Cities smoke test failed: ready=${result.ready}, failedModules=${failedModules.length}, runtimeErrors=${result.errors.length}, consoleErrors=${errors.length}, badResponses=${badResponses.length}`);
  }
} catch (error) {
  console.error("Fable Cities integration smoke test failed:", error?.stack || error);
  if (errors.length || badResponses.length || failedRequests.length) {
    console.error(JSON.stringify({ consoleErrors: errors, badResponses, failedRequests, navigations }, null, 2));
  }
  process.exitCode = 1;
} finally {
  await browser.close();
}
