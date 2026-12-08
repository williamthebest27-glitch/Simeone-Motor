// @ts-check
/* ============================================================
   GET /api/veicoli — "cerca veicolo": Marca → Modello → Motore.
     ?lang=de                       → marche
     ?lang=de&marca=audi            → modelli della marca
     ?lang=de&marca=audi&modello=a4-b5-8d → motorizzazioni (con id)
     &tipo=auto | &tipo=moto        → solo auto o solo moto/scooter
                                      (senza: tutti, come prima)
   Solo veicoli per cui c'è almeno un prodotto pubblicato.
   Dati dalla copia del catalogo (vedi _lib/copia.js), nello stesso
   ordine che dava il database.
   ============================================================ */
import { handle, json, HttpError } from './_lib/server.js';
import { marcheVeicoli, modelliVeicoli, motoriVeicoli } from './_lib/ricerca.js';
import { normLang, t, vehicleLabel } from './_lib/i18n.js';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const CACHE = { 'cache-control': 'public, max-age=300, s-maxage=600, stale-while-revalidate=3600' };

/** "11/94 - 09/01" → "1994–2001" */
function yearsLabel(from, to) {
  if (!from && !to) return '';
  if (from && !to) return `${from}–`;
  return from === to ? String(from) : `${from || ''}–${to || ''}`;
}

export const GET = handle(async (req) => {
  const sp = new URL(req.url).searchParams;
  const lang = normLang(sp.get('lang'));
  const make = sp.get('marca') || '';
  const model = sp.get('modello') || '';
  const tipoQ = sp.get('tipo') || '';
  if (tipoQ && tipoQ !== 'auto' && tipoQ !== 'moto') throw new HttpError(400, 'Tipo di veicolo non valido.');
  const tipo = /** @type {'auto' | 'moto' | null} */ (tipoQ || null);
  if ((make && (make.length > 80 || !SLUG.test(make))) || (model && (model.length > 160 || !SLUG.test(model)))) {
    throw new HttpError(400, 'Veicolo non valido.');
  }

  if (!make) {
    const data = marcheVeicoli(tipo);
    // nella lista delle moto "Honda Moto" è semplicemente "Honda"
    const nome = (/** @type {string} */ n) => (tipo === 'moto' ? n.replace(/ Moto$/, '') : n);
    return json({ makes: data.map(m => ({ slug: m.slug, name: nome(m.name), models: Number(m.models) })) }, 200, CACHE);
  }
  if (!model) {
    const data = modelliVeicoli(make, tipo);
    return json({
      models: data.map(m => ({ slug: m.slug, name: m.name, years: yearsLabel(m.year_from, m.year_to), engines: Number(m.engines) }))
    }, 200, CACHE);
  }
  const data = motoriVeicoli(make, model, tipo);
  return json({
    engines: data.map(v => {
      const power = v.power_kw ? `${v.power_kw} ${t(lang, 'kw')} / ${v.power_hp} ${t(lang, 'hp')}` : '';
      const years = v.years ? v.years.replace(/\s*-\s*/, '–') : yearsLabel(v.year_from, v.year_to);
      return {
        id: v.id, make: v.make, model: v.model, engine: v.engine, years, power,
        body: vehicleLabel('body', v.body, lang), fuel: vehicleLabel('fuel', v.fuel, lang), drive: vehicleLabel('drive', v.drive, lang),
        type: v.type_code, engineCodes: v.engine_codes, products: Number(v.products),
        label: [v.engine, power, years, vehicleLabel('body', v.body, lang)].filter(Boolean).join(' · ')
      };
    })
  }, 200, CACHE);
});
