import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "DayStarius",
        short_name: "DayStarius",
        description: "Every day you have lived is a star. Today is your day star.",
        theme_color: "#07090F",
        background_color: "#07090F",
        display: "standalone",
        orientation: "portrait",
        start_url: ".",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Day-before reminders and "joined your Circle" notices.
        importScripts: ["push-sw.js"],
        globPatterns: ["**/*.{js,css,html,svg,png,woff2,mp3,m4a}"],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // Bible books are cached as they're read, so anything opened once works offline.
        runtimeCaching: [
          { urlPattern: /\/bible\/.*\.json$/, handler: "CacheFirst", options: { cacheName: "bible-text", expiration: { maxEntries: 200 } } },
          // The soundtrack: use the saved copy at once, refresh it in the background (it can be replaced in R2).
          { urlPattern: /^https:\/\/pub-[0-9a-f]+\.r2\.dev\/ambient\.mp3$/, handler: "StaleWhileRevalidate", options: { cacheName: "soundtrack", cacheableResponse: { statuses: [200] } } },
          // Recorded blessing clips never change (their name is a fingerprint of their content): keep them.
          { urlPattern: /^https:\/\/pub-[0-9a-f]+\.r2\.dev\/clips\/.*\.mp3$/, handler: "CacheFirst", options: { cacheName: "blessing-clips", expiration: { maxEntries: 600 }, cacheableResponse: { statuses: [200] } } },
          ],
      },
    }),
  ],
  test: { root: "." },
});
