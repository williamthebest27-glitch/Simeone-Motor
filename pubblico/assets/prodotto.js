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

  /* ---------- filtro misure (chip sui campi filtrabili) ---------- */
  var table = document.querySelector("[data-variants]");
  var filterBox = document.querySelector("[data-vfilter]");
  if (table && filterBox) {
    var rows = Array.prototype.slice.call(table.querySelectorAll("tbody tr"));
    var keys = rows.length ? Array.prototype.slice.call(rows[0].attributes)
      .map(function (a) { return a.name; })
      .filter(function (n) { return n.indexOf("data-f-") === 0; }) : [];
    var active = {};
    var groups = keys.map(function (attr) {
      var vals = [];
      rows.forEach(function (r) { var v = r.getAttribute(attr); if (v && vals.indexOf(v) === -1) vals.push(v); });
      vals.sort(function (a, b) { var na = parseFloat(a), nb = parseFloat(b); return isNaN(na) || isNaN(nb) ? a.localeCompare(b) : na - nb; });
      return { attr: attr, vals: vals };
    }).filter(function (g) { return g.vals.length > 1 && g.vals.length <= 12; });

    if (groups.length && rows.length > 6) {
      var NAMES = { "data-f-diametro": "Diametro", "data-f-larghezza": "Canale", "data-f-foratura": "Foratura" };
      var UNIT = { "data-f-diametro": '"', "data-f-larghezza": "J" };
      filterBox.innerHTML = groups.map(function (g) {
        return '<span class="sm-vfilter__lbl">' + (NAMES[g.attr] || g.attr.replace("data-f-", "")) + '</span>' +
          g.vals.map(function (v) {
            var shown = g.attr === "data-f-foratura" ? v.replace(/x/i, "×") : v + (UNIT[g.attr] || "");
            return '<button type="button" class="sm-chip" data-attr="' + g.attr + '" data-val="' + v.replace(/"/g, "&quot;") + '">' + shown + '</button>';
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
          var ok = Object.keys(active).every(function (k) { return !active[k] || r.getAttribute(k) === active[k]; });
          r.hidden = !ok;
        });
      });
    }
  }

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
