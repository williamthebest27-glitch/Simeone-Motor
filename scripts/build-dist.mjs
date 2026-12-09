#!/usr/bin/env node
/* ============================================================
   Build per Vercel → dist/
     • pannello /admin (Vite + React)  → dist/admin
     • home in 4 lingue → dist/{it,de,fr,en}/index.html, ricavate da
       index.html (generato da _build/build.js e versionato) con le
       traduzioni in scripts/lingue/ (fuori da _build, che Vercel non riceve)
     • pagine semplici per lingua (pubblico/lingue/*.html)
     • immagini, video e gli altri file in pubblico/
     • copia del catalogo per le funzioni → copia-catalogo/
       (scripts/copia-catalogo.mjs; vercel.json la mette nelle
       funzioni che la leggono)
   Le funzioni in api/ le compila Vercel a parte.
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { localizzaHome, paginaLingua } from './lib/pagina-lingue.mjs';
import * as homeDict from './lingue/home.mjs';
import { PAGINE } from './lingue/pagine.mjs';
import { LANGS } from '../api/_lib/i18n.js';
import { creaCopia } from './copia-catalogo.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

await build({ configFile: path.join(ROOT, 'admin', 'vite.config.ts'), logLevel: 'warn' });
console.log('✓ pannello → dist/admin');

/* Copia del catalogo. Su Vercel è obbligatoria: se il database non
   risponde la build si ferma e resta online il sito di prima, con la
   sua copia. In locale senza chiavi si tiene la copia che c'è. */
if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
  await creaCopia({ distDir: DIST });
} else if (process.env.VERCEL) {
  console.error('✗ copia del catalogo: SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY non sono impostate per la build');
  process.exit(1);
} else {
  console.warn('… copia del catalogo non aggiornata (servono SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY: npm run copia)');
}

const copy = (from, to = from) => {
  const src = path.join(ROOT, from);
  if (!fs.existsSync(src)) throw new Error(`manca ${from}`);
  fs.cpSync(src, path.join(DIST, to), { recursive: true });
};
copy('img');
copy('video');
for (const f of fs.readdirSync(path.join(ROOT, 'pubblico'))) {
  if (f === 'lingue') continue;
  copy(path.join('pubblico', f), f);
}

/* Home in quattro lingue: dist/{it,de,fr,en}/index.html.
   Nessun dist/index.html: "/" passa da /api/geo, che manda il
   visitatore alla lingua scelta o a quella del browser. */
const origin = (process.env.SITE_URL || 'https://imperial-performance.vercel.app').replace(/\/+$/, '');
const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const mancanti = [];
for (const lang of LANGS) {
  const { html, missing } = localizzaHome(home, lang, homeDict, { origin, langs: LANGS });
  missing.forEach(m => mancanti.push(`${lang}: ${m}`));
  fs.mkdirSync(path.join(DIST, lang), { recursive: true });
  fs.writeFileSync(path.join(DIST, lang, 'index.html'), html);
}

/* Pagine semplici per lingua: pubblico/lingue/nome.html → dist/{lingua}/nome.html */
for (const file of fs.readdirSync(path.join(ROOT, 'pubblico', 'lingue'))) {
  const name = path.basename(file, '.html');
  const tpl = fs.readFileSync(path.join(ROOT, 'pubblico', 'lingue', file), 'utf8');
  for (const lang of LANGS) {
    const { html, missing } = paginaLingua(tpl, lang, PAGINE[name] || {});
    missing.forEach(m => mancanti.push(`${lang} ${name}: ${m}`));
    fs.writeFileSync(path.join(DIST, lang, file), html);
  }
}
if (mancanti.length) {
  console.error('✗ traduzioni mancanti (aggiungile in scripts/lingue/*.mjs):\n  ' + mancanti.join('\n  '));
  process.exit(1);
}
console.log(`✓ home e pagine semplici in ${LANGS.join(', ')} → dist/{lingua}/`);

const size = dir => fs.readdirSync(dir, { withFileTypes: true })
  .reduce((s, e) => s + (e.isDirectory() ? size(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0);
console.log(`✓ sito statico → dist/ (${Math.round(size(DIST) / 1024)} KB)`);
