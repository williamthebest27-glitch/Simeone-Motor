/* ============================================================
   Imperial Performance — lista richiesta e modulo di invio

   Nessun carrello e nessun pagamento: il cliente raccoglie uno o
   più prodotti in una "richiesta" (salvata nel browser), compila
   i suoi dati e la invia. La richiesta arriva nel pannello /admin.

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
    '<button class="smr-fab" type="button" data-richiesta-apri aria-label="Apri la tua richiesta" hidden>' +
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4h8l1 3h3v13H4V7h3l1-3Z"/><path d="M9 12h6M9 16h4"/></svg>' +
      '<span>La tua richiesta</span><b data-richiesta-count>0</b>' +
    '</button>' +
    '<div class="smr-scrim" data-smr-close></div>' +
    '<aside class="smr-panel" role="dialog" aria-modal="true" aria-labelledby="smr-title">' +
      '<header class="smr-head">' +
        '<div><p class="smr-eyebrow">Nessun pagamento online</p><h2 id="smr-title">La tua richiesta</h2></div>' +
        '<button class="smr-x" type="button" data-smr-close aria-label="Chiudi"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>' +
      '</header>' +
      '<div class="smr-body">' +
        '<ul class="smr-list" id="smr-list"></ul>' +
        '<div class="smr-empty" id="smr-empty"><p>Non hai ancora aggiunto prodotti.</p><a href="/#afs-catalog" class="smr-link" data-smr-close>Sfoglia il catalogo</a></div>' +
        '<form class="smr-form" id="smr-form" novalidate>' +
          '<h3>I tuoi dati</h3>' +
          '<label class="smr-field"><span>Nome e cognome *</span><input name="nome" autocomplete="name" required maxlength="120"></label>' +
          '<div class="smr-row">' +
            '<label class="smr-field"><span>Email *</span><input name="email" type="email" autocomplete="email" required maxlength="254"></label>' +
            '<label class="smr-field"><span>Telefono</span><input name="telefono" type="tel" autocomplete="tel" maxlength="40"></label>' +
          '</div>' +
          '<label class="smr-field"><span>Messaggio</span><textarea name="messaggio" rows="4" maxlength="5000" placeholder="Es. modello e anno dell\'auto, misura attuale, domande sul montaggio…"></textarea></label>' +
          '<label class="smr-hp" aria-hidden="true">Lascia vuoto<input name="sito_web" tabindex="-1" autocomplete="off"></label>' +
          '<label class="smr-check"><input type="checkbox" name="privacy" required><span>Acconsento al trattamento dei miei dati per ricevere una risposta a questa richiesta. *</span></label>' +
          '<div class="smr-turnstile" id="smr-turnstile"></div>' +
          '<p class="smr-error" id="smr-error" role="alert" hidden></p>' +
          '<button class="smr-send" type="submit">Invia la richiesta' +
            '<svg width="17" height="14" viewBox="0 0 17 14" fill="none" aria-hidden="true"><path d="M1 7h14M10 1.5 15.5 7 10 12.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
          '</button>' +
          '<p class="smr-fine">Ti rispondiamo con disponibilità e preventivo. Inviare la richiesta non è un ordine e non comporta alcun impegno.</p>' +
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
          '<small>' + (it.variantLabel ? esc(it.variantLabel) : "Misura da definire con l'officina") + '</small></div>' +
        '<label class="smr-item__qty"><span class="smr-sr">Quantità</span><input type="number" min="1" max="99" value="' + (it.quantity || 1) + '" data-smr-qty="' + i + '" inputmode="numeric"></label>' +
        '<button class="smr-item__rm" type="button" data-smr-remove="' + i + '" aria-label="Rimuovi ' + esc(it.name) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>' +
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
      turnstileId = window.turnstile.render(holder, { sitekey: key, theme: "dark", language: "it" });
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
    if (!items.length) return showError("Aggiungi almeno un prodotto alla richiesta.");
    var fd = new FormData(form);
    var data = {
      nome: String(fd.get("nome") || "").trim(),
      email: String(fd.get("email") || "").trim(),
      telefono: String(fd.get("telefono") || "").trim(),
      messaggio: String(fd.get("messaggio") || "").trim(),
      privacy: fd.get("privacy") === "on",
      sito_web: String(fd.get("sito_web") || ""),
      pagina: location.href,
      t: openedAt,
      items: items.map(function (i) { return { product_id: i.productId, variant_id: i.variantId || null, quantity: i.quantity || 1 }; })
    };
    if (data.nome.length < 2) return showError("Inserisci nome e cognome.", "nome");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email)) return showError("Inserisci un indirizzo email valido.", "email");
    if (data.telefono && !/^[+0-9 ()./-]{6,40}$/.test(data.telefono)) return showError("Numero di telefono non valido.", "telefono");
    if (!data.privacy) return showError("Serve il consenso al trattamento dei dati.", "privacy");
    if (siteKey()) {
      data.turnstile = window.turnstile && turnstileId !== null ? window.turnstile.getResponse(turnstileId) : "";
      if (!data.turnstile) return showError("Completa la verifica anti-spam.");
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
      if (!r.ok) throw { message: r.body.error || "Invio non riuscito, riprova.", field: r.body.field };
      try { localStorage.removeItem(KEY); } catch (e2) {}
      location.href = "/richiesta-inviata?n=" + encodeURIComponent(r.body.numero);
    }).catch(function (err) {
      var field = err && err.field ? String(err.field).split(".")[0] : null;
      showError((err && err.message) || "Connessione non riuscita: controlla la rete e riprova.", field && field !== "items" ? field : null);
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
      if (items.length >= MAX_ITEMS) { toast("Puoi richiedere al massimo " + MAX_ITEMS + " prodotti per volta."); return; }
      items.push({
        productId: item.productId, variantId: item.variantId || null, name: item.name,
        variantLabel: item.variantLabel || "", image: item.image || "", url: item.url || "", quantity: q
      });
    }
    save(items);
    toast("Aggiunto alla richiesta: " + item.name);
  }

  window.SimeoneRichiesta = { add: add, open: open, close: close, count: function () { return load().length; } };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
