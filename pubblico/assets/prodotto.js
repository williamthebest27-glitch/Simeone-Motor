/* ============================================================
   Imperial Performance — pagina prodotto: galleria, filtro misure,
   scelta della variante e aggiunta alla richiesta.
   ============================================================ */
(function () {
  "use strict";
  var dataEl = document.getElementById("sm-product");
  if (!dataEl) return;
  var P = JSON.parse(dataEl.textContent);
  var byId = {};
  P.variants.forEach(function (v) { byId[v.id] = v; });

  /* ---------- galleria ---------- */
  var main = document.querySelector("[data-gallery-main]");
  document.querySelectorAll("[data-gallery-thumb]").forEach(function (b) {
    b.addEventListener("click", function () {
      main.src = b.getAttribute("data-gallery-thumb");
      main.alt = b.getAttribute("data-alt") || "";
      document.querySelectorAll("[data-gallery-thumb]").forEach(function (x) { x.classList.toggle("is-on", x === b); });
    });
  });

  /* zoom al passaggio del mouse: la foto si ingrandisce intorno al
     puntatore e lo segue, come una lente (solo con mouse). Il centro si
     calcola sulla misura della foto senza trasformazioni (offset*), al
     massimo una volta per frame. L'ingrandimento porta la foto circa
     alla sua risoluzione vera (tra 1,8× e 3×): oltre si vedrebbero solo
     pixel. */
  var zoomBox = main && main.parentNode;
  if (zoomBox && window.matchMedia("(hover:hover) and (pointer:fine)").matches) {
    var zX = 0, zY = 0, zRaf = 0;
    var zPaint = function () {
      zRaf = 0;
      var w = main.offsetWidth, h = main.offsetHeight;
      if (!w || !h) return;
      var r = zoomBox.getBoundingClientRect(),
          fx = (zX - r.left - zoomBox.clientLeft - main.offsetLeft) / w,
          fy = (zY - r.top - zoomBox.clientTop - main.offsetTop) / h;
      main.style.transformOrigin = (Math.max(0, Math.min(1, fx)) * 100).toFixed(1) + "% " + (Math.max(0, Math.min(1, fy)) * 100).toFixed(1) + "%";
      if (!zoomBox.classList.contains("is-zoom")) {
        var nw = main.naturalWidth, nh = main.naturalHeight;
        if (nw && nh) main.style.setProperty("--zs", Math.max(1.8, Math.min(3, nw / Math.min(w, h * nw / nh))).toFixed(2));
        zoomBox.classList.add("is-zoom");
      }
    };
    zoomBox.addEventListener("mousemove", function (e) {
      zX = e.clientX; zY = e.clientY;
      if (!zRaf) zRaf = requestAnimationFrame(zPaint);
    }, { passive: true });
    zoomBox.addEventListener("mouseleave", function () {
      if (zRaf) { cancelAnimationFrame(zRaf); zRaf = 0; }
      zoomBox.classList.remove("is-zoom");
    });
  }

  /* ---------- filtro misure (chip sui campi filtrabili) ---------- */
  var table = document.querySelector("[data-variants]");
  var filterBox = document.querySelector("[data-vfilter]");
  if (table && filterBox) {
    var rows = Array.prototype.slice.call(table.querySelectorAll("tbody tr"));
    var keys = rows.length ? Array.prototype.slice.call(rows[0].attributes)
      .map(function (a) { return a.name; })
      .filter(function (n) { return n.indexOf("data-f-") === 0; }) : [];
    var active = {};
    /* campi che possono contenere un elenco "a, b" (cerchio da forare, set misto) */
    var LIST = { "data-f-foratura": 1, "data-f-diametro": 1, "data-f-larghezza": 1, "data-f-foro_centrale": 1 };
    var valuesOf = function (r, attr) {
      var v = r.getAttribute(attr);
      return !v ? [] : LIST[attr] ? v.split(", ") : [v];
    };
    var groups = keys.map(function (attr) {
      var vals = [];
      rows.forEach(function (r) { valuesOf(r, attr).forEach(function (v) { if (vals.indexOf(v) === -1) vals.push(v); }); });
      vals.sort(function (a, b) { var na = parseFloat(a), nb = parseFloat(b); return isNaN(na) || isNaN(nb) ? a.localeCompare(b) : na - nb; });
      return { attr: attr, vals: vals };
    }).filter(function (g) { return g.vals.length > 1 && g.vals.length <= 12; });

    if (groups.length && rows.length > 6) {
      /* nomi e unità dei campi nella lingua della pagina (dal server) */
      var FIELDS = P.fields || {};
      var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
      filterBox.innerHTML = groups.map(function (g) {
        var key = g.attr.replace("data-f-", ""), f = FIELDS[key] || {};
        var unit = f.unit || "";
        return '<span class="sm-vfilter__lbl">' + esc(f.label || key) + '</span>' +
          g.vals.map(function (v) {
            var shown = key === "foratura" ? v.replace(/x/gi, "×")
              : v + (unit === '"' || unit === "J" ? unit : unit ? " " + unit : "");
            return '<button type="button" class="sm-chip" data-attr="' + g.attr + '" data-val="' + esc(v) + '">' + esc(shown) + '</button>';
          }).join("");
      }).join("");
      filterBox.hidden = false;
      filterBox.addEventListener("click", function (e) {
        var c = e.target.closest(".sm-chip"); if (!c) return;
        var a = c.getAttribute("data-attr"), v = c.getAttribute("data-val");
        active[a] = active[a] === v ? null : v;
        filterBox.querySelectorAll('.sm-chip[data-attr="' + a + '"]').forEach(function (x) {
          x.classList.toggle("is-on", active[a] === x.getAttribute("data-val"));
        });
        rows.forEach(function (r) {
          var ok = Object.keys(active).every(function (k) { return !active[k] || valuesOf(r, k).indexOf(active[k]) !== -1; });
          r.hidden = !ok;
        });
      });
    }
  }

  /* ---------- veicoli compatibili: ricerca nella tabella ---------- */
  var fitSearch = document.querySelector("[data-fit-search]");
  var fitTable = document.querySelector("[data-fitments]");
  if (fitSearch && fitTable) {
    var fitRows = Array.prototype.slice.call(fitTable.querySelectorAll("tbody tr"));
    var fitNone = document.querySelector("[data-fit-none]");
    var norm = function (s) { return String(s || "").toLowerCase().replace(/×/g, "x").normalize("NFD").replace(/[̀-ͯ]/g, ""); };
    var haystack = fitRows.map(function (r) { return norm(r.getAttribute("data-q")); });
    var thisYear = new Date().getFullYear();
    var spans = fitRows.map(function (r) {
      var m = /^(\d{4})-(\d{4})?$/.exec(r.getAttribute("data-y") || "");
      return m ? [+m[1], m[2] ? +m[2] : thisYear] : null;
    });
    var timer = null;
    fitSearch.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        var words = norm(fitSearch.value).split(/\s+/).filter(Boolean);
        var shown = 0;
        fitRows.forEach(function (r, i) {
          var ok = words.every(function (w) {
            if (haystack[i].indexOf(w) !== -1) return true;
            // anno (es. 2015): il veicolo deve essere in produzione in quell'anno
            var y = /^(19|20)\d{2}$/.test(w) ? +w : 0;
            return y > 0 && spans[i] !== null && y >= spans[i][0] && y <= spans[i][1];
          });
          r.hidden = !ok;
          if (ok) shown++;
        });
        if (fitNone) fitNone.hidden = shown > 0;
      }, 120);
    });
  }

  /* ---------- lingua e valuta ---------- */
  var YEAR = 31536000;
  document.addEventListener("click", function (e) {
    var a = e.target.closest("[data-set-lang]");
    if (a) { document.cookie = "sm_lang=" + a.getAttribute("data-set-lang") + "; path=/; max-age=" + YEAR + "; samesite=lax"; return; }
    var b = e.target.closest("[data-set-currency]");
    if (!b || b.getAttribute("aria-pressed") === "true") return;
    var c = b.getAttribute("data-set-currency") === "EUR" ? "EUR" : "CHF";
    document.cookie = "sm_valuta=" + c + "; path=/; max-age=" + YEAR + "; samesite=lax";
    try { sessionStorage.setItem("sm_geo_cur", c); } catch (e2) {}
    location.reload();   // i prezzi sono calcolati dal server nella valuta scelta
  });

  /* ---------- scelta e richiesta ---------- */
  var form = document.querySelector("[data-pick-form]");
  var sel = document.querySelector("[data-pick-variant]");
  var qty = document.querySelector("[data-pick-qty]");

  function highlight(id) {
    if (!table) return;
    table.querySelectorAll("tbody tr").forEach(function (r) { r.classList.toggle("is-picked", r.getAttribute("data-variant") === id); });
  }
  if (sel) sel.addEventListener("change", function () { highlight(sel.value); });

  if (table) table.addEventListener("click", function (e) {
    var b = e.target.closest("[data-pick]"); if (!b) return;
    if (sel) { sel.value = b.getAttribute("data-pick"); highlight(sel.value); }
    form.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(function () { (qty || sel).focus({ preventScroll: true }); }, 450);
  });

  function current() {
    var v = sel && sel.value ? byId[sel.value] : null;
    return {
      productId: P.id, variantId: v ? v.id : null, name: P.name,
      variantLabel: v ? v.label : "", image: P.image, url: P.url,
      quantity: Math.max(1, Math.min(99, parseInt(qty && qty.value, 10) || 1))
    };
  }
  function ready(fn) {
    if (window.SimeoneRichiesta) fn();
    else window.addEventListener("load", fn, { once: true });
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    ready(function () { window.SimeoneRichiesta.add(current()); window.SimeoneRichiesta.open(); });
  });
  var addBtn = document.querySelector("[data-pick-add]");
  if (addBtn) addBtn.addEventListener("click", function () {
    ready(function () { window.SimeoneRichiesta.add(current()); });
  });
})();
