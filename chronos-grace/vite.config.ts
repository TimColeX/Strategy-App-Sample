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
        globPatterns: ["**/*.{js,css,html,svg,png,woff2,mp3,m4a}"],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // Bible books are cached as they're read, so anything opened once works offline.
        runtimeCaching: [
          { urlPattern: /\/bible\/.*\.json$/, handler: "CacheFirst", options: { cacheName: "bible-text", expiration: { maxEntries: 200 } } },
          // Narrated verses never change once made: keep the ones heard for offline replay.
          { urlPattern: /\/storage\/v1\/object\/public\/bible-audio\//, handler: "CacheFirst", options: { cacheName: "bible-audio", expiration: { maxEntries: 3000 }, cacheableResponse: { statuses: [200] } } },
        ],
      },
    }),
  ],
  test: { root: "." },
});
