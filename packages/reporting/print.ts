import { exportFooter } from "../domain/invariants.js";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { LiRAError } from "../contracts/errors.js";
import type { Locale } from "../contracts/model.js";

export interface PrintSection { heading: string; lines: string[] }
export interface PrintDocument { locale: Locale; title: string; subheading: string; sections: PrintSection[]; footer: string }
export interface Printer { pdf(document: PrintDocument): Promise<Buffer> }
const encode = (s: string) => s.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

function executable() {
  if (process.env.LIRA_CHROMIUM_PATH) return process.env.LIRA_CHROMIUM_PATH;
  const win = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles].filter(Boolean).flatMap(path => [
    join(path!, "Microsoft", "Edge", "Application", "msedge.exe"),
    join(path!, "Google", "Chrome", "Application", "chrome.exe"),
  ]);
  // Playwright's own Chromium before system browsers: CI runners ship a google-chrome that fails to print headless.
  return [...win, chromium.executablePath(), "/usr/bin/chromium", "/usr/bin/google-chrome"].find(existsSync);
}
export class ChromiumPrinter implements Printer {
  private active = 0;
  async pdf(document: PrintDocument) {
    if (this.active >= 2) throw new LiRAError(429, "PRINT_BUSY");
    this.active++;
    let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
    try {
      const font = (await readFile(resolve("packages/reporting/assets/NotoSansKannada.ttf"))).toString("base64");
      browser = await chromium.launch({
        headless: true, executablePath: executable(), timeout: 12_000,
        args: ["--disable-background-networking", "--disable-component-update", "--no-first-run",
          "--host-resolver-rules=MAP * ~NOTFOUND", "--proxy-server=http://127.0.0.1:1", "--disable-sync"],
      });
      const context = await browser.newContext({ serviceWorkers: "block", offline: true, javaScriptEnabled: false });
      await context.route("**/*", route => route.abort());
      const page = await context.newPage();
      page.setDefaultTimeout(8_000);
      const sections = document.sections.map(section =>
        "<section><h2>" + encode(section.heading) + "</h2><ul>" + section.lines.map(line => "<li>" + encode(line) + "</li>").join("") + "</ul></section>").join("");
      await page.setContent('<!doctype html><html lang="' + document.locale + '"><meta charset="UTF-8">' +
        '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; font-src data:">' +
        '<title>' + encode(document.title) + '</title><style>' +
        '@font-face{font-family:Desk;src:url(data:font/ttf;base64,' + font + ') format("truetype");font-weight:100 900}' +
        '@page{size:A4;margin:15mm 15mm 17mm}body{font:10.75pt/1.4 Desk,sans-serif;color:#171717;overflow-wrap:anywhere}' +
        'h1{font-size:22pt;margin:0}h2{font-size:13pt;break-after:avoid;margin:10pt 0 3pt}p,ul{margin:0}' +
        'ul{padding-inline-start:21px}li{break-inside:avoid}' +
        'header{border-bottom:1pt solid #222;padding-bottom:10pt;margin-bottom:12pt}footer{margin-top:9pt;border-top:1pt solid #222;padding-top:6pt;font-size:9pt}</style>' +
        '<body><header><h1>' + encode(document.title) + '</h1><p>' + encode(document.subheading) + '</p></header><main>' +
        sections + '</main><footer>' + encode(document.footer) + '</footer></body></html>', { waitUntil: "load" });
      await page.evaluate(() => globalThis.document.fonts.ready.then(() => true));
      // V19: the disclaimer is printed on every page, whatever the caller's own footer says.
      return await page.pdf({ format: "A4", preferCSSPageSize: true, tagged: true, outline: true, printBackground: false, displayHeaderFooter: true,
        headerTemplate: "<span></span>", footerTemplate: '<div style="font:8pt sans-serif;width:100%;text-align:center;color:#333">' +
          encode(exportFooter) + ' · <span class="pageNumber"></span>/<span class="totalPages"></span></div>' });
    } catch (error) {
      console.error("LOCAL_PRINT_UNAVAILABLE", error);
      throw new LiRAError(503, "LOCAL_PRINT_UNAVAILABLE");
    } finally {
      try { await browser?.close(); } finally { this.active--; }
    }
  }
}

