/* ============================================================
   Imperial Performance — lista richiesta e modulo di invio

   Nessun carrello e nessun pagamento: il cliente raccoglie uno o
   più prodotti in una "richiesta" (salvata nel browser), compila
   i suoi dati e la invia. La richiesta arriva nel pannello /admin.

   Lingua: quella della pagina (<html lang>), it/de/fr/en.
   Con la richiesta partono lingua e valuta mostrata al cliente,
   così l'email di conferma è nella sua lingua.

   API globale:
     SimeoneRichiesta.add({ productId, variantId, name, variantLabel, image, url, quantity })
     SimeoneRichiesta.open()
     SimeoneRichiesta.count()
   Elementi con [data-richiesta-apri] aprono il pannello,
   [data-richiesta-count] mostrano il numero di prodotti.
   ============================================================ */
(function () {
  "use strict";
  if (window.SimeoneRichiesta) return;

  var KEY = "sm-richiesta-v1";
  var MAX_ITEMS = 20;
  var openedAt = Date.now();
  var lastFocus = null;
  var turnstileId = null;

  var LANG = (document.documentElement.lang || "it").slice(0, 2).toLowerCase();
  if (["it", "de", "fr", "en"].indexOf(LANG) < 0) LANG = "it";

  var TXT = {
    it: {
      openAria: "Apri la tua richiesta", yourRequest: "La tua richiesta", noPayment: "Nessun pagamento online", close: "Chiudi",
      empty: "Non hai ancora aggiunto prodotti.", browse: "Sfoglia il catalogo", yourData: "I tuoi dati",
      name: "Nome e cognome *", email: "Email *", phone: "Telefono", message: "Messaggio",
      messagePh: "Es. modello e anno dell’auto, misura attuale, domande sul montaggio…", hp: "Lascia vuoto",
      consent: "Acconsento al trattamento dei miei dati per ricevere una risposta a questa richiesta", privacyLink: "informativa privacy",
      send: "Invia la richiesta",
      fine: "Ti rispondiamo con disponibilità e preventivo. Inviare la richiesta non è un ordine e non comporta alcun impegno.", termsLink: "Termini e condizioni",
      sizeTbd: "Misura da definire con l’officina", qty: "Quantità", remove: "Rimuovi {name}",
      errEmpty: "Aggiungi almeno un prodotto alla richiesta.", errName: "Inserisci nome e cognome.",
      errEmail: "Inserisci un indirizzo email valido.", errPhone: "Numero di telefono non valido.",
      errPrivacy: "Serve il consenso al trattamento dei dati.", errMessage: "Il messaggio è troppo lungo.",
      errTurnstile: "Completa la verifica anti-spam.", errTurnstileFail: "Verifica anti-spam non superata: riprova.",
      errTooFast: "Invio troppo rapido: attendi qualche secondo e riprova.",
      errRate: "Hai già inviato diverse richieste: riprova tra un’ora o scrivici a info@imperial-performance.com.",
      errProduct: "Uno dei prodotti non è più disponibile: aggiorna la pagina e riprova.",
      errVariant: "Una delle misure scelte non è più disponibile: aggiorna la pagina e riprova.",
      errItems: "Elenco prodotti non valido.", errGeneric: "Invio non riuscito, riprova.",
      errNetwork: "Connessione non riuscita: controlla la rete e riprova.",
      maxItems: "Puoi richiedere al massimo {n} prodotti per volta.", added: "Aggiunto alla richiesta: {name}"
    },
    de: {
      openAria: "Ihre Anfrage öffnen", yourRequest: "Ihre Anfrage", noPayment: "Keine Online-Zahlung", close: "Schliessen",
      empty: "Sie haben noch keine Produkte hinzugefügt.", browse: "Katalog durchsuchen", yourData: "Ihre Angaben",
      name: "Vor- und Nachname *", email: "E-Mail *", phone: "Telefon", message: "Nachricht",
      messagePh: "z. B. Modell und Baujahr des Autos, aktuelle Grösse, Fragen zur Montage…", hp: "Leer lassen",
      consent: "Ich stimme der Verarbeitung meiner Daten zu, um eine Antwort auf diese Anfrage zu erhalten", privacyLink: "Datenschutzerklärung",
      send: "Anfrage senden",
      fine: "Wir antworten mit Verfügbarkeit und Angebot. Die Anfrage ist keine Bestellung und unverbindlich.", termsLink: "AGB",
      sizeTbd: "Grösse mit der Werkstatt abzuklären", qty: "Menge", remove: "{name} entfernen",
      errEmpty: "Fügen Sie der Anfrage mindestens ein Produkt hinzu.", errName: "Bitte geben Sie Vor- und Nachnamen ein.",
      errEmail: "Bitte geben Sie eine gültige E-Mail-Adresse ein.", errPhone: "Ungültige Telefonnummer.",
      errPrivacy: "Die Einwilligung zur Datenverarbeitung ist erforderlich.", errMessage: "Die Nachricht ist zu lang.",
      errTurnstile: "Bitte schliessen Sie die Spam-Prüfung ab.", errTurnstileFail: "Spam-Prüfung nicht bestanden: Bitte erneut versuchen.",
      errTooFast: "Zu schnell gesendet: Bitte warten Sie einige Sekunden und versuchen Sie es erneut.",
      errRate: "Sie haben bereits mehrere Anfragen gesendet: Versuchen Sie es in einer Stunde erneut oder schreiben Sie uns an info@imperial-performance.com.",
      errProduct: "Eines der Produkte ist nicht mehr verfügbar: Laden Sie die Seite neu und versuchen Sie es erneut.",
      errVariant: "Eine der gewählten Grössen ist nicht mehr verfügbar: Laden Sie die Seite neu und versuchen Sie es erneut.",
      errItems: "Ungültige Produktliste.", errGeneric: "Senden fehlgeschlagen, bitte erneut versuchen.",
      errNetwork: "Verbindung fehlgeschlagen: Prüfen Sie Ihre Internetverbindung und versuchen Sie es erneut.",
      maxItems: "Sie können höchstens {n} Produkte auf einmal anfragen.", added: "Zur Anfrage hinzugefügt: {name}"
    },
    fr: {
      openAria: "Ouvrir votre demande", yourRequest: "Votre demande", noPayment: "Aucun paiement en ligne", close: "Fermer",
      empty: "Vous n’avez encore ajouté aucun produit.", browse: "Parcourir le catalogue", yourData: "Vos coordonnées",
      name: "Nom et prénom *", email: "E-mail *", phone: "Téléphone", message: "Message",
      messagePh: "Ex. modèle et année de la voiture, taille actuelle, questions sur le montage…", hp: "Laisser vide",
      consent: "J’accepte le traitement de mes données afin de recevoir une réponse à cette demande", privacyLink: "politique de confidentialité",
      send: "Envoyer la demande",
      fine: "Nous vous répondons avec la disponibilité et un devis. Envoyer la demande n’est pas une commande et ne vous engage à rien.", termsLink: "Conditions générales",
      sizeTbd: "Taille à définir avec l’atelier", qty: "Quantité", remove: "Retirer {name}",
      errEmpty: "Ajoutez au moins un produit à la demande.", errName: "Indiquez votre nom et prénom.",
      errEmail: "Indiquez une adresse e-mail valide.", errPhone: "Numéro de téléphone non valide.",
      errPrivacy: "Le consentement au traitement des données est nécessaire.", errMessage: "Le message est trop long.",
      errTurnstile: "Veuillez compléter la vérification anti-spam.", errTurnstileFail: "Vérification anti-spam échouée : réessayez.",
      errTooFast: "Envoi trop rapide : attendez quelques secondes et réessayez.",
      errRate: "Vous avez déjà envoyé plusieurs demandes : réessayez dans une heure ou écrivez-nous à info@imperial-performance.com.",
      errProduct: "L’un des produits n’est plus disponible : actualisez la page et réessayez.",
      errVariant: "L’une des tailles choisies n’est plus disponible : actualisez la page et réessayez.",
      errItems: "Liste de produits non valide.", errGeneric: "Échec de l’envoi, réessayez.",
      errNetwork: "Connexion impossible : vérifiez le réseau et réessayez.",
      maxItems: "Vous pouvez demander au maximum {n} produits à la fois.", added: "Ajouté à la demande : {name}"
    },
    en: {
      openAria: "Open your request", yourRequest: "Your request", noPayment: "No online payment", close: "Close",
      empty: "You haven’t added any products yet.", browse: "Browse the catalogue", yourData: "Your details",
      name: "Full name *", email: "Email *", phone: "Phone", message: "Message",
      messagePh: "E.g. car model and year, current size, fitting questions…", hp: "Leave empty",
      consent: "I consent to the processing of my data in order to receive a reply to this request", privacyLink: "privacy policy",
      send: "Send request",
      fine: "We reply with availability and a quote. Sending the request is not an order and involves no commitment.", termsLink: "Terms and conditions",
      sizeTbd: "Size to be agreed with the workshop", qty: "Quantity", remove: "Remove {name}",
      errEmpty: "Add at least one product to the request.", errName: "Please enter your full name.",
      errEmail: "Please enter a valid email address.", errPhone: "Invalid phone number.",
      errPrivacy: "Consent to data processing is required.", errMessage: "The message is too long.",
      errTurnstile: "Please complete the anti-spam check.", errTurnstileFail: "Anti-spam check failed: please try again.",
      errTooFast: "Sent too quickly: wait a few seconds and try again.",
      errRate: "You have already sent several requests: try again in an hour or write to us at info@imperial-performance.com.",
      errProduct: "One of the products is no longer available: refresh the page and try again.",
      errVariant: "One of the chosen sizes is no longer available: refresh the page and try again.",
      errItems: "Invalid product list.", errGeneric: "Sending failed, please try again.",
      errNetwork: "Connection failed: check your network and try again.",
      maxItems: "You can request at most {n} products at a time.", added: "Added to request: {name}"
    }
  };
  function t(k, vars) {
    var s = TXT[LANG][k] || TXT.it[k] || k;
    return s.replace(/\{(\w+)\}/g, function (m, v) { return vars && vars[v] != null ? vars[v] : m; });
  }

  /* errori del server ("code") → messaggio nella lingua della pagina */
  var FIELD_ERR = { nome: "errName", email: "errEmail", telefono: "errPhone", privacy: "errPrivacy", messaggio: "errMessage", items: "errItems" };
  var CODE_ERR = {
    too_fast: "errTooFast", turnstile: "errTurnstileFail", rate_limit: "errRate", rejected: "errGeneric",
    product_not_available: "errProduct", variant_not_available: "errVariant",
    quantity_invalid: "errItems", items_invalid: "errItems"
  };
  function serverMessage(body) {
    var field = body && body.field ? String(body.field).split(".")[0] : "";
    if (body && body.code === "invalid" && FIELD_ERR[field]) return t(FIELD_ERR[field]);
    if (body && CODE_ERR[body.code]) return t(CODE_ERR[body.code]);
    return LANG === "it" && body && body.error ? body.error : t("errGeneric");
  }

  /* valuta mostrata al cliente: scelta esplicita o quella decisa dalla pagina */
  var currency = null;
  function readCurrencyCookie() {
    var m = document.cookie.match(/(?:^|; )sm_valuta=(CHF|EUR)(?:;|$)/);
    return m ? m[1] : null;
  }
  if (window.__smCurrency && window.__smCurrency.then) {
    window.__smCurrency.then(function (c) { currency = c === "EUR" ? "EUR" : "CHF"; }, function () {});
  }
  window.addEventListener("sm:valuta", function (e) { currency = e.detail === "EUR" ? "EUR" : "CHF"; });

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function load() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(v) ? v.filter(function (i) { return i && i.productId; }) : [];
    } catch (e) { return []; }
  }
  function save(items) {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {}
    paintCount();
    if (root && root.classList.contains("is-open")) renderList();
  }

  /* ---------- markup ---------- */
  var root = document.createElement("div");
  root.className = "smr";
  root.innerHTML =
    '<button class="smr-fab" type="button" data-richiesta-apri aria-label="' + esc(t("openAria")) + '" hidden>' +
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4h8l1 3h3v13H4V7h3l1-3Z"/><path d="M9 12h6M9 16h4"/></svg>' +
      '<span>' + esc(t("yourRequest")) + '</span><b data-richiesta-count>0</b>' +
    '</button>' +
    '<div class="smr-scrim" data-smr-close></div>' +
    '<aside class="smr-panel" role="dialog" aria-modal="true" aria-labelledby="smr-title">' +
      '<header class="smr-head">' +
        '<div><p class="smr-eyebrow">' + esc(t("noPayment")) + '</p><h2 id="smr-title">' + esc(t("yourRequest")) + '</h2></div>' +
        '<button class="smr-x" type="button" data-smr-close aria-label="' + esc(t("close")) + '"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>' +
      '</header>' +
      '<div class="smr-body">' +
        '<ul class="smr-list" id="smr-list"></ul>' +
        '<div class="smr-empty" id="smr-empty"><p>' + esc(t("empty")) + '</p><a href="/' + LANG + '#afs-catalog" class="smr-link" data-smr-close>' + esc(t("browse")) + '</a></div>' +
        '<form class="smr-form" id="smr-form" novalidate>' +
          '<h3>' + esc(t("yourData")) + '</h3>' +
          '<label class="smr-field"><span>' + esc(t("name")) + '</span><input name="nome" autocomplete="name" required maxlength="120"></label>' +
          '<div class="smr-row">' +
            '<label class="smr-field"><span>' + esc(t("email")) + '</span><input name="email" type="email" autocomplete="email" required maxlength="254"></label>' +
            '<label class="smr-field"><span>' + esc(t("phone")) + '</span><input name="telefono" type="tel" autocomplete="tel" maxlength="40"></label>' +
          '</div>' +
          '<label class="smr-field"><span>' + esc(t("message")) + '</span><textarea name="messaggio" rows="4" maxlength="5000" placeholder="' + esc(t("messagePh")) + '"></textarea></label>' +
          '<label class="smr-hp" aria-hidden="true">' + esc(t("hp")) + '<input name="sito_web" tabindex="-1" autocomplete="off"></label>' +
          '<label class="smr-check"><input type="checkbox" name="privacy" required><span>' + esc(t("consent")) +
            ' (<a href="/' + LANG + '/privacy" target="_blank" rel="noopener">' + esc(t("privacyLink")) + '</a>). *</span></label>' +
          '<div class="smr-turnstile" id="smr-turnstile"></div>' +
          '<p class="smr-error" id="smr-error" role="alert" hidden></p>' +
          '<button class="smr-send" type="submit">' + esc(t("send")) +
            '<svg width="17" height="14" viewBox="0 0 17 14" fill="none" aria-hidden="true"><path d="M1 7h14M10 1.5 15.5 7 10 12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
          '</button>' +
          '<p class="smr-fine">' + esc(t("fine")) + ' <a href="/' + LANG + '/termini" target="_blank" rel="noopener">' + esc(t("termsLink")) + '</a></p>' +
        '</form>' +
      '</div>' +
    '</aside>' +
    '<div class="smr-toast" id="smr-toast" role="status" aria-live="polite"></div>';

  function mount() {
    document.body.appendChild(root);
    paintCount();
    bind();
  }

  var panel, list, empty, form, errorEl, toastEl;
  function bind() {
    panel = root.querySelector(".smr-panel");
    list = root.querySelector("#smr-list");
    empty = root.querySelector("#smr-empty");
    form = root.querySelector("#smr-form");
    errorEl = root.querySelector("#smr-error");
    toastEl = root.querySelector("#smr-toast");

    document.addEventListener("click", function (e) {
      var opener = e.target.closest("[data-richiesta-apri]");
      if (opener) { e.preventDefault(); open(); return; }
      if (e.target.closest("[data-smr-close]")) close();
    });
    document.addEventListener("keydown", function (e) {
      if (!root.classList.contains("is-open")) return;
      if (e.key === "Escape") close();
      if (e.key === "Tab") trapFocus(e);
    });
    list.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-smr-remove]");
      if (!btn) return;
      var items = load();
      items.splice(+btn.getAttribute("data-smr-remove"), 1);
      save(items);
    });
    list.addEventListener("change", function (e) {
      var inp = e.target.closest("[data-smr-qty]");
      if (!inp) return;
      var items = load(), i = +inp.getAttribute("data-smr-qty");
      var q = Math.max(1, Math.min(99, parseInt(inp.value, 10) || 1));
      inp.value = q;
      if (items[i]) { items[i].quantity = q; save(items); }
    });
    form.addEventListener("submit", submit);
    window.addEventListener("storage", function (e) { if (e.key === KEY) { paintCount(); renderList(); } });
  }

  function paintCount() {
    var n = load().length;
    document.querySelectorAll("[data-richiesta-count]").forEach(function (el) {
      el.textContent = n;
      el.hidden = n === 0 && !el.closest(".smr-fab");
    });
    var fab = root.querySelector(".smr-fab");
    if (fab) fab.hidden = n === 0 || document.querySelector("[data-richiesta-apri]:not(.smr-fab)") !== null && window.innerWidth > 760;
  }

  function renderList() {
    var items = load();
    empty.hidden = items.length > 0;
    form.hidden = items.length === 0;
    list.innerHTML = items.map(function (it, i) {
      return '<li class="smr-item">' +
        '<a class="smr-item__img" href="' + esc(it.url || "#") + '">' + (it.image ? '<img src="' + esc(it.image) + '" alt="" loading="lazy">' : '<span></span>') + '</a>' +
        '<div class="smr-item__txt"><a href="' + esc(it.url || "#") + '"><b>' + esc(it.name) + '</b></a>' +
          '<small>' + esc(it.variantLabel || t("sizeTbd")) + '</small></div>' +
        '<label class="smr-item__qty"><span class="smr-sr">' + esc(t("qty")) + '</span><input type="number" min="1" max="99" value="' + (it.quantity || 1) + '" data-smr-qty="' + i + '" inputmode="numeric"></label>' +
        '<button class="smr-item__rm" type="button" data-smr-remove="' + i + '" aria-label="' + esc(t("remove", { name: it.name })) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>' +
      '</li>';
    }).join("");
  }

  function open() {
    lastFocus = document.activeElement;
    renderList();
    root.classList.add("is-open");
    document.documentElement.classList.add("smr-lock");
    setupTurnstile();
    setTimeout(function () {
      var first = form.hidden ? root.querySelector(".smr-x") : form.querySelector("input[name=nome]");
      if (first) first.focus();
    }, 60);
  }
  function close() {
    root.classList.remove("is-open");
    document.documentElement.classList.remove("smr-lock");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function trapFocus(e) {
    var f = panel.querySelectorAll("a[href], button:not([disabled]), input:not([type=hidden]):not([tabindex='-1']), textarea, select");
    f = Array.prototype.filter.call(f, function (el) { return el.offsetParent !== null; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("is-show");
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(function () { toastEl.classList.remove("is-show"); }, 2600);
  }

  /* ---------- Turnstile (solo se configurato) ---------- */
  function siteKey() { return window.SM_TURNSTILE || null; }
  function setupTurnstile() {
    var key = siteKey();
    if (!key || turnstileId !== null) return;
    var holder = root.querySelector("#smr-turnstile");
    function render() {
      if (!window.turnstile) return;
      turnstileId = window.turnstile.render(holder, { sitekey: key, theme: "dark", language: LANG });
    }
    if (window.turnstile) render();
    else {
      var s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true; s.onload = render;
      document.head.appendChild(s);
    }
  }

  /* ---------- invio ---------- */
  function showError(msg, fieldName) {
    errorEl.textContent = msg;
    errorEl.hidden = false;
    if (fieldName) {
      var f = form.querySelector('[name="' + fieldName + '"]');
      if (f) { f.setAttribute("aria-invalid", "true"); f.focus(); }
    }
  }

  function submit(e) {
    e.preventDefault();
    errorEl.hidden = true;
    form.querySelectorAll("[aria-invalid]").forEach(function (el) { el.removeAttribute("aria-invalid"); });

    var items = load();
    if (!items.length) return showError(t("errEmpty"));
    var fd = new FormData(form);
    var data = {
      nome: String(fd.get("nome") || "").trim(),
      email: String(fd.get("email") || "").trim(),
      telefono: String(fd.get("telefono") || "").trim(),
      messaggio: String(fd.get("messaggio") || "").trim(),
      privacy: fd.get("privacy") === "on",
      sito_web: String(fd.get("sito_web") || ""),
      pagina: location.href,
      lingua: LANG,
      t: openedAt,
      items: items.map(function (i) { return { product_id: i.productId, variant_id: i.variantId || null, quantity: i.quantity || 1 }; })
    };
    var cur = readCurrencyCookie() || currency;
    if (cur) data.valuta = cur;   // senza: il server usa la stessa regola della pagina (paese)
    if (data.nome.length < 2) return showError(t("errName"), "nome");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email)) return showError(t("errEmail"), "email");
    if (data.telefono && !/^[+0-9 ()./-]{6,40}$/.test(data.telefono)) return showError(t("errPhone"), "telefono");
    if (!data.privacy) return showError(t("errPrivacy"), "privacy");
    if (siteKey()) {
      data.turnstile = window.turnstile && turnstileId !== null ? window.turnstile.getResponse(turnstileId) : "";
      if (!data.turnstile) return showError(t("errTurnstile"));
    }

    var btn = form.querySelector(".smr-send");
    btn.disabled = true;
    btn.classList.add("is-loading");
    fetch("/api/richieste", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(data)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) { return { ok: res.ok, body: body }; });
    }).then(function (r) {
      if (!r.ok) throw { message: serverMessage(r.body), field: r.body.field };
      try { localStorage.removeItem(KEY); } catch (e2) {}
      // per il pulsante "Invia anche su WhatsApp" della pagina di conferma
      // (whatsapp.js): resta solo in questa scheda e solo per questa richiesta
      try {
        sessionStorage.setItem("sm-richiesta-wa", JSON.stringify({
          n: r.body.numero, nome: data.nome, messaggio: data.messaggio.slice(0, 600),
          items: items.map(function (i) { return { name: i.name, variant: i.variantLabel || "", qty: i.quantity || 1 }; })
        }));
      } catch (e3) {}
      location.href = "/" + LANG + "/richiesta-inviata?n=" + encodeURIComponent(r.body.numero);
    }).catch(function (err) {
      var field = err && err.field ? String(err.field).split(".")[0] : null;
      showError((err && err.message) || t("errNetwork"), field && field !== "items" ? field : null);
      if (window.turnstile && turnstileId !== null) window.turnstile.reset(turnstileId);
    }).then(function () {
      btn.disabled = false;
      btn.classList.remove("is-loading");
    });
  }

  /* ---------- API ---------- */
  function add(item) {
    if (!item || !item.productId) return;
    var items = load();
    var q = Math.max(1, Math.min(99, parseInt(item.quantity, 10) || 1));
    var same = items.find(function (i) { return i.productId === item.productId && (i.variantId || null) === (item.variantId || null); });
    if (same) same.quantity = Math.min(99, (same.quantity || 1) + q);
    else {
      if (items.length >= MAX_ITEMS) { toast(t("maxItems", { n: MAX_ITEMS })); return; }
      items.push({
        productId: item.productId, variantId: item.variantId || null, name: item.name,
        variantLabel: item.variantLabel || "", image: item.image || "", url: item.url || "", quantity: q
      });
    }
    save(items);
    toast(t("added", { name: item.name }));
  }

  window.SimeoneRichiesta = { add: add, open: open, close: close, count: function () { return load().length; } };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
