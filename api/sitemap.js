// @ts-check
/* GET /sitemap.xml e /robots.txt (rewrite → /api/sitemap[?robots=1]).
   Generati dal database: ogni prodotto pubblicato entra nella sitemap
   appena pubblicato, senza deploy. */
import { handle, db, siteOrigin } from './_lib/server.js';
import { loadCategories } from './_lib/catalogo.js';

export const GET = handle(async (req) => {
  const origin = siteOrigin(req);
  const url = new URL(req.url);

  if (url.searchParams.get('robots')) {
    return new Response(
      `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`,
      { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, s-maxage=3600' } }
    );
  }

  const [cats, { data, error }] = await Promise.all([
    loadCategories(),
    db().from('products').select('slug, updated_at, category_id').eq('status', 'published').order('updated_at', { ascending: false })
  ]);
  if (error) throw error;
  const visible = new Set(cats.filter(c => c.visible).map(c => c.id));
  const items = data.filter(p => visible.has(p.category_id));
  const last = items[0]?.updated_at;

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${origin}/</loc>${last ? `<lastmod>${last.slice(0, 10)}</lastmod>` : ''}</url>
${items.map(p => `  <url><loc>${origin}/prodotti/${p.slug}</loc><lastmod>${p.updated_at.slice(0, 10)}</lastmod></url>`).join('\n')}
</urlset>
`;
  return new Response(xml, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=600' }
  });
});
