import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { chromium } from "playwright-core";
const root = resolve("frontend/dist");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  const path = resolve(root, "." + (req.url === "/" ? "/index.html" : req.url.split("?")[0]));
  if (!path.startsWith(root + sep) || !existsSync(path)) { res.writeHead(404); res.end(); return; }
  res.setHeader("content-type", types[extname(path)] ?? "application/octet-stream"); res.end(readFileSync(path));
});
await new Promise(done => server.listen(0, "127.0.0.1", done));
let browser;
try {
  const executablePath = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", chromium.executablePath()].find(existsSync);
  browser = await chromium.launch({ executablePath, headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = []; page.on("pageerror", error => errors.push(error.message));
  await page.goto("http://127.0.0.1:" + server.address().port, { waitUntil: "networkidle" });
  if (!(await page.locator("body").innerText()).trim()) throw new Error("Empty graphical application");
  await page.keyboard.press("Tab");
  const focused = await page.evaluate(() => document.activeElement?.tagName);
  if (!focused || focused === "BODY") throw new Error("No keyboard focus target");
  await page.setViewportSize({ width: 390, height: 844 });
  mkdirSync("artifacts/browser", { recursive: true });
  await page.screenshot({ path: "artifacts/browser/mobile.png", fullPage: true });
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload({ waitUntil: "networkidle" });
  await page.context().setOffline(true);
  await page.reload({ waitUntil: "networkidle" });
  if (!(await page.locator("body").innerText()).trim()) throw new Error("Empty offline shell");
  await page.context().setOffline(false);
  if (errors.length) throw new Error(errors.join("\n"));
  console.log(JSON.stringify({ rendered: true, keyboardFocusable: true, offlineShellReloaded: true, pageErrors: errors, screenshot: "artifacts/browser/mobile.png",
    limitation: "Landing page and offline shell check. Authenticated case workflow, screen reader semantics and practice-draft restoration require additional tests." }));
} finally { await browser?.close(); await new Promise(done => server.close(done)); }
