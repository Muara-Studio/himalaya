import { defineConfig, type Plugin } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { fileURLToPath, URL } from "node:url"

/**
 * @mediapipe/tasks-vision sends usage logs to odml.pa.googleapis.com every 60 s. The face detector must not send
 * anything, so the send call is cut out here. The build fails if the pattern is not found (for example after a
 * version bump), so the logging can never come back silently.
 */
function mediapipeNoLog(): Plugin {
  const SEND = 'this.u.send({url:"https://odml.pa.googleapis.com/v1/log"'
  return {
    name: "mediapipe-no-log",
    enforce: "pre",
    transform(code, id) {
      if (!id.includes("@mediapipe/tasks-vision")) return null
      if (!code.includes("odml.pa.googleapis.com")) return null
      if (!code.includes(SEND)) this.error("mediapipe-no-log: the logging call changed. Check the new version before building.")
      return { code: code.replace(SEND, 'void 0&&this.u.send({url:""'), map: null }
    },
  }
}

// Offline demo. Hash routes, relative base, so it works under /himalaya/filtercontent/ on GitHub Pages.
export default defineConfig({
  base: "./",
  plugins: [mediapipeNoLog(), react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // Not pre-bundled in dev, so the no-log transform also runs in `npm run dev`.
  optimizeDeps: { exclude: ["@mediapipe/tasks-vision"] },
  build: { outDir: "../filtercontent", emptyOutDir: true, chunkSizeWarningLimit: 900 },
  server: { port: 3047 },
})
