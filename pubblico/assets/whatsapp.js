/* ============================================================
   Imperial Performance — WhatsApp (sito Vercel)

   1. Pulsante fisso in basso a sinistra su tutte le pagine (home,
      schede prodotto, pagine semplici). Apre una chat con il negozio
      con un saluto già scritto; nella scheda di un prodotto il
      messaggio porta anche nome e link del prodotto.
   2. Pagina "richiesta inviata": il pulsante per mandare anche su
      WhatsApp la richiesta appena registrata, già compilata. La
      richiesta è comunque nel pannello /admin: WhatsApp è in più e
      solo se il cliente lo sceglie, perché il messaggio lo invia lui
      dalla sua app. I dati arrivano da richiesta.js, che prima di
      aprire questa pagina li lascia in sessionStorage
      ("sm-richiesta-wa", solo per la scheda aperta).

   Nessuno script di WhatsApp o Meta: sono semplici link a wa.me,
   aperti solo quando il cliente li tocca.
   Lingua: quella della pagina (<html lang>), it/de/fr/en.
   ============================================================ */
(function () {
  "use strict";
  if (window.SimeoneWhatsApp) return;

  var NUMERO = "41795573491";   // +41 79 557 34 91
  var WA_KEY = "sm-richiesta-wa";

  var LANG = (document.documentElement.lang || "it").slice(0, 2).toLowerCase();
  if (["it", "de", "fr", "en"].indexOf(LANG) < 0) LANG = "it";

  var TXT = {
    it: {
      fab: "Scrivici su WhatsApp",
      hello: "Ciao Imperial Performance, vorrei qualche informazione.",
      product: "Ciao Imperial Performance, vorrei informazioni su questo prodotto:",
      request: "Ciao Imperial Performance, ho appena inviato dal sito la richiesta {n}.",
      items: "Prodotti:", name: "Nome:", message: "Messaggio:", sizeTbd: "misura da definire"
    },
    de: {
      fab: "Schreiben Sie uns auf WhatsApp",
      hello: "Hallo Imperial Performance, ich hätte gerne einige Informationen.",
      product: "Hallo Imperial Performance, ich hätte gerne Informationen zu diesem Produkt:",
      request: "Hallo Imperial Performance, ich habe soeben über die Website die Anfrage {n} gesendet.",
      items: "Produkte:", name: "Name:", message: "Nachricht:", sizeTbd: "Grösse noch offen"
    },
    fr: {
      fab: "Écrivez-nous sur WhatsApp",
      hello: "Bonjour Imperial Performance, j’aimerais quelques informations.",
      product: "Bonjour Imperial Performance, j’aimerais des informations sur ce produit :",
      request: "Bonjour Imperial Performance, je viens d’envoyer depuis le site la demande {n}.",
      items: "Produits :", name: "Nom :", message: "Message :", sizeTbd: "taille à définir"
    },
    en: {
      fab: "Chat with us on WhatsApp",
      hello: "Hi Imperial Performance, I’d like some information.",
      product: "Hi Imperial Performance, I’d like some information about this product:",
      request: "Hi Imperial Performance, I’ve just sent request {n} from the website.",
      items: "Products:", name: "Name:", message: "Message:", sizeTbd: "size to be agreed"
    }
  };
  var t = TXT[LANG];

  function link(text) {
    return "https://wa.me/" + NUMERO + (text ? "?text=" + encodeURIComponent(text) : "");
  }

  /* logo WhatsApp (Simple Icons, CC0) */
  var ICON = '<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor" aria-hidden="true" focusable="false"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>';

  /* Il pulsante sta sopra la pagina ma sotto le finestre del sito.
     Come l'avviso sui cookie, sparisce mentre è aperta una finestra a
     tutto schermo (menu mobile, scheda rapida, filtri, pannello della
     richiesta) e durante il preloader della home; con l'avviso sui
     cookie aperto sale sopra di esso (--ip-ck-h, da cookie.js). */
  var CSS =
    ".smw{position:fixed;left:20px;bottom:20px;z-index:9990;display:flex;align-items:center;justify-content:center;" +
      "width:56px;height:56px;border-radius:50%;background:#25d366;color:#fff;text-decoration:none;" +
      "box-shadow:0 14px 32px -10px rgba(0,0,0,.75),0 0 0 1px rgba(255,255,255,.14) inset;" +
      "transition:transform .2s,box-shadow .2s,bottom .3s cubic-bezier(.16,1,.3,1),opacity .25s,visibility 0s;}" +
    ".smw:hover{transform:translateY(-2px);box-shadow:0 18px 38px -10px rgba(0,0,0,.8),0 0 0 1px rgba(255,255,255,.2) inset;}" +
    ".smw:focus-visible{outline:2px solid #fff;outline-offset:3px;}" +
    ".smw svg{display:block;width:30px;height:30px;}" +
    ".smw__tip{position:absolute;left:calc(100% + 12px);top:50%;transform:translate(-6px,-50%);white-space:nowrap;" +
      "padding:9px 14px;border-radius:999px;background:rgba(14,14,16,.92);border:1px solid rgba(255,255,255,.12);color:#fff;" +
      "font-size:13.5px;font-weight:500;line-height:1;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;}" +
    ".smw:hover .smw__tip,.smw:focus-visible .smw__tip{opacity:1;transform:translate(0,-50%);}" +
    "html.ipck-on .smw{bottom:calc(20px + var(--ip-ck-h,0px));}" +
    /* spazio in fondo ai footer: a fine pagina il pulsante non copre il testo */
    ".sm-foot,.afc-foot{padding-bottom:60px;}" +
    "html.ip-loading .smw,html:has(.smh-menu.is-open,.afs-modal.is-open,.afs-filters.is-open,.smr.is-open) .smw{" +
      "opacity:0;visibility:hidden;pointer-events:none;transition:opacity .2s,visibility 0s linear .2s;}" +
    /* telefono: più piccolo e nell'angolo, così in cima alla home non
       tocca i punti di forza della hero */
    "@media (max-width:640px){" +
      ".smw{left:12px;bottom:max(12px,env(safe-area-inset-bottom));width:48px;height:48px;}" +
      ".smw svg{width:26px;height:26px;}" +
      "html.ipck-on .smw{bottom:calc(12px + var(--ip-ck-h,0px));}" +
      ".sm-foot,.afc-foot{padding-bottom:48px;}" +
    "}" +
    "@media (hover:none),(max-width:640px){.smw__tip{display:none;}}" +
    "@media (prefers-reduced-motion:reduce){.smw,.smw__tip{transition:none;}}" +
    "@media print{.smw{display:none;}}";

  /* saluto del pulsante: nella scheda di un prodotto, nome e link */
  function fabText() {
    var isProduct = document.querySelector('meta[property="og:type"][content="product"]');
    var h1 = isProduct && document.querySelector("main h1");
    if (!h1) return t.hello;
    var canon = document.querySelector('link[rel="canonical"]');
    var url = (canon && canon.href) || location.href.split("#")[0];
    return t.product + "\n" + h1.textContent.trim() + "\n" + url;
  }

  function mountFab() {
    var style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);

    var a = document.createElement("a");
    a.className = "smw";
    a.href = link(t.hello);
    a.target = "_blank";
    a.rel = "noopener";
    a.setAttribute("aria-label", t.fab);
    a.innerHTML = ICON + '<span class="smw__tip" aria-hidden="true"></span>';
    a.querySelector(".smw__tip").textContent = t.fab;
    // il testo si calcola al tocco: nella scheda prodotto il titolo c'è già
    a.addEventListener("click", function () { a.href = link(fabText()); });
    document.body.appendChild(a);
  }

  /* pagina "richiesta inviata": richiesta già scritta per WhatsApp */
  function requestText(n) {
    var data = null;
    try { data = JSON.parse(sessionStorage.getItem(WA_KEY) || "null"); } catch (e) {}
    if (!data || data.n !== n) data = null;   // dati di un'altra richiesta: solo il numero

    var lines = [t.request.replace("{n}", n)];
    if (data && Array.isArray(data.items) && data.items.length) {
      lines.push("", t.items);
      data.items.slice(0, 20).forEach(function (i) {
        lines.push("• " + (i.qty || 1) + " × " + String(i.name || "").trim() + " — " + (String(i.variant || "").trim() || t.sizeTbd));
      });
    }
    if (data && data.nome) lines.push("", t.name + " " + String(data.nome).trim());
    if (data && data.messaggio) lines.push(t.message + " " + String(data.messaggio).trim());
    return lines.join("\n");
  }

  function mountRequest() {
    var box = document.getElementById("ok-wa");
    var btn = document.getElementById("ok-wa-btn");
    if (!box || !btn) return;
    var n = new URLSearchParams(location.search).get("n") || "";
    if (!/^R-\d{4}-\d{5,}$/.test(n)) return;
    btn.href = link(requestText(n));
    box.hidden = false;
  }

  /* altri link a WhatsApp nelle pagine (es. "WhatsApp" nei contatti della
     home): stesso saluto del pulsante, nella lingua della pagina */
  function mountLinks() {
    document.querySelectorAll("a[data-smw-link]").forEach(function (a) { a.href = link(t.hello); });
  }

  window.SimeoneWhatsApp = { number: NUMERO, link: link };

  function start() { mountFab(); mountRequest(); mountLinks(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
