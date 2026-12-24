import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { resolve } from "node:path";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Plugin } from "vite";

/** The Songs page (public/songs/index.html) is copied as is; fill in the Supabase address and public key it needs to count listens. */
function songsPageConfig(): Plugin {
  let env: Record<string, string> = {}, out = "";
  return {
    name: "songs-page-config", apply: "build",
    configResolved(c) { env = c.env as Record<string, string>; out = resolve(c.root, c.build.outDir); },
    closeBundle() {
      const f = resolve(out, "songs/index.html");
      if (!existsSync(f)) return;
      writeFileSync(f, readFileSync(f, "utf8").replace("__SUPABASE_URL__", env.VITE_SUPABASE_URL ?? "").replace("__SUPABASE_ANON_KEY__", env.VITE_SUPABASE_ANON_KEY ?? ""));
    },
  };
}

export default defineConfig({
  base: "./",
  // Two pages: the app, and the admin portal at /admin/ (its own Home Screen app).
  build: { rollupOptions: { input: { main: resolve(__dirname, "index.html"), admin: resolve(__dirname, "admin/index.html"), church: resolve(__dirname, "church/index.html"), bible: resolve(__dirname, "bible/index.html") } } },
  plugins: [
    react(),
    songsPageConfig(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      // The manifests are files in public/ (manifest.webmanifest, admin.webmanifest), linked by each page,
      // so the admin page at /admin/ isn't given the app's manifest too.
      manifest: false,
      workbox: {
        // Day-before reminders and "joined your Circle" notices.
        importScripts: ["push-sw.js"],
        // /admin/ is its own page; never answer it with the app's index.html.
        navigateFallbackDenylist: [/^\/admin/, /^\/church/, /^\/bible(\/|$)/, /^\/c\//, /^\/(privacy|terms|delete-account)\//, /^\/songs(\/|$)/, /^\/christmas(\/|$)/],
        // The Songs page is its own site; its music is streamed, never downloaded with the app.
        globIgnores: ["songs/**", "christmas/**"],
        globPatterns: ["**/*.{js,css,html,svg,png,woff2,mp3,m4a}"],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // Bible books are cached as they're read, so anything opened once works offline.
        runtimeCaching: [
          { urlPattern: /\/bible\/.*\.json$/, handler: "CacheFirst", options: { cacheName: "bible-text", expiration: { maxEntries: 200 } } },
          // Bible chapter recordings: the app saves recent and upcoming chapters whole (lib/bibleAudioCache.ts);
          // here they're answered from that copy, sliced into the byte ranges the audio player asks for
          // (iPhone needs those). Not saved yet: straight from the network.
          { urlPattern: /^https:\/\/(pub-[0-9a-f]+\.r2\.dev|audio\.astarinus\.com)\/bible\/(kjv|web)\/.*\.mp3$/, handler: "CacheFirst", options: { cacheName: "bible-audio", rangeRequests: true, cacheableResponse: { statuses: [200] } } },
          // Verse timings for the recorded KJV never change.
          { urlPattern: /^https:\/\/(pub-[0-9a-f]+\.r2\.dev|audio\.astarinus\.com)\/bible\/kjv\/(female|male)\/\d+\/\d+\.json$/, handler: "CacheFirst", options: { cacheName: "bible-timings", expiration: { maxEntries: 300 }, cacheableResponse: { statuses: [200] } } },
          // The soundtrack is NOT cached here: it streams through an <audio> element, which on
          // iPhone asks for byte ranges; a cached whole-file answer can make Safari refuse it.
          // Recorded blessing clips never change (served from audio.astarinus.com, or the R2 bucket's own address) (their name is a fingerprint of their content): keep them.
          { urlPattern: /^https:\/\/(pub-[0-9a-f]+\.r2\.dev|audio\.astarinus\.com)\/clips\/.*\.mp3$/, handler: "CacheFirst", options: { cacheName: "blessing-clips", expiration: { maxEntries: 600 }, cacheableResponse: { statuses: [200] } } },
          ],
      },
    }),
  ],
  test: { root: "." },
});
