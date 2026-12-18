/* Itinerario · lógica de datos (sin DOM, sin dependencias).
   Lee itinerario.json (sectores > tablas por día y sentido > trenes con horas por estación) y ofrece búsquedas y filtros.
   Todo lo que devuelve sale del PDF: nada se calcula con horarios inventados. ES5, para que funcione en cualquier celular. */
(function (g) {
  'use strict';

  /* Códigos de estación que usan los recuadros de los diagramas. Los cinco primeros se comprobaron contra los horarios
     (coinciden en todos los casos); MP y LH (Marcos Paz y Las Heras) son los del sector HP y no se pueden comprobar contra el PDF. */
  var CODIGOS = { MO: 'Moreno', HD: 'Haedo', MS: 'Mercedes', L: 'Luján', LS: 'Liniers', RO: 'Merlo', MP: 'Marcos Paz', LH: 'Las Heras' };
  var BASE = { GP: 'Haedo', HP: 'Merlo', IP: 'Moreno' };      /* estación con la que abre cada sector */
  var DIA_N = { lv: 'Lunes a viernes', sa: 'Sábados', df: 'Domingos y feriados', ls: 'Lunes a sábados' };

  var SEC = [], POR_ID = {}, TREN = {}, LISTO = false;

  function mm(t) { var p = String(t).split(':'); return (+p[0]) * 60 + (+p[1]); }
  function hhmm(t) { var p = String(t).split(':'); return (p[0].length < 2 ? '0' : '') + p[0] + ':' + p[1]; }
  function rawMin(t) { return t == null ? null : mm(t); }

  /* ---------- carga y validación ---------- */
  function valida(j) {
    if (!j || j.v !== 1 || !j.sectores || !j.sectores.length) return false;
    for (var i = 0; i < j.sectores.length; i++) {
      var s = j.sectores[i];
      if (!s.id || !s.estaciones || !s.tablas || !s.tablas.length) return false;
      for (var k = 0; k < s.tablas.length; k++) {
        var t = s.tablas[k];
        if (!t.dia || !t.sentido || !t.est || t.est.length !== t.trenes[0].h.length) return false;
        for (var r = 0; r < t.trenes.length; r++) {
          var tr = t.trenes[r];
          if (typeof tr.n !== 'number' || tr.h.length !== t.est.length) return false;
          for (var c = 0; c < tr.h.length; c++) if (tr.h[c] != null && !/^\d{1,2}:\d{2}$/.test(tr.h[c])) return false;
        }
      }
    }
    return true;
  }

  function load(j) {
    LISTO = false; SEC = []; POR_ID = {}; TREN = {};
    if (!valida(j)) return false;
    j.sectores.forEach(function (s) {
      var sec = { id: s.id, n: s.n, vigente: s.vigente || '', aviso: s.aviso || '', fuente: s.fuente || '', estaciones: s.estaciones.slice(), dias: [], tablas: [] };
      var vistos = {};
      s.tablas.forEach(function (t) {
        if (!vistos[t.dia]) { vistos[t.dia] = []; sec.dias.push({ id: t.dia, n: (j.dias && j.dias[t.dia]) || DIA_N[t.dia] || t.dia }); }
        var tab = { dia: t.dia, i: vistos[t.dia].length, sentido: t.sentido, corto: t.sentido.replace(/^Trenes a /, ''), est: t.est.map(function (x) { return s.estaciones[x]; }), trenes: [] };
        vistos[t.dia].push(tab);
        var off = 0, prevIni = null;
        t.trenes.forEach(function (r, k) {
          var m = [], ini = -1, fin = -1, add = 0, prev = null;
          r.h.forEach(function (x, c) {
            if (x == null) { m.push(null); return; }
            var v = mm(x);
            if (prev !== null && v + add < prev) add += 1440;       /* pasó la medianoche dentro del recorrido */
            prev = v + add; m.push(prev);
            if (ini < 0) ini = c; fin = c;
          });
          if (ini < 0) return;
          if (prevIni !== null && m[ini] + off < prevIni - 300) off += 1440;   /* la fila siguiente ya es de después de las 00:00 */
          prevIni = m[ini] + off;
          if (off) m = m.map(function (v) { return v == null ? null : v + off; });
          var fila = { n: r.n, h: r.h.map(function (x) { return x == null ? null : hhmm(x); }), m: m, ini: ini, fin: fin, k: k };
          tab.trenes.push(fila);
          (TREN[r.n] = TREN[r.n] || []).push({ sec: sec, tab: tab, fila: fila });
        });
        sec.tablas.push(tab);
      });
      SEC.push(sec); POR_ID[sec.id] = sec;
    });
    LISTO = true; return true;
  }

  /* ---------- catálogo ---------- */
  function sector(id) { return POR_ID[id] || null; }
  function sectores() { return SEC.map(function (s) { return { id: s.id, n: s.n, vigente: s.vigente, aviso: s.aviso, fuente: s.fuente, base: BASE[s.id] || s.estaciones[0] }; }); }
  function dias(sec) { var s = POR_ID[sec]; return s ? s.dias.slice() : []; }
  function sentidos(sec, dia) {
    var s = POR_ID[sec]; if (!s) return [];
    return s.tablas.filter(function (t) { return t.dia === dia; }).map(function (t) {
      return { i: t.i, n: t.sentido, corto: t.corto, desde: t.est[0], hasta: t.est[t.est.length - 1], trenes: t.trenes.length };
    });
  }
  function tabla(sec, dia, i) {
    var s = POR_ID[sec]; if (!s) return null;
    for (var k = 0; k < s.tablas.length; k++) if (s.tablas[k].dia === dia && s.tablas[k].i === (i || 0)) return s.tablas[k];
    return null;
  }
  function estaciones(sec, dia, i) { var t = tabla(sec, dia, i); return t ? t.est.slice() : []; }

  /* ---------- tipo de día ---------- */
  function diaDeTexto(label) {
    var L = String(label || '').toUpperCase();
    if (/DOMINGO|DGO|FERIAD/.test(L)) return 'df';
    if (/S[ÁA]BADO/.test(L) && !/LUNES A S/.test(L)) return 'sa';
    return 'lv';
  }
  function diaDeFecha(fecha, feriado) {
    var d = fecha.getDay();
    if (feriado || d === 0) return 'df';
    return d === 6 ? 'sa' : 'lv';
  }
  /* 'lv' | 'sa' | 'df' (tipo de día) -> id que usa ese sector (Moreno–Mercedes tiene "Lunes a sábados") */
  function diaEnSector(sec, tipo) {
    var s = POR_ID[sec]; if (!s) return tipo;
    var ids = s.dias.map(function (d) { return d.id; });
    if (ids.indexOf(tipo) >= 0) return tipo;
    if ((tipo === 'lv' || tipo === 'sa') && ids.indexOf('ls') >= 0) return 'ls';
    return ids[0];
  }

  /* ---------- por estación ---------- */
  function porEstacion(sec, dia, i, est) {
    var t = tabla(sec, dia, i); if (!t) return [];
    var c = t.est.indexOf(est); if (c < 0) return [];
    var out = [];
    t.trenes.forEach(function (f) {
      var hora = f.h[c];
      if (hora == null && !(c > f.ini && c < f.fin)) return;     /* el tren no pasa por esta estación */
      out.push({
        n: f.n, hora: hora, m: f.m[c], orden: f.m[c] != null ? f.m[c] : f.m[f.ini], sinHora: hora == null,
        rol: c === f.ini ? 'sale' : (c === f.fin ? 'llega' : 'pasa'),
        origen: t.est[f.ini], destino: t.est[f.fin], salida: f.h[f.ini], llegada: f.h[f.fin], k: f.k
      });
    });
    out.sort(function (a, b) { return a.orden - b.orden || a.k - b.k; });
    return out;
  }
  /* índice del primer tren de la lista que todavía no pasó (ahora = minutos desde las 00:00); -1 si ya no quedan */
  function proximo(lista, ahora) {
    var pas = ahora < 240 ? [ahora + 1440, ahora] : [ahora];     /* de madrugada primero cuentan los trenes que pasan después de las 00:00 del servicio de ayer */
    for (var p = 0; p < pas.length; p++)
      for (var i = 0; i < lista.length; i++) if (lista[i].m != null && lista[i].m >= pas[p]) return i;
    return -1;
  }

  /* ---------- un tren ---------- */
  function buscar(n) {
    n = +n; var a = TREN[n]; if (!a) return [];
    return a.map(function (x) { return { sec: x.sec.id, dia: x.tab.dia, i: x.tab.i, n: n }; });
  }
  function existe(n) { return !!TREN[+n]; }
  function fila(sec, dia, i, n) {
    var t = tabla(sec, dia, i); if (!t) return null;
    for (var k = 0; k < t.trenes.length; k++) if (t.trenes[k].n === +n) return { tab: t, fila: t.trenes[k] };
    return null;
  }
  /* desglose estación por estación, en orden de marcha */
  function desglose(sec, dia, i, n) {
    var x = fila(sec, dia, i, n); if (!x) return null;
    var t = x.tab, f = x.fila, s = POR_ID[sec], paradas = [], fuera = [];
    t.est.forEach(function (e, c) {
      var hora = f.h[c];
      if (c < f.ini || c > f.fin) { fuera.push({ est: e, c: c }); return; }
      paradas.push({ est: e, c: c, hora: hora, m: f.m[c], rol: c === f.ini ? 'sale' : (c === f.fin ? 'llega' : (hora == null ? 'sin' : 'pasa')) });
    });
    return {
      sec: sec, secN: s.n, dia: dia, diaN: (s.dias.filter(function (d) { return d.id === dia; })[0] || {}).n || dia, i: i, sentido: t.sentido, corto: t.corto, n: +n,
      origen: t.est[f.ini], destino: t.est[f.fin], salida: f.h[f.ini], llegada: f.h[f.fin], paradas: paradas, fuera: fuera,
      vigente: s.vigente, aviso: s.aviso, fuente: s.fuente
    };
  }

  /* ---------- pares ida/vuelta (2705/06: el impar es la ida y el par la vuelta) ---------- */
  function parDe(n) { n = +n; return n % 2 ? n : n - 1; }
  function etqPar(p, ambos, soloIda) {
    var q = p + 1;
    if (!ambos) return String(soloIda ? p : q);
    var t = String(q);
    return p + '/' + (q % 100 === 0 || String(p).length !== t.length ? t : t.slice(-2));
  }
  function iDe(sec, dia, n) {                       /* índice de la tabla (del día) donde está el tren; -1 si no está */
    var s = POR_ID[sec]; if (!s) return -1;
    for (var k = 0; k < s.tablas.length; k++) {
      var t = s.tablas[k]; if (t.dia !== dia) continue;
      for (var r = 0; r < t.trenes.length; r++) if (t.trenes[r].n === +n) return t.i;
    }
    return -1;
  }
  function pares(sec, dia) {
    var s = POR_ID[sec], mp = {}; if (!s) return [];
    s.tablas.forEach(function (t) {
      if (t.dia !== dia) return;
      t.trenes.forEach(function (f) {
        var p = parDe(f.n), o = mp[p] || (mp[p] = { p: p, ida: null, vuelta: null });
        var x = { n: f.n, i: t.i, desde: t.est[f.ini], sale: f.h[f.ini], hasta: t.est[f.fin], llega: f.h[f.fin] };
        if (f.n % 2) o.ida = x; else o.vuelta = x;
      });
    });
    return Object.keys(mp).map(Number).sort(function (a, b) { return a - b; }).map(function (p) {
      var o = mp[p]; o.etq = etqPar(p, !!(o.ida && o.vuelta), !!o.ida); return o;
    });
  }
  function diasDelPar(sec, p) {
    var s = POR_ID[sec]; if (!s) return [];
    return s.dias.filter(function (d) { return iDe(sec, d.id, p) >= 0 || iDe(sec, d.id, p + 1) >= 0; });
  }
  function datosPar(sec, dia, p) {
    var a = iDe(sec, dia, p), b = iDe(sec, dia, p + 1);
    var ida = a >= 0 ? desglose(sec, dia, a, p) : null, vta = b >= 0 ? desglose(sec, dia, b, p + 1) : null;
    if (!ida && !vta) return null;
    var s = POR_ID[sec];
    return { sec: sec, secN: s.n, p: p, dia: dia, diaN: (s.dias.filter(function (d) { return d.id === dia; })[0] || {}).n || dia, ida: ida, vuelta: vta,
      etq: etqPar(p, !!(ida && vta), !!ida), vigente: s.vigente, aviso: s.aviso, fuente: s.fuente };
  }

  /* ---------- códigos de los diagramas ---------- */
  function codigo(c) { return CODIGOS[String(c || '').toUpperCase()] || ''; }
  /* ¿lo que dice el recuadro del turno (proc/sale → dest/llega) coincide con el itinerario? */
  function comparar(d, l) {
    var a = codigo(l.proc), b = codigo(l.dest);
    var ia = -1, ib = -1;
    d.paradas.forEach(function (p) { if (p.est === a) ia = p.c; if (p.est === b) ib = p.c; });
    var x = fila(d.sec, d.dia, d.i, d.n);
    if (!a || !b || !x) return null;
    var ha = x.fila.h[x.tab.est.indexOf(a)], hb = x.fila.h[x.tab.est.indexOf(b)];
    if (x.tab.est.indexOf(a) < 0 || x.tab.est.indexOf(b) < 0) return null;
    return {
      desde: a, hasta: b, ia: ia, ib: ib, itinSale: ha, itinLlega: hb,
      turnoSale: l.sale ? hhmm(l.sale) : '', turnoLlega: l.llega ? hhmm(l.llega) : '',
      ok: ha === (l.sale ? hhmm(l.sale) : null) && hb === (l.llega ? hhmm(l.llega) : null)
    };
  }

  g.Itin = {
    load: load, listo: function () { return LISTO; }, sectores: sectores, sector: sector, dias: dias, sentidos: sentidos, tabla: tabla, estaciones: estaciones,
    diaDeTexto: diaDeTexto, diaDeFecha: diaDeFecha, diaEnSector: diaEnSector, porEstacion: porEstacion, proximo: proximo,
    buscar: buscar, existe: existe, desglose: desglose, parDe: parDe, pares: pares, diasDelPar: diasDelPar, datosPar: datosPar, codigo: codigo, comparar: comparar, base: function (id) { return BASE[id] || ''; },
    DIA_N: DIA_N
  };
})(window);
