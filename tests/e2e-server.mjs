// Local stand-in for Vercel: serves dist/ and runs api/*.js against in-memory Postgres.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { useTestDb } from './pg.mjs';

process.env.APP_PASSCODE ??= 'test-passcode';
const pg = await useTestDb();
const routes = {
  '/api/sessions': (await import('../api/sessions.js')).default,
  '/api/health': (await import('../api/health.js')).default,
  '/api/program': (await import('../api/program.js')).default,
};
const DIST = new URL('../dist/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/__sql') {
    // test-only: peek at the database
    const q = url.searchParams.get('q');
    res.setHeader('content-type', 'application/json');
    return res.end(JSON.stringify((await pg.query(q)).rows));
  }
  const route = routes[url.pathname];
  if (route) {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const vreq = { method: req.method, headers: req.headers, query: Object.fromEntries(url.searchParams),
      body: raw ? JSON.parse(raw) : undefined };
    const vres = {
      setHeader: (k, v) => res.setHeader(k, v),
      status(c) { res.statusCode = c; return this; },
      json(b) { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(b)); return this; },
      end() { res.end(); return this; },
    };
    return route(vreq, vres);
  }
  const file = normalize(join(DIST, url.pathname === '/' ? 'index.html' : url.pathname));
  try {
    const data = await readFile(file.startsWith(DIST) ? file : join(DIST, 'index.html'));
    res.setHeader('content-type', TYPES[extname(file)] || 'application/octet-stream');
    res.end(data);
  } catch {
    res.statusCode = 404;
    res.end('not found');
  }
}).listen(process.env.PORT || 4180, () => console.log('e2e server ready'));
