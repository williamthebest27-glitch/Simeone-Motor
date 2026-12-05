#!/usr/bin/env node
/* ============================================================
   FRASE "N MISURE DISPONIBILI …" DEI CERCHI

   Quando un import aggiunge misure a un cerchio già in catalogo,
   la descrizione breve resta quella del primo import ("2 misure
   disponibili da 20" a 21", foratura 5×112."). Questo script
   ricalcola solo quella frase dalle misure attive, nelle quattro
   lingue, nella descrizione breve e nella descrizione SEO:

     node --env-file=.env.local scripts/frasi-misure.mjs [--dry-run] [--chiavi brock:,mam:]

   • tocca solo i prodotti con import_key che inizia con uno dei
     prefissi indicati (di serie: brock: e mam:);
   • sostituisce soltanto la frase sulle misure, scritta come la
     scrive l'import; il resto del testo resta com'è;
   • se la frase non c'è più (testo riscritto a mano) il prodotto
     non viene toccato;
   • rilanciarlo è sicuro: scrive solo dove la frase è cambiata.
   ============================================================ */
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { descrizioneCerchio } from './lib/lingue.mjs';

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const iCh = args.indexOf('--chiavi');
const PREFISSI = (iCh > -1 ? args[iCh + 1] : 'brock:,mam:').split(',').map(s => s.trim()).filter(Boolean);
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !PREFISSI.length) {
  console.error('Uso: node --env-file=.env.local scripts/frasi-misure.mjs [--dry-run] [--chiavi brock:,mam:]');
  process.exit(1);
}
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
async function tutte(tabella, colonne, filtro) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from(tabella).select(colonne).order('id').range(from, from + 999);
    if (filtro) q = filtro(q);
    const { data, error } = await q;
    if (error) throw new Error(`lettura ${tabella}: ${error.message}`);
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

// la frase sulle misure come la scrive descrizioneCerchio (finisce col punto seguito da spazio o fine testo;
// i punti dei decimali, es. 5×114.3 o 8.5", sono seguiti da una cifra)
const FRASE = {
  it: /\b\d+ (?:misura disponibile|misure disponibili) .*?\.(?=\s|$)/,
  de: /\b\d+ (?:Grösse|Grössen) lieferbar .*?\.(?=\s|$)/,
  fr: /\b\d+ (?:taille disponible|tailles disponibles) .*?\.(?=\s|$)/,
  en: /\b\d+ (?:size|sizes) available .*?\.(?=\s|$)/
};
const LINGUE = ['de', 'fr', 'en'];

console.log(`\nFrasi sulle misure dei cerchi · ${PREFISSI.join(', ')}${DRY ? ' · PROVA (nessuna scrittura)' : ''} · ${new URL(SUPABASE_URL).host}`);
const prodotti = (await tutte('products', 'id, name, import_key, short_description, seo_description, translations',
  q => q.or(PREFISSI.map(p => `import_key.like.${p}*`).join(','))))
  .filter(p => PREFISSI.some(x => String(p.import_key).startsWith(x)));
const ids = new Set(prodotti.map(p => p.id));
const perProdotto = new Map();
for (const v of await tutte('product_variants', 'product_id, attributes, active')) {
  if (!ids.has(v.product_id) || !v.active) continue;
  if (!perProdotto.has(v.product_id)) perProdotto.set(v.product_id, []);
  perProdotto.get(v.product_id).push(v.attributes || {});
}

const lista = s => String(s ?? '').split(', ').map(x => x.trim()).filter(Boolean);
/** la frase italiana dice già il numero di misure, i diametri e le forature giuste? (l'ordine o il formato non contano) */
function fraseGiusta(testo, n, diametri, forature) {
  const m = String(testo || '').match(FRASE.it)?.[0];
  if (!m || Number(m.match(/^\d+/)[0]) !== n) return false;
  const d = (m.match(/\d+(?:\.\d+)?(?=")/g) || []).map(Number);
  if (diametri.length && (Math.min(...d) !== diametri[0] || Math.max(...d) !== diametri.at(-1))) return false;
  const citate = [...new Set(m.match(/\d+×\d+(?:\.\d+)?/g) || [])];
  const tante = m.match(/(\d+) forature da/);
  if (tante) return Number(tante[1]) === forature.length && citate[0] === forature[0] && citate.at(-1) === forature.at(-1);
  // elenco completo (anche voci come "Da forare")
  const elenco = m.match(/, foratur[ae] (.*)\.$/);
  if (!elenco) return forature.length === 0;
  const voci = elenco[1].split(', ');
  return voci.length === forature.length && voci.every(x => forature.includes(x));
}
let cambiati = 0, uguali = 0, aMano = 0, senzaMisure = 0;
const esempi = [], saltati = [], elenco = [];
for (const p of prodotti) {
  const vs = perProdotto.get(p.id) || [];
  if (!vs.length) { senzaMisure++; continue; }
  const diametri = [...new Set(vs.flatMap(a => lista(a.diametro).map(Number)).filter(n => Number.isFinite(n)))].sort((a, b) => a - b);
  const forature = [...new Set(vs.flatMap(a => lista(a.foratura)))]
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map(f => f.replace('x', '×'));
  const nuovo = descrizioneCerchio({ brand: 'X', model: 'Y', fin: {}, n: vs.length, diametri: diametri.length ? diametri : [null], forature });
  const frase = Object.fromEntries(Object.entries(nuovo).map(([l, t]) => [l, t.match(FRASE[l])[0]]));
  const sostituisci = (testo, l) => (typeof testo === 'string' && FRASE[l].test(testo) ? testo.replace(FRASE[l], frase[l]) : testo);

  // la descrizione italiana deve avere ancora la frase generata dall'import
  if (!FRASE.it.test(p.short_description || '')) { aMano++; saltati.push(p.name); continue; }
  // stessi numeri (misure, diametri, forature) scritti in un altro ordine → la frase è già giusta
  if (fraseGiusta(p.short_description, vs.length, diametri, forature)) { uguali++; continue; }
  const upd = {
    short_description: sostituisci(p.short_description, 'it'),
    seo_description: String(sostituisci(p.seo_description, 'it') ?? '').slice(0, 320) || p.seo_description,
    translations: structuredClone(p.translations || {})
  };
  for (const l of LINGUE) {
    const t = upd.translations[l];
    if (!t) continue;
    if (t.short_description) t.short_description = sostituisci(t.short_description, l);
    if (t.seo_description) t.seo_description = String(sostituisci(t.seo_description, l)).slice(0, 320);
  }
  const diverso = upd.short_description !== p.short_description || upd.seo_description !== p.seo_description
    || JSON.stringify(upd.translations) !== JSON.stringify(p.translations || {});
  if (!diverso) { uguali++; continue; }
  cambiati++;
  elenco.push(`${p.id}|${p.name}`);
  if (esempi.length < 4) esempi.push(`  · ${p.name}\n      prima: ${p.short_description}\n      dopo:  ${upd.short_description}\n      de:    ${upd.translations.de?.short_description || '—'}`);
  if (!DRY) {
    const { error } = await db.from('products').update(upd).eq('id', p.id);
    if (error) throw new Error(`${p.name}: ${error.message}`);
  }
}
console.log(`  prodotti: ${prodotti.length} · frase aggiornata: ${cambiati} · già giusta: ${uguali} · testo riscritto a mano (non toccato): ${aMano}${senzaMisure ? ` · senza misure attive: ${senzaMisure}` : ''}`);
if (esempi.length) console.log(esempi.join('\n'));
if (saltati.length) console.log(`  non toccati: ${saltati.slice(0, 10).join(' | ')}${saltati.length > 10 ? ' …' : ''}`);
// ELENCO=<file>: scrive id|nome dei prodotti con la frase cambiata
if (process.env.ELENCO) fs.writeFileSync(process.env.ELENCO, elenco.join('\n'));
if (!DRY) console.log(`✓ prodotti aggiornati: ${cambiati}`);
