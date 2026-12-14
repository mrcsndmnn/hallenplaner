// Hallenplaner – Zeichenfläche: Ansicht, Auswahl, Transformer, Raster, Einrasten, Zeichenwerkzeuge
(function () {
  var C = HP.config, S = HP.state;
  var RAD = Math.PI / 180;

  var stage, hallLayer, contentLayer, overlayLayer;
  var linesGroup, equipGroup, labelsGroup, handlesGroup, draftGroup, tr;
  var gridGroup, dividerGroup, dimGroup;
  var scale = 10;                       // Pixel pro Meter (inkl. Zoom)
  var nodes = {};                       // id -> Konva-Knoten
  var strokeNodes = [];                 // Knoten mit Linien-Treffer
  var hitRects = [];
  var selectedId = null;
  var multi = [];                       // Mehrfachauswahl (ab 2 Elementen; dann ist selectedId null)
  var multiMode = false;                // Tablet: Antippen fügt hinzu, Ziehen auf freier Fläche = Auswahlrahmen
  var groupDrag = null, guideCache = null, pendingSingle = null;
  var guideGroup;
  var tool = 'select';
  var listeners = [];
  var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  var noRotSnap = false;
  var spaceDown = false;
  var draggingNode = null;
  var draft = null;
  var stackInfo = {};

  function emit(kind) { listeners.forEach(function (fn) { fn(kind); }); }
  function settings() { return S.doc.settings; }
  function hallL() { return C.hall.length; }
  function hallW() { return C.hall.width; }
  function snapV(v) { var g = C.grid; return Math.round(v / g) * g; }
  function maybeSnap(p) { return settings().snap ? { x: snapV(p.x), y: snapV(p.y) } : p; }
  function rot(px, py, deg) {
    var a = deg * RAD, c = Math.cos(a), s = Math.sin(a);
    return { x: px * c - py * s, y: px * s + py * c };
  }

  // ---------------------------------------------------------------- Aufbau
  function init(container) {
    stage = new Konva.Stage({ container: container, width: container.clientWidth || 800, height: container.clientHeight || 600 });
    hallLayer = new Konva.Layer({ listening: false });
    contentLayer = new Konva.Layer();
    overlayLayer = new Konva.Layer({ listening: false });
    stage.add(hallLayer, contentLayer, overlayLayer);

    linesGroup = new Konva.Group({ name: 'linesLayer' });
    equipGroup = new Konva.Group({ name: 'equipLayer' });
    labelsGroup = new Konva.Group({ listening: false });
    draftGroup = new Konva.Group({ listening: false });
    handlesGroup = new Konva.Group();
    guideGroup = new Konva.Group({ listening: false });
    tr = new Konva.Transformer({
      anchorSize: coarse ? 28 : 14,
      anchorCornerRadius: coarse ? 14 : 3,
      anchorStroke: '#1d4ed8', anchorFill: '#ffffff', anchorStrokeWidth: 2,
      borderStroke: '#1d4ed8', borderStrokeWidth: 1.5,
      rotateAnchorOffset: coarse ? 44 : 30,
      padding: coarse ? 10 : 4,
      flipEnabled: false,
      ignoreStroke: true,
      boundBoxFunc: function (oldBox, newBox) {
        if (Math.abs(newBox.width) < 6 || Math.abs(newBox.height) < 6) return oldBox;
        return newBox;
      }
    });
    contentLayer.add(linesGroup, equipGroup, labelsGroup, draftGroup, guideGroup, tr, handlesGroup);

    buildHall();
    bindPointer(container);
    bindKonvaEvents();

    if (window.ResizeObserver) {
      new ResizeObserver(function () { resize(); }).observe(container);
    } else {
      window.addEventListener('resize', resize);
    }
    resize(true);
    render();
    fit();
  }

  function resize(skipFit) {
    var el = stage.container();
    var w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    var cx = stage.width() / 2, cy = stage.height() / 2;
    var world = toWorld({ x: cx, y: cy });
    stage.size({ width: w, height: h });
    if (skipFit !== true) {
      // Mittelpunkt der Ansicht beibehalten
      stage.position({ x: w / 2 - world.x * scale, y: h / 2 - world.y * scale });
    }
    afterView();
  }

  // ---------------------------------------------------------------- Halle
  var hallKey = '';
  function buildHall() {
    hallLayer.destroyChildren();
    overlayLayer.destroyChildren();
    hallKey = hallL() + 'x' + hallW() + '|' + C.dividers.join(',');
    var L = hallL(), W = hallW(), wall = C.hall.wall;
    hallLayer.add(new Konva.Rect({ x: -wall, y: -wall, width: L + 2 * wall, height: W + 2 * wall, fill: C.hall.wallColor, cornerRadius: wall / 2 }));
    hallLayer.add(new Konva.Rect({ x: 0, y: 0, width: L, height: W, fill: C.hall.floor }));

    gridGroup = new Konva.Group();
    var g = C.grid, i, v;
    for (i = 1; i * g < L - 1e-6; i++) {
      v = i * g;
      gridGroup.add(new Konva.Line({ points: [v, 0, v, W], stroke: isMajor(v) ? 'rgba(80,60,20,0.22)' : 'rgba(80,60,20,0.09)', strokeWidth: 1, strokeScaleEnabled: false }));
    }
    for (i = 1; i * g < W - 1e-6; i++) {
      v = i * g;
      gridGroup.add(new Konva.Line({ points: [0, v, L, v], stroke: isMajor(v) ? 'rgba(80,60,20,0.22)' : 'rgba(80,60,20,0.09)', strokeWidth: 1, strokeScaleEnabled: false }));
    }
    hallLayer.add(gridGroup);
    hallLayer.add(buildRulers());

    // Hallenteilung (Trennvorhänge) – liegt über den Spielfeldern
    dividerGroup = new Konva.Group();
    C.dividers.forEach(function (x) {
      dividerGroup.add(new Konva.Line({ points: [x, -wall, x, W + wall], stroke: C.dividerColor, strokeWidth: 0.12, dash: [0.6, 0.35], opacity: 0.85 }));
    });
    overlayLayer.add(dividerGroup);
    dimGroup = new Konva.Group();
    overlayLayer.add(dimGroup);
    applySettings();
  }
  function isMajor(v) { var m = C.gridMajor; return Math.abs(v / m - Math.round(v / m)) < 1e-6; }

  var RULER = 1.8;   // Platz für die Maßlineale oben und links (m)

  // Maßlineale außen an der Hallenwand: Striche je Meter, Zahlen alle 5 m, Gesamtmaß am Ende
  function buildRulers() {
    var g = new Konva.Group(), L = hallL(), W = hallW(), wall = C.hall.wall;
    var col = '#374151', y0 = -wall - 0.15, x0 = -wall - 0.15, fs = 0.55;
    function tick(pts) { g.add(new Konva.Line({ points: pts, stroke: col, strokeWidth: 1, strokeScaleEnabled: false })); }
    function txt(t, x, y, align, bold) {
      var k = new Konva.Text({ x: x, y: y, text: t, fontSize: fs, fontStyle: bold ? 'bold' : 'normal', fontFamily: 'system-ui, sans-serif', fill: col });
      if (align === 'center') k.offsetX(k.width() / 2);
      if (align === 'right') k.offsetX(k.width());
      g.add(k);
    }
    tick([0, y0, L, y0]);
    for (var x = 0; x <= L + 1e-6; x += 1) {
      var big = Math.abs(x % 5) < 1e-6 || Math.abs(x - L) < 1e-6;
      tick([x, y0, x, y0 - (big ? 0.4 : 0.2)]);
      if (big && x > 0 && L - x > 1.5) txt(String(x), x, y0 - 0.45 - fs, 'center');
    }
    txt('0', 0, y0 - 0.45 - fs, 'center');
    txt(String(L).replace('.', ',') + ' m', L, y0 - 0.45 - fs, 'center', true);
    tick([x0, 0, x0, W]);
    for (var y = 0; y <= W + 1e-6; y += 1) {
      var big2 = Math.abs(y % 5) < 1e-6 || Math.abs(y - W) < 1e-6;
      tick([x0, y, x0 - (big2 ? 0.4 : 0.2), y]);
      if (big2 && y > 0 && W - y > 1.5) txt(String(y), x0 - 0.45, y - fs / 2, 'right');
    }
    txt(String(W).replace('.', ',') + ' m', x0 - 0.45, W - fs / 2, 'right', true);
    return g;
  }

  function regionBounds(region) {
    var wall = C.hall.wall, L = hallL(), W = hallW();
    if (region && region !== 'all') {
      var b = [0].concat(C.dividers, [L]);
      var i = parseInt(region, 10) - 1;
      if (i >= 0 && i < b.length - 1) {
        var x0 = i === 0 ? -wall - RULER - 0.6 : b[i] - 0.3;
        var x1 = i === b.length - 2 ? L + wall + 1 : b[i + 1] + 0.3;
        return { x: x0, y: -wall - RULER, width: x1 - x0, height: W + 2 * wall + RULER };
      }
    }
    return { x: -wall - RULER - 0.6, y: -wall - RULER, width: L + 2 * wall + RULER + 1.6, height: W + 2 * wall + RULER };
  }

  function applySettings() {
    var st = settings();
    gridGroup.visible(!!st.grid);
    dividerGroup.visible(!!st.dividers);
    dimGroup.destroyChildren();
    if (st.region && st.region !== 'all') {
      var r = regionBounds(st.region), wall = C.hall.wall, L = hallL(), W = hallW();
      var fill = 'rgba(243,244,246,0.82)';
      if (r.x > -wall) dimGroup.add(new Konva.Rect({ x: -wall - 1, y: -wall - 1, width: r.x + wall + 1, height: W + 2 * wall + 2, fill: fill }));
      if (r.x + r.width < L + wall) dimGroup.add(new Konva.Rect({ x: r.x + r.width, y: -wall - 1, width: L + wall + 1 - (r.x + r.width), height: W + 2 * wall + 2, fill: fill }));
    }
    linesGroup.listening(!st.lockLines);
    if (st.lockLines && selectedId) {
      var it = S.find(selectedId);
      if (it && it.type !== 'equip') select(null);
    }
    if (st.lockLines && isMulti()) {
      setSelection(multi.filter(function (id) { var x = S.find(id); return x && x.type === 'equip'; }), true);
    }
    applyTransformer();
    stage.batchDraw();
  }

  // ---------------------------------------------------------------- Ansicht
  function toWorld(p) { return { x: (p.x - stage.x()) / scale, y: (p.y - stage.y()) / scale }; }
  function toScreen(p) { return { x: p.x * scale + stage.x(), y: p.y * scale + stage.y() }; }

  function setScale(s, anchor) {
    s = Math.max(C.minPxPerMeter, Math.min(C.maxPxPerMeter, s));
    anchor = anchor || { x: stage.width() / 2, y: stage.height() / 2 };
    var w = toWorld(anchor);
    scale = s;
    stage.scale({ x: s, y: s });
    stage.position({ x: anchor.x - w.x * s, y: anchor.y - w.y * s });
    afterView();
  }

  function fit(region) {
    if (region === undefined) region = settings().region;
    var b = regionBounds(region);
    // oben Platz für die Leiste der Aufbauten lassen
    var pad = 16, top = 54, w = stage.width(), h = stage.height();
    var s = Math.min((w - 2 * pad) / b.width, (h - top - pad) / b.height);
    scale = Math.max(C.minPxPerMeter, Math.min(C.maxPxPerMeter, s));
    stage.scale({ x: scale, y: scale });
    stage.position({ x: w / 2 - (b.x + b.width / 2) * scale, y: top + (h - top - pad) / 2 - (b.y + b.height / 2) * scale });
    afterView();
  }

  function afterView() {
    var hw = C.hitPx / scale;
    strokeNodes.forEach(function (n) { n.hitStrokeWidth(Math.max(n.strokeWidth(), hw)); });
    positionHandles();
    if (isMulti()) drawMultiMarks();
    fitAnchors();
    tr.forceUpdate();
    stage.batchDraw();
    emit('view');
  }

  function viewCenter() { return toWorld({ x: stage.width() / 2, y: stage.height() / 2 }); }

  // ---------------------------------------------------------------- Elemente zeichnen
  function arcShape(o) {
    var r = o.r, a0 = o.start * RAD, a1 = o.end * RAD;
    var sh = new Konva.Shape({
      x: o.x, y: o.y, rotation: o.rotation || 0,
      stroke: o.color, strokeWidth: o.width, dash: o.dash ? [0.15, 0.15] : null, dashEnabled: !!o.dash,
      lineCap: 'butt', fillEnabled: false,
      sceneFunc: function (ctx, shape) {
        ctx.beginPath();
        ctx.arc(0, 0, r, a0, a1, false);
        ctx.strokeShape(shape);
      }
    });
    // Begrenzungsrahmen des Bogens (für Auswahl und Transformer)
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i <= 32; i++) {
      var a = a0 + (a1 - a0) * i / 32, x = Math.cos(a) * r, y = Math.sin(a) * r;
      minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    }
    sh.getSelfRect = function () { return { x: minX, y: minY, width: Math.max(maxX - minX, 0.01), height: Math.max(maxY - minY, 0.01) }; };
    return sh;
  }

  function primitive(p, color, width) {
    var dash = p.dash ? [0.15, 0.15] : null, n;
    if (p.type === 'line') {
      n = new Konva.Line({ points: [p.x1, p.y1, p.x2, p.y2], stroke: color, strokeWidth: width, lineCap: 'butt', dash: dash, dashEnabled: !!p.dash });
    } else if (p.type === 'arc') {
      n = arcShape({ x: p.x, y: p.y, r: p.r, start: p.start, end: p.end, color: color, width: width, dash: p.dash });
    } else if (p.type === 'circle') {
      n = new Konva.Circle({ x: p.x, y: p.y, radius: p.r, stroke: color, strokeWidth: width, dash: dash, dashEnabled: !!p.dash });
    }
    strokeNodes.push(n);
    return n;
  }

  function arrowLen(it) { return Math.max(0.35, (it.width || 0.05) * 7); }
  function dashOf(it) { return it.dash ? [Math.max(0.15, it.width * 3), Math.max(0.15, it.width * 3)] : null; }

  function makeNode(it) {
    var n;
    var common = { id: it.id, name: 'item', draggable: !it.locked };
    if (it.type === 'field') {
      n = new Konva.Group(Object.assign({ x: it.x, y: it.y, rotation: it.rotation || 0 }, common));
      HP.fields.build(it.sport, it).forEach(function (p) { n.add(primitive(p, it.color, it.width || C.lineWidth)); });
    } else if (it.type === 'line') {
      var lo = Object.assign({ points: [it.x1, it.y1, it.x2, it.y2], stroke: it.color, strokeWidth: it.width, lineCap: 'round', dash: dashOf(it), dashEnabled: !!it.dash }, common);
      if (it.arrow) {
        // Pfeil (Laufweg): Spitze am Ende, bei „both“ an beiden Enden
        n = new Konva.Arrow(Object.assign(lo, { fill: it.color, pointerLength: arrowLen(it), pointerWidth: arrowLen(it) * 0.75, pointerAtBeginning: it.arrow === 'both', lineCap: 'butt' }));
      } else {
        n = new Konva.Line(lo);
      }
      strokeNodes.push(n);
    } else if (it.type === 'arc') {
      n = arcShape(it);
      n.setAttrs(common);
      if (it.dash) n.dash([0.15, 0.15]);
      strokeNodes.push(n);
    } else if (it.type === 'circle') {
      n = new Konva.Circle(Object.assign({ x: it.x, y: it.y, radius: it.r, stroke: it.color, strokeWidth: it.width, dash: dashOf(it), dashEnabled: !!it.dash,
        fill: it.fill ? HP.equipment.rgba(it.color, 0.22) : null, fillEnabled: !!it.fill }, common));
      strokeNodes.push(n);
    } else if (it.type === 'rect') {
      n = new Konva.Rect(Object.assign({ x: it.x, y: it.y, width: it.w, height: it.h, offsetX: it.w / 2, offsetY: it.h / 2,
        rotation: it.rotation || 0, stroke: it.color, strokeWidth: it.width, dash: dashOf(it), dashEnabled: !!it.dash,
        fill: it.fill ? HP.equipment.rgba(it.color, 0.22) : null, fillEnabled: !!it.fill }, common));
      strokeNodes.push(n);
    } else if (it.type === 'equip') {
      n = new Konva.Group(Object.assign({ x: it.x, y: it.y, rotation: it.rotation || 0 }, common));
      var w = it.w, h = it.h;
      var hit = new Konva.Rect({ x: -w / 2, y: -h / 2, width: w, height: h, fill: 'rgba(0,0,0,0)',
        hitFunc: function (ctx, shape) {
          var s = shape.getAbsoluteScale().x || 1, min = (coarse ? 36 : 22) / s;
          var W = Math.max(w, min), H = Math.max(h, min);
          ctx.beginPath(); ctx.rect(w / 2 - W / 2, h / 2 - H / 2, W, H); ctx.closePath();
          ctx.fillStrokeShape(shape);
        } });
      n.add(hit);
      // Gestapelt: Schatten unter dem Gerät zeigt, dass es auf einem anderen liegt
      var lift = stackInfo[it.id] && stackInfo[it.id].base > 0 ? Math.min(0.25, 0.06 + stackInfo[it.id].base * 0.12) : 0;
      if (lift) {
        n.add(new Konva.Rect({ x: -w / 2 + lift, y: -h / 2 + lift, width: w, height: h, fill: 'rgba(17,24,39,0.35)', cornerRadius: Math.min(w, h) * 0.1, listening: false }));
      }
      var body = new Konva.Group({ listening: false });
      HP.equipment.drawInto(body, it);
      n.add(body);
      // Lagen-Nummer bei gestapelten Geräten (2 = liegt auf einem anderen Gerät, 3 = darauf usw.)
      var lv = stackInfo[it.id] ? stackInfo[it.id].level : 0;
      if (lv > 0) {
        var br = Math.max(0.05, Math.min(0.2, w / 2, h / 2));
        var badge = new Konva.Group({ x: w / 2 - br, y: -h / 2 + br, rotation: -(it.rotation || 0), listening: false });
        badge.add(new Konva.Circle({ radius: br, fill: '#1d4ed8', stroke: '#ffffff', strokeWidth: br * 0.15 }));
        var bt = new Konva.Text({ text: String(lv + 1), fontSize: br * 1.3, fontStyle: 'bold', fontFamily: 'system-ui, sans-serif', fill: '#ffffff' });
        bt.offsetX(bt.width() / 2); bt.offsetY(bt.height() / 2 - br * 0.05);
        badge.add(bt);
        n.add(badge);
      }
      if (it.locked) n.opacity(0.92);
    }
    if (n && it.type !== 'line') bindTransform(n);
    return n;
  }

  function makeLabel(it) {
    var text = String(it.label || '').trim(), num = String(it.number || '').trim();
    if (!text && !num) return null;
    var g = new Konva.Group({ id: 'lbl_' + it.id });
    var fs = 0.34;
    if (text) {
      var lab = new Konva.Label({ name: 'text' });
      lab.add(new Konva.Tag({ fill: 'rgba(255,255,255,0.88)', cornerRadius: 0.08, stroke: 'rgba(0,0,0,0.25)', strokeWidth: 0.015 }));
      lab.add(new Konva.Text({ text: text, fontSize: fs, fontFamily: 'system-ui, sans-serif', fill: '#111827', padding: 0.06 }));
      lab.offsetX(lab.width() / 2);
      g.add(lab);
    }
    if (num) {
      var badge = new Konva.Group({ name: 'badge' });
      var r = Math.max(0.2, 0.12 + num.length * 0.07);
      badge.add(new Konva.Circle({ radius: r, fill: '#111827', stroke: '#ffffff', strokeWidth: 0.04 }));
      var t = new Konva.Text({ text: num, fontSize: 0.3, fontStyle: 'bold', fontFamily: 'system-ui, sans-serif', fill: '#ffffff' });
      t.offsetX(t.width() / 2); t.offsetY(t.height() / 2 - 0.01);
      badge.add(t);
      g.add(badge);
    }
    return g;
  }

  function placeLabel(lbl, x, y, w, h, rotation) {
    if (!lbl) return;
    var a = (rotation || 0) * RAD;
    var ext = Math.abs(w / 2 * Math.sin(a)) + Math.abs(h / 2 * Math.cos(a));
    lbl.position({ x: x, y: y });
    var text = lbl.findOne('.text'), badge = lbl.findOne('.badge');
    if (text) text.position({ x: 0, y: ext + 0.08 });
    if (badge) badge.position({ x: 0, y: 0 });
  }

  function render() {
    if (hallKey !== hallL() + 'x' + hallW() + '|' + C.dividers.join(',')) { buildHall(); fit(); }
    stackInfo = HP.equipment.stack(S.doc.items);
    linesGroup.destroyChildren();
    equipGroup.destroyChildren();
    labelsGroup.destroyChildren();
    nodes = {}; strokeNodes = [];
    var st = settings();
    S.doc.items.forEach(function (it) {
      if (it.sport && st.sports[it.sport] === false) return;
      var n = makeNode(it);
      if (!n) return;
      nodes[it.id] = n;
      if (it.type === 'equip') {
        equipGroup.add(n);
        var lbl = makeLabel(it);
        if (lbl) { labelsGroup.add(lbl); placeLabel(lbl, it.x, it.y, it.w, it.h, it.rotation); }
      } else {
        linesGroup.add(n);
      }
    });
    if (selectedId && !nodes[selectedId]) selectedId = null;
    multi = multi.filter(function (id) { return !!nodes[id]; });
    if (multi.length === 1) { selectedId = multi[0]; multi = []; }
    afterView();
    applyTransformer();
    stage.batchDraw();
  }

  // ---------------------------------------------------------------- Auswahl
  function select(id) {
    if (id && !nodes[id]) id = null;
    if (!isMulti() && id === selectedId) { applyTransformer(); return; }
    multi = [];
    selectedId = id;
    applyTransformer();
    emit('select');
  }

  // ---------------------------------------------------------------- Mehrfachauswahl
  function isMulti() { return multi.length > 1; }
  function selIds() { return isMulti() ? multi.slice() : (selectedId ? [selectedId] : []); }
  function selItems() { return selIds().map(function (id) { return S.find(id); }).filter(Boolean); }
  function freeItems() { return selItems().filter(function (it) { return !it.locked; }); }

  function setSelection(ids, silent) {
    var seen = {};
    ids = ids.filter(function (id) { if (!nodes[id] || seen[id]) return false; seen[id] = true; return true; });
    if (ids.length > 1) { multi = ids; selectedId = null; }
    else { multi = []; selectedId = ids[0] || null; }
    applyTransformer();
    if (!silent) emit('select');
  }
  function toggleSelect(id) {
    var ids = selIds(), i = ids.indexOf(id);
    if (i >= 0) ids.splice(i, 1); else ids.push(id);
    setSelection(ids);
  }
  function selectAll() {
    if (tool !== 'select') setTool('select');
    setSelection(S.doc.items.filter(function (it) { return it.type === 'equip' && nodes[it.id]; }).map(function (it) { return it.id; }));
  }

  // Umriss eines Knotens in Metern (achsparallel)
  function worldRect(n) {
    var r = n.getClientRect({ skipShadow: true }), p = toWorld({ x: r.x, y: r.y });
    return { x: p.x, y: p.y, w: r.width / scale, h: r.height / scale };
  }
  function unionRect(list) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    list.forEach(function (r) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  function drawMultiMarks() {
    handlesGroup.destroyChildren();
    if (!isMulti()) return;
    var d = [5 / scale, 4 / scale], rects = [];
    multi.forEach(function (id) {
      var n = nodes[id], it = S.find(id);
      if (!n || !it) return;
      var r = worldRect(n);
      rects.push(r);
      handlesGroup.add(new Konva.Rect({ x: r.x, y: r.y, width: r.w, height: r.h, stroke: it.locked ? '#9ca3af' : '#1d4ed8', strokeWidth: 1.5, strokeScaleEnabled: false, dash: d, listening: false }));
    });
    if (rects.length) {
      var u = unionRect(rects), pad = 6 / scale;
      handlesGroup.add(new Konva.Rect({ x: u.x - pad, y: u.y - pad, width: u.w + 2 * pad, height: u.h + 2 * pad, stroke: '#1d4ed8', strokeWidth: 1, strokeScaleEnabled: false, dash: [2 / scale, 3 / scale], listening: false }));
    }
  }

  function moveItem(it, dx, dy) {
    if (it.type === 'line') { it.x1 = round(it.x1 + dx); it.x2 = round(it.x2 + dx); it.y1 = round(it.y1 + dy); it.y2 = round(it.y2 + dy); }
    else { it.x = round(it.x + dx); it.y = round(it.y + dy); }
  }
  function rotateItemAround(it, cx, cy, deg) {
    function R(x, y) { var q = rot(x - cx, y - cy, deg); return { x: round(cx + q.x), y: round(cy + q.y) }; }
    if (it.type === 'line') {
      var a = R(it.x1, it.y1), b = R(it.x2, it.y2);
      it.x1 = a.x; it.y1 = a.y; it.x2 = b.x; it.y2 = b.y;
      return;
    }
    var p = R(it.x, it.y);
    it.x = p.x; it.y = p.y;
    if (it.type !== 'circle') it.rotation = round((((it.rotation || 0) + deg) % 360 + 360) % 360);
  }

  // Ausrichten der Auswahl: left|hcenter|right|top|vmiddle|bottom
  function alignSelected(mode) {
    var list = freeItems().filter(function (it) { return nodes[it.id]; });
    if (list.length < 2) return;
    var rects = {}, all = selItems().filter(function (it) { return nodes[it.id]; }).map(function (it) { return (rects[it.id] = worldRect(nodes[it.id])); });
    var u = unionRect(all);
    S.change(function () {
      list.forEach(function (o) {
        var it = S.find(o.id), r = rects[o.id], dx = 0, dy = 0;
        if (mode === 'left') dx = u.x - r.x;
        else if (mode === 'right') dx = u.x + u.w - (r.x + r.w);
        else if (mode === 'hcenter') dx = u.x + u.w / 2 - (r.x + r.w / 2);
        else if (mode === 'top') dy = u.y - r.y;
        else if (mode === 'bottom') dy = u.y + u.h - (r.y + r.h);
        else if (mode === 'vmiddle') dy = u.y + u.h / 2 - (r.y + r.h / 2);
        moveItem(it, dx, dy);
      });
    });
  }

  // Gleichmäßig verteilen (gleiche Abstände zwischen den Elementen), axis: 'h'|'v'
  function distributeSelected(axis) {
    var list = freeItems().filter(function (it) { return nodes[it.id]; }).map(function (it) { return { id: it.id, r: worldRect(nodes[it.id]) }; });
    if (list.length < 3) return;
    var X = axis === 'h' ? 'x' : 'y', Wd = axis === 'h' ? 'w' : 'h';
    list.sort(function (a, b) { return (a.r[X] + a.r[Wd] / 2) - (b.r[X] + b.r[Wd] / 2); });
    var first = list[0].r, last = list[list.length - 1].r;
    var sum = 0; list.forEach(function (o) { sum += o.r[Wd]; });
    var gap = ((last[X] + last[Wd]) - first[X] - sum) / (list.length - 1), pos = first[X];
    S.change(function () {
      list.forEach(function (o) {
        var d = pos - o.r[X];
        moveItem(S.find(o.id), axis === 'h' ? d : 0, axis === 'h' ? 0 : d);
        pos += o.r[Wd] + gap;
      });
    });
  }

  // Auswahl als Vorlage (Station): Elemente ohne IDs, Lage relativ zur Mitte; Spielfelder bleiben außen vor
  function selectionTemplate() {
    var list = selItems().filter(function (it) { return it.type !== 'field' && nodes[it.id]; });
    if (!list.length) return null;
    var u = unionRect(list.map(function (it) { return worldRect(nodes[it.id]); }));
    var cx = round(u.x + u.w / 2), cy = round(u.y + u.h / 2);
    if (settings().snap) { cx = snapV(cx); cy = snapV(cy); }
    var items = list.map(function (it) {
      var c = JSON.parse(JSON.stringify(it));
      delete c.id; delete c.locked;
      moveItem(c, -cx, -cy);
      return c;
    });
    return { items: items, w: round(u.w), h: round(u.h) };
  }

  function insertTemplate(items, at) {
    if (!items || !items.length) return;
    var p = maybeSnap(at || viewCenter()), ids = [];
    var add = items.map(function (o) {
      var c = JSON.parse(JSON.stringify(o));
      c.id = S.uid();
      ids.push(c.id);
      moveItem(c, p.x, p.y);
      return c;
    });
    if (tool !== 'select') setTool('select');
    if (settings().lockLines && add.some(function (c) { return c.type !== 'equip'; })) S.setting('lockLines', false);
    S.change(function (d) { add.forEach(function (c) { d.items.push(c); }); });
    setSelection(ids);
  }

  function setMultiMode(v) {
    multiMode = !!v;
    stage.container().classList.toggle('multi', multiMode);
    emit('tool');
  }

  // ---------------------------------------------------------------- Ausrichthilfen beim Ziehen
  function buildGuideCache(n) {
    var obstacles = [], xs = [0, hallL() / 2, hallL()].concat(C.dividers), ys = [0, hallW() / 2, hallW()];
    Object.keys(nodes).forEach(function (id) {
      if (id === n.id()) return;
      var it = S.find(id);
      if (!it || it.type !== 'equip') return;
      var r = worldRect(nodes[id]);
      obstacles.push(r);
      xs.push(r.x, r.x + r.w / 2, r.x + r.w);
      ys.push(r.y, r.y + r.h / 2, r.y + r.h);
    });
    return { obstacles: obstacles, xs: xs, ys: ys };
  }

  function fmtM(v) { return (Math.round(v * 100) / 100).toString().replace('.', ',') + ' m'; }

  function dimLabel(x, y, text) {
    var fs = 11 / scale;
    var l = new Konva.Label({ x: x, y: y, listening: false });
    l.add(new Konva.Tag({ fill: '#ffffff', stroke: '#1d4ed8', strokeWidth: 1, strokeScaleEnabled: false, cornerRadius: 3 / scale, pointerDirection: 'none' }));
    l.add(new Konva.Text({ text: text, fontSize: fs, fontStyle: 'bold', fontFamily: 'system-ui, sans-serif', fill: '#1d4ed8', padding: 2 / scale }));
    l.offsetX(l.width() / 2); l.offsetY(l.height() / 2);
    return l;
  }

  // Einrasten an Kanten/Mitten anderer Geräte und der Halle, Hilfslinien und Abstände anzeigen
  function guideMove(n) {
    guideGroup.destroyChildren();
    if (!guideCache) return;
    var tol = 7 / scale, r = worldRect(n);
    function best(edges, targets) {
      var b = null;
      edges.forEach(function (e) { targets.forEach(function (t) { var d = t - e; if (Math.abs(d) < tol && (!b || Math.abs(d) < Math.abs(b.d))) b = { d: d, t: t }; }); });
      return b;
    }
    var bx = best([r.x, r.x + r.w / 2, r.x + r.w], guideCache.xs), by = best([r.y, r.y + r.h / 2, r.y + r.h], guideCache.ys);
    if (bx) n.x(n.x() + bx.d);
    if (by) n.y(n.y() + by.d);
    if (bx || by) r = worldRect(n);
    var gs = { stroke: '#db2777', strokeWidth: 1, strokeScaleEnabled: false, dash: [4 / scale, 3 / scale], listening: false };
    if (bx) guideGroup.add(new Konva.Line(Object.assign({ points: [bx.t, -C.hall.wall, bx.t, hallW() + C.hall.wall] }, gs)));
    if (by) guideGroup.add(new Konva.Line(Object.assign({ points: [-C.hall.wall, by.t, hallL() + C.hall.wall, by.t] }, gs)));
    // Abstände zur nächsten Wand bzw. zum nächsten Gerät in alle vier Richtungen
    var L = hallL(), W = hallW(), ob = guideCache.obstacles, eps = 0.001;
    var cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    var dirs = [
      { d: r.x, a: r.x, b: 0, h: true },
      { d: L - (r.x + r.w), a: r.x + r.w, b: L, h: true },
      { d: r.y, a: r.y, b: 0, h: false },
      { d: W - (r.y + r.h), a: r.y + r.h, b: W, h: false }
    ];
    ob.forEach(function (o) {
      var yOver = o.y < r.y + r.h - eps && o.y + o.h > r.y + eps, xOver = o.x < r.x + r.w - eps && o.x + o.w > r.x + eps;
      if (yOver && o.x + o.w <= r.x + eps && r.x - (o.x + o.w) < dirs[0].d) { dirs[0].d = r.x - (o.x + o.w); dirs[0].b = o.x + o.w; }
      if (yOver && o.x >= r.x + r.w - eps && o.x - (r.x + r.w) < dirs[1].d) { dirs[1].d = o.x - (r.x + r.w); dirs[1].b = o.x; }
      if (xOver && o.y + o.h <= r.y + eps && r.y - (o.y + o.h) < dirs[2].d) { dirs[2].d = r.y - (o.y + o.h); dirs[2].b = o.y + o.h; }
      if (xOver && o.y >= r.y + r.h - eps && o.y - (r.y + r.h) < dirs[3].d) { dirs[3].d = o.y - (r.y + r.h); dirs[3].b = o.y; }
    });
    var ds = { stroke: '#1d4ed8', strokeWidth: 1, strokeScaleEnabled: false, listening: false };
    dirs.forEach(function (k) {
      if (!(k.d > 0.02) || k.d > Math.max(L, W)) return;
      var pts = k.h ? [k.a, cy, k.b, cy] : [cx, k.a, cx, k.b];
      guideGroup.add(new Konva.Arrow(Object.assign({ points: pts, pointerAtBeginning: true, pointerLength: 5 / scale, pointerWidth: 5 / scale, fill: '#1d4ed8' }, ds)));
      guideGroup.add(dimLabel(k.h ? (k.a + k.b) / 2 : cx, k.h ? cy : (k.a + k.b) / 2, fmtM(k.d)));
    });
  }
  function clearGuides() { guideCache = null; if (guideGroup) guideGroup.destroyChildren(); }

  function rotationSnaps(it) {
    if (it.type === 'field') return [0, 90, 180, 270];
    if (noRotSnap || !settings().rotationSnap) return [];
    var a = [];
    for (var d = 0; d < 360; d += C.rotationStep) a.push(d);
    return a;
  }

  function applyTransformer() {
    if (!tr) return;
    handlesGroup.destroyChildren();
    if (isMulti()) { tr.nodes([]); drawMultiMarks(); handlesGroup.moveToTop(); stage.batchDraw(); return; }
    var it = selectedId ? S.find(selectedId) : null, n = selectedId ? nodes[selectedId] : null;
    if (!it || !n) { tr.nodes([]); stage.batchDraw(); return; }
    if (it.type === 'line') {
      tr.nodes([]);
      if (!it.locked) buildHandles(it, n);
      else { tr.nodes([n]); tr.setAttrs({ resizeEnabled: false, rotateEnabled: false, borderDash: [6, 4] }); }
      stage.batchDraw();
      return;
    }
    var def = it.type === 'equip' ? HP.equipment.get(it.kind) : null;
    var anchors = ['top-left', 'top-center', 'top-right', 'middle-right', 'middle-left', 'bottom-left', 'bottom-center', 'bottom-right'];
    var corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
    var cfg = { resizeEnabled: true, rotateEnabled: true, keepRatio: false, enabledAnchors: anchors, borderDash: null,
      rotationSnaps: rotationSnaps(it), rotationSnapTolerance: it.type === 'field' ? 45 : C.rotationStep / 2 };
    if (it.type === 'field' || it.type === 'arc') cfg.resizeEnabled = false;
    if (it.type === 'circle') { cfg.rotateEnabled = false; cfg.keepRatio = true; cfg.enabledAnchors = corners; }
    if (def && def.round) { cfg.keepRatio = true; cfg.enabledAnchors = corners; }
    if (def && def.stretch) cfg.enabledAnchors = ['middle-left', 'middle-right'];
    if (it.locked) { cfg.resizeEnabled = false; cfg.rotateEnabled = false; cfg.borderDash = [6, 4]; }
    tr.setAttrs(cfg);
    tr.setAttr('baseAnchors', cfg.resizeEnabled ? cfg.enabledAnchors : []);
    tr.nodes([n]);
    fitAnchors();
    tr.moveToTop(); handlesGroup.moveToTop();
    stage.batchDraw();
  }

  // Bei kleinen Elementen auf dem Bildschirm weniger Griffe zeigen, damit das Element sichtbar bleibt
  function fitAnchors() {
    var base = tr.getAttr('baseAnchors');
    if (!base || !tr.nodes().length) return;
    var r = tr.nodes()[0].getClientRect({ skipStroke: true });
    var m = Math.min(r.width, r.height), a = tr.anchorSize();
    var corners = base.filter(function (x) { return x.indexOf('-center') < 0 && x.indexOf('middle-') < 0; });
    var list = base;
    if (m < a * 2.2) list = base.length === 2 ? base : [];
    else if (m < a * 5) list = corners.length ? corners : base;
    tr.enabledAnchors(list);
    tr.resizeEnabled(list.length > 0);
  }

  function buildHandles(it, n) {
    [1, 2].forEach(function (k) {
      var h = new Konva.Circle({ name: 'handle', radius: 1, fill: '#ffffff', stroke: '#1d4ed8', strokeWidth: 2, strokeScaleEnabled: false, draggable: true });
      h.setAttr('end', k);
      h.on('dragmove', function () {
        var p = maybeSnap(h.position());
        h.position(p);
        var pts = n.points().slice(), ox = n.x(), oy = n.y();
        if (k === 1) { pts[0] = p.x - ox; pts[1] = p.y - oy; } else { pts[2] = p.x - ox; pts[3] = p.y - oy; }
        n.points(pts);
      });
      h.on('dragend', function () {
        var pts = n.points(), ox = n.x(), oy = n.y();
        S.change(function () {
          it = S.find(selectedId);
          if (!it) return;
          it.x1 = round(pts[0] + ox); it.y1 = round(pts[1] + oy); it.x2 = round(pts[2] + ox); it.y2 = round(pts[3] + oy);
        });
      });
      handlesGroup.add(h);
    });
    positionHandles();
  }

  function positionHandles() {
    if (!handlesGroup) return;
    var hs = handlesGroup.children;
    if (!hs || !hs.length || !selectedId || !nodes[selectedId]) return;
    var n = nodes[selectedId], pts = n.points(), r = C.handlePx / 2 / scale * (coarse ? 1 : 0.65);
    hs.forEach(function (h) {
      var k = h.getAttr('end');
      h.radius(r);
      h.position({ x: (k === 1 ? pts[0] : pts[2]) + n.x(), y: (k === 1 ? pts[1] : pts[3]) + n.y() });
    });
  }

  function round(v) { return Math.round(v * 1000) / 1000; }

  // ---------------------------------------------------------------- Konva-Ereignisse
  function itemNodeOf(target) {
    if (!target || target === stage) return null;
    if (target.findAncestor && target.findAncestor('Transformer')) return 'ui';
    if (target.hasName && target.hasName('handle')) return 'ui';
    var n = target.hasName && target.hasName('item') ? target : target.findAncestor('.item');
    return n || null;
  }

  function isFieldNode(n) { var it = n && n !== 'ui' ? S.find(n.id()) : null; return !!it && it.type === 'field'; }

  function bindKonvaEvents() {
    stage.on('pointerdown', function (e) {
      pendingSingle = null;
      if (tool !== 'select' || spaceDown) return;
      var n = itemNodeOf(e.target);
      if (!n || n === 'ui') return;
      var ev = e.evt || {};
      if (ev.shiftKey || ev.ctrlKey || ev.metaKey || multiMode) {
        // Spielfelder liegen überall – dort beginnt stattdessen der Auswahlrahmen
        if (!isFieldNode(n)) toggleSelect(n.id());
        return;
      }
      // Antippen eines Elements der Mehrfachauswahl: erst beim Loslassen ohne Ziehen einzeln auswählen
      if (isMulti() && multi.indexOf(n.id()) >= 0) { pendingSingle = n.id(); return; }
      select(n.id());
    });

    contentLayer.on('dragstart', function (e) {
      var n = e.target;
      if (!n.hasName('item')) return;
      draggingNode = n;
      pendingSingle = null;
      if (isMulti() && multi.indexOf(n.id()) >= 0) {
        groupDrag = { lead: n, x: n.x(), y: n.y(), others: [] };
        multi.forEach(function (id) {
          var o = nodes[id], it = S.find(id);
          if (!o || o === n || !it || it.locked) return;
          groupDrag.others.push({ n: o, it: it, x: o.x(), y: o.y() });
        });
        return;
      }
      if (n.id() !== selectedId) select(n.id());
      var it0 = S.find(n.id());
      if (it0 && it0.type !== 'line') guideCache = buildGuideCache(n);
    });

    contentLayer.on('dragmove', function (e) {
      var n = e.target;
      if (!n.hasName('item')) return;
      var it = S.find(n.id());
      if (!it) return;
      if (settings().snap) {
        if (it.type === 'line') {
          n.x(snapV(it.x1 + n.x()) - it.x1); n.y(snapV(it.y1 + n.y()) - it.y1);
        } else {
          n.x(snapV(n.x())); n.y(snapV(n.y()));
        }
      }
      if (guideCache && !groupDrag) guideMove(n);
      if (it.type === 'equip') placeLabel(labelsGroup.findOne('#lbl_' + it.id), n.x(), n.y(), it.w, it.h, n.rotation());
      if (it.type === 'line') positionHandles();
      if (groupDrag && groupDrag.lead === n) {
        var dx = n.x() - groupDrag.x, dy = n.y() - groupDrag.y;
        groupDrag.others.forEach(function (o) {
          o.n.position({ x: o.x + dx, y: o.y + dy });
          if (o.it.type === 'equip') placeLabel(labelsGroup.findOne('#lbl_' + o.it.id), o.n.x(), o.n.y(), o.it.w, o.it.h, o.n.rotation());
        });
        drawMultiMarks();
      }
    });

    contentLayer.on('dragend', function (e) {
      var n = e.target;
      if (!n.hasName('item')) return;
      draggingNode = null;
      clearGuides();
      var id = n.id();
      if (groupDrag && groupDrag.lead === n) {
        var g = groupDrag, gdx = n.x() - g.x, gdy = n.y() - g.y;
        groupDrag = null;
        if (Math.abs(gdx) + Math.abs(gdy) < 1e-6) return;
        S.change(function () {
          [id].concat(g.others.map(function (o) { return o.it.id; })).forEach(function (x) {
            var it = S.find(x);
            if (it) moveItem(it, gdx, gdy);
          });
        });
        return;
      }
      S.change(function () {
        var it = S.find(id);
        if (!it) return;
        if (it.type === 'line') {
          var dx = n.x(), dy = n.y();
          it.x1 = round(it.x1 + dx); it.y1 = round(it.y1 + dy); it.x2 = round(it.x2 + dx); it.y2 = round(it.y2 + dy);
        } else {
          it.x = round(n.x()); it.y = round(n.y());
        }
      });
    });

  }

  // Transformer-Ereignisse direkt am Element (sie laufen nicht über die Ebene)
  function bindTransform(n) {
    n.on('transform', function () {
      var it = S.find(n.id());
      if (it && it.type === 'equip') placeLabel(labelsGroup.findOne('#lbl_' + it.id), n.x(), n.y(), it.w * Math.abs(n.scaleX()), it.h * Math.abs(n.scaleY()), n.rotation());
    });
    n.on('transformend', function () {
      var id = n.id();
      S.change(function () {
        var it = S.find(id);
        if (!it) return;
        var sx = Math.abs(n.scaleX()), sy = Math.abs(n.scaleY());
        it.x = round(n.x()); it.y = round(n.y());
        it.rotation = round(((n.rotation() % 360) + 360) % 360);
        if (it.type === 'equip' || it.type === 'rect') {
          it.w = round(Math.max(0.05, it.w * sx)); it.h = round(Math.max(0.05, it.h * sy));
        } else if (it.type === 'circle') {
          it.r = round(Math.max(0.05, it.r * sx));
          delete it.rotation;
        }
      });
    });
  }

  // ---------------------------------------------------------------- Zeiger: Verschieben, Pinch, Zeichnen
  function bindPointer(el) {
    var pointers = new Map();
    var pan = null, pinch = null, band = null;

    function drawBand() {
      guideGroup.destroyChildren();
      var a = band.a, b = band.b;
      guideGroup.add(new Konva.Rect({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y),
        fill: 'rgba(29,78,216,0.08)', stroke: '#1d4ed8', strokeWidth: 1, strokeScaleEnabled: false, dash: [4 / scale, 3 / scale], listening: false }));
      stage.batchDraw();
    }
    function releaseBandField() {
      if (!band || !band.field) return;
      var it = S.find(band.field.id());
      band.field.draggable(!!it && !it.locked);
    }
    function finishBand() {
      releaseBandField();
      var a = band.a, b = band.b, add = band.add;
      var x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
      guideGroup.destroyChildren();
      band = null;
      if ((x1 - x0) * scale < 5 && (y1 - y0) * scale < 5) { if (!add || multiMode) select(null); else stage.batchDraw(); return; }
      var lock = settings().lockLines, hits = [];
      Object.keys(nodes).forEach(function (id) {
        var it = S.find(id);
        if (!it || (lock && it.type !== 'equip')) return;
        var r = worldRect(nodes[id]);
        if (r.x >= x0 && r.y >= y0 && r.x + r.w <= x1 && r.y + r.h <= y1) hits.push(id);
      });
      setSelection(add ? selIds().concat(hits) : hits);
    }

    function local(e) { var r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function two() {
      var a = Array.from(pointers.values());
      return { a: a[0], b: a[1], d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), c: { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 } };
    }

    el.addEventListener('pointerdown', function (e) {
      var p = local(e);
      pointers.set(e.pointerId, p);
      if (pointers.size === 2) {
        // Zwei Finger: Zoomen und Verschieben der Ansicht
        if (draggingNode) { try { draggingNode.stopDrag(); } catch (x) { /* */ } }
        if (tr.isTransforming()) tr.stopTransform();
        cancelDraft();
        if (band) { releaseBandField(); band = null; guideGroup.destroyChildren(); }
        pan = null;
        var t = two();
        pinch = { d: t.d, c: t.c, scale: scale, world: toWorld(t.c) };
        return;
      }
      if (pointers.size > 2) return;
      stage.setPointersPositions(e);
      var hit = stage.getIntersection(p);
      var hitNode = hit ? itemNodeOf(hit) : null, onField = isFieldNode(hitNode);
      if (e.button === 0 && tool === 'select' && (!hit || onField) && !spaceDown && (e.shiftKey || e.ctrlKey || e.metaKey || multiMode)) {
        var w0 = toWorld(p);
        if (onField) hitNode.draggable(false);   // Feld nicht mitziehen
        band = { a: w0, b: w0, id: e.pointerId, add: true, field: onField ? hitNode : null };
        drawBand();
        return;
      }
      if (e.button === 1 || spaceDown || (e.button === 0 && tool === 'select' && !hit)) {
        if (e.button === 1) e.preventDefault();
        pan = { x: p.x, y: p.y, sx: stage.x(), sy: stage.y(), moved: false, id: e.pointerId };
        el.classList.add('panning');
      } else if (tool !== 'select' && e.button === 0) {
        drawDown(toWorld(p));
      }
    });

    el.addEventListener('pointermove', function (e) {
      var p = local(e);
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
      if (pinch && pointers.size >= 2) {
        var t = two();
        var ns = Math.max(C.minPxPerMeter, Math.min(C.maxPxPerMeter, pinch.scale * t.d / Math.max(pinch.d, 1)));
        scale = ns;
        stage.scale({ x: ns, y: ns });
        stage.position({ x: t.c.x - pinch.world.x * ns, y: t.c.y - pinch.world.y * ns });
        afterView();
        return;
      }
      if (band && e.pointerId === band.id) { band.b = toWorld(p); drawBand(); return; }
      if (pan && e.pointerId === pan.id) {
        var dx = p.x - pan.x, dy = p.y - pan.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) pan.moved = true;
        stage.position({ x: pan.sx + dx, y: pan.sy + dy });
        afterView();
        return;
      }
      if (draft) drawMove(toWorld(p), pointers.size > 0);
    });

    function up(e) {
      var p = local(e);
      var had = pointers.has(e.pointerId);
      pointers.delete(e.pointerId);
      if (pendingSingle) { var ps = pendingSingle; pendingSingle = null; if (e.type === 'pointerup' && !groupDrag) select(ps); }
      if (band && e.pointerId === band.id) {
        if (e.type === 'pointerup') { band.b = toWorld(p); finishBand(); }
        else { releaseBandField(); band = null; guideGroup.destroyChildren(); stage.batchDraw(); }
        return;
      }
      if (pinch) {
        if (pointers.size === 0) pinch = null;
        return;
      }
      if (pan && e.pointerId === pan.id) {
        if (!pan.moved && tool === 'select' && e.type === 'pointerup') select(null);
        pan = null;
        el.classList.remove('panning');
        return;
      }
      if (draft && had && e.type === 'pointerup') drawUp(toWorld(p));
    }
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && !pointers.has(e.pointerId) && draft && !draft.down) drawPreview(); });

    el.addEventListener('wheel', function (e) {
      e.preventDefault();
      var d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
      var k = e.ctrlKey ? 0.01 : 0.0018;
      setScale(scale * Math.exp(-d * k), local(e));
    }, { passive: false });

    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  // ---------------------------------------------------------------- Zeichenwerkzeuge
  function setTool(t) {
    tool = t;
    cancelDraft();
    if (t !== 'select') select(null);
    contentLayer.listening(t === 'select' && !spaceDown);
    stage.container().classList.toggle('drawing', t !== 'select');
    contentLayer.draw();
    emit('tool');
  }

  function drawDown(p) {
    p = maybeSnap(p);
    if (!draft) {
      draft = { start: p, end: p, down: true, dragged: false };
      drawPreview();
    } else {
      draft.end = p;
      finishDraft();
    }
  }
  function drawMove(p, isDown) {
    p = maybeSnap(p);
    draft.end = p;
    if (isDown && draft.down && Math.hypot(p.x - draft.start.x, p.y - draft.start.y) > 0.3) draft.dragged = true;
    drawPreview();
  }
  function drawUp(p) {
    if (!draft) return;
    draft.down = false;
    if (draft.dragged) { draft.end = maybeSnap(p); finishDraft(); }
  }
  function cancelDraft() { draft = null; if (draftGroup) { draftGroup.destroyChildren(); stage.batchDraw(); } }

  function drawPreview() {
    draftGroup.destroyChildren();
    if (!draft) return;
    var a = draft.start, b = draft.end, st = HP.editor.drawStyle;
    var o = { stroke: st.color, strokeWidth: st.width, dash: [0.3, 0.2], opacity: 0.8 };
    if (tool === 'line') draftGroup.add(new Konva.Line(Object.assign({ points: [a.x, a.y, b.x, b.y] }, o)));
    if (tool === 'arrow') draftGroup.add(new Konva.Arrow(Object.assign({ points: [a.x, a.y, b.x, b.y], fill: st.color, pointerLength: arrowLen(st), pointerWidth: arrowLen(st) * 0.75 }, o)));
    if (tool === 'rect' || tool === 'zone') draftGroup.add(new Konva.Rect(Object.assign({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y),
      fill: tool === 'zone' ? HP.equipment.rgba(st.color, 0.22) : null }, o)));
    if (tool === 'circle') draftGroup.add(new Konva.Circle(Object.assign({ x: a.x, y: a.y, radius: Math.hypot(b.x - a.x, b.y - a.y) }, o)));
    draftGroup.add(new Konva.Circle({ x: a.x, y: a.y, radius: 6 / scale, fill: st.color }));
    stage.batchDraw();
  }

  function finishDraft() {
    var a = draft.start, b = draft.end, st = HP.editor.drawStyle, item = null;
    var base = { id: S.uid(), color: st.color, width: st.width, dash: st.dash };
    if ((tool === 'line' || tool === 'arrow') && Math.hypot(b.x - a.x, b.y - a.y) > 0.05) {
      item = Object.assign({ type: 'line', x1: round(a.x), y1: round(a.y), x2: round(b.x), y2: round(b.y) }, base);
      if (tool === 'arrow') item.arrow = 'end';
    } else if ((tool === 'rect' || tool === 'zone') && Math.abs(b.x - a.x) > 0.05 && Math.abs(b.y - a.y) > 0.05) {
      var w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
      item = Object.assign({ type: 'rect', x: round(Math.min(a.x, b.x) + w / 2), y: round(Math.min(a.y, b.y) + h / 2), w: round(w), h: round(h), rotation: 0 }, base);
      if (tool === 'zone') item.fill = true;
    } else if (tool === 'circle' && Math.hypot(b.x - a.x, b.y - a.y) > 0.05) {
      item = Object.assign({ type: 'circle', x: round(a.x), y: round(a.y), r: round(Math.hypot(b.x - a.x, b.y - a.y)) }, base);
    }
    draft = null;
    draftGroup.destroyChildren();
    if (item) {
      if (settings().lockLines) S.setting('lockLines', false);
      S.change(function (d) { d.items.push(item); });
      setTool('select');
      select(item.id);
    } else {
      stage.batchDraw();
    }
  }

  // ---------------------------------------------------------------- Bearbeiten
  function selected() { return selectedId ? S.find(selectedId) : null; }

  function update(patch, id) {
    if (!id && isMulti()) {
      var ids = multi.slice();
      S.change(function () {
        ids.forEach(function (x) {
          var it = S.find(x);
          if (!it) return;
          Object.keys(patch).forEach(function (k) { if (patch[k] === undefined) delete it[k]; else it[k] = patch[k]; });
        });
      });
      return;
    }
    id = id || selectedId;
    if (!id) return;
    S.change(function () {
      var it = S.find(id);
      if (!it) return;
      Object.keys(patch).forEach(function (k) {
        if (patch[k] === undefined) delete it[k]; else it[k] = patch[k];
      });
    });
  }

  function insertEquipment(kind, at) {
    var def = HP.equipment.get(kind);
    if (!def) return;
    var p = maybeSnap(at || viewCenter()), sd = HP.equipment.std(kind);
    var item = { id: S.uid(), type: 'equip', kind: kind, x: round(p.x), y: round(p.y), w: sd.w, h: sd.h, rotation: 0,
      color: def.color, label: '', number: '' };
    if (sd.parts) item.parts = sd.parts;
    if (tool !== 'select') setTool('select');
    S.change(function (d) { d.items.push(item); });
    select(item.id);
  }

  // Mittelkreis in der Hallenmitte einfügen (als Feld: verschieb-, färb- und löschbar)
  function insertCenterCircle() {
    var cc = C.centerCircle || { r: 1.8, color: '#111827' };
    var item = { id: S.uid(), type: 'field', sport: 'center', x: hallL() / 2, y: hallW() / 2, rotation: 0, color: cc.color, width: C.lineWidth, r: cc.r };
    if (tool !== 'select') setTool('select');
    if (settings().lockLines) S.setting('lockLines', false);
    S.change(function (d) { d.items.push(item); });
    select(item.id);
  }

  function removeSelected() {
    if (isMulti()) {
      var del = {};
      freeItems().forEach(function (x) { del[x.id] = true; });
      if (!Object.keys(del).length) return;
      var keep = multi.filter(function (id) { return !del[id]; });
      multi = []; selectedId = null;
      S.change(function (d) { d.items = d.items.filter(function (x) { return !del[x.id]; }); });
      setSelection(keep);
      return;
    }
    var it = selected();
    if (!it || it.locked) return;
    var id = it.id;
    selectedId = null;
    S.change(function (d) { d.items = d.items.filter(function (x) { return x.id !== id; }); });
    emit('select');
  }

  function duplicateSelected() {
    if (isMulti()) {
      var copies = selItems().map(function (x) {
        var c = JSON.parse(JSON.stringify(x));
        c.id = S.uid();
        delete c.locked;
        moveItem(c, 1, 1);
        return c;
      });
      S.change(function (d) { copies.forEach(function (c) { d.items.push(c); }); });
      setSelection(copies.map(function (c) { return c.id; }));
      return;
    }
    var it = selected();
    if (!it) return;
    var c = JSON.parse(JSON.stringify(it));
    c.id = S.uid();
    delete c.locked;
    if (c.type === 'line') { c.x1 += 1; c.y1 += 1; c.x2 += 1; c.y2 += 1; } else { c.x += 1; c.y += 1; }
    S.change(function (d) { d.items.push(c); });
    select(c.id);
  }

  function rotateSelected(deg) {
    if (isMulti()) {
      var list = freeItems().filter(function (x) { return nodes[x.id]; });
      if (!list.length) return;
      var u = unionRect(list.map(function (x) { return worldRect(nodes[x.id]); })), cx = u.x + u.w / 2, cy = u.y + u.h / 2;
      S.change(function () { list.forEach(function (x) { rotateItemAround(S.find(x.id), cx, cy, deg); }); });
      return;
    }
    var it = selected();
    if (!it || it.locked) return;
    if (it.type === 'circle') return;
    S.change(function () {
      it = S.find(selectedId);
      if (it.type === 'line') {
        var mx = (it.x1 + it.x2) / 2, my = (it.y1 + it.y2) / 2;
        var a = rot(it.x1 - mx, it.y1 - my, deg), b = rot(it.x2 - mx, it.y2 - my, deg);
        it.x1 = round(mx + a.x); it.y1 = round(my + a.y); it.x2 = round(mx + b.x); it.y2 = round(my + b.y);
      } else {
        it.rotation = (((it.rotation || 0) + deg) % 360 + 360) % 360;
      }
    });
  }

  function nudge(dx, dy) {
    if (isMulti()) {
      var ids = freeItems().map(function (x) { return x.id; });
      if (ids.length) S.change(function () { ids.forEach(function (x) { moveItem(S.find(x), dx, dy); }); });
      return;
    }
    var it = selected();
    if (!it || it.locked) return;
    S.change(function () {
      it = S.find(selectedId);
      if (it.type === 'line') { it.x1 = round(it.x1 + dx); it.x2 = round(it.x2 + dx); it.y1 = round(it.y1 + dy); it.y2 = round(it.y2 + dy); }
      else { it.x = round(it.x + dx); it.y = round(it.y + dy); }
    });
  }

  function order(where) {
    var it = selected();
    if (!it) return;
    S.change(function (d) {
      var i = S.index(it.id);
      var x = d.items.splice(i, 1)[0];
      if (where === 'front') d.items.push(x); else d.items.unshift(x);
    });
  }

  function toggleLock() {
    if (isMulti()) {
      var lockAll = selItems().some(function (x) { return !x.locked; });
      update({ locked: lockAll ? true : undefined });
      return;
    }
    var it = selected();
    if (!it) return;
    update({ locked: it.locked ? undefined : true });
  }

  function resetSize() {
    var it = selected();
    if (!it || it.type !== 'equip') return;
    var sd = HP.equipment.std(it.kind);
    if (!sd) return;
    update({ w: sd.w, h: sd.h });
  }

  // Feld in einzelne Linien zerlegen
  function ungroup() {
    var it = selected();
    if (!it || it.type !== 'field') return;
    var prims = HP.fields.build(it.sport, it), out = [];
    var r = it.rotation || 0;
    function P(x, y) { var q = rot(x, y, r); return { x: round(it.x + q.x), y: round(it.y + q.y) }; }
    prims.forEach(function (p) {
      var base = { id: S.uid(), sport: it.sport, color: it.color, width: it.width || C.lineWidth, dash: !!p.dash };
      if (p.type === 'line') {
        var a = P(p.x1, p.y1), b = P(p.x2, p.y2);
        out.push(Object.assign({ type: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y }, base));
      } else if (p.type === 'arc') {
        var c = P(p.x, p.y);
        out.push(Object.assign({ type: 'arc', x: c.x, y: c.y, r: p.r, start: p.start, end: p.end, rotation: r }, base));
      } else if (p.type === 'circle') {
        var m = P(p.x, p.y);
        out.push(Object.assign({ type: 'circle', x: m.x, y: m.y, r: p.r }, base));
      }
    });
    var id = it.id;
    selectedId = null;
    S.change(function (d) {
      var i = S.index(id);
      d.items.splice.apply(d.items, [i, 1].concat(out));
    });
    emit('select');
  }

  function setNoRotationSnap(v) {
    noRotSnap = v;
    var it = selected();
    if (it && it.type !== 'field') tr.rotationSnaps(rotationSnaps(it));
  }

  function setSpace(v) {
    spaceDown = v;
    contentLayer.listening(!v && tool === 'select');
    stage.container().classList.toggle('space', v);
    contentLayer.batchDraw();
  }

  // ---------------------------------------------------------------- Export
  // Bildausschnitt für den Export: gewählter Hallenbereich oder aktuelle Bildschirmansicht (+ Titelzeile)
  function exportBox(opts) {
    var b;
    if (opts.box) {
      b = { x: opts.box.x, y: opts.box.y, width: opts.box.width, height: opts.box.height };
    } else if (opts.area === 'view') {
      var p0 = toWorld({ x: 0, y: 0 }), p1 = toWorld({ x: stage.width(), y: stage.height() });
      b = { x: p0.x, y: p0.y, width: p1.x - p0.x, height: p1.y - p0.y };
    } else {
      b = regionBounds(settings().region);
    }
    var title = opts.title !== undefined ? opts.title : S.displayTitle();
    var th = title ? Math.max(0.6, Math.min(3, 0.075 * b.height)) : 0;
    return { x: b.x, y: b.y - th, width: b.width, height: b.height + th, th: th, title: title };
  }

  // Seitenverhältnis (Breite/Höhe) des Ausschnitts ohne Auffüllen
  function exportAspect(opts) {
    var c = exportBox(opts || {});
    return c.width / c.height;
  }

  // Alle sichtbaren Ebenen direkt in EINE Zeichenfläche zeichnen. (Konvas toDataURL legt je Ebene zwei
  // zusätzliche Canvas in voller Größe an – das sprengt auf dem iPad den Canvas-Speicher von Safari.)
  function drawLayersTo(w, h, pr) {
    var SC = hallLayer.getCanvas().constructor;
    var kc = new SC({ width: w, height: h, pixelRatio: pr });
    [hallLayer, contentLayer, overlayLayer].forEach(function (layer) {
      if (!layer.isVisible()) return;
      var clear = layer.clearBeforeDraw();
      layer.clearBeforeDraw(false);
      layer.drawScene(kc);
      layer.clearBeforeDraw(clear);
    });
    return kc._canvas;
  }

  // opts: { title, area: 'region'|'view', ratio: Breite/Höhe oder null (= wie Ausschnitt), longSide: px }
  // Liefert ein Canvas-Element; der Aufrufer gibt es nach Gebrauch frei (width = height = 0).
  function exportCanvas(pixelRatio, opts) {
    opts = opts || {};
    pixelRatio = pixelRatio || 3;
    var c = exportBox(opts);
    // Auf das gewünschte Seitenverhältnis erweitern (nie beschneiden), Inhalt mittig
    var E = { x: c.x, y: c.y, width: c.width, height: c.height };
    if (opts.ratio) {
      if (E.width / E.height < opts.ratio) {
        var nw = E.height * opts.ratio; E.x -= (nw - E.width) / 2; E.width = nw;
      } else {
        var nh = E.width / opts.ratio; E.y -= (nh - E.height) / 2; E.height = nh;
      }
    }
    var longSide = opts.longSide || 1300 * pixelRatio;
    var ppm = longSide / pixelRatio / Math.max(E.width, E.height);
    var keep = { scale: scale, x: stage.x(), y: stage.y() };
    var sel = selectedId;
    // Abgedunkelte Nachbarbereiche bleiben sichtbar, wenn das Format über den Hallenbereich hinausreicht
    tr.nodes([]); handlesGroup.visible(false); draftGroup.visible(false); guideGroup.visible(false); dimGroup.visible(opts.area !== 'view' && !opts.box && !!opts.ratio);
    var extra = null;
    if (c.title) {
      extra = new Konva.Group();
      extra.add(new Konva.Rect({ x: E.x, y: c.y, width: E.width, height: c.th, fill: '#ffffff' }));
      extra.add(new Konva.Text({ x: c.x + c.th * 0.1, y: c.y + c.th * 0.2, text: c.title, fontSize: c.th * 0.545, fontStyle: 'bold', fontFamily: 'system-ui, sans-serif', fill: '#111827', width: Math.max(1, c.width - c.th * 0.2), ellipsis: true, wrap: 'none' }));
      overlayLayer.add(extra);
    }
    var bg = new Konva.Rect({ x: E.x, y: E.y, width: E.width, height: E.height, fill: '#ffffff' });
    hallLayer.add(bg); bg.moveToBottom();
    stage.scale({ x: ppm, y: ppm });
    stage.position({ x: -E.x * ppm, y: -E.y * ppm });
    var canvas;
    try {
      canvas = drawLayersTo(Math.round(E.width * ppm), Math.round(E.height * ppm), pixelRatio);
    } finally {
      bg.destroy();
      if (extra) extra.destroy();
      handlesGroup.visible(true); draftGroup.visible(true); dimGroup.visible(true); guideGroup.visible(true);
      scale = keep.scale;
      stage.scale({ x: scale, y: scale });
      stage.position({ x: keep.x, y: keep.y });
      selectedId = sel;
      applyTransformer();
      afterView();
    }
    return canvas;
  }

  function exportPNG(pixelRatio, opts) {
    var cv = exportCanvas(pixelRatio, opts);
    var url = cv.toDataURL('image/png');
    cv.width = cv.height = 0;
    return url;
  }

  HP.editor = {
    drawStyle: { color: '#d62828', width: 0.05, dash: false },
    init: init,
    on: function (fn) { listeners.push(fn); },
    render: render,
    applySettings: applySettings,
    fit: fit,
    zoomBy: function (f) { setScale(scale * f); },
    getScale: function () { return scale; },
    toWorld: function (clientX, clientY) {
      var r = stage.container().getBoundingClientRect();
      return toWorld({ x: clientX - r.left, y: clientY - r.top });
    },
    isOverStage: function (clientX, clientY) {
      var r = stage.container().getBoundingClientRect();
      return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
    },
    select: select,
    selected: selected,
    selectedId: function () { return selectedId; },
    selection: selItems,
    // Umriss (Meter) einer Liste von Element-IDs
    boundsOf: function (ids) {
      var rs = ids.filter(function (id) { return nodes[id]; }).map(function (id) { return worldRect(nodes[id]); });
      return rs.length ? unionRect(rs) : null;
    },
    isMulti: isMulti,
    setSelection: setSelection,
    toggleSelect: toggleSelect,
    selectAll: selectAll,
    alignSelected: alignSelected,
    distributeSelected: distributeSelected,
    selectionTemplate: selectionTemplate,
    insertTemplate: insertTemplate,
    setMultiMode: setMultiMode,
    multiMode: function () { return multiMode; },
    tool: function () { return tool; },
    setTool: setTool,
    cancelDraft: cancelDraft,
    update: update,
    insertEquipment: insertEquipment,
    insertCenterCircle: insertCenterCircle,
    removeSelected: removeSelected,
    duplicateSelected: duplicateSelected,
    rotateSelected: rotateSelected,
    nudge: nudge,
    order: order,
    toggleLock: toggleLock,
    resetSize: resetSize,
    ungroup: ungroup,
    setNoRotationSnap: setNoRotationSnap,
    setSpace: setSpace,
    exportPNG: exportPNG,
    exportCanvas: exportCanvas,
    exportAspect: exportAspect,
    stage: function () { return stage; }
  };
})();
