// @ts-check
/* GET /sitemap.xml, /sitemap-{lingua}.xml e /robots.txt
   (rewrite → /api/sitemap[?lang=…|?robots=1]).
   Generate dalla copia del catalogo (vedi _lib/copia.js): ogni
   prodotto pubblicato entra nelle sitemap con il primo aggiornamento
   del sito dopo la pubblicazione. Una sitemap per lingua (indice in
   /sitemap.xml) così ognuna resta leggera anche con migliaia di
   prodotti; le versioni nelle altre lingue sono indicate nelle pagine
   stesse (hreflang). */
import { handle, siteOrigin } from './_lib/server.js';
import { leggiCopia, ricavato } from './_lib/copia.js';
import { indiceCatalogo } from './_lib/ricerca.js';
import { LANGS, productPath, homePath } from './_lib/i18n.js';

const XML = { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=600' };

/** Tutti i prodotti pubblicati in categorie visibili, i più recenti prima. */
function publishedProducts() {
  return ricavato('sitemap', () => indiceCatalogo().voci
    .map(e => ({ id: e.p.id, slug: e.p.slug, updated_at: String(e.p.updated_at || '') }))
    .sort((a, b) => (a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
}

/** Ultima modifica di un prodotto pubblicato (anche in categorie nascoste, come prima). */
function lastProductUpdate() {
  return ricavato('sitemap-ultima', () => {
    let last = '';
    for (const p of leggiCopia('prodotti.json.gz').prodotti) if (String(p.updated_at || '') > last) last = String(p.updated_at);
    return last;
  });
}

export const GET = handle(async (req) => {
  const origin = siteOrigin(req);
  const url = new URL(req.url);

  if (url.searchParams.get('robots')) {
    return new Response(
      `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`,
      { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, s-maxage=3600' } }
    );
  }

  const lang = url.searchParams.get('lang');
  if (!lang || !LANGS.includes(/** @type {any} */ (lang))) {
    const last = lastProductUpdate().slice(0, 10);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${LANGS.map(l => `  <sitemap><loc>${origin}/sitemap-${l}.xml</loc>${last ? `<lastmod>${last}</lastmod>` : ''}</sitemap>`).join('\n')}
</sitemapindex>
`;
    return new Response(xml, { headers: XML });
  }

  const items = publishedProducts();
  const last = items[0]?.updated_at;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${origin}${homePath(lang)}</loc>${last ? `<lastmod>${last.slice(0, 10)}</lastmod>` : ''}</url>
${items.map(p => `  <url><loc>${origin}${productPath(lang, p.slug)}</loc><lastmod>${p.updated_at.slice(0, 10)}</lastmod></url>`).join('\n')}
</urlset>
`;
  return new Response(xml, { headers: XML });
});
