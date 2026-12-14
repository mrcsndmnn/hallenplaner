// Hallenplaner – Spielfeldgeometrien
// Jedes Feld wird in lokalen Koordinaten beschrieben: Mittelpunkt (0|0),
// Längsachse entlang x. Winkel in Grad, im Uhrzeigersinn (Bildschirm-Koordinaten).
(function () {
  var C = HP.config;
  var DEG = 180 / Math.PI;
  var DASH = true;

  function line(x1, y1, x2, y2, dash) { return { type: 'line', x1: x1, y1: y1, x2: x2, y2: y2, dash: !!dash }; }
  function arc(x, y, r, start, end, dash) { return { type: 'arc', x: x, y: y, r: r, start: start, end: end, dash: !!dash }; }
  function circle(x, y, r, dash) { return { type: 'circle', x: x, y: y, r: r, dash: !!dash }; }
  function outline(L, W) {
    return [
      line(-L, -W, L, -W), line(-L, W, L, W),   // Seitenlinien
      line(-L, -W, -L, W), line(L, -W, L, W)    // End-/Tor-/Grundlinien
    ];
  }

  // ---------- Handball 40 × 20 m ----------
  function handball() {
    var L = 20, W = 10, post = 1.5, out = [];
    out = out.concat(outline(L, W));
    out.push(line(0, -W, 0, W));                         // Mittellinie
    [-1, 1].forEach(function (s) {
      var gx = s * L;                                    // Torlinie
      // Torraum (6 m): gerade 3 m + zwei Viertelkreise um die Pfosten-Innenkanten
      out.push(line(gx - s * 6, -post, gx - s * 6, post));
      // Freiwurflinie (9 m), gestrichelt, endet an der Seitenlinie
      out.push(line(gx - s * 9, -post, gx - s * 9, post, DASH));
      var cut = Math.asin((W - post) / 9) * DEG;         // Schnitt mit Seitenlinie
      if (s < 0) {
        out.push(arc(gx, -post, 6, -90, 0));
        out.push(arc(gx, post, 6, 0, 90));
        out.push(arc(gx, -post, 9, -cut, 0, DASH));
        out.push(arc(gx, post, 9, 0, cut, DASH));
      } else {
        out.push(arc(gx, -post, 6, 180, 270));
        out.push(arc(gx, post, 6, 90, 180));
        out.push(arc(gx, -post, 9, 180, 180 + cut, DASH));
        out.push(arc(gx, post, 9, 180 - cut, 180, DASH));
      }
      out.push(line(gx - s * 7, -0.5, gx - s * 7, 0.5));   // 7-m-Linie
      out.push(line(gx - s * 4, -0.075, gx - s * 4, 0.075)); // Torwartgrenzlinie
    });
    return out;
  }

  // ---------- Basketball 28 × 15 m (FIBA) ----------
  function basketball() {
    var L = 14, W = 7.5, out = [];
    out = out.concat(outline(L, W));
    out.push(line(0, -W, 0, W));
    out.push(circle(0, 0, 1.8));
    var zoneHalf = 2.45, zoneDepth = 5.8, basket = 1.575, r3 = 6.75, side3 = W - 0.9;
    var dx3 = Math.sqrt(r3 * r3 - side3 * side3);
    var a3 = Math.asin(side3 / r3) * DEG;
    [-1, 1].forEach(function (s) {
      var ex = s * L, ftx = ex - s * zoneDepth, bx = ex - s * basket;
      // Zone
      out.push(line(ex, -zoneHalf, ftx, -zoneHalf));
      out.push(line(ex, zoneHalf, ftx, zoneHalf));
      out.push(line(ftx, -zoneHalf, ftx, zoneHalf));    // Freiwurflinie
      // Freiwurfkreis: außen durchgezogen, in der Zone gestrichelt
      if (s < 0) {
        out.push(arc(ftx, 0, 1.8, -90, 90));
        out.push(arc(ftx, 0, 1.8, 90, 270, DASH));
      } else {
        out.push(arc(ftx, 0, 1.8, 90, 270));
        out.push(arc(ftx, 0, 1.8, -90, 90, DASH));
      }
      // Dreipunktlinie
      out.push(line(ex, -side3, bx - s * dx3, -side3));
      out.push(line(ex, side3, bx - s * dx3, side3));
      if (s < 0) {
        out.push(arc(bx, 0, r3, -a3, a3));
        out.push(arc(bx, 0, 1.25, -90, 90));             // No-Charge-Halbkreis
      } else {
        out.push(arc(bx, 0, r3, 180 - a3, 180 + a3));
        out.push(arc(bx, 0, 1.25, 90, 270));
      }
    });
    return out;
  }

  // ---------- Volleyball 18 × 9 m ----------
  function volleyball() {
    var L = 9, W = 4.5, out = outline(L, W);
    out.push(line(0, -W, 0, W));                          // Mittellinie
    out.push(line(-3, -W, -3, W));                        // Angriffslinien
    out.push(line(3, -W, 3, W));
    return out;
  }

  // ---------- Badminton 13,40 × 6,10 m ----------
  function badminton() {
    var L = 6.7, W = 3.05, s1 = W - 0.46, out = outline(L, W);
    out.push(line(-L, -s1, L, -s1));                      // Einzel-Seitenlinien
    out.push(line(-L, s1, L, s1));
    out.push(line(-1.98, -W, -1.98, W));                  // vordere Aufschlaglinien
    out.push(line(1.98, -W, 1.98, W));
    out.push(line(-(L - 0.76), -W, -(L - 0.76), W));      // hintere Aufschlaglinien Doppel
    out.push(line(L - 0.76, -W, L - 0.76, W));
    out.push(line(-L, 0, -1.98, 0));                      // Mittellinien
    out.push(line(1.98, 0, L, 0));
    return out;
  }

  // ---------- Mittelkreis (frei einfügbar, Radius einstellbar) ----------
  function center(it) {
    var r = it && it.r > 0 ? it.r : 1.8;
    return [circle(0, 0, r), line(-0.15, 0, 0.15, 0), line(0, -0.15, 0, 0.15)];
  }

  var builders = { handball: handball, basketball: basketball, volleyball: volleyball, badminton: badminton, center: center };

  HP.fields = {
    sports: ['handball', 'basketball', 'volleyball', 'badminton'],
    size: {
      handball: [40, 20], basketball: [28, 15], volleyball: [18, 9], badminton: [13.4, 6.1]
    },

    build: function (sport, it) { return builders[sport] ? builders[sport](it) : []; },

    // Vorschlag für die Anordnung in der Dreifeldhalle
    defaults: function (type, hall) {
      var H = hall || C.hallTypes[type || 'dreifach'] || C.hallTypes.dreifach, cx = H.length / 2, cy = H.width / 2, list = [];
      function add(sport, x, y, rot) {
        list.push({ type: 'field', sport: sport, x: x, y: y, rotation: rot || 0,
          color: C.sportColors[sport], width: C.lineWidth });
      }
      if (type === 'einfach') {
        // 1-Fach-Halle 27 × 15 m: ein Volleyballfeld, zwei Badmintonfelder (längs)
        add('volleyball', cx, cy, 0);
        add('badminton', cx, cy - H.width / 4, 0);
        add('badminton', cx, cy + H.width / 4, 0);
        return list;
      }
      if (type === 'eigen') {
        // Eigene Maße: große Felder, wenn sie in die ganze Halle passen, dazu je Hallenteil Volleyball/Badminton
        var L = H.length, W = H.width, cuts = [0].concat(H.dividers || [], [L]);
        if (L >= 42 && W >= 22) add('handball', cx, cy, 0);
        if (L >= 30 && W >= 17) add('basketball', cx, cy, 0);
        for (var k = 0; k < cuts.length - 1; k++) {
          var a = cuts[k], pl = cuts[k + 1] - a, mx = a + pl / 2;
          if (W >= 24 && pl >= 13) { add('volleyball', mx, cy, 90); add('badminton', a + pl / 4, cy, 90); add('badminton', a + pl * 3 / 4, cy, 90); }
          else if (pl >= 24 && W >= 13) { add('volleyball', mx, cy, 0); add('badminton', mx, cy - W / 4, 0); add('badminton', mx, cy + W / 4, 0); }
          else if (pl >= 19 && W >= 10) add('volleyball', mx, cy, 0);
          else if (W >= 19 && pl >= 10) add('volleyball', mx, cy, 90);
          else if (pl >= 14.5 && W >= 7) add('badminton', mx, cy, 0);
          else if (W >= 14.5 && pl >= 7) add('badminton', mx, cy, 90);
        }
        return list;
      }
      add('handball', cx, cy, 0);
      add('basketball', cx, cy, 0);
      var third = H.length / 3;
      for (var i = 0; i < 3; i++) {
        var x0 = i * third;
        add('volleyball', x0 + third / 2, cy, 90);
        add('badminton', x0 + third / 4, cy, 90);
        add('badminton', x0 + third * 3 / 4, cy, 90);
      }
      return list;
    }
  };
})();
