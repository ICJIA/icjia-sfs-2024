/**
 * Serve dist/ on 127.0.0.1 the way Netlify does: `format: "file"` routing
 * (/about -> about.html, unknown path -> 404.html) and the response headers
 * from dist/_headers, Content-Security-Policy included.
 *
 * `astro preview` sends none of those headers, so a script the CSP would
 * block in production runs happily there. The browser tests use this server
 * so they see what a visitor's browser sees.
 *
 *   const { origin, close } = await serveDist();
 *
 * Standalone, to poke at the production headers by hand:
 *
 *   pnpm build && node scripts/lib/serve-dist.mjs   # http://127.0.0.1:4388
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseHeadersFile, headersFor } from "./headers.mjs";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".css": "text/css; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".pdf": "application/pdf",
};

export async function serveDist({ dist = "dist", port = 0 } = {}) {
  const root = path.resolve(dist);
  if (!fs.existsSync(path.join(root, "index.html"))) {
    throw new Error(`${root}/index.html not found. Run \`pnpm build\` first.`);
  }
  const rules = parseHeadersFile(fs.readFileSync(path.join(root, "_headers"), "utf8"));

  const server = http.createServer((req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    // Netlify 301s /about/ to /about (trailingSlash: "never").
    if (pathname.length > 1 && pathname.endsWith("/")) {
      const search = new URL(req.url, "http://localhost").search;
      res.writeHead(301, { Location: (pathname.replace(/\/+$/, "") || "/") + search }).end();
      return;
    }
    let file = path.join(root, pathname === "/" ? "index.html" : pathname);
    if (file !== root && !file.startsWith(root + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    const isFile = (f) => fs.existsSync(f) && fs.statSync(f).isFile();
    let status = 200;
    if (!isFile(file)) {
      if (isFile(file + ".html")) file += ".html";
      else if (pathname === "/_headers" || !isFile(path.join(root, "404.html"))) {
        res.writeHead(404).end();
        return;
      } else {
        file = path.join(root, "404.html");
        status = 404;
      }
    }
    if (path.basename(file) === "_headers") {
      res.writeHead(404).end(); // Netlify never serves it
      return;
    }
    res.writeHead(status, {
      ...headersFor(rules, pathname),
      "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream",
    });
    if (req.method === "HEAD") res.end();
    else fs.createReadStream(file).pipe(res);
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { origin } = await serveDist({ port: 4388 });
  console.log(`dist/ with production headers: ${origin}  (Ctrl-C to stop)`);
}
