import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
const bytes = readFileSync("artifacts/hackathon/lira-demo.webm");
const server = createServer((request, response) => {
  if (request.url === "/video.webm") { response.setHeader("content-type", "video/webm"); response.end(bytes); }
  else { response.setHeader("content-type", "text/html"); response.end('<video controls muted src="/video.webm" style="width:100%"></video>'); }
});
await new Promise(done => server.listen(0, "127.0.0.1", done));
let browser;
try {
  browser = await chromium.launch({ headless: true, executablePath: ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", chromium.executablePath()].find(existsSync) });
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port);
  const result = await page.evaluate(async () => {
    const video = document.querySelector("video");
    await new Promise((resolve, reject) => { if (video.readyState >= 1) return resolve(); video.onloadedmetadata = resolve; video.onerror = reject; });
    video.playbackRate = 8;
    const ended = new Promise((resolve, reject) => { video.onended = resolve; video.onerror = reject; setTimeout(() => reject(new Error("Video playback timed out")), 45000); });
    await video.play(); await ended;
    return { durationSeconds: video.duration, width: video.videoWidth, height: video.videoHeight, ended: video.ended, decodedFrames: video.getVideoPlaybackQuality().totalVideoFrames };
  });
  assert(result.ended && result.durationSeconds > 10 && result.decodedFrames > 20);
  writeFileSync("artifacts/hackathon/video-check.json", JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
} finally { await browser?.close(); await new Promise(done => server.close(done)); }
