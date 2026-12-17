// Runs worker.js on this Mac with Node (no Cloudflare account, no wrangler), for a local test.
// node tools/link-reader/local.mjs [port]   ->  http://127.0.0.1:8787/?url=<encoded link>
// Then set "Link reader URL" in the demo's Settings (Advanced) to http://127.0.0.1:8787/ or build with VITE_LINK_READER_URL.
import { createServer } from "node:http"
import worker from "./worker.js"

const port = Number(process.argv[2] ?? 8787)
const store = new Map()
// A small stand-in for the Workers Cache API (caches.default), kept in memory.
globalThis.caches = { default: {
  async match(req) { const hit = store.get(req.url); return hit && hit.until > Date.now() ? new Response(hit.body, { headers: { "Content-Type": "application/json" } }) : undefined },
  async put(req, res) { store.set(req.url, { body: await res.text(), until: Date.now() + 600_000 }) },
} }

createServer(async (req, res) => {
  const request = new Request(`http://127.0.0.1:${port}${req.url}`, { method: req.method, headers: req.headers })
  const pending = []
  const out = await worker.fetch(request, {}, { waitUntil: (p) => pending.push(p) })
  res.writeHead(out.status, Object.fromEntries(out.headers))
  res.end(Buffer.from(await out.arrayBuffer()))
  await Promise.allSettled(pending)
}).listen(port, "127.0.0.1", () => console.log(`Link reader on http://127.0.0.1:${port}/?url=`))
