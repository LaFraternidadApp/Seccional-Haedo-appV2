/* Tren fijado · pantalla del tren del día (ida y vuelta, estación por estación).
   Depende solo de itinerario.js (window.Itin): los horarios salen del Itinerario, aquí no hay datos propios.
   Es estático a propósito: no usa temporizadores ni dice si el tren va adelantado, atrasado o ya pasó.
   La app le pasa lo mínimo en TrenFijado.mount():
     host       elemento donde se dibuja la sección
     esc        función que escapa HTML
     feriado    function(Date) -> bool   (días que la persona marcó como feriado)
     refrescar  function()               (la app vuelve a aplicar la vista: muestra u oculta el resto de la interfaz en Modo fijo)
   Se guarda en localStorage ('selector-diagramas:trenfijado'): sector, número impar del par (ida), día elegido a mano (solo vale
   para esa fecha) y si estaba en Modo fijo. */
(function (g) {
  'use strict';
  var I = g.Itin, H = {}, KEY = 'selector-diagramas:trenfijado';
  var fx = { sec: '', p: 0, dia: '', dd: '', modo: 0 };            /* lo que queda guardado */
  var ui = { elegir: false, sec: '', dia: '', q: '', sel: 0, aviso: '' };

  function esc(s) { return H.esc ? H.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function guardar() { try { localStorage.setItem(KEY, JSON.stringify(fx)); } catch (e) { } }
  function leer() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (o && typeof o.sec === 'string' && typeof o.p === 'number') {
        fx.sec = o.sec; fx.p = o.p; fx.dia = typeof o.dia === 'string' ? o.dia : ''; fx.dd = typeof o.dd === 'string' ? o.dd : ''; fx.modo = o.modo ? 1 : 0;
      }
    } catch (e) { }
  }

  /* de madrugada (antes de las 03:00) todavía rige el servicio del día anterior, igual que en Itinerario */
  function fechaServicio() { return new Date(Date.now() - 3 * 3600 * 1000); }
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function tipoHoy() { var d = fechaServicio(); return I.diaDeFecha(d, H.feriado ? H.feriado(d) : false); }
  function nombreDia(sec, id) { var d = I.dias(sec).filter(function (x) { return x.id === id; })[0]; return d ? d.n : id; }

  /* el par fijado con el horario del día que corresponde; null si no hay nada fijado o ya no figura en el itinerario */
  function actual() {
    if (!fx.sec || !fx.p || !I.listo() || !I.sector(fx.sec)) return null;
    var ds = I.diasDelPar(fx.sec, fx.p); if (!ds.length) return null;
    var ids = ds.map(function (d) { return d.id; }), hoy = I.diaEnSector(fx.sec, tipoHoy());
    var dia = (fx.dia && fx.dd === ymd(fechaServicio()) && ids.indexOf(fx.dia) >= 0) ? fx.dia : (ids.indexOf(hoy) >= 0 ? hoy : ids[0]);
    var d = I.datosPar(fx.sec, dia, fx.p); if (!d) return null;
    return { d: d, dias: ds, dia: dia, hoy: hoy };
  }

  /* ---------------------------------------------------------- elegir el tren */
  function normalizaEleccion() {
    var ss = I.sectores();
    if (!I.sector(ui.sec)) ui.sec = I.sector(fx.sec) ? fx.sec : ss[0].id;
    var ids = I.dias(ui.sec).map(function (d) { return d.id; });
    if (ids.indexOf(ui.dia) < 0) ui.dia = I.diaEnSector(ui.sec, tipoHoy());
  }
  function listaPares() {
    var q = ui.q.replace(/\D/g, '');
    return I.pares(ui.sec, ui.dia).filter(function (o) { return !q || String(o.p).indexOf(q) >= 0 || String(o.p + 1).indexOf(q) >= 0; });
  }
  function opciones(l) {
    if (!l.length) return '<option value="" disabled selected>Ningún tren con ese número</option>';
    if (!l.some(function (o) { return o.p === ui.sel; })) ui.sel = l[0].p;
    return l.map(function (o) {
      var r = o.ida || o.vuelta;
      return '<option value="' + o.p + '"' + (o.p === ui.sel ? ' selected' : '') + '>' + esc(o.etq) + ' · ' + esc(r.desde) + ' ' + esc(r.sale) + '</option>';
    }).join('');
  }
  function chip(attrs, on, html) { return '<button type="button" class="chip" ' + attrs + ' aria-pressed="' + (on ? 'true' : 'false') + '">' + html + '</button>'; }

  function eleccionHtml(hayFijado) {
    normalizaEleccion();
    var ss = I.sectores(), l = listaPares(), h = '';
    if (ui.aviso) { h += '<p class="trs-chk bad">' + esc(ui.aviso) + '</p>'; ui.aviso = ''; }
    h += '<div class="tf-pick"><div class="it-tabs" role="tablist" aria-label="Sector">' + ss.map(function (s) {
      return '<button type="button" role="tab" class="it-tab" data-tf-sec="' + esc(s.id) + '" aria-selected="' + (s.id === ui.sec ? 'true' : 'false') + '"><b>' + esc(s.id) + '</b><small>' + esc(s.n) + '</small></button>';
    }).join('') + '</div>';
    h += '<div class="it-chips" aria-label="Tipo de día">' + I.dias(ui.sec).map(function (d) { return chip('data-tf-pd="' + esc(d.id) + '"', d.id === ui.dia, esc(d.n)); }).join('') + '</div>';
    h += '<label class="tf-f"><span>Buscar por número</span><input id="tf-q" type="search" inputmode="numeric" autocomplete="off" placeholder="Ej. 2705" value="' + esc(ui.q) + '"></label>';
    h += '<label class="tf-f"><span>Tren (ida / vuelta) · ' + l.length + (l.length === 1 ? ' resultado' : ' resultados') + '</span><select id="tf-sel">' + opciones(l) + '</select></label>';
    h += '<div class="tf-btns"><button type="button" class="btn primary" data-tf="fijar" id="tf-fijar"' + (l.length ? '' : ' disabled') + '>Fijar</button>' +
      (hayFijado ? '<button type="button" class="btn" data-tf="volver">Volver</button>' : '') + '</div></div>';
    return h;
  }

  /* ---------------------------------------------------------- la tarjeta */
  function tramoHtml(rotulo, x) {
    var h = '<section class="tf-tr"><h3 class="tf-th"><span class="tf-dir">' + rotulo + '</span><span class="tf-tn">' + x.n + '</span><span class="tf-ruta">' + esc(x.origen) + ' → ' + esc(x.destino) + '</span></h3><ol class="tf-ls">';
    x.paradas.forEach(function (p) {
      var ext = p.rol === 'sale' || p.rol === 'llega';
      h += '<li class="' + (ext ? 'ext' : '') + (p.rol === 'sin' ? ' sin' : '') + '"><span class="tf-e">' + esc(p.est) + (p.rol === 'sin' ? ' <small>sin horario · no para</small>' : '') + '</span><span class="tf-h">' + (p.hora ? esc(p.hora) : '—') + '</span></li>';
    });
    return h + '</ol></section>';
  }
  function tarjetaHtml(a) {
    var d = a.d, h = '';
    h += '<div class="tf-bar"><button type="button" class="btn tf-modo" data-tf="modo">' + (fx.modo ? 'Salir de modo fijo' : 'Modo fijo') + '</button></div>';
    h += '<article class="tf-card" aria-label="Tren fijado ' + esc(d.etq) + '"><header class="tf-ch"><span class="tf-num">' + esc(d.etq) + '</span><span class="tf-sec">' + esc(d.sec) + '</span>' +
      '<p class="tf-sub">' + esc(d.secN) + ' · ' + esc(d.diaN) + '</p></header>';
    if (a.dias.length > 1) h += '<div class="it-chips tf-dias" aria-label="Tipo de día">' + a.dias.map(function (x) { return chip('data-tf-dia="' + esc(x.id) + '"', x.id === a.dia, esc(x.n)); }).join('') + '</div>';
    if (a.dia !== a.hoy) h += '<p class="trs-chk bad tf-nohoy">Este no es el horario de hoy (hoy rige: ' + esc(nombreDia(d.sec, a.hoy)) + ').</p>';
    if (d.ida) h += tramoHtml('Ida', d.ida);
    if (d.vuelta) h += tramoHtml('Vuelta', d.vuelta);
    if (!d.ida || !d.vuelta) h += '<p class="trs-chk tf-falta">El itinerario no trae el tren ' + (d.ida ? d.p + 1 : d.p) + ' para ' + esc(d.diaN.toLowerCase()) + '.</p>';
    h += '<p class="trs-leg">Horarios programados del PDF «' + esc(d.fuente) + '», vigente desde ' + esc(d.vigente) + '.' + (d.aviso ? ' ' + esc(d.aviso) + '.' : '') + ' Cotejá siempre con el itinerario oficial.</p>';
    h += '<div class="tf-acc"><button type="button" class="btn" data-tf="cambiar">Cambiar</button><button type="button" class="btn" data-tf="limpiar">Limpiar</button></div></article>';
    return h;
  }

  function render() {
    if (!H.host) return;
    if (!I.listo() || !I.sectores().length) { H.host.innerHTML = '<p class="empty">Los horarios de Itinerario no están cargados en este equipo, así que no hay trenes para fijar.</p>'; return; }
    var a = actual();
    var invalido = !!fx.sec && !a;
    if (invalido) { fx.sec = ''; fx.p = 0; fx.dia = ''; fx.dd = ''; fx.modo = 0; guardar(); ui.aviso = 'El tren que tenías fijado ya no figura en el itinerario cargado. Elegí otro.'; }
    H.host.innerHTML = (!a || ui.elegir) ? eleccionHtml(!!a) : tarjetaHtml(a);
    if (invalido) refrescar();                              /* si estaba en Modo fijo, vuelve a mostrar el menú */
  }
  function refrescar() { if (H.refrescar) H.refrescar(); }

  /* ---------------------------------------------------------- acciones */
  function fijar(sec, n, dia) {
    if (!I.listo() || !I.sector(sec)) return false;
    var p = I.parDe(n); if (!I.diasDelPar(sec, p).length) return false;
    fx.sec = sec; fx.p = p;
    if (dia && dia !== I.diaEnSector(sec, tipoHoy())) { fx.dia = dia; fx.dd = ymd(fechaServicio()); } else { fx.dia = ''; fx.dd = ''; }
    ui.elegir = false; guardar(); return true;
  }
  function limpiar() { fx.sec = ''; fx.p = 0; fx.dia = ''; fx.dd = ''; fx.modo = 0; ui.elegir = false; ui.q = ''; guardar(); render(); refrescar(); }
  function cambiar() {
    var a = actual(); ui.elegir = true; ui.q = '';
    if (a) { ui.sec = a.d.sec; ui.dia = a.dia; ui.sel = a.d.p; }
    render();
  }
  function modo() {
    if (!actual()) return;
    fx.modo = fx.modo ? 0 : 1; guardar(); render(); refrescar(); window.scrollTo(0, 0);
  }
  function diaDeLaTarjeta(id) {
    var a = actual(); if (!a) return;
    if (id === a.hoy) { fx.dia = ''; fx.dd = ''; } else { fx.dia = id; fx.dd = ymd(fechaServicio()); }
    guardar(); render();
  }

  /* ---------------------------------------------------------- eventos */
  function click(ev) {
    var t = ev.target; if (!t || !t.closest) return; var b;
    if ((b = t.closest('[data-tf-sec]'))) { ui.sec = b.getAttribute('data-tf-sec'); ui.dia = ''; ui.q = ''; ui.sel = 0; render(); }
    else if ((b = t.closest('[data-tf-pd]'))) { ui.dia = b.getAttribute('data-tf-pd'); ui.sel = 0; render(); }
    else if ((b = t.closest('[data-tf-dia]'))) diaDeLaTarjeta(b.getAttribute('data-tf-dia'));
    else if ((b = t.closest('[data-tf]'))) {
      var a = b.getAttribute('data-tf');
      if (a === 'fijar') { var s = $('tf-sel'), p = s && s.value ? +s.value : 0; if (p && fijar(ui.sec, p, ui.dia)) { render(); refrescar(); } }
      else if (a === 'volver') { ui.elegir = false; render(); }
      else if (a === 'cambiar') cambiar();
      else if (a === 'limpiar') limpiar();
      else if (a === 'modo') modo();
    }
  }
  function input(ev) {
    var t = ev.target; if (!t) return;
    if (t.id === 'tf-q') {                                  /* filtra la lista sin volver a dibujar todo (para no perder el teclado) */
      ui.q = t.value; var l = listaPares(), s = $('tf-sel'), f = $('tf-fijar');
      if (s) s.innerHTML = opciones(l);
      if (f) f.disabled = !l.length;
    } else if (t.id === 'tf-sel') ui.sel = t.value ? +t.value : 0;
  }
  function keydown(ev) { if (ev.key === 'Escape' && fx.modo && actual() && !document.body.classList.contains('trs-open')) { ev.preventDefault(); modo(); } }

  /* ---------------------------------------------------------- API */
  function mount(o) {
    H = o || {}; leer();
    if (H.host) { H.host.addEventListener('click', click); H.host.addEventListener('input', input); H.host.addEventListener('change', input); }
    document.addEventListener('keydown', keydown);
  }
  function enter() { ui.elegir = false; render(); }
  g.TrenFijado = {
    mount: mount, enter: enter, render: render, fijar: fijar, limpiar: limpiar,
    esFijado: function (sec, n) { return !!fx.sec && fx.sec === sec && fx.p === I.parDe(n); },
    modo: function () { return !!(fx.modo && actual()); },
    /* ¿la app debe abrir directo en el tren fijado (quedó en Modo fijo)? */
    arranque: function () { return !!fx.modo && !!actual(); },
    state: function () { return { fx: fx, ui: ui }; }
  };
})(window);
