/**
 * Production server: serves the built app from ./dist plus the plans API.
 * Uses only Node built-ins and `yaml`. Run with `node server/prod.ts`
 * (Node 24 runs TypeScript directly). Listens on $PORT (default 8080).
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createPlansHandler } from './plansApi.ts';

const DIST = path.resolve(process.cwd(), 'dist');
const PORT = Number(process.env.PORT) || 8080;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const plans = createPlansHandler();

async function serveStatic(req: http.IncomingMessage, res: http.ServerResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end('Method not allowed');
    return;
  }
  const urlPath = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  let file = path.join(DIST, urlPath);
  if (!file.startsWith(DIST + path.sep) && file !== DIST) {
    res.writeHead(400).end('Bad path');
    return;
  }
  const stat = await fs.stat(file).catch(() => null);
  if (!stat || stat.isDirectory()) file = path.join(DIST, 'index.html'); // app uses hash routing
  try {
    const body = await fs.readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      // Vite fingerprints files in assets/, so they can be cached forever.
      'Cache-Control': file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}

http
  .createServer((req, res) => {
    plans(req, res, () => {
      serveStatic(req, res).catch((e) => res.writeHead(500).end(String(e)));
    });
  })
  .listen(PORT, () => console.log(`Cook timer listening on :${PORT}`));
