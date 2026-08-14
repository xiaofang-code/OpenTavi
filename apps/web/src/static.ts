import { createReadStream, existsSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, normalize, sep } from "node:path";

const TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

export function resolveStaticPath(
  distDir: string,
  pathname: string,
): string | null {
  const decoded = decodeURIComponent(pathname.split("?")[0] ?? "/");
  const relative = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const full = normalize(join(distDir, relative));
  const root = normalize(distDir + sep);
  if (full !== normalize(distDir) && !full.startsWith(root)) return null;
  if (existsSync(full) && statSync(full).isFile()) return full;
  if (!extname(relative) && existsSync(join(distDir, "index.html"))) {
    return join(distDir, "index.html");
  }
  return null;
}

export function serveStatic(
  distDir: string,
  req: IncomingMessage,
  res: ServerResponse,
): boolean {
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  const file = resolveStaticPath(distDir, url.pathname);
  if (!file) return false;
  const type = TYPES[extname(file).toLowerCase()] ?? "application/octet-stream";
  res.writeHead(200, { "content-type": type });
  if (req.method === "HEAD") {
    res.end();
    return true;
  }
  createReadStream(file).pipe(res);
  return true;
}
