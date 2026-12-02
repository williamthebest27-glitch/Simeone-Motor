// @ts-check
/* ============================================================
   GET /prodotti/:slug  (rewrite → /api/pagina-prodotto?slug=…)

   Pagina prodotto generata lato server: titolo, descrizione,
   dati strutturati schema.org e contenuto sono già nell'HTML, così
   i motori di ricerca la leggono senza eseguire JavaScript.
   Cache CDN 60 s: le modifiche dal pannello compaiono entro un
   minuto, senza deploy.
   ============================================================ */
import { handle, html, esc, siteOrigin, env } from './_lib/server.js';
import { loadProduct, formatPrice, formatSpec, AVAILABILITY_LABEL } from './_lib/catalogo.js';

const CACHE = { 'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=600' };

export const GET = handle(async (req) => {
  const url = new URL(req.url);
  const slug = (url.searchParams.get('slug') || '').toLowerCase();
  const origin = siteOrigin(req);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return html(notFound(origin), 404, CACHE);

  const found = await loadProduct(slug);
  if (!found) return html(notFound(origin), 404, CACHE);
  return html(page(found.product, found.category, origin), 200, CACHE);
});

/* ---------- impaginazione ---------- */
const LOGO = `<svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true"><circle cx="13" cy="13" r="11.5" stroke="rgba(255,255,255,.85)" stroke-width="1.6"/><circle cx="13" cy="13" r="4" fill="#e10600"/></svg>`;
const FAVICON = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 26 26'%3E%3Ccircle cx='13' cy='13' r='11.5' fill='%23050505' stroke='%23ffffff' stroke-width='1.6'/%3E%3Ccircle cx='13' cy='13' r='4' fill='%23e10600'/%3E%3C/svg%3E`;

function shell({ title, description, canonical, image, body, jsonLd, noindex = false }) {
  return `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(canonical)}">`}
<meta name="theme-color" content="#050505">
<meta property="og:type" content="product">
<meta property="og:site_name" content="Imperial Performance">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${canonical ? `<meta property="og:url" content="${esc(canonical)}">` : ''}
${image ? `<meta property="og:image" content="${esc(image)}">` : ''}
<link rel="icon" href="${FAVICON}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300;400;500;600;700&family=Share+Tech+Mono&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/sito.css">
<link rel="stylesheet" href="/assets/richiesta.css">
${(jsonLd || []).map(j => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body class="sm-body">
<a class="sm-skip" href="#contenuto">Vai al contenuto</a>
<header class="sm-top">
  <div class="sm-top__in">
    <a class="sm-logo" href="/" aria-label="Imperial Performance — Home">${LOGO}<span>IMPERIAL <b>Performance</b></span></a>
    <nav class="sm-top__nav" aria-label="Navigazione">
      <a href="/#afs-catalog">Catalogo</a>
      <a href="/#contatti">Contatti</a>
    </nav>
    <button class="sm-reqbtn" type="button" data-richiesta-apri aria-label="Apri la tua richiesta">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4h8l1 3h3v13H4V7h3l1-3Z"/><path d="M9 12h6M9 16h4"/></svg>
      <span>Richiesta</span><b data-richiesta-count hidden>0</b>
    </button>
  </div>
</header>
<main id="contenuto" class="sm-main">
${body}
</main>
<footer class="sm-foot">
  <div class="sm-foot__in">
    <span>© ${new Date().getFullYear()} Imperial Performance</span>
    <span>Catalogo consultabile: nessun acquisto online. Invia una richiesta e ti rispondiamo con disponibilità e preventivo.</span>
  </div>
</footer>
<script src="/assets/richiesta.js" defer></script>
<script src="/assets/prodotto.js" defer></script>
</body>
</html>`;
}

function notFound(origin) {
  return shell({
    title: 'Prodotto non trovato | Imperial Performance',
    description: 'Il prodotto cercato non è disponibile.',
    canonical: '',
    image: '',
    noindex: true,
    body: `<section class="sm-empty">
  <p class="sm-eyebrow">Errore 404</p>
  <h1>Prodotto non disponibile</h1>
  <p>Il prodotto potrebbe essere stato rimosso dal catalogo o l'indirizzo non è corretto.</p>
  <a class="sm-btn" href="${esc(origin)}/#afs-catalog">Torna al catalogo</a>
</section>`
  });
}

function paragraphs(text) {
  return String(text || '').split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
    .map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
}

function page(p, category, origin) {
  const canonical = `${origin}/prodotti/${p.slug}`;
  const productFields = (category.fields || []).filter(f => f.scope !== 'variant');
  const variantFields = (category.fields || []).filter(f => f.scope === 'variant');
  const price = p.price.visible
    ? (p.price.from !== p.price.to ? `<small>da</small> ${esc(formatPrice(p.price.from, p.price.currency))}` : esc(formatPrice(p.price.from, p.price.currency)))
    : 'Prezzo su richiesta';
  const title = p.seoTitle || `${p.name} | ${category.name}`;
  const fullTitle = /imperial performance/i.test(title) ? title : `${title} | Imperial Performance`;
  const description = p.seoDescription || p.short || `${p.name} — ${category.name}. Richiedi disponibilità e preventivo a Imperial Performance.`;

  const specRows = [
    ...(p.brand ? [['Marca', p.brand]] : []),
    ...(p.sku ? [['Codice', p.sku]] : []),
    ...productFields.map(f => [f.label, formatSpec(p.attributes[f.key], f)]).filter(r => r[1]),
    ...p.specs.filter(s => s && s.label && s.value).map(s => [s.label, s.value])
  ];

  const gallery = p.images.length
    ? `<div class="sm-gallery" data-gallery>
        <div class="sm-gallery__main"><img src="${esc(p.images[0].url)}" alt="${esc(p.images[0].alt)}" ${p.images[0].width ? `width="${p.images[0].width}" height="${p.images[0].height}"` : ''} fetchpriority="high" data-gallery-main></div>
        ${p.images.length > 1 ? `<div class="sm-gallery__thumbs" role="list">${p.images.map((im, i) =>
          `<button type="button" class="sm-thumb${i ? '' : ' is-on'}" data-gallery-thumb="${esc(im.url)}" data-alt="${esc(im.alt)}" aria-label="Immagine ${i + 1}" role="listitem"><img src="${esc(im.url)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
      </div>`
    : `<div class="sm-gallery sm-gallery--empty"><span>Immagine non disponibile</span></div>`;

  const variantTable = p.variants.length ? `
  <section class="sm-sec" id="misure" aria-labelledby="misure-t">
    <div class="sm-sec__head">
      <h2 id="misure-t">Misure disponibili <span class="sm-count">${p.variants.length}</span></h2>
      <div class="sm-vfilter" data-vfilter hidden></div>
    </div>
    <div class="sm-tablewrap">
      <table class="sm-table" data-variants>
        <thead><tr>
          ${variantFields.map(f => `<th scope="col">${esc(f.label)}</th>`).join('')}
          <th scope="col">Codice</th>
          ${p.price.visible ? '<th scope="col" class="num">Prezzo</th>' : ''}
          <th scope="col">Disponibilità</th>
          <th scope="col"><span class="sm-sr">Azione</span></th>
        </tr></thead>
        <tbody>
          ${p.variants.map(v => `<tr data-variant="${esc(v.id)}" ${variantFields.filter(f => f.filterable).map(f => `data-f-${esc(f.key)}="${esc(v.attributes[f.key] ?? '')}"`).join(' ')}>
            ${variantFields.map(f => `<td data-label="${esc(f.label)}">${esc(formatSpec(v.attributes[f.key], f)) || '—'}</td>`).join('')}
            <td data-label="Codice" class="mono">${esc(v.sku)}${v.attributes.nota ? ` <span class="sm-tag">${esc(v.attributes.nota)}</span>` : ''}${v.attributes.finitura ? `<br><small>${esc(v.attributes.finitura)}</small>` : ''}</td>
            ${p.price.visible ? `<td data-label="Prezzo" class="num">${v.price != null ? esc(formatPrice(v.price, p.price.currency)) : '—'}</td>` : ''}
            <td data-label="Disponibilità"><span class="sm-avail sm-avail--${esc(v.availability)}">${esc(AVAILABILITY_LABEL[v.availability] || '')}</span></td>
            <td><button type="button" class="sm-btn sm-btn--sm" data-pick="${esc(v.id)}" ${v.availability === 'unavailable' ? 'disabled' : ''}>Scegli</button></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  </section>` : '';

  const data = {
    id: p.id, name: p.name, slug: p.slug, url: canonical,
    image: p.image?.url || null, currency: p.price.currency, priceVisible: p.price.visible,
    availability: p.availability,
    variants: p.variants.map(v => ({ id: v.id, label: v.label, sku: v.sku, price: v.price, availability: v.availability }))
  };

  const crumbs = [
    ['Home', `${origin}/`],
    ['Catalogo', `${origin}/#afs-catalog`],
    ...(category.parent ? [[category.parent.name, `${origin}/?categoria=${category.parent.slug}#afs-catalog`]] : []),
    [category.name, `${origin}/?categoria=${category.slug}#afs-catalog`],
    [p.name, canonical]
  ];

  const unavailable = p.availability === 'unavailable' && !p.variants.some(v => v.availability !== 'unavailable');

  const body = `
<nav class="sm-crumbs" aria-label="Percorso">
  <ol>${crumbs.map(([n, u], i) => i === crumbs.length - 1
    ? `<li aria-current="page">${esc(n)}</li>`
    : `<li><a href="${esc(u)}">${esc(n)}</a></li>`).join('')}</ol>
</nav>

<article class="sm-prod">
  ${gallery}
  <div class="sm-info">
    <p class="sm-eyebrow">${esc(category.name)}${p.brand ? ` · ${esc(p.brand)}` : ''}</p>
    <h1 class="sm-title">${esc(p.name)}</h1>
    ${p.badge ? `<span class="sm-badge sm-badge--${esc(p.badge)}">${p.badge === 'new' ? 'Novità' : p.badge === 'sale' ? 'In offerta' : 'Liquidazione'}</span>` : ''}
    ${p.short ? `<p class="sm-lead">${esc(p.short)}</p>` : ''}
    <div class="sm-pricebox">
      <div class="sm-price">${price}</div>
      <span class="sm-avail sm-avail--${esc(p.availability)}">${esc(AVAILABILITY_LABEL[p.availability] || '')}${p.availability === 'in_stock' && p.quantity ? ` · ${p.quantity} pz` : ''}</span>
    </div>

    <form class="sm-pick" data-pick-form novalidate>
      ${p.variants.length ? `
      <label class="sm-field">
        <span>Misura</span>
        <select name="variant" data-pick-variant>
          <option value="">Non so, consigliatemi voi</option>
          ${p.variants.map(v => `<option value="${esc(v.id)}" ${v.availability === 'unavailable' ? 'disabled' : ''}>${esc(v.label)}${v.price != null ? ` — ${esc(formatPrice(v.price, p.price.currency))}` : ''}${v.availability === 'unavailable' ? ' (non disponibile)' : ''}</option>`).join('')}
        </select>
      </label>` : ''}
      <label class="sm-field sm-field--qty">
        <span>Quantità</span>
        <input type="number" name="qty" min="1" max="99" value="${category.slug === 'cerchi' || category.parent?.slug === 'cerchi' ? 4 : 1}" inputmode="numeric" data-pick-qty>
      </label>
      <button class="sm-btn sm-btn--primary" type="submit" ${unavailable ? 'disabled' : ''}>
        Richiedi acquisto
        <svg width="17" height="14" viewBox="0 0 17 14" fill="none" aria-hidden="true"><path d="M1 7h14M10 1.5 15.5 7 10 12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <button class="sm-btn sm-btn--ghost" type="button" data-pick-add ${unavailable ? 'disabled' : ''}>Aggiungi alla richiesta</button>
      <p class="sm-note">Nessun pagamento online: ricevi disponibilità e preventivo via email o telefono.</p>
    </form>

    ${specRows.length ? `<dl class="sm-specs">${specRows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
  </div>
</article>
${variantTable}
${p.description ? `<section class="sm-sec sm-desc" aria-labelledby="desc-t"><h2 id="desc-t">Descrizione</h2>${paragraphs(p.description)}</section>` : ''}
<script type="application/json" id="sm-product">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
${env('TURNSTILE_SITE_KEY') ? `<script>window.SM_TURNSTILE=${JSON.stringify(env('TURNSTILE_SITE_KEY'))}</script>` : ''}`;

  const offers = p.price.visible ? (p.variants.length
    ? { '@type': 'AggregateOffer', priceCurrency: p.price.currency, lowPrice: p.price.from, highPrice: p.price.to, offerCount: p.variants.length,
        availability: schemaAvailability(p.availability), url: canonical }
    : { '@type': 'Offer', priceCurrency: p.price.currency, price: p.price.from, availability: schemaAvailability(p.availability), url: canonical })
    : undefined;

  const jsonLd = [
    {
      '@context': 'https://schema.org', '@type': 'Product',
      name: p.name, description: p.short || description, sku: p.sku || undefined,
      brand: p.brand ? { '@type': 'Brand', name: p.brand } : undefined,
      image: p.images.map(i => i.url), category: category.name, url: canonical,
      ...(offers ? { offers } : {})
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: crumbs.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item }))
    }
  ];

  return shell({ title: fullTitle, description, canonical, image: p.image?.url || '', body, jsonLd });
}

function schemaAvailability(a) {
  return a === 'in_stock' ? 'https://schema.org/InStock'
    : a === 'on_order' ? 'https://schema.org/BackOrder'
    : 'https://schema.org/OutOfStock';
}
