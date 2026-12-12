import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** `npm run dev` here forwards API calls to the desk server started by `npm run desk:web` in ../backend. */
export default defineConfig({
  plugins: [react()],
  build: { assetsInlineLimit: 0 },
  server: { host: "127.0.0.1", port: 5173, proxy: Object.fromEntries(["/v1", "/demo"].map(path => [path, {
    target: "http://127.0.0.1:4310",
    changeOrigin: true,
    // The desk server only accepts its own origin.
    headers: { origin: "http://127.0.0.1:4310" },
  }])) },
});
