/* Itinerario · pantalla y desglose de pasada de un tren.
   Depende solo de itinerario.js (window.Itin). El resto de la app le pasa lo mínimo en ItinUI.mount():
     host    elemento donde se dibuja la sección Itinerario
     sheet   elemento del panel inferior con el desglose de un tren
     esc     función que escapa HTML
     feriado function(Date) -> bool   (días que la persona marcó como feriado)
     ver     function(estado)         (la app abre la sección Itinerario y llama a ItinUI.enter(estado))
     fijar   function(sec, n, dia)    (opcional: el botón "Fijar tren" del desglose; la app lo manda a la sección Tren fijado)
     fijado  function(sec, n) -> bool (opcional: ¿ese tren ya es el fijado?)
   Cualquier elemento con data-tren="3201" abre el desglose (data-proc/sale/dest/llega/tipo son opcionales: vienen de un turno). */
(function (g) {
  'use strict';
  var I = g.Itin, H = {}, KEY = 'selector-diagramas:itin';
  var st = { sec: '', dia: '', sen: 0, modo: 'est', est: {}, hl: 0 };
  var sheetOn = false, from = null, drag = null, lastCtx = null;

  function esc(s) { return H.esc ? H.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function guardar() { try { localStorage.setItem(KEY, JSON.stringify({ sec: st.sec, modo: st.modo, est: st.est })); } catch (e) { } }
  function leer() {
    try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o) { if (typeof o.sec === 'string') st.sec = o.sec; if (o.modo === 'est' || o.modo === 'todas') st.modo = o.modo; if (o.est && typeof o.est === 'object') st.est = o.est; } } catch (e) { }
  }
  /* de madrugada (antes de las 03:00) todavía rige el servicio del día anterior */
  function servicioHoy() { var d = new Date(Date.now() - 3 * 3600 * 1000); return I.diaDeFecha(d, H.feriado ? H.feriado(d) : false); }
  function ahoraMin() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  function tipoSecDia(sec) { return I.diaEnSector(sec, servicioHoy()); }

  function normaliza() {
    var ss = I.sectores(); if (!ss.length) return false;
    if (!I.sector(st.sec)) st.sec = ss[0].id;
    var ds = I.dias(st.sec); if (!ds.some(function (d) { return d.id === st.dia; })) st.dia = tipoSecDia(st.sec);
    var sn = I.sentidos(st.sec, st.dia); if (!sn.some(function (s) { return s.i === st.sen; })) st.sen = 0;
    var es = I.estaciones(st.sec, st.dia, st.sen);
    if (es.indexOf(st.est[st.sec]) < 0) st.est[st.sec] = es.indexOf(I.base(st.sec)) >= 0 ? I.base(st.sec) : es[0];
    return true;
  }

  /* ---------------------------------------------------------- pantalla Itinerario */
  function chip(attrs, on, html) { return '<button type="button" class="chip" ' + attrs + ' aria-pressed="' + (on ? 'true' : 'false') + '">' + html + '</button>'; }

  function render() {
    if (!H.host) return;
    if (!I.listo() || !normaliza()) { H.host.innerHTML = '<p class="empty">Los horarios de Itinerario no están cargados en este equipo.</p>'; return; }
    var ss = I.sectores(), sec = I.sector(st.sec), meta = ss.filter(function (s) { return s.id === st.sec; })[0];
    var ds = I.dias(st.sec), sn = I.sentidos(st.sec, st.dia), estc = st.est[st.sec];
    var h = '<div class="it-tabs" role="tablist" aria-label="Sector">' + ss.map(function (s) {
      return '<button type="button" role="tab" class="it-tab" data-it-sec="' + esc(s.id) + '" aria-selected="' + (s.id === st.sec ? 'true' : 'false') + '"><b>' + esc(s.id) + '</b><small>' + esc(s.n) + '</small></button>';
    }).join('') + '</div>';
    h += '<p class="it-vig">Vigente desde ' + esc(meta.vigente) + ' · ' + esc(meta.n) + (meta.aviso ? ' <span class="it-av">' + esc(meta.aviso) + '</span>' : '') + '</p>';
    h += '<div class="it-bar"><div class="it-chips" aria-label="Tipo de día">' + ds.map(function (d) { return chip('data-it-dia="' + esc(d.id) + '"', d.id === st.dia, esc(d.n)); }).join('') + '</div>';
    h += '<div class="it-chips" aria-label="Sentido">' + sn.map(function (s) { return chip('data-it-sen="' + s.i + '"', s.i === st.sen, 'Hacia ' + esc(s.corto)); }).join('') + '</div>';
    h += '<div class="it-modo" role="group" aria-label="Forma de ver">' +
      '<button type="button" data-it-modo="est" aria-pressed="' + (st.modo === 'est') + '">Por estación</button>' +
      '<button type="button" data-it-modo="todas" aria-pressed="' + (st.modo === 'todas') + '">Todas las estaciones</button></div></div>';
    var tab = I.tabla(st.sec, st.dia, st.sen);
    if (st.modo === 'est') h += listaHtml(tab, estc); else h += matrizHtml(tab, estc);
    H.host.innerHTML = h;
    var hl = H.host.querySelector('.it-prox, tr.hl'); if (hl && st.scroll) { st.scroll = false; try { hl.scrollIntoView({ block: 'center' }); } catch (e) { } }
  }

  function listaHtml(tab, estc) {
    var es = tab.est, idx = es.indexOf(estc);
    var l = I.porEstacion(st.sec, st.dia, st.sen, estc);
    var hoy = st.dia === tipoSecDia(st.sec), px = hoy ? I.proximo(l, ahoraMin()) : -1;
    var h = '<div class="it-est"><button type="button" class="btn it-step" data-it-step="-1" aria-label="Estación anterior"' + (idx <= 0 ? ' disabled' : '') + '>‹</button>' +
      '<label class="it-sel"><span>Estación</span><select id="it-est">' + es.map(function (e) { return '<option' + (e === estc ? ' selected' : '') + '>' + esc(e) + '</option>'; }).join('') + '</select></label>' +
      '<button type="button" class="btn it-step" data-it-step="1" aria-label="Estación siguiente"' + (idx >= es.length - 1 ? ' disabled' : '') + '>›</button></div>';
    if (!l.length) return h + '<p class="empty">Ningún tren de esta tabla pasa por ' + esc(estc) + '.</p>';
    var nota = l.length + (l.length === 1 ? ' tren pasa' : ' trenes pasan') + ' por ' + esc(estc) + ' hacia ' + esc(tab.corto) + '.';
    if (hoy) nota += px >= 0 ? ' Próximo: <b>' + esc(l[px].hora || '—') + '</b> (tren ' + l[px].n + ').' : ' Ya no quedan trenes hoy.';
    h += '<p class="it-count">' + nota + '</p><ol class="it-list">';
    l.forEach(function (r, i) {
      var cls = 'it-r' + (i === px ? ' it-prox' : '') + (hoy && px >= 0 && i < px ? ' it-pas' : '');
      h += '<li class="' + cls + '"><span class="it-t">' + (r.sinHora ? '—' : esc(r.hora)) + '</span>' +
        '<button type="button" class="it-n" ' + trAttr(r.n) + '>' + r.n + '</button>' +
        '<span class="it-d">' + esc(r.origen) + ' ' + esc(r.salida) + ' → ' + esc(r.destino) + ' ' + esc(r.llegada) + (r.sinHora ? ' <b class="it-sh">sin horario aquí · no para</b>' : '') + '</span>' +
        '<span class="it-rol it-' + r.rol + '">' + (i === px ? 'Próximo' : (r.rol === 'sale' ? 'Sale' : (r.rol === 'llega' ? 'Llega' : ''))) + '</span></li>';
    });
    return h + '</ol>';
  }

  function matrizHtml(tab, estc) {
    var h = '<p class="it-count">' + tab.trenes.length + ' trenes · hacia ' + esc(tab.corto) + '. <span class="it-leg">– el tren no circula por esa estación.</span> Tocá un tren para ver su recorrido o una estación para verla sola.</p>';
    h += '<div class="it-mx" tabindex="0" role="region" aria-label="Horarios de todas las estaciones"><table><thead><tr><th class="it-corner" scope="col">Tren</th>' +
      tab.est.map(function (e) { return '<th scope="col" class="it-h' + (e === estc ? ' sel' : '') + '"><button type="button" data-it-ver-est="' + esc(e) + '"><span>' + esc(e) + '</span></button></th>'; }).join('') + '</tr></thead><tbody>';
    tab.trenes.forEach(function (f) {
      h += '<tr' + (f.n === st.hl ? ' class="hl"' : '') + '><th scope="row"><button type="button" class="it-n" ' + trAttr(f.n) + '>' + f.n + '</button></th>' +
        f.h.map(function (x, c) {
          var sel = tab.est[c] === estc ? ' sel' : '';
          if (x == null) return '<td class="x' + sel + '" aria-label="sin horario">' + (c > f.ini && c < f.fin ? '<b>sin hora</b>' : '–') + '</td>';
          return '<td class="' + (c === f.ini || c === f.fin ? 'e' : '') + sel + '">' + esc(x) + '</td>';
        }).join('') + '</tr>';
    });
    return h + '</tbody></table></div>';
  }

  function trAttr(n) { return 'data-tren="' + n + '" data-sec="' + esc(st.sec) + '" data-d="' + esc(st.dia) + '" data-i="' + st.sen + '"'; }

  /* ---------------------------------------------------------- desglose de un tren (panel inferior) */
  function ctxDe(el) {
    var d = el.dataset || {};
    return { n: +d.tren, sec: d.sec || '', dia: d.d || '', i: d.i == null || d.i === '' ? -1 : +d.i, tipo: d.tipo || '', proc: d.proc || '', sale: d.sale || '', dest: d.dest || '', llega: d.llega || '', turno: d.turno || '' };
  }
  function elegir(ctx) {
    var vs = I.buscar(ctx.n); if (!vs.length) return { vs: vs, v: null };
    var v = null;
    if (ctx.sec && ctx.dia) v = vs.filter(function (x) { return x.sec === ctx.sec && x.dia === ctx.dia && (ctx.i < 0 || x.i === ctx.i); })[0];
    if (!v && ctx.tipo) v = vs.filter(function (x) { return x.dia === I.diaEnSector(x.sec, ctx.tipo); })[0];
    if (!v) v = vs.filter(function (x) { return x.dia === I.diaEnSector(x.sec, servicioHoy()); })[0] || vs[0];
    return { vs: vs, v: v };
  }

  function hoja(ctx) {
    var e = elegir(ctx), h = '';
    h += '<div class="trs-head"><div class="trs-grab" aria-hidden="true"></div><div class="trs-hrow"><h3 id="trs-h">Tren ' + ctx.n + '</h3><button type="button" class="ib trs-x" data-trs="x" aria-label="Cerrar">✕</button></div></div><div class="trs-body">';
    if (!e.v) {
      h += '<p class="trs-sub">Este número no figura en los itinerarios cargados (Once – Moreno, Merlo – Lobos y Moreno – Mercedes).</p>';
      if (ctx.proc) h += '<p class="trs-chk">En el turno: ' + esc(ctx.proc) + ' ' + esc(ctx.sale) + ' → ' + esc(ctx.dest) + ' ' + esc(ctx.llega) + '.</p>';
      h += '<p class="trs-leg">Puede ser un tren de maniobra, un vacío o un servicio que no está en esos tres PDF.</p></div>';
      return h + pie(false);
    }
    var d = I.desglose(e.v.sec, e.v.dia, e.v.i, ctx.n);
    h += '<p class="trs-sub"><b>' + esc(d.origen) + ' ' + esc(d.salida) + ' → ' + esc(d.destino) + ' ' + esc(d.llegada) + '</b></p>';
    h += '<p class="trs-meta">' + esc(d.sec) + ' · ' + esc(d.secN) + ' · hacia ' + esc(d.corto) + ' · ' + esc(d.diaN) + '</p>';
    if (e.vs.length > 1) h += '<div class="trs-var" aria-label="Otros días y sectores">' + e.vs.map(function (x) {
      var s = I.sector(x.sec), dn = (I.dias(x.sec).filter(function (y) { return y.id === x.dia; })[0] || {}).n;
      return chip('data-trs-v="' + esc(x.sec) + '|' + esc(x.dia) + '|' + x.i + '"', x === e.v, esc(x.sec) + ' · ' + esc(dn));
    }).join('') + '</div>';
    if (ctx.tipo && I.diaEnSector(d.sec, ctx.tipo) !== d.dia) h += '<p class="trs-chk bad">El itinerario no trae este tren para el día del turno: se muestra ' + esc(d.diaN.toLowerCase()) + '.</p>';
    var cmp = ctx.proc && ctx.dest ? I.comparar(d, ctx) : null, a = -1, b = -1;
    if (cmp) {
      a = cmp.ia; b = cmp.ib; if (a > b) { var t = a; a = b; b = t; }
      var tt = esc(cmp.desde) + ' ' + esc(cmp.turnoSale) + ' → ' + esc(cmp.hasta) + ' ' + esc(cmp.turnoLlega);
      h += cmp.ok ? '<p class="trs-chk ok">Tu tramo coincide con el itinerario: ' + tt + '.</p>' :
        '<p class="trs-chk bad">Tu tramo no coincide con el itinerario. En el turno: ' + tt + '. En el itinerario: ' + esc(cmp.desde) + ' ' + esc(cmp.itinSale || 'sin horario') + ' → ' + esc(cmp.hasta) + ' ' + esc(cmp.itinLlega || 'sin horario') + '.' + (d.vigente ? ' (Itinerario vigente desde ' + esc(d.vigente) + '.)' : '') + '</p>';
    }
    h += '<ol class="trs-list">' + d.paradas.map(function (p) {
      var tr = cmp && a >= 0 && b >= 0 && p.c >= a && p.c <= b;
      var r = p.rol === 'sale' ? 'Sale' : (p.rol === 'llega' ? 'Llega' : (p.rol === 'sin' ? 'Sin horario · no para' : ''));
      return '<li class="trs-i r-' + p.rol + (tr ? ' tramo' : '') + '"><span class="trs-t">' + (p.hora ? esc(p.hora) : '—') + '</span><span class="trs-e">' + esc(p.est) + '</span><span class="trs-r">' + r + '</span></li>';
    }).join('') + '</ol>';
    if (d.fuera.length) h += '<details class="trs-fuera"><summary>No circula por ' + d.fuera.length + (d.fuera.length === 1 ? ' estación' : ' estaciones') + '</summary><p>' + d.fuera.map(function (x) { return esc(x.est); }).join(', ') + '. El PDF no trae horario ahí (----).</p></details>';
    h += '<p class="trs-leg">Horarios programados del PDF «' + esc(d.fuente) + '», vigente desde ' + esc(d.vigente) + '. Cotejá siempre con el itinerario oficial.</p></div>';
    lastCtx = { ctx: ctx, v: e.v };
    return h + pie(true, !!(H.fijado && H.fijado(e.v.sec, ctx.n)));
  }
  function pie(ver, yaFijado) {
    var f3 = ver && !!H.fijar;
    return '<div class="trs-ft' + (f3 ? ' f3' : '') + '">' + (ver ? '<button type="button" class="btn primary" data-trs="ver">Ver en Itinerario</button>' : '') +
      (f3 ? '<button type="button" class="btn" data-trs="fijar">' + (yaFijado ? 'Ya fijado' : 'Fijar tren') + '</button>' : '') +
      '<button type="button" class="btn" data-trs="x">Cerrar</button></div>';
  }

  function abrir(ctx) {
    if (!H.sheet || !I.listo()) return;
    if (!sheetOn) from = document.activeElement;
    H.sheet.innerHTML = '<div class="trs-back" data-trs="x"></div><div class="trs-sheet" role="dialog" aria-modal="true" aria-labelledby="trs-h" tabindex="-1">' + hoja(ctx) + '</div>';
    H.sheet.hidden = false; sheetOn = true; document.body.classList.add('trs-open');
    var s = H.sheet.querySelector('.trs-sheet'); setTimeout(function () { var b = H.sheet.querySelector('.trs-ft .btn.primary, .trs-ft .btn'); if (b) b.focus(); }, 30);
    s.scrollTop = 0;
  }
  function cerrar() {
    if (!sheetOn) return;
    sheetOn = false; H.sheet.hidden = true; H.sheet.innerHTML = ''; document.body.classList.remove('trs-open');
    if (from && from.focus && document.contains(from)) { try { from.focus(); } catch (e) { } }
    from = null;
  }

  function fijarDesdeHoja() {
    if (!lastCtx || !H.fijar) return;
    var v = lastCtx.v, n = lastCtx.ctx.n; cerrar(); H.fijar(v.sec, n, v.dia);
  }
  function verEnItinerario() {
    if (!lastCtx) return;
    var v = lastCtx.v, n = lastCtx.ctx.n; cerrar();
    var s = { sec: v.sec, dia: v.dia, sen: v.i, modo: 'todas', hl: n, scroll: true };
    var d = I.desglose(v.sec, v.dia, v.i, n); if (d) s.est = d.origen;
    if (H.ver) H.ver(s); else enter(s);
  }

  /* ---------------------------------------------------------- eventos */
  function click(ev) {
    var t = ev.target; if (!t || !t.closest) return;
    var b;
    if ((b = t.closest('[data-trs]'))) {
      var a = b.getAttribute('data-trs');
      if (a === 'x') { ev.preventDefault(); cerrar(); } else if (a === 'ver') verEnItinerario(); else if (a === 'fijar') fijarDesdeHoja();
      return;
    }
    if ((b = t.closest('[data-trs-v]')) && sheetOn && lastCtx) {
      var p = b.getAttribute('data-trs-v').split('|'), c = lastCtx.ctx;
      abrir({ n: c.n, sec: p[0], dia: p[1], i: +p[2], tipo: '', proc: c.proc, sale: c.sale, dest: c.dest, llega: c.llega, turno: c.turno }); return;
    }
    if ((b = t.closest('[data-tren]'))) { ev.preventDefault(); ev.stopPropagation(); abrir(ctxDe(b)); return; }
  }
  function clickHost(ev) {
    var t = ev.target; if (!t.closest) return; var b;
    if ((b = t.closest('[data-it-sec]'))) { st.sec = b.getAttribute('data-it-sec'); st.dia = ''; st.sen = 0; st.hl = 0; normaliza(); guardar(); render(); }
    else if ((b = t.closest('[data-it-dia]'))) { st.dia = b.getAttribute('data-it-dia'); st.hl = 0; normaliza(); render(); }
    else if ((b = t.closest('[data-it-sen]'))) { st.sen = +b.getAttribute('data-it-sen'); st.hl = 0; normaliza(); render(); }
    else if ((b = t.closest('[data-it-modo]'))) { st.modo = b.getAttribute('data-it-modo'); st.hl = 0; guardar(); render(); }
    else if ((b = t.closest('[data-it-step]'))) {
      var es = I.estaciones(st.sec, st.dia, st.sen), i = es.indexOf(st.est[st.sec]) + (+b.getAttribute('data-it-step'));
      if (i >= 0 && i < es.length) { st.est[st.sec] = es[i]; guardar(); render(); var f = H.host.querySelector('[data-it-step]:not([disabled])'); }
    }
    else if ((b = t.closest('[data-it-ver-est]'))) { st.est[st.sec] = b.getAttribute('data-it-ver-est'); st.modo = 'est'; st.hl = 0; guardar(); render(); }
  }
  function change(ev) {
    if (ev.target && ev.target.id === 'it-est') { st.est[st.sec] = ev.target.value; guardar(); render(); var s = $('it-est'); if (s) s.focus(); }
  }
  function keydown(ev) {
    if (!sheetOn) return;
    if (ev.key === 'Escape') { ev.preventDefault(); cerrar(); return; }
    if (ev.key === 'Tab') {
      var f = H.sheet.querySelectorAll('button, summary, [href]'); if (!f.length) return;
      var a = f[0], z = f[f.length - 1];
      if (ev.shiftKey && document.activeElement === a) { ev.preventDefault(); z.focus(); }
      else if (!ev.shiftKey && document.activeElement === z) { ev.preventDefault(); a.focus(); }
    }
  }
  /* deslizar hacia abajo desde el borde superior del panel lo cierra */
  function down(ev) {
    var h = ev.target.closest && ev.target.closest('.trs-head'); if (!h || ev.target.closest('.trs-x')) return;
    drag = { y: ev.clientY, dy: 0, el: H.sheet.querySelector('.trs-sheet') };
    try { h.setPointerCapture(ev.pointerId); } catch (e) { }
  }
  function move(ev) { if (!drag) return; drag.dy = Math.max(0, ev.clientY - drag.y); drag.el.style.transform = 'translateY(' + drag.dy + 'px)'; drag.el.style.transition = 'none'; }
  function up() {
    if (!drag) return; var d = drag; drag = null; d.el.style.transition = '';
    if (d.dy > 90) cerrar(); else d.el.style.transform = '';
  }

  /* ---------------------------------------------------------- API */
  function enter(estado) {
    if (estado) {
      if (estado.sec) st.sec = estado.sec;
      if (estado.dia) st.dia = estado.dia; if (estado.sen != null) st.sen = estado.sen;
      if (estado.modo) st.modo = estado.modo; if (estado.est) st.est[st.sec] = estado.est;
      st.hl = estado.hl || 0; st.scroll = !!estado.scroll;
    } else { st.dia = ''; st.hl = 0; st.scroll = true; }          /* al entrar de cero: el día de hoy y el tren que viene */
    normaliza(); render();
  }
  function mount(o) {
    H = o || {};
    leer();
    if (H.host) { H.host.addEventListener('click', clickHost); H.host.addEventListener('change', change); }
    document.addEventListener('click', click, true);
    document.addEventListener('keydown', keydown);
    if (H.sheet) { H.sheet.addEventListener('pointerdown', down); H.sheet.addEventListener('pointermove', move); H.sheet.addEventListener('pointerup', up); H.sheet.addEventListener('pointercancel', up); }
  }
  g.ItinUI = { mount: mount, enter: enter, openTren: function (n, ctx) { var c = ctx || {}; c.n = +n; if (c.i == null) c.i = -1; abrir(c); }, close: cerrar, isOpen: function () { return sheetOn; }, state: function () { return st; } };
})(window);
