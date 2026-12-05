// @ts-check
/* GET /sitemap.xml, /sitemap-{lingua}.xml e /robots.txt
   (rewrite → /api/sitemap[?lang=…|?robots=1]).
   Generati dal database: ogni prodotto pubblicato entra nelle sitemap
   appena pubblicato, senza deploy. Una sitemap per lingua (indice in
   /sitemap.xml) così ognuna resta leggera anche con migliaia di
   prodotti; le versioni nelle altre lingue sono indicate nelle pagine
   stesse (hreflang). */
import { handle, db, siteOrigin } from './_lib/server.js';
import { loadCategories } from './_lib/catalogo.js';
import { LANGS, productPath, homePath } from './_lib/i18n.js';

const XML = { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=600' };

/** Tutti i prodotti pubblicati in categorie visibili (a blocchi da 1000). */
async function publishedProducts() {
  const cats = await loadCategories();
  const visible = new Set(cats.filter(c => c.visible).map(c => c.id));
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db().from('products')
      .select('slug, updated_at, category_id')
      .eq('status', 'published')
      .order('updated_at', { ascending: false }).order('id')
      .range(from, from + 999);
    if (error) throw error;
    out.push(...data.filter(p => visible.has(p.category_id)));
    if (data.length < 1000) break;
  }
  return out;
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
    const { data, error } = await db().from('products').select('updated_at')
      .eq('status', 'published').order('updated_at', { ascending: false }).limit(1);
    if (error) throw error;
    const last = data?.[0]?.updated_at?.slice(0, 10);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${LANGS.map(l => `  <sitemap><loc>${origin}/sitemap-${l}.xml</loc>${last ? `<lastmod>${last}</lastmod>` : ''}</sitemap>`).join('\n')}
</sitemapindex>
`;
    return new Response(xml, { headers: XML });
  }

  const items = await publishedProducts();
  const last = items[0]?.updated_at;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${origin}${homePath(lang)}</loc>${last ? `<lastmod>${last.slice(0, 10)}</lastmod>` : ''}</url>
${items.map(p => `  <url><loc>${origin}${productPath(lang, p.slug)}</loc><lastmod>${p.updated_at.slice(0, 10)}</lastmod></url>`).join('\n')}
</urlset>
`;
  return new Response(xml, { headers: XML });
});
