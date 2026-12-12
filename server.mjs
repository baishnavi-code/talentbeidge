// TalentBridge server: static frontend + REST API (/api/*) in one process.
// Usage: npm run dev   (or: node server.mjs [port])  ->  http://localhost:5173/
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { store } from "./backend/store.mjs";
import { handleApi } from "./backend/api.mjs";

const root = fileURLToPath(new URL(".", import.meta.url));

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const BLOCKED = new Set(["data", ".git", "node_modules", "backend", "scripts"]);

async function serveStatic(req, res, url) {
  let path = decodeURIComponent(url.pathname);
  if (path === "/") path = "/index.html";
  const filePath = normalize(join(root, path));
  const rel = filePath.slice(normalize(root).length).replace(/^[/\\]+/, "");
  const firstSegment = rel.split(/[/\\]/)[0];
  // Never expose backend code or DB files over HTTP (data/db.json lives under data/).
  if (!filePath.startsWith(normalize(root)) || BLOCKED.has(firstSegment)) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  try {
    const body = await readFile(filePath);
    res.writeHead(200, { "Content-Type": TYPES[extname(filePath)] || "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
  }
}

export function createAppServer() {
  return createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    await store.init();
    if (url.pathname.startsWith("/api/")) return handleApi(req, res, url);
    return serveStatic(req, res, url);
  });
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const port = Number(process.argv[2] || process.env.PORT || 5173);
  const server = createAppServer();
  server.listen(port, () => {
    console.log(`TalentBridge running at http://localhost:${port}/`);
    console.log(`API health: http://localhost:${port}/api/health`);
  });
}
