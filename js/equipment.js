// Hallenplaner – Gerätekatalog
// Maße (w = Länge entlang x, h = Breite entlang y) sind Richtwerte in Metern
// und können durch die Maße der eigenen Geräte ersetzt werden.
// Jede Zeichenfunktion zeichnet in lokalen Koordinaten um den Mittelpunkt (0|0).
(function () {
  var WOOD = '#c8955a', WOOD_D = '#8a5a2b', LEATHER = '#8b4a2b', STEEL = '#6b7280', DARK = '#1f2937';

  function shade(hex, f) {
    // f < 0 abdunkeln, f > 0 aufhellen
    var c = hex.replace('#', '');
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    var n = parseInt(c, 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    function m(v) { return Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f); }
    return '#' + ((1 << 24) + (m(r) << 16) + (m(g) << 8) + m(b)).toString(16).slice(1);
  }

  function R(g, x, y, w, h, o) { g.add(new Konva.Rect(Object.assign({ x: x, y: y, width: w, height: h }, o))); }
  function Ci(g, x, y, r, o) { g.add(new Konva.Circle(Object.assign({ x: x, y: y, radius: r }, o))); }
  function Ln(g, pts, o) { g.add(new Konva.Line(Object.assign({ points: pts, lineCap: 'round', lineJoin: 'round' }, o))); }
  function T(g, text, size, o) {
    var t = new Konva.Text(Object.assign({ text: text, fontSize: size, fontStyle: 'bold', fontFamily: 'system-ui, sans-serif', fill: '#fff' }, o));
    t.offsetX(t.width() / 2); t.offsetY(t.height() / 2);
    g.add(t);
  }

  var draw = {
    softmat: function (g, w, h, c) {
      R(g, -w / 2, -h / 2, w, h, { fill: c, cornerRadius: Math.min(w, h) * 0.12, stroke: shade(c, -0.35), strokeWidth: 0.04 });
      R(g, -w / 2 + 0.12, -h / 2 + 0.12, w - 0.24, h - 0.24, { stroke: shade(c, 0.35), strokeWidth: 0.03, cornerRadius: Math.min(w, h) * 0.08, dash: [0.12, 0.08] });
    },
    mat: function (g, w, h, c) {
      R(g, -w / 2, -h / 2, w, h, { fill: c, cornerRadius: 0.06, stroke: shade(c, -0.35), strokeWidth: 0.03 });
      Ln(g, [-w / 2 + 0.08, 0, w / 2 - 0.08, 0], { stroke: shade(c, 0.3), strokeWidth: 0.02 });
    },
    bench: function (g, w, h, c) {
      var fx = w / 2 - Math.min(0.35, w * 0.15);
      R(g, -fx - 0.04, -h / 2 - 0.06, 0.08, h + 0.12, { fill: shade(c, -0.4) });
      R(g, fx - 0.04, -h / 2 - 0.06, 0.08, h + 0.12, { fill: shade(c, -0.4) });
      R(g, -w / 2, -h / 2, w, h, { fill: c, stroke: shade(c, -0.4), strokeWidth: 0.02, cornerRadius: 0.03 });
      Ln(g, [-w / 2 + 0.05, 0, w / 2 - 0.05, 0], { stroke: shade(c, -0.2), strokeWidth: 0.01 });
    },
    box: function (g, w, h, c, item) {
      var inset = Math.min(w, h) * 0.12;
      g.add(new Konva.Line({ points: [-w / 2, -h / 2, w / 2, -h / 2, w / 2 - inset, h / 2, -w / 2 + inset, h / 2], closed: true,
        fill: c, stroke: shade(c, -0.45), strokeWidth: 0.03 }));
      R(g, -w / 2 + inset * 1.4, -h / 2 + inset * 0.7, w - inset * 2.8, h - inset * 1.6, { fill: LEATHER, cornerRadius: 0.05, stroke: shade(LEATHER, -0.3), strokeWidth: 0.02 });
      var parts = item && item.parts ? String(item.parts) : '';
      if (parts) T(g, parts, Math.min(w, h) * 0.45, { fill: '#fff' });
    },
    // Langbank auf dem Kopf: Sitzfläche liegt unten, Füße und Laufbalken zeigen nach oben
    benchup: function (g, w, h, c) {
      R(g, -w / 2, -h / 2, w, h, { fill: shade(c, -0.12), stroke: shade(c, -0.45), strokeWidth: 0.02, cornerRadius: 0.03 });
      var fx = w / 2 - Math.min(0.35, w * 0.15);
      R(g, -fx - 0.04, -h / 2 - 0.06, 0.08, h + 0.12, { fill: shade(c, -0.45) });
      R(g, fx - 0.04, -h / 2 - 0.06, 0.08, h + 0.12, { fill: shade(c, -0.45) });
      R(g, -fx, -0.05, fx * 2, 0.1, { fill: shade(c, 0.15), stroke: shade(c, -0.45), strokeWidth: 0.015, cornerRadius: 0.02 });
    },
    // Langbank schräg eingehängt: das hohe Ende liegt rechts (+x), der Pfeil zeigt bergauf
    benchincl: function (g, w, h, c) {
      draw.bench(g, w, h, c);
      R(g, w / 2 - 0.08, -h / 2 - 0.05, 0.08, h + 0.1, { fill: STEEL, cornerRadius: 0.02 });
      var a = Math.min(h * 0.32, w * 0.1);
      [-0.22, 0, 0.22].forEach(function (f) {
        Ln(g, [w * f - a, -a, w * f, 0, w * f - a, a], { stroke: DARK, strokeWidth: 0.03 });
      });
    },
    // Kleiner Turnkasten: vier schräge Holzseiten, oben gepolstert
    smallbox: function (g, w, h, c) {
      var i = Math.min(w, h) * 0.16;
      R(g, -w / 2, -h / 2, w, h, { fill: c, stroke: shade(c, -0.45), strokeWidth: 0.02, cornerRadius: 0.02 });
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (p) {
        Ln(g, [p[0] * w / 2, p[1] * h / 2, p[0] * (w / 2 - i), p[1] * (h / 2 - i)], { stroke: shade(c, -0.45), strokeWidth: 0.015 });
      });
      R(g, -w / 2 + i, -h / 2 + i, w - 2 * i, h - 2 * i, { fill: LEATHER, stroke: shade(LEATHER, -0.3), strokeWidth: 0.015, cornerRadius: 0.03 });
    },
    // Rollbrett: vier Rollen schauen seitlich unter dem Brett hervor
    scooter: function (g, w, h, c) {
      var rw = w * 0.16, rh = h * 0.1;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (p) {
        R(g, p[0] * w * 0.32 - rw / 2, p[1] * (h / 2 - rh / 2) - rh / 2, rw, rh, { fill: DARK, cornerRadius: rh * 0.3 });
      });
      R(g, -w / 2, -h / 2 + rh * 0.6, w, h - rh * 1.2, { fill: c, stroke: shade(c, -0.4), strokeWidth: 0.02, cornerRadius: Math.min(w, h) * 0.15 });
      [-1, 1].forEach(function (s) {
        R(g, -w * 0.17, s * h * 0.24 - h * 0.035, w * 0.34, h * 0.07, { fill: shade(c, -0.45), cornerRadius: h * 0.035 });
      });
    },
    // Kegel von oben: Bauch, heller Hals, farbiger Ring
    pin: function (g, w, h, c) {
      var r = Math.min(w, h) / 2;
      Ci(g, 0, 0, r, { fill: shade(c, 0.75), stroke: shade(c, -0.4), strokeWidth: r * 0.1 });
      Ci(g, 0, 0, r * 0.55, { stroke: c, strokeWidth: r * 0.25 });
    },
    // Kiste: oben offen, Griffe an den kurzen Seiten
    crate: function (g, w, h, c) {
      var t = Math.min(w, h) * 0.1;
      R(g, -w / 2, -h / 2, w, h, { fill: c, stroke: shade(c, -0.45), strokeWidth: 0.02, cornerRadius: 0.03 });
      R(g, -w / 2 + t, -h / 2 + t, w - 2 * t, h - 2 * t, { fill: shade(c, -0.45), cornerRadius: 0.02 });
      [-1, 1].forEach(function (s) {
        R(g, s * (w / 2 - t / 2) - t * 0.25, -h * 0.16, t * 0.5, h * 0.32, { fill: shade(c, -0.6), cornerRadius: t * 0.25 });
      });
    },
    // Eimer: oben offen, mit Henkel
    bucket: function (g, w, h, c) {
      var r = Math.min(w, h) / 2;
      Ci(g, 0, 0, r * 0.94, { fill: shade(c, -0.45), stroke: c, strokeWidth: r * 0.14 });
      Ci(g, 0, 0, r * 0.6, { fill: shade(c, -0.25) });
      g.add(new Konva.Arc({ x: 0, y: 0, innerRadius: r * 0.92, outerRadius: r * 0.98, angle: 180, rotation: 0, fill: STEEL }));
    },
    // Kastenmittelteil: offener Holzrahmen, innen sieht man den Boden
    boxmid: function (g, w, h, c) {
      var t = Math.min(0.06, Math.min(w, h) * 0.12);
      g.add(new Konva.Rect({ x: -w / 2, y: -h / 2, width: w, height: h, stroke: c, strokeWidth: t * 2, cornerRadius: 0.03 }));
      R(g, -w / 2 - t, -h / 2 - t, w + 2 * t, h + 2 * t, { stroke: shade(c, -0.45), strokeWidth: 0.015, cornerRadius: 0.04 });
      R(g, -w / 2 + t, -h / 2 + t, w - 2 * t, h - 2 * t, { stroke: shade(c, -0.45), strokeWidth: 0.015 });
    },
    // Kastenoberteil umgedreht: Leder liegt unten, die offene Holzseite zeigt nach oben
    boxtopup: function (g, w, h, c) {
      var t = Math.min(0.05, Math.min(w, h) * 0.12);
      R(g, -w / 2, -h / 2, w, h, { fill: '#c8955a', stroke: shade('#c8955a', -0.45), strokeWidth: 0.02, cornerRadius: 0.03 });
      R(g, -w / 2 + t, -h / 2 + t, w - 2 * t, h - 2 * t, { fill: shade(c, -0.25), cornerRadius: 0.02 });
      Ln(g, [-w / 2 + t * 2, 0, w / 2 - t * 2, 0], { stroke: shade(c, 0.15), strokeWidth: 0.012, dash: [0.05, 0.04] });
    },
    boxtop: function (g, w, h, c) {
      R(g, -w / 2, -h / 2, w, h, { fill: c, cornerRadius: Math.min(w, h) * 0.3, stroke: shade(c, -0.35), strokeWidth: 0.02 });
      R(g, -w / 2 + 0.05, -h / 2 + 0.05, w - 0.1, h - 0.1, { stroke: shade(c, 0.3), strokeWidth: 0.012, dash: [0.04, 0.03], cornerRadius: Math.min(w, h) * 0.25 });
    },
    bock: function (g, w, h, c) {
      var bw = w * 0.667, bh = h * 0.571;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (p) {
        Ln(g, [p[0] * bw / 2 * 0.7, p[1] * bh / 2 * 0.7, p[0] * w / 2, p[1] * h / 2], { stroke: STEEL, strokeWidth: 0.05 });
        Ci(g, p[0] * w / 2, p[1] * h / 2, 0.035, { fill: DARK });
      });
      R(g, -bw / 2, -bh / 2, bw, bh, { fill: c, cornerRadius: Math.min(bw, bh) * 0.4, stroke: shade(c, -0.35), strokeWidth: 0.02 });
    },
    springboard: function (g, w, h, c) {
      R(g, -w / 2, -h / 2, w, h, { cornerRadius: 0.04, stroke: shade(c, -0.45), strokeWidth: 0.02,
        fillLinearGradientStartPoint: { x: -w / 2, y: 0 }, fillLinearGradientEndPoint: { x: w / 2, y: 0 },
        fillLinearGradientColorStops: [0, shade(c, 0.45), 1, shade(c, -0.25)] });
      for (var i = 1; i < 6; i++) {
        var x = -w / 2 + i * w / 6;
        Ln(g, [x, -h / 2 + 0.05, x, h / 2 - 0.05], { stroke: shade(c, -0.3), strokeWidth: 0.012 });
      }
      Ln(g, [-w * 0.2, 0, w * 0.25, 0, w * 0.12, -h * 0.15, w * 0.25, 0, w * 0.12, h * 0.15], { stroke: DARK, strokeWidth: 0.03 });
    },
    minitramp: function (g, w, h, c) {
      R(g, -w / 2, -h / 2, w, h, { fill: c, cornerRadius: Math.min(w, h) * 0.1, stroke: shade(c, -0.4), strokeWidth: 0.03 });
      R(g, -w / 2 + w * 0.14, -h / 2 + h * 0.14, w * 0.72, h * 0.72, { fill: DARK, cornerRadius: Math.min(w, h) * 0.06 });
      Ci(g, 0, 0, Math.min(w, h) * 0.08, { stroke: '#e5e7eb', strokeWidth: 0.02 });
    },
    barren: function (g, w, h, c) {
      var fw = 0.18;
      R(g, -w / 2, -h / 2, fw, h, { fill: STEEL, cornerRadius: 0.03 });
      R(g, w / 2 - fw, -h / 2, fw, h, { fill: STEEL, cornerRadius: 0.03 });
      Ln(g, [-w / 2 + fw, 0, w / 2 - fw, 0], { stroke: STEEL, strokeWidth: 0.06 });
      var d = h * 0.16;
      [-d, d].forEach(function (y) {
        Ln(g, [-w / 2 + 0.25, 0, -w / 2 + 0.6, y, w / 2 - 0.6, y, w / 2 - 0.25, 0], { stroke: shade(STEEL, 0.2), strokeWidth: 0.03 });
        R(g, -w / 2 + 0.05, y - 0.03, w - 0.1, 0.06, { fill: c, stroke: shade(c, -0.4), strokeWidth: 0.012, cornerRadius: 0.03 });
      });
    },
    reck: function (g, w, h, c) {
      var b = w * 0.375;   // halbe Stangenlänge
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (p) {
        Ln(g, [p[0] * b, 0, p[0] * w / 2, p[1] * h / 2], { stroke: '#9ca3af', strokeWidth: 0.02, dash: [0.1, 0.06] });
        Ci(g, p[0] * w / 2, p[1] * h / 2, 0.05, { fill: DARK });
      });
      Ln(g, [-b, 0, b, 0], { stroke: c, strokeWidth: 0.06 });
      R(g, -b - 0.07, -0.07, 0.14, 0.14, { fill: DARK });
      R(g, b - 0.07, -0.07, 0.14, 0.14, { fill: DARK });
    },
    wallbars: function (g, w, h, c) {
      R(g, -w / 2, -h / 2, w, h, { fill: shade(c, 0.3), stroke: shade(c, -0.45), strokeWidth: 0.02 });
      var n = Math.max(2, Math.round(w / 0.12));
      for (var i = 1; i < n; i++) {
        var x = -w / 2 + i * w / n;
        Ln(g, [x, -h / 2, x, h / 2], { stroke: shade(c, -0.25), strokeWidth: 0.02 });
      }
      Ln(g, [-w / 2, -h / 2, w / 2, -h / 2], { stroke: shade(c, -0.45), strokeWidth: 0.04 });
      Ln(g, [-w / 2, h / 2, w / 2, h / 2], { stroke: shade(c, -0.45), strokeWidth: 0.04 });
    },
    rings: function (g, w, h, c) {
      var r = Math.min(w, h) / 2;
      Ci(g, 0, 0, r, { stroke: STEEL, strokeWidth: 0.02, dash: [0.05, 0.04] });
      Ci(g, -r * 0.42, 0, r * 0.38, { stroke: c, strokeWidth: 0.035 });
      Ci(g, r * 0.42, 0, r * 0.38, { stroke: c, strokeWidth: 0.035 });
    },
    rope: function (g, w, h, c) {
      var r = Math.min(w, h) / 2;
      Ci(g, 0, 0, r, { stroke: STEEL, strokeWidth: 0.02, dash: [0.05, 0.04] });
      Ci(g, 0, 0, r * 0.45, { fill: c, stroke: shade(c, -0.4), strokeWidth: 0.02 });
      Ln(g, [-r * 0.3, -r * 0.1, r * 0.3, r * 0.1], { stroke: shade(c, -0.4), strokeWidth: 0.015 });
    },
    goal: function (g, w, h, c) {
      // Toröffnung an der Oberkante (y = -h/2), Netz nach hinten
      var post = Math.max(0.06, w * 0.027);
      g.add(new Konva.Line({ points: [-w / 2, -h / 2, -w / 2 + post, h / 2, w / 2 - post, h / 2, w / 2, -h / 2], closed: true,
        fill: 'rgba(255,255,255,0.75)', stroke: '#9ca3af', strokeWidth: 0.02 }));
      var n = Math.max(3, Math.round(w / 0.25));
      for (var i = 1; i < n; i++) {
        var x = -w / 2 + i * w / n;
        Ln(g, [x, -h / 2, x * (1 - post / w * 2), h / 2], { stroke: '#cbd5e1', strokeWidth: 0.01 });
      }
      var m = Math.max(2, Math.round(h / 0.25));
      for (var j = 1; j < m; j++) {
        var y = -h / 2 + j * h / m, k = j / m;
        Ln(g, [-w / 2 + post * k, y, w / 2 - post * k, y], { stroke: '#cbd5e1', strokeWidth: 0.01 });
      }
      // rot-weiße Pfosten und Latte
      var seg = 0.2, x0 = -w / 2;
      for (var s = 0; x0 + s * seg < w / 2; s++) {
        var a = x0 + s * seg, b = Math.min(w / 2, a + seg);
        Ln(g, [a, -h / 2, b, -h / 2], { stroke: s % 2 ? '#ffffff' : c, strokeWidth: post, lineCap: 'butt' });
      }
      R(g, -w / 2 - post / 2, -h / 2 - post / 2, post, post, { fill: c });
      R(g, w / 2 - post / 2, -h / 2 - post / 2, post, post, { fill: c });
    },
    basket: function (g, w, h, c) {
      // Brett an der Oberkante (Wand/Endlinie), Ring davor
      R(g, -w / 2, -h / 2, w, 0.08, { fill: '#ffffff', stroke: DARK, strokeWidth: 0.025 });
      Ln(g, [0, -h / 2 + 0.08, 0, -h / 2 + 0.2], { stroke: STEEL, strokeWidth: 0.04 });
      Ci(g, 0, -h / 2 + 0.2 + 0.225, 0.225, { stroke: c, strokeWidth: 0.04, fill: 'rgba(255,255,255,0.5)' });
      Ln(g, [-w / 2 + 0.2, -h / 2 + 0.04, -w / 2 + 0.2, h / 2 - 0.1], { stroke: '#cbd5e1', strokeWidth: 0.02, dash: [0.08, 0.06] });
      Ln(g, [w / 2 - 0.2, -h / 2 + 0.04, w / 2 - 0.2, h / 2 - 0.1], { stroke: '#cbd5e1', strokeWidth: 0.02, dash: [0.08, 0.06] });
    },
    net: function (g, w, h, c) {
      var r = Math.min(h / 2, 0.15);
      Ln(g, [-w / 2 + r, 0, w / 2 - r, 0], { stroke: c, strokeWidth: 0.05, dash: [0.12, 0.06] });
      Ln(g, [-w / 2 + r, -0.02, w / 2 - r, -0.02], { stroke: shade(c, 0.6), strokeWidth: 0.012 });
      Ci(g, -w / 2 + r, 0, r, { fill: STEEL, stroke: DARK, strokeWidth: 0.02 });
      Ci(g, w / 2 - r, 0, r, { fill: STEEL, stroke: DARK, strokeWidth: 0.02 });
    },
    highjump: function (g, w, h, c) {
      var r = Math.min(h / 2, 0.2);
      Ln(g, [-w / 2 + r, 0, w / 2 - r, 0], { stroke: c, strokeWidth: 0.04 });
      Ci(g, -w / 2 + r, 0, r, { fill: '#e5e7eb', stroke: DARK, strokeWidth: 0.025 });
      Ci(g, w / 2 - r, 0, r, { fill: '#e5e7eb', stroke: DARK, strokeWidth: 0.025 });
      Ci(g, -w / 2 + r, 0, r * 0.3, { fill: DARK });
      Ci(g, w / 2 - r, 0, r * 0.3, { fill: DARK });
    },
    cone: function (g, w, h, c) {
      var r = Math.min(w, h) / 2;
      Ci(g, 0, 0, r, { fill: c, stroke: shade(c, -0.4), strokeWidth: r * 0.08 });
      Ci(g, 0, 0, r * 0.55, { fill: shade(c, 0.3) });
      Ci(g, 0, 0, r * 0.2, { fill: shade(c, -0.3) });
    },
    disc: function (g, w, h, c) {
      var r = Math.min(w, h) / 2;
      Ci(g, 0, 0, r, { fill: c, stroke: shade(c, -0.4), strokeWidth: r * 0.08 });
      Ci(g, 0, 0, r * 0.35, { fill: '#f3e7cc', stroke: shade(c, -0.4), strokeWidth: r * 0.05 });
    },
    hoop: function (g, w, h, c) {
      var r = Math.min(w, h) / 2;
      Ci(g, 0, 0, r - 0.02, { stroke: c, strokeWidth: 0.04 });
      Ci(g, 0, 0, r - 0.02, { stroke: shade(c, 0.5), strokeWidth: 0.012, dash: [0.06, 0.06] });
    },
    ball: function (g, w, h, c) {
      var r = Math.min(w, h) / 2;
      Ci(g, 0, 0, r, { fill: c, stroke: shade(c, -0.45), strokeWidth: r * 0.1 });
      Ln(g, [-r, 0, r, 0], { stroke: shade(c, -0.45), strokeWidth: r * 0.08 });
      Ln(g, [0, -r, 0, r], { stroke: shade(c, -0.45), strokeWidth: r * 0.08 });
    },
    medball: function (g, w, h, c) {
      var r = Math.min(w, h) / 2;
      Ci(g, 0, 0, r, { fill: c, stroke: shade(c, -0.5), strokeWidth: r * 0.1 });
      Ci(g, 0, 0, r * 0.55, { stroke: shade(c, 0.35), strokeWidth: r * 0.08 });
      T(g, 'M', r * 0.8, { fill: shade(c, 0.6) });
    },
    jumprope: function (g, w, h, c) {
      var pts = [], hw = w / 2 - 0.14, n = 24;
      for (var i = 0; i <= n; i++) {
        var x = -hw + 2 * hw * i / n;
        pts.push(x, Math.sin(i / n * Math.PI * 3) * h * 0.25);
      }
      Ln(g, pts, { stroke: c, strokeWidth: 0.025, tension: 0.4 });
      R(g, -w / 2, -0.03, 0.14, 0.06, { fill: DARK, cornerRadius: 0.02 });
      R(g, w / 2 - 0.14, -0.03, 0.14, 0.06, { fill: DARK, cornerRadius: 0.02 });
    },
    pole: function (g, w, h, c) {
      var r = Math.min(w, h) / 2;
      Ci(g, 0, 0, r, { fill: '#ffffff', stroke: c, strokeWidth: r * 0.5 });
      Ci(g, 0, 0, r * 0.3, { fill: c });
    }
  };

  // Katalog: id, Höhe (m, für die 3D-Ansicht), Name, Gruppe, Länge w, Breite h, Farbe, Zeichenart
  // Höhe: Ringe = Höhe der Ringe über dem Boden, Netz = Netzoberkante, Hochsprung = Lattenhöhe,
  // Langbank eingehängt = Höhe des eingehängten Endes, Basketballkorb = Ringhöhe, Reck/Barren = Stangen-/Holmhöhe. Kasten: Höhe ergibt sich aus der Teilezahl.
  // round: Seitenverhältnis beim Skalieren beibehalten
  // stretch: nur in Längsrichtung ziehbar
  var list = [
    { id: 'weichboden', height: 0.4, name: 'Weichbodenmatte', cat: 'gross', w: 3.0, h: 2.0, color: '#2563eb', draw: 'softmat' },
    { id: 'turnmatte', height: 0.06, name: 'Turnmatte', cat: 'gross', w: 2.0, h: 1.0, color: '#2f855a', draw: 'mat' },
    { id: 'langbank', height: 0.32, name: 'Langbank', cat: 'gross', w: 3.0, h: 0.3, color: WOOD, draw: 'bench' },
    { id: 'kasten', height: 1.0, name: 'Sprungkasten', cat: 'gross', w: 1.5, h: 0.8, color: WOOD, draw: 'box', parts: 5 },
    { id: 'langbank_kopf', material: 'langbank', height: 0.32, name: 'Langbank umgedreht', cat: 'gross', w: 3.0, h: 0.3, color: WOOD, draw: 'benchup' },
    { id: 'langbank_schraeg', material: 'langbank', materialNote: 'eingehängt', height: 1.3, name: 'Langbank eingehängt', cat: 'gross', w: 3.0, h: 0.3, color: WOOD, draw: 'benchincl' },
    { id: 'kleinkasten', height: 0.45, name: 'Kleiner Kasten', cat: 'gross', w: 0.5, h: 0.5, color: WOOD, draw: 'smallbox' },
    { id: 'kastenmittelteil', height: 0.2, name: 'Kastenmittelteil', cat: 'gross', w: 1.4, h: 0.75, color: WOOD, draw: 'boxmid' },
    { id: 'kastendeckel', height: 0.3, name: 'Kastenoberteil', cat: 'gross', w: 1.4, h: 0.4, color: LEATHER, draw: 'boxtop' },
    { id: 'kastendeckel_kopf', material: 'kastendeckel', height: 0.3, name: 'Kastenoberteil umgedreht', cat: 'gross', w: 1.4, h: 0.4, color: LEATHER, draw: 'boxtopup' },
    { id: 'bock', height: 1.1, name: 'Bock', cat: 'gross', w: 0.9, h: 0.7, color: LEATHER, draw: 'bock' },
    { id: 'sprungbrett', height: 0.22, name: 'Sprungbrett', cat: 'gross', w: 1.2, h: 0.6, color: '#d97706', draw: 'springboard' },
    { id: 'minitramp', height: 0.45, name: 'Minitrampolin', cat: 'gross', w: 1.2, h: 1.2, color: '#374151', draw: 'minitramp', round: true },
    { id: 'barren', height: 1.6, name: 'Barren', cat: 'gross', w: 3.5, h: 1.5, color: WOOD, draw: 'barren' },
    { id: 'reck', height: 2.6, name: 'Reck', cat: 'gross', w: 3.2, h: 3.0, color: '#4b5563', draw: 'reck' },
    { id: 'sprossenwand', height: 2.6, name: 'Sprossenwand', cat: 'gross', w: 1.0, h: 0.15, color: WOOD, draw: 'wallbars' },
    { id: 'ringe', height: 2.5, name: 'Ringe', cat: 'gross', w: 0.6, h: 0.6, color: WOOD_D, draw: 'rings', round: true },
    { id: 'tau', height: 0.3, name: 'Tau', cat: 'gross', w: 0.3, h: 0.3, color: '#b08850', draw: 'rope', round: true },
    { id: 'handballtor', height: 2.0, name: 'Handballtor', cat: 'gross', w: 3.0, h: 1.0, color: '#d62828', draw: 'goal' },
    { id: 'kleinfeldtor', height: 0.8, name: 'Kleinfeldtor', cat: 'gross', w: 1.2, h: 0.6, color: '#d62828', draw: 'goal' },
    { id: 'basketballkorb', height: 3.05, name: 'Basketballkorb', cat: 'gross', w: 1.8, h: 1.2, color: '#ea580c', draw: 'basket' },
    { id: 'netz', height: 2.43, name: 'Netzpfosten mit Netz', cat: 'gross', w: 10.0, h: 0.3, color: '#111827', draw: 'net', stretch: true },
    { id: 'hochsprung', height: 1.0, name: 'Hochsprungständer', cat: 'gross', w: 4.0, h: 0.4, color: '#f5c400', draw: 'highjump', stretch: true },

    { id: 'huetchen', height: 0.23, name: 'Hütchen', cat: 'klein', w: 0.25, h: 0.25, color: '#f97316', draw: 'cone', round: true },
    { id: 'teller', height: 0.05, name: 'Markierungsteller', cat: 'klein', w: 0.2, h: 0.2, color: '#eab308', draw: 'disc', round: true },
    { id: 'reifen', height: 0.03, name: 'Reifen', cat: 'klein', w: 0.75, h: 0.75, color: '#e11d48', draw: 'hoop', round: true },
    { id: 'ball', height: 0.22, name: 'Ball', cat: 'klein', w: 0.22, h: 0.22, color: '#f59e0b', draw: 'ball', round: true },
    { id: 'medizinball', height: 0.3, name: 'Medizinball', cat: 'klein', w: 0.3, h: 0.3, color: '#7c2d12', draw: 'medball', round: true },
    { id: 'sprungseil', height: 0.02, name: 'Sprungseil', cat: 'klein', w: 2.5, h: 0.3, color: '#2563eb', draw: 'jumprope' },
    { id: 'stange', height: 1.7, name: 'Slalomstange', cat: 'klein', w: 0.1, h: 0.1, color: '#d62828', draw: 'pole', round: true },
    { id: 'rollbrett', height: 0.15, name: 'Rollbrett', cat: 'klein', w: 0.6, h: 0.4, color: '#f08c00', draw: 'scooter' },
    { id: 'kegel', height: 0.3, name: 'Kegel', cat: 'klein', w: 0.1, h: 0.1, color: '#d62828', draw: 'pin', round: true },
    { id: 'kiste', height: 0.3, name: 'Kiste', cat: 'klein', w: 0.6, h: 0.4, color: '#1d5fd1', draw: 'crate' },
    { id: 'eimer', height: 0.28, name: 'Eimer', cat: 'klein', w: 0.3, h: 0.3, color: '#2b9348', draw: 'bucket', round: true }
  ];

  var byId = {};
  list.forEach(function (d) { byId[d.id] = d; });

  // Eigene Standardmaße je Gerät („Maße als Standard“), gespeichert im Browser
  var STD_KEY = 'hallenplaner.equipStd', custom = {};
  try { custom = JSON.parse(localStorage.getItem(STD_KEY) || '{}') || {}; } catch (e) { custom = {}; }
  function saveStd() { try { localStorage.setItem(STD_KEY, JSON.stringify(custom)); } catch (e) { /* */ } }
  // Werkskatalog + eigene Werte: { w, h, height, parts, custom: true|false }
  function std(kind) {
    var d = byId[kind];
    if (!d) return null;
    var c = custom[kind] || {};
    return { w: c.w || d.w, h: c.h || d.h, height: c.height || d.height, parts: c.parts || d.parts, custom: !!custom[kind] };
  }
  function rgba(hex, a) {
    var c = String(hex || '#000').replace('#', '');
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    var n = parseInt(c, 16) || 0;
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  // Stapeln: Auf diesen Geräten kann etwas liegen (Oberfläche = Gerätehöhe)
  var SUPPORT = { softmat: 1, mat: 1, bench: 1, benchup: 1, box: 1, boxtop: 1, boxtopup: 1, boxmid: 1, springboard: 1, bock: 1, smallbox: 1, scooter: 1 };
  // Diese Geräte stehen immer auf dem Boden bzw. hängen an Wand/Decke
  var FIXED = { rings: 1, rope: 1, basket: 1, wallbars: 1, reck: 1, net: 1, highjump: 1, goal: 1 };

  function heightOf(it) {
    var def = byId[it.kind] || {};
    if (it.kind === 'kasten') return Math.max(1, parseInt(it.parts, 10) || 5) * 0.2;
    if (typeof it.height === 'number' && it.height > 0) return it.height;
    return (custom[it.kind] && custom[it.kind].height) || def.height || 0.3;
  }

  // Ecken des gedrehten Rechtecks (leicht verkleinert, damit bloßes Berühren nicht zählt)
  function corners(it) {
    var a = (it.rotation || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    var hw = Math.max(0.01, it.w / 2 - 0.02), hh = Math.max(0.01, it.h / 2 - 0.02);
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(function (p) {
      return [it.x + p[0] * c - p[1] * s, it.y + p[0] * s + p[1] * c];
    });
  }
  function overlap(a, b) {
    var A = corners(a), B = corners(b), polys = [A, B];
    for (var k = 0; k < 2; k++) {
      var P = polys[k];
      for (var i = 0; i < 4; i++) {
        var p1 = P[i], p2 = P[(i + 1) % 4], nx = p2[1] - p1[1], ny = p1[0] - p2[0];
        var minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
        A.forEach(function (q) { var v = q[0] * nx + q[1] * ny; minA = Math.min(minA, v); maxA = Math.max(maxA, v); });
        B.forEach(function (q) { var v = q[0] * nx + q[1] * ny; minB = Math.min(minB, v); maxB = Math.max(maxB, v); });
        if (maxA <= minB || maxB <= minA) return false;
      }
    }
    return true;
  }

  // Liefert für jedes Gerät die Höhe, auf der es liegt (Reihenfolge = Stapelreihenfolge, später = oben)
  function stack(items) {
    var placed = [], out = {};
    items.forEach(function (it) {
      if (it.type !== 'equip') return;
      var def = byId[it.kind];
      if (!def) return;
      var base = 0, under = null;
      if (!FIXED[def.draw]) {
        placed.forEach(function (p) {
          if (!SUPPORT[p.draw]) return;
          if (overlap(it, p.it) && p.top > base) { base = p.top; under = p.it; }
        });
      }
      var level = under && out[under.id] ? out[under.id].level + 1 : 0;
      // gleiche Farbe wie das Gerät darunter: abwechselnd aufhellen, damit beide unterscheidbar bleiben
      var sameColor = under && String(under.color || '').toLowerCase() === String(it.color || '').toLowerCase();
      var tint = sameColor ? (out[under.id].tint ? 0 : 1) : 0;
      out[it.id] = { base: base, top: base + heightOf(it), under: under ? under.id : null, level: level, tint: tint };
      placed.push({ it: it, draw: def.draw, top: base + heightOf(it) });
    });
    return out;
  }

  HP.equipment = {
    heightOf: heightOf,
    stack: stack,
    std: std,
    rgba: rgba,
    setStd: function (kind, v) {
      if (!byId[kind]) return;
      var o = {};
      ['w', 'h', 'height', 'parts'].forEach(function (k) { if (typeof v[k] === 'number' && v[k] > 0) o[k] = v[k]; });
      custom[kind] = o; saveStd();
    },
    clearStd: function (kind) { delete custom[kind]; saveStd(); },
    // Für das Profil: alle eigenen Standardmaße lesen bzw. aus einer Datei übernehmen
    allStd: function () { return JSON.parse(JSON.stringify(custom)); },
    mergeStd: function (obj) {
      var n = 0;
      if (!obj || typeof obj !== 'object') return 0;
      Object.keys(obj).forEach(function (kind) {
        var v = obj[kind];
        if (!byId[kind] || !v || typeof v !== 'object') return;
        var o = {};
        ['w', 'h', 'height', 'parts'].forEach(function (k) { if (typeof v[k] === 'number' && v[k] > 0 && v[k] < 100) o[k] = v[k]; });
        if (!Object.keys(o).length) return;
        custom[kind] = o; n++;
      });
      saveStd();
      return n;
    },
    list: list,
    get: function (id) { return byId[id]; },
    groups: { gross: 'Großgeräte', klein: 'Kleingeräte' },
    shade: shade,

    // Zeichnet das Gerät in die Gruppe g (ohne Trefferfläche/Beschriftung)
    drawInto: function (g, item) {
      var def = byId[item.kind];
      if (!def) {
        // Unbekanntes Gerät: graue, gestrichelte Fläche mit Fragezeichen
        R(g, -item.w / 2, -item.h / 2, item.w, item.h, { fill: 'rgba(107,114,128,0.25)', stroke: '#6b7280', strokeWidth: Math.min(item.w, item.h) * 0.06, dash: [0.1, 0.06] });
        T(g, '?', Math.min(item.w, item.h) * 0.6, { fill: '#374151' });
        return;
      }
      draw[def.draw](g, item.w, item.h, item.color || def.color, item);
    }
  };
})();
