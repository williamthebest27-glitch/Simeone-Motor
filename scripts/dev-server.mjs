#!/usr/bin/env node
/* ============================================================
   Server di sviluppo locale: imita Vercel quanto basta.
     • file statici da dist/ (prima: npm run build)
     • rewrites, cleanUrls e header da vercel.json
     • /api/* → stessi handler che girano su Vercel (export GET/POST…)
   Uso:  npm run dev   →  http://localhost:3000
   ============================================================ */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT || 3000);
const conf = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.mp4': 'video/mp4', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain'
};

/** "/prodotti/:slug" → regex con gruppi nominati */
function compile(source) {
  const re = source
    .replace(/[.+?^${}()|[\]\\]/g, m => (m === '(' || m === ')' ? m : '\\' + m))
    .replace(/\/:(\w+)\*/g, '(?:/(?<$1>.*))?')
    .replace(/:(\w+)/g, '(?<$1>[^/]+)');
  return new RegExp('^' + re + '$');
}
const rewrites = (conf.rewrites || []).map(r => ({ re: compile(r.source), dest: r.destination }));
const headerRules = (conf.headers || []).map(h => ({ re: new RegExp('^' + h.source.replace(/\(\.\*\)/g, '.*') + '$'), headers: h.headers }));

function fileFor(pathname) {
  const clean = decodeURIComponent(pathname).replace(/\/+$/, '') || '/';
  const candidates = clean === '/' ? ['index.html'] : [clean.slice(1), clean.slice(1) + '.html', path.join(clean.slice(1), 'index.html')];
  for (const c of candidates) {
    const f = path.join(DIST, c);
    if (f.startsWith(DIST) && fs.existsSync(f) && fs.statSync(f).isFile()) return f;
  }
  return null;
}

async function runApi(req, res, pathname, search) {
  const name = pathname.replace(/^\/api\//, '').replace(/\/+$/, '');
  const file = path.join(ROOT, 'api', name + '.js');
  if (!file.startsWith(path.join(ROOT, 'api')) || name.startsWith('_') || !fs.existsSync(file)) {
    res.writeHead(404, { 'content-type': 'application/json' }); res.end('{"error":"not found"}'); return;
  }
  const mod = await import(pathToFileURL(file).href + '?t=' + fs.statSync(file).mtimeMs);
  const fn = mod[req.method];
  if (!fn) { res.writeHead(405); res.end(); return; }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v != null) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
  headers.set('x-forwarded-for', req.socket.remoteAddress || '127.0.0.1');
  const request = new Request(`http://${req.headers.host}${pathname}${search}`, {
    method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body
  });
  const response = await fn(request);
  const out = {};
  response.headers.forEach((v, k) => { out[k] = v; });
  res.writeHead(response.status, out);
  res.end(Buffer.from(await response.arrayBuffer()));
}

http.createServer(async (req, res) => {
  const t0 = Date.now();
  try {
    let url = new URL(req.url, `http://${req.headers.host}`);
    let { pathname } = url;
    for (const h of headerRules) if (h.re.test(pathname)) for (const { key, value } of h.headers) res.setHeader(key, value);

    if (pathname.startsWith('/api/')) return await runApi(req, res, pathname, url.search);

    let file = fileFor(pathname);
    if (!file) {
      for (const r of rewrites) {
        const m = pathname.match(r.re);
        if (!m) continue;
        const dest = r.dest.replace(/:(\w+)/g, (_, k) => encodeURIComponent(m.groups?.[k] || ''));
        const d = new URL(dest, url);
        for (const [k, v] of url.searchParams) if (!d.searchParams.has(k)) d.searchParams.set(k, v);
        if (d.pathname.startsWith('/api/')) return await runApi(req, res, d.pathname, d.search);
        file = fileFor(d.pathname);
        break;
      }
    }
    if (!file) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('404 — non trovato'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500);
    res.end('Errore del server di sviluppo');
  } finally {
    res.on('finish', () => console.log(`${req.method} ${req.url} → ${res.statusCode} (${Date.now() - t0} ms)`));
  }
}).listen(PORT, () => console.log(`Imperial Performance in sviluppo → http://localhost:${PORT}`));
