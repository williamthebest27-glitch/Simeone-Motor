// @ts-check
/* ============================================================
   GET /api/veicoli — "cerca veicolo": Marca → Modello → Motore.
     ?lang=de                       → marche
     ?lang=de&marca=audi            → modelli della marca
     ?lang=de&marca=audi&modello=a4-b5-8d → motorizzazioni (con id)
   Solo veicoli per cui c'è almeno un prodotto pubblicato.
   ============================================================ */
import { handle, json, db, HttpError } from './_lib/server.js';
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
  if ((make && (make.length > 80 || !SLUG.test(make))) || (model && (model.length > 160 || !SLUG.test(model)))) {
    throw new HttpError(400, 'Veicolo non valido.');
  }

  if (!make) {
    const { data, error } = await db().rpc('vehicle_makes');
    if (error) throw error;
    return json({ makes: data.map(m => ({ slug: m.slug, name: m.name, models: Number(m.models) })) }, 200, CACHE);
  }
  if (!model) {
    const { data, error } = await db().rpc('vehicle_models', { p_make: make });
    if (error) throw error;
    return json({
      models: data.map(m => ({ slug: m.slug, name: m.name, years: yearsLabel(m.year_from, m.year_to), engines: Number(m.engines) }))
    }, 200, CACHE);
  }
  const { data, error } = await db().rpc('vehicle_engines', { p_make: make, p_model: model });
  if (error) throw error;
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
