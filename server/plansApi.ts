import fs from 'node:fs/promises';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { parse } from 'yaml';

export type Handler = (req: IncomingMessage, res: ServerResponse, next: () => void) => void;

/**
 * A tiny REST API over YAML plan files in ./plans:
 *   GET  /api/plans          -> ["xmas-2026", ...]
 *   GET  /api/plans/:name    -> YAML text
 *   PUT  /api/plans/:name    -> write YAML text (must be valid YAML)
 * Requests outside /api/plans are passed to next().
 * Uses only Node built-ins and `yaml`, so it also runs in the production server.
 */
export function createPlansHandler(dir = path.resolve(process.cwd(), 'plans')): Handler {
  const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,80}$/;

  const send = (res: ServerResponse, status: number, body: string, type = 'text/plain; charset=utf-8') => {
    res.statusCode = status;
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'no-store');
    res.end(body);
  };

  const readBody = (req: IncomingMessage) =>
    new Promise<string>((resolve, reject) => {
      let data = '';
      req.setEncoding('utf8');
      req.on('data', (chunk) => {
        data += chunk;
        if (data.length > 1_000_000) reject(new Error('Body too large'));
      });
      req.on('end', () => resolve(data));
      req.on('error', reject);
    });

  return async (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (!url.pathname.startsWith('/api/plans')) return next();
    try {
      await fs.mkdir(dir, { recursive: true });
      const rest = decodeURIComponent(url.pathname.slice('/api/plans'.length).replace(/^\//, ''));

      if (rest === '') {
        if (req.method !== 'GET') return send(res, 405, 'Method not allowed');
        const names = (await fs.readdir(dir))
          .filter((f) => /\.ya?ml$/i.test(f))
          .map((f) => f.replace(/\.ya?ml$/i, ''))
          .sort();
        return send(res, 200, JSON.stringify(names), 'application/json');
      }

      if (!NAME_RE.test(rest)) return send(res, 400, 'Invalid plan name');
      const yml = path.join(dir, `${rest}.yaml`);
      const alt = path.join(dir, `${rest}.yml`);
      const existing = await fs.access(yml).then(() => yml, () => fs.access(alt).then(() => alt, () => null));

      if (req.method === 'GET') {
        if (!existing) return send(res, 404, 'Plan not found');
        return send(res, 200, await fs.readFile(existing, 'utf8'), 'text/yaml; charset=utf-8');
      }
      if (req.method === 'PUT') {
        const body = await readBody(req);
        try {
          parse(body);
        } catch (e) {
          return send(res, 400, `Refusing to save invalid YAML: ${(e as Error).message}`);
        }
        const target = existing ?? yml;
        const tmp = `${target}.tmp`;
        await fs.writeFile(tmp, body, 'utf8');
        await fs.rename(tmp, target); // atomic replace
        return send(res, 200, 'ok');
      }
      return send(res, 405, 'Method not allowed');
    } catch (e) {
      return send(res, 500, (e as Error).message);
    }
  };
}

/** Vite plugin mounting the plans API in the dev and preview servers. */
export function plansApi(dir?: string): Plugin {
  const handler = createPlansHandler(dir);
  return {
    name: 'cook-timer-plans-api',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}
