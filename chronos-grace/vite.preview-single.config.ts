// Builds the whole app into one self-contained HTML file for quick phone
// previews (no service worker / install support). `npm run build:single`
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react(), viteSingleFile()],
  resolve: { alias: { "virtual:pwa-register": fileURLToPath(new URL("./src/stubs/pwa-register.ts", import.meta.url)) } },
  build: { outDir: "dist-single", emptyOutDir: true },
});
