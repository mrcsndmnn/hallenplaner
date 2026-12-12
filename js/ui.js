// Hallenplaner – Werkzeugleiste, Gerätepalette, Eigenschaften-Panel, Tastenkürzel
(function () {
  var C = HP.config, S = HP.state, E = HP.editor;
  var $ = function (s) { return document.querySelector(s); };
  var icons = {};

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function fmt(v, d) { return (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toString().replace('.', ','); }
  function num(s) { var v = parseFloat(String(s).replace(',', '.')); return isNaN(v) ? null : v; }

  // ---------------------------------------------------------------- Gerätesymbole
  function renderIcons() {
    var box = document.createElement('div');
    box.style.cssText = 'position:absolute;left:-9999px;top:0;width:128px;height:88px';
    document.body.appendChild(box);
    var st = new Konva.Stage({ container: box, width: 128, height: 88 });
    var layer = new Konva.Layer();
    st.add(layer);
    HP.equipment.list.forEach(function (d) {
      layer.destroyChildren();
      var s = Math.min(112 / d.w, 72 / d.h, 160);
      var g = new Konva.Group({ x: 64, y: 44, scaleX: s, scaleY: s });
      HP.equipment.drawInto(g, { kind: d.id, w: d.w, h: d.h, color: d.color, parts: d.parts });
      layer.add(g);
      layer.draw();
      icons[d.id] = st.toDataURL({ pixelRatio: 1 });
    });
    st.destroy();
    box.remove();
  }

  // Symbolstil der Palette: '3d' (Standard, wenn WebGL vorhanden) oder '2d'
  var iconStyle = '3d', icons2d = null, icons3d = null;
  try { iconStyle = localStorage.getItem('hallenplaner.icons') || '3d'; } catch (e) { /* */ }
  function currentIcons() {
    if (iconStyle === '3d') {
      if (icons3d === null) {
        icons3d = (HP.view3d && HP.view3d.renderIcons) ? HP.view3d.renderIcons(HP.equipment.list, 192, 132) : null;
        if (!icons3d) icons3d = false;
      }
      if (icons3d) return icons3d;
    }
    return icons2d;
  }

  function buildPalette() {
    icons2d = icons2d || Object.assign({}, icons);
    var cur = currentIcons();
    icons = Object.assign({}, icons2d, cur || {});
    var has3d = icons3d !== false;
    var html = '<div class="field-row">Symbole<div class="seg" id="icon-style">' +
      '<button data-style="2d" aria-pressed="' + (iconStyle !== '3d' || !has3d) + '">2D</button>' +
      '<button data-style="3d" aria-pressed="' + (iconStyle === '3d' && has3d) + '"' + (has3d ? '' : ' disabled') + '>3D</button></div></div>';
    ['gross', 'klein'].forEach(function (cat) {
      html += '<h2>' + HP.equipment.groups[cat] + '</h2><div class="equip-grid">';
      HP.equipment.list.filter(function (d) { return d.cat === cat; }).forEach(function (d) {
        var size = d.round ? 'Ø ' + fmt(d.w, 2) + ' m' : fmt(d.w, 2) + ' × ' + fmt(d.h, 2) + ' m';
        html += '<button class="equip" data-kind="' + d.id + '" title="' + esc(d.name) + ' einfügen"><img src="' + icons[d.id] + '" alt=""><span>' + esc(d.name) + '</span><small>' + size + '</small></button>';
      });
      html += '</div>';
    });
    $('#equip-palette').innerHTML = html;
    $('#icon-style').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || b.disabled || b.dataset.style === iconStyle) return;
      iconStyle = b.dataset.style;
      try { localStorage.setItem('hallenplaner.icons', iconStyle); } catch (x) { /* */ }
      buildPalette();
    });

    // Antippen = einfügen in der Mitte, Ziehen auf die Halle = dort einfügen
    var ghost = $('#drag-ghost'), gimg = ghost.querySelector('img');
    Array.prototype.forEach.call(document.querySelectorAll('.equip'), function (btn) {
      var start = null, dragging = false;
      btn.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        start = { x: e.clientX, y: e.clientY, id: e.pointerId };
        dragging = false;
      });
      btn.addEventListener('pointermove', function (e) {
        if (!start || e.pointerId !== start.id) return;
        var dx = e.clientX - start.x, dy = e.clientY - start.y;
        if (!dragging && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
          dragging = true;
          try { btn.setPointerCapture(e.pointerId); } catch (x) { /* */ }
          gimg.src = icons[btn.dataset.kind];
          ghost.hidden = false;
        }
        if (dragging) { ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; }
      });
      function end(e) {
        if (!start || e.pointerId !== start.id) return;
        var kind = btn.dataset.kind;
        if (dragging) {
          ghost.hidden = true;
          if (e.type === 'pointerup' && E.isOverStage(e.clientX, e.clientY)) E.insertEquipment(kind, E.toWorld(e.clientX, e.clientY));
        } else if (e.type === 'pointerup') {
          E.insertEquipment(kind);
        }
        start = null; dragging = false;
      }
      btn.addEventListener('pointerup', end);
      btn.addEventListener('pointercancel', end);
      btn.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); E.insertEquipment(btn.dataset.kind); } });
    });
  }

  // ---------------------------------------------------------------- Sportarten
  function buildSportToggles() {
    var st = S.doc.settings, html = '';
    HP.fields.sports.forEach(function (sp) {
      html += '<button class="chip" data-sport="' + sp + '" aria-pressed="' + (st.sports[sp] !== false) + '"><span class="dot" style="background:' + C.sportColors[sp] + '"></span>' + C.sportNames[sp] + '</button>';
    });
    html += '<button class="chip" data-sport="dividers" aria-pressed="' + !!st.dividers + '"><span class="dot" style="background:' + C.dividerColor + '"></span>Hallenteilung</button>';
    $('#sport-toggles').innerHTML = html;
  }

  // ---------------------------------------------------------------- Eigenschaften
  function swatches(current, key) {
    var h = '<div class="swatches">';
    C.palette.forEach(function (c) {
      h += '<button class="sw' + (String(current).toLowerCase() === c ? ' on' : '') + '" data-color="' + c + '" data-key="' + key + '" style="background:' + c + '" aria-label="Farbe ' + c + '"></button>';
    });
    h += '<label class="sw-free" title="Freie Farbe"><input type="color" data-key="' + key + '" value="' + esc(current || '#000000') + '" style="opacity:0;width:100%;height:100%;cursor:pointer" aria-label="Freie Farbe"></label></div>';
    return h;
  }
  function strokeControls(width, dash) {
    return '<div class="row2"><label class="field-row">Linienbreite (cm)<input type="number" data-key="width" min="1" max="100" step="1" value="' + Math.round(width * 100) + '"></label>' +
      '<div class="field-row">Strichart<div class="seg"><button data-dash="0" aria-pressed="' + !dash + '">───</button><button data-dash="1" aria-pressed="' + !!dash + '">- - -</button></div></div></div>';
  }

  var TYPE_NAMES = { line: 'Linie', rect: 'Rechteck', circle: 'Kreis', arc: 'Bogen' };

  function buildProps() {
    var p = $('#props'), it = E.selected(), h = '';
    var focusKey = document.activeElement && p.contains(document.activeElement) ? document.activeElement.getAttribute('data-key') : null;
    if (!it) {
      var ds = E.drawStyle;
      h += '<h2>Eigenschaften</h2><p class="hint">Nichts ausgewählt. Linie, Gerät oder Feld antippen, um es zu bearbeiten.</p>';
      h += '<h2>Neue Linien und Formen</h2>' + swatches(ds.color, 'draw-color') +
        '<div class="row2" style="margin-top:8px"><label class="field-row">Linienbreite (cm)<input type="number" data-key="draw-width" min="1" max="100" step="1" value="' + Math.round(ds.width * 100) + '"></label>' +
        '<div class="field-row">Strichart<div class="seg"><button data-drawdash="0" aria-pressed="' + !ds.dash + '">───</button><button data-drawdash="1" aria-pressed="' + !!ds.dash + '">- - -</button></div></div></div>';
      h += '<h2>Bedienung</h2><p class="hint">Ansicht verschieben: freie Fläche ziehen, Leertaste + Ziehen oder mittlere Maustaste. Zwei Finger am Tablet.<br>' +
        'Zoomen: Mausrad oder Zwei-Finger-Pinch.<br>Feinverschieben: Pfeiltasten (mit Umschalt 1 m).<br>Alt beim Drehen: ohne 15°-Raster.</p>';
      p.innerHTML = h;
      restoreFocus(focusKey);
      return;
    }
    var name;
    if (it.type === 'equip') name = (HP.equipment.get(it.kind) || {}).name || 'Gerät';
    else if (it.type === 'field') name = it.sport === 'center' ? 'Mittelkreis' : C.sportNames[it.sport] + 'feld';
    else name = TYPE_NAMES[it.type] + (it.sport ? ' (' + C.sportNames[it.sport] + ')' : '');
    h += '<div class="item-name">' + esc(name) + (it.locked ? ' 🔒' : '') + '</div>';

    h += '<h2>Farbe</h2>' + swatches(it.color, 'color');

    if (it.type === 'equip') {
      h += '<h2>Beschriftung</h2><label class="field-row">Text (z. B. „Station 3“)<input type="text" data-key="label" value="' + esc(it.label || '') + '"></label>';
      h += '<div class="row2"><label class="field-row">Nummer<input type="text" data-key="number" maxlength="4" value="' + esc(it.number || '') + '"></label>';
      if (it.kind === 'kasten') h += '<label class="field-row">Kastenteile<input type="number" data-key="parts" min="1" max="8" step="1" value="' + esc(it.parts || '') + '"></label>';
      h += '</div>';
      var def = HP.equipment.get(it.kind);
      h += '<h2>Größe und Lage</h2>';
      if (def && def.round) {
        h += '<div class="row2"><label class="field-row">Durchmesser (m)<input type="number" data-key="diam" min="0.05" step="0.05" value="' + fmt(it.w, 2).replace(',', '.') + '"></label>';
      } else {
        h += '<div class="row2"><label class="field-row">Länge (m)<input type="number" data-key="w" min="0.05" step="0.05" value="' + String(Math.round(it.w * 100) / 100) + '"></label>' +
          '<label class="field-row">Breite (m)<input type="number" data-key="h" min="0.05" step="0.05" value="' + String(Math.round(it.h * 100) / 100) + '"></label></div><div class="row2">';
      }
      h += '<label class="field-row">Drehung (°)<input type="number" data-key="rotation" step="15" value="' + Math.round(it.rotation || 0) + '"></label>';
      if (it.kind !== 'kasten') {
        var hv = typeof it.height === 'number' ? it.height : def.height;
        h += '<label class="field-row">Höhe 3D (m)<input type="number" data-key="height" min="0.01" max="7" step="0.05" value="' + String(Math.round(hv * 100) / 100) + '"></label>';
      }
      h += '</div>';
      var stk = HP.equipment.stack(S.doc.items)[it.id];
      if (stk && stk.under) {
        var u = S.find(stk.under), un = u ? (HP.equipment.get(u.kind) || {}).name : '';
        h += '<p class="hint">Liegt in 3D auf: <b>' + esc(un) + '</b> (Unterkante ' + fmt(stk.base, 2) + ' m). „Nach hinten“ legt es darunter.</p>';
      }
      h += '<button class="act wide" data-act="resetSize"' + (it.locked ? ' disabled' : '') + '>Originalmaß (' + fmt(def.w, 2) + (def.round ? ' m Ø' : ' × ' + fmt(def.h, 2) + ' m') + ')</button>';
    } else if (it.type === 'field') {
      h += '<label class="field-row" style="margin-top:8px">Linienbreite (cm)<input type="number" data-key="width" min="1" max="50" step="1" value="' + Math.round((it.width || C.lineWidth) * 100) + '"></label>';
      if (it.sport === 'center') {
        h += '<div class="row2"><label class="field-row">Radius (m)<input type="number" data-key="r" min="0.1" max="13" step="0.1" value="' + String(Math.round((it.r || C.centerCircle.r) * 100) / 100) + '"></label>' +
          '<div class="field-row">Durchmesser<span style="padding:12px 0;color:var(--text)">' + fmt(2 * (it.r || C.centerCircle.r), 2) + ' m</span></div></div>';
        h += '<button class="act wide" data-act="centerHall">In die Hallenmitte setzen</button>';
      } else {
        h += '<p class="hint">Das Feld lässt sich als Ganzes verschieben und in 90°-Schritten drehen. „Gruppe auflösen“ macht jede Linie einzeln bearbeitbar.</p>';
      }
    } else {
      h += '<div style="margin-top:8px">' + strokeControls(it.width, it.dash) + '</div>';
      if (it.type === 'rect') {
        h += '<div class="row2"><label class="field-row">Länge (m)<input type="number" data-key="w" min="0.05" step="0.1" value="' + String(Math.round(it.w * 100) / 100) + '"></label>' +
          '<label class="field-row">Breite (m)<input type="number" data-key="h" min="0.05" step="0.1" value="' + String(Math.round(it.h * 100) / 100) + '"></label></div>';
      } else if (it.type === 'circle') {
        h += '<label class="field-row">Radius (m)<input type="number" data-key="r" min="0.05" step="0.1" value="' + String(Math.round(it.r * 100) / 100) + '"></label>';
      } else if (it.type === 'line') {
        h += '<p class="hint">Länge: ' + fmt(Math.hypot(it.x2 - it.x1, it.y2 - it.y1), 2) + ' m · Endpunkte ziehen zum Ändern.</p>';
      }
    }

    var lk = it.locked ? ' disabled' : '';
    h += '<div class="actions">';
    if (it.type !== 'circle') h += '<button class="act" data-act="rotate"' + lk + '>⟳ 90° drehen</button>';
    h += '<button class="act" data-act="duplicate">⧉ Duplizieren</button>';
    h += '<button class="act" data-act="front">⬆ Nach vorne</button>';
    h += '<button class="act" data-act="back">⬇ Nach hinten</button>';
    h += '<button class="act" data-act="lock">' + (it.locked ? '🔓 Entsperren' : '🔒 Sperren') + '</button>';
    if (it.type === 'field') h += '<button class="act" data-act="ungroup"' + lk + '>Gruppe auflösen</button>';
    h += '<button class="act danger" data-act="delete"' + lk + '>🗑 Löschen</button>';
    h += '</div>';
    p.innerHTML = h;
    restoreFocus(focusKey);
  }

  function restoreFocus(key) {
    if (!key) return;
    var el = $('#props [data-key="' + key + '"]');
    if (el && el.type !== 'color') el.focus();
  }

  function onPropsInput(e) {
    var el = e.target, key = el.getAttribute('data-key');
    if (!key) return;
    var it = E.selected();
    if (key === 'draw-width') { var dw = num(el.value); if (dw) E.drawStyle.width = Math.max(0.01, dw / 100); return; }
    if (key === 'draw-color') { E.drawStyle.color = el.value; buildProps(); return; }
    if (!it) return;
    if (key === 'color') { E.update({ color: el.value }); return; }
    if (key === 'label' || key === 'number') { E.update(key === 'label' ? { label: el.value } : { number: el.value }); return; }
    var v = num(el.value);
    if (v === null) return;
    if (key === 'width') E.update({ width: Math.max(0.01, v / 100) });
    else if (key === 'w' || key === 'h' || key === 'r') { var o = {}; o[key] = Math.max(0.05, v); E.update(o); }
    else if (key === 'diam') E.update({ w: Math.max(0.05, v), h: Math.max(0.05, v) });
    else if (key === 'rotation') E.update({ rotation: ((v % 360) + 360) % 360 });
    else if (key === 'height') E.update({ height: Math.max(0.01, Math.min(7, v)) });
    else if (key === 'parts') E.update({ parts: Math.max(1, Math.min(8, Math.round(v))) });
  }

  function bindProps() {
    var p = $('#props');
    p.addEventListener('change', onPropsInput);
    p.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur(); });
    p.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.color) {
        if (b.dataset.key === 'draw-color') { E.drawStyle.color = b.dataset.color; buildProps(); }
        else E.update({ color: b.dataset.color });
        return;
      }
      if (b.dataset.dash !== undefined) { E.update({ dash: b.dataset.dash === '1' }); return; }
      if (b.dataset.drawdash !== undefined) { E.drawStyle.dash = b.dataset.drawdash === '1'; buildProps(); return; }
      var a = b.dataset.act;
      if (a === 'rotate') E.rotateSelected(90);
      else if (a === 'duplicate') E.duplicateSelected();
      else if (a === 'front') E.order('front');
      else if (a === 'back') E.order('back');
      else if (a === 'lock') E.toggleLock();
      else if (a === 'ungroup') E.ungroup();
      else if (a === 'delete') E.removeSelected();
      else if (a === 'resetSize') E.resetSize();
      else if (a === 'centerHall') E.update({ x: C.hall.length / 2, y: C.hall.width / 2 });
    });
  }

  // ---------------------------------------------------------------- Werkzeugleiste
  function refreshToolbar() {
    var st = S.doc.settings, it = E.selected();
    $('#btn-undo').disabled = !S.canUndo();
    $('#btn-redo').disabled = !S.canRedo();
    $('#btn-dup').disabled = !it;
    $('#btn-del').disabled = !it || !!it.locked;
    $('#btn-rot').disabled = !it || !!it.locked || it.type === 'circle';
    $('#tg-grid').setAttribute('aria-pressed', !!st.grid);
    $('#tg-snap').setAttribute('aria-pressed', !!st.snap);
    $('#tg-rot').setAttribute('aria-pressed', !!st.rotationSnap);
    $('#tg-lock').setAttribute('aria-pressed', !!st.lockLines);
    Array.prototype.forEach.call(document.querySelectorAll('.tool'), function (b) { b.classList.toggle('active', b.dataset.tool === E.tool()); });
    $('#region').value = S.hallType() === 'einfach' ? 'einfach' : (st.region || 'all');
    var ht = C.hallTypes[S.hallType()] || C.hallTypes.dreifach, fm = function (v) { return String(v).replace('.', ','); };
    var badge = ht.name + ' · ' + fm(ht.length) + ' × ' + fm(ht.width) + ' m';
    if (S.hallType() === 'dreifach' && st.region && st.region !== 'all') badge += ' · Ansicht: Hallendrittel ' + st.region + ' (15 × 27 m)';
    $('#hall-badge').textContent = badge;
    var hint = $('#tool-hint'), t = E.tool();
    if (t === 'select') { hint.hidden = true; }
    else {
      hint.hidden = false;
      hint.textContent = t === 'line' ? 'Linie: Startpunkt und Endpunkt antippen (oder ziehen) · Esc bricht ab'
        : t === 'rect' ? 'Rechteck: zwei gegenüberliegende Ecken antippen (oder ziehen)'
          : 'Kreis: Mittelpunkt und einen Randpunkt antippen (oder ziehen)';
    }
  }

  function updateScaleBar() {
    var s = E.getScale(), steps = [0.5, 1, 2, 5, 10, 20], len = steps[steps.length - 1];
    for (var i = 0; i < steps.length; i++) { if (steps[i] * s >= 60) { len = steps[i]; break; } }
    $('#scalebar .bar').style.width = Math.round(len * s) + 'px';
    $('#scalebar .txt').textContent = fmt(len, 1) + ' m';
  }

  function download(url, name) {
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
  }

  function saveJSON() {
    var blob = new Blob([S.exportJSON()], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    download(url, S.fileName('json'));
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function is3D() { return HP.view3d && HP.view3d.isVisible(); }

  function dataURLtoBlob(url) {
    var parts = url.split(','), bin = atob(parts[1]), n = bin.length, arr = new Uint8Array(n);
    for (var i = 0; i < n; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: 'image/png' });
  }

  // Bild-Export: Vorschau mit echtem PNG-Download (Blob) und – wo möglich – Teilen/In Fotos sichern
  var exportState = null;
  var EXP_KEY = 'hallenplaner.export';
  var expOpts = { area: 'region', ratio: 'auto', orient: 'auto' };
  try { var savedExp = JSON.parse(localStorage.getItem(EXP_KEY) || 'null'); if (savedExp) for (var k in expOpts) if (savedExp[k]) expOpts[k] = savedExp[k]; } catch (e) { /* egal */ }

  // Ziel-Seitenverhältnis (Breite/Höhe) aus Format + Ausrichtung; null = wie Ausschnitt
  function targetRatio(base) {
    if (expOpts.ratio === 'auto') return null;
    var r = parseFloat(expOpts.ratio) || 1;
    var land = expOpts.orient === 'land' || (expOpts.orient === 'auto' && base >= 1);
    return land ? r : 1 / r;
  }

  // iPad/iPhone: Safari begrenzt den Canvas-Speicher stark – daher kleinere Bilder
  var IOS = /iP(ad|hone|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var EXPORT_LONG = IOS ? 2800 : 3900;      // 2D: lange Bildseite in px (A4 mit ca. 240 dpi)
  var EXPORT_LONG_3D = IOS ? 2048 : 3900;   // 3D

  var exportSeq = 0;
  function renderExport() {
    var three = is3D(), cv, base;
    if (three) {
      base = HP.view3d.aspect();
      cv = HP.view3d.exportCanvas(3, { ratio: targetRatio(base), longSide: EXPORT_LONG_3D });
    } else {
      base = E.exportAspect({ area: expOpts.area });
      cv = E.exportCanvas(2, { area: expOpts.area, ratio: targetRatio(base), longSide: EXPORT_LONG });
    }
    if (!cv) return false;
    var name = three ? S.fileName('png').replace('.png', '_3d.png') : S.fileName('png');
    var seq = ++exportSeq, w = cv.width, h = cv.height;
    var nameEl = document.getElementById('export-name');
    nameEl.textContent = name + ' · wird erstellt …';
    setExportBusy(true);
    var done = function (blob) {
      cv.width = cv.height = 0;            // Canvas-Speicher sofort freigeben
      if (seq !== exportSeq) return;       // inzwischen neu angefordert
      if (!blob) { nameEl.textContent = 'Bild konnte nicht erstellt werden.'; return; }
      if (exportState && exportState.obj) URL.revokeObjectURL(exportState.obj);
      exportState = { blob: blob, name: name, obj: URL.createObjectURL(blob) };
      document.getElementById('export-img').src = exportState.obj;
      nameEl.textContent = name + ' · ' + w + ' × ' + h + ' px (' + (w >= h ? 'Querformat' : 'Hochformat') + ')';
      var canShare = false;
      try {
        var f = new File([blob], name, { type: 'image/png' });
        canShare = !!(navigator.canShare && navigator.share && navigator.canShare({ files: [f] }));
        exportState.file = f;
      } catch (e) { canShare = false; }
      document.getElementById('export-share').hidden = !canShare;
      setExportBusy(false);
    };
    if (cv.toBlob) cv.toBlob(done, 'image/png');
    else done(dataURLtoBlob(cv.toDataURL('image/png')));
    return true;
  }

  function setExportBusy(b) {
    document.getElementById('export-download').disabled = b;
    document.getElementById('export-share').disabled = b;
  }

  function syncExportControls() {
    document.getElementById('exp-area').value = expOpts.area;
    document.getElementById('exp-ratio').value = expOpts.ratio;
    document.getElementById('exp-area-wrap').hidden = is3D();
    var fixed = expOpts.ratio !== 'auto' && expOpts.ratio !== '1';
    Array.prototype.forEach.call(document.querySelectorAll('#exp-orient button'), function (b) {
      b.classList.toggle('on', b.dataset.o === expOpts.orient);
      b.disabled = !fixed;
    });
  }

  function exportPNG() {
    syncExportControls();
    if (!renderExport()) return;
    document.getElementById('export-dlg').hidden = false;
    document.getElementById('export-download').focus();
  }

  function setExportOpt(key, val) {
    expOpts[key] = val;
    try { localStorage.setItem(EXP_KEY, JSON.stringify(expOpts)); } catch (e) { /* egal */ }
    syncExportControls();
    renderExport();
  }
  function closeExport() { $('#export-dlg').hidden = true; }

  function bindExport() {
    $('#export-download').addEventListener('click', function () {
      if (!exportState) return;
      if (window.navigator.msSaveOrOpenBlob) { window.navigator.msSaveOrOpenBlob(exportState.blob, exportState.name); return; }
      download(exportState.obj, exportState.name);
    });
    $('#export-share').addEventListener('click', function () {
      if (!exportState || !exportState.file) return;
      navigator.share({ files: [exportState.file], title: exportState.name }).catch(function () { /* abgebrochen */ });
    });
    document.getElementById('exp-area').addEventListener('change', function () { setExportOpt('area', this.value); });
    document.getElementById('exp-ratio').addEventListener('change', function () { setExportOpt('ratio', this.value); });
    Array.prototype.forEach.call(document.querySelectorAll('#exp-orient button'), function (b) {
      b.addEventListener('click', function () { setExportOpt('orient', b.dataset.o); });
    });
    $('#export-close').addEventListener('click', closeExport);
    $('#export-dlg').addEventListener('click', function (e) { if (e.target.id === 'export-dlg') closeExport(); });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#export-dlg').hidden) closeExport(); });
  }

  function printView() {
    var url = is3D() ? HP.view3d.exportPNG(2, { longSide: Math.min(2600, EXPORT_LONG_3D) }) : E.exportPNG(2, { title: '', longSide: Math.min(2600, EXPORT_LONG) });
    $('#print-title').textContent = S.doc.title || 'Hallenaufbau';
    var img = $('#print-img');
    img.onload = function () { img.onload = null; window.print(); };
    img.src = url;
  }

  // ---------------------------------------------------------------- 3D
  function camHint() {
    var V = HP.view3d, t = '';
    if (V.isPicking()) t = 'Schülerblick: Tippe auf den Hallenboden, wo die Person steht.';
    else if (V.mode() === 'eye') t = 'Schülerblick (Augenhöhe 1,40 m): Ziehen zum Umschauen · Zoom ändert den Blickwinkel · „Schräg“ zurück zur Übersicht';
    else t = 'Ziehen: drehen · Zwei Finger, rechte Maustaste oder Umschalt + Ziehen: verschieben · Pinch oder Mausrad: zoomen · Gerät antippen: auswählen';
    $('#cam-hint').textContent = t;
    clearTimeout(camHint.timer);
    if (!V.isPicking()) camHint.timer = setTimeout(function () { $('#cam-hint').textContent = ''; }, 8000);
    Array.prototype.forEach.call(document.querySelectorAll('#cam-bar [data-cam="eye"]'), function (b) { b.classList.toggle('active', V.isPicking() || V.mode() === 'eye'); });
  }

  function set3D(on) {
    var V = HP.view3d;
    if (on) {
      if (!V || !V.available() || !V.show()) {
        window.alert('Die 3D-Ansicht wird von diesem Browser nicht unterstützt (WebGL fehlt).');
        on = false;
      }
    } else if (V) {
      V.hide();
    }
    if (on) E.setTool('select');
    $('#app').classList.toggle('mode-3d', on);
    $('#btn-3d').setAttribute('aria-pressed', on);
    if (on) camHint();
  }

  function bind3D() {
    $('#btn-3d').addEventListener('click', function () { set3D(!is3D()); });
    $('#cam-bar').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var c = b.dataset.cam, V = HP.view3d;
      if (c === 'eye') V.pickEye();
      else if (c === 'zin') V.zoomBy(0.8);
      else if (c === 'zout') V.zoomBy(1.25);
      else V.preset(c);
      camHint();
    });
    if (HP.view3d) HP.view3d.on(function () { camHint(); });
  }

  function bindToolbar() {
    $('#btn-palette').addEventListener('click', function () {
      $('#app').classList.toggle('palette-closed');
      $('#btn-palette').setAttribute('aria-pressed', !$('#app').classList.contains('palette-closed'));
    });
    $('#btn-new').addEventListener('click', function () {
      if (window.confirm('Neuen Aufbau beginnen? Der aktuelle Aufbau wird verworfen (vorher speichern!).')) { E.select(null); S.reset(); }
    });
    $('#btn-open').addEventListener('click', function () { $('#file-input').click(); });
    $('#file-input').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try { E.select(null); S.load(JSON.parse(r.result)); }
        catch (err) { window.alert('Die Datei konnte nicht geladen werden: ' + err.message); }
        e.target.value = '';
      };
      r.readAsText(f);
    });
    $('#btn-save').addEventListener('click', saveJSON);
    $('#btn-png').addEventListener('click', exportPNG);
    $('#btn-print').addEventListener('click', printView);
    $('#title').addEventListener('input', function (e) { S.setTitle(e.target.value); });

    Array.prototype.forEach.call(document.querySelectorAll('.tool'), function (b) {
      b.addEventListener('click', function () { E.setTool(b.dataset.tool); });
    });
    $('#btn-undo').addEventListener('click', function () { S.undo(); });
    $('#btn-redo').addEventListener('click', function () { S.redo(); });
    $('#btn-dup').addEventListener('click', function () { E.duplicateSelected(); });
    $('#btn-rot').addEventListener('click', function () { E.rotateSelected(90); });
    $('#btn-del').addEventListener('click', function () { E.removeSelected(); });
    $('#tg-grid').addEventListener('click', function () { S.setting('grid', !S.doc.settings.grid); });
    $('#tg-snap').addEventListener('click', function () { S.setting('snap', !S.doc.settings.snap); });
    $('#tg-rot').addEventListener('click', function () { S.setting('rotationSnap', !S.doc.settings.rotationSnap); });
    $('#tg-lock').addEventListener('click', function () { S.setting('lockLines', !S.doc.settings.lockLines); });
    $('#btn-zin').addEventListener('click', function () { E.zoomBy(1.25); });
    $('#btn-zout').addEventListener('click', function () { E.zoomBy(0.8); });
    $('#btn-fit').addEventListener('click', function () { E.fit(); });
    $('#region').addEventListener('change', function (e) {
      var v = e.target.value;
      E.select(null);
      if (v === 'einfach') {
        S.setHallType('einfach');
      } else {
        if (S.hallType() !== 'dreifach') S.setHallType('dreifach');
        S.setting('region', v);
      }
      E.fit();
    });
    $('#btn-center').addEventListener('click', function () { E.insertCenterCircle(); });
    $('#sport-toggles').addEventListener('click', function (e) {
      var b = e.target.closest('.chip');
      if (!b) return;
      var sp = b.dataset.sport;
      if (sp === 'dividers') S.setting('dividers', !S.doc.settings.dividers);
      else S.setSport(sp, S.doc.settings.sports[sp] === false);
    });
  }

  // ---------------------------------------------------------------- Tastatur
  function bindKeys() {
    window.addEventListener('keydown', function (e) {
      var tag = (e.target.tagName || '').toUpperCase();
      var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      var mod = e.ctrlKey || e.metaKey, k = e.key;
      if (mod && (k === 's' || k === 'S')) { e.preventDefault(); saveJSON(); return; }
      if (typing) { if (k === 'Escape') e.target.blur(); return; }
      if (mod && (k === 'z' || k === 'Z')) { e.preventDefault(); if (e.shiftKey) S.redo(); else S.undo(); return; }
      if (mod && (k === 'y' || k === 'Y')) { e.preventDefault(); S.redo(); return; }
      if (mod && (k === 'd' || k === 'D')) { e.preventDefault(); E.duplicateSelected(); return; }
      if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); E.removeSelected(); return; }
      if (k === 'Escape') { E.cancelDraft(); E.setTool('select'); E.select(null); return; }
      if (k === ' ') { e.preventDefault(); if (!e.repeat) E.setSpace(true); return; }
      if (k === 'Alt') { e.preventDefault(); E.setNoRotationSnap(true); return; }
      if (k.indexOf('Arrow') === 0 && E.selected()) {
        e.preventDefault();
        var d = e.shiftKey ? 1 : 0.1;
        E.nudge(k === 'ArrowLeft' ? -d : k === 'ArrowRight' ? d : 0, k === 'ArrowUp' ? -d : k === 'ArrowDown' ? d : 0);
        return;
      }
      if (!mod && (k === '+' || k === '=')) { E.zoomBy(1.25); return; }
      if (!mod && k === '-') { E.zoomBy(0.8); return; }
      if (!mod && k === '0') { E.fit(); return; }
    });
    window.addEventListener('keyup', function (e) {
      if (e.key === ' ') E.setSpace(false);
      if (e.key === 'Alt') E.setNoRotationSnap(false);
    });
    window.addEventListener('blur', function () { E.setSpace(false); E.setNoRotationSnap(false); });
  }

  HP.ui = {
    init: function () {
      renderIcons();
      buildPalette();
      buildSportToggles();
      bindToolbar();
      bindProps();
      bindKeys();
      bind3D();
      bindExport();
      $('#title').value = S.doc.title || '';
      if (window.matchMedia && window.matchMedia('(orientation: portrait) and (max-width: 1100px)').matches) $('#app').classList.add('palette-closed');
      $('#btn-palette').setAttribute('aria-pressed', !$('#app').classList.contains('palette-closed'));
      buildProps();
      refreshToolbar();
    },
    refresh: function () { buildProps(); refreshToolbar(); },
    refreshToolbar: refreshToolbar,
    sportToggles: buildSportToggles,
    scaleBar: updateScaleBar,
    loaded: function () { $('#title').value = S.doc.title || ''; buildSportToggles(); }
  };
})();
