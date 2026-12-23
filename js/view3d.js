// Hallenplaner – 3D-Ansicht (Three.js, lokal in lib/)
// Baut die Szene aus demselben Datenmodell wie die 2D-Ansicht.
// Koordinaten: x = Hallenlänge, z = Hallenbreite (2D-y), y = Höhe. Alle Maße in Metern.
(function () {
  var C = HP.config, S = HP.state;
  var RAD = Math.PI / 180;

  var T = null;                       // THREE
  var el, canvas, renderer, scene, camera;
  var sun = null, hallKey = '';
  var root, hallGroup, equipGroup, labelGroup, dividerGroup, selBox;
  var floorTex = null, floorSig = '';
  var visible = false, dirty = true, needsRender = true;
  var listeners = [];
  var picking = false;                // Schülerblick: nächster Tipp setzt den Standort
  var eyeHeight = 1.4;

  // Kamera: Umlauf um einen Zielpunkt oder Schülerblick (feste Position, Blick drehbar)
  var cam = { mode: 'orbit', target: null, theta: 0, phi: 55 * RAD, r: 45, eye: null, yaw: 0, pitch: -5 * RAD, fov: 50 };

  function emit(k) { listeners.forEach(function (fn) { fn(k); }); }
  function L() { return C.hall.length; }
  function W() { return C.hall.width; }
  var iconCeiling = 0;                // > 0: niedrige „Decke“ beim Zeichnen der Palettensymbole
  function H() { return iconCeiling || C.hall.height || 7; }

  // ---------------------------------------------------------------- Materialien
  var matCache = {};
  function mat(color, o) {
    o = o || {};
    var key = color + JSON.stringify(o);
    if (!matCache[key]) {
      matCache[key] = new T.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.75, metalness: 0.05 }, o));
    }
    return matCache[key];
  }
  function shade(c, f) { return HP.equipment.shade(c, f); }

  // Dunkle Kanten machen einzelne Teile (z. B. gestapelte Geräte) unterscheidbar
  function edgeMat(color) {
    var key = 'edge' + color;
    if (!matCache[key]) matCache[key] = new T.LineBasicMaterial({ color: shade(color, -0.55), transparent: true, opacity: 0.75 });
    return matCache[key];
  }
  function addEdges(m, color) {
    m.add(new T.LineSegments(new T.EdgesGeometry(m.geometry, 25), edgeMat(color)));
  }
  function box(g, w, h, d, x, y, z, color, o, noEdges) {
    var m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(color, o));
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    if (!noEdges && !(o && o.transparent)) addEdges(m, color);
    g.add(m);
    return m;
  }
  // Weiche Matte: abgerundeter Quader mit gepolsterten Kanten
  function slab(g, w, d, hgt, c, y0) {
    var b = Math.min(0.05, hgt * 0.3, w / 4, d / 4), r = Math.min(0.12, w / 4, d / 4);
    var iw = w / 2 - b, id = d / 2 - b, rr = Math.max(0.001, Math.min(r, iw, id));
    var sh = new T.Shape();
    sh.moveTo(-iw + rr, -id); sh.lineTo(iw - rr, -id); sh.quadraticCurveTo(iw, -id, iw, -id + rr);
    sh.lineTo(iw, id - rr); sh.quadraticCurveTo(iw, id, iw - rr, id);
    sh.lineTo(-iw + rr, id); sh.quadraticCurveTo(-iw, id, -iw, id - rr);
    sh.lineTo(-iw, -id + rr); sh.quadraticCurveTo(-iw, -id, -iw + rr, -id);
    var geo = new T.ExtrudeGeometry(sh, { depth: Math.max(0.001, hgt - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 6 });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, b + (y0 || 0), 0);
    var m = new T.Mesh(geo, mat(c, { roughness: 0.95 }));
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    // Naht rund um die Mitte der Seitenfläche
    var seam = new T.Shape();
    seam.moveTo(-w / 2, -d / 2); seam.lineTo(w / 2, -d / 2); seam.lineTo(w / 2, d / 2); seam.lineTo(-w / 2, d / 2); seam.lineTo(-w / 2, -d / 2);
    var pts = seam.getPoints().map(function (p) { return new T.Vector3(p.x * 1.002, (y0 || 0) + hgt / 2, p.y * 1.002); });
    g.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), edgeMat(c)));
    return m;
  }
  function cyl(g, r1, r2, h, x, y, z, color, o, seg) {
    var m = new T.Mesh(new T.CylinderGeometry(r1, r2, h, seg || 16), mat(color, o));
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    return m;
  }
  // Stab von Punkt a nach Punkt b
  function rod(g, a, b, r, color, o) {
    var va = new T.Vector3(a[0], a[1], a[2]), vb = new T.Vector3(b[0], b[1], b[2]);
    var len = va.distanceTo(vb);
    var m = new T.Mesh(new T.CylinderGeometry(r, r, len, 10), mat(color, o));
    m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    m.castShadow = true;
    g.add(m);
    return m;
  }
  function line(g, pts, color) {
    var geo = new T.BufferGeometry().setFromPoints(pts.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); }));
    g.add(new T.Line(geo, new T.LineBasicMaterial({ color: color })));
  }
  function netPlane(g, w, h, x, y, z, ry, color) {
    var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ color: color || '#ffffff', transparent: true, opacity: 0.35, side: T.DoubleSide, roughness: 1, depthWrite: false }));
    m.position.set(x, y, z);
    m.rotation.y = ry || 0;
    g.add(m);
    return m;
  }

  // ---------------------------------------------------------------- Geräte in 3D
  // Jede Funktion baut das Gerät in lokalen Koordinaten (Mittelpunkt am Boden, x = Länge, z = Breite)
  var build = {
    softmat: function (g, w, d, hgt, c) { slab(g, w, d, hgt, c); },
    mat: function (g, w, d, hgt, c) { slab(g, w, d, hgt, c); },
    // Langbank auf dem Kopf: Sitzfläche unten, Füße nach oben, Laufbalken obenauf
    benchup: function (g, w, d, hgt, c) {
      box(g, w, 0.05, d, 0, 0.025, 0, shade(c, -0.1));
      var fx = w / 2 - Math.min(0.35, w * 0.15);
      [-fx, fx].forEach(function (x) { box(g, 0.06, hgt - 0.13, d + 0.1, x, 0.05 + (hgt - 0.13) / 2, 0, shade(c, -0.35)); });
      box(g, fx * 2 + 0.06, 0.08, 0.1, 0, hgt - 0.04, 0, shade(c, 0.1));
    },
    // Kastenmittelteil: offener Rahmen
    boxmid: function (g, w, d, hgt, c) {
      var t = 0.035;
      box(g, w, hgt, t, 0, hgt / 2, -d / 2 + t / 2, c);
      box(g, w, hgt, t, 0, hgt / 2, d / 2 - t / 2, c);
      box(g, t, hgt, d - 2 * t, -w / 2 + t / 2, hgt / 2, 0, shade(c, -0.08));
      box(g, t, hgt, d - 2 * t, w / 2 - t / 2, hgt / 2, 0, shade(c, -0.08));
    },
    // Kastenoberteil umgedreht: Leder unten, offener Holzrand nach oben
    boxtopup: function (g, w, d, hgt, c) {
      var t = 0.035, wood = '#c8955a';
      box(g, w * 0.96, 0.05, d * 0.9, 0, 0.025, 0, c, { roughness: 0.6 });
      box(g, w, hgt - 0.05, t, 0, 0.05 + (hgt - 0.05) / 2, -d / 2 + t / 2, wood);
      box(g, w, hgt - 0.05, t, 0, 0.05 + (hgt - 0.05) / 2, d / 2 - t / 2, wood);
      box(g, t, hgt - 0.05, d - 2 * t, -w / 2 + t / 2, 0.05 + (hgt - 0.05) / 2, 0, shade(wood, -0.08));
      box(g, t, hgt - 0.05, d - 2 * t, w / 2 - t / 2, 0.05 + (hgt - 0.05) / 2, 0, shade(wood, -0.08));
    },
    bench: function (g, w, d, hgt, c) {
      box(g, w, 0.05, d, 0, hgt - 0.025, 0, c);
      var fx = w / 2 - Math.min(0.35, w * 0.15);
      [-fx, fx].forEach(function (x) { box(g, 0.06, hgt - 0.05, d + 0.1, x, (hgt - 0.05) / 2, 0, shade(c, -0.35)); });
      box(g, fx * 2, 0.08, 0.1, 0, 0.06, 0, shade(c, -0.2));
    },
    // Langbank eingehängt: steht auf dem linken Fuß, das rechte Ende (+x) liegt auf Höhe hgt
    benchincl: function (g, w, d, hgt, c) {
      var b = new T.Group(), hb = 0.32, fx = w / 2 - Math.min(0.35, w * 0.15);
      build.bench(b, w, d, hb, c);
      // Einhängehaken am hohen Ende
      [-1, 1].forEach(function (k) { box(b, 0.05, 0.16, 0.04, w / 2 + 0.02, hb - 0.08, k * d * 0.3, '#6b7280', { metalness: 0.4 }); });
      var s = Math.max(0, Math.min(0.8, (hgt - hb) / (w / 2 + fx)));
      b.rotation.z = Math.asin(s);
      b.position.y = (fx + 0.03) * s;
      g.add(b);
    },
    smallbox: function (g, w, d, hgt, c) {
      // Vierseitiger Pyramidenstumpf: unten breiter, oben gepolstert
      var geo = new T.CylinderGeometry(Math.SQRT1_2 * 0.84, Math.SQRT1_2, hgt - 0.05, 4);
      geo.rotateY(Math.PI / 4);
      geo.scale(w, 1, d);
      geo = geo.toNonIndexed();
      geo.computeVertexNormals();
      var m = new T.Mesh(geo, mat(c));
      m.position.y = (hgt - 0.05) / 2;
      m.castShadow = true; m.receiveShadow = true;
      addEdges(m, c);
      g.add(m);
      box(g, w * 0.86, 0.05, d * 0.86, 0, hgt - 0.025, 0, '#8b4a2b', { roughness: 0.6 });
    },
    scooter: function (g, w, d, hgt, c) {
      var t = Math.min(0.03, hgt * 0.3), r = (hgt - t) / 2 * 0.9;
      box(g, w, t, d, 0, hgt - t / 2, 0, c);
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (p) {
        var x = p[0] * w * 0.32, z = p[1] * d * 0.32;
        rod(g, [x, r, z - 0.015], [x, r, z + 0.015], r, '#1f2937');
        box(g, 0.03, Math.max(0.005, hgt - t - r), 0.045, x, (hgt - t + r) / 2, z, '#6b7280', { metalness: 0.4 }, true);
      });
    },
    pin: function (g, w, d, hgt, c) {
      var r = Math.min(w, d) / 2;
      var pts = [[0, 0], [0.55, 0], [0.8, 0.12], [1, 0.32], [0.8, 0.52], [0.42, 0.7], [0.4, 0.78], [0.52, 0.88], [0.4, 0.96], [0, 1]];
      var m = new T.Mesh(new T.LatheGeometry(pts.map(function (p) { return new T.Vector2(p[0] * r, p[1] * hgt); }), 18), mat(shade(c, 0.8), { roughness: 0.5 }));
      m.castShadow = true;
      g.add(m);
      cyl(g, r * 0.5, r * 0.5, hgt * 0.06, 0, hgt * 0.72, 0, c);
    },
    crate: function (g, w, d, hgt, c) {
      var t = 0.025;
      box(g, w, t, d, 0, t / 2, 0, shade(c, -0.2));
      [-1, 1].forEach(function (s) {
        box(g, w, hgt - t, t, 0, t + (hgt - t) / 2, s * (d / 2 - t / 2), c);
        box(g, t, hgt - t, d - 2 * t, s * (w / 2 - t / 2), t + (hgt - t) / 2, 0, shade(c, -0.08));
      });
    },
    bucket: function (g, w, d, hgt, c) {
      var r = Math.min(w, d) / 2;
      var m = new T.Mesh(new T.CylinderGeometry(r, r * 0.75, hgt, 24, 1, true), mat(c, { side: T.DoubleSide }));
      m.position.y = hgt / 2;
      m.castShadow = true;
      g.add(m);
      cyl(g, r * 0.75, r * 0.75, 0.01, 0, 0.006, 0, shade(c, -0.2), null, 24);
      var h = new T.Mesh(new T.TorusGeometry(r, 0.006, 6, 24, Math.PI), mat('#6b7280', { metalness: 0.5 }));
      h.position.y = hgt;
      h.rotation.x = Math.PI / 3;
      g.add(h);
    },
    box: function (g, w, d, hgt, c, it) {
      var n = Math.max(1, Math.min(8, parseInt(it.parts, 10) || 5));
      var ph = hgt / n;
      for (var i = 0; i < n; i++) {
        var t = n > 1 ? i / (n - 1) : 1, k = 1 - 0.14 * t;
        box(g, w * k, ph - 0.012, d * k, 0, i * ph + ph / 2, 0, i % 2 ? c : shade(c, -0.08));
      }
      var k2 = 0.86;
      box(g, w * k2 * 0.94, 0.04, d * k2 * 0.86, 0, hgt + 0.01, 0, '#8b4a2b', { roughness: 0.6 });
    },
    boxtop: function (g, w, d, hgt, c) {
      box(g, w, hgt - 0.05, d, 0, (hgt - 0.05) / 2, 0, '#c8955a');
      box(g, w * 0.96, 0.06, d * 0.9, 0, hgt - 0.03, 0, c, { roughness: 0.6 });
    },
    bock: function (g, w, d, hgt, c) {
      var bw = w * 0.667, bd = d * 0.571;
      box(g, bw, 0.28, bd, 0, hgt - 0.14, 0, c, { roughness: 0.6 });
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (p) {
        rod(g, [p[0] * bw * 0.3, hgt - 0.28, p[1] * bd * 0.3], [p[0] * w / 2, 0.02, p[1] * d / 2], 0.03, '#6b7280', { metalness: 0.5, roughness: 0.4 });
      });
    },
    springboard: function (g, w, d, hgt, c) {
      var s = new T.Shape();
      s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, hgt); s.lineTo(-w / 2, 0.06); s.closePath();
      var geo = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
      geo.translate(0, 0, -d / 2);
      var m = new T.Mesh(geo, mat(c));
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
    },
    minitramp: function (g, w, d, hgt, c) {
      var bed = new T.Group();
      box(bed, w, 0.06, d, 0, 0, 0, c);
      box(bed, w * 0.72, 0.02, d * 0.72, 0, 0.035, 0, '#111827', { roughness: 1 });
      bed.position.y = hgt;
      bed.rotation.z = 12 * RAD;
      g.add(bed);
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (p) {
        var top = hgt + p[0] * Math.sin(12 * RAD) * w * 0.4;
        rod(g, [p[0] * w * 0.4, 0, p[1] * d * 0.4], [p[0] * w * 0.4, top, p[1] * d * 0.4], 0.025, '#4b5563');
      });
    },
    barren: function (g, w, d, hgt, c) {
      var px = w / 2 - 0.55, dz = d * 0.16;
      [-1, 1].forEach(function (s) {
        box(g, 0.18, 0.08, d, s * (w / 2 - 0.09), 0.04, 0, '#6b7280', { metalness: 0.4 });
        box(g, w - 0.36, 0.06, 0.12, 0, 0.05, 0, '#6b7280', { metalness: 0.4 });
        [-dz, dz].forEach(function (z) { rod(g, [s * px, 0.08, z], [s * px, hgt - 0.03, z], 0.03, '#9ca3af', { metalness: 0.5, roughness: 0.4 }); });
      });
      [-dz, dz].forEach(function (z) { rod(g, [-w / 2, hgt, z], [w / 2, hgt, z], 0.025, c); });
    },
    reck: function (g, w, d, hgt, c) {
      var b = w * 0.375;
      [-b, b].forEach(function (x) { cyl(g, 0.035, 0.035, hgt + 0.05, x, (hgt + 0.05) / 2, 0, '#4b5563', { metalness: 0.5 }); });
      rod(g, [-b, hgt, 0], [b, hgt, 0], 0.016, '#d1d5db', { metalness: 0.9, roughness: 0.25 });
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (p) {
        line(g, [[p[0] * b, hgt + 0.03, 0], [p[0] * w / 2, 0.02, p[1] * d / 2]], '#6b7280');
        cyl(g, 0.05, 0.05, 0.03, p[0] * w / 2, 0.015, p[1] * d / 2, '#111827');
      });
    },
    wallbars: function (g, w, d, hgt, c) {
      [-1, 1].forEach(function (s) { box(g, 0.08, hgt, d, s * (w / 2 - 0.04), hgt / 2, 0, shade(c, -0.15)); });
      for (var y = 0.15; y < hgt - 0.05; y += 0.15) rod(g, [-w / 2 + 0.08, y, 0], [w / 2 - 0.08, y, 0], 0.018, c);
    },
    rings: function (g, w, d, hgt, c) {
      var top = H() - 0.2, r = Math.min(w, d) / 2, dx = r * 0.42 * 1.4;
      [-dx, dx].forEach(function (x) {
        line(g, [[x, top, 0], [x, hgt + 0.18, 0]], '#9ca3af');
        var t = new T.Mesh(new T.TorusGeometry(0.09, 0.014, 8, 24), mat(c));
        t.position.set(x, hgt, 0);
        t.castShadow = true;
        g.add(t);
      });
    },
    rope: function (g, w, d, hgt, c) {
      var top = H() - 0.2;
      cyl(g, 0.02, 0.02, top - hgt, 0, (top + hgt) / 2, 0, c, { roughness: 1 }, 8);
    },
    goal: function (g, w, d, hgt, c) {
      var p = Math.max(0.06, w * 0.027), z0 = -d / 2, z1 = d / 2;
      var seg = 0.2, n = Math.ceil(hgt / seg);
      [-1, 1].forEach(function (s) {
        for (var i = 0; i < n; i++) {
          var y0 = i * seg, hh = Math.min(seg, hgt - y0);
          box(g, p, hh, p, s * w / 2, y0 + hh / 2, z0, i % 2 ? '#ffffff' : c);
        }
        line(g, [[s * w / 2, hgt, z0], [s * (w / 2 - p), hgt * 0.4, z1], [s * (w / 2 - p), 0, z1]], '#9ca3af');
      });
      var m = Math.ceil(w / seg);
      for (var j = 0; j < m; j++) {
        var x0 = -w / 2 + j * seg, ww = Math.min(seg, w / 2 - x0);
        box(g, ww, p, p, x0 + ww / 2, hgt, z0, j % 2 ? '#ffffff' : c);
      }
      netPlane(g, w, hgt * 0.4, 0, hgt * 0.2, z1, 0);
      var len = Math.hypot(d, hgt * 0.6);
      var roof = netPlane(g, w, len, 0, hgt * 0.7, 0, 0);
      roof.rotation.x = Math.atan2(-d, hgt * 0.6);
      [-1, 1].forEach(function (s) {
        var sh = new T.Shape();
        sh.moveTo(z0, 0); sh.lineTo(z1, 0); sh.lineTo(z1, hgt * 0.4); sh.lineTo(z0, hgt); sh.closePath();
        var m = new T.Mesh(new T.ShapeGeometry(sh), new T.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, side: T.DoubleSide, roughness: 1, depthWrite: false }));
        m.rotation.y = -Math.PI / 2;
        m.position.x = s * (w / 2 - p / 2);
        g.add(m);
      });
    },
    basket: function (g, w, d, hgt, c) {
      var z0 = -d / 2, bh = 1.05, ringZ = z0 + 0.15 + 0.225 + 0.05;
      box(g, w, bh, 0.04, 0, hgt - 0.15 + bh / 2, z0 + 0.05, '#ffffff', { transparent: true, opacity: 0.85 });
      box(g, 0.59, 0.45, 0.045, 0, hgt + 0.225, z0 + 0.05, '#ffffff');
      var ring = new T.Mesh(new T.TorusGeometry(0.225, 0.012, 8, 32), mat(c, { metalness: 0.4 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, hgt, ringZ);
      g.add(ring);
      rod(g, [0, hgt, z0 + 0.07], [0, hgt, ringZ - 0.225], 0.015, c);
      var net = new T.Mesh(new T.CylinderGeometry(0.225, 0.15, 0.4, 16, 1, true), new T.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, side: T.DoubleSide, wireframe: true }));
      net.position.set(0, hgt - 0.2, ringZ);
      g.add(net);
      box(g, 0.12, hgt + bh - 0.15, 0.12, 0, (hgt + bh - 0.15) / 2, z0 - 0.04, '#4b5563');
    },
    net: function (g, w, d, hgt, c) {
      var r = Math.min(d / 2, 0.15) * 0.5, x = w / 2 - Math.min(d / 2, 0.15);
      [-x, x].forEach(function (px) { cyl(g, r, r, hgt + 0.1, px, (hgt + 0.1) / 2, 0, '#6b7280', { metalness: 0.4 }); });
      var nh = Math.min(1.0, hgt * 0.45);
      var np = new T.Mesh(new T.PlaneGeometry(2 * x, nh), new T.MeshStandardMaterial({ color: c, transparent: true, opacity: 0.45, side: T.DoubleSide, depthWrite: false }));
      np.position.set(0, hgt - nh / 2, 0);
      g.add(np);
      box(g, 2 * x, 0.07, 0.01, 0, hgt - 0.035, 0, '#ffffff');
      line(g, [[-x, hgt - nh, 0], [x, hgt - nh, 0]], '#e5e7eb');
    },
    highjump: function (g, w, d, hgt, c) {
      var r = Math.min(d / 2, 0.2), x = w / 2 - r;
      [-x, x].forEach(function (px) {
        cyl(g, r, r, 0.04, px, 0.02, 0, '#374151');
        cyl(g, 0.02, 0.02, 2.0, px, 1.0, 0, '#e5e7eb', { metalness: 0.5 });
      });
      rod(g, [-x, hgt, 0], [x, hgt, 0], 0.015, c);
    },
    cone: function (g, w, d, hgt, c) {
      var r = Math.min(w, d) / 2;
      cyl(g, r, r, 0.02, 0, 0.01, 0, c);
      var k = new T.Mesh(new T.ConeGeometry(r * 0.6, hgt - 0.02, 16), mat(c));
      k.position.y = 0.02 + (hgt - 0.02) / 2;
      k.castShadow = true;
      g.add(k);
    },
    disc: function (g, w, d, hgt, c) { var r = Math.min(w, d) / 2; cyl(g, r * 0.45, r, hgt, 0, hgt / 2, 0, c); },
    hoop: function (g, w, d, hgt, c) {
      var r = Math.min(w, d) / 2;
      var t = new T.Mesh(new T.TorusGeometry(r - 0.015, 0.015, 8, 48), mat(c));
      t.rotation.x = Math.PI / 2;
      t.position.y = 0.015;
      t.castShadow = true;
      g.add(t);
    },
    ball: function (g, w, d, hgt, c) {
      var r = Math.min(w, d) / 2;
      var s = new T.Mesh(new T.SphereGeometry(r, 20, 14), mat(c, { roughness: 0.6 }));
      s.position.y = r; s.castShadow = true;
      g.add(s);
    },
    medball: function (g, w, d, hgt, c) { build.ball(g, w, d, hgt, c); },
    jumprope: function (g, w, d, hgt, c) {
      var pts = [], hw = w / 2 - 0.14, n = 24;
      for (var i = 0; i <= n; i++) {
        var x = -hw + 2 * hw * i / n;
        pts.push(new T.Vector3(x, 0.012, Math.sin(i / n * Math.PI * 3) * d * 0.25));
      }
      var tube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 64, 0.008, 6, false), mat(c));
      g.add(tube);
      [-1, 1].forEach(function (s) { rod(g, [s * (w / 2 - 0.14), 0.02, 0], [s * w / 2, 0.02, 0], 0.018, '#111827'); });
    },
    pole: function (g, w, d, hgt, c) {
      var r = Math.min(w, d) / 2;
      cyl(g, r * 1.6, r * 1.8, 0.04, 0, 0.02, 0, '#111827');
      var seg = 0.3, n = Math.ceil(hgt / seg);
      for (var i = 0; i < n; i++) {
        var y0 = 0.04 + i * seg, hh = Math.min(seg, hgt - y0);
        if (hh <= 0) break;
        cyl(g, 0.0125, 0.0125, hh, 0, y0 + hh / 2, 0, i % 2 ? '#ffffff' : c, null, 8);
      }
    }
  };

  function itemHeight(it) { return HP.equipment.heightOf(it); }

  // ---------------------------------------------------------------- Boden mit Linien
  function floorSignature() {
    var st = S.doc.settings;
    return JSON.stringify([L(), W(), C.dividers, S.doc.items.filter(function (i) { return i.type !== 'equip'; }), st.sports]);
  }

  function drawFloor() {
    var ppm = 48, cw = Math.round(L() * ppm), ch = Math.round(W() * ppm);
    var cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    var g = cv.getContext('2d');
    g.fillStyle = C.hall.floor;
    g.fillRect(0, 0, cw, ch);
    // Dielen
    g.fillStyle = 'rgba(120,80,30,0.07)';
    for (var y = 0, k = 0; y < ch; y += ppm * 0.14, k++) {
      g.fillRect(0, y, cw, 1);
      // versetzte Stoßfugen der Dielen
      for (var x = ((k * 7) % 11) * ppm * 0.4; x < cw; x += ppm * 4.4) g.fillRect(x, y, 1, ppm * 0.14);
    }
    g.scale(ppm, ppm);
    g.lineCap = 'butt';
    var st = S.doc.settings;
    function stroke(color, width, dash) {
      g.strokeStyle = color; g.lineWidth = width;
      g.setLineDash(dash ? [0.15, 0.15] : []);
      g.stroke();
    }
    function prim(p, color, width) {
      g.beginPath();
      if (p.type === 'line') { g.moveTo(p.x1, p.y1); g.lineTo(p.x2, p.y2); }
      else if (p.type === 'arc') g.arc(p.x, p.y, p.r, p.start * RAD, p.end * RAD, false);
      else if (p.type === 'circle') g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      stroke(color, width, p.dash);
    }
    S.doc.items.forEach(function (it) {
      if (it.type === 'equip') return;
      if (it.sport && st.sports[it.sport] === false) return;
      g.save();
      if (it.type === 'field') {
        g.translate(it.x, it.y); g.rotate((it.rotation || 0) * RAD);
        HP.fields.build(it.sport, it).forEach(function (p) { prim(p, it.color, it.width || C.lineWidth); });
      } else if (it.type === 'line') {
        var al = Math.max(0.35, (it.width || 0.05) * 7);
        var ang = Math.atan2(it.y2 - it.y1, it.x2 - it.x1), len = Math.hypot(it.x2 - it.x1, it.y2 - it.y1);
        var cut = it.arrow ? Math.min(al * 0.8, len / 2) : 0;
        var sx = it.x1 + (it.arrow === 'both' ? Math.cos(ang) * cut : 0), sy = it.y1 + (it.arrow === 'both' ? Math.sin(ang) * cut : 0);
        g.beginPath(); g.moveTo(sx, sy); g.lineTo(it.x2 - Math.cos(ang) * cut, it.y2 - Math.sin(ang) * cut);
        g.lineCap = it.arrow ? 'butt' : 'round';
        stroke(it.color, it.width, it.dash);
        if (it.arrow) {
          var head = function (x, y, a) {
            g.beginPath(); g.moveTo(x, y);
            g.lineTo(x - Math.cos(a) * al + Math.sin(a) * al * 0.375, y - Math.sin(a) * al - Math.cos(a) * al * 0.375);
            g.lineTo(x - Math.cos(a) * al - Math.sin(a) * al * 0.375, y - Math.sin(a) * al + Math.cos(a) * al * 0.375);
            g.closePath(); g.fillStyle = it.color; g.fill();
          };
          head(it.x2, it.y2, ang);
          if (it.arrow === 'both') head(it.x1, it.y1, ang + Math.PI);
        }
      } else if (it.type === 'rect') {
        g.translate(it.x, it.y); g.rotate((it.rotation || 0) * RAD);
        g.beginPath(); g.rect(-it.w / 2, -it.h / 2, it.w, it.h);
        if (it.fill) { g.fillStyle = HP.equipment.rgba(it.color, 0.22); g.fill(); }
        stroke(it.color, it.width, it.dash);
      } else if (it.type === 'circle') {
        g.beginPath(); g.arc(it.x, it.y, it.r, 0, Math.PI * 2);
        if (it.fill) { g.fillStyle = HP.equipment.rgba(it.color, 0.22); g.fill(); }
        stroke(it.color, it.width, it.dash);
      } else if (it.type === 'arc') {
        g.translate(it.x, it.y); g.rotate((it.rotation || 0) * RAD);
        g.beginPath(); g.arc(0, 0, it.r, it.start * RAD, it.end * RAD, false);
        stroke(it.color, it.width, it.dash);
      }
      g.restore();
    });
    if (floorTex) floorTex.dispose();
    floorTex = new T.CanvasTexture(cv);
    floorTex.colorSpace = T.SRGBColorSpace;
    floorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return floorTex;
  }

  // ---------------------------------------------------------------- Szene
  function buildHall() {
    if (hallGroup) { root.remove(hallGroup); disposeTree(hallGroup); }
    hallGroup = new T.Group();
    var l = L(), w = W(), h = H();
    if (sun) { sun.position.set(l / 2 - 12, 30, w / 2 + 14); sun.target.position.set(l / 2, 0, w / 2); sun.target.updateMatrixWorld(); }
    var floor = new T.Mesh(new T.PlaneGeometry(l, w), new T.MeshStandardMaterial({ map: drawFloor(), roughness: 0.85 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(l / 2, 0, w / 2);
    floor.receiveShadow = true;
    floor.name = 'floor';
    hallGroup.add(floor);
    floorSig = floorSignature();

    // Wände als Innenseiten eines Quaders: von außen sieht man durch die vordere Wand hinein
    var wallsMat = [
      new T.MeshStandardMaterial({ color: '#e5e7eb', side: T.BackSide, roughness: 0.95 }),
      new T.MeshStandardMaterial({ color: '#e5e7eb', side: T.BackSide, roughness: 0.95 }),
      new T.MeshStandardMaterial({ color: '#f8fafc', side: T.BackSide, roughness: 1 }),  // Decke
      new T.MeshStandardMaterial({ visible: false }),                                     // Boden (eigene Fläche)
      new T.MeshStandardMaterial({ color: '#dbe1e8', side: T.BackSide, roughness: 0.95 }),
      new T.MeshStandardMaterial({ color: '#dbe1e8', side: T.BackSide, roughness: 0.95 })
    ];
    var walls = new T.Mesh(new T.BoxGeometry(l, h, w), wallsMat);
    walls.position.set(l / 2, h / 2 - 0.001, w / 2);
    walls.receiveShadow = true;
    hallGroup.add(walls);
    // Sockel (Prallschutz) als dünner Rand
    var bm = new T.MeshStandardMaterial({ color: '#c9b48a', side: T.BackSide, roughness: 0.9 }), off = new T.MeshStandardMaterial({ visible: false });
    var base = new T.Mesh(new T.BoxGeometry(l, 2.0, w), [bm, bm, off, off, bm, bm]);
    base.position.set(l / 2, 1.0, w / 2);
    base.scale.set(0.9995, 1, 0.9993);
    hallGroup.add(base);

    // Hallenteilung (Trennvorhänge)
    dividerGroup = new T.Group();
    C.dividers.forEach(function (x) {
      var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ color: '#6b7280', transparent: true, opacity: 0.22, side: T.DoubleSide, depthWrite: false }));
      m.rotation.y = Math.PI / 2;
      m.position.set(x, h / 2, w / 2);
      dividerGroup.add(m);
      line(dividerGroup, [[x, 0.01, 0], [x, 0.01, w]], '#6b7280');
    });
    hallGroup.add(dividerGroup);
    root.add(hallGroup);
  }

  function labelSprite(text) {
    var fs = 44, pad = 14;
    var cv = document.createElement('canvas'), g = cv.getContext('2d');
    g.font = 'bold ' + fs + 'px system-ui, sans-serif';
    var tw = Math.ceil(g.measureText(text).width);
    cv.width = tw + pad * 2; cv.height = fs + pad * 2;
    g.font = 'bold ' + fs + 'px system-ui, sans-serif';
    g.fillStyle = 'rgba(255,255,255,0.92)';
    var r = 16, cw = cv.width, ch = cv.height;
    g.beginPath(); g.moveTo(r, 0); g.arcTo(cw, 0, cw, ch, r); g.arcTo(cw, ch, 0, ch, r); g.arcTo(0, ch, 0, 0, r); g.arcTo(0, 0, cw, 0, r); g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(17,24,39,0.35)'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#111827'; g.textBaseline = 'middle';
    g.fillText(text, pad, ch / 2 + 2);
    var tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    var sp = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    var hgt = 0.42;
    sp.scale.set(hgt * cv.width / cv.height, hgt, 1);
    sp.renderOrder = 10;
    return sp;
  }

  function buildEquipment() {
    if (equipGroup) { root.remove(equipGroup); disposeTree(equipGroup); }
    if (labelGroup) { root.remove(labelGroup); disposeTree(labelGroup); }
    equipGroup = new T.Group(); labelGroup = new T.Group();
    var st = HP.equipment.stack(S.doc.items);
    S.doc.items.forEach(function (it) {
      if (it.type !== 'equip') return;
      var def = HP.equipment.get(it.kind);
      if (!def || !build[def.draw]) return;
      var g = new T.Group();
      var hgt = itemHeight(it);
      var col = it.color || def.color;
      if (st[it.id] && st[it.id].tint) col = shade(col, 0.22);
      build[def.draw](g, it.w, it.h, hgt, col, it);
      var base = st[it.id] ? st[it.id].base : 0;
      g.position.set(it.x, base > 0 ? base + 0.004 : 0, it.y);
      g.rotation.y = -(it.rotation || 0) * RAD;
      g.userData.id = it.id;
      g.traverse(function (o) { o.userData.id = it.id; });
      equipGroup.add(g);
      var text = [String(it.number || '').trim(), String(it.label || '').trim()].filter(Boolean).join(' · ');
      if (text) {
        var top = def.draw === 'rings' || def.draw === 'rope' ? Math.min(H() - 0.5, hgt + 0.6) : hgt;
        if (def.draw === 'rings') top = hgt + 0.5;
        var sp = labelSprite(text);
        sp.position.set(it.x, top + base + 0.45, it.y);
        labelGroup.add(sp);
      }
    });
    root.add(equipGroup, labelGroup);
    updateSelection();
  }

  function updateSelection() {
    if (selBox) {
      scene.remove(selBox);
      selBox.children.forEach(function (b) { b.geometry.dispose(); });
      selBox = null;
      needsRender = true;
    }
    var ids = (HP.editor.selection ? HP.editor.selection() : []).map(function (it) { return it.id; });
    if (!ids.length || !equipGroup) return;
    selBox = new T.Group();
    equipGroup.children.forEach(function (c) { if (ids.indexOf(c.userData.id) >= 0) selBox.add(new T.BoxHelper(c, '#1d4ed8')); });
    if (!selBox.children.length) { selBox = null; return; }
    scene.add(selBox);
    needsRender = true;
  }

  function disposeTree(o) {
    var cached = Object.keys(matCache).map(function (k) { return matCache[k]; });
    o.traverse(function (c) {
      if (c.geometry) c.geometry.dispose();
      var mats = Array.isArray(c.material) ? c.material : (c.material ? [c.material] : []);
      mats.forEach(function (m) {
        if (cached.indexOf(m) >= 0) return;
        if (m.map && m.map !== floorTex) m.map.dispose();
        m.dispose();
      });
    });
  }

  function rebuild() {
    if (!renderer) return;
    if (floorSignature() !== floorSig) buildHall();
    var key = L() + 'x' + W();
    if (hallKey && key !== hallKey && cam.placed) preset('oblique');
    hallKey = key;
    dividerGroup.visible = !!S.doc.settings.dividers;
    buildEquipment();
    dirty = false;
    needsRender = true;
  }

  // ---------------------------------------------------------------- Kamera
  function applyCamera() {
    if (cam.mode === 'orbit') {
      var t = cam.target, s = Math.sin(cam.phi);
      camera.position.set(t.x + cam.r * s * Math.sin(cam.theta), t.y + cam.r * Math.cos(cam.phi), t.z + cam.r * s * Math.cos(cam.theta));
      camera.lookAt(t);
    } else {
      camera.position.copy(cam.eye);
      var dir = new T.Vector3(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch));
      camera.lookAt(cam.eye.clone().add(dir));
    }
    camera.fov = cam.fov;
    camera.updateProjectionMatrix();
    needsRender = true;
  }

  function preset(name) {
    picking = false;
    var l = L(), w = W();
    cam.mode = 'orbit';
    cam.fov = 50;
    cam.target = new T.Vector3(l / 2, 0, w / 2);
    var aspect = Math.max(0.3, el.clientWidth / Math.max(1, el.clientHeight));
    var fitR = function (span) {
      var vfov = cam.fov * RAD, hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
      return Math.max(span.x / 2 / Math.tan(hfov / 2), span.y / 2 / Math.tan(vfov / 2));
    };
    if (name === 'top') {
      cam.theta = 0; cam.phi = 0.0005;
      cam.r = fitR({ x: l + 2, y: w + 2 }) * 1.02;
    } else if (name === 'stand') {
      cam.theta = 0; cam.phi = 68 * RAD;
      cam.r = fitR({ x: l + 4, y: w * 0.7 }) * 1.1;
      cam.target.y = 1;
    } else {
      cam.theta = 30 * RAD; cam.phi = 52 * RAD;
      cam.r = fitR({ x: l + 4, y: w + 4 }) * 1.25;
    }
    applyCamera();
    emit('camera');
  }

  function startEye(p) {
    cam.mode = 'eye';
    cam.eye = new T.Vector3(p.x, eyeHeight, p.z);
    // Blick zur Hallenmitte
    var dx = L() / 2 - p.x, dz = W() / 2 - p.z;
    if (Math.hypot(dx, dz) < 1) { dx = 1; dz = 0; }
    cam.yaw = Math.atan2(dx, dz);
    cam.pitch = -8 * RAD;
    cam.fov = 70;
    applyCamera();
    emit('camera');
  }

  function orbitBy(dx, dy) {
    cam.theta -= dx * 0.006;
    cam.phi = Math.max(0.0005, Math.min(88 * RAD, cam.phi - dy * 0.006));
    applyCamera();
  }
  function lookBy(dx, dy) {
    cam.yaw -= dx * 0.005;
    cam.pitch = Math.max(-80 * RAD, Math.min(80 * RAD, cam.pitch + dy * 0.005));
    applyCamera();
  }
  function panBy(dx, dy) {
    var k = cam.r * Math.tan(cam.fov * RAD / 2) * 2 / Math.max(1, el.clientHeight);
    var right = new T.Vector3(Math.cos(cam.theta), 0, -Math.sin(cam.theta));
    var fwd = new T.Vector3(-Math.sin(cam.theta), 0, -Math.cos(cam.theta));
    var vy = Math.cos(cam.phi) > 0.2 ? 1 / Math.max(0.3, Math.cos(cam.phi)) : 1;
    cam.target.addScaledVector(right, -dx * k);
    cam.target.addScaledVector(fwd, dy * k * Math.min(vy, 2.5));
    cam.target.x = Math.max(-5, Math.min(L() + 5, cam.target.x));
    cam.target.z = Math.max(-5, Math.min(W() + 5, cam.target.z));
    applyCamera();
  }
  function zoomBy(f) {
    if (cam.mode === 'orbit') cam.r = Math.max(2, Math.min(150, cam.r * f));
    else cam.fov = Math.max(25, Math.min(95, cam.fov * f));
    applyCamera();
  }

  // ---------------------------------------------------------------- Zeiger und Antippen
  var ray = null;
  function pickAt(clientX, clientY) {
    var r = canvas.getBoundingClientRect();
    var v = new T.Vector2((clientX - r.left) / r.width * 2 - 1, -(clientY - r.top) / r.height * 2 + 1);
    ray = ray || new T.Raycaster();
    ray.setFromCamera(v, camera);
    return ray;
  }

  function bindPointer() {
    var pts = new Map(), last = null, pinch = null, downAt = null, moved = false, button = 0;
    canvas.addEventListener('pointerdown', function (e) {
      canvas.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) { downAt = { x: e.clientX, y: e.clientY }; moved = false; button = e.button; last = { x: e.clientX, y: e.clientY }; }
      if (pts.size === 2) {
        var a = Array.from(pts.values());
        pinch = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), c: { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 } };
        moved = true;
      }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2 && pinch) {
        var a = Array.from(pts.values());
        var d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), c = { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 };
        if (pinch.d > 0 && d > 0) zoomBy(pinch.d / d);
        if (cam.mode === 'orbit') panBy(c.x - pinch.c.x, c.y - pinch.c.y);
        pinch = { d: d, c: c };
        return;
      }
      if (pts.size !== 1 || !last) return;
      var dx = e.clientX - last.x, dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      if (Math.abs(e.clientX - downAt.x) + Math.abs(e.clientY - downAt.y) > 6) moved = true;
      if (!moved) return;
      if (cam.mode === 'eye') lookBy(dx, dy);
      else if (button === 2 || button === 1 || e.shiftKey) panBy(dx, dy);
      else orbitBy(dx, dy);
    });
    function up(e) {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size === 1) { var a = Array.from(pts.values())[0]; last = { x: a.x, y: a.y }; }
      if (pts.size === 0) {
        if (!moved && e.type === 'pointerup') tap(e.clientX, e.clientY);
        last = null;
      }
    }
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      var d = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
      zoomBy(Math.exp(d * (e.ctrlKey ? 0.01 : 0.0012)));
    }, { passive: false });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function tap(x, y) {
    var rc = pickAt(x, y);
    if (picking) {
      var floor = hallGroup.getObjectByName('floor');
      var hit = rc.intersectObject(floor)[0];
      if (hit) { picking = false; startEye(hit.point); emit('pick'); }
      return;
    }
    var hits = rc.intersectObjects(equipGroup.children, true);
    var id = null;
    for (var i = 0; i < hits.length; i++) { if (hits[i].object.userData.id) { id = hits[i].object.userData.id; break; } }
    HP.editor.select(id);
  }

  // ---------------------------------------------------------------- Zeichnen
  function loop() {
    requestAnimationFrame(loop);
    if (!visible) return;
    if (dirty) rebuild();
    if (selBox) selBox.children.forEach(function (b) { b.update(); });
    if (!needsRender) return;
    needsRender = false;
    renderer.render(scene, camera);
  }

  // Größte Ausdehnung (NDC) der Hallenecken in der aktuellen Kamera; null, wenn Ecken hinter der Kamera liegen
  function hallFit(view) {
    camera.aspect = view;
    camera.fov = cam.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    var mx = 0, my = 0, ys = [0, 2.5], v = new T.Vector3(), cp = camera.matrixWorldInverse;
    for (var i = 0; i < 8; i++) {
      v.set(i & 1 ? L() + 0.4 : -0.4, ys[(i >> 2) & 1], i & 2 ? W() + 0.4 : -0.4);
      if (v.clone().applyMatrix4(cp).z > -0.1) return null;
      v.project(camera);
      mx = Math.max(mx, Math.abs(v.x)); my = Math.max(my, Math.abs(v.y));
    }
    return { x: mx * 1.04, y: my * 1.04 };
  }

  function resize() {
    if (!renderer) return;
    var w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    needsRender = true;
  }

  function init(container) {
    el = container;
    T = window.THREE;
    if (!T) return false;
    canvas = el.querySelector('canvas');
    try {
      renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true });
    } catch (e) {
      renderer = null;
      return false;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.outputColorSpace = T.SRGBColorSpace;

    scene = new T.Scene();
    scene.background = new T.Color('#cfd6de');
    camera = new T.PerspectiveCamera(50, 1, 0.1, 500);

    scene.add(new T.HemisphereLight('#ffffff', '#b9a988', 1.15));
    sun = new T.DirectionalLight('#ffffff', 1.25);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    var sc = sun.shadow.camera;
    sc.left = -30; sc.right = 30; sc.top = 24; sc.bottom = -24; sc.near = 1; sc.far = 80;
    sun.shadow.bias = -0.0005;
    scene.add(sun, sun.target);

    root = new T.Group();
    scene.add(root);
    hallKey = L() + 'x' + W();
    buildHall();
    bindPointer();
    if (window.ResizeObserver) new ResizeObserver(resize).observe(el);
    else window.addEventListener('resize', resize);
    resize();
    preset('oblique');
    requestAnimationFrame(loop);
    return true;
  }

  // ---------------------------------------------------------------- Palettensymbole in 3D
  // Zeichnet jedes Gerät einmal schräg von vorn und liefert Bilder (data-URLs); danach wird der Renderer freigegeben.
  function renderIcons(list, w, h) {
    T = T || window.THREE;
    if (!T) return null;
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var r;
    try { r = new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true }); }
    catch (e) { return null; }
    if (!r.getContext()) return null;
    r.setPixelRatio(1);
    r.setSize(w, h, false);
    r.outputColorSpace = T.SRGBColorSpace;
    r.setClearColor(0x000000, 0);
    var sc = new T.Scene();
    sc.add(new T.HemisphereLight('#ffffff', '#b9a988', 1.5));
    var d = new T.DirectionalLight('#ffffff', 1.5);
    d.position.set(4, 8, 6);
    sc.add(d);
    var cam = new T.PerspectiveCamera(26, w / h, 0.01, 500);
    var dir = new T.Vector3(0.55, 0.62, 1).normalize();
    var out = {};
    iconCeiling = 3.4;
    list.forEach(function (def) {
      if (!build[def.draw]) return;
      var g = new T.Group();
      var item = { kind: def.id, w: def.w, h: def.h, color: def.color, parts: def.parts };
      try { build[def.draw](g, def.w, def.h, HP.equipment.heightOf(item), def.color, item); } catch (e) { return; }
      sc.add(g);
      var box = new T.Box3().setFromObject(g);
      var c = box.getCenter(new T.Vector3()), sph = box.getBoundingSphere(new T.Sphere());
      var vf = cam.fov * RAD / 2, hf = Math.atan(Math.tan(vf) * cam.aspect);
      var dist = sph.radius / Math.sin(Math.min(vf, hf)) * 0.92;
      cam.position.copy(c).addScaledVector(dir, dist);
      cam.near = Math.max(0.01, dist / 100); cam.far = dist * 10;
      cam.lookAt(c);
      cam.updateProjectionMatrix();
      r.render(sc, cam);
      out[def.id] = cv.toDataURL('image/png');
      sc.remove(g);
      disposeTree(g);
    });
    iconCeiling = 0;
    r.dispose();
    if (r.forceContextLoss) r.forceContextLoss();
    return out;
  }

  HP.view3d = {
    renderIcons: renderIcons,
    available: function () { return !!window.THREE; },
    on: function (fn) { listeners.push(fn); },
    show: function () {
      if (!renderer && !init(document.getElementById('view3d'))) return false;
      visible = true;
      el.hidden = false;
      resize();
      if (!cam.placed) { cam.placed = true; preset('oblique'); }
      dirty = true;
      return true;
    },
    hide: function () { visible = false; picking = false; if (el) el.hidden = true; },
    isVisible: function () { return visible; },
    invalidate: function () { dirty = true; },
    selectionChanged: function () { if (visible) updateSelection(); },
    preset: preset,
    pickEye: function () { picking = true; emit('pick'); },
    isPicking: function () { return picking; },
    mode: function () { return cam.mode; },
    zoomBy: zoomBy,
    // opts: { ratio: Breite/Höhe oder null (= wie Bildschirm), longSide: px }
    // Liefert eine 2D-Canvas-Kopie; der Aufrufer gibt sie nach Gebrauch frei (width = height = 0).
    exportCanvas: function (scale, opts) {
      if (!renderer) return null;
      opts = opts || {};
      if (dirty) rebuild();
      var w = el.clientWidth, h = el.clientHeight, pr = renderer.getPixelRatio();
      if (!w || !h) return null;
      var view = w / h, ratio = opts.ratio || view;
      var maxTex = (renderer.capabilities && renderer.capabilities.maxTextureSize) || 4096;
      var long = Math.min(opts.longSide || 1300 * (scale || 3), maxTex, 4096);
      var ow = ratio >= 1 ? long : Math.round(long * ratio);
      var oh = ratio >= 1 ? Math.round(long / ratio) : long;
      if (selBox) selBox.visible = false;
      // Zoomfaktor k (1 = wie am Bildschirm): bei schmalerem Format so weit aufweiten, dass das Gesehene
      // vollständig bleibt – aber nur so weit, wie nötig ist, um die ganze Halle zu zeigen.
      var kKeep = Math.min(1, ratio / view), k = kKeep, fit = hallFit(view);
      if (fit) k = Math.max(kKeep, Math.min(1, Math.min(ratio / (view * fit.x), 1 / fit.y)));
      var out = document.createElement('canvas');
      try {
        renderer.setPixelRatio(1);
        renderer.setSize(ow, oh, false);
        camera.aspect = ratio;
        camera.fov = 2 * Math.atan(Math.tan(cam.fov * Math.PI / 360) / k) * 180 / Math.PI;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        out.width = ow; out.height = oh;
        out.getContext('2d').drawImage(canvas, 0, 0);
      } finally {
        camera.fov = cam.fov;
        camera.aspect = view;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(pr);
        renderer.setSize(w, h, false);
        if (selBox) selBox.visible = true;
        needsRender = true;
      }
      return out;
    },
    exportPNG: function (scale, opts) {
      var cv = this.exportCanvas(scale, opts);
      if (!cv) return null;
      var url = cv.toDataURL('image/png');
      cv.width = cv.height = 0;
      return url;
    },
    aspect: function () { return el && el.clientHeight ? el.clientWidth / el.clientHeight : 1.5; }
  };
})();
