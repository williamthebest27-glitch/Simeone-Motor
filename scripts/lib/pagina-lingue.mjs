/* ============================================================
   Home in quattro lingue (solo Vercel).
   Da index.html (italiano, generato da _build/build.js) ricava
   /it, /de, /fr, /en:
     • traduce i nodi di testo e gli attributi visibili
       (alt, title, aria-label, placeholder, meta content, data-suffix)
       con la tabella scripts/lingue/home.mjs; i value dei campi no;
     • sostituisce le frasi elencate dentro gli script;
     • imposta <html lang>, canonical, hreflang, og:url e og:locale;
     • segna la lingua corrente nel selettore (aria-current);
     • rende assoluti i percorsi delle immagini (img/… → /img/…);
     • porta i link /it/… (pagine semplici) alla lingua corrente.
   Restituisce anche l'elenco dei testi senza traduzione, così il
   build lo segnala invece di lasciare italiano a metà pagina.
   ============================================================ */

const TOKEN = /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<[^>]+>/g;
const ATTR = /(\s)(alt|title|aria-label|placeholder|content|data-suffix)="([^"]*)"/g;
const OG_LOCALE = { it: 'it_CH', de: 'de_CH', fr: 'fr_CH', en: 'en_GB' };
const HAS_WORD = /[A-Za-zÀ-ÿ]/;

const norm = s => s.replace(/\s+/g, ' ').trim();

/**
 * @param {string} html  index.html in italiano
 * @param {'it'|'de'|'fr'|'en'} lang
 * @param {{ TESTI: Record<string, Record<string, string>>, UGUALI: Set<string>, SCRIPT: Array<Record<string, string>> }} dict
 * @param {{ origin: string, langs: string[] }} opt
 */
export function localizzaHome(html, lang, dict, { origin, langs }) {
  const missing = new Set();
  const used = new Set();
  const translate = (/** @type {string} */ key) => {
    if (lang === 'it' || dict.UGUALI.has(key)) return null;
    const t = dict.TESTI[key];
    if (t && t[lang] != null) { used.add(key); return t[lang]; }
    missing.add(key);
    return null;
  };

  let out = '';
  let last = 0;
  for (const m of html.matchAll(TOKEN)) {
    // testo tra due tag
    const text = html.slice(last, m.index);
    out += translateText(text);
    last = m.index + m[0].length;

    let tag = m[0];
    if (tag.startsWith('<script')) {
      if (lang !== 'it') for (const s of dict.SCRIPT) {
        if (tag.includes(s.it)) { tag = tag.split(s.it).join(s[lang]); used.add('script:' + s.it); }
      }
    } else if (!tag.startsWith('<!--') && !tag.startsWith('<style') && !tag.startsWith('</')) {
      const isMeta = /^<meta\b/i.test(tag);
      tag = tag.replace(ATTR, (all, sp, name, value) => {
        if (name === 'content' && !isMeta) return all;
        if (name === 'content' && !/\b(?:name="description"|property="og:(?:title|description)")/.test(tag)) return all;
        const key = norm(value);
        if (name !== 'data-suffix' && (!key || !HAS_WORD.test(key))) return all;
        const t = translate(name === 'data-suffix' ? value : key);
        return t == null ? all : `${sp}${name}="${t.replace(/"/g, '&quot;')}"`;
      });
    }
    out += tag;
  }
  out += translateText(html.slice(last));

  /** @param {string} text */
  function translateText(text) {
    const key = norm(text);
    if (!key || !HAS_WORD.test(key)) return text;
    const t = translate(key);
    if (t == null) return text;
    const lead = text.match(/^\s*/)[0];
    const trail = text.match(/\s*$/)[0];
    return lead + t + trail;
  }

  if (lang !== 'it') for (const s of dict.SCRIPT) {
    if (!used.has('script:' + s.it)) missing.add('[script] ' + s.it);
  }

  // lingua, link alle altre versioni, lingua corrente nel selettore
  const url = l => `${origin}/${l}`;
  const alternates = [
    `<link rel="canonical" href="${url(lang)}">`,
    ...langs.map(l => `<link rel="alternate" hreflang="${l}" href="${url(l)}">`),
    `<link rel="alternate" hreflang="x-default" href="${url('en')}">`,
    `<meta property="og:url" content="${url(lang)}">`,
    `<meta property="og:locale" content="${OG_LOCALE[lang]}">`,
    ...langs.filter(l => l !== lang).map(l => `<meta property="og:locale:alternate" content="${OG_LOCALE[l]}">`)
  ].join('\n');

  out = out
    .replace(/<html lang="it">/, `<html lang="${lang}">`)
    .replace('</head>', alternates + '\n</head>')
    .replace(new RegExp(`(<a\\b[^>]*\\bdata-set-lang="${lang}")`, 'g'), '$1 aria-current="true"')
    // link alle pagine semplici (/it/privacy…) → stessa pagina nella lingua corrente
    .replace(/(\shref=")\/it\//g, `$1/${lang}/`)
    // percorsi assoluti: le pagine stanno in /it, /de… (e /it/ con la barra)
    .replace(/(\s(?:src|href|poster)=")(img|video|assets)\//g, '$1/$2/')
    .replace(/(\s(?:srcset|imagesrcset)=")([^"]*)"/g, (all, pre, list) =>
      pre + list.replace(/(^|,\s*)(img|video)\//g, '$1/$2/') + '"');

  if (!out.includes(`<html lang="${lang}">`)) throw new Error('pagina-lingue: <html lang="it"> non trovato');

  const unused = lang === 'it' ? [] : Object.keys(dict.TESTI).filter(k => !used.has(k));
  return { html: out, missing: [...missing], unused };
}

const escHtml = (/** @type {string} */ s) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] || c);

/**
 * Pagina semplice da modello: {{lang}} e {{t.chiave}}.
 * @param {string} template
 * @param {'it'|'de'|'fr'|'en'} lang
 * @param {Record<string, Record<string, string>>} texts
 */
export function paginaLingua(template, lang, texts) {
  const missing = [];
  const html = template.replace(/\{\{(lang|t\.(\w+))\}\}/g, (all, what, key) => {
    if (what === 'lang') return lang;
    const v = texts[key]?.[lang];
    if (v == null) { missing.push(key); return all; }
    return escHtml(v);
  });
  const rest = html.match(/\{\{[^}]*\}\}/g);
  if (rest) missing.push(...rest.filter(r => !r.startsWith('{{t.')));
  return { html, missing };
}
