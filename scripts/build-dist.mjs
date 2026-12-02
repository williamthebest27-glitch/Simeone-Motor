#!/usr/bin/env node
/* ============================================================
   Build per Vercel → dist/
     • pannello /admin (Vite + React)  → dist/admin
     • pagina principale index.html (già generata da _build/build.js
       e versionata), immagini, video e file in pubblico/
   Le funzioni in api/ le compila Vercel a parte.
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

await build({ configFile: path.join(ROOT, 'admin', 'vite.config.ts'), logLevel: 'warn' });
console.log('✓ pannello → dist/admin');

const copy = (from, to = from) => {
  const src = path.join(ROOT, from);
  if (!fs.existsSync(src)) throw new Error(`manca ${from}`);
  fs.cpSync(src, path.join(DIST, to), { recursive: true });
};
copy('index.html');
copy('img');
copy('video');
for (const f of fs.readdirSync(path.join(ROOT, 'pubblico'))) copy(path.join('pubblico', f), f);

const size = dir => fs.readdirSync(dir, { withFileTypes: true })
  .reduce((s, e) => s + (e.isDirectory() ? size(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0);
console.log(`✓ sito statico → dist/ (${Math.round(size(DIST) / 1024)} KB)`);
