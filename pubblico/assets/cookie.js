/* ============================================================
   Avviso sui cookie — sito Vercel (home, pagine semplici, schede
   prodotto). Lingua presa da <html lang>.

   Il sito usa solo strumenti tecnici (cookie sm_lang e sm_valuta,
   localStorage e sessionStorage): per l'art. 122 del Codice privacy
   e le Linee guida del Garante del 10 giugno 2021 non serve consenso,
   basta informare. Per questo l'avviso è solo informativo: un pulsante
   per chiuderlo e il link alla cookie policy. Niente «Accetta / Rifiuta»
   che non cambierebbero nulla.
   Se un giorno si aggiungono statistiche, pixel o simili, qui va messa
   la scelta vera (e quegli script vanno caricati solo dopo il sì), poi
   aggiornata la cookie policy (scripts/lingue/pagine.mjs → cookie).

   - Chiuso una volta non ricompare (localStorage "ip-cookie" = versione;
     cambiando VER ricompare a tutti).
   - Con il preloader della home attivo aspetta che il sipario si alzi.
   - Non ruba il focus e non blocca la pagina; Esc lo chiude.
   - Si fa da parte mentre il menu mobile, la scheda rapida di un
     prodotto, i filtri del catalogo o il pannello della richiesta sono
     aperti (e lì Esc chiude la finestra, non l'avviso).
   - Su schermi stretti alza il pulsante della richiesta e gli avvisi
     (variabile --ip-ck-h con l'altezza dell'avviso).
   ============================================================ */
(function () {
  "use strict";
  var KEY = "ip-cookie", VER = "1";
  try { if (localStorage.getItem(KEY) === VER) return; } catch (e) {}

  var lang = (document.documentElement.getAttribute("lang") || "it").slice(0, 2).toLowerCase();
  var T = {
    it: {
      label: "Informativa sui cookie", title: "Solo cookie tecnici",
      text: "Usiamo soltanto cookie tecnici, necessari al funzionamento del sito e a ricordare la lingua e la valuta che scegli. Nessun cookie di profilazione, statistica o pubblicità.",
      ok: "Ho capito", more: "Cookie policy"
    },
    de: {
      label: "Hinweis zu Cookies", title: "Nur technische Cookies",
      text: "Wir verwenden nur technisch notwendige Cookies: Sie sorgen dafür, dass die Website funktioniert, und merken sich die gewählte Sprache und Währung. Keine Cookies für Profiling, Statistik oder Werbung.",
      ok: "Verstanden", more: "Cookie-Richtlinie"
    },
    fr: {
      label: "Information sur les cookies", title: "Uniquement des cookies techniques",
      text: "Nous utilisons uniquement des cookies techniques, nécessaires au fonctionnement du site et à la mémorisation de la langue et de la devise choisies. Aucun cookie de profilage, de statistiques ou de publicité.",
      ok: "J’ai compris", more: "Politique cookies"
    },
    en: {
      label: "Cookie notice", title: "Technical cookies only",
      text: "We only use technical cookies, needed for the website to work and to remember the language and currency you choose. No profiling, analytics or advertising cookies.",
      ok: "Got it", more: "Cookie policy"
    }
  };
  if (!T[lang]) lang = "en";
  var t = T[lang];
  var onPolicy = /\/cookie\/?$/.test(location.pathname);

  var CSS =
    ".ipck{position:fixed;left:20px;bottom:20px;z-index:2147482990;box-sizing:border-box;width:min(400px,calc(100vw - 40px));" +
      "padding:18px 18px 16px;border-radius:20px;border:1px solid rgba(255,255,255,.12);" +
      "background:linear-gradient(180deg,rgba(22,9,9,.94),rgba(10,11,13,.96));color:#f4f5f7;" +
      "-webkit-backdrop-filter:blur(14px) saturate(1.2);backdrop-filter:blur(14px) saturate(1.2);" +
      "box-shadow:0 24px 60px -18px rgba(0,0,0,.85),0 0 0 1px rgba(225,6,0,.18);" +
      "font:400 14px/1.55 'Space Grotesk','Montserrat',system-ui,-apple-system,'Segoe UI',sans-serif;-webkit-font-smoothing:antialiased;" +
      "opacity:0;transform:translateY(14px);transition:opacity .45s cubic-bezier(.16,1,.3,1),transform .45s cubic-bezier(.16,1,.3,1),visibility 0s;}" +
    ".ipck.is-in{opacity:1;transform:none;}" +
    ".ipck.is-in.is-away{opacity:0;visibility:hidden;pointer-events:none;transform:translateY(14px);" +
      "transition:opacity .25s,transform .25s,visibility 0s linear .25s;}" +
    ".ipck *{box-sizing:border-box;}" +
    ".ipck__t{display:flex;align-items:center;gap:10px;margin:0 0 6px;font-weight:600;font-size:15px;letter-spacing:.005em;color:#fff;}" +
    ".ipck__t::before{content:'';flex:none;width:8px;height:8px;border-radius:50%;background:#ff2d23;box-shadow:0 0 10px rgba(255,45,35,.9);}" +
    ".ipck__p{margin:0;color:rgba(255,255,255,.78);}" +
    ".ipck__row{display:flex;align-items:center;flex-wrap:wrap;gap:10px 18px;margin-top:14px;}" +
    ".ipck__ok{appearance:none;-webkit-appearance:none;border:0;cursor:pointer;height:42px;padding:0 20px;border-radius:999px;" +
      "background:linear-gradient(180deg,#ff2d23,#e10600);color:#fff;font-weight:600;font-size:14px;line-height:1;font-family:inherit;" +
      "box-shadow:0 10px 26px -10px rgba(225,6,0,.85),inset 0 1px 0 rgba(255,255,255,.22);transition:transform .2s,box-shadow .2s;}" +
    ".ipck__ok:hover{transform:translateY(-1px);box-shadow:0 14px 30px -10px rgba(225,6,0,.95),inset 0 1px 0 rgba(255,255,255,.22);}" +
    ".ipck__ok:focus-visible,.ipck__more:focus-visible{outline:2px solid #ff2d23;outline-offset:3px;}" +
    ".ipck__more{color:#fff;font-size:13.5px;text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(255,255,255,.4);}" +
    ".ipck__more:hover{text-decoration-color:#ff2d23;}" +
    "@media (max-width:640px){" +
      ".ipck{left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom));width:auto;padding:16px 16px 14px;border-radius:18px;font-size:13.5px;}" +
      ".ipck__ok{flex:1 1 auto;}" +
      "html.ipck-on .smr-fab{bottom:calc(20px + var(--ip-ck-h,0px));}" +
      "html.ipck-on .smr-toast,html.ipck-on .afs-toasts{bottom:calc(24px + var(--ip-ck-h,0px));}" +
    "}" +
    "@media (max-width:520px){html.ipck-on .smr-toast{bottom:calc(80px + var(--ip-ck-h,0px));}}" +
    "@media (prefers-reduced-motion:reduce){.ipck{transition:none;transform:none;}}" +
    "@media print{.ipck{display:none;}}";

  // finestre a tutto schermo (menu mobile, scheda rapida del prodotto,
  // filtri del catalogo, pannello della richiesta): finché una è aperta
  // l'avviso si fa da parte, così non ne copre i pulsanti; poi torna.
  var OVERLAY = ".smh-menu.is-open,.afs-modal.is-open,.afs-filters.is-open,.smr.is-open";
  var box = null, away = false, watcher = null, pending = 0;

  function setOffset() {
    if (!box) return;
    document.documentElement.style.setProperty("--ip-ck-h", (box.offsetHeight + 12) + "px");
  }

  function checkAway() {
    pending = 0;
    if (!box) return;
    var on = !!document.querySelector(OVERLAY);
    if (on === away) return;
    away = on;
    box.classList.toggle("is-away", on);
    document.documentElement.classList.toggle("ipck-on", !on);
  }

  function queueCheck() { if (!pending) pending = requestAnimationFrame(checkAway); }

  function close() {
    try { localStorage.setItem(KEY, VER); } catch (e) {}
    if (!box) return;
    var el = box;
    box = null;
    el.classList.remove("is-in");
    document.documentElement.classList.remove("ipck-on");
    document.documentElement.style.removeProperty("--ip-ck-h");
    window.removeEventListener("resize", setOffset);
    document.removeEventListener("keydown", onKey);
    if (watcher) { watcher.disconnect(); watcher = null; }
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 450);
  }

  // con una finestra aperta Esc chiude quella, non l'avviso
  function onKey(e) { if (e.key === "Escape" && box && !away) close(); }

  function show() {
    if (box || !document.body) return;
    var style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);

    box = document.createElement("section");
    box.className = "ipck";
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", t.label);

    var title = document.createElement("p");
    title.className = "ipck__t";
    title.textContent = t.title;

    var p = document.createElement("p");
    p.className = "ipck__p";
    p.textContent = t.text;

    var row = document.createElement("div");
    row.className = "ipck__row";
    var ok = document.createElement("button");
    ok.type = "button";
    ok.className = "ipck__ok";
    ok.textContent = t.ok;
    ok.addEventListener("click", close);
    row.appendChild(ok);
    if (!onPolicy) {
      var a = document.createElement("a");
      a.className = "ipck__more";
      a.href = "/" + lang + "/cookie";
      a.textContent = t.more;
      row.appendChild(a);
    }

    box.appendChild(title);
    box.appendChild(p);
    box.appendChild(row);
    document.body.appendChild(box);

    document.documentElement.classList.add("ipck-on");
    setOffset();
    window.addEventListener("resize", setOffset);
    document.addEventListener("keydown", onKey);
    if (window.MutationObserver) {
      watcher = new MutationObserver(queueCheck);
      watcher.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"] });
    }
    checkAway();
    requestAnimationFrame(function () { requestAnimationFrame(function () { if (box) box.classList.add("is-in"); }); });
  }

  // home: se il preloader è in corso (html.ip-loading), aspetta che finisca
  function start() {
    var html = document.documentElement;
    if (!html.classList.contains("ip-loading")) { setTimeout(show, 500); return; }
    var mo = new MutationObserver(function () {
      if (html.classList.contains("ip-loading")) return;
      mo.disconnect();
      setTimeout(show, 700);
    });
    mo.observe(html, { attributes: true, attributeFilter: ["class"] });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
