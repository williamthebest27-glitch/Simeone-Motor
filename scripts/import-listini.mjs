#!/usr/bin/env node
/* ============================================================
   IMPORT LISTINI FORNITORI (cerchi e assetti), in quattro lingue.

   Uso:
     npm run import:listini -- wf    "<WF WHEELS PARTLIST.xlsx>"  [--dry-run]
     npm run import:listini -- brock "<Brock RC ….xlsx>"          [--dry-run]
     npm run import:listini -- mam   "<IT Imperial … Liste.XLSX>" [--dry-run]
     npm run import:listini -- mts   "<database_DE_*.csv>" …      [--dry-run]
     npm run import:listini -- wheeltrade "<produkty_csv_*.csv>" …  [--dry-run]
     npm run import:listini -- twg   "<TWG-report-*.csv>"          [--dry-run]
     npm run import:listini -- mts-listino "<pricelist.xlsx(.html)>" [--dry-run]
     npm run import:listini -- felgeo "<felgeostocks.csv>"         [--dry-run]
     npm run import:listini -- traduzioni-cerchi                   [--dry-run]
     npm run import:listini -- aerotechnik "<cartella Aerotechnik>"  [--dry-run] [--solo-giacenze]
     … [--aggiorna-testi]  riscrive nome, descrizioni, testi SEO e
                           attributi (colore, finitura…; 4 lingue) dei
                           prodotti già importati con quelli generati ora;
                           indirizzo (slug), foto, stato e gli altri campi
                           restano.

   Regole comuni:
     • un prodotto per modello + finitura (cerchi) o per codice base
       (assetti); misure, versioni e assi diventano varianti;
     • doppioni: file identici saltati, righe identiche unite, codici
       ripetuti con dati diversi resi univoci (con avviso), codici già
       presenti in un altro prodotto del catalogo mai sovrascritti;
     • testi generati in italiano, tedesco, francese e inglese;
     • prodotti pubblicati anche senza foto (il sito mostra il
       segnaposto col logo); le foto si aggiungono dal pannello;
     • rilanciarlo è sicuro: i prodotti già importati (import_key)
       mantengono testi e stato; si aggiornano prezzi e dati tecnici
       delle varianti e le compatibilità, si aggiungono le varianti
       nuove, e si completano le traduzioni mancanti;
     • testi lunghi (nome 200, titolo SEO 120, descrizione SEO 320
       caratteri, limiti del database) tagliati a parola intera con
       "…", mai a metà parola; ciò che distingue due prodotti dal nome
       simile (componenti, codice) resta sempre intero.
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { readXlsxObjects } from './lib/xlsx.mjs';
import {
  ALTRE, FINITURE, COLORI, finituraIn, coloreIn, descrizioneCerchio, NOTE_VARIANTE,
  CARROZZERIE, TRAZIONI, ALIMENTAZIONI
} from './lib/lingue.mjs';
import {
  csvRighe, leggiCsv, pulito, leggiGiacenze, MARCHE_CERCHI, modelloCerchio, chiaveColore, coloreAero, extraNomeCerchio, tipoOmologazione,
  marcaVeicolo, soloPeriodo, veicoloCerchio, SOLO_ANT, SOLO_POST, distanziale, notaDistanziali, notaHinweis, hinweisRidondante,
  veicoloPW, TIPI_SCARICO, testaPW, tipoComponente, configPW, traduciComponente, traduciConfig
} from './lib/aerotechnik.mjs';
import {
  veicoloMoto, analizzaNomeMoto, testiMoto, distintiviMoto, righeHtml, rigaMoto, opzioneMoto, lineaMoto, specificheMoto, attributiMoto, SEZIONI
} from './lib/remus-moto.mjs';

const args = process.argv.slice(2);
const tipo = args[0];
const files = args.slice(1).filter(a => !a.startsWith('--'));
const DRY = args.includes('--dry-run');
const SOLO_GIACENZE = args.includes('--solo-giacenze');
const AGGIORNA_TESTI = args.includes('--aggiorna-testi');
const TIPI = ['wf', 'brock', 'mam', 'mts', 'wheeltrade', 'twg', 'mts-listino', 'felgeo', 'traduzioni-cerchi', 'aerotechnik'];
if (!TIPI.includes(tipo) || (tipo !== 'traduzioni-cerchi' && !files.length)) {
  console.error(`Uso: npm run import:listini -- <${TIPI.join('|')}> "<file>" … [--dry-run]`);
  process.exit(1);
}
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if ((!DRY || tipo === 'traduzioni-cerchi' || tipo === 'mts-listino' || tipo === 'felgeo' || SOLO_GIACENZE) && (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY)) {
  console.error('Mancano SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (file .env.local).');
  process.exit(1);
}

/* ---------- utilità ---------- */
const avvisi = [];
const avvisa = (k, msg) => avvisi.push(`${k}: ${msg}`);
const num = s => {
  if (s == null || String(s).trim() === '' || String(s).trim() === '-') return null;
  const n = Number(String(s).replace(',', '.').replace(/[^\d.\-]/g, ''));
  return Number.isFinite(n) ? n : null;
};
const fmt = n => (n == null ? '' : String(Math.round(n * 100) / 100));
const slugify = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/×/g, 'x').replace(/\+/g, ' plus ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 150).replace(/-+$/, '');
const titleCase = s => String(s).toLowerCase().replace(/(^|[\s\-+/(])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());
const SI = { it: 'Sì', de: 'Ja', fr: 'Oui', en: 'Yes' };
const NO = { it: 'No', de: 'Nein', fr: 'Non', en: 'No' };
const siNo = v => /^(ja|ya|yes|1|true)$/i.test(String(v).trim()) ? SI : /^(nein|no|0|false)$/i.test(String(v).trim()) ? NO : null;
const md5 = f => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');

/** traduzioni di un prodotto a partire da campi { it, de, fr, en } */
function tradotto(campi) {
  const out = {};
  for (const l of ALTRE) {
    const t = {};
    for (const [k, v] of Object.entries(campi)) {
      if (v == null) continue;
      if (k === 'attributes' || k === 'specs') { if (v[l] && (Array.isArray(v[l]) ? v[l].length : Object.keys(v[l]).length)) t[k] = v[l]; }
      else if (v[l]) t[k] = v[l];
    }
    if (Object.keys(t).length) out[l] = t;
  }
  return out;
}

/** etichette tecniche nelle quattro lingue */
const ET = {
  tecnologia: { it: 'Tecnologia', de: 'Technologie', fr: 'Technologie', en: 'Technology' },
  inverno: { it: 'Adatto all\'uso invernale', de: 'Wintertauglich', fr: 'Compatible hiver', en: 'Winter-proof' },
  tuv: { it: 'Certificato TÜV', de: 'TÜV-Gutachten', fr: 'Certificat TÜV', en: 'TÜV certificate' },
  piastreAnt: { it: 'Piastre di campanatura anteriori incluse', de: 'Sturzplatten vorne enthalten', fr: 'Coupelles de carrossage avant incluses', en: 'Front camber plates included' },
  piastrePost: { it: 'Piastre di campanatura posteriori incluse', de: 'Sturzplatten hinten enthalten', fr: 'Coupelles de carrossage arrière incluses', en: 'Rear camber plates included' },
  regAnt: { it: 'Regolazione aggiuntiva anteriore', de: 'Zusätzliche Verstellung vorne', fr: 'Réglage supplémentaire avant', en: 'Additional front adjustment' },
  regPost: { it: 'Regolazione aggiuntiva posteriore', de: 'Zusätzliche Verstellung hinten', fr: 'Réglage supplémentaire arrière', en: 'Additional rear adjustment' },
  asse: { it: 'Asse', de: 'Achse', fr: 'Essieu', en: 'Axle' },
  ribAgg: { it: 'Ribassamento aggiuntivo', de: 'Zusätzliche Tieferlegung', fr: 'Rabaissement supplémentaire', en: 'Additional lowering' },
  campanatura: { it: 'Regolazione campanatura', de: 'Sturzeinstellung', fr: 'Réglage du carrossage', en: 'Camber adjustment' },
  incidenza: { it: 'Regolazione incidenza', de: 'Nachlaufeinstellung', fr: 'Réglage de la chasse', en: 'Caster adjustment' },
  oem: { it: 'Per ammortizzatori di serie', de: 'Für Serienfahrwerk', fr: 'Pour amortisseurs d\'origine', en: 'For standard suspension' },
  peso: { it: 'Peso', de: 'Gewicht', fr: 'Poids', en: 'Weight' },
  stelo: { it: 'Diametro stelo (A)', de: 'Kolbenstangendurchmesser (A)', fr: 'Diamètre de tige (A)', en: 'Piston rod diameter (A)' },
  passo: { it: 'Filettatura stelo (B)', de: 'Kolbenstangengewinde (B)', fr: 'Filetage de tige (B)', en: 'Piston rod thread (B)' },
  gola: { it: 'Lunghezza gola (C)', de: 'Länge der Nut (C)', fr: 'Longueur de gorge (C)', en: 'Groove length (C)' },
  filetto: { it: 'Lunghezza filetto (D)', de: 'Gewindelänge (D)', fr: 'Longueur filetée (D)', en: 'Thread length (D)' },
  molla: { it: 'Diametro interno molla', de: 'Federinnendurchmesser', fr: 'Diamètre intérieur du ressort', en: 'Spring inner diameter' },
  compatibile: { it: 'Compatibile con', de: 'Passend zu', fr: 'Compatible avec', en: 'Compatible with' },
  versione: { it: 'Versione', de: 'Ausführung', fr: 'Version', en: 'Version' },
  diametroMax: { it: 'Diametro massimo', de: 'Maximaler Durchmesser', fr: 'Diamètre maximal', en: 'Maximum diameter' },
  lunghezzaTot: { it: 'Lunghezza totale', de: 'Gesamtlänge', fr: 'Longueur totale', en: 'Total length' },
  lunghezzaFiletto: { it: 'Lunghezza filetto', de: 'Gewindelänge', fr: 'Longueur filetée', en: 'Thread length' },
  tipoGutachten: { it: 'Tipo (certificato)', de: 'Typ (Gutachten)', fr: 'Type (certificat)', en: 'Type (certificate)' },
  materiale: { it: 'Materiale', de: 'Material', fr: 'Matériau', en: 'Material' },
  omologazione: { it: 'Omologazione', de: 'Zulassung', fr: 'Homologation', en: 'Approval' },
  linea: { it: 'Linea', de: 'Serie', fr: 'Gamme', en: 'Product line' },
  codice: { it: 'Codice articolo', de: 'Artikelnummer', fr: 'Référence', en: 'Part number' },
  terminale: { it: 'Fondello', de: 'Endkappe', fr: 'Embout de silencieux', en: 'End cap' },
  raccordo: { it: 'Tubo di raccordo', de: 'Verbindungsrohr', fr: 'Tube de raccordement', en: 'Connection tube' },
  collettore: { it: 'Collettore', de: 'Krümmer', fr: 'Collecteur', en: 'Header' },
  catalizzatore: { it: 'Catalizzatore', de: 'Katalysator', fr: 'Catalyseur', en: 'Catalytic converter' },
  accessorio: { it: 'Accessorio', de: 'Zubehör', fr: 'Accessoire', en: 'Accessory' },
  powerring: { it: 'Power ring', de: 'Powerring', fr: 'Power ring', en: 'Power ring' },
  presilenziatore: { it: 'Pre-silenziatore', de: 'Vorschalldämpfer', fr: 'Pré-silencieux', en: 'Pre-silencer' },
  paracalore: { it: 'Paracalore', de: 'Hitzeschutzblech', fr: 'Protection thermique', en: 'Heat shield' },
  inserto: { it: 'Inserto fonoassorbente', de: 'Soundeinsatz', fr: 'Insert sonore', en: 'Sound insert' },
  diametro: { it: 'Diametro', de: 'Durchmesser', fr: 'Diamètre', en: 'Diameter' },
  lato: { it: 'Lato', de: 'Seite', fr: 'Côté', en: 'Side' },
  schema: { it: 'Schema', de: 'Bauart', fr: 'Configuration', en: 'Layout' }
};
const spec = (key, val) => ({ key, val });   // val: stringa uguale per tutte le lingue o { it, de, fr, en }
function specsIn(lista) {
  const out = { it: [], de: [], fr: [], en: [] };
  for (const { key, val } of lista) {
    if (val == null || val === '') continue;
    for (const l of Object.keys(out)) out[l].push({ label: ET[key][l], value: typeof val === 'string' ? val : val[l] });
  }
  return out;
}

/* ============================================================
   CERCHI — parti comuni
   ============================================================ */
function prodottoCerchio({ key, category = 'cerchi', brand, model, finIt, finTr, colore, varianti, badge, currency,
  priceVisible = true, specs = [], source, skuBase, finNelTesto = true }) {
  const fin = { it: finIt || '', ...(finTr || finituraIn(finIt, m => avvisa(`${brand} ${model}`, m))) };
  const diametri = [...new Set(varianti.map(v => v.attributes.diametro).filter(n => typeof n === 'number'))].sort((a, b) => a - b);
  // forature (anche elenchi "5x108, 5x110" delle misure da forare)
  const forature = [...new Set(varianti.flatMap(v => String(v.attributes.foratura || '').split(', ')).filter(Boolean))]
    .map(f => f.replace('x', '×'));
  // finNelTesto=false: colore scelto all'ordine, la descrizione non nomina una finitura
  const shortT = descrizioneCerchio({ brand, model, fin: finNelTesto ? fin : {}, n: varianti.length, diametri: diametri.length ? diametri : [null], forature });
  const name = l => (fin[l] ? `${brand} ${model} – ${fin[l]}` : `${brand} ${model}`);
  const col = coloreIn(colore);
  const sp = specsIn(specs);
  const cat = { it: 'Cerchi in lega', de: 'Leichtmetallfelgen', fr: 'Jantes en alliage', en: 'Alloy wheels' };
  return {
    import_key: key, category, brand,
    name: name('it'), slug: slugify(`${brand} ${model} ${finIt || ''}`),
    sku: (skuBase || `${slugify(brand)}-${slugify(model)}${finIt ? '-' + slugify(finIt) : ''}`).toUpperCase().slice(0, 70),
    short_description: shortT.it, description: '',
    attributes: { ...(colore ? { colore } : {}), ...(finIt ? { finitura: finIt } : {}) },
    specs: sp.it,
    seo_title: titoloSeo(name('it'), cat.it), seo_description: accorcia(shortT.it, 320),
    translations: tradotto({
      name: Object.fromEntries(ALTRE.map(l => [l, name(l)])),
      short_description: shortT,
      seo_title: Object.fromEntries(ALTRE.map(l => [l, titoloSeo(name(l), cat[l])])),
      seo_description: Object.fromEntries(ALTRE.map(l => [l, accorcia(shortT[l], 320)])),
      attributes: Object.fromEntries(ALTRE.map(l => [l, { ...(colore ? { colore: col[l] } : {}), ...(finIt ? { finitura: fin[l] } : {}) }])),
      specs: sp
    }),
    currency, price_visible: priceVisible, availability: varianti.some(v => v.availability === 'in_stock') ? 'in_stock' : 'on_order',
    badge: badge || null, source, varianti
  };
}

/** "4x100, 4x108" → "4×100/108"; "4x100, 5x114.3" → "4×100 / 5×114.3"; "5x112" → "5×112" */
const pcdBreve = s => {
  const g = new Map();
  for (const p of String(s).split(', ').filter(Boolean)) { const [h, d] = p.split(/[x×]/i); if (!g.has(h)) g.set(h, []); g.get(h).push(d); }
  return [...g].map(([h, ds]) => `${h}×${ds.join('/')}`).join(' / ');
};
const etichettaMisura = a =>
  `${fmt(a.larghezza)}×${fmt(a.diametro)}"` + (a.foratura ? ` · ${pcdBreve(a.foratura)}` : '') + (a.et != null && a.et !== '' ? ` · ET${a.et}` : '');

function ordinaMisure(vs) {
  return vs.sort((a, b) => (a.attributes.diametro - b.attributes.diametro) || (a.attributes.larghezza - b.attributes.larghezza)
    || String(a.attributes.foratura).localeCompare(String(b.attributes.foratura)) || (num(a.attributes.et) - num(b.attributes.et)))
    .map((v, i) => ({ ...v, sort_order: i }));
}

/** codici articolo ripetuti: righe identiche unite, dati diversi → suffisso */
function codiciUnivoci(righe, chiave, firma) {
  const visti = new Map();
  const out = [];
  for (const r of righe) {
    const k = chiave(r);
    const f = firma(r);
    if (!visti.has(k)) { visti.set(k, new Set([f])); out.push(r); continue; }
    const set = visti.get(k);
    if (set.has(f)) { avvisa(k, 'riga ripetuta identica nel listino → unita'); continue; }
    set.add(f);
    r.__suffisso = set.size;
    avvisa(k, `stesso codice con dati diversi → reso univoco come ${k}-${set.size}`);
    out.push(r);
  }
  return out;
}

/* ============================================================
   WF WHEELS (Wheelforce) — prezzi consigliati in EUR
   ============================================================ */
function leggiWF(file) {
  const righe = readXlsxObjects(file, 2).filter(r => r['ARTICLE NUMBER'] && r['ARTICLE NUMBER'] !== 'ARTICLE NUMBER');
  const source = { supplier: 'Wheelforce', file: path.basename(file), imported_at: new Date().toISOString(), price: 'UVP brutto EUR' };
  const COLORE_WF = [[/BLACK/, 'Nero'], [/BRONZE/, 'Bronzo'], [/SILVER|RHOD/, 'Argento'], [/GOLD/, 'Oro'], [/TITANIUM/, 'Titanio'], [/STEEL|SHADOW/, 'Grigio']];
  const TECNO = {
    'FLOWFORGED': { it: 'Flow Forged', de: 'Flow Forged', fr: 'Flow Forged', en: 'Flow Forged' },
    'FLOWFORGED + CNC': { it: 'Flow Forged + CNC', de: 'Flow Forged + CNC', fr: 'Flow Forged + CNC', en: 'Flow Forged + CNC' },
    'FORGED': { it: 'Forgiato', de: 'Geschmiedet', fr: 'Forgé', en: 'Forged' },
    'CASTING': { it: 'Fusione', de: 'Gegossen', fr: 'Coulé', en: 'Cast' }
  };
  const PROFILI = { DC: 'DC', XDC: 'XDC', UC: 'UC', 'UC+': 'UC+', SXC: 'SXC', FLAT: 'Flat' };
  const descr = r => String(r.DESCRIPTION || '').replace(/\r/g, '');
  const modello = r => (descr(r).match(/MODEL:\s*([^\n]+)/i) || [])[1]?.trim().replace(/\s+-\s+/g, ' ') || String(r.DESIGN).trim();
  const normModel = s => s.toUpperCase().replace(/[\s.\-]/g, '');
  const finitura = r => {
    let f = String(r.FINISH || '').trim().toUpperCase();
    if (f === 'RHODUIM') { avvisa(r['ARTICLE NUMBER'], 'finitura "RHODUIM" corretta in "Rhodium"'); f = 'RHODIUM'; }
    return f;
  };

  const ruote = [], accessori = [];
  for (const r of righe) (num(r.SIZE) ? ruote : accessori).push(r);
  const out = [];

  // --- cerchi ---
  const univoche = codiciUnivoci(ruote, r => r['ARTICLE NUMBER'], r => JSON.stringify([finitura(r), r.SIZE, r['WIDH (J)'], r.OFFSET ?? r['OFFSET RANGES'], descr(r)]));
  const gruppi = new Map();
  for (const r of univoche) {
    const raw = !!PROFILI[finitura(r)];
    const fin = raw ? 'RAW' : finitura(r);
    const k = `${normModel(modello(r))}|${fin}`;
    if (!gruppi.has(k)) gruppi.set(k, { model: modello(r), fin, raw, righe: [] });
    gruppi.get(k).righe.push(r);
  }
  for (const g of gruppi.values()) {
    const varianti = g.righe.map(r => {
      const sku = r['ARTICLE NUMBER'] + (r.__suffisso ? `-${r.__suffisso}` : '');
      const d = descr(r);
      const m = d.match(/SIZE:\s*(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)\s*(?:ET\s*(-?\d+)\s*)?(\d)x(\d+(?:[.,]\d+)?)?\s*(?:ET\s*(-?\d+))?\s*(DC|XDC|UC\+?|SXC)?/i);
      const offset = r.OFFSET ?? r['OFFSET RANGES'];
      const a = {
        diametro: num(r.SIZE), larghezza: num(r['WIDH (J)']),
        foratura: g.raw ? '5x108-120' : String(r.PCD || '').replace('/', 'x').replace(/\s+/g, ''),
        et: g.raw ? String(offset).replace('-', '–') : num(offset),
        foro_centrale: num(r.CB), peso: num(r['WEIGHT (kg)']) ?? num(r['Estimated Weight (KG)']),
        carico: num(r.MAXLOAD)
      };
      if (!g.raw) a.foratura = a.foratura.replace(',', '.');
      // il codice articolo è la fonte più affidabile: MODELLO-<fori><pcd>-<canale><diametro><ET><finitura>
      const c = !g.raw && String(r['ARTICLE NUMBER']).match(/-(\d)(\d{3})-(\d{6,7})[A-Z]/);
      if (c) {
        const digits = c[3];
        const w = digits.length === 7 ? digits.slice(0, 3) : digits.slice(0, 2);
        const fromCode = {
          foratura: `${c[1]}x${c[2] === '114' ? '114.3' : c[2]}`,
          larghezza: Number(w) / 10 < 6 ? Number(w) : Number(w) / 10,
          diametro: Number(digits.slice(w.length, w.length + 2)),
          et: Number(digits.slice(w.length + 2))
        };
        for (const [k, v] of Object.entries(fromCode)) {
          if (a[k] !== v) avvisa(sku, `${k}: colonna ${a[k] ?? '—'}, codice articolo ${v} → uso il codice`);
          a[k] = v;
        }
      }
      if (m && m[7]) a.profilo = m[7].toUpperCase();
      if (g.raw) a.profilo = PROFILI[finitura(r)];
      for (const k of Object.keys(a)) if (a[k] == null || a[k] === '') delete a[k];
      const label = etichettaMisura(a) + (a.profilo ? ` · ${a.profilo}` : '');
      return {
        sku, label, attributes: a, price: num(r['UVP BRUTTO']), cost_price: num(r['EK Netto Preis']),
        availability: 'on_order', supplier_ref: null,
        translations: g.raw ? Object.fromEntries(ALTRE.map(l => [l, { label: label.replace('5×108-120', { de: '5×108–120 nach Wahl', fr: '5×108–120 au choix', en: '5×108–120 to order' }[l]) }])) : {}
      };
    });
    if (g.raw) for (const v of varianti) v.label = v.label.replace('5×108-120', '5×108–120 a scelta');
    const tec = TECNO[String(g.righe[0].TECHNOLOGIE || '').trim().toUpperCase()];
    const inverno = siNo(g.righe[0].WINTERIZED);
    const finIt = g.raw ? 'Grezzo da personalizzare' : titleCase(g.fin);
    const finTr = g.raw ? { de: 'Roh zur Individualisierung', fr: 'Brut à personnaliser', en: 'Raw, to be customised' }
      : { de: finIt, fr: finIt, en: finIt };   // nomi commerciali Wheelforce: invariati
    const colore = g.raw ? 'Grezzo' : (COLORE_WF.find(([re]) => re.test(g.fin)) || [])[1] || null;
    out.push(prodottoCerchio({
      key: `wf:${slugify(g.model)}:${slugify(g.fin)}`, brand: 'Wheelforce', model: g.model, finIt, finTr, colore,
      varianti: ordinaMisure(varianti), currency: 'EUR', source,
      specs: [spec('tecnologia', tec || null), spec('inverno', g.raw ? null : inverno)]
    }));
  }

  // --- accessori (coprimozzi, tappi valvola, griglie) ---
  const acc = codiciUnivoci(accessori, r => r['ARTICLE NUMBER'], r => JSON.stringify([finitura(r), descr(r)]));
  const gruppiAcc = new Map();
  for (const r of acc) {
    const lines = descr(r).split('\n').map(s => s.trim()).filter(Boolean);
    const nome = (lines[1] || '').replace(/^WF[.\s]?/i, '').replace(/\s*\|\s*/g, ' ').trim();
    const k = slugify(nome.replace(/\bCAPS?\b/i, 'cap'));
    if (!gruppiAcc.has(k)) gruppiAcc.set(k, { nome, righe: [] });
    gruppiAcc.get(k).righe.push(r);
  }
  const TIPO_ACC = [
    [/VALVE/i, { it: 'Tappi valvola', de: 'Ventilkappen', fr: 'Bouchons de valve', en: 'Valve caps' }],
    [/RACEGITTER/i, { it: 'Set griglie racing', de: 'Racegitter-Satz', fr: 'Kit grilles racing', en: 'Race grille set' }],
    [/CAP/i, { it: 'Coprimozzi', de: 'Nabendeckel', fr: 'Caches-moyeux', en: 'Centre caps' }]
  ];
  for (const g of gruppiAcc.values()) {
    const tipoAcc = (TIPO_ACC.find(([re]) => re.test(g.nome)) || [null, { it: 'Accessorio', de: 'Zubehör', fr: 'Accessoire', en: 'Accessory' }])[1];
    const modello = titleCase(g.nome.replace(/\bVALVE CAPS\b|\bRACEGITTER SATZ\b/i, '').replace(/\bCAPS?\b/i, '').replace(/\s+/g, ' ').trim());
    const varianti = g.righe.map((r, i) => {
      const f = finitura(r) || '';
      const fin = titleCase(f.replace('DEEP BLACK + RED', 'Deep Black, Red Letters'));
      return {
        sku: r['ARTICLE NUMBER'] + (r.__suffisso ? `-${r.__suffisso}` : ''), label: fin, attributes: fin ? { finitura: fin } : {},
        price: num(r['UVP BRUTTO']), cost_price: num(r['EK Netto Preis']), availability: 'on_order', sort_order: i, supplier_ref: null, translations: {}
      };
    });
    const nome = l => `${tipoAcc[l]} Wheelforce${modello ? ' ' + modello : ''}`;
    const breve = {
      it: `${tipoAcc.it} originali Wheelforce${modello ? ' ' + modello : ''}${varianti.length > 1 ? `, in ${varianti.length} finiture` : ''}.`,
      de: `Original Wheelforce ${tipoAcc.de}${modello ? ' ' + modello : ''}${varianti.length > 1 ? `, in ${varianti.length} Ausführungen` : ''}.`,
      fr: `${tipoAcc.fr} d'origine Wheelforce${modello ? ' ' + modello : ''}${varianti.length > 1 ? `, en ${varianti.length} finitions` : ''}.`,
      en: `Genuine Wheelforce ${tipoAcc.en.toLowerCase()}${modello ? ' ' + modello : ''}${varianti.length > 1 ? `, in ${varianti.length} finishes` : ''}.`
    };
    out.push({
      import_key: `wf-acc:${slugify(g.nome)}`, category: 'accessori-cerchi', brand: 'Wheelforce',
      name: nome('it'), slug: slugify(`wheelforce ${tipoAcc.it} ${modello}`), sku: `WF-${slugify(g.nome)}`.toUpperCase().slice(0, 70),
      short_description: breve.it, description: '', attributes: {}, specs: [],
      seo_title: `${nome('it')} | Accessori per cerchi`, seo_description: breve.it,
      translations: tradotto({
        name: Object.fromEntries(ALTRE.map(l => [l, nome(l)])), short_description: breve,
        seo_title: { de: `${nome('de')} | Felgenzubehör`, fr: `${nome('fr')} | Accessoires de jantes`, en: `${nome('en')} | Wheel accessories` },
        seo_description: breve
      }),
      currency: 'EUR', price_visible: true, availability: 'on_order', badge: null, source, varianti
    });
  }
  return out;
}

/* ============================================================
   BROCK / RC DESIGN — prezzi in CHF (IVA inclusa)
   ============================================================ */
function leggiBrock(file) {
  const righe = readXlsxObjects(file);
  const source = { supplier: 'Brock / RC Design', file: path.basename(file), imported_at: new Date().toISOString(), price: 'brutto CHF inkl. MWST' };
  const COLORI_DE = {
    'Schwarz Glanz': ['Nero lucido', 'Nero'],
    'Schwarz Glanz Voll-Poliert': ['Nero lucido, frontale completamente lucidato', 'Nero'],
    'Schwarz Klar Matt': ['Nero opaco trasparente', 'Nero'],
    'Kristallsilber': ['Argento cristallo', 'Argento'],
    'Himalaya Grey Matt': ['Grigio Himalaya opaco', 'Grigio'],
    'Satin Black Matt': ['Nero satinato opaco', 'Nero']
  };
  const gruppi = new Map();
  for (const r of codiciUnivoci(righe, r => String(r.manufacturerArticleId), r => JSON.stringify(r))) {
    const d = String(r.Beschreibung);
    const m = d.match(/^(Brock|RC Design)\s+(.+?),\s/);
    const aus = String(r['Ausführung'] || '');
    const colDe = aus && d.includes(` ${aus} `) ? d.replace(/\s*\([A-Z]+\)\s*$/, '').split(` ${aus} `).pop() : '';
    if (!m || !colDe) { avvisa(r.manufacturerArticleId, `descrizione non leggibile, riga saltata: "${d}"`); continue; }
    const [, brand, model] = m;
    if (!COLORI_DE[colDe.trim()]) { avvisa(r.manufacturerArticleId, `colore "${colDe}" senza traduzione, riga saltata`); continue; }
    const k = `${brand}|${model}|${colDe.trim()}`;
    if (!gruppi.has(k)) gruppi.set(k, { brand, model, colDe: colDe.trim(), righe: [] });
    gruppi.get(k).righe.push(r);
  }
  const out = [];
  for (const g of gruppi.values()) {
    const [finIt, colore] = COLORI_DE[g.colDe];
    const varianti = g.righe.map(r => {
      const a = {
        diametro: num(r.inch), larghezza: num(r.width), foratura: `${r.numberOfHoles}x${fmt(num(r.pcd))}`,
        et: num(r.offset), foro_centrale: num(r.NB), peso: num(r.wheelKg), carico: num(r.wheelLoad),
        ean: String(r.eanCod || ''), versione: String(r['Ausführung'] || '')
      };
      for (const k of Object.keys(a)) if (a[k] == null || a[k] === '') delete a[k];
      return {
        sku: String(r.manufacturerArticleId) + (r.__suffisso ? `-${r.__suffisso}` : ''),
        label: etichettaMisura(a) + (a.versione ? ` · ${a.versione}` : ''), attributes: a,
        price: num(r['brutto CHF, inkl. MWST']), cost_price: num(r['netto CHF, exkl. MWST']),
        availability: 'on_order', supplier_ref: String(r.eanCod || '') || null, translations: {}
      };
    });
    out.push(prodottoCerchio({
      key: `brock:${slugify(g.brand)}:${slugify(g.model)}:${slugify(g.colDe)}`, brand: g.brand, model: g.model, finIt, colore,
      varianti: ordinaMisure(varianti), currency: 'CHF', badge: 'new', source
    }));
  }
  return out;
}

/* ============================================================
   MAM / KESKIN (listino IT Imperial) — prezzo su richiesta,
   il prezzo d'acquisto resta solo nel pannello
   ============================================================ */
function leggiMAM(file) {
  const righe = readXlsxObjects(file);
  const source = { supplier: 'MAM / Keskin', file: path.basename(file), imported_at: new Date().toISOString(),
    price: "Ihre Preisen = prezzo d'acquisto (valuta non indicata nel file)" };
  // codici colore certi; gli altri restano col codice del produttore (segnalati)
  const CODICI = {
    BP: ['Nero', 'Nero'], BFP: ['Nero, frontale lucidato', 'Nero'], BLP: ['Nero, bordo lucidato', 'Nero'],
    MBP: ['Nero opaco', 'Nero'], MBLP: ['Nero opaco, bordo lucidato', 'Nero'], MBFP: ['Nero opaco, frontale lucidato', 'Nero'],
    SL: ['Argento', 'Argento'], SLP: ['Argento, bordo lucidato', 'Argento'], SFP: ['Argento, frontale lucidato', 'Argento'],
    PP: ['Palladio', 'Palladio'], PFP: ['Palladio, frontale lucidato', 'Palladio'], PLP: ['Palladio, bordo lucidato', 'Palladio'],
    CH: ['Cromato', 'Cromato'], WFP: ['Bianco, frontale lucidato', 'Bianco'], WLP: ['Bianco, bordo lucidato', 'Bianco']
  };
  const ignoti = new Map();
  const gruppi = new Map();
  for (const r of righe) {
    const t = String(r.Materialkurztext).replace(/\s+/g, ' ').trim();
    const brand = t.startsWith('KESKIN') ? 'Keskin' : t.startsWith('MAM') ? 'MAM' : null;
    if (!brand) { avvisa(r.Material, `marca non riconosciuta: "${t}"`); continue; }
    const model = String(r['Ext.Warengruppenbez.']).trim();
    let code = String(r['FE-Farbabkürzung'] || '').trim().toUpperCase();
    const unp = /\bUNP\.?$/i.test(t);
    if (!code && unp) code = 'UNP';
    const k = `${brand}|${model}|${code}`;
    if (!gruppi.has(k)) gruppi.set(k, { brand, model, code, righe: [] });
    gruppi.get(k).righe.push(r);
  }
  const out = [];
  for (const g of gruppi.values()) {
    let finIt = '', colore = null, finTr = null;
    if (g.code === 'UNP') { finIt = 'Non verniciato'; }
    else if (CODICI[g.code]) [finIt, colore] = CODICI[g.code];
    else if (g.code) {
      finIt = `Finitura ${g.code}`;
      finTr = { de: `Ausführung ${g.code}`, fr: `Finition ${g.code}`, en: `Finish ${g.code}` };
      ignoti.set(g.code, (ignoti.get(g.code) || 0) + g.righe.length);
    }
    const eanVisti = new Set();
    const varianti = g.righe.map(r => {
      const t = String(r.Materialkurztext).replace(/\s+/g, ' ');
      const m = t.match(/(\d+(?:,\d+)?)\s*Jx(\d+)/i);
      const pcd = t.match(/\s(\d)\/(\d+(?:,\d+)?)\s/);
      const et = t.match(/ET(-?\d+)/i);
      const hub = t.match(/\s(\d{2,3},\d)\s/);
      const rohling = /ROHLING/i.test(t);
      const a = {
        diametro: num(r['FR-Durchmesser']) ?? (m ? num(m[2]) : null), larghezza: num(r['FR-Breite']) ?? (m ? num(m[1]) : null),
        foratura: rohling ? 'Da forare' : pcd ? `${pcd[1]}x${fmt(num(pcd[2]))}` : null,
        et: et ? num(et[1]) : null, foro_centrale: hub ? num(hub[1]) : null,
        ean: String(r['EAN/UPC-Code'] || '')
      };
      if (a.ean && eanVisti.has(a.ean)) avvisa(r.Material, `EAN ${a.ean} ripetuto nello stesso modello`);
      if (a.ean) eanVisti.add(a.ean);
      for (const k of Object.keys(a)) if (a[k] == null || a[k] === '') delete a[k];
      const stock = num(r.Bestand) || 0;
      const label = etichettaMisura(a);
      return {
        sku: String(r.Material), label, attributes: a, price: null, cost_price: num(r['Ihre Preisen']),
        availability: stock > 0 ? 'in_stock' : 'on_order', supplier_ref: a.ean || null,
        translations: rohling ? Object.fromEntries(ALTRE.map(l => [l, {
          label: label.replace('Da forare', { de: 'Ungebohrt', fr: 'À percer', en: 'Undrilled' }[l]),
          attributes: { foratura: { de: 'Ungebohrt (Rohling)', fr: 'À percer (brut)', en: 'Undrilled (blank)' }[l] }
        }])) : {}
      };
    });
    out.push(prodottoCerchio({
      key: `mam:${slugify(g.brand)}:${slugify(g.model)}:${slugify(g.code || 'std')}`, brand: g.brand, model: g.model,
      finIt, finTr, colore, varianti: ordinaMisure(varianti), currency: 'CHF', priceVisible: false, source,
      skuBase: `${g.brand}-${g.model}-${g.code || 'STD'}`.replace(/\s+/g, '-')
    }));
  }
  if (ignoti.size) avvisa('MAM/Keskin', `codici colore senza nome certo (mostrati col codice): ${[...ignoti.entries()].map(([c, n]) => `${c} (${n})`).join(', ')}`);
  return out;
}

/* ============================================================
   MTS TECHNIK — assetti con compatibilità veicoli (EUR)
   ============================================================ */
const MTS_TIPI = {
  gewindefahrwerke:    { kind: 'ghiera', cat: 'assetti-ghiera', base: p => p.replace(/^X(?=MTS)/, '').replace(/-(S|C)$/, ''),
    label: { it: 'Assetto a ghiera', de: 'Gewindefahrwerk', fr: 'Combiné fileté', en: 'Coilover kit' } },
  gewindefedern:       { kind: 'molle-ghiera', cat: 'molle-ghiera', base: p => p,
    label: { it: 'Molle a ghiera', de: 'Gewindefedern', fr: 'Ressorts filetés', en: 'Threaded spring kit' } },
  sportfahrwerke:      { kind: 'kit', cat: 'kit-assetto', base: p => p.replace(/-1$/, ''),
    label: { it: 'Kit assetto sportivo', de: 'Sportfahrwerk', fr: 'Kit suspension sport', en: 'Sports suspension kit' } },
  sturzplatten:        { kind: 'piastre', cat: 'piastre-campanatura', base: p => p, label: null },
  tieferlegungsfedern: { kind: 'molle', cat: 'molle-ribassate', base: p => p.replace(/(VA|HA)$/, ''),
    label: { it: 'Molle ribassate', de: 'Tieferlegungsfedern', fr: 'Ressorts courts', en: 'Lowering springs' } }
};
const PIASTRE = {
  'Einstellbare Camber / Caster Sturzplatten': { it: 'Piastre di campanatura regolabili camber/caster', de: 'Einstellbare Camber-/Caster-Sturzplatten', fr: 'Coupelles de carrossage réglables carrossage/chasse', en: 'Adjustable camber/caster plates' },
  'Polyurethan Sturzplatten': { it: 'Supporti duomo in poliuretano', de: 'Polyurethan-Stützlager', fr: 'Coupelles en polyuréthane', en: 'Polyurethane top mounts' },
  'Einstellbare Camber / Caster Stützlager': { it: 'Supporti duomo regolabili camber/caster', de: 'Einstellbare Camber-/Caster-Stützlager', fr: 'Coupelles réglables carrossage/chasse', en: 'Adjustable camber/caster top mounts' },
  'Einstellbare Camber Stützlager': { it: 'Supporti duomo regolabili camber', de: 'Einstellbare Camber-Stützlager', fr: 'Coupelles réglables en carrossage', en: 'Adjustable camber top mounts' },
  'Verstärkt Stützlager': { it: 'Supporti duomo rinforzati', de: 'Verstärkte Stützlager', fr: 'Coupelles renforcées', en: 'Reinforced top mounts' },
  'Verstärkter hinterer Stützlager': { it: 'Supporti duomo posteriori rinforzati', de: 'Verstärkte hintere Stützlager', fr: 'Coupelles arrière renforcées', en: 'Reinforced rear top mounts' }
};
const ASSI = {
  VA: { it: 'asse anteriore', de: 'Vorderachse', fr: 'essieu avant', en: 'front axle' },
  HA: { it: 'asse posteriore', de: 'Hinterachse', fr: 'essieu arrière', en: 'rear axle' },
  vorderachse: { it: 'Anteriore', de: 'Vorderachse', fr: 'Avant', en: 'Front' },
  hinterachse: { it: 'Posteriore', de: 'Hinterachse', fr: 'Arrière', en: 'Rear' },
  'vorder- und hinterachse': { it: 'Anteriore e posteriore', de: 'Vorder- und Hinterachse', fr: 'Avant et arrière', en: 'Front and rear' }
};
const FORNITURA = {
  set: { it: 'Set completo (ant. + post.)', de: 'Komplettsatz (VA + HA)', fr: 'Kit complet (AV + AR)', en: 'Complete set (front + rear)' },
  VA: { it: 'Solo asse anteriore', de: 'Nur Vorderachse', fr: 'Essieu avant seul', en: 'Front axle only' },
  HA: { it: 'Solo asse posteriore', de: 'Nur Hinterachse', fr: 'Essieu arrière seul', en: 'Rear axle only' }
};
const bis = s => String(s || '').trim();
const range = v => {
  const s = bis(v);
  if (!s) return null;
  return { it: s.replace(/\s*bis\s*/i, ' … '), de: s, fr: s.replace(/\s*bis\s*/i, ' à '), en: s.replace(/\s*bis\s*/i, ' to ') };
};
const anno = (mm, yy) => {
  if (!yy) return null;
  const y = Number(yy);
  return y >= 40 ? 1900 + y : 2000 + y;
};
/** Un estremo del periodo: "05/03", "05/2003" o "2003" → 2003. */
const annoLato = s => {
  let m;
  if ((m = /^(\d\d)\/(\d\d)$/.exec(s))) return anno(m[1], m[2]);
  if ((m = /^\d\d\/(\d{4})$/.exec(s))) return Number(m[1]);
  if ((m = /^(\d{4})$/.exec(s))) return Number(m[1]);
  return null;
};
/** "05/03 - 08/12", "2000 - 02/07", "01/13 - 2017", "1972 -", "2000" → [da, a] (a null = ancora in produzione). */
function anniProduzione(years) {
  const s = String(years || '').trim();
  if (!s) return [null, null];
  if (!s.includes('-')) { const y = annoLato(s); return [y, y]; }
  const [a, b] = s.split('-').map(x => x.trim());
  return [a ? annoLato(a) : null, b ? annoLato(b) : null];
}

function splitNote(s) {
  return bis(s).split(/,\s(?=M?\d+\s-\s)/).map(n => n.trim()).filter(Boolean).map(n => {
    const m = n.match(/^(M?\d+)\s-\s([\s\S]*)$/);
    return m ? { code: m[1], de: m[2].trim() } : { code: '', de: n };
  });
}

function leggiMTS(fileList) {
  const visti = new Map();
  const parti = new Map();           // part → dati
  for (const f of fileList) {
    const h = md5(f);
    if (visti.has(h)) { console.log(`  = ${path.basename(f)}: identico a ${path.basename(visti.get(h))}, saltato`); continue; }
    visti.set(h, f);
    const tipoKey = Object.keys(MTS_TIPI).find(k => path.basename(f).toLowerCase().includes(k));
    if (!tipoKey) { console.error(`✗ ${path.basename(f)}: tipo di listino MTS non riconosciuto`); process.exit(1); }
    const t = MTS_TIPI[tipoKey];
    const text = fs.readFileSync(f, 'utf8');
    const rows = parseCsv(text);
    let n = 0;
    for (const r of rows) {
      const part = bis(r.part_number);
      if (!part) continue;
      n++;
      if (!parti.has(part)) parti.set(part, { part, t, base: t.base(part), primo: r, righe: [] });
      const p = parti.get(part);
      if (p.t !== t) { avvisa(part, 'codice presente in due listini MTS diversi → tenuto il primo'); continue; }
      p.righe.push(r);
    }
    console.log(`  · ${path.basename(f)}: ${n} righe`);
  }

  const veicoli = new Map();
  const testi = { note: new Map(), info: new Map() };    // de → code
  const veicoloDi = r => {
    const body = CARROZZERIE[bis(r.body_type)] ?? (bis(r.body_type) ? (avvisa('veicoli', `carrozzeria "${r.body_type}" senza chiave`), slugify(r.body_type)) : '');
    const drive = TRAZIONI[bis(r.drive_type)] ?? (bis(r.drive_type) ? slugify(r.drive_type) : '');
    const fuel = ALIMENTAZIONI[bis(r.fuel_type)] ?? (bis(r.fuel_type) ? (avvisa('veicoli', `alimentazione "${r.fuel_type}" senza chiave`), slugify(r.fuel_type)) : '');
    const v = {
      make: bis(r.make), model: bis(r.model), engine: bis(r.engine), type_code: bis(r.type) === '-' ? '' : bis(r.type),
      years: bis(r.year), power_kw: num(r.power_kw), power_hp: num(r.power_km), ccm: num(r.capacity_ccm), body, drive, fuel
    };
    [v.year_from, v.year_to] = anniProduzione(v.years);
    v.key = [v.make, v.model, v.engine, v.type_code, v.years, v.power_kw, v.body, v.drive, v.fuel, v.ccm].join('|').toLowerCase();
    const prev = veicoli.get(v.key);
    const codes = bis(r.engine_code).split(';').map(s => s.trim()).filter(Boolean);
    if (prev) { for (const c of codes) prev.codes.add(c); return prev; }
    v.codes = new Set(codes);
    v.make_slug = slugify(v.make); v.model_slug = slugify(v.model);
    veicoli.set(v.key, v);
    return v;
  };

  // prodotti per codice base
  const perBase = new Map();
  for (const p of parti.values()) {
    const k = `${p.t.kind}|${p.base}`;
    if (!perBase.has(k)) perBase.set(k, { t: p.t, base: p.base, parti: [] });
    perBase.get(k).parti.push(p);
  }

  const out = [];
  for (const g of perBase.values()) {
    const { t } = g;
    g.parti.sort((a, b) => a.part.localeCompare(b.part));
    const fitments = [];
    const modelli = new Map();       // "Make Model" → n
    const veicoliTutti = new Set();
    const noteTutte = [];
    const varianti = g.parti.map((p, i) => {
      const r0 = p.primo;
      const viste = new Set();
      for (const r of p.righe) {
        const v = veicoloDi(r);
        if (viste.has(v.key)) continue;
        viste.add(v.key);
        veicoliTutti.add(v.key);
        const note = splitNote(r.product_notes);
        for (const n of note) testi.note.set(n.de, n.code);
        const info = bis(r.additional_information);
        if (info) testi.info.set(info, '');
        fitments.push({
          sku: p.part, vehicleKey: v.key,
          lowering_front: bis(r.lowering_fa) === '-' ? '' : bis(r.lowering_fa), lowering_rear: bis(r.lowering_ra) === '-' ? '' : bis(r.lowering_ra),
          axle_load_front: bis(r.max_axle_load_fa) === '-' ? '' : bis(r.max_axle_load_fa), axle_load_rear: bis(r.max_axle_load_ra) === '-' ? '' : bis(r.max_axle_load_ra),
          info, notes: note.map(n => n.de)
        });
        noteTutte.push(note.map(n => n.de));
        const mm = `${v.make} ${v.model}`;
        modelli.set(mm, (modelli.get(mm) || 0) + 1);
      }
      let label = '', attributes = {}, translations = {};
      if (t.kind === 'ghiera') {
        attributes = { serie: bis(r0.series), corpo: bis(r0.housing) };
        label = `${attributes.serie} · ${attributes.corpo}`;
      } else if (t.kind === 'molle') {
        const asse = /VA$/.test(p.part) ? 'VA' : /HA$/.test(p.part) ? 'HA' : 'set';
        attributes = { asse: FORNITURA[asse].it };
        label = FORNITURA[asse].it;
        translations = Object.fromEntries(ALTRE.map(l => [l, { label: FORNITURA[asse][l], attributes: { asse: FORNITURA[asse][l] } }]));
      } else if (t.kind === 'kit') {
        label = p.part;
      }
      const tuv = siNo(r0.tuv_certificate);
      if (tuv && t.kind !== 'piastre') attributes.tuv = tuv.it;
      if (tuv && t.kind !== 'piastre') for (const l of ALTRE) translations[l] = { ...(translations[l] || {}), attributes: { ...(translations[l]?.attributes || {}), tuv: tuv[l] } };
      return {
        sku: p.part, label, attributes, price: num(r0.msrp), cost_price: null, availability: 'on_order',
        sort_order: i, supplier_ref: null, translations,
        __r0: r0
      };
    });
    // etichette univoche (stessa serie/corpo su due codici)
    const cont = new Map();
    for (const v of varianti) cont.set(v.label, (cont.get(v.label) || 0) + 1);
    for (const v of varianti) if (v.label && cont.get(v.label) > 1) {
      v.label += ` · ${v.sku}`;
      for (const l of Object.keys(v.translations)) if (v.translations[l].label) v.translations[l].label += ` · ${v.sku}`;
    }
    for (const v of varianti) if (!v.price) avvisa(v.sku, 'senza prezzo nel listino → prezzo su richiesta');

    // nome del prodotto
    const r0 = g.parti[0].primo;
    let label = t.label;
    if (t.kind === 'kit' && /Pro-Kit/i.test(bis(r0.name))) label = { it: 'Kit assetto sportivo MTS x Pro-Kit', de: 'Sportfahrwerk MTS x Pro-Kit', fr: 'Kit suspension sport MTS x Pro-Kit', en: 'MTS x Pro-Kit sports suspension kit' };
    if (t.kind === 'piastre') {
      const nm = bis(r0.name).replace(/\s*-\s*MTS\S+$/, '');
      const am = nm.match(/^(.*?)\s*\((VA|HA)\)$/);
      const tipoP = PIASTRE[am ? am[1] : nm] || PIASTRE[bis(r0.version)];
      if (!tipoP) { avvisa(g.base, `tipo di piastra non riconosciuto: "${nm || r0.version}"`); continue; }
      const asse = am ? ASSI[am[2]] : ASSI[bis(r0.axle) === 'hinterachse' ? 'HA' : 'VA'];
      label = Object.fromEntries(['it', 'de', 'fr', 'en'].map(l => [l, `${tipoP[l]} (${asse[l]})`]));
    }
    const top = [...modelli.entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m);
    const sommario = top.slice(0, 2).join(', ') + (top.length > 2 ? ` +${top.length - 2}` : '');
    const nome = l => accorcia(`${label[l]} ${g.base} – ${sommario}`, 200);

    // ribassamento (se uguale per tutti i veicoli)
    const rib = new Set(fitments.map(f => `${f.lowering_front}|${f.lowering_rear}`).filter(s => s !== '|'));
    const [ra, rp] = rib.size === 1 ? [...rib][0].split('|') : [null, null];
    const ribT = {
      it: rib.size === 1 ? `Ribassamento${ra ? ` anteriore ${ra}` : ''}${ra && rp ? ',' : ''}${rp ? ` posteriore ${rp}` : ''}.` : rib.size ? 'Ribassamento in base al veicolo.' : '',
      de: rib.size === 1 ? `Tieferlegung${ra ? ` vorne ${ra}` : ''}${ra && rp ? ',' : ''}${rp ? ` hinten ${rp}` : ''}.` : rib.size ? 'Tieferlegung je nach Fahrzeug.' : '',
      fr: rib.size === 1 ? `Rabaissement${ra ? ` avant ${ra}` : ''}${ra && rp ? ',' : ''}${rp ? ` arrière ${rp}` : ''}.` : rib.size ? 'Rabaissement selon le véhicule.' : '',
      en: rib.size === 1 ? `Lowering${ra ? ` front ${ra}` : ''}${ra && rp ? ',' : ''}${rp ? ` rear ${rp}` : ''}.` : rib.size ? 'Lowering depends on the vehicle.' : ''
    };
    const veicoliN = veicoliTutti.size;
    const serie = t.kind === 'ghiera' ? [...new Set(varianti.map(v => v.attributes.serie))].join(', ') : '';
    const corpi = t.kind === 'ghiera' ? [...new Set(varianti.map(v => v.attributes.corpo))].join(' / ') : '';
    const breve = {
      it: `${label.it} MTS Technik per ${sommario}. Compatibile con ${veicoliN} ${veicoliN === 1 ? 'versione' : 'versioni'} di veicolo: controlla la tua nell'elenco. ${ribT.it}${serie ? ` Serie ${serie}, corpo ${corpi}.` : ''}`.trim(),
      de: `${label.de} von MTS Technik für ${sommario}. Passend für ${veicoliN} Fahrzeugversion${veicoliN === 1 ? '' : 'en'}: Prüfen Sie Ihre in der Liste. ${ribT.de}${serie ? ` Serie ${serie}, Gehäuse ${corpi}.` : ''}`.trim(),
      fr: `${label.fr} MTS Technik pour ${sommario}. Compatible avec ${veicoliN} version${veicoliN === 1 ? '' : 's'} de véhicule : vérifiez la vôtre dans la liste. ${ribT.fr}${serie ? ` Série ${serie}, corps ${corpi}.` : ''}`.trim(),
      en: `MTS Technik ${label.en.charAt(0).toLowerCase() + label.en.slice(1)} for ${sommario}. Fits ${veicoliN} vehicle version${veicoliN === 1 ? '' : 's'}: check yours in the list. ${ribT.en}${serie ? ` ${serie} series, ${corpi} body.` : ''}`.trim()
    };

    // specifiche
    const specs = [];
    const tuvSet = new Set(varianti.map(v => v.attributes.tuv).filter(Boolean));
    if (t.kind === 'ghiera') {
      specs.push(spec('piastreAnt', siNo(r0.with_camber_plates_fa)), spec('piastrePost', siNo(r0.with_camber_plates_ra)));
      if (bis(r0.additional_adjustment_fa)) specs.push(spec('regAnt', bis(r0.additional_adjustment_fa)));
      if (bis(r0.additional_adjustment_ra)) specs.push(spec('regPost', bis(r0.additional_adjustment_ra)));
    }
    if (t.kind === 'piastre') {
      specs.push(
        spec('asse', ASSI[bis(r0.axle)] || null), spec('ribAgg', bis(r0.additional_lowering)),
        spec('campanatura', range(r0.adjustment_camber_range)), spec('incidenza', range(r0.adjustment_caster_range)),
        spec('oem', siNo(r0.fitting_for_oem_suspension)), spec('peso', bis(r0.weight)),
        spec('stelo', bis(r0.a_piston_rod_diameter)), spec('passo', bis(r0.b_piston_rod_thread_pitch)),
        spec('gola', bis(r0.c_length_of_the_groove)), spec('filetto', bis(r0.d_piston_rod_thread_length)),
        spec('molla', bis(r0.dedicated_spring_inside_diameter)),
        spec('compatibile', [...new Set(g.parti.flatMap(p => p.righe.map(r => bis(r.compatibility))).flatMap(s => s.split(',')).map(s => s.trim()).filter(Boolean))].join(', ') || null),
        spec('tuv', siNo(r0.tuv_certificate))
      );
    }
    const sp = specsIn(specs);

    // note comuni a tutti i veicoli → descrizione
    const comuni = noteTutte.length ? noteTutte.reduce((acc, ns) => acc.filter(n => ns.includes(n))) : [];
    const prezzo = varianti.map(v => v.price).filter(Boolean);
    out.push({
      import_key: `mts:${t.kind}:${g.base}`, category: t.cat, brand: 'MTS Technik',
      name: nome('it'), slug: slugify(`${label.it} ${g.base} ${top[0] || ''}`), sku: g.base,
      short_description: accorcia(breve.it, 500), description: '', __noteComuni: comuni,
      attributes: {}, specs: sp.it,
      seo_title: titoloSeo(`${label.it} ${g.base} – ${top[0] || ''}`, 'MTS Technik'), seo_description: accorcia(breve.it, 320),
      translations: tradotto({
        name: Object.fromEntries(ALTRE.map(l => [l, nome(l)])),
        short_description: Object.fromEntries(ALTRE.map(l => [l, accorcia(breve[l], 500)])),
        seo_title: Object.fromEntries(ALTRE.map(l => [l, titoloSeo(`${label[l]} ${g.base} – ${top[0] || ''}`, 'MTS Technik')])),
        seo_description: Object.fromEntries(ALTRE.map(l => [l, accorcia(breve[l], 320)])),
        specs: sp
      }),
      currency: 'EUR', price_visible: prezzo.length > 0, availability: 'on_order', badge: null,
      source: { supplier: 'MTS Technik', files: [...visti.values()].map(f => path.basename(f)), imported_at: new Date().toISOString(), price: 'msrp EUR' },
      varianti: varianti.map(({ __r0, ...v }) => v), fitments,
      __tuv: tuvSet
    });
  }
  return { prodotti: out, veicoli: [...veicoli.values()], testi };
}

/** descrizioni lunghe MTS: note di montaggio nelle quattro lingue */
function descrizioniMTS(prodotti, trad) {
  const titolo = { it: 'Note di montaggio', de: 'Montagehinweise', fr: 'Notes de montage', en: 'Fitting notes' };
  const lista = { it: 'Elenco dei veicoli compatibili nella scheda.', de: 'Liste der passenden Fahrzeuge auf der Produktseite.', fr: 'Liste des véhicules compatibles sur la fiche produit.', en: 'List of compatible vehicles on the product page.' };
  const mancanti = new Set();
  for (const p of prodotti) {
    if (!p.__noteComuni) continue;
    const d = {};
    for (const l of ['it', 'de', 'fr', 'en']) {
      const righe = p.__noteComuni.map(n => {
        if (l === 'de') return n;
        const t = trad[l]?.note?.[n];
        if (!t) { mancanti.add(`${l}: ${n.slice(0, 60)}`); return n; }
        return t;
      });
      d[l] = (righe.length ? `${titolo[l]}:\n${righe.map(r => `• ${r}`).join('\n')}\n\n` : '') + lista[l];
    }
    p.description = d.it.slice(0, 20000);
    for (const l of ALTRE) p.translations[l] = { ...(p.translations[l] || {}), description: d[l].slice(0, 20000) };
    delete p.__noteComuni;
  }
  if (mancanti.size) avvisa('traduzioni', `${mancanti.size} note senza traduzione (lasciate in tedesco), es.: ${[...mancanti].slice(0, 3).join(' | ')}`);
}

/* ============================================================
   LISTINI IN INGLESE — parti comuni (wheeltrade, Vesser, TWG, MTS)
   ============================================================ */
const L4 = ['it', 'de', 'fr', 'en'];
const stesso = s => ({ it: s, de: s, fr: s, en: s });
const per4 = f => Object.fromEntries(L4.map(l => [l, f(l)]));

/** Testo entro max caratteri: tagliato all'ultima parola intera, con "…" (mai a metà parola). */
function accorcia(testo, max) {
  const t = String(testo ?? '');
  if (t.length <= max) return t;
  const pezzo = t.slice(0, max - 1);
  const i = pezzo.lastIndexOf(' ');
  return (i >= max / 2 ? pezzo.slice(0, i) : pezzo).replace(/[\s,;:·–\-+(/]+$/, '') + '…';
}
/** base + separatore + coda entro max caratteri: si accorcia la base, la coda (ciò che distingue) resta intera. */
function conCoda(base, sep, coda, max) {
  const tutto = `${base}${sep}${coda}`;
  return tutto.length <= max ? tutto : `${accorcia(base, max - sep.length - coda.length)}${sep}${coda}`;
}
/** Titolo per Google: "nome | categoria" se sta in 120 caratteri, altrimenti il solo nome (accorciato). */
function titoloSeo(nome, categoria) {
  const t = `${nome} | ${categoria}`;
  return t.length <= 120 ? t : accorcia(nome, 120);
}

/** Finiture dei listini in inglese: [it, de, fr, en, colore base].
    I nomi commerciali (Hyper Black, Platinum Black…) restano invariati. */
const FIN_EN = {
  'BLACK': ['Nero', 'Schwarz', 'Noir', 'Black', 'Nero'],
  'GLOSS BLACK': ['Nero lucido', 'Schwarz glänzend', 'Noir brillant', 'Gloss black', 'Nero'],
  'MATT BLACK': ['Nero opaco', 'Schwarz matt', 'Noir mat', 'Matt black', 'Nero'],
  'SATIN BLACK': ['Nero satinato', 'Schwarz satiniert', 'Noir satiné', 'Satin black', 'Nero'],
  'BLACK DIAMOND CUT': ['Nero, diamantato', 'Schwarz, diamantgedreht', 'Noir, diamanté', 'Black, diamond cut', 'Nero'],
  'BLACK BRUSHED FACE': ['Nero, frontale spazzolato', 'Schwarz, Front gebürstet', 'Noir, face brossée', 'Black, brushed face', 'Nero'],
  'BLACK BRUSHED POLISHED FACE': ['Nero, frontale spazzolato e lucidato', 'Schwarz, Front gebürstet und poliert', 'Noir, face brossée et polie', 'Black, brushed polished face', 'Nero'],
  'BLACK POLISHED FACE': ['Nero, frontale lucidato', 'Schwarz, Front poliert', 'Noir, face polie', 'Black, polished face', 'Nero'],
  'GLOSS BLACK POLISHED': ['Nero lucido e lucidato', 'Schwarz glänzend poliert', 'Noir brillant poli', 'Gloss black polished', 'Nero'],
  'GLOSS BLACK POLISHED FACE': ['Nero lucido, frontale lucidato', 'Schwarz glänzend, Front poliert', 'Noir brillant, face polie', 'Gloss black, polished face', 'Nero'],
  'GLOSS BLACK TITANIUM BRUSHED': ['Nero lucido, titanio spazzolato', 'Schwarz glänzend, Titan gebürstet', 'Noir brillant, titane brossé', 'Gloss black, brushed titanium', 'Nero'],
  'SATIN BLACK POLISHED UNDERCUT': ['Nero satinato, undercut lucidato', 'Schwarz satiniert, Undercut poliert', 'Noir satiné, undercut poli', 'Satin black, polished undercut', 'Nero'],
  'DOUBLE TINTED BLACK': ['Double Tinted Black', 'Double Tinted Black', 'Double Tinted Black', 'Double Tinted Black', 'Nero'],
  'HYPER BLACK': ['Hyper Black', 'Hyper Black', 'Hyper Black', 'Hyper Black', 'Nero'],
  'TITANIUM BLACK': ['Titanium Black', 'Titanium Black', 'Titanium Black', 'Titanium Black', 'Nero'],
  'PLATINUM BLACK': ['Platinum Black', 'Platinum Black', 'Platinum Black', 'Platinum Black', 'Nero'],
  'DUSK BLACK': ['Dusk Black', 'Dusk Black', 'Dusk Black', 'Dusk Black', 'Nero'],
  'BLACK SMOKE': ['Black Smoke', 'Black Smoke', 'Black Smoke', 'Black Smoke', 'Nero'],
  'SILVER': ['Argento', 'Silber', 'Argent', 'Silver', 'Argento'],
  'GLOSS SILVER': ['Argento lucido', 'Silber glänzend', 'Argent brillant', 'Gloss silver', 'Argento'],
  'MATT SILVER': ['Argento opaco', 'Silber matt', 'Argent mat', 'Matt silver', 'Argento'],
  'MATT SILVER BRUSHED POLISHED': ['Argento opaco, spazzolato e lucidato', 'Silber matt, gebürstet und poliert', 'Argent mat, brossé et poli', 'Matt silver, brushed polished', 'Argento'],
  'SILVER POLISHED FACE': ['Argento, frontale lucidato', 'Silber, Front poliert', 'Argent, face polie', 'Silver, polished face', 'Argento'],
  'SILVER BRUSHED POLISHED FACE': ['Argento, frontale spazzolato e lucidato', 'Silber, Front gebürstet und poliert', 'Argent, face brossée et polie', 'Silver, brushed polished face', 'Argento'],
  'CRYSTAL SILVER': ['Argento cristallo', 'Kristallsilber', 'Argent cristal', 'Crystal silver', 'Argento'],
  'ARGENT SILVER': ['Argent Silver', 'Argent Silver', 'Argent Silver', 'Argent Silver', 'Argento'],
  'HYPER SILVER': ['Hyper Silver', 'Hyper Silver', 'Hyper Silver', 'Hyper Silver', 'Argento'],
  'BRONZE': ['Bronzo', 'Bronze', 'Bronze', 'Bronze', 'Bronzo'],
  'GLOSS BRONZE': ['Bronzo lucido', 'Bronze glänzend', 'Bronze brillant', 'Gloss bronze', 'Bronzo'],
  'GLOSSY BRONZE': ['Bronzo lucido', 'Bronze glänzend', 'Bronze brillant', 'Gloss bronze', 'Bronzo'],
  'MATT BRONZE': ['Bronzo opaco', 'Bronze matt', 'Bronze mat', 'Matt bronze', 'Bronzo'],
  'SATIN BRONZE': ['Bronzo satinato', 'Bronze satiniert', 'Bronze satiné', 'Satin bronze', 'Bronzo'],
  'BRUSHED BRONZE': ['Bronzo spazzolato', 'Bronze gebürstet', 'Bronze brossé', 'Brushed bronze', 'Bronzo'],
  'BRONZE BRUSHED POLISHED FACE': ['Bronzo, frontale spazzolato e lucidato', 'Bronze, Front gebürstet und poliert', 'Bronze, face brossée et polie', 'Bronze, brushed polished face', 'Bronzo'],
  'HYPER BRONZE': ['Hyper Bronze', 'Hyper Bronze', 'Hyper Bronze', 'Hyper Bronze', 'Bronzo'],
  'PLATINUM BRONZE': ['Platinum Bronze', 'Platinum Bronze', 'Platinum Bronze', 'Platinum Bronze', 'Bronzo'],
  'ANODIZED BRONZE': ['Bronzo anodizzato', 'Bronze eloxiert', 'Bronze anodisé', 'Anodised bronze', 'Bronzo'],
  'DARK ANODIZED BRONZE': ['Bronzo scuro anodizzato', 'Dunkelbronze eloxiert', 'Bronze foncé anodisé', 'Dark anodised bronze', 'Bronzo'],
  'QUARTZ BRONZE': ['Quartz Bronze', 'Quartz Bronze', 'Quartz Bronze', 'Quartz Bronze', 'Bronzo'],
  'GOLD': ['Oro', 'Gold', 'Or', 'Gold', 'Oro'],
  'GOLDEN': ['Oro', 'Gold', 'Or', 'Gold', 'Oro'],
  'GLOSS GOLD': ['Oro lucido', 'Gold glänzend', 'Or brillant', 'Gloss gold', 'Oro'],
  'MATT GOLD': ['Oro opaco', 'Gold matt', 'Or mat', 'Matt gold', 'Oro'],
  'GUN METAL': ['Gunmetal', 'Gunmetal', 'Gunmetal', 'Gunmetal', 'Gunmetal'],
  'GUNMETAL': ['Gunmetal', 'Gunmetal', 'Gunmetal', 'Gunmetal', 'Gunmetal'],
  'GLOSS GUNMETAL': ['Gunmetal lucido', 'Gunmetal glänzend', 'Gunmetal brillant', 'Gloss gunmetal', 'Gunmetal'],
  'MATT GUNMETAL': ['Gunmetal opaco', 'Gunmetal matt', 'Gunmetal mat', 'Matt gunmetal', 'Gunmetal'],
  'SATIN GUNMETAL': ['Gunmetal satinato', 'Gunmetal satiniert', 'Gunmetal satiné', 'Satin gunmetal', 'Gunmetal'],
  'LIGHT GUNMETAL': ['Gunmetal chiaro', 'Gunmetal hell', 'Gunmetal clair', 'Light gunmetal', 'Gunmetal'],
  'GUNMETAL POLISHED FACE': ['Gunmetal, frontale lucidato', 'Gunmetal, Front poliert', 'Gunmetal, face polie', 'Gunmetal, polished face', 'Gunmetal'],
  'GLOSS GUNMETAL POLISHED FACE': ['Gunmetal lucido, frontale lucidato', 'Gunmetal glänzend, Front poliert', 'Gunmetal brillant, face polie', 'Gloss gunmetal, polished face', 'Gunmetal'],
  'TITANIUM': ['Titanio', 'Titan', 'Titane', 'Titanium', 'Titanio'],
  'GLOSS TITANIUM': ['Titanio lucido', 'Titan glänzend', 'Titane brillant', 'Gloss titanium', 'Titanio'],
  'BRUSHED TITANIUM': ['Titanio spazzolato', 'Titan gebürstet', 'Titane brossé', 'Brushed titanium', 'Titanio'],
  'TITANIUM BRUSHED': ['Titanio spazzolato', 'Titan gebürstet', 'Titane brossé', 'Brushed titanium', 'Titanio'],
  'HAND BRUSHED TITANIUM': ['Titanio spazzolato a mano', 'Titan handgebürstet', 'Titane brossé à la main', 'Hand brushed titanium', 'Titanio'],
  'HYPER TITANIUM': ['Hyper Titanium', 'Hyper Titanium', 'Hyper Titanium', 'Hyper Titanium', 'Titanio'],
  'WHITE': ['Bianco', 'Weiss', 'Blanc', 'White', 'Bianco'],
  'GLOSS WHITE': ['Bianco lucido', 'Weiss glänzend', 'Blanc brillant', 'Gloss white', 'Bianco'],
  'MATT WHITE': ['Bianco opaco', 'Weiss matt', 'Blanc mat', 'Matt white', 'Bianco'],
  'HYPER GRAY': ['Hyper Gray', 'Hyper Gray', 'Hyper Gray', 'Hyper Gray', 'Grigio'],
  'SMOKE': ['Smoke', 'Smoke', 'Smoke', 'Smoke', 'Grigio'],
  'CARBON GRAPHITE': ['Grafite carbon', 'Carbon-Graphit', 'Graphite carbone', 'Carbon graphite', 'Antracite'],
  'MATT GRAPHITE': ['Grafite opaco', 'Graphit matt', 'Graphite mat', 'Matt graphite', 'Antracite'],
  'CHROME': ['Cromato', 'Chrom', 'Chromé', 'Chrome', 'Cromato'],
  'BLUE': ['Blu', 'Blau', 'Bleu', 'Blue', 'Blu'],
  'CANDY BLUE': ['Blu candy', 'Candy-Blau', 'Bleu candy', 'Candy blue', 'Blu'],
  'HYPER BLUE': ['Hyper Blue', 'Hyper Blue', 'Hyper Blue', 'Hyper Blue', 'Blu'],
  'RED': ['Rosso', 'Rot', 'Rouge', 'Red', 'Rosso'],
  'CANDY RED': ['Rosso candy', 'Candy-Rot', 'Rouge candy', 'Candy red', 'Rosso'],
  'PLATINUM RED': ['Platinum Red', 'Platinum Red', 'Platinum Red', 'Platinum Red', 'Rosso'],
  'MAGIC PURPLE': ['Magic Purple', 'Magic Purple', 'Magic Purple', 'Magic Purple', 'Viola'],
  'PURPLE': ['Viola', 'Violett', 'Violet', 'Purple', 'Viola'],
  'GREEN': ['Verde', 'Grün', 'Vert', 'Green', null],
  'GREY': ['Grigio', 'Grau', 'Gris', 'Grey', 'Grigio'],
  'GRAY': ['Grigio', 'Grau', 'Gris', 'Grey', 'Grigio'],
  'DARK GREY': ['Grigio scuro', 'Dunkelgrau', 'Gris foncé', 'Dark grey', 'Grigio'],
  'LIGHT GREY': ['Grigio chiaro', 'Hellgrau', 'Gris clair', 'Light grey', 'Grigio'],
  'YELLOW': ['Giallo', 'Gelb', 'Jaune', 'Yellow', null],
  'BURGUNDY': ['Bordeaux', 'Bordeaux', 'Bordeaux', 'Burgundy', null],
  'NEO': ['Neochrome', 'Neochrome', 'Neochrome', 'Neochrome', null],
  'NEOCHROME': ['Neochrome', 'Neochrome', 'Neochrome', 'Neochrome', null],
  'CUSTOM FINISH': ['Personalizzabile', 'Individuell lackierbar', 'Personnalisable', 'Customisable', null],
  'CUSTOM COLOUR': ['Colore personalizzabile', 'Wunschfarbe', 'Couleur personnalisable', 'Custom colour', null],
  'ENQUIRE - POA': ['Su ordinazione', 'Auf Bestellung', 'Sur commande', 'Made-to-order', null]
};
const COL_RE = [[/BLACK/, 'Nero'], [/SILVER/, 'Argento'], [/BRONZE/, 'Bronzo'], [/GOLD/, 'Oro'], [/TITAN/, 'Titanio'],
  [/GUN ?METAL/, 'Gunmetal'], [/WHITE/, 'Bianco'], [/GR[AE]Y|SMOKE/, 'Grigio'], [/BLUE/, 'Blu'], [/RED/, 'Rosso'], [/CHROME/, 'Cromato']];
/** refusi dei listini → nome corretto */
const FIN_ALIAS = { 'MATT BL': 'MATT BLACK', 'MATT BRONZ': 'MATT BRONZE', 'CARBON GRAPHIT': 'CARBON GRAPHITE', 'DARK ANODIZE BRONZE': 'DARK ANODIZED BRONZE', 'DARK ANODIZED': 'DARK ANODIZED BRONZE', 'GUN METAL': 'GUNMETAL' };
/** chiave normalizzata di una finitura inglese ("Matt Gun Metal" → "MATT GUNMETAL") */
const chiaveFinitura = nome => {
  const k = bis(nome).toUpperCase().replace(/\s+/g, ' ').replace(/\bGUN METAL\b/g, 'GUNMETAL').replace(/\bGLOSSY\b/g, 'GLOSS').replace(/\s*\+\s*/g, '+').replace(/\bW\/(?=\S)/g, 'W/ ')
    // stessa finitura scritta in due modi: "Silver w/ Machined Face" = "Silver Machined Face",
    // "Machined Silver" = "Silver Machined"
    .replace(/ W\/ MACHINED FACE$/, ' MACHINED FACE').replace(/^MACHINED (?!FACE$|LIP$)(.+)$/, '$1 MACHINED');
  return FIN_ALIAS[k] || k;
};
/** finiture composte: base + lavorazione ("Gloss Black w/ Machined Lip" → "Nero lucido, bordo diamantato") */
const FIN_PARTI = [
  [/^(.+?) W\/ MACHINED LIP\+SILVER RIVETS$/, { it: ', bordo diamantato e rivetti argento', de: ', Felgenhorn glanzgedreht, silberne Nieten', fr: ', lèvre diamantée et rivets argent', en: ', machined lip and silver rivets' }],
  [/^(.+?) W\/ MACHINED LIP$/, { it: ', bordo diamantato', de: ', Felgenhorn glanzgedreht', fr: ', lèvre diamantée', en: ', machined lip' }],
  [/^(.+?) W\/ BRONZE LIP$/, { it: ', bordo bronzo', de: ', Felgenhorn Bronze', fr: ', lèvre bronze', en: ', bronze lip' }],
  [/^(.+?) W\/ TINTED FACE$/, { it: ', frontale fumé', de: ', Front getönt', fr: ', face teintée', en: ', tinted face' }],
  [/^(.+?) (?:W\/ )?MACHINED FACE$/, { it: ', frontale diamantato', de: ', Front glanzgedreht', fr: ', face diamantée', en: ', machined face' }],
  [/^(.+?) BRUSHED FACE$/, { it: ', frontale spazzolato', de: ', Front gebürstet', fr: ', face brossée', en: ', brushed face' }],
  [/^(.+?) MACHINED$/, { it: ' diamantato', de: ', glanzgedreht', fr: ' diamanté', en: ' machined' }],
  [/^MACHINED (.+)$/, { it: ' diamantato', de: ', glanzgedreht', fr: ' diamanté', en: ' machined' }],
  [/^(.+?) BRUSHED$/, { it: ' spazzolato', de: ' gebürstet', fr: ' brossé', en: ' brushed' }]
];
function finituraNota(k) {
  const t = FIN_EN[k];
  if (t) return { it: t[0], de: t[1], fr: t[2], en: t[3], colore: t[4] };
  for (const [re, suff] of FIN_PARTI) {
    const m = k.match(re);
    const base = m && finituraNota(m[1]);
    if (base) return { it: base.it + suff.it, de: base.de + suff.de, fr: base.fr + suff.fr, en: base.en + suff.en, colore: base.colore };
  }
  return null;
}
/** { it, de, fr, en, colore } di una finitura scritta in inglese. */
function finituraEn(nome, chi, avvisaSeIgnota = true) {
  const k = chiaveFinitura(nome);
  if (!k) return null;
  const t = finituraNota(k);
  if (t) return t;
  if (avvisaSeIgnota) avvisa(chi, `finitura "${bis(nome)}" senza traduzione in tabella: lasciata com'è in tutte le lingue`);
  return { ...stesso(bis(nome)), colore: (COL_RE.find(([re]) => re.test(k)) || [])[1] || null };
}

/** "5X114" → "5x114.3"; null se non è una foratura. */
function pcdNorm(s) {
  const m = bis(s).match(/^(\d+)\s*[xX×]\s*(\d+(?:[.,]\d+)?)$/);
  if (!m) return null;
  let d = m[2].replace(',', '.');
  if (d === '114') d = '114.3';
  if (d === '139') d = '139.7';
  return `${m[1]}x${d}`;
}
const cmpPcd = (a, b) => { const [ha, da] = a.split('x').map(Number), [hb, db] = b.split('x').map(Number); return ha - hb || da - db; };
function listaPcd(s, chi) {
  const out = new Set();
  for (const x of bis(s).split(/[,;]/).map(t => t.trim()).filter(Boolean)) {
    const p = pcdNorm(x);
    if (p) out.add(p); else avvisa(chi, `foratura "${x}" non riconosciuta → ignorata`);
  }
  return [...out].sort(cmpPcd);
}
const pcdTesto = lista => lista.map(p => p.replace('x', '×')).join(', ');
/** ET da un elenco di valori: numero, intervallo "20–51" (valori consecutivi) o elenco. */
function etDa(valori) {
  const v = [...new Set(valori.filter(n => n != null))].sort((a, b) => a - b);
  if (!v.length) return null;
  if (v.length === 1) return v[0];
  return v.every((x, i) => i === 0 || x - v[i - 1] === 1) ? `${v[0]}–${v.at(-1)}` : v.join(', ');
}

const SCELTA = {
  it: n => `${n} forature a scelta`, de: n => `${n} Lochkreise nach Wahl`,
  fr: n => `${n} entraxes au choix`, en: n => `${n} bolt patterns to choose from`
};
/** poche forature tra cui scegliere: le elenco ("5×130/132/139.7/160 a scelta") */
const SCELTA_ELENCO = { it: s => `${s} a scelta`, de: s => `${s} nach Wahl`, fr: s => `${s} au choix`, en: s => `choice of ${s}` };
/** etichetta di una misura in quattro lingue.
 *  daForare=true: le forature sono alternative (il cerchio si fora su ordinazione);
 *  daForare=false con più forature: cerchio già forato per tutte (es. 4×100/108). */
function etichettaCerchio(a, nPcd, extra = null, daForare = nPcd > 1) {
  const scelta = daForare && nPcd > 1;
  const base = scelta
    ? `${fmt(a.larghezza)}×${fmt(a.diametro)}"` + (a.et != null && a.et !== '' ? ` · ET${a.et}` : '')
    : etichettaMisura(a);
  const elenco = scelta && nPcd <= 6 ? pcdBreve(a.foratura) : null;
  return per4(l => [base, scelta ? (elenco ? SCELTA_ELENCO[l](elenco) : SCELTA[l](nPcd)) : null, a.profilo || null, extra ? extra[l] : null].filter(Boolean).join(' · '));
}
/** traduzioni di una variante (solo dove il testo cambia rispetto all'italiano) */
function trVariante(label4, attr4 = {}) {
  const out = {};
  for (const l of ALTRE) {
    const t = {};
    if (label4 && label4[l] && label4[l] !== label4.it) t.label = label4[l];
    const a = {};
    for (const [k, v] of Object.entries(attr4)) if (v && v[l] && v[l] !== v.it) a[k] = v[l];
    if (Object.keys(a).length) t.attributes = a;
    if (Object.keys(t).length) out[l] = t;
  }
  return out;
}
/** dati che possono distinguere due varianti con la stessa etichetta (in ordine di preferenza) */
const DISTINGUI = [
  ['foro_centrale', x => stesso(`CB ${x}`)],
  ['carico', x => ({ it: `carico ${x} kg`, de: `Traglast ${x} kg`, fr: `charge ${x} kg`, en: `load ${x} kg` })],
  ['peso', x => ({ it: `peso ${x} kg`, de: `Gewicht ${x} kg`, fr: `poids ${x} kg`, en: `weight ${x} kg` })],
  ['profilo', x => stesso(String(x))]
];
/** aggiunge in coda all'etichetta di una variante un testo nelle quattro lingue */
function aggiungiEtichetta(v, suff) {
  const base = { it: v.label, ...Object.fromEntries(ALTRE.map(l => [l, v.translations?.[l]?.label || v.label])) };
  v.label = `${base.it} · ${suff.it}`;
  for (const l of ALTRE) {
    const t = `${base[l]} · ${suff[l]}`;
    if (t !== v.label) { v.translations = v.translations || {}; (v.translations[l] = v.translations[l] || {}).label = t; }
  }
}
/** stessa etichetta su più codici dello stesso prodotto → aggiungo il dato che li distingue, altrimenti il codice.
 *  v.distingui (facoltativo, non salvato): { chiave: { it, de, fr, en } } con i dati da provare per primi */
function etichetteUniche(varianti) {
  const gruppi = new Map();
  for (const v of varianti) { if (!gruppi.has(v.label)) gruppi.set(v.label, []); gruppi.get(v.label).push(v); }
  for (const vs of gruppi.values()) {
    if (vs.length < 2) continue;
    const diversi = get => vs.every(v => get(v) != null) && new Set(vs.map(v => JSON.stringify(get(v)))).size === vs.length;
    const kd = Object.keys(vs[0].distingui || {}).find(k => diversi(v => v.distingui?.[k]));
    const d = kd ? null : DISTINGUI.find(([k]) => diversi(v => v.attributes?.[k]));
    for (const v of vs) aggiungiEtichetta(v, kd ? v.distingui[kd] : d ? d[1](v.attributes[d[0]]) : stesso(v.sku));
  }
  for (const v of varianti) delete v.distingui;
  return varianti;
}
function ordinaCerchi(vs) {
  const n = x => { const f = parseFloat(String(x ?? '')); return Number.isFinite(f) ? f : 0; };
  return vs.sort((a, b) => n(a.attributes.diametro) - n(b.attributes.diametro) || n(a.attributes.larghezza) - n(b.attributes.larghezza)
    || String(a.attributes.foratura || '').localeCompare(String(b.attributes.foratura || ''), 'en', { numeric: true })
    || n(a.attributes.et) - n(b.attributes.et) || a.sku.localeCompare(b.sku))
    .map((v, i) => ({ ...v, sort_order: i }));
}
/** aggiunge una frase alla descrizione breve (e SEO) in tutte le lingue */
function aggiungiFrase(p, frase) {
  if (!frase) return;
  p.short_description = accorcia(`${p.short_description} ${frase.it}`.trim(), 500);
  p.seo_description = accorcia(p.short_description, 320);
  for (const l of ALTRE) {
    const t = p.translations[l] || (p.translations[l] = {});
    t.short_description = accorcia(`${t.short_description || ''} ${frase[l]}`.trim(), 500);
    t.seo_description = accorcia(t.short_description, 320);
  }
}
/** prodotto semplice (accessori, ricambi, abbigliamento) */
function prodottoSemplice({ key, category, brand, nome, breve, descr = null, cat, varianti, currency = 'EUR', source, sku, specs = [], badge = null }) {
  const sp = specsIn(specs);
  return {
    import_key: key, category, brand,
    name: accorcia(nome.it, 200), slug: slugify(nome.it), sku: (sku || slugify(nome.it)).toUpperCase().slice(0, 70),
    short_description: accorcia(breve.it, 500), description: descr?.it || '', attributes: {}, specs: sp.it,
    seo_title: titoloSeo(nome.it, cat.it), seo_description: accorcia(breve.it, 320),
    translations: tradotto({
      name: per4(l => accorcia(nome[l], 200)), short_description: per4(l => accorcia(breve[l], 500)),
      description: descr ? per4(l => descr[l]) : null,
      seo_title: per4(l => titoloSeo(nome[l], cat[l])), seo_description: per4(l => accorcia(breve[l], 320)),
      specs: sp
    }),
    currency, price_visible: varianti.some(v => v.price != null), availability: 'on_order', badge, source,
    varianti: varianti.map((v, i) => ({ sort_order: i, availability: 'on_order', supplier_ref: null, translations: {}, ...v }))
  };
}
/** legge un listino: xlsx (anche se si chiama .csv) oppure CSV in UTF-8 o Windows-1250 */
function leggiRighe(file, sep = ';') {
  const buf = fs.readFileSync(file);
  if (buf[0] === 0x50 && buf[1] === 0x4b) {
    return readXlsxObjects(file).map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [String(k).trim(), v == null ? '' : String(v).trim()])));
  }
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch { text = new TextDecoder('windows-1250').decode(buf); console.log(`  ! ${path.basename(file)}: non è in UTF-8, letto come Windows-1250`); }
  return parseCsv(text, sep);
}

const CAT_TXT = {
  cerchi: { it: 'Cerchi in lega', de: 'Leichtmetallfelgen', fr: 'Jantes en alliage', en: 'Alloy wheels' },
  acc: { it: 'Accessori per cerchi', de: 'Felgenzubehör', fr: 'Accessoires de jantes', en: 'Wheel accessories' },
  gadget: { it: 'Abbigliamento e gadget', de: 'Bekleidung & Merchandise', fr: 'Vêtements et goodies', en: 'Apparel & merchandise' },
  ricambi: { it: 'Ricambi per assetti', de: 'Fahrwerksteile', fr: 'Pièces de suspension', en: 'Suspension parts' },
  ammo: { it: 'Ammortizzatori', de: 'Stossdämpfer', fr: 'Amortisseurs', en: 'Shock absorbers' }
};
const DA_FORARE = {
  it: 'Foratura ed ET si realizzano su ordinazione: indica i valori desiderati nel messaggio della richiesta.',
  de: 'Lochkreis und ET werden auf Bestellung gefertigt: Geben Sie die gewünschten Werte in der Nachricht Ihrer Anfrage an.',
  fr: "L'entraxe et l'ET sont réalisés sur commande : indiquez les valeurs souhaitées dans le message de votre demande.",
  en: 'Bolt pattern and ET are machined to order: state the values you need in the message of your request.'
};
const SOLO_FONDO = {
  it: "Fornito con sola mano di fondo: la verniciatura definitiva si sceglie al momento dell'ordine.",
  de: 'Nur grundiert geliefert: Die endgültige Lackierung wählen Sie bei der Bestellung.',
  fr: "Livrée avec une simple couche d'apprêt : la finition définitive se choisit à la commande.",
  en: 'Supplied in primer only: the final finish is chosen when ordering.'
};
const COLORE_A_RICHIESTA = {
  it: "Colore e finitura si scelgono al momento dell'ordine.",
  de: 'Farbe und Oberfläche wählen Sie bei der Bestellung.',
  fr: 'La couleur et la finition se choisissent à la commande.',
  en: 'Colour and finish are chosen when ordering.'
};
const TECNO_EN = {
  FLOWFORM: { it: 'Flow Forming', de: 'Flow Forming', fr: 'Flow Forming', en: 'Flow forming' },
  CAST: { it: 'Fusione', de: 'Gegossen', fr: 'Coulé', en: 'Cast' },
  FORGED: { it: 'Forgiato', de: 'Geschmiedet', fr: 'Forgé', en: 'Forged' }
};
const NOTA = {
  esposizione: { it: 'Solo esposizione', de: 'Nur für Ausstellung', fr: 'Exposition uniquement', en: 'Showroom only' },
  verniciato: { it: 'Verniciato su ordinazione senza sovrapprezzo (alcuni giorni)', de: 'Auf Bestellung lackiert, ohne Aufpreis (einige Tage)', fr: 'Peinte sur commande sans supplément (quelques jours)', en: 'Painted to order at no extra charge (a few days)' }
};
const misuraTesto = s => s.replace(/(\d+)[xX](\d+(?:,\d+)?)/g, (m, a, b) => `${a}×${b.replace(',', '.')}`);
/** note di una misura dal campo "description" di wheeltrade (in quattro lingue) */
function notaCerchio(d, chi) {
  const t = bis(d).replace(/<br\s*\/?>/gi, '\n');
  if (!t || /^Product created from BLANK wheel\.?$/i.test(t) || /primer paint/i.test(t)) return null;
  let m;
  if (/useless PCD|only in showroom/i.test(t)) return NOTA.esposizione;
  if (/Product created from Custom Finish wheel/i.test(t)) return NOTA.verniciato;
  if ((m = t.match(/shouldn't be combined with ([^.\n]+?)\.?\s*(\n|$)/i))) {
    const x = misuraTesto(m[1]).replace(/\s+and\s+/i, ', ');
    return { it: `Non abbinare a ${x}`, de: `Nicht mit ${x} kombinieren`, fr: `Ne pas combiner avec ${x}`, en: `Do not combine with ${x}` };
  }
  if ((m = t.match(/For et(\d+) check car hub length - max: ([\d,.]+)\s*mm/i))) {
    const mm = m[2].replace(',', '.');
    return { it: `Con ET${m[1]} verifica la lunghezza del mozzo (max ${mm} mm)`, de: `Bei ET${m[1]} Nabenlänge prüfen (max. ${mm} mm)`, fr: `Avec ET${m[1]}, vérifier la longueur du moyeu (max. ${mm} mm)`, en: `With ET${m[1]} check the hub length (max ${mm} mm)` };
  }
  if ((m = t.match(/drilled from (\S+) to (\S+) and ET can be modify till (\d+)/i))) {
    const [a, b] = [misuraTesto(m[1]), misuraTesto(m[2])];
    return { it: `Forabile da ${a} a ${b}, ET fino a ${m[3]}`, de: `Bohrbar von ${a} bis ${b}, ET bis ${m[3]}`, fr: `Perçage de ${a} à ${b}, ET jusqu'à ${m[3]}`, en: `Can be drilled from ${a} to ${b}, ET up to ${m[3]}` };
  }
  if (/^SUPER LIGHT/i.test(t)) return null;
  avvisa(chi, `nota del listino non tradotta (ignorata): "${t.slice(0, 90)}"`);
  return null;
}
/** frasi descrittive dei JRX4 forabili (costi di personalizzazione) */
function costiPersonalizzazione(d) {
  const t = bis(d);
  const m = t.match(/Custom Drilling Cost (\d+) euro per wheel/i);
  if (!m) return null;
  const cap = (t.match(/Dedicated cap only for ([^.<]+)/i) || [])[1];
  const capT = cap ? misuraTesto(cap.trim()).replace(/\s*-\s*/, ' – ') : null;
  return {
    it: `Foratura, ET e foro centrale personalizzati: ${m[1]} € per cerchio ciascuno.${capT ? ` Coprimozzo dedicato solo per ${capT}.` : ''}`,
    de: `Individueller Lochkreis, ET und Mittenloch: je ${m[1]} € pro Felge.${capT ? ` Passender Nabendeckel nur für ${capT}.` : ''}`,
    fr: `Entraxe, ET et alésage personnalisés : ${m[1]} € par jante chacun.${capT ? ` Cache-moyeu dédié uniquement pour ${capT}.` : ''}`,
    en: `Custom bolt pattern, ET and centre bore: €${m[1]} per wheel each.${capT ? ` Dedicated centre cap only for ${capT}.` : ''}`
  };
}

/* ============================================================
   WHEELTRADE (JR Wheels, Concaver, Klutch, Vesser) — prezzi consigliati EUR
   ============================================================ */
const LATO = { left: { it: 'sinistro', de: 'links', fr: 'gauche', en: 'left' }, right: { it: 'destro', de: 'rechts', fr: 'droite', en: 'right' } };
const marcaWT = r => bis(r.brand) || (/\bJR\b|JR-Wheels|Japan Racing/i.test(r.name) ? 'JR Wheels' : '');

/** data e ora nel nome del file ("…_11-03-2026_21_05_27…") per leggere i listini dal più vecchio al più recente */
const dataNelNome = f => { const m = path.basename(f).match(/(\d\d)-(\d\d)-(\d{4})_(\d\d)_(\d\d)_(\d\d)/); return m ? `${m[3]}${m[2]}${m[1]}${m[4]}${m[5]}${m[6]}` : ''; };

function leggiWheeltrade(fileList) {
  fileList = [...fileList].sort((a, b) => dataNelNome(a).localeCompare(dataNelNome(b)));
  const visti = new Map();
  const perCodice = new Map();
  let unite = 0;
  const CAMPI = ['brand', 'name', 'model', 'suggested_retail_price', 'your_net_price', 'size', 'width', 'pcd', 'et', 'colour', 'center_bore'];
  for (const f of fileList) {
    const h = md5(f);
    if (visti.has(h)) { console.log(`  = ${path.basename(f)}: identico a ${path.basename(visti.get(h))}, saltato`); continue; }
    visti.set(h, f);
    const righe = leggiRighe(f);
    let n = 0, nuovi = 0;
    for (const r of righe) {
      const code = bis(r.part_number);
      if (!code) continue;
      n++;
      const val = (x, k) => k === 'pcd' ? listaPcd(x.pcd, code).join(', ') : bis(x[k]);
      const firma = JSON.stringify(CAMPI.map(k => val(r, k)));
      const e = perCodice.get(code);
      if (!e) { perCodice.set(code, { r, firma, file: f }); nuovi++; continue; }
      if (e.firma === firma) { unite++; continue; }
      // stesso codice con dati diversi: vale il listino più recente (o l'ultima riga dello stesso file)
      perCodice.set(code, { r, firma, file: f, primo: e.primo || e.r });
    }
    console.log(`  · ${path.basename(f)}: ${n} righe, ${nuovi} codici nuovi`);
  }
  console.log(`  righe identiche già viste in altri file (unite): ${unite}`);
  for (const [code, e] of perCodice) if (e.primo) {
    const val = (x, k) => k === 'pcd' ? listaPcd(x.pcd, code).join(', ') : bis(x[k]);
    const diff = CAMPI.filter(k => val(e.primo, k) !== val(e.r, k)).map(k => `${k}: ${val(e.primo, k) || '—'} → ${val(e.r, k) || '—'}`).join('; ');
    avvisa(code, `ripetuto con dati diversi (${diff}) → tenuta l'ultima versione (${path.basename(e.file)}), nessun doppione`);
  }
  const source = f => ({ supplier: 'Wheeltrade', files: [...visti.values()].map(x => path.basename(x)), imported_at: new Date().toISOString(), price: 'suggested_retail_price EUR', ...f });

  const ruote = [], set = [], esposizione = [], acc = [];
  for (const { r } of perCodice.values()) {
    if (!marcaWT(r)) avvisa(r.part_number, 'marca mancante nel listino');
    const m = bis(r.model);
    if (m === 'Complete Sets') set.push(r);
    else if (m === 'Showroom') esposizione.push(r);
    else if (num(r.size) != null) ruote.push(r);
    else acc.push(r);
  }
  const out = [];

  // --- cerchi: un prodotto per marca + modello + finitura ---
  // la colonna "colour" è generica ("Black" per opaco, lucido, con bordo diamantato…):
  // la finitura esatta è in coda al nome, dopo misura, ET, foratura e "BLANK"
  const finituraWT = r => {
    const n = bis(r.name);
    const tok = [...n.matchAll(/\bET-?\d+(?:-\d+)?\b|\b\d+x[\d.,]+(?:\/[\d.,]+)*|\b\d+H\b|\bBLANK\b/gi)].at(-1);
    const coda = tok ? n.slice(tok.index + tok[0].length).trim() : '';
    return coda || bis(r.colour);
  };
  const gruppi = new Map();
  for (const r of ruote) {
    const col = finituraWT(r);
    const k = `${marcaWT(r)}|${bis(r.model)}|${chiaveFinitura(col)}`.toLowerCase();
    if (!gruppi.has(k)) gruppi.set(k, { brand: marcaWT(r), model: bis(r.model), col, righe: [] });
    gruppi.get(k).righe.push(r);
  }
  // stesso cerchio con due codici (tutti i dati identici tranne codice, EAN, giacenza, foto):
  // una sola variante, il primo codice in ordine alfabetico, gli altri nel riferimento fornitore
  const IGNORA = new Set(['part_number', 'ean', 'stock', 'next_delivery', 'release_date', 'photo', 'photo1', 'photo2', 'photo3', 'photo4', 'photo5', 'link_3d', 'youtube_link', 'cn_code', 'certificate_download']);
  let codiciUniti = 0;
  for (const g of gruppi.values()) {
    const unici = new Map();
    for (const r of [...g.righe].sort((a, b) => bis(a.part_number).localeCompare(bis(b.part_number)))) {
      const firma = JSON.stringify(Object.keys(r).filter(k => !IGNORA.has(k)).sort().map(k => [k, bis(r[k])]));
      if (!unici.has(firma)) unici.set(firma, { r, altri: [] });
      else { unici.get(firma).altri.push(r); codiciUniti++; }
    }
    g.righe = [...unici.values()].map(({ r, altri }) => (altri.length ? { ...r, __altri: altri } : r));
  }
  if (codiciUniti) console.log(`  stesso cerchio con due codici (dati identici): ${codiciUniti} codici uniti a una sola variante`);
  const ORIGINE = {
    grezzo: { it: 'forato da cerchio grezzo', de: 'aus Rohling gebohrt', fr: 'percée à partir d’une jante brute', en: 'drilled from a blank' },
    fabbrica: { it: 'foratura di fabbrica', de: 'ab Werk gebohrt', fr: 'perçage d’usine', en: 'factory drilled' }
  };
  const TUV = {
    si: { it: 'con certificato TÜV', de: 'mit TÜV-Gutachten', fr: 'avec certificat TÜV', en: 'with TÜV certificate' },
    no: { it: 'senza certificato TÜV', de: 'ohne TÜV-Gutachten', fr: 'sans certificat TÜV', en: 'without TÜV certificate' }
  };

  for (const g of gruppi.values()) {
    const fin = finituraEn(g.col, `${g.brand} ${g.model}`) || { ...stesso(''), colore: null };
    let suOrdinazione = false, fondo = false, costi = null, direzionale = false;
    const tec = new Set();
    const varianti = g.righe.map(r => {
      const code = bis(r.part_number);
      const pcds = listaPcd(r.pcd, code);
      const cbs = [...new Set(bis(r.center_bore).split(',').map(num).filter(n => n != null))].sort((a, b) => a - b);
      const peso = (bis(r.description).match(/SUPER LIGHT:\s*\+\/-\s*([\d.,]+)\s*kg/i) || [])[1];
      const a = {
        diametro: num(r.size), larghezza: num(r.width), foratura: pcds.join(', '),
        et: etDa(bis(r.et).split(',').map(num)),
        foro_centrale: cbs.length > 1 ? cbs.map(fmt).join(', ') : cbs[0] ?? null,
        peso: peso ? num(peso) : null, carico: num(r.max_load) || null, profilo: bis(r.concave_profile) || null
      };
      for (const k of Object.keys(a)) if (a[k] == null || a[k] === '') delete a[k];
      // BLANK = da forare (le forature sono alternative); "4x100/108" nel nome = già forato per entrambe
      const daForare = /\bBLANK\b/i.test(r.name);
      if (daForare) suOrdinazione = true;
      if (/primer paint/i.test(r.description)) fondo = true;
      costi = costi || costiPersonalizzazione(r.description);
      if (bis(r.production_method)) tec.add(bis(r.production_method).toUpperCase());
      const nota = notaCerchio(r.description, code);
      if (nota) a.nota = nota.it;
      const lato = LATO[(bis(r.name).match(/\b(Left|Right)\b/i) || [])[1]?.toLowerCase()];
      if (lato) direzionale = true;
      const lab = etichettaCerchio(a, pcds.length, nota && lato ? per4(l => `${nota[l]} · ${lato[l]}`) : nota || lato, daForare);
      const altri = (r.__altri || []).map(x => [bis(x.part_number), bis(x.ean)].filter(Boolean).join(' '));
      return {
        sku: code, label: lab.it, attributes: a, translations: trVariante(lab, nota ? { nota } : {}),
        price: num(r.suggested_retail_price) || null, cost_price: num(r.your_net_price) || null,
        availability: 'on_order', supplier_ref: [bis(r.ean), ...altri].filter(Boolean).join(' / ') || null,
        tec: bis(r.production_method).toUpperCase(),
        // dati per distinguere due codici della stessa misura (solo se servono, non salvati)
        distingui: {
          origine: daForare ? null : /Product created from BLANK wheel/i.test(r.description) ? ORIGINE.grezzo : ORIGINE.fabbrica,
          tecnologia: TECNO_EN[bis(r.production_method).toUpperCase()] || null,
          tuv: /TUV/i.test(bis(r.certificate)) ? TUV.si : TUV.no
        }
      };
    });
    const tecT = [...tec].filter(t => TECNO_EN[t]);
    // modello prodotto con tecnologie diverse secondo la misura: la indico su ogni misura
    for (const v of varianti) { if (tecT.length > 1 && TECNO_EN[v.tec]) aggiungiEtichetta(v, TECNO_EN[v.tec]); delete v.tec; }
    const tecnologia = !tecT.length ? null : tecT.length === 1 ? TECNO_EN[tecT[0]]
      : per4(l => `${tecT.map(t => TECNO_EN[t][l]).join(' / ')} ${{ it: '(secondo la misura)', de: '(je nach Grösse)', fr: '(selon la taille)', en: '(depending on size)' }[l]}`);
    const foto = [...new Set(g.righe.flatMap(r => ['photo', 'photo1', 'photo2', 'photo3', 'photo4', 'photo5'].map(k => bis(r[k]))).filter(u => /^https?:\/\//.test(u)))].slice(0, 6);
    const p = prodottoCerchio({
      key: `wt:${slugify(g.brand)}:${slugify(g.model)}:${slugify(chiaveFinitura(g.col))}`, brand: g.brand, model: g.model,
      finIt: fin.it, finTr: { de: fin.de, fr: fin.fr, en: fin.en }, colore: fin.colore,
      varianti: ordinaCerchi(etichetteUniche(varianti)), currency: 'EUR', priceVisible: varianti.some(v => v.price != null),
      source: source({ foto }), skuBase: slugify(`${g.brand} ${g.model} ${chiaveFinitura(g.col)}`),
      specs: [spec('tecnologia', tecnologia)]
    });
    if (fondo) aggiungiFrase(p, SOLO_FONDO);
    if (direzionale) aggiungiFrase(p, { it: 'Cerchio direzionale: ogni misura esiste in versione sinistra e destra.', de: 'Laufrichtungsgebundene Felge: jede Grösse gibt es für links und rechts.', fr: 'Jante directionnelle : chaque taille existe en version gauche et droite.', en: 'Directional wheel: every size comes in a left and a right version.' });
    if (suOrdinazione) aggiungiFrase(p, DA_FORARE);
    if (costi) p.description = costi.it, p.translations = Object.fromEntries(Object.entries(p.translations).map(([l, t]) => [l, { ...t, description: costi[l] }]));
    out.push(p);
  }

  // --- set completi pronti: un prodotto per set ---
  const FRASI_SET = [
    [/tire mounting marks/i, { it: 'I cerchi presentano segni di montaggio degli pneumatici.', de: 'Die Felgen weisen Montagespuren von Reifen auf.', fr: 'Les jantes présentent des traces de montage de pneus.', en: 'The wheels have tyre mounting marks.' }],
    [/had tires fitted but were not used/i, { it: 'Gli pneumatici sono stati montati, ma i cerchi non sono mai stati usati.', de: 'Reifen waren montiert, die Felgen wurden aber nie gefahren.', fr: "Des pneus ont été montés, mais les jantes n'ont jamais roulé.", en: 'Tyres were fitted, but the wheels were never used.' }],
    [/custom painted/i, { it: 'Verniciatura personalizzata del produttore.', de: 'Individuelle Lackierung des Herstellers.', fr: 'Peinture personnalisée du fabricant.', en: 'Custom painted by the manufacturer.' }],
    [/Deep Concavity/i, { it: 'Versione Deep Concavity.', de: 'Deep-Concavity-Version.', fr: 'Version Deep Concavity.', en: 'Deep Concavity version.' }],
    [/never used, without defects/i, { it: 'Nuovi, mai usati, senza difetti.', de: 'Neu, nie benutzt, ohne Mängel.', fr: 'Neuves, jamais utilisées, sans défaut.', en: 'New, never used, without defects.' }]
  ];
  // due set con codice diverso ma dati identici (stessi cerchi, prezzo, descrizione) sono
  // due lotti uguali: un solo prodotto, il primo codice, l'altro nel riferimento fornitore
  const setUnici = new Map();
  let setUniti = 0;
  for (const r of [...set].sort((a, b) => bis(a.part_number).localeCompare(bis(b.part_number), 'en', { numeric: true }))) {
    const firma = JSON.stringify(Object.keys(r).filter(k => !IGNORA.has(k)).sort().map(k => [k, bis(r[k])]));
    if (!setUnici.has(firma)) setUnici.set(firma, { ...r, __altri: [] });
    else { setUnici.get(firma).__altri.push(r); setUniti++; }
  }
  if (setUniti) console.log(`  set identici con due codici: ${setUniti} codici uniti allo stesso prodotto`);
  for (const r of setUnici.values()) {
    const code = bis(r.part_number);
    const brand = marcaWT(r);
    const titolo = misuraTesto(bis(r.name).replace(/^Set of\s+/i, ''));
    const t = bis(r.description).replace(/<br\s*\/?>/gi, '\n');
    const comp = misuraTesto((t.match(/Set contains\s+([^\n]+)/i) || [])[1] || titolo).replace(/\.$/, '');
    // finitura in coda al titolo ("… 5×120 Matt Bronze") tradotta nelle quattro lingue
    // "ET43-52 BLANK" (cerchi ancora da forare) → "ET43–52 (da forare)" nella lingua giusta
    const BLANK_TXT = { it: 'da forare', de: 'ungebohrt', fr: 'à percer', en: 'undrilled' };
    const grezzo = (s, l) => s.replace(/\bET(-?\d+)-(\d+)\b/g, 'ET$1–$2').replace(/\bBLANK\b/gi, `(${BLANK_TXT[l]})`);
    const conFinitura = txt => {
      const tok = [...txt.matchAll(/\bET-?\d+(?:-\d+)?\b|\b\d+[×x][\d.,]+(?:\/[\d.,]+)*|\b\d+H\b|\bBLANK\b/gi)].at(-1);
      const fine = tok ? tok.index + tok[0].length : 0;
      const coda = txt.slice(fine).trim();
      if (!coda) return per4(l => grezzo(txt, l));
      const f = finituraNota(chiaveFinitura(coda));
      if (!f) { avvisa(code, `finitura del set "${coda}" senza traduzione: lasciata in inglese`); return per4(l => grezzo(txt, l)); }
      return per4(l => `${grezzo(txt.slice(0, fine), l)} ${f[l]}`);
    };
    const titolo4 = conFinitura(titolo), comp4 = conFinitura(comp);
    const pezzi = [...comp.matchAll(/(\d+)x\s/g)].reduce((s, m) => s + Number(m[1]), 0) || null;
    const frasi = FRASI_SET.filter(([re]) => re.test(t)).map(([, f]) => f);
    const perfetto = (t.match(/Perfect setup for ([^\n.]+)/i) || [])[1];
    if (perfetto) frasi.push({ it: `Configurazione ideale per ${perfetto.trim()}.`, de: `Ideales Setup für ${perfetto.trim()}.`, fr: `Configuration idéale pour ${perfetto.trim()}.`, en: `Perfect setup for ${perfetto.trim()}.` });
    const pcds = listaPcd(r.pcd, code);
    // larghezze separate da ";" con la virgola decimale: "8,5";9,5""
    // anche i diametri dei set misti sono separati da ";" ('19";20"'): elenco "19, 20" come le forature
    const elenco = s => [...new Set(bis(s).split(';').map(x => num(x.replace(/"/g, '').replace(',', '.'))).filter(n => n != null))].sort((x, y) => x - y);
    const larg = elenco(r.width), dia = elenco(r.size);
    const a = {
      diametro: dia.length > 1 ? dia.map(fmt).join(', ') : dia[0], larghezza: larg.length > 1 ? larg.map(fmt).join(', ') : larg[0], foratura: pcds.join(', '),
      et: etDa(bis(r.et).split(',').map(num))
    };
    for (const k of Object.keys(a)) if (a[k] == null || a[k] === '') delete a[k];
    const nome = per4(l => `${{ it: 'Set di cerchi', de: 'Felgensatz', fr: 'Jeu de jantes', en: 'Wheel set' }[l]} ${brand} ${titolo4[l]}`);
    const breve = per4(l => [
      { it: `Set completo ${brand}${pezzi ? ` da ${pezzi} cerchi` : ''}: ${comp4.it}. Prezzo per l'intero set.`,
        de: `Kompletter ${brand}-Satz${pezzi ? ` mit ${pezzi} Felgen` : ''}: ${comp4.de}. Preis für den ganzen Satz.`,
        fr: `Jeu complet ${brand}${pezzi ? ` de ${pezzi} jantes` : ''} : ${comp4.fr}. Prix pour le jeu entier.`,
        en: `Complete ${brand} set${pezzi ? ` of ${pezzi} wheels` : ''}: ${comp4.en}. Price for the whole set.` }[l],
      ...frasi.map(f => f[l])
    ].join(' '));
    const label4 = { it: 'Set completo', de: 'Kompletter Satz', fr: 'Jeu complet', en: 'Complete set' };
    out.push(prodottoSemplice({
      key: `wt-set:${code}`, category: 'cerchi', brand, nome, breve, cat: CAT_TXT.cerchi, sku: code,
      source: source({ foto: ['photo', 'photo1', 'photo2', 'photo3'].map(k => bis(r[k])).filter(u => /^https?:\/\//.test(u)) }),
      varianti: [{ sku: code, label: label4.it, attributes: a, translations: trVariante(label4), price: num(r.suggested_retail_price) || null, cost_price: num(r.your_net_price) || null,
        supplier_ref: [bis(r.ean), ...r.__altri.map(x => [bis(x.part_number), bis(x.ean)].filter(Boolean).join(' '))].filter(Boolean).join(' / ') || null }]
    }));
  }

  // --- cerchi da esposizione (showroom): un prodotto per marca ---
  const perMarca = new Map();
  for (const r of esposizione) { const b = marcaWT(r); if (!perMarca.has(b)) perMarca.set(b, []); perMarca.get(b).push(r); }
  for (const [brand, righe] of perMarca) {
    const varianti = righe.map(r => {
      const code = bis(r.part_number);
      const t = bis(r.description);
      const forata = t.match(/drilled to (\d+x[\d,.]+)\.\s*ET is (-?\d+)/i);
      const a = { diametro: num(r.size), larghezza: num(r.width) };
      if (forata) { a.foratura = pcdNorm(forata[1]); a.et = Number(forata[2]); }
      const fin = finituraEn(r.colour, code);
      const modello = bis(r.name).replace(new RegExp(`^${brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+`, 'i'), '').match(/^(\S+)/)?.[1] || '';
      const nota = forata ? null : NOTA.esposizione;
      const lab = per4(l => [`${modello} ${fmt(a.larghezza)}×${fmt(a.diametro)}"`, fin ? fin[l] : null, forata ? `${a.foratura.replace('x', '×')} · ET${a.et}` : nota[l]].filter(Boolean).join(' · '));
      if (nota) a.nota = nota.it;
      return { sku: code, label: lab.it, attributes: a, translations: trVariante(lab, nota ? { nota } : {}), price: num(r.suggested_retail_price) || null, cost_price: num(r.your_net_price) || null, supplier_ref: bis(r.ean) || null };
    });
    const nome = per4(l => `${{ it: 'Cerchi da esposizione', de: 'Ausstellungsfelgen', fr: "Jantes d'exposition", en: 'Showroom wheels' }[l]} ${brand}`);
    const breve = {
      it: `Cerchi ${brand} nuovi destinati all'esposizione in negozio (${varianti.length} pezzi unici). Salvo dove è indicata la foratura, non sono utilizzabili su strada. Prezzo su richiesta.`,
      de: `Neue ${brand}-Felgen für die Ausstellung im Geschäft (${varianti.length} Einzelstücke). Ausser wo ein Lochkreis angegeben ist, nicht für den Strassenverkehr geeignet. Preis auf Anfrage.`,
      fr: `Jantes ${brand} neuves destinées à l'exposition en magasin (${varianti.length} pièces uniques). Sauf indication d'entraxe, elles ne sont pas utilisables sur route. Prix sur demande.`,
      en: `New ${brand} wheels for in-store display (${varianti.length} one-off pieces). Unless a bolt pattern is stated, they cannot be used on the road. Price on request.`
    };
    out.push(prodottoSemplice({
      key: `wt-showroom:${slugify(brand)}`, category: 'cerchi', brand, nome, breve, cat: CAT_TXT.cerchi, sku: `${slugify(brand)}-showroom`,
      source: source({}), varianti: ordinaCerchi(etichetteUniche(varianti))
    }));
  }

  out.push(...accessoriWT(acc, source));
  return out;
}

/* ---------- accessori e abbigliamento wheeltrade ---------- */
const T_ACC = {
  distanziali: { it: 'Distanziali', de: 'Spurverbreiterungen', fr: 'Élargisseurs de voie', en: 'Wheel spacers' },
  adattatori: { it: 'Adattatori ruota', de: 'Felgenadapter', fr: 'Adaptateurs de roue', en: 'Wheel adapters' },
  coprimozzo: { it: 'Coprimozzo', de: 'Nabendeckel', fr: 'Cache-moyeu', en: 'Centre cap' },
  dadi: { it: 'Dadi ruota', de: 'Radmuttern', fr: 'Écrous de roue', en: 'Lug nuts' },
  dadiAntifurto: { it: 'Dadi antifurto', de: 'Felgenschlossmuttern', fr: 'Écrous antivol', en: 'Locking lug nuts' },
  bulloni: { it: 'Bulloni ruota', de: 'Radschrauben', fr: 'Boulons de roue', en: 'Wheel bolts' },
  bulloniAntifurto: { it: 'Bulloni antifurto', de: 'Felgenschlossschrauben', fr: 'Boulons antivol', en: 'Locking wheel bolts' },
  bulloniConici: { it: 'Bulloni ruota conici', de: 'Kegelbundschrauben', fr: 'Boulons de roue coniques', en: 'Tapered wheel bolts' },
  valvole: { it: 'Valvole in alluminio', de: 'Aluminium-Ventile', fr: 'Valves en aluminium', en: 'Aluminium valves' },
  valvolePiatte: { it: 'Valvole piatte in alluminio', de: 'Flache Aluminium-Ventile', fr: 'Valves plates en aluminium', en: 'Flat aluminium valves' },
  valvoleTpms: { it: 'Valvole con supporto per sensore TPMS', de: 'Ventile mit TPMS-Sensorhalter', fr: 'Valves avec support de capteur TPMS', en: 'Valves with TPMS sensor holder' },
  chiavi: { it: 'Chiavi per dadi e bulloni', de: 'Schlüssel für Radmuttern und -schrauben', fr: 'Clés pour écrous et boulons', en: 'Keys for lug nuts and bolts' },
  ceramico: { it: 'Trattamento ceramico per cerchi', de: 'Keramik-Felgenversiegelung', fr: 'Revêtement céramique pour jantes', en: 'Ceramic rim coating' },
  pulitore: { it: 'Detergente per cerchi', de: 'Felgenreiniger', fr: 'Nettoyant pour jantes', en: 'Wheel cleaner' },
  ritocco: { it: 'Vernice per ritocchi', de: 'Ausbesserungslack', fr: 'Peinture de retouche', en: 'Touch-up paint' },
  perno: { it: 'Perno guida per montaggio ruote', de: 'Radmontagehilfe', fr: 'Goujon de montage de roue', en: 'Wheel hanger' },
  rivetti: { it: 'Rivetti di ricambio', de: 'Ersatznieten', fr: 'Rivets de rechange', en: 'Spare rivets' },
  adesivi: { it: 'Adesivi per coprimozzo', de: 'Aufkleber für Nabendeckel', fr: 'Autocollants pour cache-moyeu', en: 'Centre cap stickers' }
};
const COLORI_ADESIVO = {
  'black + silver letters': { it: 'fondo nero, scritte argento', de: 'schwarzer Grund, silberne Schrift', fr: 'fond noir, lettres argent', en: 'black, silver letters' },
  'black + silver/red letters': { it: 'fondo nero, scritte argento/rosse', de: 'schwarzer Grund, Schrift silber/rot', fr: 'fond noir, lettres argent/rouges', en: 'black, silver/red letters' },
  'chrome + black letters': { it: 'fondo cromato, scritte nere', de: 'verchromter Grund, schwarze Schrift', fr: 'fond chromé, lettres noires', en: 'chrome, black letters' }
};
/** "JRX7 and JRX8 PCD 6x139,7<br/>Height of this cap is 42,91 mm" → modelli tradotti + note della singola versione */
function compatCoprimozzo(raw, chi) {
  const righe = bis(raw).split(/<br\s*\/?>|\n/i).map(s => s.trim()).filter(Boolean);
  let base = righe.shift() || '';
  const extra = [];
  let modelli = null;
  if (/originally have flat center caps/i.test(base)) {
    const mod = (base.match(/^(\S+)/) || [])[1];
    modelli = { it: `${mod} con coprimozzo originale piatto (non adatto ai ${mod} con coprimozzo conico alto)`, de: `${mod} mit original flachem Nabendeckel (passt nicht zu ${mod} mit hohem konischem Deckel)`, fr: `${mod} avec cache-moyeu d'origine plat (ne convient pas aux ${mod} avec cache-moyeu conique haut)`, en: `${mod} with original flat centre caps (does not fit ${mod} with the higher conical cap)` };
  } else {
    const pcd = base.match(/\s*PCD\s+(\d+\s*x\s*[\d,.]+)/i);
    if (pcd) {
      base = base.replace(pcd[0], '');
      const p = (pcdNorm(pcd[1]) || pcd[1]).replace('x', '×');
      extra.push(per4(l => `${{ it: 'foratura', de: 'Lochkreis', fr: 'entraxe', en: 'PCD' }[l]} ${p}`));
    }
    base = base.replace(/\s+wheels?\.?$/i, '').replace(/\.$/, '')
      .replace(/\((\d+) and (\d+)"\)/g, '($1" and $2")')
      .replace(/\((\d+)"?\s*-\s*(\d+)"\)/g, '($1–$2")')
      .replace(/(\d)x(\d)/g, '$1×$2').trim();
    modelli = per4(l => base.replace(/\s+and\s+/g, ` ${{ it: 'e', de: 'und', fr: 'et', en: 'and' }[l]} `));
  }
  for (const r of righe) {
    let m;
    if ((m = r.match(/Height of this cap is ([\d,.]+)\s*mm/i))) { const h = m[1].replace(',', '.'); extra.push(per4(l => `${{ it: 'altezza', de: 'Höhe', fr: 'hauteur', en: 'height' }[l]} ${h} mm`)); }
    else if ((m = r.match(/Compatible with (\d+) holes only/i))) { const n = m[1]; extra.push({ it: `solo cerchi a ${n} fori`, de: `nur ${n}-Loch-Felgen`, fr: `jantes ${n} trous uniquement`, en: `${n}-hole wheels only` }); }
    else avvisa(chi, `nota del coprimozzo non tradotta e non importata: "${r}"`);
  }
  return { modelli, extra: extra.length ? per4(l => extra.map(e => e[l]).join(' · ')) : null };
}
const PEZZI = { it: n => `${n} pz`, de: n => `${n} Stk.`, fr: n => `${n} pcs`, en: n => `${n} pcs` };
const filettoTesto = s => { const m = bis(s).match(/M?(\d{2})\s*x\s*(\d(?:[.,]\d+)?)/i); return m ? `M${m[1]}×${m[2].replace(',', '.')}` : ''; };
const coloreAcc = (s, chi) => { const c = bis(s); return c ? finituraEn(c, chi, false) : null; };
/** misure dei dadi/bulloni dalla descrizione wheeltrade */
function misureBulloneria(d) {
  const t = bis(d);
  const diam = (t.match(/Maximum diameter:\s*([\d,.]+)\s*mm/i) || [])[1];
  const lung = (t.match(/Total lenght:\s*([\d,.]+)\s*mm/i) || [])[1];
  const fil = (t.match(/Thread lenght:\s*([\d,.]+)\s*mm/i) || [])[1];
  const pezzi = (t.match(/Set contains (\d+) pieces of (lug nuts|bolts)( and a key)?/i) || []);
  return { diam: diam && diam.replace(',', '.'), lung: lung && lung.replace(',', '.'), fil: fil && fil.replace(',', '.'), pezzi: pezzi[1] ? Number(pezzi[1]) : null, chiave: Boolean(pezzi[3]) };
}
const MATERIALE = d => {
  const t = bis(d).toLowerCase();
  const m = t.match(/(\d+)% cotton(?:, (\d+)% polyester)?/);
  if (!m) return null;
  const slim = /slim fit/.test(t);
  return {
    it: `${m[1]}% cotone${m[2] ? `, ${m[2]}% poliestere` : ''}${slim ? ', vestibilità slim' : ''}.`,
    de: `${m[1]} % Baumwolle${m[2] ? `, ${m[2]} % Polyester` : ''}${slim ? ', Slim Fit' : ''}.`,
    fr: `${m[1]} % coton${m[2] ? `, ${m[2]} % polyester` : ''}${slim ? ', coupe ajustée' : ''}.`,
    en: `${m[1]}% cotton${m[2] ? `, ${m[2]}% polyester` : ''}${slim ? ', slim fit' : ''}.`
  };
};
const TAGLIE = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', 'XXXL', '3XL', 'S/M', 'L/XL'];
const ordTaglia = t => { const i = TAGLIE.indexOf(String(t).toUpperCase()); return i < 0 ? 99 : i; };

function accessoriWT(righe, source) {
  const fam = new Map();
  const add = (key, def, r, variante) => {
    if (!fam.has(key)) fam.set(key, { ...def, righe: [] });
    fam.get(key).righe.push({ r, ...variante });
  };
  for (const r of righe) {
    const code = bis(r.part_number), name = bis(r.name), brand = marcaWT(r);
    const tipo = bis(r.model);
    const prezzo = { price: num(r.suggested_retail_price) || null, cost_price: num(r.your_net_price) || null, supplier_ref: bis(r.ean) || null };
    let m;
    if (tipo === 'Spacers') {
      const serie = name.split(/\s+/)[0];
      const t = /adapter|converter/i.test(name) ? T_ACC.adattatori : T_ACC.distanziali;
      const pcds = listaPcd(r.pcd, code);
      const col = coloreAcc(r.acc_colour, code);
      const fil = bis(r.thread_size) && !/^all$/i.test(bis(r.thread_size)) ? filettoTesto(r.thread_size) : '';
      const sp = num(r.thickness);
      // convertitori di foratura ("PCD: 5x112->5x120") e centraggio lato cerchio ("Center Lip") dalla descrizione
      const desc = bis(r.description);
      const conv = desc.match(/PCD:\s*(\d+x[\d.,]+)\s*->\s*(\d+x[\d.,]+)/i);
      const cb = num(r.center_bore), lip = num((desc.match(/Center Lip:\s*([\d.,]+)/i) || [])[1]);
      const pcdT = conv ? `${(pcdNorm(conv[1]) || conv[1]).replace('x', '×')} → ${(pcdNorm(conv[2]) || conv[2]).replace('x', '×')}` : pcdTesto(pcds);
      const cbT = cb != null ? `CB ${fmt(cb)}${lip != null && lip !== cb ? ` → ${fmt(lip)}` : ''}` : '';
      const lab = per4(l => [sp != null ? `${fmt(sp)} mm` : '', pcdT, cbT, fil, col ? col[l] : ''].filter(Boolean).join(' · '));
      add(`spacers:${serie}`, { tipo: t, brand, modello: serie, cat: 'accessori-cerchi', paio: true, tuv: /TUV/i.test(r.certificate) }, r,
        { lab, attributes: { spessore: sp, foratura: pcds.join(', ') || undefined, foro_centrale: cb ?? undefined }, ord: [sp ?? 0, pcds[0] || '', cb ?? 0, conv ? conv[2] : '', lip ?? 0], ...prezzo });
      if (conv || (lip != null && lip !== cb)) fam.get(`spacers:${serie}`).freccia = true;
    } else if (tipo === 'Center Caps' && (m = name.match(/^Sticker for Center Cap\s+(\S+)\s*-\s*(.+)$/i))) {
      const col = COLORI_ADESIVO[m[2].trim().toLowerCase()];
      if (!col) avvisa(code, `colori dell'adesivo "${m[2]}" senza traduzione: lasciati in inglese`);
      add('adesivi-coprimozzo', { tipo: T_ACC.adesivi, brand, modello: '', cat: 'accessori-cerchi' }, r,
        { lab: per4(l => `${{ it: 'per coprimozzo', de: 'für Nabendeckel', fr: 'pour cache-moyeu', en: 'for centre cap' }[l]} ${m[1]} · ${col ? col[l] : m[2].trim()}`), ord: [m[1], code], ...prezzo });
    } else if (tipo === 'Center Caps') {
      m = name.match(/^Center Cap\s+(\S+)\s*(.*)$/i);
      const cod = m ? m[1] : name;
      // "6H Matt Black": la sigla davanti al colore è del fornitore, la lascio in coda
      let resto = m ? m[2] : bis(r.acc_colour);
      const sigla = (resto.match(/^(\d[A-Z])\s+/) || [])[1] || '';
      if (sigla) resto = resto.slice(sigla.length).trim();
      const col = coloreAcc(resto, code);
      const comp = (bis(r.description).match(/fits:\s*(.+)$/is) || [])[1];
      const cc = comp ? compatCoprimozzo(comp, code) : null;
      add(`caps:${cod}`, { tipo: T_ACC.coprimozzo, brand, modello: cod, cat: 'accessori-cerchi' }, r,
        { lab: per4(l => [col ? col[l] : code, sigla, cc && cc.extra ? cc.extra[l] : ''].filter(Boolean).join(' · ')), comp: cc && cc.modelli, ord: [col?.it || '', sigla], ...prezzo });
    } else if (/^(Lug Nuts|Anti-theft Lug Nuts|Tuner Bolts|Anti-theft Bolts|HEX Bolts)$/.test(tipo)) {
      const t = { 'Lug Nuts': T_ACC.dadi, 'Anti-theft Lug Nuts': T_ACC.dadiAntifurto, 'Tuner Bolts': T_ACC.bulloni, 'Anti-theft Bolts': T_ACC.bulloniAntifurto, 'HEX Bolts': T_ACC.bulloniConici }[tipo];
      const cod = (name.match(/\b(JN\d+|JB\d+|ATN\d+|ATB\d+|HEX\d+)\b/) || [])[1] || (/star bolts/i.test(name) ? 'Star' : tipo);
      const fil = filettoTesto(r.thread_size) || filettoTesto(name);
      const mis = misureBulloneria(r.description);
      const setDi = Number((name.match(/^Set of (\d+)/i) || [])[1]) || mis.pezzi;
      // colore: dal campo dedicato o dall'ultima parola del nome
      const col = coloreAcc(r.acc_colour || (name.match(/\b(Black|Silver|Chrome|Blue|Red|Gold|Green|Neo|Neochrome|Purple|Bronze)\b/i) || [])[1], code);
      const lab = per4(l => [fil, mis.fil ? `${mis.fil} mm` : '', setDi && tipo !== 'Lug Nuts' && tipo !== 'Anti-theft Lug Nuts' ? PEZZI[l](setDi) : '', col ? col[l] : ''].filter(Boolean).join(' · '));
      add(`bulloneria:${tipo}:${cod}`, { tipo: t, brand, modello: cod === tipo ? '' : cod, cat: 'accessori-cerchi', forgiato: /Forged Steel/i.test(name), misure: [] }, r,
        { lab, attributes: { filetto: fil || undefined }, ord: [fil, col?.it || ''], mis: { ...mis, pezzi: setDi }, ...prezzo });
    } else if (tipo === 'Air Valves' && (m = name.match(/^Set of (Flat )?Aluminum air valves JR (\S+)\s*-\s*(.+)$/i))) {
      const logo = /\+\s*logo/i.test(m[3]);
      const col = coloreAcc(m[3].replace(/\s*\+\s*logo/i, ''), code);
      add(`valvole:${m[2]}`, { tipo: m[1] ? T_ACC.valvolePiatte : T_ACC.valvole, brand, modello: m[2], cat: 'accessori-cerchi' }, r,
        { lab: per4(l => [col ? col[l] : code, logo ? { it: 'con logo', de: 'mit Logo', fr: 'avec logo', en: 'with logo' }[l] : ''].filter(Boolean).join(' · ')), ord: [col?.it || '', logo ? 1 : 0], ...prezzo });
    } else if (tipo === 'Air Valves' && (m = name.match(/TPMS sensor holder (v\d+)/i))) {
      const larg = (bis(r.description).match(/Holder width:\s*([\d.,]+)\s*mm/i) || [])[1];
      const col = coloreAcc(r.acc_colour, code);
      add('valvole:tpms', { tipo: T_ACC.valvoleTpms, brand, modello: '', cat: 'accessori-cerchi' }, r,
        { lab: per4(l => [m[1], larg ? `${{ it: 'supporto', de: 'Halter', fr: 'support', en: 'holder' }[l]} ${larg.replace(',', '.')} mm` : '', col ? col[l] : ''].filter(Boolean).join(' · ')), ord: [m[1]], ...prezzo });
    } else if (tipo === 'Keys') {
      m = name.match(/^(.+?) key for (.+)$/i);
      const per = m ? (m[2].match(/\b(JN\d|JB\d|ATN\d|ATB\d)\b/g) || []).join(', ') : '';
      add('chiavi', { tipo: T_ACC.chiavi, brand, modello: '', cat: 'accessori-cerchi' }, r,
        { lab: m ? per4(l => `${titleCase(m[1]).replace(/Hex/i, 'HEX')} → ${per}`) : stesso(name), ord: [name], ...prezzo });
    } else if (tipo === 'Ceramic coating' || tipo === 'Wheels cleaners') {
      const setDi = Number((name.match(/^Set of (\d+)/i) || [])[1]) || 0;
      const linea = /Ceramic/i.test(name) ? 'ceramic' : /Bloody/i.test(name) ? 'bloody' : 'alkaline';
      add(`cura:${linea}`, { tipo: linea === 'ceramic' ? T_ACC.ceramico : T_ACC.pulitore, brand, modello: { ceramic: 'Ceramic Quartz', bloody: 'Bloody Gel 500 ml', alkaline: 'Alkaline 500 ml' }[linea], cat: 'accessori-cerchi', linea }, r,
        { lab: setDi ? per4(l => ({ it: `Confezione da ${setDi}`, de: `${setDi}er-Pack`, fr: `Lot de ${setDi}`, en: `Pack of ${setDi}` }[l])) : { it: 'Singolo', de: 'Einzeln', fr: "À l'unité", en: 'Single' }, ord: [setDi], ...prezzo });
    } else if (tipo === 'Touch Up Paint') {
      m = name.match(/10ml\s+(.+?)\s+(v\d+)$/i);
      const col = coloreAcc(m ? m[1] : '', code);
      const simile = (bis(r.description).match(/Close-match to:\s*([^<]+)/i) || [])[1];
      add('ritocco', { tipo: T_ACC.ritocco, brand: 'JR Wheels', modello: '10 ml', cat: 'accessori-cerchi' }, r,
        { lab: per4(l => [col ? col[l] : code, m ? m[2] : '', simile ? `≈ ${simile.trim()}` : ''].filter(Boolean).join(' · ')), ord: [col?.it || ''], ...prezzo });
    } else if (tipo === 'Others' && /Wheel hanger/i.test(name)) {
      const fil = filettoTesto(name);
      add('perno', { tipo: T_ACC.perno, brand, modello: '', cat: 'accessori-cerchi', perno: true }, r, { lab: stesso(fil || code), attributes: { filetto: fil }, ord: [fil], ...prezzo });
    } else if (tipo === 'Others' && /rivets/i.test(name)) {
      m = name.match(/^Set of (\d+) rivets for (.+?)\s+(Chrome|Gold)$/i);
      const col = coloreAcc(m ? m[3] : '', code);
      const prod = /old production/i.test(r.description) ? { it: 'produzione vecchia', de: 'alte Produktion', fr: 'ancienne production', en: 'old production' }
        : /new production/i.test(r.description) ? { it: 'produzione nuova', de: 'neue Produktion', fr: 'nouvelle production', en: 'new production' } : null;
      add('rivetti', { tipo: T_ACC.rivetti, brand, modello: '', cat: 'accessori-cerchi', rivetti: true }, r,
        { lab: m ? per4(l => [misuraTesto(m[2]).replace(/(\d+)-(\d+)"/, '$1–$2"'), PEZZI[l](m[1]), col ? col[l] : '', prod ? prod[l] : ''].filter(Boolean).join(' · ')) : stesso(name), ord: [m ? m[2] : name], ...prezzo });
    } else if (tipo === "Men's" || tipo === "Women's") {
      m = name.match(/^(.*?)\s+Size\s+(\S+)$/i);
      const base = m ? m[1] : name;
      // stessa scrittura delle taglie MTS (2XL, 3XL): un solo valore nel filtro "Taglia"
      const taglia = m ? ({ XXL: '2XL', XXXL: '3XL' }[m[2].toUpperCase()] || m[2].toUpperCase()) : null;
      add(`abbigliamento:${slugify(base)}`, { capo: base, brand, cat: 'abbigliamento-gadget', materiale: MATERIALE(r.description) }, r,
        { lab: taglia ? stesso(taglia) : { it: 'Taglia unica', de: 'Einheitsgrösse', fr: 'Taille unique', en: 'One size' }, attributes: taglia ? { taglia } : {}, ord: [ordTaglia(taglia)], ...prezzo });
    } else if (tipo === 'Advertising') {
      const base = name.replace(/\s+V\d+\s+\d+cm\s+/i, ' ').replace(/\s+/g, ' ');
      const misura = (name.match(/\s(\d+cm)\s/i) || [])[1];
      const pz = Number((name.match(/(\d+)\s*pcs/i) || [])[1]) || null;
      const ver = (code.match(/^[A-Z]+?(\d+)-\d+PCS$/i) || [])[1] || null;
      add(`pubblicita:${slugify(base)}`, { pubblicita: base, brand, cat: 'abbigliamento-gadget', descr: bis(r.description) }, r,
        { misura: misura ? misura.replace('cm', ' cm') : null, pz, ver, ord: [num(misura) ?? 0, code], ...prezzo });
    } else {
      avvisa(code, `tipo di accessorio "${tipo}" non previsto → non importato`);
    }
  }

  const out = [];
  for (const [key, g] of fam) {
    g.righe.sort((a, b) => { for (let i = 0; i < Math.max(a.ord.length, b.ord.length); i++) { const x = a.ord[i], y = b.ord[i]; if (x === y) continue; return typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'en', { numeric: true }); } return 0; });
    // materiale promozionale: misura, oppure il modello se ce n'è più d'uno, oppure la confezione
    if (g.pubblicita) for (const v of g.righe) v.lab = v.misura ? stesso(v.misura)
      : g.righe.length > 1 && v.ver ? per4(l => `${{ it: 'Modello', de: 'Modell', fr: 'Modèle', en: 'Design' }[l]} ${v.ver}`)
      : v.pz ? per4(l => ({ it: `Confezione da ${v.pz}`, de: `${v.pz}er-Pack`, fr: `Lot de ${v.pz}`, en: `Pack of ${v.pz}` }[l]))
      : { it: 'Pezzo singolo', de: 'Einzelstück', fr: "À l'unité", en: 'Single item' };
    const varianti = etichetteUniche(g.righe.map(v => {
      const attributes = Object.fromEntries(Object.entries(v.attributes || {}).filter(([, x]) => x != null && x !== ''));
      return { sku: bis(v.r.part_number), label: v.lab.it, attributes, translations: trVariante(v.lab), price: v.price, cost_price: v.cost_price, supplier_ref: v.supplier_ref };
    }));
    const n = varianti.length;
    const brand = g.brand;
    let nome, breve, descr = null, cat = CAT_TXT.acc;
    const specs = [];
    if (g.cat === 'abbigliamento-gadget') {
      cat = CAT_TXT.gadget;
      if (g.capo) {
        const c = g.capo.replace(/^(JR|Concaver)\s+/i, '');
        const CAPI = [
          [/^Men's T-Shirt\s+/i, { it: 'T-shirt uomo', de: 'Herren-T-Shirt', fr: 'T-shirt homme', en: "Men's T-shirt" }],
          [/^Women's T-Shirt\s+/i, { it: 'T-shirt donna', de: 'Damen-T-Shirt', fr: 'T-shirt femme', en: "Women's T-shirt" }],
          [/^Unisex Zip Hoodie\s+/i, { it: 'Felpa unisex con zip e cappuccio', de: 'Unisex-Kapuzenjacke', fr: 'Sweat zippé à capuche unisexe', en: 'Unisex zip hoodie' }],
          [/^Unisex Hoodie\s+/i, { it: 'Felpa unisex con cappuccio', de: 'Unisex-Kapuzenpullover', fr: 'Sweat à capuche unisexe', en: 'Unisex hoodie' }],
          [/^Beanie\s*/i, { it: 'Berretto', de: 'Mütze', fr: 'Bonnet', en: 'Beanie' }]
        ];
        const hit = CAPI.find(([re]) => re.test(c));
        if (!hit) avvisa(g.capo, 'capo di abbigliamento senza traduzione: nome lasciato in inglese');
        const resto = hit ? c.replace(hit[0], '').trim() : c;
        nome = per4(l => hit ? `${hit[1][l]} ${brand}${resto ? ` ${resto}` : ''}` : g.capo);
        const taglie = varianti.map(v => v.attributes.taglia).filter(Boolean);
        breve = per4(l => [
          { it: `Abbigliamento ufficiale ${brand}.`, de: `Offizielle ${brand}-Bekleidung.`, fr: `Vêtement officiel ${brand}.`, en: `Official ${brand} apparel.` }[l],
          taglie.length ? { it: `Taglie: ${taglie.join(', ')}.`, de: `Grössen: ${taglie.join(', ')}.`, fr: `Tailles : ${taglie.join(', ')}.`, en: `Sizes: ${taglie.join(', ')}.` }[l] : '',
          g.materiale ? g.materiale[l] : ''
        ].filter(Boolean).join(' '));
      } else {
        const P = g.pubblicita;
        const D = g.descr;
        const PUB = [
          [/Deck Chair/i, { it: `Sedia a sdraio ${brand}`, de: `Liegestuhl ${brand}`, fr: `Chaise longue ${brand}`, en: `${brand} deck chair` },
            /additional shipping cost/i.test(D) ? { it: 'Spedizione con sovrapprezzo per via delle dimensioni (1–2 sedie per spedizione).', de: 'Wegen der Grösse mit Versandzuschlag (1–2 Stühle pro Sendung).', fr: 'Frais de port supplémentaires en raison de la taille (1 à 2 chaises par envoi).', en: 'Extra shipping cost due to its size (1–2 chairs per shipment).' } : null],
          [/Lanyards\/Keychains/i, { it: `Laccetti/portachiavi ${brand}, confezione da 50`, de: `Schlüsselbänder/Schlüsselanhänger ${brand}, 50er-Pack`, fr: `Tours de cou/porte-clés ${brand}, lot de 50`, en: `${brand} lanyards/keychains, pack of 50` }, null],
          [/Silicone Wristbands/i, { it: `Braccialetti in silicone ${brand}, confezione da 50`, de: `Silikon-Armbänder ${brand}, 50er-Pack`, fr: `Bracelets en silicone ${brand}, lot de 50`, en: `${brand} silicone wristbands, pack of 50` },
            /202mm x 12mm/i.test(D) ? stesso('202 × 12 mm.') : null],
          [/catalogue-pack/i, { it: `Cataloghi stampati ${brand}, confezione da 20`, de: `Gedruckte Kataloge ${brand}, 20er-Pack`, fr: `Catalogues imprimés ${brand}, lot de 20`, en: `${brand} printed catalogues, pack of 20` },
            /50 pages/i.test(D) ? { it: 'Cataloghi da 50 pagine con gli ultimi modelli JR49 e SL05.', de: 'Kataloge mit 50 Seiten, inklusive der neuesten Modelle JR49 und SL05.', fr: 'Catalogues de 50 pages avec les derniers modèles JR49 et SL05.', en: '50-page catalogues including the latest JR49 and SL05 models.' } : null],
          [/Sticker-pack JR logo/i, { it: `Adesivi logo ${brand}, confezione da 50`, de: `Logo-Aufkleber ${brand}, 50er-Pack`, fr: `Autocollants logo ${brand}, lot de 50`, en: `${brand} logo stickers, pack of 50` }, null]
        ];
        const hit = PUB.find(([re]) => re.test(P));
        if (!hit) avvisa(P, 'articolo promozionale senza traduzione: nome lasciato in inglese');
        nome = hit ? hit[1] : stesso(P);
        breve = per4(l => [{ it: `Materiale promozionale ufficiale ${brand}.`, de: `Offizielles Werbematerial von ${brand}.`, fr: `Matériel promotionnel officiel ${brand}.`, en: `Official ${brand} promotional material.` }[l], hit && hit[2] ? hit[2][l] : ''].filter(Boolean).join(' '));
      }
    } else {
      const t = g.tipo;
      nome = per4(l => [t[l], brand, g.modello].filter(Boolean).join(' '));
      const frasi = [];
      if (g.paio) frasi.push({ it: 'Prezzo per coppia.', de: 'Preis pro Paar.', fr: 'Prix par paire.', en: 'Price per pair.' });
      if (g.freccia) frasi.push({ it: 'Dove c’è una freccia, il primo valore è lato mozzo e il secondo lato cerchio (foratura o centraggio).', de: 'Bei einem Pfeil gilt der erste Wert für die Nabe, der zweite für die Felge (Lochkreis oder Zentrierung).', fr: 'Avec une flèche, la première valeur concerne le moyeu et la seconde la jante (entraxe ou centrage).', en: 'Where there is an arrow, the first value is the hub side and the second the wheel side (bolt pattern or centre bore).' });
      if (g.forgiato) frasi.push({ it: 'In acciaio forgiato.', de: 'Aus geschmiedetem Stahl.', fr: 'En acier forgé.', en: 'Forged steel.' });
      if (g.misure) {
        const ms = g.righe.map(v => v.mis);
        const pz = [...new Set(ms.map(x => x.pezzi).filter(Boolean))];
        const chiave = ms.some(x => x.chiave);
        const tipoPz = /dadi/i.test(t.it) ? { it: 'dadi', de: 'Muttern', fr: 'écrous', en: 'nuts' } : { it: 'bulloni', de: 'Schrauben', fr: 'boulons', en: 'bolts' };
        if (pz.length === 1) frasi.push({ it: `Set da ${pz[0]} ${tipoPz.it}${chiave ? ' con chiave' : ''}.`, de: `Satz mit ${pz[0]} ${tipoPz.de}${chiave ? ' und Schlüssel' : ''}.`, fr: `Jeu de ${pz[0]} ${tipoPz.fr}${chiave ? ' avec clé' : ''}.`, en: `Set of ${pz[0]} ${tipoPz.en}${chiave ? ' with key' : ''}.` });
        const rng = k => { const v = [...new Set(ms.map(x => x[k]).filter(Boolean).map(Number))].sort((a, b) => a - b); return v.length ? (v.length === 1 ? `${fmt(v[0])} mm` : `${fmt(v[0])}–${fmt(v.at(-1))} mm`) : null; };
        if (rng('diam')) specs.push(spec('diametroMax', rng('diam')));
        if (rng('lung')) specs.push(spec('lunghezzaTot', rng('lung')));
        if (rng('fil')) specs.push(spec('lunghezzaFiletto', rng('fil')));
      }
      if (g.tuv) specs.push(spec('tuv', SI));
      const comps = g.righe.map(v => v.comp).filter(Boolean);
      if (comps.length) specs.push(spec('compatibile', per4(l => [...new Set(comps.map(c => c[l]))].join('; '))));
      if (g.linea === 'ceramic') frasi.push({ it: "Rivestimento ceramico pronto all'uso, sufficiente per 4 cerchi: effetto idrorepellente, protezione da acqua, polvere, sale e raggi UV e maggiore resistenza ai graffi.", de: 'Gebrauchsfertige Keramikversiegelung für 4 Felgen: Abperleffekt, Schutz vor Wasser, Staub, Salz und UV-Strahlen und mehr Kratzfestigkeit.', fr: "Revêtement céramique prêt à l'emploi pour 4 jantes : effet déperlant, protection contre l'eau, la poussière, le sel et les UV, meilleure résistance aux rayures.", en: 'Ready-to-use ceramic coating for 4 rims: water-repellent effect, protection from water, dust, salt and UV rays, and better scratch resistance.' });
      if (g.linea === 'alkaline') frasi.push({ it: "Detergente alcalino pronto all'uso per cerchi verniciati o con trasparente di fabbrica.", de: 'Gebrauchsfertiger alkalischer Reiniger für lackierte und klarlackierte Felgen.', fr: "Nettoyant alcalin prêt à l'emploi pour jantes peintes ou vernies d'usine.", en: 'Ready-to-use alkaline cleaner for factory clear-coated and painted wheels.' });
      if (g.linea === 'bloody') frasi.push({ it: 'Gel a pH neutro che scioglie ruggine, sporco metallico e polvere dei freni da cerchi e carrozzeria; la consistenza in gel resta più a lungo sulla superficie.', de: 'pH-neutrales Gel gegen Flugrost, metallischen Schmutz und Bremsstaub auf Felgen und Lack; die Gel-Konsistenz haftet länger auf der Oberfläche.', fr: "Gel au pH neutre qui élimine la rouille, les salissures métalliques et la poussière de frein des jantes et de la carrosserie ; sa texture gel reste plus longtemps sur la surface.", en: 'Neutral pH gel that removes rust, metallic dirt and brake dust from wheels and paintwork; the gel stays on the surface longer.' });
      if (g.tipo === T_ACC.ritocco) frasi.push({ it: "Migliora l'aspetto di un cerchio danneggiato; a seconda del danno il risultato può non essere paragonabile a un cerchio nuovo. Tra parentesi i modelli con tinta più simile.", de: 'Verbessert das Aussehen einer beschädigten Felge; je nach Schaden ist das Ergebnis nicht mit einer neuen Felge vergleichbar. Angegeben sind die Modelle mit dem ähnlichsten Farbton.', fr: "Améliore l'aspect d'une jante abîmée ; selon les dégâts, le résultat peut ne pas égaler une jante neuve. Les modèles indiqués ont la teinte la plus proche.", en: 'Improves the look of a damaged rim; depending on the damage the result may not match a new rim. The listed models have the closest shade.' });
      if (g.perno) frasi.push({ it: 'Rende il cambio ruota più rapido e sicuro, soprattutto su mozzi senza prigionieri e con distanziali: sostiene e allinea ruota e distanziale.', de: 'Macht den Radwechsel schneller und sicherer, besonders bei Naben ohne Stehbolzen und mit Spurverbreiterungen: hält und richtet Rad und Distanzscheibe aus.', fr: "Rend le changement de roue plus rapide et plus sûr, surtout sur les moyeux sans goujons et avec élargisseurs : soutient et aligne la roue et l'élargisseur.", en: 'Makes wheel changes quicker and safer, especially on studless hubs with spacers: it supports and aligns wheel and spacer.' });
      if (g.rivetti) frasi.push({ it: 'Set per un cerchio. Alcuni set valgono solo per la produzione vecchia o nuova: verifica la compatibilità prima di ordinare.', de: 'Satz für eine Felge. Einige Sätze passen nur zur alten oder neuen Produktion: Kompatibilität vor der Bestellung prüfen.', fr: 'Jeu pour une jante. Certains jeux ne conviennent qu’à l’ancienne ou à la nouvelle production : vérifiez la compatibilité avant de commander.', en: 'Set for one wheel. Some sets only fit the old or new production: check compatibility before ordering.' });
      const intro = { it: `${nome.it}: ${n} ${n === 1 ? 'versione' : 'versioni'}.`, de: `${nome.de}: ${n} ${n === 1 ? 'Ausführung' : 'Ausführungen'}.`, fr: `${nome.fr} : ${n} ${n === 1 ? 'version' : 'versions'}.`, en: `${[brand, t.en.toLowerCase(), g.modello].filter(Boolean).join(' ').replace(/^./, c => c.toUpperCase())}: ${n} ${n === 1 ? 'version' : 'versions'}.` };
      breve = per4(l => [intro[l], ...frasi.map(f => f[l])].join(' '));
    }
    out.push(prodottoSemplice({
      key: `wt-acc:${key}`, category: g.cat, brand, nome, breve, descr, cat, varianti, specs,
      sku: [slugify(brand), slugify(key)].filter(Boolean).join('-'), source: source({ foto: [...new Set(g.righe.map(v => bis(v.r.photo)).filter(u => /^https?:\/\//.test(u)))].slice(0, 6) })
    }));
  }
  return out;
}

/* ============================================================
   TWG (Bola, Judd, 2Forge) — prezzo consigliato per cerchio, IVA esclusa
   ============================================================ */
function leggiTWG(file) {
  const righe = leggiRighe(file, ',');
  const perCodice = new Map();
  let ripetute = 0;
  for (const r of righe) {
    const code = bis(r.STOCKCODE);
    if (!code) continue;
    const firma = JSON.stringify(['BRAND', 'MODEL', 'COLOUR', 'SIZE', 'CB', 'OFFSET', 'COST PRICE', 'RRP PER WHEEL EXCL VAT'].map(k => bis(r[k])));
    let e = perCodice.get(code);
    if (!e) perCodice.set(code, e = { r, firma, pcd: new Set(), uniq: new Set(), img: null, v360: null });
    else if (e.firma !== firma) { avvisa(code, 'stesso codice con dati diversi → tenuta la prima riga, nessun doppione'); continue; }
    const u = bis(r['UNIQUE STOCKCODE']);
    if (e.uniq.has(u)) { ripetute++; continue; }
    e.uniq.add(u);
    const p = pcdNorm(r.PCD);
    if (p) e.pcd.add(p); else avvisa(code, `foratura "${r.PCD}" non riconosciuta → ignorata`);
    if (!e.img && /^https?:\/\//.test(bis(r.IMAGE))) e.img = bis(r.IMAGE);
    if (!e.v360 && /^https?:\/\//.test(bis(r['360']))) e.v360 = bis(r['360']);
  }
  console.log(`  · ${path.basename(file)}: ${righe.length} righe → ${perCodice.size} codici cerchio${ripetute ? ` (${ripetute} righe ripetute unite)` : ''}`);
  const source = foto => ({ supplier: 'TWG', file: path.basename(file), imported_at: new Date().toISOString(), price: 'RRP per wheel excl. VAT EUR', foto });
  const MARCHE = { BOLA: 'Bola', JUDD: 'Judd', '2FORGE': '2Forge' };

  const gruppi = new Map();
  for (const e of perCodice.values()) {
    const r = e.r;
    const b = bis(r.BRAND).toUpperCase();
    const forged = /\(FORGED\)/.test(b), van = /VANSPORT/.test(b);
    const base = b.replace(/\s*\(FORGED\)/, '').replace(/\s+VANSPORT/, '').trim();
    const brand = MARCHE[base] || titleCase(base);
    let model = bis(r.MODEL);
    if (/\s/.test(model) && /^[A-Z\s]+$/.test(model)) model = titleCase(model);
    model = `${van ? 'Vansport ' : ''}${model}${forged ? ' Forged' : ''}`;
    const k = `${brand}|${model}|${bis(r.COLOUR)}`.toLowerCase();
    if (!gruppi.has(k)) gruppi.set(k, { brand, model, forged, col: bis(r.COLOUR), voci: [] });
    gruppi.get(k).voci.push(e);
  }
  const out = [];
  let codiciUniti = 0;
  for (const g of gruppi.values()) {
    const fin = finituraEn(g.col, `${g.brand} ${g.model}`) || { ...stesso(''), colore: null };
    let suOrdinazione = false;
    let varianti = g.voci.map(e => {
      const r = e.r;
      const [w, d] = bis(r.SIZE).toUpperCase().split('X').map(num);
      const pcds = [...e.pcd].sort(cmpPcd);
      const off = bis(r.OFFSET).toUpperCase().match(/^(-?\d+)(?:\s*TO\s*(-?\d+))?$/);
      const et = off ? (off[2] && off[2] !== off[1] ? `${off[1]}–${off[2]}` : Number(off[1])) : null;
      const carico = num(r['LOAD RATING']), peso = num(r['WHEEL WEIGHT AT HIGHEST ET']);
      const a = { diametro: d, larghezza: w, foratura: pcds.join(', '), et, foro_centrale: num(r.CB), carico: carico > 1 ? carico : null, peso: peso > 1 ? peso : null };
      for (const k of Object.keys(a)) if (a[k] == null || a[k] === '') delete a[k];
      if (pcds.length > 1 || typeof et === 'string') suOrdinazione = true;
      const lab = etichettaCerchio(a, pcds.length);
      return {
        sku: bis(r.STOCKCODE), label: lab.it, attributes: a, translations: trVariante(lab),
        price: num(r['RRP PER WHEEL EXCL VAT']) || null, cost_price: num(r['COST PRICE']) || null, availability: 'on_order', supplier_ref: null
      };
    });
    // stesso cerchio con due codici TWG (dati, forature e prezzi identici): una sola variante,
    // il primo codice in ordine alfabetico come SKU e tutti i codici nel riferimento fornitore
    const uguali = new Map();
    for (const v of varianti.sort((x, y) => x.sku.localeCompare(y.sku))) {
      const f = JSON.stringify([v.attributes, v.price, v.cost_price]);
      if (!uguali.has(f)) uguali.set(f, v);
      else { const t = uguali.get(f); t.supplier_ref = `${t.supplier_ref || t.sku} / ${v.sku}`; codiciUniti++; }
    }
    varianti = [...uguali.values()];
    const foto = [...new Set(g.voci.map(e => e.img).filter(Boolean))].slice(0, 6);
    const p = prodottoCerchio({
      key: `twg:${slugify(g.brand)}:${slugify(g.model)}:${slugify(g.col)}`, brand: g.brand, model: g.model,
      finIt: fin.it, finTr: { de: fin.de, fr: fin.fr, en: fin.en }, colore: fin.colore,
      varianti: ordinaCerchi(etichetteUniche(varianti)), currency: 'EUR', priceVisible: varianti.some(v => v.price != null),
      source: source(foto), skuBase: slugify(`${g.brand} ${g.model} ${g.col}`), finNelTesto: !(fin.colore == null && /CUSTOM|ENQUIRE/i.test(g.col)),
      specs: [spec('tecnologia', g.forged ? TECNO_EN.FORGED : null)]
    });
    if (fin.colore == null && /CUSTOM|ENQUIRE/i.test(g.col)) aggiungiFrase(p, COLORE_A_RICHIESTA);
    if (suOrdinazione) aggiungiFrase(p, DA_FORARE);
    aggiungiFrase(p, { it: 'Prezzo per cerchio, IVA esclusa.', de: 'Preis pro Felge, ohne MWST.', fr: 'Prix par jante, hors TVA.', en: 'Price per wheel, excluding VAT.' });
    out.push(p);
  }
  if (codiciUniti) console.log(`  stesso cerchio con due codici TWG (dati identici): ${codiciUniti} codici uniti a una sola variante`);
  return out;
}

/* ============================================================
   FELGEO (felgeo.pl) — listino con giacenze, 13 marche.
   Prezzo pubblico = consigliato EUR IVA esclusa, prezzo d'acquisto = B2B EUR.
   I cerchi già in catalogo (stesso EAN o codice) non vengono reimportati.
   ============================================================ */
/** colori di base delle finiture Felgeo: [it, de, fr, en, colore] (i nomi commerciali restano invariati) */
const FG_BASE = {
  black: ['Nero', 'Schwarz', 'Noir', 'Black', 'Nero'],
  gloss_black: ['Nero lucido', 'Schwarz glänzend', 'Noir brillant', 'Gloss black', 'Nero'],
  matt_black: ['Nero opaco', 'Schwarz matt', 'Noir mat', 'Matt black', 'Nero'],
  satin_black: ['Nero satinato', 'Schwarz satiniert', 'Noir satiné', 'Satin black', 'Nero'],
  deep_matt_black: ['Nero opaco intenso', 'Tiefschwarz matt', 'Noir mat profond', 'Deep matt black', 'Nero'],
  half_matt_black: ['Nero semiopaco', 'Schwarz halbmatt', 'Noir semi-mat', 'Half matt black', 'Nero'],
  candy_gloss_black: ['Nero lucido candy', 'Candy-Schwarz glänzend', 'Noir brillant candy', 'Candy gloss black', 'Nero'],
  clear_matt_black: ['Nero opaco trasparente', 'Schwarz klar matt', 'Noir mat vernis transparent', 'Clear matt black', 'Nero'],
  satin_black_matt: ['Nero satinato opaco', 'Satin Black matt', 'Noir satiné mat', 'Satin black matt', 'Nero'],
  black_bronze_matt: ['Nero e bronzo opaco', 'Schwarz-Bronze matt', 'Noir et bronze mat', 'Matt black bronze', 'Nero'],
  black_orange_matt: ['Nero e arancione opaco', 'Schwarz-Orange matt', 'Noir et orange mat', 'Matt black orange', 'Nero'],
  jet_black: ['Nero Jetblack', 'Jetblack', 'Noir Jetblack', 'Jet black', 'Nero'],
  jet_black_matt: ['Nero Jetblack opaco', 'Jetblack matt', 'Noir Jetblack mat', 'Matt jet black', 'Nero'],
  titan_black: ['Nero titanio', 'Titanschwarz', 'Noir titane', 'Titan black', 'Nero'],
  black_edition: [...stessoArr('Black Edition'), 'Nero'],
  black_diamond: [...stessoArr('Black Diamond'), 'Nero'],
  black_secret_diamond: [...stessoArr('Black Secret Diamond'), 'Nero'],
  galaxy_black: [...stessoArr('Galaxy Black'), 'Nero'],
  diamond_hyper_black: [...stessoArr('Diamond Hyper Black'), 'Nero'],
  clear_hyper_black: [...stessoArr('Clear Hyper Black'), 'Nero'],
  neros: [...stessoArr('NeroS'), 'Nero'],
  high_gloss: [...stessoArr('High Gloss'), null],
  diamond_gloss: [...stessoArr('Diamond Glossy'), null],
  silver: ['Argento', 'Silber', 'Argent', 'Silver', 'Argento'],
  matt_silver: ['Argento opaco', 'Silber matt', 'Argent mat', 'Matt silver', 'Argento'],
  crystal_silver: ['Argento cristallo', 'Kristallsilber', 'Argent cristal', 'Crystal silver', 'Argento'],
  crystal_silver_matt: ['Argento cristallo opaco', 'Kristallsilber matt', 'Argent cristal mat', 'Matt crystal silver', 'Argento'],
  brilliant_silver: ['Argento brillante', 'Brillantsilber', 'Argent brillant', 'Brilliant silver', 'Argento'],
  sterling_silver: ['Argento sterling', 'Sterlingsilber', 'Argent sterling', 'Sterling silver', 'Argento'],
  chrome_silver: ['Argento cromato', 'Chromsilber', 'Argent chromé', 'Chrome silver', 'Argento'],
  platinum_silver: ['Argento platino', 'Platinsilber', 'Argent platine', 'Platinum silver', 'Argento'],
  quartz_silver: ['Argento quarzo', 'Quarzsilber', 'Argent quartz', 'Quartz silver', 'Argento'],
  pigment_silver: ['Argento pigmentato', 'Pigmentsilber', 'Argent pigmenté', 'Pigment silver', 'Argento'],
  white_silver: ['Argento bianco', 'Weisssilber', 'Argent blanc', 'White silver', 'Argento'],
  brushed_silver: ['Argento spazzolato', 'Silber gebürstet', 'Argent brossé', 'Brushed silver', 'Argento'],
  silver_black: ['Argento e nero', 'Silber-Schwarz', 'Argent et noir', 'Silver and black', 'Argento'],
  platinum: ['Platino', 'Platin', 'Platine', 'Platinum', 'Argento'],
  kristallsilber_black: [...stessoArr('Kristallsilber Black'), 'Argento'],
  hyper_silver: [...stessoArr('Hyper Silver'), 'Argento'],
  diamond_hyper_silver: [...stessoArr('Diamond Hyper Silver'), 'Argento'],
  hyper_black_silver: [...stessoArr('Hyper Black Silver'), 'Argento'],
  hyper: [...stessoArr('Hyper'), 'Argento'],
  light_hyper: [...stessoArr('Light Hyper'), 'Argento'],
  platins: [...stessoArr('PlatinS'), 'Argento'],
  polished: ['Lucidato', 'Poliert', 'Poli', 'Polished', 'Argento'],
  anthracite: ['Antracite', 'Anthrazit', 'Anthracite', 'Anthracite', 'Antracite'],
  matt_anthracite: ['Antracite opaco', 'Anthrazit matt', 'Anthracite mat', 'Matt anthracite', 'Antracite'],
  dark_anthracite: ['Antracite scuro', 'Dunkelanthrazit', 'Anthracite foncé', 'Dark anthracite', 'Antracite'],
  gloss_dark_anthracite: ['Antracite scuro lucido', 'Dunkelanthrazit glänzend', 'Anthracite foncé brillant', 'Gloss dark anthracite', 'Antracite'],
  candy_gloss_anthracite: ['Antracite lucido candy', 'Candy-Anthrazit glänzend', 'Anthracite brillant candy', 'Candy gloss anthracite', 'Antracite'],
  mistral_anthracite: ['Antracite Mistral', 'Mistral-Anthrazit', 'Anthracite Mistral', 'Mistral anthracite', 'Antracite'],
  gloss_mistral_anthracite: ['Antracite Mistral lucido', 'Mistral-Anthrazit glänzend', 'Anthracite Mistral brillant', 'Gloss mistral anthracite', 'Antracite'],
  dark_sparkle: [...stessoArr('Dark Sparkle'), 'Antracite'],
  graphite: ['Grafite', 'Graphit', 'Graphite', 'Graphite', 'Antracite'],
  gloss_graphite: ['Grafite lucido', 'Graphit glänzend', 'Graphite brillant', 'Gloss graphite', 'Antracite'],
  matt_graphite: ['Grafite opaco', 'Graphit matt', 'Graphite mat', 'Matt graphite', 'Antracite'],
  satin_graphite: ['Grafite satinato', 'Graphit satiniert', 'Graphite satiné', 'Satin graphite', 'Antracite'],
  grey: ['Grigio', 'Grau', 'Gris', 'Grey', 'Grigio'],
  gloss_grey: ['Grigio lucido', 'Grau glänzend', 'Gris brillant', 'Gloss grey', 'Grigio'],
  matt_grey: ['Grigio opaco', 'Grau matt', 'Gris mat', 'Matt grey', 'Grigio'],
  dark_grey_matt: ['Grigio scuro opaco', 'Dunkelgrau matt', 'Gris foncé mat', 'Matt dark grey', 'Grigio'],
  half_matt_grey: ['Grigio semiopaco', 'Grau halbmatt', 'Gris semi-mat', 'Half matt grey', 'Grigio'],
  gloss_metal_grey: ['Grigio metallizzato lucido', 'Metallgrau glänzend', 'Gris métal brillant', 'Gloss metal grey', 'Grigio'],
  himalaya_grey: ['Grigio Himalaya', 'Himalaya Grey', 'Gris Himalaya', 'Himalaya grey', 'Grigio'],
  himalaya_grey_matt: ['Grigio Himalaya opaco', 'Himalaya Grey matt', 'Gris Himalaya mat', 'Himalaya grey matt', 'Grigio'],
  ferric_grey: ['Grigio ferro', 'Ferric Grey', 'Gris fer', 'Ferric grey', 'Grigio'],
  ferric_grey_matt: ['Grigio ferro opaco', 'Ferric Grey matt', 'Gris fer mat', 'Matt ferric grey', 'Grigio'],
  cosmic_grey_matt: ['Grigio Cosmic opaco', 'Cosmic Grey matt', 'Gris Cosmic mat', 'Matt cosmic grey', 'Grigio'],
  orbit_grey: ['Grigio Orbit', 'Orbit Grey', 'Gris Orbit', 'Orbit grey', 'Grigio'],
  orbit_grey_matt: ['Grigio Orbit opaco', 'Orbit Grey matt', 'Gris Orbit mat', 'Matt orbit grey', 'Grigio'],
  magnetic_grey: ['Grigio Magnetic', 'Magnetic Grey', 'Gris Magnetic', 'Magnetic grey', 'Grigio'],
  cerium_grey: ['Grigio Cerium', 'Cerium Grey', 'Gris Cerium', 'Cerium grey', 'Grigio'],
  hyper_grey: [...stessoArr('Hyper Grey'), 'Grigio'],
  e_grey: [...stessoArr('E-Grey'), 'Grigio'],
  grigio_corse: [...stessoArr('Grigio Corse'), 'Grigio'],
  dark_grey_tetto: [...stessoArr('Dark Grey Tetto'), 'Grigio'],
  titan_grey: ['Grigio titanio', 'Titangrau', 'Gris titane', 'Titan grey', 'Titanio'],
  gunmetal: ['Gunmetal', 'Gunmetal', 'Gunmetal', 'Gunmetal', 'Gunmetal'],
  dark_gunmetal: ['Gunmetal scuro', 'Gunmetal dunkel', 'Gunmetal foncé', 'Dark gunmetal', 'Gunmetal'],
  satin_gunmetal: ['Gunmetal satinato', 'Gunmetal satiniert', 'Gunmetal satiné', 'Satin gunmetal', 'Gunmetal'],
  brushed_gunmetal: ['Gunmetal spazzolato', 'Gunmetal gebürstet', 'Gunmetal brossé', 'Brushed gunmetal', 'Gunmetal'],
  hyper_gun: [...stessoArr('Hyper Gun'), 'Gunmetal'],
  titanium: ['Titanio', 'Titan', 'Titane', 'Titanium', 'Titanio'],
  gloss_titanium: ['Titanio lucido', 'Titan glänzend', 'Titane brillant', 'Gloss titanium', 'Titanio'],
  matt_titanium: ['Titanio opaco', 'Titan matt', 'Titane mat', 'Matt titanium', 'Titanio'],
  brushed_titanium: ['Titanio spazzolato', 'Titan gebürstet', 'Titane brossé', 'Brushed titanium', 'Titanio'],
  titan_metallic: ['Titanio metallizzato', 'Titan Metallic', 'Titane métallisé', 'Titanium metallic', 'Titanio'],
  dark_titanium: ['Titanio scuro', 'Dunkeltitan', 'Titane foncé', 'Dark titanium', 'Titanio'],
  decor_titanium: ['Titanio Decor', 'Decor-Titan', 'Titane Decor', 'Decor titanium', 'Titanio'],
  titan_spark: [...stessoArr('Titan Spark'), 'Titanio'],
  bronze: ['Bronzo', 'Bronze', 'Bronze', 'Bronze', 'Bronzo'],
  matt_bronze: ['Bronzo opaco', 'Bronze matt', 'Bronze mat', 'Matt bronze', 'Bronzo'],
  satin_bronze: ['Bronzo satinato', 'Bronze satiniert', 'Bronze satiné', 'Satin bronze', 'Bronzo'],
  light_bronze: ['Bronzo chiaro', 'Hellbronze', 'Bronze clair', 'Light bronze', 'Bronzo'],
  sand_bronze: ['Bronzo sabbia', 'Sandbronze', 'Bronze sable', 'Sand bronze', 'Bronzo'],
  brushed_bronze: ['Bronzo spazzolato', 'Bronze gebürstet', 'Bronze brossé', 'Brushed bronze', 'Bronzo'],
  deep_matt_bronze: ['Bronzo opaco intenso', 'Bronze tiefmatt', 'Bronze mat profond', 'Deep matt bronze', 'Bronzo'],
  bronze_copper: ['Bronzo rame', 'Bronze Copper', 'Bronze cuivré', 'Bronze copper', 'Bronzo'],
  bronze_copper_matt: ['Bronzo rame opaco', 'Bronze Copper matt', 'Bronze cuivré mat', 'Matt bronze copper', 'Bronzo'],
  copper: ['Rame', 'Kupfer', 'Cuivre', 'Copper', null],
  matt_copper: ['Rame opaco', 'Kupfer matt', 'Cuivre mat', 'Matt copper', null],
  dark_brushed: ['Spazzolato scuro', 'Dunkel gebürstet', 'Brossé foncé', 'Dark brushed', null],
  fully_brushed: ['Completamente spazzolato', 'Vollgebürstet', 'Entièrement brossé', 'Fully brushed', null],
  gold: ['Oro', 'Gold', 'Or', 'Gold', 'Oro'],
  gloss_gold: ['Oro lucido', 'Gold glänzend', 'Or brillant', 'Gloss gold', 'Oro'],
  matt_gold: ['Oro opaco', 'Gold matt', 'Or mat', 'Matt gold', 'Oro'],
  brushed_gold: ['Oro spazzolato', 'Gold gebürstet', 'Or brossé', 'Brushed gold', 'Oro'],
  racing_gold: ['Oro Racing', 'Racing Gold', 'Or Racing', 'Racing gold', 'Oro'],
  rose_gold: ['Oro rosa', 'Roségold', 'Or rose', 'Rose gold', 'Oro'],
  gold_bronze: ['Oro e bronzo', 'Gold-Bronze', 'Or et bronze', 'Gold bronze', 'Oro'],
  gold_bronze_matt: ['Oro e bronzo opaco', 'Gold-Bronze matt', 'Or et bronze mat', 'Matt gold bronze', 'Oro'],
  white_matt: ['Bianco opaco', 'Weiss matt', 'Blanc mat', 'Matt white', 'Bianco'],
  biancos: [...stessoArr('BiancoS'), 'Bianco'],
  red: ['Rosso', 'Rot', 'Rouge', 'Red', 'Rosso'],
  candy_red: ['Rosso candy', 'Candy-Rot', 'Rouge candy', 'Candy red', 'Rosso'],
  matt_red: ['Rosso opaco', 'Rot matt', 'Rouge mat', 'Matt red', 'Rosso'],
  blue: ['Blu', 'Blau', 'Bleu', 'Blue', 'Blu'],
  iceblue: [...stessoArr('Iceblue'), 'Blu'],
  purple: ['Viola', 'Violett', 'Violet', 'Purple', 'Viola'],
  yellowgreen: ['Giallo-verde', 'Gelbgrün', 'Jaune-vert', 'Yellow green', null],
  orange: ['Arancione', 'Orange', 'Orange', 'Orange', null],
  acid_orange: ['Arancione acido', 'Acid Orange', 'Orange acide', 'Acid orange', null],
  brown: ['Marrone', 'Braun', 'Brun', 'Brown', null],
  brunos: [...stessoArr('BrunoS'), null],
  satin_brown: ['Marrone satinato', 'Braun satiniert', 'Brun satiné', 'Satin brown', null],
  chrome: ['Cromato', 'Chrom', 'Chromé', 'Chrome', 'Cromato'],
  palladium: ['Palladio', 'Palladium', 'Palladium', 'Palladium', 'Palladio'],
  matt_palladium: ['Palladio opaco', 'Palladium matt', 'Palladium mat', 'Matt palladium', 'Palladio']
};
function stessoArr(s) { return [s, s, s, s]; }
/** lavorazioni e dettagli aggiunti al colore di base: [it, de, fr, en] */
const FG_PART = {
  polished_face: [', frontale lucidato', ', Front poliert', ', face polie', ', polished face'],
  polished_lip: [', bordo lucidato', ', Rand poliert', ', rebord poli', ', polished lip'],
  polished_face_lip: [', frontale e bordo lucidati', ', Front und Rand poliert', ', face et rebord polis', ', polished face and lip'],
  fully_polished: [', frontale completamente lucidato', ', voll poliert', ', face entièrement polie', ', fully polished face'],
  polished_edges: [', bordi lucidati', ', Kanten poliert', ', arêtes polies', ', polished edges'],
  polished_inner: [', interno lucidato', ', innen poliert', ', intérieur poli', ', polished inner'],
  polished_lip_windows: [', bordo e finestre lucidati', ', Rand und Fenster poliert', ', rebord et fenêtres polis', ', polished lip and windows'],
  machined_face: [', frontale diamantato', ', Front glanzgedreht', ', face diamantée', ', machined face'],
  machined_lip: [', bordo diamantato', ', Felgenhorn glanzgedreht', ', lèvre diamantée', ', machined lip'],
  dark_machined: [', diamantato scuro', ', dunkel glanzgedreht', ', diamanté foncé', ', dark machined'],
  bronze_machined: [', diamantato bronzo', ', bronze glanzgedreht', ', diamanté bronze', ', bronze machined'],
  diamond_cut: [', diamantato', ', glanzgedreht', ', diamanté', ', diamond cut'],
  stainless_lip: [', bordo inox', ', Edelstahlrand', ', rebord inox', ', stainless steel lip'],
  gold_face: [', frontale oro', ', Front gold', ', face or', ', gold face'],
  orange_face: [', frontale arancione', ', Front orange', ', face orange', ', orange face'],
  copper_face: [', frontale rame', ', Front kupfer', ', face cuivre', ', copper face'],
  copper_polished_face: [', frontale lucidato rame', ', Front kupfer poliert', ', face polie cuivre', ', copper polished face'],
  black_anodised_face: [', frontale anodizzato nero', ', Front schwarz eloxiert', ', face anodisée noire', ', black anodised face'],
  white_anodised_milling: [', fresature anodizzate bianche', ', weiss eloxierte Fräsungen', ', fraisages anodisés blancs', ', white anodised milling'],
  red_rim: [', bordo rosso', ', Rand rot', ', rebord rouge', ', red lip'],
  copper_rim: [', bordo rame', ', Rand kupfer', ', rebord cuivre', ', copper lip'],
  silver_rim: [', bordo argento', ', Rand silber', ', rebord argent', ', silver lip'],
  yellow_rim: [', bordo giallo', ', Rand gelb', ', rebord jaune', ', yellow lip'],
  white_rim: [', bordo bianco', ', Rand weiss', ', rebord blanc', ', white lip'],
  orange_rim: [', bordo arancione', ', Rand orange', ', rebord orange', ', orange lip'],
  bronze_rim: [', bordo bronzo', ', Rand bronze', ', rebord bronze', ', bronze lip'],
  black_rim: [', bordo nero', ', Rand schwarz', ', rebord noir', ', black lip'],
  red_ring: [', anello rosso', ', roter Ring', ', anneau rouge', ', red ring'],
  gold_spoke_rim: [', bordo razze oro', ', Speichenrand gold', ', bord des rayons or', ', gold spoke edges'],
  silver_spoke_rim: [', bordo razze argento', ', Speichenrand silber', ', bord des rayons argent', ', silver spoke edges'],
  red_spokes: [', razze rosse', ', Speichen rot', ', rayons rouges', ', red spokes'],
  bronze_outer_spokes: [', razze esterne bronzo', ', äussere Speichen bronze', ', rayons extérieurs bronze', ', bronze outer spokes'],
  red_inside: [', interno rosso', ', innen rot', ', intérieur rouge', ', red inside'],
  blue_inside: [', interno blu', ', innen blau', ', intérieur bleu', ', blue inside'],
  red_inner_lip: [', bordo interno rosso', ', Innenrand rot', ', lèvre intérieure rouge', ', red inner lip'],
  blue_inner_lip: [', bordo interno blu', ', Innenrand blau', ', lèvre intérieure bleue', ', blue inner lip'],
  gold_inner_lip: [', bordo interno oro', ', Innenrand gold', ', lèvre intérieure or', ', gold inner lip'],
  orange_inner_lip: [', bordo interno arancione', ', Innenrand orange', ', lèvre intérieure orange', ', orange inner lip'],
  black_inner_lip: [', bordo interno nero', ', Innenrand schwarz', ', lèvre intérieure noire', ', black inner lip'],
  window_inner_lip: [', bordo interno Window', ', Innenrand Window', ', lèvre intérieure Window', ', window inner lip'],
  window_edges: [', Window Edges', ', Window Edges', ', Window Edges', ', window edges'],
  milled_red: [', fresature rosse', ', rot gefräst', ', fraisages rouges', ', milled red'],
  milled_blue: [', fresature blu', ', blau gefräst', ', fraisages bleus', ', milled blue'],
  milled_gold: [', fresature oro', ', gold gefräst', ', fraisages or', ', milled gold'],
  milled_black: [', fresature nere', ', schwarz gefräst', ', fraisages noirs', ', milled black'],
  red_lettering: [', scritte rosse', ', rote Schriftzüge', ', inscriptions rouges', ', red lettering'],
  red_accents: [', dettagli rossi', ', rote Akzente', ', détails rouges', ', red accents'],
  carbon_lip_cover: [', copribordo in carbonio', ', Carbon-Felgenhornabdeckung', ', couvre-lèvre carbone', ', carbon lip cover'],
  blue_tinted: [', vernice trasparente blu', ', blau getönt', ', teinté bleu', ', blue tinted'],
  copper_matt: [', rame opaco', ', Kupfer matt', ', cuivre mat', ', matt copper'],
  white_tail: [', White Tail', ', White Tail', ', White Tail', ', white tail']
};
/** descrizione della finitura nel listino (in minuscolo, senza codice) → "base lavorazione …" */
const FG_DESC = {
  'acid orange front polish': 'acid_orange polished_face', 'anthracite front polished': 'anthracite polished_face',
  'anthracite polish': 'anthracite polished_face', 'argento silber': 'silver', 'argentoinox': 'silver stainless_lip',
  'bfp': 'black polished_face', 'bg': 'gloss_black', 'bglp': 'gloss_black polished_lip', 'bgril': 'gloss_black red_inner_lip',
  'biancos': 'biancos', 'biliant silver front polished': 'brilliant_silver polished_face', 'black': 'black',
  'black + red inside': 'black red_inside', 'black bronce matt': 'black_bronze_matt', 'black bronze matt': 'black_bronze_matt',
  'black copper polished matt': 'matt_black copper_polished_face', 'black diamond': 'black_diamond', 'black edition': 'black_edition',
  'black front gold': 'black gold_face', 'black front orange': 'black orange_face', 'black front polish': 'black polished_face',
  'black front polished': 'black polished_face', 'black front polished edges polished': 'black polished_face polished_edges',
  'black front polished red inside': 'black polished_face red_inside', 'black front polished red words': 'black polished_face red_lettering',
  'black full polish': 'black fully_polished', 'black glossy': 'gloss_black', 'black glossy - bg - black glossy': 'gloss_black',
  'black glossy blue inner lip': 'gloss_black blue_inner_lip', 'black glossy edges polished': 'gloss_black polished_edges',
  'black glossy gold front': 'gloss_black gold_face', 'black glossy gold spoke rim': 'gloss_black gold_spoke_rim',
  'black glossy inner polished': 'gloss_black polished_inner', 'black glossy lip polished': 'gloss_black polished_lip',
  'black glossy milled blue': 'gloss_black milled_blue', 'black glossy milled red': 'gloss_black milled_red',
  'black glossy orange inner lip': 'gloss_black orange_inner_lip', 'black glossy red': 'gloss_black red_accents',
  'black glossy red inner lip': 'gloss_black red_inner_lip', 'black glossy red ring': 'gloss_black red_ring',
  'black glossy rim red': 'gloss_black red_ring', 'black glossy window inner lip': 'gloss_black window_inner_lip',
  'black half matt with cooper front': 'half_matt_black copper_face',
  'black half matte inner spokes bronze autor spokes': 'half_matt_black bronze_outer_spokes',
  'black lip orange': 'black orange_rim', 'black lip polish': 'black polished_lip', 'black matt': 'matt_black',
  'black matt full pol.': 'matt_black fully_polished', 'black matt gold inner lip': 'matt_black gold_inner_lip',
  'black matt milled gold': 'matt_black milled_gold', 'black matt polish': 'matt_black polished_face',
  'black matt rim copper': 'matt_black copper_rim', 'black matt rim red': 'matt_black red_rim', 'black matt rim silver': 'matt_black silver_rim',
  'black matt rim yellow': 'matt_black yellow_rim', 'black matt silver spoke rim': 'matt_black silver_spoke_rim',
  'black orange matt': 'black_orange_matt', 'black painted': 'black', 'black painted lip red': 'black red_rim',
  'black painted red inside': 'black red_inside', 'black polish': 'black polished_face', 'black polished': 'black polished_face',
  'black polished glossy': 'gloss_black polished_face', 'black polished matt': 'matt_black polished_face',
  'black red carbon lip cover': 'black red_rim carbon_lip_cover', 'black red inside': 'black red_inside',
  'black red lip carbon cover': 'black red_rim carbon_lip_cover', 'black rim polished': 'black polished_lip',
  'black rim polished glossy': 'gloss_black polished_lip', 'black rim polished matt': 'matt_black polished_lip',
  'black rim red': 'black red_rim', 'black rim window polished matt': 'matt_black polished_lip_windows',
  'blue': 'blue', 'blue lip polish': 'blue polished_lip', 'brązowy': 'bronze', 'brązowy, polerowany front': 'bronze polished_face',
  'brilliant silver': 'brilliant_silver', 'bronce matt': 'matt_bronze', 'bronze': 'bronze', 'bronze copper': 'bronze_copper',
  'bronze copper matt': 'bronze_copper_matt', 'bronze copper voll-poliert': 'bronze_copper fully_polished',
  'bronze front polish': 'bronze polished_face', 'bronze ldmb - bronze lip polished': 'bronze polished_lip',
  'bronze lp - bronze lip polished': 'bronze polished_lip', 'bronze matt': 'matt_bronze', 'bruno': 'brown', 'brunos': 'brunos',
  'brushed bronze': 'brushed_bronze', 'brushed silver': 'brushed_silver', 'bs': 'brushed_silver',
  'candy anthracite glossy diamond cut face': 'candy_gloss_anthracite machined_face', 'candy black glossy': 'candy_gloss_black',
  'candy black glossy diamond cut face': 'candy_gloss_black machined_face', 'candy black glossy diamond cut lip': 'candy_gloss_black machined_lip',
  'candy red': 'candy_red', 'candy red front polish': 'candy_red polished_face', 'cerium grey': 'cerium_grey',
  'chrome silver': 'chrome_silver', 'chromo': 'chrome', 'chromsilber': 'chrome_silver', 'chromsilber horn-poliert': 'chrome_silver polished_lip',
  'chromsilber lackiert': 'chrome_silver', 'clear hyper black': 'clear_hyper_black', 'cooper': 'copper',
  'copper matt-front diamond cut': 'matt_copper machined_face', 'cosmic grey matt': 'cosmic_grey_matt', 'crystal silver': 'crystal_silver',
  'czarne': 'black', 'czarne matowe': 'matt_black', 'czarne polerowane': 'black polished_face',
  'czarne polerowany front/rant': 'black polished_face_lip', 'czarny + białe anodowane frezowania': 'black white_anodised_milling',
  'czarny + polerowany front': 'black polished_face', 'czarny black secret diamond': 'black_secret_diamond', 'czarny lakierowany': 'black',
  'czarny lakierowany z czerwonym wnętrzem': 'black red_inside', 'czarny lakierowany z niebieskim wnętrzem': 'black blue_inside',
  'czarny mat z czerwonym rantem': 'matt_black red_rim', 'czarny mat z czerwonym wnętrzem': 'matt_black red_inside',
  'czarny mat z miedzianym frontem': 'matt_black copper_face', 'czarny mat, lakierowany': 'matt_black',
  'czarny mat, polerowany front': 'matt_black polished_face', 'czarny mat, polerowany rant': 'matt_black polished_lip',
  'czarny matowy + polerowany front': 'matt_black polished_face', 'czarny ze złotym frontem': 'black gold_face',
  'czarny, polerowany front': 'black polished_face', 'czarny, polerowany rant': 'black polished_lip', 'czerwony candy red': 'candy_red',
  'dark anthracite glossy': 'gloss_dark_anthracite', 'dark anthracite lip polished': 'dark_anthracite polished_lip',
  'dark brushed': 'dark_brushed', 'dark grey matt': 'dark_grey_matt', 'dark grey tetto': 'dark_grey_tetto', 'dark gunmetal': 'dark_gunmetal',
  'dark sparkle': 'dark_sparkle', 'dark titan': 'dark_titanium', 'dark-sparkle lackiert': 'dark_sparkle', 'db': 'dark_brushed',
  'decor-titan': 'decor_titanium', 'deep matt black': 'deep_matt_black', 'deep matt black bronze lip': 'deep_matt_black bronze_rim',
  'deep matt black milled gold': 'deep_matt_black milled_gold', 'deep matt bronze': 'deep_matt_bronze', 'dhs': 'diamond_hyper_silver',
  'diamond glossy, połysk': 'diamond_gloss', 'diamond hyper black': 'diamond_hyper_black', 'diamond hyper silver': 'diamond_hyper_silver',
  'diamond hyper silver lip polished': 'diamond_hyper_silver polished_lip', 'dmblp': 'deep_matt_black polished_lip', 'e-grey': 'e_grey',
  'ferric grey': 'ferric_grey', 'ferric grey matt': 'ferric_grey_matt', 'ferric grey poliert': 'ferric_grey polished_face',
  'ferric grey polished': 'ferric_grey polished_face', 'ferric grey voll-poliert': 'ferric_grey fully_polished', 'full brushed': 'fully_brushed',
  'galaxy black window edges': 'galaxy_black window_edges', 'glossy black machine face': 'gloss_black machined_face', 'gold': 'gold',
  'gold black lip milled black': 'gold black_rim milled_black', 'gold brushed': 'brushed_gold', 'gold front polish': 'gold polished_face',
  'gold glossy': 'gloss_gold', 'gold lip polished': 'gold polished_lip', 'gold matt': 'matt_gold', 'gold rim polished': 'gold polished_lip',
  'grafitowe matowe': 'matt_graphite', 'graphit full polish': 'graphite fully_polished', 'graphite polished': 'graphite polished_face',
  'graphite polished glossy': 'gloss_graphite polished_face', 'graphite polished matt': 'matt_graphite polished_face',
  'graphite rim polished': 'graphite polished_lip', 'grey': 'grey', 'grey glossy': 'gloss_grey', 'grey matt': 'matt_grey',
  'grigio corse': 'grigio_corse', 'gun metal brushed': 'brushed_gunmetal', 'gunmetal': 'gunmetal', 'half black matt': 'half_matt_black',
  'half black matt cooper front': 'half_matt_black copper_face', 'half gray matt': 'half_matt_grey', 'half grey matt': 'half_matt_grey',
  'hbm': 'half_matt_black', 'high gloss': 'high_gloss', 'himalaya grey matt': 'himalaya_grey_matt',
  'himalaya grey voll-poliert': 'himalaya_grey fully_polished', 'himalaya-grey front-poliert': 'himalaya_grey fully_polished',
  'himalaya-grey matt-lackiert': 'himalaya_grey_matt', 'hyper black silver': 'hyper_black_silver', 'hyper front polish': 'hyper polished_face',
  'hyper grey': 'hyper_grey', 'hyper gun': 'hyper_gun', 'hyper silber': 'hyper_silver', 'hyper silver': 'hyper_silver',
  'hyper silver lip polished': 'diamond_hyper_silver polished_lip', 'hyper silver polish': 'hyper_silver polished_face',
  'hyper-silber lackiert': 'hyper_silver', 'iceblue': 'iceblue', 'jetblack': 'jet_black', 'jetblack-blue tinted': 'jet_black blue_tinted',
  'jetblack-copper matt': 'jet_black copper_matt', 'jetblack-frontkopiert': 'jet_black machined_face', 'jetblack-matt': 'jet_black_matt',
  'jetblack-matt-frontkopiert': 'jet_black_matt machined_face', 'jetblack-matt-hornkopiert': 'jet_black_matt machined_lip',
  'jetblack-matt-red rim': 'jet_black_matt red_rim', 'jetblack-red rim': 'jet_black red_rim', 'jetblack-red spoke': 'jet_black red_spokes',
  'jetblack-white rim': 'jet_black white_rim', 'jetblack-white tail': 'jet_black white_tail', 'kristall silber': 'crystal_silver',
  'kristallsilber': 'crystal_silver', 'kristallsilber black': 'kristallsilber_black', 'kristallsilber front-poliert': 'crystal_silver fully_polished',
  'kristallsilber horn-poliert': 'crystal_silver polished_lip', 'kristallsilber lackiert': 'crystal_silver',
  'kristallsilber voll-poliert': 'crystal_silver fully_polished', 'kristallsilber-matt': 'crystal_silver_matt', 'kupfer': 'copper',
  'lakier palladium': 'palladium', 'light bronze': 'light_bronze', 'light hyper': 'light_hyper', 'magnetic grey': 'magnetic_grey',
  'matt anthracite front polished': 'matt_anthracite polished_face', 'matt black': 'matt_black', 'matt black bronze': 'black_bronze_matt',
  'matt black front copper': 'matt_black copper_face', 'matt black front polish': 'matt_black polished_face',
  'matt black front polished': 'matt_black polished_face', 'matt black front polished lip polished': 'matt_black polished_face_lip',
  'matt black lip orange': 'matt_black orange_rim', 'matt black lip polish': 'matt_black polished_lip',
  'matt black lip polished': 'matt_black polished_lip', 'matt black lip red': 'matt_black red_rim', 'matt black painted': 'matt_black',
  'matt bronze': 'matt_bronze', 'matt gold': 'matt_gold', 'matt grey': 'matt_grey', 'matt palladium front polish': 'matt_palladium polished_face',
  'matt red': 'matt_red', 'matt red front polish': 'matt_red polished_face', 'matt silver painted': 'matt_silver', 'mattschwarz': 'matt_black',
  'mattschwarz-frontkopiert': 'matt_black machined_face', 'metal grey glossy': 'gloss_metal_grey',
  'mistral anthracite glossy': 'gloss_mistral_anthracite', 'mistral anthracite glossy polished': 'gloss_mistral_anthracite polished_face',
  'mistral anthracite pol. exapeel': 'mistral_anthracite polished_face', 'mistral anthracite polished': 'mistral_anthracite polished_face',
  'nero': 'black', 'nero dark machined': 'black dark_machined', 'nero machined': 'black machined_face', 'neroinox': 'black stainless_lip',
  'neros': 'neros', 'neros bronze machined': 'neros bronze_machined', 'neros mach. lip': 'neros machined_lip', 'neros machined': 'neros machined_face',
  'orange + czarny anodowany front': 'orange black_anodised_face', 'orbit grey': 'orbit_grey',
  'orbit grey-matt-frontkopiert': 'orbit_grey_matt machined_face', 'palladium front polish': 'palladium polished_face',
  'palladium lip polish': 'palladium polished_lip', 'palladium painted': 'palladium', 'palladium, polerowany front': 'palladium polished_face',
  'pigmentsilber': 'pigment_silver', 'platin': 'platinum', 'platin machined': 'platinum machined_face', 'platininox': 'platinum stainless_lip',
  'platins': 'platins', 'platins machined': 'platins machined_face', 'platinum silver': 'platinum_silver',
  'platynowe - polerowane': 'platinum polished_face', 'poliert': 'polished', 'polish': 'polished', 'purple': 'purple',
  'quartz silver': 'quartz_silver', 'racing gold-hornkopiert': 'racing_gold machined_lip', 'red': 'red',
  'red lp - red lip polished': 'red polished_lip', 'red rim window polished matt': 'matt_red polished_lip_windows', 'rose gold': 'rose_gold',
  'różowe złoto': 'rose_gold', 'sand bronze': 'sand_bronze', 'satin black': 'satin_black', 'satin black matt': 'satin_black_matt',
  'satin bronze': 'satin_bronze', 'satin graphite': 'satin_graphite', 'schwarz front-poliert': 'gloss_black fully_polished',
  'schwarz glanz': 'gloss_black', 'schwarz glanz horn-poliert': 'gloss_black polished_lip', 'schwarz glanz voll-poliert': 'gloss_black fully_polished',
  'schwarz klar matt': 'clear_matt_black', 'schwarz lackiert': 'gloss_black', 'schwarz matt voll-poliert': 'matt_black fully_polished',
  'schwarz-frontkopiert': 'black machined_face', 'schwarz-hornkopiert': 'black machined_lip', 'schwarz-matlackiert': 'clear_matt_black',
  'schwarz-matt front-poliert': 'matt_black fully_polished', 'schwarz-matt lackiert': 'clear_matt_black', 'silber': 'silver',
  'silber-frontkopiert': 'silver machined_face', 'silber-hornkopiert': 'silver machined_lip', 'silver': 'silver',
  'silver black diamond cut': 'silver_black diamond_cut', 'silver front polished': 'silver polished_face',
  'silver front polished lip polished': 'silver polished_face_lip', 'silver lip polished': 'silver polished_lip', 'silver painted': 'silver',
  'silver polished': 'silver polished_face', 'silver rim polished': 'silver polished_lip', 'solid anthracite matt': 'matt_anthracite',
  'solid black matt': 'matt_black', 'solid black matt diamond cut face': 'matt_black machined_face', 'srebrne': 'silver',
  'srebrne - chromowane': 'chrome_silver', 'srebrne kryształowe': 'crystal_silver', 'srebrny kryształowy': 'crystal_silver',
  'srebrny lakierowany': 'silver', 'srebrny, polerowany front': 'silver polished_face', 'srebrny, polerowany rant': 'silver polished_lip',
  'stain brown': 'satin_brown', 'stain gunmental': 'satin_gunmetal', 'sterling silver': 'sterling_silver', 'sterlingsilber': 'sterling_silver',
  'szare matowe': 'matt_grey', 'szare polerowane': 'grey polished_face', 'szary tytanowy, polerowany rant': 'titan_grey polished_lip',
  'titan': 'titanium', 'titan black': 'titan_black', 'titan brush': 'brushed_titanium', 'titan glossy': 'gloss_titanium',
  'titan grey lip polish': 'titan_grey polished_lip', 'titan matt': 'matt_titanium', 'titan metallic': 'titan_metallic',
  'titan polish': 'titanium polished_face', 'titan polished matt': 'matt_titanium polished_face', 'titan spark': 'titan_spark',
  'titan-matt front-poliert': 'matt_titanium polished_face', 'titan-metallic lackiert': 'titan_metallic',
  'white matt black inner lip': 'white_matt black_inner_lip', 'white matt red inner lip': 'white_matt red_inner_lip',
  'white silver': 'white_silver', 'wysoki połysk': 'high_gloss', 'yellowgreen': 'yellowgreen', 'złote': 'gold', 'złoty': 'gold',
  'złoty, polerowany rant': 'gold polished_lip', 'złoty/ brąz matowy': 'gold_bronze_matt',
  'złoty/brąz + czarny anodowany front': 'gold_bronze black_anodised_face'
};
/** stesse parole con significato diverso per marca (RC Design scrive in polacco i colori Brock) o per codice */
const FG_DESC_MARCA = {
  'RC-DESIGN|czarne matowe': 'clear_matt_black', 'RC-DESIGN|czarne polerowane': 'gloss_black fully_polished',
  'RC-DESIGN|szare polerowane': 'himalaya_grey fully_polished', 'RC-DESIGN|szare matowe': 'titan_metallic',
  'RC-DESIGN|grafitowe matowe': 'dark_sparkle',
  'Carbonado|#DMBLP': 'deep_matt_black polished_lip', 'seventy9|#DMBLP': 'deep_matt_black polished_lip'
};
const fgDesc = f => String(f || '').split(';')[0].replace(/^\s*[A-Za-z0-9]+\s*-\s+/, '').replace(/\s*\(\s*[A-Z]+\)\s*$/, '').replace(/\s+/g, ' ').trim().toLowerCase();
const fgCodice = r => {
  const cs = bis(r.COLOR_SHORT).toUpperCase();
  if (/^[A-Z0-9]{1,8}$/.test(cs)) return cs;
  const m = bis(r.FINISHING).match(/^([A-Za-z0-9]+)\s*-\s/);
  return m ? m[1].toUpperCase() : '';
};
/** { it, de, fr, en, colore } della finitura di una riga Felgeo (null se manca) */
function finituraFelgeo(r, chi) {
  const desc = fgDesc(r.FINISHING), code = fgCodice(r);
  if (!desc && !code) return null;
  const tok = FG_DESC_MARCA[`${r.MANUFACTURER}|#${code}`] || FG_DESC_MARCA[`${r.MANUFACTURER}|${desc}`] || FG_DESC[desc];
  if (!tok) {
    // finitura sconosciuta (solo una sigla, nessuna descrizione): la riga non viene importata
    return { ignota: bis(r.FINISHING).split(';')[0].trim() || code };
  }
  const [b, ...parti] = tok.split(' ');
  const base = FG_BASE[b];
  if (!base) throw new Error(`FG_BASE senza "${b}"`);
  const out = { colore: base[4] };
  L4.forEach((l, i) => { out[l] = base[i] + parti.map(p => { if (!FG_PART[p]) throw new Error(`FG_PART senza "${p}"`); return FG_PART[p][i]; }).join(''); });
  return out;
}
/** finiture Brock / RC Design già usate dall'import Brock (per aggiungere le misure agli stessi prodotti) */
const BROCK_IT_DE = {
  'Nero lucido': 'Schwarz Glanz', 'Nero lucido, frontale completamente lucidato': 'Schwarz Glanz Voll-Poliert',
  'Nero opaco trasparente': 'Schwarz Klar Matt', 'Argento cristallo': 'Kristallsilber',
  'Grigio Himalaya opaco': 'Himalaya Grey Matt', 'Nero satinato opaco': 'Satin Black Matt'
};

async function leggiFelgeo(file) {
  // intestazioni con la chiocciola ("@MODEL") → nomi semplici
  const righe = leggiRighe(file, ';').map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.replace(/^@/, '').trim(), v])));
  const N = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  // codici ed EAN già in catalogo
  const noti = new Set();
  const varEsistenti = await tutte('product_variants', 'product_id, sku, supplier_ref, attributes, price, cost_price');
  for (const v of varEsistenti) {
    noti.add(N(v.sku));
    for (const x of String(v.supplier_ref || '').split(/[\/,;]/)) if (N(x)) noti.add(N(x));
    if (v.attributes?.ean) noti.add(N(v.attributes.ean));
  }
  const prodEsistenti = await tutte('products', 'id, import_key, name');
  const esistenti = new Map(prodEsistenti.filter(p => p.import_key).map(p => [p.import_key, p]));
  // misure già presenti nei prodotti in catalogo (stesso cerchio con un altro codice o EAN → niente doppione)
  const keyDi = new Map(prodEsistenti.map(p => [p.id, p.import_key]));
  const misureEsistenti = new Map();
  for (const v of varEsistenti) {
    const k = keyDi.get(v.product_id); if (!k) continue;
    if (!misureEsistenti.has(k)) misureEsistenti.set(k, []);
    misureEsistenti.get(k).push(v.attributes || {});
  }
  const nomiEsistenti = new Map([...esistenti.values()].map(p => [p.name, p.import_key]));
  // prezzi delle misure Brock / RC Design già in catalogo (CHF IVA inclusa, netto CHF), per EAN
  const prezzoBrock = new Map();
  for (const v of varEsistenti) {
    if (v.attributes?.ean && v.price != null && String(keyDi.get(v.product_id) || '').startsWith('brock:')) prezzoBrock.set(N(v.attributes.ean), v);
  }
  const verBrock = { misure: 0, uguali: 0 };

  const MARCA = { 'RC-DESIGN': 'RC Design', 'Keskin Tuning': 'Keskin', 'MAM Leichtmetallräder': 'MAM' };
  const MODELLO = { GTRSPORTS1: 'GTR Sports 1', GTRSPORTS4: 'GTR Sports 4', LASVEGAS: 'Las Vegas', MAMMUT6: 'Mammut 6' };
  const modello = (marca, m) => {
    m = bis(m).replace(/\s+/g, ' ');
    if (MODELLO[m]) return MODELLO[m];
    if ((marca === 'Carbonado' || marca === 'Diewe Wheels') && /^[A-Z]{3,}$/.test(m)) return titleCase(m);
    if (marca === 'Ronal') return m.replace(/\b(red|blue|green)\b/, s => s[0].toUpperCase() + s.slice(1));
    return m;
  };
  const conta = { righe: righe.length, presenti: 0, senzaPrezzo: 0, senzaModello: 0, setMisti: 0, misure: 0, finituraIgnota: 0 };
  const voci = [];
  for (const r of righe) {
    const codici = [r.EAN, r['PRODUCER_CODE (old)']].map(N).filter(Boolean);
    const prezzo = num(r['SUGGESTED RETAIL PRICE EUR NET']);
    if (codici.some(c => noti.has(c))) {
      conta.presenti++;
      // stessa misura già nel listino Brock: il prezzo CHF IVA inclusa coincide con quello Felgeo?
      const b = prezzoBrock.get(N(r.EAN));
      if (b && prezzo > 2) {
        verBrock.misure++;
        const b2b = num(r['B2B PRICE EUR']);
        if (Math.abs(Number(b.price) - prezzo) < 0.01 && (b.cost_price == null || !b2b || Math.abs(Number(b.cost_price) - b2b) < 0.01)) verBrock.uguali++;
      }
      continue;
    }
    if (!bis(r.MODEL)) { conta.senzaModello++; continue; }
    if (!(prezzo > 2)) { conta.senzaPrezzo++; continue; }
    if (/;/.test(r.WIDTH) || /;/.test(r.ET)) { conta.setMisti++; avvisa(r['PRODUCER_CODE (old)'], `set con misure diverse davanti/dietro (${r.WIDTH} ET${r.ET}) → non importato`); continue; }
    const marca = MARCA[r.MANUFACTURER] || r.MANUFACTURER;
    const model = modello(r.MANUFACTURER, r.MODEL);
    const chi = `${marca} ${model}`;
    // "6x114,3" ha la virgola decimale; più forature separate da ";" o "/"
    const pcds = listaPcd(String(r.PCD).replace(/(\d),(\d)/g, '$1.$2').replace(/\//g, ';'), chi);
    const a = {
      diametro: num(r.SIZE), larghezza: num(r.WIDTH), foratura: pcds.join(', '), et: num(r.ET),
      foro_centrale: num(String(r.CB).split(';')[0]), peso: num(r['WEIGHT(grams)']), carico: num(r['LOADING(kg)']), ean: bis(r.EAN)
    };
    if (!(a.peso > 1)) delete a.peso;
    if (!(a.carico > 1)) delete a.carico;
    for (const k of Object.keys(a)) if (a[k] == null || a[k] === '') delete a[k];
    if (!a.diametro || !a.larghezza || !pcds.length) { conta.misure++; avvisa(chi, `misura incompleta (${r.SIZE} ${r.WIDTH} ${r.PCD}) → non importata`); continue; }
    const fin = finituraFelgeo(r, chi);
    if (fin?.ignota) { conta.finituraIgnota++; avvisa(chi, `finitura "${fin.ignota}" sconosciuta (solo la sigla) → non importata`); continue; }
    voci.push({
      r, id: Number(r.ID) || 0, marca, model, code: fgCodice(r), fin, a, npcd: pcds.length,
      sku: bis(r['PRODUCER_CODE (old)']) || bis(r['PRODUCER_CODE (new)']), price: prezzo, cost: num(r['B2B PRICE EUR']) || null,
      tecn: bis(r.PRODUCTION_TECHNOLOGY), tuv: /^TUV$/i.test(bis(r.CERTIFICATE)), foto: /^https?:\/\//.test(bis(r.PHOTO)) ? bis(r.PHOTO) : null
    });
  }
  // stesso cerchio e stessa finitura più volte (codici o lingue diverse): tengo la riga più recente (ID Felgeo più alto).
  // Il foro centrale conta al mezzo millimetro (72,5 e 72,6 sono lo stesso cerchio scritto in due modi)
  const cb = x => (x == null ? null : Math.floor(x * 2) / 2);
  const firma = v => JSON.stringify([v.marca, v.model, v.fin?.it || '', v.a.diametro, v.a.larghezza, v.a.foratura, v.a.et ?? null, cb(v.a.foro_centrale)]);
  const perFirma = new Map();
  let uniti = 0, prezziDiversi = 0;
  for (const v of voci.sort((x, y) => y.id - x.id)) {
    const k = firma(v);
    const t = perFirma.get(k);
    if (!t) { perFirma.set(k, v); v.altri = []; continue; }
    t.altri.push(v.sku, v.a.ean);
    if (v.price !== t.price) prezziDiversi++;
    uniti++;
  }
  // stesso codice per cerchi diversi: il codice resta univoco con un suffisso
  const perSku = new Map();
  for (const v of [...perFirma.values()].sort((x, y) => y.id - x.id)) {
    const n = (perSku.get(v.sku) || 0) + 1;
    perSku.set(v.sku, n);
    if (n > 1) { avvisa(v.sku, `stesso codice per cerchi diversi → reso univoco come ${v.sku}-${n}`); v.sku = `${v.sku}-${n}`; }
  }
  // prodotti = marca + modello + finitura; MAM/Keskin e Brock/RC Design con le chiavi dei loro import
  const gruppi = new Map(), perNome = new Map();
  for (const v of perFirma.values()) {
    const finIt = v.fin?.it || '';
    const nomeIt = finIt ? `${v.marca} ${v.model} – ${finIt}` : `${v.marca} ${v.model}`;
    let key;
    if (v.marca === 'MAM' || v.marca === 'Keskin') key = `mam:${slugify(v.marca)}:${slugify(v.model)}:${slugify(v.code || 'std')}`;
    else if ((v.marca === 'Brock' || v.marca === 'RC Design') && BROCK_IT_DE[finIt]) key = `brock:${slugify(v.marca)}:${slugify(v.model)}:${slugify(BROCK_IT_DE[finIt])}`;
    else key = `felgeo:${slugify(v.marca)}:${slugify(v.model)}:${slugify(finIt || 'std')}`;
    // un cerchio con lo stesso nome è già in catalogo con un'altra chiave → stesso prodotto, niente doppione
    const giaNome = nomiEsistenti.get(nomeIt);
    if (!esistenti.has(key) && giaNome && /^(mam|brock|felgeo):/.test(giaNome)) key = giaNome;
    // due codici colore con lo stesso nome nello stesso modello → un solo prodotto (preferendo quello già in catalogo)
    let g = perNome.get(nomeIt);
    if (g && key !== g.key && esistenti.has(key) && !esistenti.has(g.key)) { gruppi.delete(g.key); g.key = key; gruppi.set(key, g); }
    if (!g) {
      g = gruppi.get(key);
      if (!g) gruppi.set(key, g = { key, marca: v.marca, model: v.model, fin: v.fin, voci: [] });
      perNome.set(nomeIt, g);
    }
    g.voci.push(v);
  }
  const source = foto => ({ supplier: 'Felgeo', file: path.basename(file), imported_at: new Date().toISOString(),
    price: "Suggested retail price EUR net (IVA esclusa); B2B price EUR = prezzo d'acquisto", foto });
  const out = [];
  const attesa = { prodotti: 0, varianti: 0 }, suRichiesta = { prodotti: 0, varianti: 0 }, brockChf = { prodotti: 0, varianti: 0 };
  // Nel listino Brock (CHF IVA inclusa) i prezzi coincidono con quelli Felgeo (EUR netto) su tutte le misure in comune:
  // le misure nuove dei prodotti Brock / RC Design prendono quei prezzi come CHF IVA inclusa, solo se la verifica regge
  const brockOk = verBrock.misure >= 50 && verBrock.uguali / verBrock.misure >= 0.99;
  const nn = x => (x == null || x === '' ? null : Number(x));
  const stessaMisura = (a, b) => nn(a.diametro) === nn(b.diametro) && nn(a.larghezza) === nn(b.larghezza) && nn(a.et) === nn(b.et)
    && String(a.foratura || '') === String(b.foratura || '')
    && (nn(a.foro_centrale) == null || nn(b.foro_centrale) == null || cb(nn(a.foro_centrale)) === cb(nn(b.foro_centrale)));
  let giaMisura = 0;
  for (const g of gruppi.values()) {
    const esiste = esistenti.has(g.key);
    if (esiste) {
      const gia = misureEsistenti.get(g.key) || [];
      const prima = g.voci.length;
      g.voci = g.voci.filter(v => !gia.some(a => stessaMisura(a, v.a)));
      giaMisura += prima - g.voci.length;
      if (!g.voci.length) continue;
    }
    // prodotti Brock / RC Design già in catalogo: prezzi in CHF IVA inclusa (stessi numeri del listino Brock svizzero)
    if (esiste && g.key.startsWith('brock:')) {
      if (!brockOk) { attesa.prodotti++; attesa.varianti += g.voci.length; continue; }
      brockChf.prodotti++; brockChf.varianti += g.voci.length;
    }
    // prodotti MAM / Keskin già in catalogo: prezzo su richiesta, come le altre misure
    const senzaPrezzo = esiste && g.key.startsWith('mam:');
    if (senzaPrezzo) { suRichiesta.prodotti++; suRichiesta.varianti += g.voci.length; }
    const varianti = g.voci.map(v => {
      const lab = etichettaCerchio(v.a, v.npcd, null, false);
      const altri = [...new Set(v.altri.filter(x => x && x !== v.sku && x !== v.a.ean))];
      return {
        sku: v.sku.slice(0, 80), label: lab.it, attributes: v.a, translations: trVariante(lab),
        price: senzaPrezzo ? null : v.price, cost_price: senzaPrezzo ? null : v.cost, availability: 'on_order',
        supplier_ref: [v.a.ean, ...altri].filter(Boolean).join(' / ').slice(0, 300) || null
      };
    });
    const tutti = (f) => g.voci.every(f);
    const tecn = tutti(v => v.tecn && v.tecn === g.voci[0].tecn) ? g.voci[0].tecn : '';
    const p = prodottoCerchio({
      key: g.key, brand: g.marca, model: g.model, finIt: g.fin?.it || '', finTr: g.fin ? { de: g.fin.de, fr: g.fin.fr, en: g.fin.en } : null,
      colore: g.fin?.colore || null, varianti: ordinaCerchi(etichetteUniche(varianti)), currency: 'EUR', priceVisible: true,
      source: source([...new Set(g.voci.map(v => v.foto).filter(Boolean))].slice(0, 6)),
      skuBase: slugify(`${g.marca} ${g.model} ${g.fin?.it || ''}`),
      specs: [spec('tecnologia', /forged/i.test(tecn) ? TECNO_EN.FORGED : /flow/i.test(tecn) ? TECNO_EN.FLOWFORM : null),
        spec('tuv', tutti(v => v.tuv) ? SI : null)]
    });
    if (!esiste) {
      aggiungiFrase(p, { it: 'Prezzo per cerchio, IVA esclusa.', de: 'Preis pro Felge, ohne MWST.', fr: 'Prix par jante, hors TVA.', en: 'Price per wheel, excluding VAT.' });
      const altro = nomiEsistenti.get(p.name);
      if (altro && altro !== g.key) avvisa(p.name, `stesso nome di un prodotto già in catalogo (${altro})`);
    } else p.__esiste = true;
    out.push(p);
  }
  console.log(`  righe: ${conta.righe} · già in catalogo (stesso EAN o codice): ${conta.presenti} · senza prezzo: ${conta.senzaPrezzo} · senza modello: ${conta.senzaModello} · set davanti/dietro: ${conta.setMisti}${conta.misure ? ` · misura incompleta: ${conta.misure}` : ''}${conta.finituraIgnota ? ` · finitura sconosciuta: ${conta.finituraIgnota}` : ''}`);
  console.log(`  stesso cerchio più volte nel listino: ${uniti} righe unite (tenuta la più recente${prezziDiversi ? `; ${prezziDiversi} con prezzo diverso` : ''})`);
  if (giaMisura) console.log(`  misure già presenti nel prodotto con un altro codice/EAN: ${giaMisura} (non importate)`);
  if (suRichiesta.varianti) console.log(`  misure nuove in prodotti MAM/Keskin già in catalogo (prezzo su richiesta come le altre): ${suRichiesta.varianti} in ${suRichiesta.prodotti} prodotti`);
  console.log(`  verifica prezzi Brock: ${verBrock.uguali} misure su ${verBrock.misure} in comune hanno lo stesso prezzo CHF IVA inclusa del listino Felgeo`);
  if (brockChf.varianti) console.log(`  misure nuove in prodotti Brock/RC Design già in catalogo (prezzi CHF IVA inclusa del listino Brock): ${brockChf.varianti} in ${brockChf.prodotti} prodotti`);
  if (attesa.varianti) console.log(`  IN ATTESA — misure nuove per prodotti Brock/RC Design già in catalogo: i prezzi non coincidono più col listino Brock (${verBrock.uguali}/${verBrock.misure}), non importate: ${attesa.varianti} in ${attesa.prodotti} prodotti`);
  return out;
}

/* ============================================================
   LISTINO PREZZI MTS (pricelist) — prezzi dei codici già in catalogo
   e nuovi articoli senza elenco veicoli (compatibilità su richiesta)
   ============================================================ */
const ASSE_EN = {
  front: { it: 'anteriore', de: 'vorne', fr: 'avant', en: 'front' },
  rear: { it: 'posteriore', de: 'hinten', fr: 'arrière', en: 'rear' }
};
const MTS_NUOVI = [
  { re: /^Coilover Suspension (Street|Stance|Comfort)\b/i, kind: 'ghiera', cat: 'assetti-ghiera', base: MTS_TIPI.gewindefahrwerke.base, label: MTS_TIPI.gewindefahrwerke.label, serie: true },
  { re: /^Performance Suspension\b/i, kind: 'kit', cat: 'kit-assetto', base: MTS_TIPI.sportfahrwerke.base, label: MTS_TIPI.sportfahrwerke.label },
  { re: /^(Performance Springs|Front Sport Springs|Rear Sport Springs)\b/i, kind: 'molle', cat: 'molle-ribassate', base: MTS_TIPI.tieferlegungsfedern.base, label: MTS_TIPI.tieferlegungsfedern.label, asse: true },
  { re: /^Adjustable Springs\b/i, kind: 'molle-ghiera', cat: 'molle-ghiera', base: p => p, label: MTS_TIPI.gewindefedern.label },
  { re: /^Adjustable camber \/ caster plates?\b/i, kind: 'piastre', cat: 'piastre-campanatura', base: p => p, label: PIASTRE['Einstellbare Camber / Caster Sturzplatten'] },
  { re: /^Adjustable Camber Plates \(Top Mounts\)/i, kind: 'piastre', cat: 'piastre-campanatura', base: p => p, label: PIASTRE['Einstellbare Camber Stützlager'] },
  { re: /^Polyurethane top mount\b/i, kind: 'piastre', cat: 'piastre-campanatura', base: p => p, label: PIASTRE['Polyurethan Sturzplatten'] },
  { re: /^(Front|Rear) Sport Shock Absorbe/i, kind: 'ammortizzatori', cat: 'ammortizzatori', base: p => p.replace(/[FR]$/, ''), asseFR: true,
    label: { it: 'Ammortizzatori sportivi', de: 'Sportstossdämpfer', fr: 'Amortisseurs sport', en: 'Sports shock absorbers' } },
  { re: /^Adjustable Shock Absorber\b/i, kind: 'ammortizzatori-reg', cat: 'ammortizzatori', base: p => p.replace(/(VA|HA)$/, ''), asse: true,
    label: { it: 'Ammortizzatori regolabili per assetto a ghiera', de: 'Einstellbare Stossdämpfer für Gewindefahrwerk', fr: 'Amortisseurs réglables pour combiné fileté', en: 'Adjustable coilover shock absorbers' } }
];
// ricambi universali: un prodotto per tipo, varianti per codice
const MTS_RICAMBI = [
  [/^Coil Spring(?! Spacer)\b/i, 'molle', { it: 'Molle per assetti a ghiera', de: 'Gewindefahrwerksfedern', fr: 'Ressorts pour combinés filetés', en: 'Coilover springs' }],
  [/^Helper Coil Spring/i, 'helper', { it: 'Molle ausiliarie (helper)', de: 'Helperfedern', fr: 'Ressorts auxiliaires (helper)', en: 'Helper springs' }],
  [/^Spring cap/i, 'piattelli', { it: 'Piattelli molla', de: 'Federteller', fr: 'Coupelles de ressort', en: 'Spring caps' }],
  [/^(Height Adjustment alu|Ride height adjustment)/i, 'altezza', { it: 'Regolatori di altezza', de: 'Höhenverstellungen', fr: 'Réglages de hauteur', en: 'Ride height adjusters' }],
  [/^Adapter for Coilover/i, 'adattatori', { it: 'Adattatori per assetti a ghiera', de: 'Adapter für Gewindefahrwerke', fr: 'Adaptateurs pour combinés filetés', en: 'Coilover adapters' }],
  [/^Mounting sleeves/i, 'boccole-montaggio', { it: 'Boccole di montaggio per ammortizzatori', de: 'Montagehülsen für Stossdämpfer', fr: 'Douilles de montage pour amortisseurs', en: 'Shock absorber mounting sleeves' }],
  [/^Bracket/i, 'staffe', { it: 'Staffe per assetti', de: 'Halter für Fahrwerke', fr: 'Supports pour suspensions', en: 'Suspension brackets' }],
  [/^Bump Stop/i, 'tamponi', { it: 'Tamponi di fine corsa per ammortizzatori', de: 'Anschlagpuffer für Stossdämpfer', fr: 'Butées de choc pour amortisseurs', en: 'Shock absorber bump stops' }],
  [/^Dust Cover/i, 'cuffie', { it: 'Cuffie parapolvere per ammortizzatori', de: 'Staubschutzmanschetten für Stossdämpfer', fr: 'Soufflets pour amortisseurs', en: 'Shock absorber dust covers' }],
  [/^Adjustable Spanner Wrench/i, 'chiavi', { it: 'Chiavi a settore regolabili', de: 'Verstellbare Hakenschlüssel', fr: 'Clés à ergot réglables', en: 'Adjustable spanner wrenches' }],
  [/^Rubber\s*[-–]?\s*metal bushing/i, 'silentblock', { it: 'Boccole in gomma-metallo', de: 'Gummi-Metall-Lager', fr: 'Silentblocs caoutchouc-métal', en: 'Rubber-metal bushings' }],
  [/^Stabilizer Link/i, 'bielle', { it: 'Bielle barra stabilizzatrice', de: 'Koppelstangen', fr: 'Biellettes de barre stabilisatrice', en: 'Stabiliser links' }],
  [/^(Coil Spring Spacer|hexaCOIL spring perch)/i, 'distanziali-molla', { it: 'Distanziali e appoggi molla', de: 'Federdistanzstücke und Federauflagen', fr: 'Entretoises et appuis de ressort', en: 'Spring spacers and perches' }],
  [/^Bearing/i, 'cuscinetti', { it: 'Cuscinetti', de: 'Lager', fr: 'Roulements', en: 'Bearings' }],
  [/^Shock Cartridge/i, 'cartucce', { it: 'Cartucce ammortizzatore', de: 'Stossdämpfereinsätze', fr: "Cartouches d'amortisseur", en: 'Shock absorber cartridges' }]
];
// merchandising MTS (codici Z…)
const COL_PL = { 'biały': 'WHITE', 'czarny': 'BLACK', 'szary': 'GREY' };
const MTS_MERCH = [
  [/^T shirt (Strut|Camber) (.+)$/i, m => ({ key: `tshirt-${m[1]}-${m[2]}`, nome: per4(l => `${{ it: 'T-shirt', de: 'T-Shirt', fr: 'T-shirt', en: 'T-shirt' }[l]} MTS Technik "${m[1]}" – ${finituraEn(m[2], m[0])[l]}`) })],
  [/^T-shirt MTS Technik "Oversized" \((\S+)\)$/i, m => ({ key: `tshirt-oversized-${COL_PL[m[1]] || m[1]}`, nome: per4(l => `${{ it: 'T-shirt oversize', de: 'Oversize-T-Shirt', fr: 'T-shirt oversize', en: 'Oversized T-shirt' }[l]} MTS Technik – ${finituraEn(COL_PL[m[1]] || m[1], m[0])[l]}`) })],
  [/^MTS Technik sticker (\S+)$/i, m => ({ key: `sticker-${m[1]}`, nome: per4(l => `${{ it: 'Adesivo', de: 'Aufkleber', fr: 'Autocollant', en: 'Sticker' }[l]} MTS Technik ${misuraTesto(m[1]).replace(/mm$/, ' mm')}`) })],
  [/^Winder "Wing" MTS Technik Flag - size (\S+) \((\d+)cm\)$/i, m => ({ key: 'flag-wing', taglia: `${m[1]} (${m[2]} cm)`, nome: { it: 'Bandiera a vela "Wing" MTS Technik', de: 'Beachflag "Wing" MTS Technik', fr: 'Drapeau voile « Wing » MTS Technik', en: 'MTS Technik "Wing" beach flag' } })],
  [/^Saransk windbreaker \((\S+)\): Macron for MTS Technik$/i, m => ({ key: 'saransk', taglia: m[1], nome: { it: 'Giacca a vento Macron "Saransk" MTS Technik', de: 'Windjacke Macron "Saransk" MTS Technik', fr: 'Coupe-vent Macron « Saransk » MTS Technik', en: 'Macron "Saransk" windbreaker MTS Technik' } })],
  [/^Sleeveless jacket \((\S+)\): Macron for MTS Technik$/i, m => ({ key: 'gilet', taglia: m[1], nome: { it: 'Gilet Macron MTS Technik', de: 'Weste Macron MTS Technik', fr: 'Gilet sans manches Macron MTS Technik', en: 'Macron sleeveless jacket MTS Technik' } })],
  [/^Rock polo (black|white) \((\S+)\): Macron for MTS Technik$/i, m => ({ key: `polo-${m[1]}`, taglia: m[2], nome: m[1].toLowerCase() === 'black'
    ? { it: 'Polo Macron "Rock" MTS Technik nera', de: 'Poloshirt Macron "Rock" MTS Technik schwarz', fr: 'Polo Macron « Rock » MTS Technik noir', en: 'Macron "Rock" polo MTS Technik, black' }
    : { it: 'Polo Macron "Rock" MTS Technik bianca', de: 'Poloshirt Macron "Rock" MTS Technik weiss', fr: 'Polo Macron « Rock » MTS Technik blanc', en: 'Macron "Rock" polo MTS Technik, white' } })],
  [/^Lutz baseball cap \((\S+)\): Macron for MTS Technik$/i, m => ({ key: 'cap-lutz', taglia: m[1], nome: { it: 'Cappellino da baseball Macron "Lutz" MTS Technik', de: 'Baseballcap Macron "Lutz" MTS Technik', fr: 'Casquette de baseball Macron « Lutz » MTS Technik', en: 'Macron "Lutz" baseball cap MTS Technik' } })],
  [/^Advertising rollup$/i, () => ({ key: 'rollup', nome: { it: 'Roll-up pubblicitario MTS Technik', de: 'Werbe-Roll-up MTS Technik', fr: 'Roll-up publicitaire MTS Technik', en: 'MTS Technik advertising roll-up' } })],
  [/^Complete Strut Tester\/Display$/i, () => ({ key: 'display-strut', nome: { it: 'Espositore con ammortizzatore completo MTS Technik', de: 'Display mit komplettem Federbein MTS Technik', fr: 'Présentoir avec jambe de force complète MTS Technik', en: 'MTS Technik complete strut display' } })],
  [/^Keychain$/i, () => ({ key: 'keychain', nome: { it: 'Portachiavi MTS Technik', de: 'Schlüsselanhänger MTS Technik', fr: 'Porte-clés MTS Technik', en: 'MTS Technik keychain' } })],
  [/^Keyring$/i, () => ({ key: 'keyring', nome: { it: 'Anello portachiavi MTS Technik', de: 'Schlüsselring MTS Technik', fr: 'Anneau porte-clés MTS Technik', en: 'MTS Technik keyring' } })],
  [/^Desk organizer$/i, () => ({ key: 'desk', nome: { it: 'Organizer da scrivania MTS Technik', de: 'Schreibtisch-Organizer MTS Technik', fr: 'Organiseur de bureau MTS Technik', en: 'MTS Technik desk organiser' } })],
  [/^Advertising mug MTS Technik$/i, () => ({ key: 'mug', nome: { it: 'Tazza MTS Technik', de: 'Tasse MTS Technik', fr: 'Mug MTS Technik', en: 'MTS Technik mug' } })],
  [/^Advertising banner 3 x 1m MTS Technik$/i, () => ({ key: 'banner', nome: { it: 'Striscione pubblicitario MTS Technik 3 × 1 m', de: 'Werbebanner MTS Technik 3 × 1 m', fr: 'Banderole publicitaire MTS Technik 3 × 1 m', en: 'MTS Technik advertising banner 3 × 1 m' } })],
  [/^Air Freshner$/i, () => ({ key: 'air-freshener', nome: { it: 'Profumatore per auto MTS Technik', de: 'Lufterfrischer MTS Technik', fr: 'Désodorisant MTS Technik', en: 'MTS Technik air freshener' } })],
  [/^Cooler bag$/i, () => ({ key: 'cooler-bag', nome: { it: 'Borsa frigo MTS Technik', de: 'Kühltasche MTS Technik', fr: 'Sac isotherme MTS Technik', en: 'MTS Technik cooler bag' } })]
];

/** legge il pricelist MTS e lo confronta con le varianti MTS già in catalogo */
async function leggiMTSListino(file) {
  const righe = readXlsxObjects(file).map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [String(k).trim(), v])));
  const col = k => Object.keys(righe[0] || {}).find(h => h.toLowerCase().startsWith(k.toLowerCase()));
  const K = { code: col('Part number'), ean: col('EAN'), name: col('Name'), lordo: col('Recommended retail price (incl'), netto: col('Price after discount') };
  if (Object.values(K).some(x => !x)) { console.error(`✗ colonne del listino MTS non riconosciute: ${JSON.stringify(K)}`); process.exit(1); }
  const listino = new Map();
  for (const r of righe) {
    const code = bis(r[K.code]);
    if (!code) continue;
    if (listino.has(code)) { avvisa(code, 'codice ripetuto nel listino → tenuta la prima riga'); continue; }
    listino.set(code, { code, ean: bis(r[K.ean]), name: bis(r[K.name]), lordo: num(r[K.lordo]), netto: num(r[K.netto]) });
  }
  console.log(`  · ${path.basename(file)}: ${listino.size} codici`);

  const esistenti = await tutte('product_variants', 'id, sku, price, cost_price, product_id, products!inner(import_key, price_visible, created_at, updated_at)',
    q => q.like('products.import_key', 'mts:%'));
  const perSku = new Map(esistenti.map(v => [v.sku, v]));
  const tuttiSku = new Set((await tutte('product_variants', 'sku')).map(v => v.sku));
  const chiavi = new Set((await tutte('products', 'import_key', q => q.like('import_key', 'mts:%'))).map(p => p.import_key));

  // 1) codici già in catalogo: prezzi mancanti e prezzo netto (mai sovrascritti)
  const aggiornamenti = [], diversi = [];
  for (const [code, l] of listino) {
    const v = perSku.get(code);
    if (!v) continue;
    const upd = {};
    if (v.price == null && l.lordo != null) upd.price = l.lordo;
    if (v.cost_price == null && l.netto != null) upd.cost_price = l.netto;
    if (v.price != null && l.lordo != null && Math.abs(Number(v.price) - l.lordo) > 0.005) diversi.push(`${code}: catalogo ${fmt(Number(v.price))} / listino ${fmt(l.lordo)}`);
    if (Object.keys(upd).length) aggiornamenti.push({ id: v.id, sku: code, product_id: v.product_id, prodotto: v.products, ...upd });
  }

  // 2) codici nuovi
  const nuovi = [...listino.values()].filter(l => !tuttiSku.has(l.code));
  const giaAltrove = [...listino.values()].filter(l => tuttiSku.has(l.code) && !perSku.has(l.code));
  for (const l of giaAltrove) avvisa(l.code, 'codice già presente in un prodotto non MTS → non toccato');
  const source = { supplier: 'MTS Technik', file: path.basename(file), imported_at: new Date().toISOString(), price: 'RRP incl. 23% VAT EUR' };
  const perBase = new Map(), ricambi = new Map(), merch = new Map();
  for (const l of nuovi) {
    const tipo = l.name.replace(/\s*-\s*[^\s-]+$/, '').trim() || l.name;
    if (/^TEST\b/i.test(l.code) || /\bTEST\s*$/i.test(tipo) || /-\s*TEST\s*-/i.test(l.name)) { avvisa(l.code, 'articolo di prova del fornitore → non importato'); continue; }
    const prezzo = { price: l.lordo || null, cost_price: l.netto || null, supplier_ref: l.ean || null };
    let d = MTS_NUOVI.find(x => x.re.test(tipo) || x.re.test(l.name));
    // assetto a ghiera senza descrizione nel listino (es. MTSGWAU69-C): nella sua famiglia, col solo codice, senza inventare la serie
    if (!d && !bis(l.name) && /^X?MTSGW[A-Z]+\d+(-[A-Z]+)?$/.test(l.code)) {
      d = MTS_NUOVI.find(x => x.kind === 'ghiera');
      avvisa(l.code, 'assetto a ghiera senza descrizione nel listino → importato nella sua famiglia col solo codice (serie non indicata)');
    }
    if (d) {
      const base = d.base(l.code);
      const k = `mts:${d.kind}:${base}`;
      if (!perBase.has(k)) perBase.set(k, { d, base, key: k, esiste: chiavi.has(k), voci: [] });
      perBase.get(k).voci.push({ l, tipo, ...prezzo });
      continue;
    }
    const ric = MTS_RICAMBI.find(([re]) => re.test(tipo));
    if (ric) {
      if (!ricambi.has(ric[1])) ricambi.set(ric[1], { key: ric[1], label: ric[2], voci: [] });
      ricambi.get(ric[1]).voci.push({ l, tipo, ...prezzo });
      continue;
    }
    if (/^Z\d+$/.test(l.code)) {
      const hit = MTS_MERCH.map(([re, f]) => { const m = tipo.match(re); return m ? f(m) : null; }).find(Boolean);
      if (!hit) { avvisa(l.code, `articolo promozionale non previsto ("${l.name}") → non importato`); continue; }
      if (!merch.has(hit.key)) merch.set(hit.key, { ...hit, voci: [] });
      merch.get(hit.key).voci.push({ l, tipo, taglia: hit.taglia, ...prezzo });
      continue;
    }
    avvisa(l.code, `tipo di articolo MTS non previsto ("${l.name}") → non importato`);
  }

  const out = [];
  const suRichiesta = (label, cod) => ({
    it: `${label.it} MTS Technik, codice ${cod}. Compatibilità su richiesta: indica marca, modello, motore e anno del veicolo nel messaggio della richiesta.`,
    de: `${label.de} von MTS Technik, Artikelnummer ${cod}. Passend auf Anfrage: Geben Sie Marke, Modell, Motor und Baujahr Ihres Fahrzeugs in der Nachricht an.`,
    fr: `${label.fr} MTS Technik, référence ${cod}. Compatibilité sur demande : indiquez la marque, le modèle, le moteur et l'année du véhicule dans le message de votre demande.`,
    en: `MTS Technik ${label.en.charAt(0).toLowerCase() + label.en.slice(1)}, part number ${cod}. Fitment on request: state your vehicle's make, model, engine and year in the message of your request.`
  });
  for (const g of perBase.values()) {
    const { d } = g;
    g.voci.sort((a, b) => a.l.code.localeCompare(b.l.code));
    const varianti = g.voci.map(({ l, tipo, ...prezzo }) => {
      let lab = stesso(l.code), attributes = {}, attr4 = {};
      if (d.serie) {
        // serie normalizzata ("street" → Street, refuso "Stace" → Stance); senza serie solo il codice
        let s = (tipo.match(/Coilover Suspension (\w+)/i) || [])[1];
        if (s) s = /^stace$/i.test(s) ? 'Stance' : s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
        attributes = s ? { serie: s } : {};
        lab = stesso(s ? `${s} · ${l.code}` : l.code);
      } else if (d.asse || d.asseFR) {
        const asse = d.asseFR ? (/^Front/i.test(tipo) ? 'VA' : 'HA') : /VA$/.test(l.code) ? 'VA' : /HA$/.test(l.code) ? 'HA' : 'set';
        attributes = { asse: FORNITURA[asse].it };
        attr4 = { asse: FORNITURA[asse] };
        lab = FORNITURA[asse];
      } else if (d.kind === 'piastre') {
        const a = /\((front|rear)\)/i.exec(tipo);
        if (a) { const t = ASSE_EN[a[1].toLowerCase()]; lab = per4(l2 => `${l.code} · ${t[l2]}`); }
      }
      return { sku: l.code, label: lab.it, attributes, translations: trVariante(lab, attr4), ...prezzo };
    });
    const label = d.label;
    const nome = per4(l => accorcia(`${label[l]} ${g.base}`, 200));
    const breve = suRichiesta(label, g.base);
    out.push({
      ...prodottoSemplice({ key: g.key, category: d.cat, brand: 'MTS Technik', nome, breve, cat: { it: 'MTS Technik', de: 'MTS Technik', fr: 'MTS Technik', en: 'MTS Technik' }, sku: g.base, source, varianti: etichetteUniche(varianti) }),
      slug: slugify(`${label.it} ${g.base}`), __esiste: g.esiste
    });
  }
  for (const g of ricambi.values()) {
    g.voci.sort((a, b) => a.l.code.localeCompare(b.l.code, 'en', { numeric: true }));
    const varianti = g.voci.map(({ l, tipo, ...prezzo }) => {
      const asse = /\((?:(Front|Rear) Axle|(front|rear))\)/i.exec(tipo);
      const mm = /\((\d+)\s*mm\)/i.exec(tipo);
      const qual = asse ? ASSE_EN[(asse[1] || asse[2]).toLowerCase()] : mm ? stesso(`${mm[1]} mm`) : /hexaCOIL/i.test(tipo) ? stesso('hexaCOIL') : null;
      const lab = per4(x => [l.code, qual ? qual[x] : ''].filter(Boolean).join(' · '));
      return { sku: l.code, label: lab.it, attributes: {}, translations: trVariante(lab), ...prezzo };
    });
    const n = varianti.length;
    const L = g.label;
    const breve = {
      it: `${L.it} MTS Technik: ${n} ${n === 1 ? 'codice disponibile' : 'codici disponibili'}. Compatibilità e dati tecnici su richiesta: indica il codice o il tuo assetto nel messaggio della richiesta.`,
      de: `${L.de} von MTS Technik: ${n} ${n === 1 ? 'Artikelnummer' : 'Artikelnummern'}. Passform und technische Daten auf Anfrage: Nennen Sie die Nummer oder Ihr Fahrwerk in der Nachricht.`,
      fr: `${L.fr} MTS Technik : ${n} ${n === 1 ? 'référence disponible' : 'références disponibles'}. Compatibilité et données techniques sur demande : indiquez la référence ou votre suspension dans le message.`,
      en: `MTS Technik ${L.en.charAt(0).toLowerCase() + L.en.slice(1)}: ${n} part ${n === 1 ? 'number' : 'numbers'} available. Fitment and technical data on request: state the part number or your suspension in the message.`
    };
    out.push(prodottoSemplice({ key: `mts-ricambi:${g.key}`, category: 'ricambi-assetti', brand: 'MTS Technik', nome: per4(l => `${L[l]} MTS Technik`), breve, cat: CAT_TXT.ricambi, sku: `MTS-${g.key}`, source, varianti: etichetteUniche(varianti) }));
  }
  for (const g of merch.values()) {
    g.voci.sort((a, b) => ordTaglia(a.taglia) - ordTaglia(b.taglia) || a.l.code.localeCompare(b.l.code));
    const conTaglia = g.voci.every(v => v.taglia);
    const varianti = g.voci.map(({ l, taglia, tipo, ...prezzo }) => ({ sku: l.code, label: taglia || l.code, attributes: taglia ? { taglia } : {}, translations: {}, ...prezzo }));
    const n = varianti.length;
    const breve = per4(l => [
      { it: 'Articolo ufficiale MTS Technik.', de: 'Offizieller MTS-Technik-Artikel.', fr: 'Article officiel MTS Technik.', en: 'Official MTS Technik item.' }[l],
      conTaglia && n > 1 ? { it: `Misure: ${varianti.map(v => v.label).join(', ')}.`, de: `Grössen: ${varianti.map(v => v.label).join(', ')}.`, fr: `Tailles : ${varianti.map(v => v.label).join(', ')}.`, en: `Sizes: ${varianti.map(v => v.label).join(', ')}.` }[l] : '',
      !conTaglia && n > 1 ? { it: `${n} varianti (codici ${varianti[0].sku}–${varianti.at(-1).sku}): indica taglia o colore nel messaggio della richiesta.`, de: `${n} Varianten (Nummern ${varianti[0].sku}–${varianti.at(-1).sku}): Geben Sie Grösse oder Farbe in der Nachricht an.`, fr: `${n} variantes (références ${varianti[0].sku}–${varianti.at(-1).sku}) : indiquez la taille ou la couleur dans le message.`, en: `${n} variants (codes ${varianti[0].sku}–${varianti.at(-1).sku}): state the size or colour in the message.` }[l] : ''
    ].filter(Boolean).join(' '));
    out.push(prodottoSemplice({ key: `mts-merch:${slugify(g.key)}`, category: 'abbigliamento-gadget', brand: 'MTS Technik', nome: g.nome, breve, cat: CAT_TXT.gadget, sku: `MTS-${slugify(g.key)}`, source, varianti }));
  }
  return { prodotti: out, aggiornamenti, diversi, nuovi: nuovi.length };
}

/** prezzi mancanti e prezzi netti delle varianti MTS già in catalogo (mai sovrascritti) */
async function scriviPrezziMTS(aggiornamenti) {
  let n = 0;
  for (const blocco of chunks(aggiornamenti, 50)) {
    await Promise.all(blocco.map(async u => {
      const upd = {};
      if (u.price != null) upd.price = u.price;
      if (u.cost_price != null) upd.cost_price = u.cost_price;
      let q = db.from('product_variants').update(upd).eq('id', u.id);
      if (upd.price != null) q = q.is('price', null);
      if (upd.cost_price != null && upd.price == null) q = q.is('cost_price', null);
      must(await q, `prezzi ${u.sku}`);
    }));
    n += blocco.length;
    process.stdout.write(`\r  prezzi MTS aggiornati: ${n}/${aggiornamenti.length}`);
  }
  if (aggiornamenti.length) process.stdout.write('\n');
  // prodotti importati senza alcun prezzo che ora ne hanno uno: prezzo visibile
  // (solo se nessuno li ha modificati dal pannello dopo l'import)
  const ids = [...new Set(aggiornamenti.filter(u => u.price != null && u.prodotto && !u.prodotto.price_visible).map(u => u.product_id))];
  let visibili = 0;
  for (const id of ids) {
    const p = aggiornamenti.find(u => u.product_id === id).prodotto;
    if (new Date(p.updated_at) - new Date(p.created_at) > 10 * 60 * 1000) { avvisa(id, 'prodotto modificato dal pannello: visibilità del prezzo lasciata com\'è'); continue; }
    must(await db.from('products').update({ price_visible: true }).eq('id', id).eq('price_visible', false), 'visibilità prezzo');
    visibili++;
  }
  return visibili;
}

/* ---------- CSV (";" o "," e campi tra virgolette su più righe) ---------- */
function parseCsv(text, sep = ';') {
  text = text.replace(/^﻿/, '');
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(c => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); if (row.some(c => c.trim() !== '')) rows.push(row); }
  const head = rows.shift().map(h => h.trim());
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

/* ============================================================
   AEROTECHNIK (shop.aerotechnik.ch) — prezzi in CHF, IVA inclusa
   (il fornitore li dà già finali: nessuna maggiorazione).
     cerchi:  un prodotto per modello + colore, le misure come varianti,
              compatibilità dai ≈ 350 000 abbinamenti del fornitore;
     Remus:   un prodotto per articolo (scarichi auto e moto);
     giacenze: Bestand > 0 o "20+" → disponibile, altrimenti su ordinazione.
   ============================================================ */
const AERO_FOTO = 'https://shop.aerotechnik.ch/images/produkt/';
const AERO_FILE = {
  felgen: 'felgen_stammdaten.csv', anwendungen: 'felgenanwendungen.csv', pw: 'remus_pw_stammdaten.csv',
  moto: 'remus_moto_stammdaten.csv', bestand: 'bestand_aero.csv'
};
/** cartella o elenco di file → { felgen, anwendungen, pw, moto, bestand } (percorsi) */
function fileAerotechnik(lista) {
  const out = {};
  const tutti = lista.flatMap(p => (fs.existsSync(p) && fs.statSync(p).isDirectory() ? fs.readdirSync(p).map(f => path.join(p, f)) : [p]));
  for (const f of tutti) for (const [k, nome] of Object.entries(AERO_FILE)) if (path.basename(f).toLowerCase() === nome) out[k] = f;
  return out;
}
const fotoAero = nomi => [...new Set(nomi.map(bis).filter(Boolean))].map(n => /^https?:\/\//.test(n) ? n : AERO_FOTO + encodeURI(n));
const PREZZO_CERCHIO_IVA = { it: 'Prezzo per cerchio, IVA inclusa.', de: 'Preis pro Felge, inkl. MWST.', fr: 'Prix par jante, TVA incluse.', en: 'Price per wheel, including VAT.' };
const ALTRE_VERSIONI = { it: 'Altre versioni', de: 'Andere Ausführungen', fr: 'Autres versions', en: 'Other versions' };
const NOTE_GENERALI = { it: 'Note di montaggio (valide per tutti i veicoli)', de: 'Montagehinweise (für alle Fahrzeuge)', fr: 'Remarques de montage (pour tous les véhicules)', en: 'Fitting notes (valid for all vehicles)' };

/** raccoglitore di veicoli e note di montaggio (formato di scrivi()) */
function nuovoArchivioAero() {
  const veicoli = new Map();
  const testi = { note: new Map(), info: new Map() };
  const trad = Object.fromEntries(['it', 'fr', 'en'].map(l => [l, { note: {}, info: {} }]));   // come lo legge scrivi()
  return {
    veicoli, testi, trad,
    /** registra una nota { it, de, fr, en } e restituisce la chiave (testo tedesco) */
    nota(t4) {
      if (!t4) return null;
      if (!testi.note.has(t4.de)) { testi.note.set(t4.de, ''); for (const l of ['it', 'fr', 'en']) trad[l].note[t4.de] = t4[l]; }
      return t4.de;
    },
    veicolo(v) {
      const key = v.key;
      if (!veicoli.has(key)) {
        veicoli.set(key, {
          make: v.make, model: v.model, make_slug: slugify(v.make), model_slug: slugify(v.model), engine: v.engine || '', type_code: v.type_code || '',
          years: v.years || '', year_from: v.year_from ?? null, year_to: v.year_to ?? null, power_kw: v.power_kw ?? null,
          power_hp: v.power_kw ? Math.round(v.power_kw * 1.35962) : null, ccm: v.ccm ?? null, body: v.body || '', drive: '', fuel: v.fuel || '',
          codes: new Set(), key
        });
      }
      return key;
    }
  };
}

/** note di asse e distanziali da un insieme di righe "VA\tHA\tdistanziale ant.\tdistanziale post." */
function noteTecnicheAero(firme) {
  let ant = false, post = false;
  const F = new Set(), R = new Set();
  for (const s of firme) {
    const [va, ha, fd, rd] = s.split('\t');
    if (va === '1') { ant = true; F.add(fd); }
    if (ha === '1') { post = true; R.add(rd); }
  }
  const out = [];
  if (ant && !post) out.push(SOLO_ANT);
  if (post && !ant) out.push(SOLO_POST);
  const uguali = F.size === R.size && [...F].every(x => R.has(x));
  if (ant && post && uguali) out.push(notaDistanziali('both', F));
  else { if (ant) out.push(notaDistanziali('front', F)); if (post) out.push(notaDistanziali('rear', R)); }
  return out.filter(Boolean);
}

/** cerchi: felgen_stammdaten + felgenanwendungen */
function leggiCerchiAero(f, disp, arch) {
  const { head, rows } = leggiCsv(f.felgen);
  const c = n => { const i = head.indexOf(n); if (i < 0) { console.error(`✗ ${AERO_FILE.felgen}: manca la colonna ${n}`); process.exit(1); } return i; };
  const I = Object.fromEntries(['Artikelnummer', 'Name', 'Design', 'Farbe', 'Breite', 'Durchmesser', 'Nabe', 'Lochzahl', 'Lochkreis1', 'Lochkreis2', 'ET', 'TYP', 'Preis', 'Bild1', 'Bild2', 'Bild3'].map(n => [n, c(n)]));
  const art = new Map();
  for (const r of rows) {
    const a = bis(r[I.Artikelnummer]);
    if (!a) continue;
    if (art.has(a)) { avvisa(a, 'codice ripetuto in felgen_stammdaten → tenuta la prima riga'); continue; }
    art.set(a, r);
  }
  console.log(`  · ${AERO_FILE.felgen}: ${rows.length} righe → ${art.size} cerchi`);

  // abbinamenti: un solo passaggio sul file (≈ 90 MB)
  const carico = new Map();
  const abb = new Map();          // `${art}\t${chiave veicolo}` → Map(nota Hinweis | '' → { h, firme:Set })
  const cacheV = new Map();       // Marke|Typ|Modell|Hinweis → { key, h }
  let nRighe = 0, nNote = 0, invertiti = new Set();
  if (f.anwendungen) {
    const it = csvRighe(fs.readFileSync(f.anwendungen, 'utf8'));
    const h = it.next().value.map(x => x.trim());
    const J = Object.fromEntries(['Marke', 'Typ', 'Modell', 'Hinweis', 'VA', 'HA', 'VA Scheibe', 'VA Scheibe ArtNr', 'HA Scheibe', 'HA Scheibe ArtNr', 'Artikelnummer', 'Traglast']
      .map(n => { const i = h.indexOf(n); if (i < 0) { console.error(`✗ ${AERO_FILE.anwendungen}: manca la colonna ${n}`); process.exit(1); } return [n, i]; }));
    for (const r of it) {
      nRighe++;
      const a = bis(r[J.Artikelnummer]);
      if (!art.has(a)) continue;
      const tl = num(r[J.Traglast]);
      if (tl && !carico.has(a)) carico.set(a, tl);
      const marke = bis(r[J.Marke]), typ = bis(r[J.Typ]), modell = bis(r[J.Modell]), hinw = bis(r[J.Hinweis]);
      const ck = `${marke}|${typ}|${modell}|${hinw}`;
      let cv = cacheV.get(ck);
      if (!cv) {
        const make = marcaVeicolo(marke);
        const per = soloPeriodo(hinw);
        const v = veicoloCerchio(make, typ, modell, per);
        if (v.invertito) invertiti.add(`${marke} ${typ} ${modell} → ${v.years}`);
        const key = `aero:f:${slugify(make)}:${slugify(v.model)}:${slugify(v.engine) || '-'}:${slugify(v.years) || '-'}`;
        arch.veicolo({ ...v, make, key });
        const hn = !per && hinw && !hinweisRidondante(hinw, marke, typ, modell) ? notaHinweis(hinw) : null;
        cv = { key, h: hn };
        cacheV.set(ck, cv);
      }
      const k = `${a}\t${cv.key}`;
      let g = abb.get(k);
      if (!g) abb.set(k, g = new Map());
      const hk = cv.h ? cv.h.de : '';
      let e = g.get(hk);
      if (!e) g.set(hk, e = { h: cv.h, firme: new Set() });
      e.firme.add(`${bis(r[J.VA])}\t${bis(r[J.HA])}\t${distanziale(r[J['VA Scheibe']], r[J['VA Scheibe ArtNr']])}\t${distanziale(r[J['HA Scheibe']], r[J['HA Scheibe ArtNr']])}`);
    }
    console.log(`  · ${AERO_FILE.anwendungen}: ${nRighe} righe → ${abb.size} abbinamenti cerchio-veicolo, ${arch.veicoli.size} veicoli`);
    for (const x of invertiti) avvisa('periodo', `${x}: anno di fine prima dell'inizio nel listino (refuso del fornitore), periodo corretto`);
  } else avvisa('compatibilità', `manca ${AERO_FILE.anwendungen}: cerchi importati senza veicoli compatibili`);

  // note per abbinamento (art + veicolo)
  const notePer = new Map();   // art → Map(vehicleKey → [t4])
  for (const [k, g] of abb) {
    const [a, vk] = k.split('\t');
    const gruppi = [...g.values()];
    const tech = gruppi.map(x => noteTecnicheAero(x.firme));
    const firme = tech.map(t => t.map(n => n.de).sort().join('\n'));
    const note = [];
    if (new Set(firme).size <= 1) { for (const x of gruppi) if (x.h) note.push(x.h); note.push(...(tech[0] || [])); }
    else gruppi.forEach((x, i) => {
      const pre = x.h || ALTRE_VERSIONI;
      if (x.h && !tech[i].length) note.push(x.h);
      for (const n of tech[i]) note.push(per4(l => `${pre[l]} – ${n[l]}`));
    });
    const uniche = [...new Map(note.map(n => [n.de, n])).values()];
    if (!notePer.has(a)) notePer.set(a, new Map());
    notePer.get(a).set(vk, uniche);
  }

  // prodotti: marca + modello + colore
  const gruppi = new Map();
  for (const [a, r] of art) {
    const design = bis(r[I.Design]).replace(/\s+/g, ' ');
    const sp = design.indexOf(' ');
    const b = (sp < 0 ? design : design.slice(0, sp)).toUpperCase();
    const brand = MARCHE_CERCHI[b] || titleCase(b);
    if (!MARCHE_CERCHI[b]) avvisa(a, `marca "${b}" non prevista → "${brand}"`);
    const model = modelloCerchio(sp < 0 ? '' : design.slice(sp + 1)) || bis(r[I.Name]);
    const k = chiaveColore(r[I.Farbe]);
    const gk = `${brand}|${model}|${k}`;
    if (!gruppi.has(gk)) gruppi.set(gk, { brand, model, k, farbe: bis(r[I.Farbe]), righe: [] });
    gruppi.get(gk).righe.push([a, r]);
  }
  const out = [];
  let nFit = 0, conPrefisso = 0;
  for (const g of gruppi.values()) {
    const fin = coloreAero(g.k) || finituraEn(g.k, `${g.brand} ${g.model}`) || { ...stesso(g.farbe), colore: null };
    if (!fin.colore) avvisa(`${g.brand} ${g.model}`, `colore "${g.farbe}" senza colore di base: il prodotto non compare nel filtro per colore`);
    // forgiato: tutto il modello (Design "… FORGED …") o solo alcune misure ("CORSPEED ATMOS FORGED 10.5x23")
    const forgiate = new Set(g.righe.filter(([, r]) => /forged/i.test(g.model) || extraNomeCerchio(r[I.Name]).forgiato).map(([a]) => a));
    const forgiato = forgiate.size === g.righe.length;
    const tipi = new Set();
    const varianti = g.righe.map(([a, r]) => {
      const ex = extraNomeCerchio(r[I.Name]);
      if (!forgiato && forgiate.has(a)) ex.extra = ex.extra ? per4(l => `${ex.extra[l]} · ${TECNO_EN.FORGED[l].toLowerCase()}`) : per4(l => TECNO_EN.FORGED[l].toLowerCase());
      const pcds = [pcdNorm(`${bis(r[I.Lochzahl])}x${bis(r[I.Lochkreis1])}`), bis(r[I.Lochkreis2]) ? pcdNorm(`${bis(r[I.Lochzahl])}x${bis(r[I.Lochkreis2])}`) : null].filter(Boolean);
      if (!pcds.length) avvisa(a, `foratura "${r[I.Lochzahl]}x${r[I.Lochkreis1]}" non riconosciuta`);
      const t = tipoOmologazione(r[I.TYP]);
      if (t) tipi.add(t);
      const at = {
        diametro: num(r[I.Durchmesser]), larghezza: num(r[I.Breite]), foratura: [...new Set(pcds)].sort(cmpPcd).join(', '),
        et: num(r[I.ET]), foro_centrale: num(r[I.Nabe]), carico: carico.get(a) ?? null, profilo: ex.profilo
      };
      for (const x of Object.keys(at)) if (at[x] == null || at[x] === '') delete at[x];
      const lab = etichettaCerchio(at, pcds.length, ex.extra, false);
      const prezzo = num(r[I.Preis]);
      return {
        sku: a, label: lab.it, attributes: at, translations: trVariante(lab), price: prezzo > 0 ? prezzo : null, cost_price: null,
        availability: disp(a), supplier_ref: a, __foto: [r[I.Bild1], r[I.Bild2], r[I.Bild3]]
      };
    });
    const vs = ordinaCerchi(etichetteUniche(varianti));
    const primo = vs.find(v => bis(v.__foto[0])) || vs[0];
    const foto = fotoAero(primo.__foto);
    for (const v of vs) delete v.__foto;
    const key = `aero:cerchi:${slugify(g.brand)}:${slugify(g.model)}:${slugify(g.k)}`;
    const p = prodottoCerchio({
      key, brand: g.brand, model: g.model, finIt: fin.it, finTr: { de: fin.de, fr: fin.fr, en: fin.en }, colore: fin.colore,
      varianti: vs, currency: 'CHF', priceVisible: vs.some(v => v.price != null),
      source: { supplier: 'Aerotechnik', file: AERO_FILE.felgen, imported_at: new Date().toISOString(), price: 'Preis CHF, IVA inclusa', foto },
      skuBase: `AERO-${slugify(g.brand)}-${slugify(g.model)}-${slugify(g.k)}`,
      specs: [spec('tecnologia', forgiato ? TECNO_EN.FORGED : null), spec('tipoGutachten', [...tipi].join(' · ') || null)]
    });
    if (vs.some(v => v.price != null)) aggiungiFrase(p, PREZZO_CERCHIO_IVA);

    // compatibilità: per veicolo, note diverse tra le misure → prefisso con la misura
    const label4 = new Map(vs.map(v => [v.sku, { it: v.label, ...Object.fromEntries(ALTRE.map(l => [l, v.translations?.[l]?.label || v.label])) }]));
    const perVeicolo = new Map();
    for (const v of vs) for (const [vk, note] of notePer.get(v.sku) || []) {
      if (!perVeicolo.has(vk)) perVeicolo.set(vk, []);
      perVeicolo.get(vk).push({ sku: v.sku, note });
    }
    const righe = [];
    for (const [vk, lista] of perVeicolo) {
      const comuni = lista.length > 1 ? new Set(lista[0].note.map(n => n.de).filter(d => lista.every(x => x.note.some(n => n.de === d)))) : null;
      for (const x of lista) {
        const note = x.note.map(n => {
          if (!comuni || comuni.has(n.de)) return n;
          conPrefisso++;
          const lb = label4.get(x.sku);
          return per4(l => `${lb[l]}: ${n[l]}`);
        });
        righe.push({ sku: x.sku, vehicleKey: vk, note });
      }
    }
    // note presenti in tutte le righe: il sito le considera generali (le nasconde) → vanno in descrizione
    if (righe.length) {
      const tutte = righe[0].note.filter(n => righe.every(r => r.note.some(m => m.de === n.de)));
      if (tutte.length) {
        const testo = per4(l => `${NOTE_GENERALI[l]}:\n${tutte.map(n => `• ${n[l]}`).join('\n')}`);
        p.description = testo.it;
        for (const l of ALTRE) (p.translations[l] = p.translations[l] || {}).description = testo[l];
      }
    }
    p.fitments = righe.map(r => ({
      sku: r.sku, vehicleKey: r.vehicleKey, lowering_front: '', lowering_rear: '', axle_load_front: '', axle_load_rear: '',
      info: null, notes: r.note.map(n => arch.nota(n))
    }));
    nFit += p.fitments.length;
    out.push(p);
  }
  console.log(`  cerchi: ${out.length} prodotti, ${art.size} misure, ${nFit} compatibilità (${conPrefisso} note riferite a una sola misura)`);
  return out;
}

/** lettura completa: { prodotti, extra } */
function leggiAerotechnik(lista) {
  const f = fileAerotechnik(lista);
  const mancano = Object.keys(AERO_FILE).filter(k => !f[k]);
  if (mancano.length) console.log(`  ! file non trovati: ${mancano.map(k => AERO_FILE[k]).join(', ')}`);
  const giac = f.bestand ? leggiGiacenze(f.bestand) : new Map();
  if (f.bestand) console.log(`  · ${AERO_FILE.bestand}: ${giac.size} codici, ${[...giac.values()].filter(Boolean).length} disponibili`);
  const disp = a => (giac.get(a) ? 'in_stock' : 'on_order');
  const arch = nuovoArchivioAero();
  const prodotti = [];
  if (f.felgen) prodotti.push(...leggiCerchiAero(f, disp, arch));
  if (f.pw) prodotti.push(...leggiRemusPW(f, disp, arch));
  if (f.moto) {
    const moto = leggiRemusMoto(f, disp, arch);
    // codici presenti in entrambi i listini Remus: nel PW sono righe spoglie (nome generico, nessun veicolo),
    // la scheda moto è completa → il codice resta solo al prodotto moto
    const skuMoto = new Set(moto.flatMap(p => p.varianti.map(v => v.sku)));
    for (let i = prodotti.length - 1; i >= 0; i--) {
      const p = prodotti[i];
      if (!p.import_key.startsWith('aero:remus:') ||!p.varianti.some(v => skuMoto.has(v.sku))) continue;
      p.varianti = p.varianti.filter(v => !skuMoto.has(v.sku));
      if (p.fitments) p.fitments = p.fitments.filter(x => !skuMoto.has(x.sku));
      if (!p.varianti.length) prodotti.splice(i, 1);
    }
    prodotti.push(...moto);
  }
  if (process.env.AERO_DEBUG) {
    const d = process.env.AERO_DEBUG;
    const nl = s => String(s || '').replace(/\n/g, ' ⏎ ');
    fs.writeFileSync(`${d}/veicoli.txt`, [...arch.veicoli.values()].map(v => `${v.make} | ${v.model} | ${v.engine} | ${v.type_code} | ${v.years} | ${v.power_kw ?? ''} | ${v.body} | ${v.fuel} | ${v.key}`).sort().join('\n'));
    fs.writeFileSync(`${d}/note.txt`, [...arch.testi.note.keys()].map(de => `${de}\n   it: ${arch.trad.it.note[de]}\n   fr: ${arch.trad.fr.note[de]}\n   en: ${arch.trad.en.note[de]}`).join('\n'));
    fs.writeFileSync(`${d}/prodotti.txt`, prodotti.map(p => [`[${p.category}] ${p.name} · ${p.import_key} · ${p.sku} · ${p.availability} · ${p.price_visible}`,
      `   de: ${p.translations.de?.name}`, `   fr: ${p.translations.fr?.name}`, `   en: ${p.translations.en?.name}`,
      `   breve: ${p.short_description}`, `   de: ${p.translations.de?.short_description}`, `   en: ${p.translations.en?.short_description}`,
      p.description ? `   descr: ${nl(p.description)}` : '', p.translations.de?.description ? `   descr de: ${nl(p.translations.de.description)}` : '',
      p.translations.en?.description ? `   descr en: ${nl(p.translations.en.description)}` : '',
      `   attr: ${JSON.stringify(p.attributes)} ${JSON.stringify(p.translations.en?.attributes || {})}`,
      ...(p.specs || []).map(s => `   spec ${s.label}: ${s.value}`), ...(p.translations.en?.specs || []).map(s => `   spec en ${s.label}: ${s.value}`),
      `   foto: ${(p.source.foto || []).join(' ')}`,
      ...p.varianti.slice(0, 5).map(v => `   - ${v.sku} | ${v.label} | en: ${v.translations?.en?.label || ''} | ${v.price ?? '—'} | ${v.availability} | ${JSON.stringify(v.attributes)}`),
      p.varianti.length > 5 ? `   … ${p.varianti.length} varianti` : '',
      ...(p.fitments || []).slice(0, 4).map(f => `   ~ ${f.sku} → ${f.vehicleKey} | ${f.notes.join(' ‖ ')}`),
      p.fitments?.length > 4 ? `   ~ … ${p.fitments.length} compatibilità` : ''].filter(Boolean).join('\n')).join('\n'));
    console.log(`  (debug: ${arch.testi.note.size} note in ${d})`);
  }
  return { prodotti, extra: { veicoli: [...arch.veicoli.values()], testi: arch.testi, trad: arch.trad }, giac };
}

/*AERO-REMUS*/
const PER4 = { it: 'per', de: 'für', fr: 'pour', en: 'for' };
const KIT_TESTO = { it: 'Componenti del kit', de: 'Lieferumfang', fr: 'Contenu du kit', en: 'Kit contents' };
const COD_TESTO = { it: 'cod.', de: 'Art.-Nr.', fr: 'réf.', en: 'part no.' };
const COMPONENTE_T = { it: 'Componente', de: 'Teil', fr: 'Pièce', en: 'Part', ignoto: false };
const OMOLOGAZIONE_CE = { it: 'CE', de: 'EG', fr: 'CE', en: 'EC' };
const CAT_SCARICHI = {
  auto: { it: 'Scarichi auto', de: 'Auspuffanlagen Auto', fr: 'Échappements auto', en: 'Car exhausts' },
  moto: { it: 'Scarichi moto', de: 'Auspuffanlagen Motorrad', fr: 'Échappements moto', en: 'Motorcycle exhausts' }
};
const minuscola = s => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
/** opzione Remus "Etichetta: CODICE" → { lab, cod } (codice ripetuto e "Part: 045014 1500" ripuliti) */
function opzioneRemus(o) {
  const m = o.match(/^(.*?):\s*([^:]+)$/);
  let lab = m ? m[1].trim() : o, cod = m ? m[2].trim() : '';
  if (cod && lab.endsWith(`: ${cod}`)) lab = lab.slice(0, -(cod.length + 2)).trim();
  if (/^Part\b/i.test(lab)) lab = '';
  return { lab, cod };
}
/** elenco breve dei veicoli per il nome di un componente: "BMW M3 (G80), M4 (G82) …" */
function riassuntoVeicoli(vs) {
  const perMarca = new Map();
  for (const v of vs) { if (!perMarca.has(v.make)) perMarca.set(v.make, new Set()); perMarca.get(v.make).add(v.model); }
  const parti = [];
  let n = 0, tot = 0;
  for (const [mk, ms] of perMarca) {
    tot += ms.size;
    const lst = [...ms].slice(0, Math.max(0, 3 - n));
    if (lst.length) { parti.push(`${mk} ${lst.join(', ')}`); n += lst.length; }
  }
  return parti.join(', ') + (tot > n ? ' …' : '');
}
/** nomi uguali in più prodotti → in coda ciò che li distingue (i componenti diversi, terminali per primi), altrimenti il codice.
 *  p.__comp: [{ t: {it,de,fr,en}, cod, tipo }] (non salvato) */
function nomiUnici(prodotti) {
  const g = new Map();
  for (const p of prodotti) { if (!g.has(p.name)) g.set(p.name, []); g.get(p.name).push(p); }
  let nComp = 0, nCod = 0;
  const testo = (lista, l) => lista.map(x => (l === 'de' ? x.t[l] : minuscola(x.t[l]))).join(' + ');
  const aggiungi = (p, suff) => {
    const sep = p.name.includes(' – ') ? ' · ' : ' – ';
    p.name = conCoda(p.name, sep, suff.it, 200);
    p.slug = slugify(p.name);
    for (const l of ALTRE) if (p.translations[l]?.name) p.translations[l].name = conCoda(p.translations[l].name, sep, suff[l], 200);
  };
  for (const ps of g.values()) {
    if (ps.length < 2) continue;
    const comuni = new Set((ps[0].__comp || []).map(x => x.cod).filter(c => ps.every(p => (p.__comp || []).some(x => x.cod === c))));
    const diversi = ps.map(p => (p.__comp || []).filter(x => !comuni.has(x.cod)));
    // prima solo i terminali (gli adattatori che li accompagnano non servono a distinguere), poi tutto
    const prova = filtro => diversi.map(d => per4(l => testo(d.filter(filtro), l)));
    const distinti = suff => new Set(suff.map(s => s.it)).size;
    let suff = prova(x => x.tipo === 'terminali');
    if (!(suff.every(s => s.it) && distinti(suff) === ps.length)) { const s2 = prova(() => true); if (distinti(s2) > distinti(suff)) suff = s2; }
    ps.forEach((p, i) => { if (suff[i].it) { aggiungi(p, suff[i]); nComp++; } });
    // ancora uguali (stessi componenti con codici diversi): il codice articolo
    const ancora = new Map();
    for (const p of ps) { if (!ancora.has(p.name)) ancora.set(p.name, []); ancora.get(p.name).push(p); }
    for (const qs of ancora.values()) if (qs.length > 1) for (const p of qs) { aggiungi(p, stesso(p.varianti[0].sku)); nCod++; }
  }
  for (const p of prodotti) delete p.__comp;
  nCod += codiceSeUguali(prodotti);
  return { nComp, nCod };
}

/** Ultima garanzia, lingua per lingua: nomi ancora uguali (anche diventati
 *  uguali accorciandoli a 200 caratteri) → in coda il codice articolo. */
function codiceSeUguali(prodotti) {
  let n = 0;
  for (const l of L4) {
    const nomeDi = p => (l === 'it' ? p.name : p.translations[l]?.name);
    const g = new Map();
    for (const p of prodotti) { const k = nomeDi(p); if (!k) continue; if (!g.has(k)) g.set(k, []); g.get(k).push(p); }
    for (const ps of g.values()) {
      if (ps.length < 2) continue;
      for (const p of ps) {
        const cod = p.varianti[0].sku;
        if (l === 'it') { p.name = conCoda(p.name, ' · ', cod, 200); p.slug = slugify(p.name); }
        else p.translations[l].name = conCoda(p.translations[l].name, ' · ', cod, 200);
        n++;
      }
    }
  }
  return n;
}

/** Remus auto: remus_pw_stammdaten (nomi e componenti in inglese) */
function leggiRemusPW(f, disp, arch) {
  const { head, rows } = leggiCsv(f.pw);
  const c = n => { const i = head.indexOf(n); if (i < 0) { console.error(`✗ ${AERO_FILE.pw}: manca la colonna ${n}`); process.exit(1); } return i; };
  const I = { art: c('Artikelnummer'), nome: c('Name'), descr: c('Beschreibung'), prezzo: c('Listenpreis (exkl)') };
  const iFoto = head.map((h, i) => (/^Bild \d$/.test(h) ? i : -1)).filter(i => i >= 0);
  const iOpz = head.map((h, i) => (h.startsWith('Option') ? i : -1)).filter(i => i >= 0);
  const iVei = head.map((h, i) => (h.startsWith('Fahrzeug') ? i : -1)).filter(i => i >= 0);
  const visti = new Set(), scartati = new Set(), ignoti = new Map();
  const segnaIgnoto = (s, a) => { if (s && !ignoti.has(s)) ignoti.set(s, a); };
  const radice = cod => String(cod).split('-')[0];
  // impianto = nome "… for <veicolo>"; "Racing Sport Exhaust" o "Cat-Back System" da soli sono pezzi di ricambio
  const impianto = s => { if (/^Part\b/i.test(s)) return null; const t = testaPW(s); return t && t.perChi ? t : null; };

  // 1) lettura righe
  const rec = [];
  for (const r of rows) {
    const art = bis(r[I.art]);
    if (!art) continue;
    if (visti.has(art)) { avvisa(art, `codice ripetuto in ${AERO_FILE.pw} → tenuta la prima riga`); continue; }
    visti.add(art);
    let nome = pulito(r[I.nome]);
    const descr = pulito(r[I.descr]);
    // impianti col nome di un loro componente ("Part: 751024 1000", "Non-resonated RACING cat-back-section"):
    // il nome vero è all'inizio della descrizione
    if (!impianto(nome) && descr && descr.toLowerCase() !== nome.toLowerCase()) {
      const primo = configPW(nome, descr).primo;
      if (impianto(primo)) nome = primo;
    }
    const pr = num(r[I.prezzo]);
    const veic = new Map();
    for (const i of iVei) {
      const raw = pulito(r[i]);
      if (!raw) continue;
      const v = veicoloPW(raw);
      if (!v) { scartati.add(raw); continue; }
      const key = `aero:r:${slugify(v.make)}:${slugify(v.model)}:${slugify(v.engine) || '-'}:${slugify(v.years) || '-'}:${v.power_kw ?? '-'}${v.type_code ? ':' + slugify(v.type_code) : ''}`;
      arch.veicolo({ ...v, key });
      veic.set(key, v);
    }
    const visteOpz = new Set();
    const comp = [];
    for (const i of iOpz) {
      const o = pulito(r[i]);
      if (!o || visteOpz.has(o)) continue;
      visteOpz.add(o);
      const { lab, cod } = opzioneRemus(o);
      const t = lab ? traduciComponente(lab) : COMPONENTE_T;
      if (t.ignoto) segnaIgnoto(lab, art);
      comp.push({ t, cod, lab, tipo: lab ? tipoComponente(lab) : 'accessori' });
    }
    rec.push({ art, nome, descr, price: pr > 0 ? pr : null, veic, comp, th: impianto(nome), foto: fotoAero(iFoto.map(i => r[i])), derivati: false });
  }

  // 2) veicoli mancanti, ricavati dal listino stesso:
  //    impianto senza veicoli → quelli degli impianti con lo stesso "for …";
  //    componente senza veicoli → quelli degli impianti dello stesso codice base che lo contengono (185016-1500 in 185016-1000-x)
  const perChi = new Map(), perComp = new Map();
  for (const x of rec) {
    if (!x.veic.size) continue;
    if (x.th?.perChi) { if (!perChi.has(x.th.perChi)) perChi.set(x.th.perChi, new Map()); for (const [k, v] of x.veic) perChi.get(x.th.perChi).set(k, v); }
    if (x.th) for (const cp of x.comp) {
      if (!cp.cod || radice(cp.cod) !== radice(x.art)) continue;
      if (!perComp.has(cp.cod)) perComp.set(cp.cod, new Map());
      for (const [k, v] of x.veic) perComp.get(cp.cod).set(k, v);
    }
  }
  let nDaNome = 0, nDaKit = 0;
  for (const x of rec) {
    if (x.veic.size) continue;
    const da = x.th ? perChi.get(x.th.perChi) : perComp.get(x.art);
    if (da?.size) { x.veic = new Map(da); x.derivati = true; if (x.th) nDaNome++; else nDaKit++; }
  }

  // 3) prodotti
  const out = [];
  let nFit = 0, nImpianti = 0;
  for (const x of rec) {
    const { art, nome, descr, th, comp, veic } = x;
    const ce = /\bEC\b/.test(nome) || comp.some(cp => /\bEC\b/.test(cp.lab));
    let tipo, nome4, breve4;
    if (th) {
      nImpianti++;
      tipo = th.tipo;
      const { config } = configPW(nome, descr);
      const cfg = config ? traduciConfig(config) : null;
      for (const s of cfg?.ignoti || []) segnaIgnoto(s, art);
      const q = th.qualifica ? traduciComponente(th.qualifica) : null;
      const coda = per4(l => [q ? minuscola(q[l]) : '', cfg ? cfg[l] : ''].filter(Boolean).join(' · '));
      const chi = th.perChi;
      const base = {
        it: `${th.testa.it} Remus${chi ? ` per ${chi}` : ''}`, de: `Remus ${th.testa.de}${chi ? ` für ${chi}` : ''}`,
        fr: `${th.testa.fr} Remus${chi ? ` pour ${chi}` : ''}`, en: `Remus ${minuscola(th.testa.en)}${chi ? ` for ${chi}` : ''}`
      };
      nome4 = per4(l => (coda[l] ? `${base[l]} – ${coda[l]}` : base[l]));
      const n = comp.length;
      breve4 = {
        it: `${th.testa.it} originale Remus${chi ? ` per ${chi}` : ''}.${coda.it ? ` Configurazione: ${coda.it}.` : ''}${n ? ` Il kit comprende ${n === 1 ? '1 componente' : `${n} componenti`}, elencati nella descrizione.` : ''}`,
        de: `Original ${th.testa.de} von Remus${chi ? ` für ${chi}` : ''}.${coda.de ? ` Konfiguration: ${coda.de}.` : ''}${n ? ` Das Set umfasst ${n === 1 ? '1 Teil' : `${n} Teile`}, aufgeführt in der Beschreibung.` : ''}`,
        fr: `${th.testa.fr} d'origine Remus${chi ? ` pour ${chi}` : ''}.${coda.fr ? ` Configuration : ${coda.fr}.` : ''}${n ? ` Le kit comprend ${n === 1 ? '1 pièce' : `${n} pièces`}, détaillées dans la description.` : ''}`,
        en: `Genuine Remus ${minuscola(th.testa.en)}${chi ? ` for ${chi}` : ''}.${coda.en ? ` Configuration: ${coda.en}.` : ''}${n ? ` The kit includes ${n === 1 ? '1 part' : `${n} parts`}, listed in the description.` : ''}`
      };
    } else {
      // "Part: 751024 1000" senza altro: componente col solo codice
      const t = /^Part\b/i.test(nome) ? per4(l => `${COMPONENTE_T[l]} ${art}`) : traduciComponente(nome);
      if (t.ignoto) segnaIgnoto(nome, art);
      tipo = /^Part\b/i.test(nome) ? 'accessori' : tipoComponente(nome);
      const rs = veic.size ? riassuntoVeicoli([...veic.values()]) : '';
      nome4 = per4(l => `Remus ${t[l]}${rs ? ` – ${rs}` : ''}`);
      breve4 = {
        it: `Componente originale Remus: ${minuscola(t.it)}${rs ? `, per ${rs}` : ''}.`,
        de: `Original-Remus-Teil: ${t.de}${rs ? `, für ${rs}` : ''}.`,
        fr: `Pièce d'origine Remus : ${minuscola(t.fr)}${rs ? `, pour ${rs}` : ''}.`,
        en: `Genuine Remus part: ${minuscola(t.en)}${rs ? `, for ${rs}` : ''}.`
      };
    }
    const descr4 = comp.length ? per4(l => `${KIT_TESTO[l]}:\n${comp.map(cp => `• ${cp.t[l]}${cp.cod ? ` (${COD_TESTO[l]} ${cp.cod})` : ''}`).join('\n')}`) : null;
    const tp = TIPI_SCARICO[tipo] || TIPI_SCARICO.accessori;
    const p = prodottoSemplice({
      key: `aero:remus:${art}`, category: 'scarichi-auto', brand: 'Remus', nome: nome4, breve: breve4, descr: descr4, cat: CAT_SCARICHI.auto,
      currency: 'CHF', sku: `AERO-REMUS-${art}`, specs: [spec('omologazione', ce ? OMOLOGAZIONE_CE : null)],
      source: { supplier: 'Aerotechnik', file: AERO_FILE.pw, imported_at: new Date().toISOString(), price: 'Listenpreis CHF IVA esclusa (exkl): sul sito + 22%', foto: x.foto, ...(x.derivati ? { veicoli: 'ricavati dal listino' } : {}) },
      varianti: [{ sku: art, label: art, attributes: {}, translations: {}, price: x.price, cost_price: null, availability: disp(art), supplier_ref: art }]
    });
    p.availability = disp(art);
    p.attributes = { tipo: tp.it };
    for (const l of ALTRE) (p.translations[l] = p.translations[l] || {}).attributes = { tipo: tp[l] };
    p.fitments = [...veic.keys()].map(k => ({ sku: art, vehicleKey: k, lowering_front: '', lowering_rear: '', axle_load_front: '', axle_load_rear: '', info: null, notes: [] }));
    p.__comp = comp;
    nFit += p.fitments.length;
    out.push(p);
  }
  const u = nomiUnici(out);
  for (const [s, a] of ignoti) avvisa(a, `testo Remus tradotto solo in parte: "${s}"`);
  if (scartati.size) avvisa('Remus auto', `${scartati.size} voci nella colonna Fahrzeug non sono veicoli (adattatori, "UNIVERSAL") → ignorate: ${[...scartati].slice(0, 4).join(' · ')}`);
  console.log(`  · ${AERO_FILE.pw}: ${rows.length} righe → ${out.length} prodotti (${nImpianti} impianti, ${out.length - nImpianti} componenti), ${nFit} compatibilità, ${out.filter(p => p.price_visible).length} con prezzo`);
  console.log(`    veicoli ricavati: ${nDaNome} impianti dallo stesso "for …", ${nDaKit} componenti dai kit che li contengono · nomi uguali distinti: ${u.nComp} coi componenti, ${u.nCod} col codice`);
  return out;
}
/*AERO-REMUS-PW-FINE*/
/** nomi uguali tra prodotti moto → in coda ciò che li distingue (catalizzatore, raccordo, diametro…), poi il codice.
 *  p.__dist: [{ k, t: {it,de,fr,en} }] (non salvato) */
function nomiUniciMoto(prodotti) {
  const gruppi = lista => { const g = new Map(); for (const p of lista) { if (!g.has(p.name)) g.set(p.name, []); g.get(p.name).push(p); } return [...g.values()].filter(x => x.length > 1); };
  const aggiungi = (p, suff) => {
    const sep = p.name.includes(' – ') ? ', ' : ' – ';
    p.name = conCoda(p.name, sep, suff.it, 200);
    p.slug = slugify(p.name);
    for (const l of ALTRE) if (p.translations[l]?.name) p.translations[l].name = conCoda(p.translations[l].name, sep, suff[l], 200);
  };
  let nDist = 0, nCod = 0;
  for (const ps of gruppi(prodotti)) {
    const comuni = new Set(ps[0].__dist.map(d => d.k).filter(k => ps.every(p => p.__dist.some(d => d.k === k))));
    for (const p of ps) {
      const diff = p.__dist.filter(d => !comuni.has(d.k));
      if (diff.length) { aggiungi(p, per4(l => diff.map(d => d.t[l]).join(', '))); nDist++; }
    }
  }
  for (const ps of gruppi(prodotti)) for (const p of ps) { aggiungi(p, stesso(p.varianti[0].sku)); nCod++; }
  for (const p of prodotti) delete p.__dist;
  nCod += codiceSeUguali(prodotti);
  return { nDist, nCod };
}

/** Remus moto: remus_moto_stammdaten (nomi e descrizioni HTML in tedesco) */
function leggiRemusMoto(f, disp, arch) {
  const { head, rows } = leggiCsv(f.moto);
  const c = n => { const i = head.indexOf(n); if (i < 0) { console.error(`✗ ${AERO_FILE.moto}: manca la colonna ${n}`); process.exit(1); } return i; };
  const I = { art: c('Artikelnummer'), nome: c('Name'), descr: c('Beschreibung'), prezzo: c('Listenpreis (exkl)') };
  const iFoto = head.map((h, i) => (/^Bild \d$/.test(h) ? i : -1)).filter(i => i >= 0);
  const iOpz = head.map((h, i) => (h.startsWith('Option') ? i : -1)).filter(i => i >= 0);
  const iVei = head.map((h, i) => (h.startsWith('Fahrzeug') ? i : -1)).filter(i => i >= 0);
  const artPw = f.pw ? new Set(leggiCsv(f.pw).rows.map(r => bis(r[0]))) : new Set();
  const visti = new Set(), scartati = new Set(), resti = new Map(), ignote = new Map(), opzIgnote = new Set();
  const conta = (m, k, a) => { const x = m.get(k) || { n: 0, a }; x.n++; m.set(k, x); };
  // descrizione che dichiara "senza omologazione" (usata solo se il nome non dice nulla)
  const NEG_DESCR = /RACING\s*-\s*Ohne|\b(?:keine|ohne)\s*\(?\s*(?:EG|ECE)\b|\bNO EC\b|Ohne Genehmigung/i;

  // 1) lettura righe
  const rec = [];
  for (const r of rows) {
    const art = bis(r[I.art]);
    if (!art) continue;
    if (visti.has(art)) { avvisa(art, `codice ripetuto in ${AERO_FILE.moto} → tenuta la prima riga`); continue; }
    visti.add(art);
    if (artPw.has(art)) avvisa(art, `codice presente anche in ${AERO_FILE.pw}: tenuta la scheda moto (più completa), scartata la riga PW`);
    const nome = pulito(r[I.nome]);
    const fz = analizzaNomeMoto(nome);
    if (!fz.linea && !fz.speciale && !fz.auto) fz.linea = lineaMoto(r[I.descr]);
    if (fz.resto) conta(resti, fz.resto, art);
    const veic = new Map();
    if (!fz.auto) for (const i of iVei) {
      const raw = pulito(r[i]);
      if (!raw) continue;
      const v = veicoloMoto(raw);
      if (!v) { scartati.add(raw); continue; }
      const key = `aero:m:${slugify(v.make)}:${slugify(v.model)}:${slugify(v.engine) || '-'}:${slugify(v.years) || '-'}:${v.power_kw ?? '-'}${v.type_code ? ':' + slugify(v.type_code) : ''}`;
      arch.veicolo({ ...v, key });
      veic.set(key, v);
    }
    const opz = [];
    for (const i of iOpz) {
      const o = pulito(r[i]);
      if (!o) continue;
      const x = opzioneMoto(o);
      if (x) opz.push(x); else if (!/:\s*$/.test(o)) opzIgnote.add(o);
    }
    // descrizione: elenchi, avvertenze, composizione
    const d = { punti: [], asc: [], note: [], comp: [], dePunti: [], deNote: [], deComp: [] };
    let cond = false;
    const html = String(r[I.descr] || '');
    for (const x of righeHtml(html)) {
      const k = rigaMoto(x.t, x.li);
      if (k.k === 'via') continue;
      if (k.k === 'punto') { (/ASC|ACTIVE SOUND/i.test(x.sez || '') ? d.asc : d.punti).push(k.t); continue; }
      if (k.k === 'nota') { for (const t of [k.t].flat()) if (t) d.note.push(t); if (k.cond) cond = true; continue; }
      if (k.k === 'comp') { d.comp.push(k.t); continue; }
      // non tradotta: resta solo in tedesco se è un dato tecnico o un'avvertenza
      conta(ignote, `${x.li ? '•' : '¶'} ${x.t}`, art);
      if (k.comp) d.deComp.push(x.t.replace(/\s*[.!]*$/, '.'));
      else if (x.li) d.dePunti.push(x.t);
      else if (/^(?:ACHTUNG|Achtung|ATTENTION|Nur |Nicht |Bitte|Wichtig)/.test(x.t)) d.deNote.push(x.t);
    }
    if (fz.omol == null && NEG_DESCR.test(pulito(html.replace(/<[^>]+>/g, ' ')))) fz.omol = false;
    fz.condizioni = cond && fz.omol === true;
    const pr = num(r[I.prezzo]);
    rec.push({ art, nome, fz, veic, opz, d, price: pr > 0 ? pr : null, foto: fotoAero(iFoto.map(i => r[i])), derivati: false });
  }

  // 2) veicoli degli accessori: quelli dei prodotti che li propongono come opzione (fondelli, raccordi, collettori…)
  const perOpz = new Map();
  for (const x of rec) {
    if (!x.veic.size) continue;
    for (const o of x.opz) for (const cod of o.codici) {
      if (!perOpz.has(cod)) perOpz.set(cod, new Map());
      for (const [k, v] of x.veic) perOpz.get(cod).set(k, v);
    }
  }
  let nDaOpz = 0;
  for (const x of rec) {
    if (x.veic.size || x.fz.auto) continue;
    const da = perOpz.get(x.art);
    if (da?.size) { x.veic = new Map(da); x.derivati = true; nDaOpz++; }
  }

  // 3) prodotti
  const dedup = lista => [...new Map(lista.map(t => [t.de, t])).values()];
  const sezione = (h, lista) => (lista.length ? `${h}:\n${lista.map(t => `• ${t}`).join('\n')}` : '');
  const out = [];
  let nFit = 0, nAuto = 0;
  for (const x of rec) {
    const { art, fz, veic, d } = x;
    let nome4, breve4;
    if (fz.auto) {
      nAuto++;
      const { perChi, n, dia } = fz.auto;
      nome4 = T4(`Scarico sportivo Remus per ${perChi} – ${n} terminali Ø ${dia} mm`, `Remus Sportauspuff für ${perChi} – ${n} Endrohre Ø ${dia} mm`,
        `Échappement sport Remus pour ${perChi} – ${n} sorties Ø ${dia} mm`, `Remus sports exhaust for ${perChi} – ${n} tailpipes Ø ${dia} mm`);
      breve4 = T4(`Scarico sportivo originale Remus per ${perChi}, con ${n} terminali Ø ${dia} mm.`, `Original Remus Sportauspuff für ${perChi}, mit ${n} Endrohren Ø ${dia} mm.`,
        `Échappement sport Remus d'origine pour ${perChi}, avec ${n} sorties Ø ${dia} mm.`, `Genuine Remus sports exhaust for ${perChi}, with ${n} tailpipes Ø ${dia} mm.`);
    } else ({ nome: nome4, breve: breve4 } = testiMoto(fz, [...veic.values()]));
    const punti = dedup(d.punti), asc = dedup(d.asc), note = dedup(d.note), comp = dedup(d.comp);
    const descr4 = per4(l => [
      [...comp.map(t => t[l]), ...(l === 'de' ? d.deComp : [])].join('\n'),
      sezione(SEZIONI.caratt[l], [...punti.map(t => t[l]), ...(l === 'de' ? [...new Set(d.dePunti)] : [])]),
      sezione(SEZIONI.asc[l], asc.map(t => t[l])),
      sezione(SEZIONI.opz[l], x.opz.map(o => `${o.lab[l]}: ${o.codici.length > 1 ? `${SEZIONI.scelta[l]} ` : ''}${o.codici.join(', ')}`)),
      sezione(SEZIONI.note[l], [...note.map(t => t[l]), ...(l === 'de' ? [...new Set(d.deNote)] : [])])
    ].filter(Boolean).join('\n\n'));
    const p = prodottoSemplice({
      key: `aero:remus-moto:${art}`, category: fz.auto ? 'scarichi-auto' : 'scarichi-moto', brand: 'Remus', nome: nome4, breve: breve4,
      descr: descr4.it || descr4.de ? descr4 : null, cat: fz.auto ? CAT_SCARICHI.auto : CAT_SCARICHI.moto, currency: 'CHF', sku: `AERO-REMUS-${art}`,
      specs: fz.auto ? [] : specificheMoto(fz).map(s => spec(s.key, s.val)),
      source: {
        supplier: 'Aerotechnik', file: AERO_FILE.moto, imported_at: new Date().toISOString(), price: 'Listenpreis CHF IVA esclusa (exkl): sul sito + 22%',
        nome_fornitore: x.nome, foto: x.foto, ...(x.derivati ? { veicoli: 'ricavati dalle opzioni dei prodotti che lo propongono' } : {})
      },
      varianti: [{ sku: art, label: art, attributes: {}, translations: {}, price: x.price, cost_price: null, availability: disp(art), supplier_ref: art }]
    });
    p.availability = disp(art);
    const at = attributiMoto(fz);
    p.attributes = at.it;
    for (const l of ALTRE) (p.translations[l] = p.translations[l] || {}).attributes = at[l];
    p.fitments = [...veic.keys()].map(k => ({ sku: art, vehicleKey: k, lowering_front: '', lowering_rear: '', axle_load_front: '', axle_load_rear: '', info: null, notes: [] }));
    p.__dist = fz.auto ? [] : distintiviMoto(fz);
    nFit += p.fitments.length;
    out.push(p);
  }
  const u = nomiUniciMoto(out);
  const top = (m, n) => [...m].sort((a, b) => b[1].n - a[1].n).slice(0, n).map(([k, v]) => `"${k}" (${v.n}× es. ${v.a})`);
  if (resti.size) avvisa('Remus moto', `${resti.size} nomi con parole non usate nei testi generati: ${top(resti, 6).join(' · ')}`);
  if (ignote.size) avvisa('Remus moto', `${ignote.size} righe di descrizione non tradotte (restano solo in tedesco se dati o avvertenze): ${top(ignote, 4).join(' · ')}`);
  if (opzIgnote.size) avvisa('Remus moto', `opzioni non riconosciute: ${[...opzIgnote].slice(0, 4).join(' · ')}`);
  if (scartati.size) avvisa('Remus moto', `${scartati.size} voci Fahrzeug non riconosciute come moto → ignorate: ${[...scartati].slice(0, 4).join(' · ')}`);
  if (process.env.AERO_DEBUG) {
    const dd = process.env.AERO_DEBUG;
    fs.writeFileSync(`${dd}/moto-resti.txt`, top(resti, 1e9).join('\n'));
    fs.writeFileSync(`${dd}/moto-ignote.txt`, top(ignote, 1e9).join('\n'));
  }
  console.log(`  · ${AERO_FILE.moto}: ${rows.length} righe → ${out.length} prodotti (${nAuto} per auto), ${nFit} compatibilità, ${out.filter(p => p.price_visible).length} con prezzo`);
  console.log(`    veicoli ricavati dalle opzioni: ${nDaOpz} accessori · nomi uguali distinti: ${u.nDist} con le caratteristiche, ${u.nCod} col codice`);
  return out;
}
const T4 = (it, de, fr, en) => ({ it, de, fr, en });

/* ============================================================
   SCRITTURA SU SUPABASE
   ============================================================ */
const db = SUPABASE_URL ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }) : null;
const must = (res, cosa) => { if (res.error) { console.error(`✗ ${cosa}: ${res.error.message}`); process.exit(1); } return res.data; };
const chunks = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

async function tutte(tabella, colonne, filtro) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from(tabella).select(colonne).range(from, from + 999);
    if (filtro) q = filtro(q);
    const data = must(await q, `lettura ${tabella}`);
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

async function scrivi(prodotti, extra = {}) {
  const cats = must(await db.from('categories').select('id, slug'), 'lettura categorie');
  const catId = Object.fromEntries(cats.map(c => [c.slug, c.id]));
  for (const p of prodotti) if (!catId[p.category]) { console.error(`✗ categoria "${p.category}" inesistente: applica le migrazioni`); process.exit(1); }

  const esistenti = await tutte('products', 'id, import_key, slug, sku, translations, name, short_description, seo_title, seo_description, description, attributes');
  const perKey = new Map(esistenti.filter(p => p.import_key).map(p => [p.import_key, p]));
  const slugUsati = new Set(esistenti.map(p => p.slug));
  const skuUsati = new Set(esistenti.map(p => p.sku).filter(Boolean));

  // nuovi prodotti
  const nuovi = prodotti.filter(p => !perKey.has(p.import_key));
  for (const p of nuovi) {
    let s = p.slug || slugify(p.name), i = 2;
    const base = s;
    while (slugUsati.has(s)) s = `${base}-${i++}`;
    slugUsati.add(s); p.slug = s;
    let k = p.sku, j = 2;
    while (k && skuUsati.has(k)) k = `${p.sku}-${j++}`;
    if (k) skuUsati.add(k); p.sku = k;
  }
  let creati = 0;
  for (const blocco of chunks(nuovi, 250)) {
    const rows = blocco.map(p => ({
      category_id: catId[p.category], import_key: p.import_key, name: p.name, slug: p.slug, sku: p.sku, brand: p.brand,
      short_description: p.short_description, description: p.description || '', attributes: p.attributes, specs: p.specs || [],
      translations: p.translations, currency: p.currency, price_visible: p.price_visible, availability: p.availability,
      badge: p.badge, seo_title: p.seo_title, seo_description: p.seo_description, status: 'published',
      published_at: new Date().toISOString(), source: p.source
    }));
    const data = must(await db.from('products').insert(rows).select('id, import_key, slug, sku, translations'), 'creazione prodotti');
    for (const d of data) perKey.set(d.import_key, d);
    creati += data.length;
    process.stdout.write(`\r  prodotti creati: ${creati}/${nuovi.length}`);
  }
  if (nuovi.length) process.stdout.write('\n');

  // prodotti già presenti: solo traduzioni mancanti (con --aggiorna-testi anche nome, descrizioni, SEO e attributi)
  let tradotti = 0, riscritti = 0;
  const TESTI = ['name', 'short_description', 'seo_title', 'seo_description', 'description', 'attributes'];
  /** confronto che ignora l'ordine delle chiavi (jsonb le riordina) */
  const stabile = (/** @type {any} */ x) => JSON.stringify(x, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v));
  const uguali = (/** @type {any} */ a, /** @type {any} */ b) => stabile(a ?? null) === stabile(b ?? null);
  /** @type {Record<string, number>} */
  const campiRiscritti = {};
  for (const p of prodotti.filter(p => !nuovi.includes(p))) {
    const e = perKey.get(p.import_key);
    const manca = ALTRE.filter(l => !e.translations?.[l]?.name && p.translations[l]);
    const tr = { ...(e.translations || {}) };
    for (const l of manca) tr[l] = p.translations[l];
    /** @type {Record<string, any>} */
    const agg = {};
    if (AGGIORNA_TESTI) {
      for (const k of TESTI) if (p[k] != null && !uguali(p[k], e[k])) { agg[k] = p[k]; campiRiscritti[k] = (campiRiscritti[k] || 0) + 1; }
      for (const l of ALTRE) {
        if (manca.includes(l) || !p.translations[l] || !tr[l]) continue;
        const nuovo = { ...tr[l] };
        for (const k of TESTI) if (p.translations[l][k] != null) nuovo[k] = p.translations[l][k];
        const diversi = TESTI.filter(k => !uguali(nuovo[k], tr[l][k]));
        for (const k of diversi) campiRiscritti[`${k} ${l}`] = (campiRiscritti[`${k} ${l}`] || 0) + 1;
        if (diversi.length) tr[l] = nuovo;
      }
    }
    const trCambiate = manca.length || !uguali(tr, e.translations || {});
    if (!trCambiate && !Object.keys(agg).length) continue;
    if (trCambiate) agg.translations = tr;
    if (!DRY) must(await db.from('products').update(agg).eq('id', e.id), `testi ${p.name}`);
    if (manca.length) tradotti++;
    if (AGGIORNA_TESTI) riscritti++;
  }
  if (AGGIORNA_TESTI) console.log(`✓ testi riscritti: ${riscritti} prodotti già presenti${riscritti ? ` (${Object.entries(campiRiscritti).map(([k, n]) => `${k}: ${n}`).join(' · ')})` : ''}`);

  // varianti
  const ids = prodotti.map(p => perKey.get(p.import_key).id);
  const idSet = new Set(ids);
  const tutteVar = await tutte('product_variants', 'id, sku, product_id, price, cost_price');
  const varPerSku = new Map(tutteVar.map(v => [v.sku, v]));
  const daScrivere = [];
  let saltate = 0;
  for (const p of prodotti) {
    const pid = perKey.get(p.import_key).id;
    for (const v of p.varianti) {
      const e = varPerSku.get(v.sku);
      if (e && e.product_id !== pid) {
        if (!idSet.has(e.product_id)) { avvisa(v.sku, 'codice già presente in un altro prodotto del catalogo → doppione non importato'); saltate++; continue; }
        avvisa(v.sku, 'codice in un altro prodotto dello stesso listino → lasciato dov\'è'); saltate++; continue;
      }
      daScrivere.push({
        product_id: pid, sku: v.sku, label: v.label, attributes: v.attributes, translations: v.translations || {},
        // un listino senza prezzo non cancella quello già in catalogo
        price: v.price ?? e?.price ?? null, cost_price: v.cost_price ?? e?.cost_price ?? null,
        availability: v.availability, sort_order: v.sort_order ?? 0,
        supplier_ref: v.supplier_ref
      });
    }
  }
  let scritte = 0;
  const varId = new Map();
  for (const blocco of chunks(daScrivere, 1000)) {
    const data = must(await db.from('product_variants').upsert(blocco, { onConflict: 'sku' }).select('id, sku'), 'scrittura varianti');
    for (const d of data) varId.set(d.sku, d.id);
    scritte += data.length;
    process.stdout.write(`\r  varianti scritte: ${scritte}/${daScrivere.length}`);
  }
  if (daScrivere.length) process.stdout.write('\n');

  // veicoli, testi e compatibilità (solo MTS)
  let fit = 0;
  if (extra.veicoli) {
    const vehId = new Map();
    const righeV = extra.veicoli.map(v => ({
      make: v.make, model: v.model, make_slug: v.make_slug, model_slug: v.model_slug, engine: v.engine, type_code: v.type_code,
      years: v.years, year_from: v.year_from, year_to: v.year_to, power_kw: v.power_kw, power_hp: v.power_hp, ccm: v.ccm,
      body: v.body, drive: v.drive, fuel: v.fuel, engine_codes: [...v.codes].join(', '), key: v.key
    }));
    let nv = 0;
    for (const blocco of chunks(righeV, 1000)) {
      const data = must(await db.from('vehicles').upsert(blocco, { onConflict: 'key' }).select('id, key'), 'scrittura veicoli');
      for (const d of data) vehId.set(d.key, d.id);
      nv += data.length;
      process.stdout.write(`\r  veicoli: ${nv}/${righeV.length}`);
    }
    process.stdout.write('\n');

    const esist = await tutte('fitment_texts', 'id, kind, de');
    const testoId = { note: new Map(), info: new Map() };
    let maxId = 0;
    for (const t of esist) { testoId[t.kind].set(t.de, t.id); maxId = Math.max(maxId, t.id); }
    const nuoviT = [];
    for (const kind of ['note', 'info']) {
      for (const [de, code] of extra.testi[kind]) {
        if (testoId[kind].has(de)) continue;
        const id = ++maxId;
        testoId[kind].set(de, id);
        const tr = l => extra.trad[l]?.[kind]?.[de] || '';
        nuoviT.push({ id, kind, code: code || '', de, it: tr('it'), fr: tr('fr'), en: tr('en') });
      }
    }
    for (const blocco of chunks(nuoviT, 500)) must(await db.from('fitment_texts').insert(blocco), 'testi compatibilità');
    // completa le traduzioni mancanti dei testi già presenti
    for (const t of esist) {
      const tr = l => extra.trad[l]?.[t.kind]?.[t.de] || '';
      if (tr('it')) must(await db.from('fitment_texts').update({ it: tr('it'), fr: tr('fr'), en: tr('en') }).eq('id', t.id).eq('it', ''), 'traduzioni testi');
    }

    const righeF = [];
    for (const p of prodotti) {
      const pid = perKey.get(p.import_key).id;
      for (const f of p.fitments || []) {
        const vid = varId.get(f.sku);
        if (!vid) continue;
        righeF.push({
          variant_id: vid, vehicle_id: vehId.get(f.vehicleKey), product_id: pid,
          lowering_front: f.lowering_front, lowering_rear: f.lowering_rear,
          axle_load_front: f.axle_load_front, axle_load_rear: f.axle_load_rear,
          info_id: f.info ? testoId.info.get(f.info) : null,
          note_ids: f.notes.map(n => testoId.note.get(n)).filter(Boolean)
        });
      }
    }
    for (const blocco of chunks(righeF, 2000)) {
      must(await db.from('product_fitments').upsert(blocco, { onConflict: 'variant_id,vehicle_id' }), 'scrittura compatibilità');
      fit += blocco.length;
      process.stdout.write(`\r  compatibilità: ${fit}/${righeF.length}`);
    }
    process.stdout.write('\n');
  }

  console.log(`\n✓ prodotti creati: ${creati} · già presenti: ${prodotti.length - nuovi.length}${tradotti ? ` (traduzioni completate: ${tradotti})` : ''}`);
  console.log(`✓ varianti scritte: ${scritte}${saltate ? ` · doppioni non importati: ${saltate}` : ''}`);
  if (extra.veicoli) console.log(`✓ veicoli: ${extra.veicoli.length} · compatibilità: ${fit}`);
}

/** giacenze Aerotechnik → disponibilità di varianti e prodotti del fornitore (solo dove cambia) */
async function aggiornaGiacenzeAero(giac) {
  const prodotti = await tutte('products', 'id, availability', q => q.eq('source->>supplier', 'Aerotechnik').order('id'));
  const varianti = [];
  for (const blocco of chunks(prodotti.map(p => p.id), 150)) varianti.push(...await tutte('product_variants', 'id, sku, product_id, availability', q => q.in('product_id', blocco).order('id')));
  const cambiaV = { in_stock: [], on_order: [] };
  const disponibile = new Set();
  for (const v of varianti) {
    const d = giac.get(v.sku) ? 'in_stock' : 'on_order';
    if (d === 'in_stock') disponibile.add(v.product_id);
    if (v.availability !== d) cambiaV[d].push(v.id);
  }
  for (const [d, lista] of Object.entries(cambiaV)) for (const b of chunks(lista, 200)) must(await db.from('product_variants').update({ availability: d }).in('id', b), 'giacenze varianti');
  const cambiaP = { in_stock: [], on_order: [] };
  for (const p of prodotti) { const d = disponibile.has(p.id) ? 'in_stock' : 'on_order'; if (p.availability !== d) cambiaP[d].push(p.id); }
  for (const [d, lista] of Object.entries(cambiaP)) for (const b of chunks(lista, 200)) must(await db.from('products').update({ availability: d }).in('id', b), 'giacenze prodotti');
  console.log(`✓ giacenze Aerotechnik: ${varianti.length} varianti di ${prodotti.length} prodotti · disponibili ${varianti.filter(v => giac.get(v.sku)).length} varianti, ${disponibile.size} prodotti`
    + ` · aggiornate ${cambiaV.in_stock.length + cambiaV.on_order.length} varianti e ${cambiaP.in_stock.length + cambiaP.on_order.length} prodotti`);
}

/* ============================================================
   TRADUZIONI DEI CERCHI GIÀ IN CATALOGO (listini "Felgen")
   ============================================================ */
async function traduciCerchiEsistenti() {
  const prodotti = await tutte('products', 'id, name, brand, attributes, translations, import_key, product_variants(id, sku, label, attributes, translations)',
    q => q.like('import_key', 'felgen:%'));
  let n = 0;
  for (const p of prodotti) {
    const finIt = p.attributes?.finitura || '';
    const prefix = `${p.brand} `;
    let model = p.name.startsWith(prefix) ? p.name.slice(prefix.length) : p.name;
    if (finIt) model = model.replace(new RegExp(`\\s+–\\s+${finIt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), '');
    const fin = { it: finIt, ...finituraIn(finIt, m => avvisa(p.name, m)) };
    const col = coloreIn(p.attributes?.colore);
    const vs = p.product_variants || [];
    const diametri = [...new Set(vs.map(v => v.attributes?.diametro).filter(x => typeof x === 'number'))].sort((a, b) => a - b);
    const forature = [...new Set(vs.map(v => String(v.attributes?.foratura || '').replace('x', '×')).filter(Boolean))];
    const breve = descrizioneCerchio({ brand: p.brand, model, fin, n: vs.length, diametri: diametri.length ? diametri : [null], forature });
    const cat = { de: 'Leichtmetallfelgen', fr: 'Jantes en alliage', en: 'Alloy wheels' };
    const tr = { ...(p.translations || {}) };
    let cambiato = false;
    for (const l of ALTRE) {
      if (tr[l]?.name) continue;
      const name = finIt ? `${p.brand} ${model} – ${fin[l]}` : `${p.brand} ${model}`;
      tr[l] = {
        name, short_description: breve[l], seo_title: titoloSeo(name, cat[l]), seo_description: accorcia(breve[l], 320),
        attributes: { ...(p.attributes?.colore ? { colore: col[l] } : {}), ...(finIt ? { finitura: fin[l] } : {}) }
      };
      cambiato = true;
    }
    if (cambiato && !DRY) must(await db.from('products').update({ translations: tr }).eq('id', p.id), `traduzioni ${p.name}`);
    // varianti con finitura o nota diverse dal prodotto
    for (const v of vs) {
      const a = v.attributes || {};
      if (!a.finitura && !a.nota) continue;
      if (v.translations && Object.keys(v.translations).length) continue;
      const vt = {};
      for (const l of ALTRE) {
        let label = v.label;
        const ta = {};
        if (a.finitura) { const f = finituraIn(a.finitura, m => avvisa(v.sku, m))[l]; label = label.replace(a.finitura, f); ta.finitura = f; }
        if (a.nota) {
          const nt = a.nota.split(', ').map(x => NOTE_VARIANTE[x]?.[l] || x).join(', ');
          label = label.replace(a.nota, nt); ta.nota = nt;
        }
        vt[l] = { label, attributes: ta };
      }
      if (!DRY) must(await db.from('product_variants').update({ translations: vt }).eq('id', v.id), `traduzioni ${v.sku}`);
    }
    if (cambiato) n++;
    if (DRY && n <= 3 && cambiato) console.log(`  · ${p.name} → ${tr.de.name} / ${tr.fr.name} / ${tr.en.name}`);
  }
  console.log(`✓ cerchi già in catalogo tradotti: ${n} su ${prodotti.length}${DRY ? ' (prova, nulla salvato)' : ''}`);
}

/* ============================================================
   AVVIO
   ============================================================ */
console.log(`\nImport listini · ${tipo}${DRY ? ' · PROVA (nessuna scrittura)' : ''}`);
if (tipo === 'traduzioni-cerchi') {
  await traduciCerchiEsistenti();
} else if (tipo === 'aerotechnik' && SOLO_GIACENZE) {
  const f = fileAerotechnik(files);
  if (!f.bestand) { console.error(`✗ manca ${AERO_FILE.bestand}`); process.exit(1); }
  const giac = leggiGiacenze(f.bestand);
  console.log(`  · ${AERO_FILE.bestand}: ${giac.size} codici, ${[...giac.values()].filter(Boolean).length} disponibili`);
  await aggiornaGiacenzeAero(giac);
} else {
  let prodotti, extra = {}, giacAero = null;
  if (tipo === 'aerotechnik') {
    const r = leggiAerotechnik(files);
    prodotti = r.prodotti; extra = r.extra; giacAero = r.giac;
  }
  if (tipo === 'wf') prodotti = leggiWF(files[0]);
  if (tipo === 'brock') prodotti = leggiBrock(files[0]);
  if (tipo === 'mam') prodotti = leggiMAM(files[0]);
  if (tipo === 'wheeltrade') prodotti = leggiWheeltrade(files);
  if (tipo === 'twg') prodotti = leggiTWG(files[0]);
  if (tipo === 'felgeo') prodotti = await leggiFelgeo(files[0]);
  if (tipo === 'mts-listino') {
    const r = await leggiMTSListino(files[0]);
    prodotti = r.prodotti;
    extra = { prezziMTS: r.aggiornamenti };
    const nuoviP = prodotti.filter(p => !p.__esiste);
    console.log(`  codici già in catalogo da completare: ${r.aggiornamenti.length} (prezzi mancanti ${r.aggiornamenti.filter(u => u.price != null).length}, prezzi netti ${r.aggiornamenti.filter(u => u.cost_price != null).length})`);
    console.log(`  codici nuovi: ${r.nuovi} → ${nuoviP.length} prodotti nuovi, ${prodotti.length - nuoviP.length} prodotti esistenti con varianti nuove`);
    if (r.diversi.length) {
      console.log(`  prezzi diversi tra catalogo e listino (NON modificati): ${r.diversi.length}`);
      r.diversi.slice(0, 80).forEach(d => console.log(`    ~ ${d}`));
    }
  }
  if (tipo === 'mts') {
    const r = leggiMTS(files);
    prodotti = r.prodotti;
    const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dati');
    const trad = {};
    for (const l of ['it', 'fr', 'en']) {
      const f = path.join(dir, `mts-testi-${l}.json`);
      if (fs.existsSync(f)) trad[l] = JSON.parse(fs.readFileSync(f, 'utf8'));
      else avvisa('traduzioni', `manca ${path.basename(f)}: note di montaggio in ${l} lasciate in tedesco`);
    }
    descrizioniMTS(prodotti, trad);
    extra = { veicoli: r.veicoli, testi: r.testi, trad };
  }
  const nVar = prodotti.reduce((s, p) => s + p.varianti.length, 0);
  const nFit = prodotti.reduce((s, p) => s + (p.fitments?.length || 0), 0);
  const perCat = {};
  for (const p of prodotti) perCat[p.category] = (perCat[p.category] || 0) + 1;
  console.log(`  → ${prodotti.length} prodotti, ${nVar} varianti${nFit ? `, ${nFit} compatibilità, ${extra.veicoli.length} veicoli` : ''}`);
  console.log(`  per categoria: ${Object.entries(perCat).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
  // varianti con la stessa descrizione nello stesso prodotto, distinte solo dal codice
  const ambigue = prodotti.flatMap(p => p.varianti.filter(v => String(v.label).endsWith(` · ${v.sku}`)).map(v => `${p.import_key} ${v.sku}`));
  if (ambigue.length) console.log(`  varianti distinte solo dal codice: ${ambigue.length}${DRY ? ` (es. ${(process.env.AMBIGUE ? ambigue : ambigue.slice(0, 6)).join(', ')})` : ''}`);
  if (DRY && process.env.ELENCO) {
    fs.writeFileSync(process.env.ELENCO, prodotti.map(p => [`[${p.category}] ${p.name}  ·  ${p.import_key}${p.__esiste ? '  (ESISTENTE)' : ''}`,
      `   de: ${p.translations.de?.name} | fr: ${p.translations.fr?.name} | en: ${p.translations.en?.name}`,
      `   ${p.short_description}`, `   en: ${p.translations.en?.short_description}`,
      ...(p.specs || []).map(s => `   spec ${s.label}: ${s.value}`),
      ...p.varianti.slice(0, 4).map(v => `   - ${v.sku} | ${v.label} | de: ${v.translations?.de?.label || ''} | ${v.price ?? '—'} (${v.cost_price ?? '—'}) | ${JSON.stringify(v.attributes)}`),
      p.varianti.length > 4 ? `   … ${p.varianti.length} varianti` : ''].filter(Boolean).join('\n')).join('\n'));
  }
  if (DRY) {
    for (const p of prodotti.slice(0, 12)) console.log(`  · [${p.category}] ${p.name}  (${p.varianti.length} var.)  ${p.currency} ${p.varianti.map(v => v.price).filter(Boolean).sort((a, b) => a - b)[0] ?? '—'}\n      de: ${p.translations.de?.name}\n      ${p.short_description}`);
  } else {
    if (extra.prezziMTS) {
      const vis = await scriviPrezziMTS(extra.prezziMTS);
      console.log(`✓ prezzi MTS completati: ${extra.prezziMTS.length}${vis ? ` · prodotti con prezzo ora visibile: ${vis}` : ''}`);
      delete extra.prezziMTS;
    }
    await scrivi(prodotti, extra);
    if (giacAero) await aggiornaGiacenzeAero(giacAero);
  }
}
if (avvisi.length) {
  console.log(`\nAvvisi (${avvisi.length}):`);
  const unici = [...new Set(avvisi)];
  const mostra = unici.length > 60 ? unici.slice(0, 60) : unici;
  mostra.forEach(a => console.log('  ! ' + a));
  if (unici.length > 60) console.log(`  … e altri ${unici.length - 60}`);
}
