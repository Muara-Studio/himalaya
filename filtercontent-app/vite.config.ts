import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { fileURLToPath, URL } from "node:url"

// Offline demo. Hash routes, relative base, so it works under /himalaya/filtercontent/ on GitHub Pages.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: { outDir: "../filtercontent", emptyOutDir: true, chunkSizeWarningLimit: 900 },
  server: { port: 3047 },
})
