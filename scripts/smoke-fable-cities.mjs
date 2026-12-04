import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(path.join(process.cwd(), "vendor/fable-cities/package.json"));
const puppeteer = require("puppeteer-core");
const origin = process.env.SMOKE_ORIGIN || "http://127.0.0.1:3000";
const errors = [];
const badResponses = [];

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH,
  headless: true,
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
  page.on("console", (message) => {
    if (message.type() === "error") errors.push({ type: "console", text: message.text() });
  });
  page.on("pageerror", (error) => errors.push({ type: "pageerror", text: String(error) }));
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

  await page.waitForSelector('iframe[title="Fable Cities — بازی اصلی شهرسازی سه‌بعدی"]', { timeout: 30000 });
  await page.waitForFunction(() => {
    const frame = document.querySelector('iframe[title="Fable Cities — بازی اصلی شهرسازی سه‌بعدی"]');
    return frame && frame.contentWindow && frame.contentWindow.location.href.includes("/iran-farda-city/");
  }, { timeout: 30000 });

  const frame = page.frames().find((item) => item.url().includes("/iran-farda-city/index.html"));
  if (!frame) throw new Error("Fable Cities iframe did not navigate to its built index.html");

  await frame.waitForFunction(
    () => window.__game && window.__game.ready === true,
    { timeout: 180000, polling: 250 },
  );
  await frame.evaluate(() => window.__game.waitStable(30));

  const result = await frame.evaluate(() => ({
    ready: window.__game.ready,
    moduleStatus: window.__game.moduleStatus,
    errors: window.__game.stats().errors,
    stats: window.__game.stats(),
    hasScene: !!window.__game.scene,
    canvas: (() => {
      const c = document.querySelector("#game");
      return c ? { width: c.width, height: c.height } : null;
    })(),
  }));

  const failedModules = Object.entries(result.moduleStatus || {}).filter(([, status]) => !status.ok);
  console.log(JSON.stringify({ route: response.url(), result, consoleErrors: errors, badResponses }, null, 2));
  if (!result.ready || !result.hasScene || failedModules.length || result.errors.length || errors.length || badResponses.length) {
    throw new Error(`Fable Cities smoke test failed: ready=${result.ready}, failedModules=${failedModules.length}, runtimeErrors=${result.errors.length}, consoleErrors=${errors.length}, badResponses=${badResponses.length}`);
  }
} catch (error) {
  console.error("Fable Cities integration smoke test failed:", error?.stack || error);
  if (errors.length || badResponses.length) {
    console.error(JSON.stringify({ consoleErrors: errors, badResponses }, null, 2));
  }
  process.exitCode = 1;
} finally {
  await browser.close();
}
