// Server pengembangan lokal yang mendukung HTTP Range untuk PMTiles.
// Produksi: gunakan GitHub Pages untuk frontend dan Supabase Storage untuk arsip.
import http from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 8000);
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".geojson": "application/geo+json",
  ".pmtiles": "application/octet-stream",
  ".md": "text/plain; charset=utf-8"
};
const fail = (res, status, text) => { res.writeHead(status, {"Content-Type":"text/plain"}); res.end(text); };
const server = http.createServer(async (req, res) => {
  try {
    if (!["GET", "HEAD"].includes(req.method)) return fail(res, 405, "Method not allowed");
    const url = new URL(req.url, "http://localhost");
    let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    if (!rel) rel = "index.html";
    const file = path.resolve(root, rel);
    if (file !== root && !file.startsWith(root + path.sep)) return fail(res, 403, "Forbidden");
    // Only serve the frontend, public data, and archive.
    if (rel.split("/").some((segment) => segment.startsWith("."))) return fail(res, 403, "Forbidden");
    const info = await stat(file);
    if (!info.isFile()) return fail(res, 404, "Not found");
    const size = info.size;
    const headers = {
      "Content-Type": mimeTypes[path.extname(file)] || "application/octet-stream",
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-cache",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Expose-Headers": "Content-Range, Accept-Ranges, Content-Length"
    };
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!m || (!m[1] && !m[2]) || size === 0) {
        res.writeHead(416, {...headers,"Content-Range":"bytes */"+size}); return res.end();
      }
      let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
      let end = m[1] ? (m[2] ? Math.min(Number(m[2]), size - 1) : size - 1) : size - 1;
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || start >= size) {
        res.writeHead(416, {...headers,"Content-Range":"bytes */"+size}); return res.end();
      }
      res.writeHead(206, {...headers,"Content-Range":`bytes ${start}-${end}/${size}`,"Content-Length":end-start+1});
      if (req.method === "HEAD") return res.end();
      return createReadStream(file,{start,end}).pipe(res);
    }
    res.writeHead(200,{...headers,"Content-Length":size});
    if (req.method === "HEAD") return res.end();
    createReadStream(file).pipe(res);
  } catch (error) { if (!res.headersSent) fail(res, error.code === "ENOENT" ? 404 : 500, error.code === "ENOENT" ? "Not found" : "Server error"); else res.end(); }
});
server.listen(port, "127.0.0.1", () => console.log(`Buka http://127.0.0.1:${port}/ — HTTP Range aktif`));
