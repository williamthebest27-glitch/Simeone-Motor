// @ts-check
/* ============================================================
   GET /{lingua}/{prodotti|produkte|produits|products}/:slug
   (rewrite → /api/pagina-prodotto?lang=…&seg=…&slug=…)

   Pagina prodotto generata lato server nella lingua dell'indirizzo:
   titolo, descrizione, dati strutturati schema.org, versioni nelle
   altre lingue (hreflang) e contenuto sono già nell'HTML, così i
   motori di ricerca la leggono senza eseguire JavaScript.
   I prezzi escono nella valuta del visitatore (EUR nei paesi
   dell'euro, CHF altrove): per questo la pagina non va nella cache
   condivisa del CDN.
   ============================================================ */
import { handle, html, esc, siteOrigin, env } from './_lib/server.js';
import { loadProduct, formatSpec } from './_lib/catalogo.js';
import { LANGS, LANG_NAME, PRODUCT_SEG, normLang, productPath, homePath, t, vehicleLabel } from './_lib/i18n.js';
import { visitorCurrency, eurChf, formatMoney } from './_lib/valuta.js';

const PRIVATE = { 'cache-control': 'private, no-cache', vary: 'Cookie' };
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/* piè di pagina: etichetta del menu e pagine legali (stesso ordine delle pagine semplici) */
const LEGALI_PAGINE = ['chi-siamo', 'termini', 'privacy', 'cookie', 'impressum'];
const LEGALI = {
  it: ['Informazioni legali', 'Chi siamo', 'Termini', 'Privacy', 'Cookie', 'Note legali'],
  de: ['Rechtliches', 'Über uns', 'AGB', 'Datenschutz', 'Cookies', 'Impressum'],
  fr: ['Informations légales', 'Qui sommes-nous', 'Conditions', 'Confidentialité', 'Cookies', 'Mentions légales'],
  en: ['Legal information', 'About us', 'Terms', 'Privacy', 'Cookies', 'Legal notice']
};

export const GET = handle(async (req) => {
  const url = new URL(req.url);
  const slug = (url.searchParams.get('slug') || '').toLowerCase();
  const lang = normLang(url.searchParams.get('lang'));
  const seg = url.searchParams.get('seg');
  const origin = siteOrigin(req);
  if (!SLUG.test(slug) || slug.length > 200) return html(notFound(origin, lang), 404, PRIVATE);

  // segmento di un'altra lingua (/de/prodotti/…) → indirizzo giusto
  if (seg && seg !== PRODUCT_SEG[lang]) {
    return new Response(null, { status: 301, headers: { location: productPath(lang, slug) } });
  }

  const currency = visitorCurrency(req);
  const { rate } = await eurChf();
  const found = await loadProduct(slug, { lang, currency, rate });
  if (!found) return html(notFound(origin, lang), 404, PRIVATE);
  return html(page(found, origin, lang), 200, PRIVATE);
});

/* ---------- impaginazione ---------- */

const REQ_ICON = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4h8l1 3h3v13H4V7h3l1-3Z"/><path d="M9 12h6M9 16h4"/></svg>';

/**
 * @param {{ lang: string, title: string, description: string, canonical: string, image: string, body: string,
 *   jsonLd?: any[], noindex?: boolean, alternates?: Record<string, string>, currency?: string }} o
 */
function shell(o) {
  const { lang } = o;
  const alt = o.alternates || null;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
${o.noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(o.canonical)}">`}
${alt ? LANGS.map(l => `<link rel="alternate" hreflang="${l}" href="${esc(alt[l])}">`).join('\n') + `\n<link rel="alternate" hreflang="x-default" href="${esc(alt.en)}">` : ''}
<meta name="theme-color" content="#050505">
<meta property="og:type" content="product">
<meta property="og:site_name" content="Imperial Performance">
<meta property="og:locale" content="${{ it: 'it_CH', de: 'de_CH', fr: 'fr_CH', en: 'en_GB' }[lang]}">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.description)}">
${o.canonical ? `<meta property="og:url" content="${esc(o.canonical)}">` : ''}
${o.image ? `<meta property="og:image" content="${esc(o.image)}">` : ''}
<link rel="icon" type="image/png" sizes="64x64" href="/img/favicon-64.png">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;600;700&family=Share+Tech+Mono&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/sito.css">
<link rel="stylesheet" href="/assets/richiesta.css">
${(o.jsonLd || []).map(j => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body class="sm-body">
<a class="sm-skip" href="#contenuto">${esc(t(lang, 'skip'))}</a>
<header class="sm-top">
  <div class="sm-top__in">
    <a class="sm-logo" href="${homePath(lang)}" aria-label="Imperial Performance — ${esc(t(lang, 'home'))}"><img src="/img/logo-imperial-200.webp" srcset="/img/logo-imperial-200.webp 200w, /img/logo-imperial-320.webp 320w" sizes="80px" width="200" height="155" alt="Imperial Performance"></a>
    <nav class="sm-top__nav" aria-label="${esc(t(lang, 'nav'))}">
      <a href="${homePath(lang)}#afs-catalog">${esc(t(lang, 'catalog'))}</a>
      <a href="${homePath(lang)}#contatti">${esc(t(lang, 'contacts'))}</a>
    </nav>
    <div class="sm-prefs">
      ${alt ? `<nav class="sm-langs" aria-label="${esc(t(lang, 'language'))}">${LANGS.map(l =>
        `<a href="${esc(alt[l])}" hreflang="${l}" lang="${l}" data-set-lang="${l}" title="${esc(LANG_NAME[l])}"${l === lang ? ' aria-current="true"' : ''}>${l.toUpperCase()}</a>`).join('')}</nav>` : ''}
      ${o.currency ? `<div class="sm-cur" role="group" aria-label="${esc(t(lang, 'currency'))}">${['CHF', 'EUR'].map(c =>
        `<button type="button" data-set-currency="${c}"${c === o.currency ? ' aria-pressed="true"' : ' aria-pressed="false"'}>${c}</button>`).join('')}</div>` : ''}
    </div>
    <button class="sm-reqbtn" type="button" data-richiesta-apri aria-label="${esc(t(lang, 'openRequest'))}">
      ${REQ_ICON}
      <span>${esc(t(lang, 'request'))}</span><b data-richiesta-count hidden>0</b>
    </button>
  </div>
</header>
<main id="contenuto" class="sm-main">
${o.body}
</main>
<footer class="sm-foot">
  <div class="sm-foot__in">
    <span>© ${new Date().getFullYear()} Imperial Performance</span>
    <span>${esc(t(lang, 'footerNote'))}</span>
    <nav class="sm-foot__nav" aria-label="${esc(LEGALI[lang][0])}">
      ${LEGALI_PAGINE.map((p, i) => `<a href="/${lang}/${p}">${esc(LEGALI[lang][i + 1])}</a>`).join('\n      ')}
    </nav>
    <span class="sm-credit">${esc(t(lang, 'credit'))} <a href="https://lyamflow.com" target="_blank" rel="noopener">LyamFlow</a></span>
  </div>
</footer>
<script src="/assets/richiesta.js" defer></script>
<script src="/assets/prodotto.js" defer></script>
<script src="/assets/cookie.js" defer></script>
<script src="/assets/whatsapp.js" defer></script>
</body>
</html>`;
}

function notFound(origin, lang) {
  return shell({
    lang,
    title: `${t(lang, 'notFoundTitle')} | Imperial Performance`,
    description: t(lang, 'notFoundDesc'),
    canonical: '', image: '', noindex: true,
    body: `<section class="sm-empty">
  <p class="sm-eyebrow">${esc(t(lang, 'error404'))}</p>
  <h1>${esc(t(lang, 'notFoundH1'))}</h1>
  <p>${esc(t(lang, 'notFoundText'))}</p>
  <a class="sm-btn" href="${esc(origin)}${homePath(lang)}#afs-catalog">${esc(t(lang, 'backToCatalog'))}</a>
</section>`
  });
}

function paragraphs(text) {
  return String(text || '').split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
    .map(p => {
      const lines = p.split('\n');
      // elenchi puntati "• …" → <ul>
      const bullets = lines.filter(l => /^\s*•\s+/.test(l));
      if (bullets.length >= 1 && bullets.length >= lines.length - 1) {
        const head = lines.find(l => !/^\s*•\s+/.test(l));
        return `${head ? `<p><b>${esc(head)}</b></p>` : ''}<ul class="sm-list">${bullets.map(l => `<li>${esc(l.replace(/^\s*•\s+/, ''))}</li>`).join('')}</ul>`;
      }
      return `<p>${esc(p).replace(/\n/g, '<br>')}</p>`;
    }).join('');
}

/** Tabella dei veicoli compatibili (assetti MTS). */
function fitmentSection(fit, lang) {
  if (!fit || !fit.vehicles.length) return '';
  const n = fit.vehicles.length;
  const dash = s => s || '—';
  const pair = (a, b) => (a || b ? `${a || '—'} / ${b || '—'}` : '—');
  /* carico per asse del listino: "-1000 kg" = fino a 1000 kg, "1001 - 1040 kg" = intervallo */
  const axle = s => {
    const x = String(s || '').replace(/\s*kg$/i, '').trim();
    let m;
    if (!x) return '';
    if ((m = /^-+\s*(\d+)$/.exec(x))) return `≤ ${m[1]} kg`;
    if ((m = /^(\d+)\s*-\s*(\d+)$/.exec(x))) return `${m[1]}–${m[2]} kg`;
    if (/^\d+$/.test(x)) return `${x} kg`;
    return String(s);
  };
  const range = s => String(s || '').replace(/^(\d+)\s*-\s*(\d+)/, '$1–$2');
  const rows = fit.vehicles.map(v => {
    const power = v.kw ? `${v.kw} ${t(lang, 'kw')} / ${v.hp} ${t(lang, 'hp')}` : '';
    const body = [vehicleLabel('body', v.body, lang), vehicleLabel('drive', v.drive, lang), vehicleLabel('fuel', v.fuel, lang)].filter(Boolean).join(' · ');
    const q = [v.make, v.model, v.engine, v.type, v.years, power, v.engineCodes, body].join(' ').toLowerCase();
    // anni di produzione per la ricerca "Golf 2015" (fine aperta = ancora in produzione)
    const years = v.yearFrom ? ` data-y="${v.yearFrom}-${v.yearTo || ''}"` : '';
    return `<tr data-q="${esc(q)}"${years}>
      <td data-label="${esc(t(lang, 'fitTitle'))}"><b>${esc(v.make)} ${esc(v.model)}</b>${v.type ? `<br><small class="mono">${esc(t(lang, 'fitType'))} ${esc(v.type)}</small>` : ''}${v.only.length ? `<br><span class="sm-tag">${esc(t(lang, 'fitOnly', { v: v.only.join(', ') }))}</span>` : ''}</td>
      <td data-label="${esc(t(lang, 'fitEngine'))}">${esc(dash(v.engine))}${v.engineCodes ? `<br><small class="mono" title="${esc(t(lang, 'fitEngineCodes'))}">${esc(v.engineCodes)}</small>` : ''}</td>
      <td data-label="${esc(t(lang, 'fitYears'))}" class="nowrap">${esc(dash(v.years.replace(/\s*-\s*/, '–')))}</td>
      <td data-label="${esc(t(lang, 'fitPower'))}" class="nowrap">${esc(dash(power))}</td>
      <td data-label="${esc(t(lang, 'fitBody'))}">${esc(dash(body))}</td>
      <td data-label="${esc(t(lang, 'fitLowering'))}" class="nowrap">${esc(pair(range(v.lowering[0]), range(v.lowering[1])))}</td>
      ${fit.hasAxle ? `<td data-label="${esc(t(lang, 'fitAxle'))}" class="nowrap">${esc(pair(axle(v.axle[0]), axle(v.axle[1])))}</td>` : ''}
      <td data-label="${esc(t(lang, 'fitNotes'))}">${v.refs.length ? v.refs.map(r => `<a class="sm-ref" href="#nota-${r}">${r}</a>`).join(' ') : '—'}</td>
    </tr>`;
  }).join('');
  return `
  <section class="sm-sec" id="veicoli" aria-labelledby="veicoli-t">
    <div class="sm-sec__head">
      <h2 id="veicoli-t">${esc(t(lang, 'fitTitle'))} <span class="sm-count">${n}</span></h2>
      ${n > 8 ? `<label class="sm-fitsearch"><span class="sm-sr">${esc(t(lang, 'fitSearch'))}</span><input type="search" placeholder="${esc(t(lang, 'fitSearch'))}" data-fit-search autocomplete="off"></label>` : ''}
    </div>
    <p class="sm-note">${esc(t(lang, 'fitCheck'))}</p>
    <div class="sm-tablewrap sm-tablewrap--tall">
      <table class="sm-table sm-table--fit" data-fitments>
        <thead><tr>
          <th scope="col">${esc(t(lang, 'fitTitle'))}</th><th scope="col">${esc(t(lang, 'fitEngine'))}</th>
          <th scope="col">${esc(t(lang, 'fitYears'))}</th><th scope="col">${esc(t(lang, 'fitPower'))}</th>
          <th scope="col">${esc(t(lang, 'fitBody'))}</th><th scope="col">${esc(t(lang, 'fitLowering'))}</th>
          ${fit.hasAxle ? `<th scope="col">${esc(t(lang, 'fitAxle'))}</th>` : ''}
          <th scope="col">${esc(t(lang, 'fitNotes'))}</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p class="sm-fitnone" data-fit-none hidden>${esc(t(lang, 'fitNoMatch'))}</p>
    </div>
    ${fit.legend.length ? `<div class="sm-legend"><h3>${esc(t(lang, 'fitLegend'))}</h3><ol>${fit.legend.map(x =>
      `<li id="nota-${x.n}" value="${x.n}">${esc(x.text)}</li>`).join('')}</ol></div>` : ''}
  </section>`;
}

function page(found, origin, lang) {
  const { product: p, category } = found;
  const fit = found.fitments ? { ...found.fitments, hasAxle: found.fitments.vehicles.some(v => v.axle[0] || v.axle[1]) } : null;
  const alternates = Object.fromEntries(LANGS.map(l => [l, origin + productPath(l, p.slug)]));
  const canonical = alternates[lang];
  const cur = p.price.currency;
  const money = n => formatMoney(n, cur, lang);
  const productFields = (category.fields || []).filter(f => f.scope !== 'variant');
  const variantFields = (category.fields || []).filter(f => f.scope === 'variant');
  const isWheel = category.slug === 'cerchi' || category.parent?.slug === 'cerchi';
  const price = p.price.visible
    ? (p.price.from !== p.price.to ? `<small>${esc(t(lang, 'from'))}</small> ${esc(money(p.price.from))}` : esc(money(p.price.from)))
    : esc(t(lang, 'priceOnRequest'));
  const title = p.seoTitle || `${p.name} | ${category.name}`;
  const fullTitle = /imperial performance/i.test(title) ? title : `${title} | Imperial Performance`;
  const description = p.seoDescription || p.short || t(lang, 'seoFallback', { name: p.name, category: category.name });
  const avail = a => t(lang, `avail.${a}`);

  const specRows = [
    ...(p.brand ? [[t(lang, 'brand'), p.brand]] : []),
    ...(p.sku ? [[t(lang, 'code'), p.sku]] : []),
    ...productFields.map(f => [f.label, formatSpec(p.attributes[f.key], f)]).filter(r => r[1]),
    ...p.specs.filter(s => s && s.label && s.value).map(s => [s.label, s.value])
  ];

  const gallery = p.images.length
    ? `<div class="sm-gallery" data-gallery>
        <div class="sm-gallery__main"><img src="${esc(p.images[0].url)}" alt="${esc(p.images[0].alt)}" ${p.images[0].width ? `width="${p.images[0].width}" height="${p.images[0].height}"` : ''} fetchpriority="high" data-gallery-main></div>
        ${p.images.length > 1 ? `<div class="sm-gallery__thumbs" role="list">${p.images.map((im, i) =>
          `<button type="button" class="sm-thumb${i ? '' : ' is-on'}" data-gallery-thumb="${esc(im.url)}" data-alt="${esc(im.alt)}" aria-label="${esc(t(lang, 'image'))} ${i + 1}" role="listitem"><img src="${esc(im.url)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
      </div>`
    : `<div class="sm-gallery sm-gallery--empty"><div class="sm-ph"><img src="/img/logo-imperial-320.webp" alt="" width="320" height="248"><span>${esc(t(lang, 'noPhoto'))}</span></div></div>`;

  const variantTable = p.variants.length ? `
  <section class="sm-sec" id="misure" aria-labelledby="misure-t">
    <div class="sm-sec__head">
      <h2 id="misure-t">${esc(t(lang, isWheel ? 'sizesTitle' : 'versionsTitle'))} <span class="sm-count">${p.variants.length}</span></h2>
      <div class="sm-vfilter" data-vfilter hidden></div>
    </div>
    <div class="sm-tablewrap">
      <table class="sm-table" data-variants>
        <thead><tr>
          ${variantFields.map(f => `<th scope="col">${esc(f.label)}</th>`).join('')}
          <th scope="col">${esc(t(lang, 'code'))}</th>
          ${p.price.visible ? `<th scope="col" class="num">${esc(t(lang, 'price'))}</th>` : ''}
          <th scope="col">${esc(t(lang, 'availability'))}</th>
          <th scope="col"><span class="sm-sr">${esc(t(lang, 'action'))}</span></th>
        </tr></thead>
        <tbody>
          ${p.variants.map(v => `<tr data-variant="${esc(v.id)}" ${variantFields.filter(f => f.filterable).map(f => `data-f-${esc(f.key)}="${esc(v.attributes[f.key] ?? '')}"`).join(' ')}>
            ${variantFields.map(f => `<td data-label="${esc(f.label)}">${esc(formatSpec(v.attributes[f.key], f)) || '—'}</td>`).join('')}
            <td data-label="${esc(t(lang, 'code'))}" class="mono">${esc(v.sku)}${v.attributes.nota ? ` <span class="sm-tag">${esc(v.attributes.nota)}</span>` : ''}${v.attributes.finitura ? `<br><small>${esc(v.attributes.finitura)}</small>` : ''}${!variantFields.length && v.label && v.label !== v.sku ? `<br><small>${esc(v.label)}</small>` : ''}</td>
            ${p.price.visible ? `<td data-label="${esc(t(lang, 'price'))}" class="num">${v.price != null ? esc(money(v.price)) : esc(t(lang, 'priceOnRequest'))}</td>` : ''}
            <td data-label="${esc(t(lang, 'availability'))}"><span class="sm-avail sm-avail--${esc(v.availability)}">${esc(avail(v.availability))}</span></td>
            <td><button type="button" class="sm-btn sm-btn--sm" data-pick="${esc(v.id)}" ${v.availability === 'unavailable' ? 'disabled' : ''}>${esc(t(lang, 'choose'))}</button></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  </section>` : '';

  const data = {
    id: p.id, name: p.name, slug: p.slug, url: productPath(lang, p.slug), lang,
    image: p.image?.url || null, currency: cur, priceVisible: p.price.visible,
    availability: p.availability,
    fields: Object.fromEntries(variantFields.map(f => [f.key, { label: f.label, unit: f.unit }])),
    variants: p.variants.map(v => ({ id: v.id, label: v.label, sku: v.sku, price: v.price, availability: v.availability }))
  };

  const home = `${origin}${homePath(lang)}`;
  const crumbs = [
    [t(lang, 'home'), home],
    [t(lang, 'catalog'), `${home}#afs-catalog`],
    ...(category.parent ? [[category.parent.name, `${home}?categoria=${category.parent.slug}#afs-catalog`]] : []),
    [category.name, `${home}?categoria=${category.slug}#afs-catalog`],
    [p.name, canonical]
  ];

  const unavailable = p.availability === 'unavailable' && !p.variants.some(v => v.availability !== 'unavailable');
  const badge = p.badge ? t(lang, `badge.${p.badge}`) : '';

  const body = `
<nav class="sm-crumbs" aria-label="${esc(t(lang, 'breadcrumb'))}">
  <ol>${crumbs.map(([n, u], i) => i === crumbs.length - 1
    ? `<li aria-current="page">${esc(n)}</li>`
    : `<li><a href="${esc(u)}">${esc(n)}</a></li>`).join('')}</ol>
</nav>

<article class="sm-prod">
  ${gallery}
  <div class="sm-info">
    <p class="sm-eyebrow">${esc(category.name)}${p.brand ? ` · ${esc(p.brand)}` : ''}</p>
    <h1 class="sm-title">${esc(p.name)}</h1>
    ${badge ? `<span class="sm-badge sm-badge--${esc(p.badge)}">${esc(badge)}</span>` : ''}
    ${p.short ? `<p class="sm-lead">${esc(p.short)}</p>` : ''}
    <div class="sm-pricebox">
      <div class="sm-price">${price}</div>
      <span class="sm-avail sm-avail--${esc(p.availability)}">${esc(avail(p.availability))}${p.availability === 'in_stock' && p.quantity ? ` · ${p.quantity} ${esc(t(lang, 'pcs'))}` : ''}</span>
    </div>
    ${p.price.visible ? `<p class="sm-curnote">${esc(t(lang, 'currencyNote', { cur }))}</p>` : ''}

    <form class="sm-pick" data-pick-form novalidate>
      ${p.variants.length ? `
      <label class="sm-field">
        <span>${esc(t(lang, isWheel ? 'size' : 'version'))}</span>
        <select name="variant" data-pick-variant>
          <option value="">${esc(t(lang, 'dontKnow'))}</option>
          ${p.variants.map(v => `<option value="${esc(v.id)}" ${v.availability === 'unavailable' ? 'disabled' : ''}>${esc(v.label || v.sku)}${v.price != null ? ` — ${esc(money(v.price))}` : ''}${v.availability === 'unavailable' ? ` ${esc(t(lang, 'unavailableSuffix'))}` : ''}</option>`).join('')}
        </select>
      </label>` : ''}
      <label class="sm-field sm-field--qty">
        <span>${esc(t(lang, 'qty'))}</span>
        <input type="number" name="qty" min="1" max="99" value="${isWheel ? 4 : 1}" inputmode="numeric" data-pick-qty>
      </label>
      <button class="sm-btn sm-btn--primary" type="submit" ${unavailable ? 'disabled' : ''}>
        ${esc(t(lang, 'requestBuy'))}
        <svg width="17" height="14" viewBox="0 0 17 14" fill="none" aria-hidden="true"><path d="M1 7h14M10 1.5 15.5 7 10 12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <button class="sm-btn sm-btn--ghost" type="button" data-pick-add ${unavailable ? 'disabled' : ''}>${esc(t(lang, 'addToRequest'))}</button>
      <p class="sm-note">${esc(t(lang, 'noPayment'))}</p>
    </form>

    ${specRows.length ? `<dl class="sm-specs">${specRows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
  </div>
</article>
${variantTable}
${fitmentSection(fit, lang)}
${p.description ? `<section class="sm-sec sm-desc" aria-labelledby="desc-t"><h2 id="desc-t">${esc(t(lang, 'description'))}</h2>${paragraphs(p.description)}</section>` : ''}
<script type="application/json" id="sm-product">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
${env('TURNSTILE_SITE_KEY') ? `<script>window.SM_TURNSTILE=${JSON.stringify(env('TURNSTILE_SITE_KEY'))}</script>` : ''}`;

  const offers = p.price.visible ? (p.variants.length
    ? { '@type': 'AggregateOffer', priceCurrency: cur, lowPrice: p.price.from, highPrice: p.price.to, offerCount: p.variants.length,
        availability: schemaAvailability(p.availability), url: canonical }
    : { '@type': 'Offer', priceCurrency: cur, price: p.price.from, availability: schemaAvailability(p.availability), url: canonical })
    : undefined;

  const jsonLd = [
    {
      '@context': 'https://schema.org', '@type': 'Product', inLanguage: lang,
      name: p.name, description: p.short || description, sku: p.sku || undefined,
      brand: p.brand ? { '@type': 'Brand', name: p.brand } : undefined,
      image: p.images.length ? p.images.map(i => i.url) : undefined, category: category.name, url: canonical,
      ...(offers ? { offers } : {})
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: crumbs.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item }))
    }
  ];

  return shell({ lang, title: fullTitle, description, canonical, image: p.image?.url || '', body, jsonLd, alternates, currency: p.price.visible ? cur : '' });
}

function schemaAvailability(a) {
  return a === 'in_stock' ? 'https://schema.org/InStock'
    : a === 'on_order' ? 'https://schema.org/BackOrder'
    : 'https://schema.org/OutOfStock';
}
