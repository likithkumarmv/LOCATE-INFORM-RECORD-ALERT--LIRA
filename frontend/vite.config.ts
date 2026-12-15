import react from "@vitejs/plugin-react";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { defineConfig } from "vite";

const resolveFrontend = createRequire(import.meta.url).resolve;
const resolveTransformers = createRequire(resolveFrontend("@huggingface/transformers")).resolve;
const ortDist = dirname(resolveTransformers("onnxruntime-web"));

/** `npm run dev` here forwards API calls to the desk server started by `npm run desk:web` in ../backend. */
export default defineConfig({
  plugins: [react(), {
    name: "lira-offline-shell",
    generateBundle(_options, bundle) {
      const files = ["/", "/index.html", ...Object.keys(bundle)
        .filter(name => name.startsWith("assets/") && !name.endsWith(".wasm") && !/\/(?:private-voice-|ort-wasm-|asr-|transformers\.web-)/.test(name))
        .map(name => "/" + name)];
      const version = "lira-shell-" + Date.now();
      this.emitFile({ type: "asset", fileName: "sw.js", source: `const CACHE=${JSON.stringify(version)}, FILES=${JSON.stringify(files)};
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('lira-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||!FILES.includes(url.pathname))return;event.respondWith(fetch(event.request).catch(()=>caches.match(event.request).then(hit=>hit||Response.error())))})` });
    },
  }],
  resolve: { alias: [
    { find: /^voice-ort-loader\.mjs(?=\?|$)/, replacement: join(ortDist, "ort-wasm-simd-threaded.jsep.mjs") },
    { find: /^voice-ort-engine\.wasm(?=\?|$)/, replacement: join(ortDist, "ort-wasm-simd-threaded.jsep.wasm") },
  ] },
  build: { assetsInlineLimit: 0 },
  worker: { format: "es" },
  server: { host: "127.0.0.1", port: 5173, proxy: Object.fromEntries(["/v1", "/desk"].map(path => [path, {
    target: "http://127.0.0.1:4310",
    changeOrigin: true,
    // The desk server only accepts its own origin.
    headers: { origin: "http://127.0.0.1:4310" },
  }])) },
});
