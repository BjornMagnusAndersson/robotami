/* A tiny local web server for docs/ (what GitHub Pages serves), for testing on this computer.

     npm run serve            → http://localhost:8790/
     node tools/serve.mjs 9000

   Also imported by the test and screenshot tools. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname, join, normalize } from 'node:path';

const DOCS = fileURLToPath(new URL('../docs/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.wasm': 'application/wasm' };

/** Serve a folder (docs/ unless told otherwise) on this port; returns the server (call .close() when done). */
export function serve(port, root = DOCS) {
  return createServer(async (req, res) => {
    const rel = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([\\/]\.\.)+/, '');
    const file = join(root, rel.endsWith('/') || rel.endsWith('\\') ? rel + 'index.html' : rel);
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(body);
    } catch (e) { res.writeHead(404); res.end('not found'); }
  }).listen(port);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2]) || 8790;
  serve(port);
  console.log(`Serving docs/ on http://localhost:${port}/`);
}
