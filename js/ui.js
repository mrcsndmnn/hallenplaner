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

  // ---------------------------------------------------------------- Eigene Stationen (Vorlagen)
  var TPL_KEY = 'hallenplaner.templates';
  function loadTemplates() {
    try { var a = JSON.parse(localStorage.getItem(TPL_KEY) || '[]'); return Array.isArray(a) ? a.filter(function (t) { return t && t.items && t.items.length; }) : []; }
    catch (e) { return []; }
  }
  function saveTemplates(a) {
    try { localStorage.setItem(TPL_KEY, JSON.stringify(a)); return true; } catch (e) { return false; }
  }
  // Station aus einer Datei prüfen: Name und Elemente mit Typ
  function cleanTemplate(t) {
    if (!t || typeof t !== 'object' || !Array.isArray(t.items)) return null;
    var items = t.items.filter(function (it) { return it && typeof it === 'object' && typeof it.type === 'string' && it.type !== 'field'; })
      .map(function (it) { var c = JSON.parse(JSON.stringify(it)); delete c.id; delete c.locked; return c; });
    if (!items.length) return null;
    return { id: String(t.id || ('t' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36))).slice(0, 40),
      name: String(t.name || 'Station').slice(0, 40), items: items };
  }
  function sameTemplate(a, b) { return a.name === b.name && JSON.stringify(a.items) === JSON.stringify(b.items); }
  // Stationen übernehmen: gleiche ID wird ersetzt, inhaltsgleiche werden übersprungen. Liefert { added, updated }
  function mergeTemplates(list) {
    var own = loadTemplates(), added = 0, updated = 0;
    (Array.isArray(list) ? list : []).forEach(function (raw) {
      var t = cleanTemplate(raw);
      if (!t) return;
      var i = -1;
      own.forEach(function (o, k) { if (o.id === t.id) i = k; });
      if (i >= 0) { if (!sameTemplate(own[i], t)) { own[i] = t; updated++; } return; }
      if (own.some(function (o) { return sameTemplate(o, t); })) return;
      own.push(t); added++;
    });
    if (added || updated) saveTemplates(own);
    return { added: added, updated: updated };
  }
  // Stationen aus einer Plan-Datei, die in der eigenen Palette fehlen
  function missingTemplates(list) {
    var own = loadTemplates();
    return (Array.isArray(list) ? list : []).map(cleanTemplate).filter(function (t) {
      return t && !own.some(function (o) { return o.id === t.id || sameTemplate(o, t); });
    });
  }

  // ---------------------------------------------------------------- Stundenvorlagen (Ordner stundenvorlagen/ im Repo)
  var LESSON_DIR = 'stundenvorlagen/';
  function lessonMsg(t) { $('#lesson-msg').textContent = t || ''; }
  function closeLessons() { $('#lesson-dlg').hidden = true; }
  function openLessons() {
    var list = $('#lesson-list');
    list.innerHTML = '<p class="mat-msg">Vorlagen werden geladen …</p>';
    lessonMsg('');
    $('#lesson-dlg').hidden = false;
    $('#lesson-close').focus();
    if (!/^https?:$/.test(location.protocol)) {
      list.innerHTML = '';
      lessonMsg('Stundenvorlagen gibt es nur, wenn der Planer über die Webseite (bzw. den Webserver) aufgerufen wird – nicht beim Öffnen der Datei index.html per Doppelklick.');
      return;
    }
    fetch(LESSON_DIR + 'index.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (idx) {
      var v = (idx && Array.isArray(idx.vorlagen)) ? idx.vorlagen : [];
      if (!v.length) { list.innerHTML = ''; lessonMsg('Es sind noch keine Stundenvorlagen hinterlegt.'); return; }
      list.innerHTML = v.map(function (x, i) {
        var info = [x.halle, (x.aufbauten || []).length > 1 ? 'Aufbauten: ' + x.aufbauten.join(', ') : '', x.stationen ? x.stationen + ' Stationen' : '']
          .filter(Boolean).join(' · ');
        return '<div class="lesson"><div class="lesson-txt"><b>' + esc(x.titel || x.datei) + '</b><small>' + esc(info) + '</small></div>' +
          '<button class="act primary" data-lesson="' + i + '">Öffnen</button></div>';
      }).join('');
      list.onclick = function (e) {
        var b = e.target.closest('[data-lesson]');
        if (b) openLesson(v[parseInt(b.dataset.lesson, 10)]);
      };
    }).catch(function () {
      list.innerHTML = '';
      lessonMsg('Die Liste der Stundenvorlagen konnte nicht geladen werden (offline oder Ordner fehlt).');
    });
  }
  function openLesson(x) {
    if (!x || !/^[\w.\-]+\.json$/.test(x.datei)) { lessonMsg('Ungültiger Dateiname in der Vorlagenliste.'); return; }
    if (S.dirty && S.hasContent() && !window.confirm('Der aktuelle Plan ist noch nicht als Datei gespeichert und wird durch die Vorlage ersetzt. Trotzdem öffnen?')) return;
    lessonMsg('Vorlage wird geöffnet …');
    fetch(LESSON_DIR + encodeURIComponent(x.datei), { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (data) {
      E.select(null);
      S.loadTemplate(data, x.datei);
      closeLessons();
      offerPlanTemplates(data);
    }).catch(function (err) {
      lessonMsg('Die Vorlage konnte nicht geöffnet werden: ' + err.message);
    });
  }
  function bindLessons() {
    $('#btn-lessons').addEventListener('click', openLessons);
    $('#lesson-close').addEventListener('click', closeLessons);
    $('#lesson-dlg').addEventListener('click', function (e) { if (e.target.id === 'lesson-dlg') closeLessons(); });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#lesson-dlg').hidden) closeLessons(); });
  }

  // ---------------------------------------------------------------- Profil (Datei)
  function profileMsg(t) { var m = document.getElementById('prof-msg'); if (m) m.textContent = t; }
  function saveProfile() {
    var prof = { app: 'hallenplaner-profil', version: 1, saved: new Date().toISOString(),
      equipStd: HP.equipment.allStd(), templates: loadTemplates(), prefs: { icons: iconStyle, export: expOpts } };
    var blob = new Blob([JSON.stringify(prof, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob), d = new Date();
    download(url, 'hallenplaner-profil_' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + '.json');
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    var ns = Object.keys(prof.equipStd).length, nt = prof.templates.length;
    profileMsg('Profil gesichert: ' + nt + (nt === 1 ? ' Station, ' : ' Stationen, ') + ns + (ns === 1 ? ' Standardmaß.' : ' Standardmaße.'));
  }
  function loadProfile(data) {
    if (!data || data.app !== 'hallenplaner-profil') throw new Error('Keine Profil-Datei des Hallenplaners.');
    var ns = HP.equipment.mergeStd(data.equipStd), r = mergeTemplates(data.templates), p = data.prefs || {};
    if (p.icons === '2d' || p.icons === '3d') { iconStyle = p.icons; try { localStorage.setItem('hallenplaner.icons', iconStyle); } catch (x) { /* */ } }
    if (p.export && typeof p.export === 'object') {
      Object.keys(expOpts).forEach(function (k) { if (p.export[k] !== undefined && typeof p.export[k] === typeof expOpts[k]) expOpts[k] = p.export[k]; });
      try { localStorage.setItem(EXP_KEY, JSON.stringify(expOpts)); } catch (x) { /* */ }
    }
    buildPalette();
    buildProps();
    profileMsg('Profil geladen: ' + r.added + ' neue und ' + r.updated + ' aktualisierte Stationen, ' + ns + (ns === 1 ? ' Standardmaß.' : ' Standardmaße.'));
  }
  function readProfileFile(f) {
    var rd = new FileReader();
    rd.onload = function () {
      try { loadProfile(JSON.parse(rd.result)); }
      catch (err) {
        var plan = false;
        try { var d = JSON.parse(rd.result); plan = d && d.app === 'hallenplaner'; } catch (x) { /* */ }
        profileMsg(plan ? 'Das ist ein Plan, keine Profil-Datei. Pläne bitte über „Öffnen“ laden.' : 'Die Datei konnte nicht geladen werden: ' + err.message);
      }
    };
    rd.readAsText(f);
  }
  function bindProfile() {
    $('#btn-prof-save').addEventListener('click', saveProfile);
    $('#btn-prof-load').addEventListener('click', function () { $('#prof-input').click(); });
    $('#prof-input').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (f) readProfileFile(f);
      e.target.value = '';
    });
  }
  // Nach dem Öffnen eines Plans: mitgelieferte Stationen anbieten
  function offerPlanTemplates(data) {
    var miss = missingTemplates(data && data.stations);
    if (!miss.length) return;
    var names = miss.slice(0, 6).map(function (t) { return '„' + t.name + '“'; }).join(', ') + (miss.length > 6 ? ' …' : '');
    if (window.confirm('Der Plan enthält ' + (miss.length === 1 ? 'eine eigene Station, die' : miss.length + ' eigene Stationen, die') + ' in deiner Palette fehl' + (miss.length === 1 ? 't' : 'en') + ':\n' + names + '\n\nIn „Eigene Stationen“ übernehmen?')) {
      var r = mergeTemplates(miss);
      buildPalette();
      profileMsg(r.added + (r.added === 1 ? ' Station' : ' Stationen') + ' aus dem Plan übernommen.');
    }
  }

  // Kleine SVG-Vorschau der Station
  function tplPreview(t) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    function pt(x, y) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    function corners(it, w, h) {
      var a = (it.rotation || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (k) { var dx = k[0] * w / 2, dy = k[1] * h / 2; pt(it.x + dx * c - dy * s, it.y + dx * s + dy * c); });
    }
    t.items.forEach(function (it) {
      if (it.type === 'equip' || it.type === 'rect') corners(it, it.w, it.h);
      else if (it.type === 'line') { pt(it.x1, it.y1); pt(it.x2, it.y2); }
      else if (it.type === 'circle' || it.type === 'arc') { pt(it.x - it.r, it.y - it.r); pt(it.x + it.r, it.y + it.r); }
    });
    if (!isFinite(x0)) return '';
    var size = Math.max(x1 - x0, y1 - y0, 0.5), pad = size * 0.08, sw = Math.max(size * 0.012, 0.03);
    var vb = [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad].map(function (v) { return Math.round(v * 1000) / 1000; }).join(' ');
    var out = '';
    t.items.forEach(function (it) {
      var col = esc(it.color || '#555555'), tf = 'translate(' + it.x + ' ' + it.y + ') rotate(' + (it.rotation || 0) + ')';
      if (it.type === 'equip') {
        var def = HP.equipment.get(it.kind) || {};
        if (def.round) out += '<ellipse cx="' + it.x + '" cy="' + it.y + '" rx="' + it.w / 2 + '" ry="' + it.h / 2 + '" fill="' + col + '" stroke="#374151" stroke-width="' + sw / 2 + '"/>';
        else out += '<rect x="' + (-it.w / 2) + '" y="' + (-it.h / 2) + '" width="' + it.w + '" height="' + it.h + '" rx="' + Math.min(it.w, it.h) * 0.1 + '" transform="' + tf + '" fill="' + col + '" stroke="#374151" stroke-width="' + sw / 2 + '"/>';
      } else if (it.type === 'rect') {
        out += '<rect x="' + (-it.w / 2) + '" y="' + (-it.h / 2) + '" width="' + it.w + '" height="' + it.h + '" transform="' + tf + '" fill="' + (it.fill ? col : 'none') + '" fill-opacity="0.22" stroke="' + col + '" stroke-width="' + Math.max(it.width || 0.05, sw) + '"/>';
      } else if (it.type === 'circle') {
        out += '<circle cx="' + it.x + '" cy="' + it.y + '" r="' + it.r + '" fill="' + (it.fill ? col : 'none') + '" fill-opacity="0.22" stroke="' + col + '" stroke-width="' + Math.max(it.width || 0.05, sw) + '"/>';
      } else if (it.type === 'line') {
        var lw = Math.max(it.width || 0.05, sw);
        out += '<line x1="' + it.x1 + '" y1="' + it.y1 + '" x2="' + it.x2 + '" y2="' + it.y2 + '" stroke="' + col + '" stroke-width="' + lw + '" stroke-linecap="round"' + (it.dash ? ' stroke-dasharray="' + lw * 3 + ' ' + lw * 3 + '"' : '') + '/>';
        var heads = it.arrow === 'both' ? [[it.x1, it.y1, it.x2, it.y2], [it.x2, it.y2, it.x1, it.y1]] : it.arrow ? [[it.x1, it.y1, it.x2, it.y2]] : [];
        heads.forEach(function (q) {
          var dx = q[2] - q[0], dy = q[3] - q[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, al = Math.max(0.35, lw * 7);
          out += '<polygon points="' + [q[2], q[3], q[2] - ux * al - uy * al * 0.4, q[3] - uy * al + ux * al * 0.4, q[2] - ux * al + uy * al * 0.4, q[3] - uy * al - ux * al * 0.4].join(' ') + '" fill="' + col + '"/>';
        });
      }
    });
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" width="144" height="100" preserveAspectRatio="xMidYMid meet">' + out + '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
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
        var sd = HP.equipment.std(d.id);
        var size = (d.round ? 'Ø ' + fmt(sd.w, 2) + ' m' : fmt(sd.w, 2) + ' × ' + fmt(sd.h, 2) + ' m') + (sd.custom ? ' ★' : '');
        html += '<button class="equip" data-kind="' + d.id + '" title="' + esc(d.name) + ' einfügen"><img src="' + icons[d.id] + '" alt=""><span>' + esc(d.name) + '</span><small>' + size + '</small></button>';
      });
      html += '</div>';
    });
    var tpls = loadTemplates();
    html += '<h2>Eigene Stationen</h2>';
    if (!tpls.length) {
      html += '<p class="tpl-empty">Mehrere Geräte auswählen (Schalter „Mehrfach“, Umschalt + Klick oder Rahmen ziehen) und in den Eigenschaften „Als Vorlage speichern“. Die Vorlage erscheint dann hier.</p>';
    } else {
      html += '<div class="equip-grid">';
      tpls.forEach(function (t) {
        html += '<div class="tpl-wrap"><button class="equip tpl" data-tpl="' + esc(t.id) + '" title="Station „' + esc(t.name) + '“ einfügen"><img src="' + tplPreview(t) + '" alt=""><span>' + esc(t.name) + '</span><small>' + t.items.length + ' Teile</small></button>' +
          '<button class="tpl-del" data-del="' + esc(t.id) + '" title="Vorlage löschen" aria-label="Vorlage „' + esc(t.name) + '“ löschen">×</button></div>';
      });
      html += '</div>';
    }
    $('#equip-palette').innerHTML = html;
    Array.prototype.forEach.call(document.querySelectorAll('.tpl-del'), function (b) {
      b.addEventListener('click', function () {
        var list = loadTemplates(), t = list.filter(function (x) { return x.id === b.dataset.del; })[0];
        if (!t || !window.confirm('Vorlage „' + t.name + '“ löschen?')) return;
        saveTemplates(list.filter(function (x) { return x !== t; }));
        buildPalette();
      });
    });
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
          gimg.src = btn.querySelector('img').src;
          ghost.hidden = false;
        }
        if (dragging) { ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; }
      });
      function insert(at) {
        if (btn.dataset.tpl) {
          var t = loadTemplates().filter(function (x) { return x.id === btn.dataset.tpl; })[0];
          if (t) E.insertTemplate(t.items, at);
        } else E.insertEquipment(btn.dataset.kind, at);
      }
      function end(e) {
        if (!start || e.pointerId !== start.id) return;
        if (dragging) {
          ghost.hidden = true;
          if (e.type === 'pointerup' && E.isOverStage(e.clientX, e.clientY)) insert(E.toWorld(e.clientX, e.clientY));
        } else if (e.type === 'pointerup') {
          insert();
        }
        start = null; dragging = false;
      }
      btn.addEventListener('pointerup', end);
      btn.addEventListener('pointercancel', end);
      btn.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); insert(); } });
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

  function buildMultiProps(p, list) {
    var counts = {}, order = ['Geräte', 'Spielfelder', 'Linien', 'Pfeile', 'Formen'];
    list.forEach(function (x) {
      var k = x.type === 'equip' ? 'Geräte' : x.type === 'field' ? 'Spielfelder' : x.type === 'line' ? (x.arrow ? 'Pfeile' : 'Linien') : 'Formen';
      counts[k] = (counts[k] || 0) + 1;
    });
    var free = list.filter(function (x) { return !x.locked; }).length, locked = list.length - free;
    var summary = order.filter(function (k) { return counts[k]; }).map(function (k) { return counts[k] + ' ' + k; }).join(' · ');
    if (locked) summary += ' · davon ' + locked + ' gesperrt 🔒';
    var cols = list.map(function (x) { return String(x.color || '').toLowerCase(); }), same = cols.every(function (c) { return c === cols[0]; });
    var dis = free < 2 ? ' disabled' : '', dis3 = free < 3 ? ' disabled' : '', dis1 = free < 1 ? ' disabled' : '';
    var h = '<div class="item-name">' + list.length + ' Elemente ausgewählt</div><p class="hint">' + esc(summary) + '</p>';
    h += '<h2>Farbe (alle)</h2>' + swatches(same ? cols[0] : '', 'color');
    h += '<h2>Ausrichten</h2><div class="align-grid">' +
      '<button class="act" data-align="left"' + dis + ' title="Linke Kanten bündig">⇤ Links</button>' +
      '<button class="act" data-align="hcenter"' + dis + ' title="Waagrecht mittig">↔ Mitte</button>' +
      '<button class="act" data-align="right"' + dis + ' title="Rechte Kanten bündig">Rechts ⇥</button>' +
      '<button class="act" data-align="top"' + dis + ' title="Obere Kanten bündig">⤒ Oben</button>' +
      '<button class="act" data-align="vmiddle"' + dis + ' title="Senkrecht mittig">↕ Mitte</button>' +
      '<button class="act" data-align="bottom"' + dis + ' title="Untere Kanten bündig">⤓ Unten</button></div>' +
      '<div class="align-grid two"><button class="act" data-dist="h"' + dis3 + ' title="Gleiche Abstände von links nach rechts (ab 3 Elementen)">⇹ Waagrecht verteilen</button>' +
      '<button class="act" data-dist="v"' + dis3 + ' title="Gleiche Abstände von oben nach unten (ab 3 Elementen)">⇳ Senkrecht verteilen</button></div>';
    h += '<h2>Gemeinsam</h2><div class="actions">' +
      '<button class="act" data-act="rotL15"' + dis1 + '>⟲ 15° drehen</button>' +
      '<button class="act" data-act="rotR15"' + dis1 + '>⟳ 15° drehen</button>' +
      '<button class="act" data-act="rotate"' + dis1 + '>⟳ 90° drehen</button>' +
      '<button class="act" data-act="duplicate">⧉ Duplizieren</button>' +
      '<button class="act" data-act="lock">' + (free ? '🔒 Sperren' : '🔓 Entsperren') + '</button>' +
      '<button class="act" data-act="deselect">✕ Auswahl aufheben</button>' +
      '<button class="act danger wide" data-act="delete"' + dis1 + '>🗑 Löschen</button></div>';
    var n = loadTemplates().length + 1;
    h += '<h2>Als Station speichern</h2><label class="field-row">Name der Vorlage<input type="text" id="tpl-name" maxlength="40" value="Station ' + n + '"></label>' +
      '<button class="act wide" data-act="saveTpl" style="width:100%">★ Als Vorlage speichern</button><p class="hint" id="tpl-msg"></p>';
    h += '<p class="hint">Gemeinsam verschieben: eines der markierten Elemente ziehen. Pfeiltasten verschieben alle. Element ohne Ziehen antippen = nur dieses auswählen.</p>';
    p.innerHTML = h;
  }

  function buildProps() {
    var p = $('#props'), it = E.selected(), h = '';
    var focusKey = document.activeElement && p.contains(document.activeElement) ? document.activeElement.getAttribute('data-key') : null;
    if (E.isMulti()) {
      if (document.activeElement && document.activeElement.id === 'tpl-name') return;
      buildMultiProps(p, E.selection());
      restoreFocus(focusKey);
      return;
    }
    if (!it) {
      var ds = E.drawStyle;
      h += '<h2>Eigenschaften</h2><p class="hint">Nichts ausgewählt. Linie, Gerät oder Feld antippen, um es zu bearbeiten.</p>';
      h += '<h2>Neue Linien und Formen</h2>' + swatches(ds.color, 'draw-color') +
        '<div class="row2" style="margin-top:8px"><label class="field-row">Linienbreite (cm)<input type="number" data-key="draw-width" min="1" max="100" step="1" value="' + Math.round(ds.width * 100) + '"></label>' +
        '<div class="field-row">Strichart<div class="seg"><button data-drawdash="0" aria-pressed="' + !ds.dash + '">───</button><button data-drawdash="1" aria-pressed="' + !!ds.dash + '">- - -</button></div></div></div>';
      h += '<h2>Bedienung</h2><p class="hint">Ansicht verschieben: freie Fläche ziehen, Leertaste + Ziehen oder mittlere Maustaste. Zwei Finger am Tablet.<br>' +
        'Zoomen: Mausrad oder Zwei-Finger-Pinch.<br>Feinverschieben: Pfeiltasten (mit Umschalt 1 m).<br>Alt beim Drehen: ohne 15°-Raster.<br>' +
        'Mehrere auswählen: Schalter „Mehrfach“ oder Umschalt + Klick, Umschalt + Ziehen auf freier Fläche = Rahmen, Strg+A = alle Geräte.<br>' +
        'Beim Ziehen eines Geräts erscheinen Hilfslinien (rosa) und die Abstände zu Wänden und Nachbargeräten.</p>';
      p.innerHTML = h;
      restoreFocus(focusKey);
      return;
    }
    var name;
    if (it.type === 'equip') name = (HP.equipment.get(it.kind) || {}).name || 'Unbekanntes Gerät (' + it.kind + ')';
    else if (it.type === 'field') name = it.sport === 'center' ? 'Mittelkreis' : C.sportNames[it.sport] + 'feld';
    else if (it.type === 'line' && it.arrow) name = 'Pfeil';
    else if ((it.type === 'rect' || it.type === 'circle') && it.fill) name = it.type === 'rect' ? 'Zone' : 'Zone (rund)';
    else name = TYPE_NAMES[it.type] + (it.sport ? ' (' + C.sportNames[it.sport] + ')' : '');
    h += '<div class="item-name">' + esc(name) + (it.locked ? ' 🔒' : '') + '</div>';

    h += '<h2>Farbe</h2>' + swatches(it.color, 'color');

    if (it.type === 'equip') {
      h += '<h2>Beschriftung</h2><label class="field-row">Text (z. B. „Station 3“)<input type="text" data-key="label" value="' + esc(it.label || '') + '"></label>';
      h += '<div class="row2"><label class="field-row">(Stations-)Nummer<input type="text" data-key="number" maxlength="4" value="' + esc(it.number || '') + '"></label>';
      if (it.kind === 'kasten') h += '<label class="field-row">Kastenteile<input type="number" data-key="parts" min="1" max="8" step="1" value="' + esc(it.parts || '') + '"></label>';
      h += '</div>';
      var def = HP.equipment.get(it.kind) || { w: it.w, h: it.h, height: 0.3, unknown: true };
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
      if (!def.unknown) {
        var sd = HP.equipment.std(it.kind), sz = function (o) { return fmt(o.w, 2) + (def.round ? ' m Ø' : ' × ' + fmt(o.h, 2) + ' m'); };
        h += '<h2>Standardmaß</h2><div class="actions std-actions">';
        h += '<button class="act" data-act="saveStd" title="Länge, Breite' + (it.kind === 'kasten' ? ', Teile' : ', Höhe') + ' dieses Geräts für alle neu eingefügten Geräte dieser Art übernehmen">★ Maße als Standard</button>';
        h += '<button class="act" data-act="resetSize"' + (it.locked ? ' disabled' : '') + '>↺ Standardmaß (' + sz(sd) + ')</button>';
        h += '</div>';
        if (sd.custom) h += '<p class="hint">Eigener Standard gespeichert. Werksmaß: ' + sz(def) + ' · <button class="linkish" data-act="clearStd">Werksmaß wiederherstellen</button></p>';
        h += '<p class="hint" id="std-msg"></p>';
      }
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
      }
      if (it.type === 'rect' || it.type === 'circle') {
        h += '<div class="field-row">Fläche<div class="seg"><button data-fill="0" aria-pressed="' + !it.fill + '">Nur Rand</button><button data-fill="1" aria-pressed="' + !!it.fill + '">▨ Gefüllt (Zone)</button></div></div>';
      }
      if (it.type === 'line') {
        var ar = it.arrow || '';
        h += '<div class="field-row">Pfeilspitze<div class="seg"><button data-arrow="" aria-pressed="' + (ar === '') + '">───</button><button data-arrow="end" aria-pressed="' + (ar === 'end') + '">──➝</button><button data-arrow="both" aria-pressed="' + (ar === 'both') + '">⟵⟶</button></div></div>';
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
    var it = E.selected() || (E.isMulti() ? {} : null);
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
      if (b.dataset.fill !== undefined) { E.update({ fill: b.dataset.fill === '1' ? true : undefined }); return; }
      if (b.dataset.arrow !== undefined) { E.update({ arrow: b.dataset.arrow || undefined }); return; }
      if (b.dataset.drawdash !== undefined) { E.drawStyle.dash = b.dataset.drawdash === '1'; buildProps(); return; }
      if (b.dataset.align) { E.alignSelected(b.dataset.align); return; }
      if (b.dataset.dist) { E.distributeSelected(b.dataset.dist); return; }
      var a = b.dataset.act;
      if (a === 'rotL15') { E.rotateSelected(-15); return; }
      if (a === 'rotR15') { E.rotateSelected(15); return; }
      if (a === 'deselect') { E.select(null); return; }
      if (a === 'saveTpl') {
        var tpl = E.selectionTemplate(), msg = document.getElementById('tpl-msg');
        if (!tpl) { msg.textContent = 'Spielfelder lassen sich nicht als Vorlage speichern.'; return; }
        var nm = ($('#tpl-name').value || '').trim() || 'Station';
        var list = loadTemplates();
        list.push({ id: 't' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), name: nm, items: tpl.items });
        if (!saveTemplates(list)) { msg.textContent = 'Speichern nicht möglich (Browser-Speicher voll oder gesperrt).'; return; }
        buildPalette();
        msg.textContent = '„' + nm + '“ gespeichert – zu finden in der Palette unter „Eigene Stationen“.';
        return;
      }
      if (a === 'rotate') E.rotateSelected(90);
      else if (a === 'duplicate') E.duplicateSelected();
      else if (a === 'front') E.order('front');
      else if (a === 'back') E.order('back');
      else if (a === 'lock') E.toggleLock();
      else if (a === 'ungroup') E.ungroup();
      else if (a === 'delete') E.removeSelected();
      else if (a === 'resetSize') E.resetSize();
      else if (a === 'saveStd' || a === 'clearStd') {
        var cur = E.selected();
        if (!cur || cur.type !== 'equip') return;
        if (a === 'saveStd') {
          HP.equipment.setStd(cur.kind, { w: cur.w, h: cur.h, height: typeof cur.height === 'number' ? cur.height : undefined, parts: cur.kind === 'kasten' ? (parseInt(cur.parts, 10) || undefined) : undefined });
        } else HP.equipment.clearStd(cur.kind);
        buildPalette();
        buildProps();
        var m = document.getElementById('std-msg');
        if (m) m.textContent = a === 'saveStd' ? 'Gespeichert: Neue „' + (HP.equipment.get(cur.kind) || {}).name + '“ werden mit diesen Maßen eingefügt.' : 'Werksmaß ist wieder Standard.';
      }
      else if (a === 'centerHall') E.update({ x: C.hall.length / 2, y: C.hall.width / 2 });
    });
  }

  // ---------------------------------------------------------------- Aufbauten
  function buildSetups() {
    var bar = $('#setup-bar'), h = '';
    S.doc.setups.forEach(function (st, i) {
      var on = i === S.doc.active;
      h += '<button role="tab" data-si="' + i + '" aria-selected="' + on + '" title="' + (on ? 'Aufbau bearbeiten: umbenennen, duplizieren, löschen' : 'Zu „' + esc(st.name) + '“ wechseln') + '">' + esc(st.name) + (on ? ' ▾' : '') + '</button>';
    });
    h += '<button class="sb-add" data-si="add" title="Neuer Aufbau (z. B. Aufwärmen, Hauptteil, Abbau) – übernimmt die Spielfelder">＋</button>';
    bar.innerHTML = h;
    var act = bar.querySelector('[aria-selected="true"]');
    if (act && act.scrollIntoView) { try { act.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* */ } }
    closeSetupMenu();
  }
  function closeSetupMenu() { $('#setup-menu').hidden = true; }
  function openSetupMenu(btn) {
    var m = $('#setup-menu'), wrap = $('#stage-wrap').getBoundingClientRect(), r = btn.getBoundingClientRect();
    var n = S.doc.setups.length, i = S.doc.active;
    m.querySelector('[data-sm="left"]').disabled = i === 0;
    m.querySelector('[data-sm="right"]').disabled = i === n - 1;
    m.querySelector('[data-sm="delete"]').disabled = n < 2;
    m.style.left = Math.max(4, Math.min(r.left - wrap.left, wrap.width - 200)) + 'px';
    m.style.top = (r.bottom - wrap.top + 6) + 'px';
    m.hidden = false;
  }
  function bindSetups() {
    $('#setup-bar').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var v = b.dataset.si;
      if (v === 'add') { S.addSetup(false); return; }
      var i = parseInt(v, 10);
      if (i === S.doc.active) { if ($('#setup-menu').hidden) openSetupMenu(b); else closeSetupMenu(); }
      else S.setActive(i);
    });
    $('#setup-menu').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b || b.disabled) return;
      var a = b.dataset.sm;
      closeSetupMenu();
      if (a === 'rename') {
        var nm = window.prompt('Name des Aufbaus (z. B. Aufwärmen, Hauptteil, Abbau):', S.setupName());
        if (nm !== null) S.renameSetup(nm);
      } else if (a === 'copy') S.addSetup(true);
      else if (a === 'left') S.moveSetup(-1);
      else if (a === 'right') S.moveSetup(1);
      else if (a === 'delete') {
        if (window.confirm('Aufbau „' + S.setupName() + '“ löschen? (Rückgängig möglich)')) S.removeSetup();
      }
    });
    document.addEventListener('pointerdown', function (e) {
      if ($('#setup-menu').hidden) return;
      if (!e.target.closest('#setup-menu') && !e.target.closest('#setup-bar')) closeSetupMenu();
    });
  }

  // Markierung „nicht als Datei gespeichert“ und Warnung beim Schließen
  function dirtyMark() {
    var d = S.dirty && S.hasContent(), b = $('#btn-save');
    b.classList.toggle('dirty', d);
    b.title = S.doc.vorlage && d ? 'Speichern – Strg+S (aus einer Stundenvorlage: legt eine eigene, neue Datei an)'
      : d ? 'Speichern – Strg+S (Änderungen sind noch nicht als Datei gespeichert)' : 'Speichern – Strg+S';
  }
  function bindUnload() {
    window.addEventListener('beforeunload', function (e) {
      if (!S.dirty || !S.hasContent()) return;
      e.preventDefault();
      e.returnValue = '';
      return '';
    });
  }

  // ---------------------------------------------------------------- Hallenauswahl und eigene Maße
  function buildRegionSelect() {
    var sel = $('#region'), grp = document.getElementById('region-custom'), h = S.hallInfo(), st = S.doc.settings;
    var fm = function (v) { return String(v).replace('.', ','); }, o = '';
    if (h.type === 'eigen') {
      o += '<option value="e:all">Eigene Halle ' + fm(h.length) + ' × ' + fm(h.width) + ' m' + (h.parts > 1 ? ' – ganz' : '') + '</option>';
      for (var i = 1; i <= h.dividers.length + (h.dividers.length ? 1 : 0); i++) o += '<option value="e:' + i + '">Hallenteil ' + i + '</option>';
      o += '<option value="eigen">Maße ändern …</option>';
    } else {
      o += '<option value="eigen">Eigene Maße eingeben …</option>';
    }
    if (grp.getAttribute('data-k') !== o) { grp.innerHTML = o; grp.setAttribute('data-k', o); }
    sel.value = h.type === 'einfach' ? 'einfach' : h.type === 'eigen' ? 'e:' + (st.region || 'all') : (st.region || 'all');
    if (sel.selectedIndex < 0) sel.value = h.type === 'eigen' ? 'e:all' : 'all';
  }
  function openHall() {
    var h = S.hallInfo();
    $('#hall-l').value = h.type === 'eigen' ? h.length : h.length;
    $('#hall-w').value = h.width;
    $('#hall-parts').value = String(h.type === 'eigen' ? h.parts : Math.min(C.customLimits.maxParts, h.dividers.length + 1));
    $('#hall-info').textContent = 'Spielfelder werden passend neu vorgeschlagen. Geräte und eigene Linien bleiben erhalten (Rückgängig möglich).';
    $('#hall-dlg').hidden = false;
    $('#hall-l').focus();
  }
  function closeHall() { $('#hall-dlg').hidden = true; }
  function applyHallForm() {
    var lim = C.customLimits, L = num($('#hall-l').value), W = num($('#hall-w').value), P = parseInt($('#hall-parts').value, 10) || 1;
    if (L === null || W === null || L < lim.minL || L > lim.maxL || W < lim.minW || W > lim.maxW) {
      $('#hall-info').textContent = 'Bitte Länge zwischen ' + lim.minL + ' und ' + lim.maxL + ' m und Breite zwischen ' + lim.minW + ' und ' + lim.maxW + ' m angeben.';
      return;
    }
    if (W > L) { var t = W; W = L; L = t; }
    closeHall();
    E.select(null);
    S.setHallType('eigen', { length: L, width: W, parts: P });
    E.fit();
  }

  // ---------------------------------------------------------------- Werkzeugleiste
  function refreshToolbar() {
    var st = S.doc.settings, sel = E.selection(), free = sel.filter(function (x) { return !x.locked; });
    $('#btn-undo').disabled = !S.canUndo();
    $('#btn-redo').disabled = !S.canRedo();
    $('#btn-dup').disabled = !sel.length;
    $('#btn-del').disabled = !free.length;
    $('#btn-clear').disabled = !equipIn(currentRegion()).some(function (x) { return !x.locked; });
    $('#btn-rot').disabled = !free.length || (sel.length === 1 && sel[0].type === 'circle');
    $('#tg-multi').setAttribute('aria-pressed', E.multiMode());
    $('#tg-grid').setAttribute('aria-pressed', !!st.grid);
    $('#tg-snap').setAttribute('aria-pressed', !!st.snap);
    $('#tg-rot').setAttribute('aria-pressed', !!st.rotationSnap);
    $('#tg-lock').setAttribute('aria-pressed', !!st.lockLines);
    Array.prototype.forEach.call(document.querySelectorAll('.tool'), function (b) { b.classList.toggle('active', b.dataset.tool === E.tool()); });
    buildRegionSelect();
    var ht = S.hallInfo(), fm = function (v) { return String(Math.round(v * 100) / 100).replace('.', ','); };
    var badge = ht.name + ' · ' + fm(ht.length) + ' × ' + fm(ht.width) + ' m';
    if (ht.dividers.length && st.region && st.region !== 'all') {
      var cuts = [0].concat(ht.dividers, [ht.length]), ri = parseInt(st.region, 10) - 1;
      if (ri >= 0 && ri < cuts.length - 1) badge += ' · Ansicht: ' + regionName(st.region) + ' (' + fm(cuts[ri + 1] - cuts[ri]) + ' × ' + fm(ht.width) + ' m)';
    }
    $('#hall-badge').textContent = badge;
    var hint = $('#tool-hint'), t = E.tool();
    if (t === 'select') {
      hint.hidden = !E.multiMode();
      if (E.multiMode()) hint.textContent = 'Mehrfachauswahl: Elemente antippen zum Hinzufügen/Entfernen · auf freier Fläche einen Rahmen ziehen';
    }
    else {
      hint.hidden = false;
      hint.textContent = t === 'line' ? 'Linie: Startpunkt und Endpunkt antippen (oder ziehen) · Esc bricht ab'
        : t === 'rect' ? 'Rechteck: zwei gegenüberliegende Ecken antippen (oder ziehen)'
          : t === 'arrow' ? 'Pfeil / Laufweg: Start und Ziel antippen (oder ziehen) · Esc bricht ab'
          : t === 'zone' ? 'Zone: zwei gegenüberliegende Ecken antippen (oder ziehen) – z. B. Sicherheits- oder Landezone'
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
    // Eigene Stationen reisen mit dem Plan mit (Kolleginnen und Kollegen können sie beim Öffnen übernehmen)
    var out = JSON.parse(S.exportJSON()), tpls = loadTemplates();
    if (tpls.length) out.stations = tpls;
    var blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    download(url, S.fileName('json'));
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    S.markSaved();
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
  var expOpts = { area: 'region', ratio: 'auto', orient: 'auto', withList: false, printList: false, printListPos: 'side' };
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
  // Safari blendet im Vollbild oben links ein eigenes Schließen-Kreuz ein – dafür Platz lassen (CSS .ios)
  if (IOS) document.documentElement.classList.add('ios');
  var EXPORT_LONG = IOS ? 2800 : 3900;      // 2D: lange Bildseite in px (A4 mit ca. 240 dpi)
  var EXPORT_LONG_3D = IOS ? 2048 : 3900;   // 3D

  var exportSeq = 0;
  // Aufteilung Plan | Materialliste im Bild. Liefert Maße des Gesamtbilds und des Planbereichs.
  function listLayout(base, long) {
    var Rf = targetRatio(base), land = Rf ? Rf >= 1 : base >= 1, f = land ? 0.3 : 0.32;
    var planRatio = Rf ? (land ? Rf * (1 - f) : Rf / (1 - f)) : base;
    var finalRatio = Rf || (land ? planRatio / (1 - f) : planRatio * (1 - f));
    var W = finalRatio >= 1 ? long : Math.round(long * finalRatio);
    var H = finalRatio >= 1 ? Math.round(long / finalRatio) : long;
    var pw = land ? Math.round(W * (1 - f)) : W, ph = land ? H : Math.round(H * (1 - f));
    return { land: land, W: W, H: H, pw: pw, ph: ph, planRatio: pw / ph };
  }

  // Materialliste als Textblock auf ein Canvas zeichnen (Bild-Export)
  function drawMaterialPanel(ctx, x, y, w, h, region, cols) {
    var rows = materialRows(region), total = 0, lines = [];
    lines.push({ t: 'Materialliste', k: 'h' });
    lines.push({ t: regionName(region).replace(/^g/, 'G'), k: 'm' });
    materialGroups(rows).forEach(function (g) {
      lines.push({ t: g.name, k: 'g' });
      g.rows.forEach(function (r) {
        total += r.count;
        lines.push({ t: r.count + ' × ' + r.name, k: 'r' });
        if (r.detail) r.detail.split(' · ').forEach(function (d) { lines.push({ t: d, k: 'd' }); });
      });
    });
    lines.push({ t: rows.length ? 'Gesamt: ' + total + (total === 1 ? ' Gerät' : ' Geräte') : 'Keine Geräte eingeplant.', k: 's' });
    ctx.save();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#d6dbe3';
    var lw = Math.max(2, Math.round(Math.min(w, h) * 0.004));
    if (w < h || cols === 1) ctx.fillRect(x, y, lw, h); else ctx.fillRect(x, y, w, lw);
    var pad = Math.min(w, h) * 0.06, perCol = Math.ceil((lines.length - 2) / cols);
    // Spalte für jede Zeile festlegen; Umbruch nie vor einer Hinweiszeile
    var body = lines.slice(2), col = 0, inCol = 0;
    body.forEach(function (l, i) {
      if (inCol >= perCol && col < cols - 1 && l.k !== 'd') { col++; inCol = 0; }
      l.col = col; inCol++;
    });
    var colW = (w - 2 * pad - (cols - 1) * pad) / cols;
    var LH = { h: 1.9, m: 1.5, g: 1.7, r: 1.35, d: 1.25, s: 1.7 }, SZ = { h: 1.35, m: 0.85, g: 0.9, r: 1, d: 0.78, s: 1 };
    // Schriftgröße: alles muss in die Höhe passen, aber nicht riesig werden
    var colUnits = [], maxCol = 0;
    body.forEach(function (l) { colUnits[l.col] = (colUnits[l.col] || 0) + LH[l.k]; maxCol = Math.max(maxCol, colUnits[l.col]); });
    var headUnits = LH.h + LH.m + 0.6;
    var fs = Math.min((h - 2 * pad) / (headUnits + maxCol), colW / 13, (w - 2 * pad) / 16);
    fs = Math.max(Math.min(fs, 0.016 * Math.max(ctx.canvas.width, ctx.canvas.height)), 6);
    var fit = function (t, maxW) {
      if (ctx.measureText(t).width <= maxW) return t;
      while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
      return t + '…';
    };
    var font = function (k) {
      var wt = (k === 'h' || k === 'g' || k === 's') ? '700 ' : '400 ';
      ctx.font = wt + Math.round(fs * SZ[k]) + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = k === 'd' || k === 'm' ? '#5b6472' : k === 'g' ? '#1d4ed8' : '#111827';
    };
    ctx.textBaseline = 'alphabetic';
    var cy = y + pad;
    [lines[0], lines[1]].forEach(function (l) { font(l.k); cy += fs * LH[l.k]; ctx.fillText(fit(l.t, w - 2 * pad), x + pad, cy - fs * 0.35); });
    cy += fs * 0.6;
    var top = cy, c = 0;
    body.forEach(function (l) {
      if (l.col !== c) { c = l.col; cy = top; }
      var cx = x + pad + c * (colW + pad) + (l.k === 'd' ? fs * 1.2 : 0);
      font(l.k); cy += fs * LH[l.k];
      ctx.fillText(fit(l.t, colW - (l.k === 'd' ? fs * 1.2 : 0)), cx, cy - fs * 0.35);
    });
    ctx.restore();
  }

  function renderExport() {
    var three = is3D(), cv, base, lay = null, long = three ? EXPORT_LONG_3D : EXPORT_LONG;
    base = three ? HP.view3d.aspect() : E.exportAspect({ area: expOpts.area });
    var planOpts = { ratio: targetRatio(base), longSide: long };
    if (expOpts.withList) {
      lay = listLayout(base, long);
      planOpts = { ratio: lay.planRatio, longSide: Math.max(lay.pw, lay.ph) };
    }
    if (three) cv = HP.view3d.exportCanvas(3, planOpts);
    else { planOpts.area = expOpts.area; cv = E.exportCanvas(2, planOpts); }
    if (cv && lay) {
      // Plan und Materialliste in ein Bild setzen
      var out = document.createElement('canvas');
      out.width = lay.W; out.height = lay.H;
      var ctx = out.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, lay.W, lay.H);
      ctx.drawImage(cv, 0, 0, lay.pw, lay.ph);
      cv.width = cv.height = 0;
      if (lay.land) drawMaterialPanel(ctx, lay.pw, 0, lay.W - lay.pw, lay.H, currentRegion(), 1);
      else drawMaterialPanel(ctx, 0, lay.ph, lay.W, lay.H - lay.ph, currentRegion(), lay.W > 1.6 * (lay.H - lay.ph) ? 2 : 1);
      cv = out;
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
    document.getElementById('exp-list').checked = !!expOpts.withList;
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
    document.getElementById('exp-list').addEventListener('change', function () { setExportOpt('withList', this.checked); });
    Array.prototype.forEach.call(document.querySelectorAll('#exp-orient button'), function (b) {
      b.addEventListener('click', function () { setExportOpt('orient', b.dataset.o); });
    });
    $('#export-close').addEventListener('click', closeExport);
    $('#export-dlg').addEventListener('click', function (e) { if (e.target.id === 'export-dlg') closeExport(); });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#export-dlg').hidden) closeExport(); });
  }

  // ---------------------------------------------------------------- Bereich, Halle leeren, Materialliste
  // Liegt der Mittelpunkt des Geräts im Bereich? region: 'all' oder '1'..'3' (Hallendrittel)
  function inRegion(it, region) {
    if (!region || region === 'all' || !C.dividers.length) return true;
    var b = [0].concat(C.dividers, [C.hall.length]), i = parseInt(region, 10) - 1;
    if (!(i >= 0 && i < b.length - 1)) return true;
    var last = i === b.length - 2;
    return it.x >= b[i] && (last ? it.x <= b[i + 1] : it.x < b[i + 1]);
  }
  function regionName(region) {
    if (!region || region === 'all' || !C.dividers.length) return 'ganze Halle';
    return (S.hallType() === 'dreifach' ? 'Hallendrittel ' : 'Hallenteil ') + region;
  }
  function currentRegion() { return S.doc.settings.region || 'all'; }
  function equipIn(region, items) {
    return (items || S.doc.items).filter(function (it) { return it.type === 'equip' && inRegion(it, region); });
  }

  function clearHall() {
    var region = currentRegion();
    var list = equipIn(region), free = list.filter(function (it) { return !it.locked; });
    var where = regionName(region);
    if (!list.length) { window.alert('Im Bereich „' + where + '“ stehen keine Geräte.'); return; }
    if (!free.length) { window.alert('Alle Geräte im Bereich „' + where + '“ sind gesperrt und bleiben stehen.'); return; }
    var msg = (free.length === 1 ? '1 Gerät' : free.length + ' Geräte') + ' aus „' + where + '“ entfernen?\n\n' +
      'Linien und Spielfelder bleiben erhalten.' + (free.length < list.length ? ' Gesperrte Geräte (' + (list.length - free.length) + ') bleiben stehen.' : '') +
      '\nMit „Zurück“ lässt sich das rückgängig machen.';
    if (!window.confirm(msg)) return;
    var ids = {};
    free.forEach(function (it) { ids[it.id] = true; });
    E.select(null);
    S.change(function (d) { d.items = d.items.filter(function (x) { return !ids[x.id]; }); });
  }

  // Geräte zu Zeilen zusammenfassen: umgedrehte oder eingehängte Bank = Langbank, Kasten nach Teilen getrennt
  function materialRows(region, items) {
    var EQ = HP.equipment, rows = {}, order = [];
    equipIn(region, items).forEach(function (it) {
      var def = EQ.get(it.kind);
      if (!def) return;
      var base = def.material ? EQ.get(def.material) || def : def;
      var key = base.id, name = base.name;
      if (base.id === 'kasten') { var n = it.parts || def.parts || 5; key += '|' + n; name += ' (' + n + '-teilig)'; }
      var r = rows[key];
      if (!r) {
        r = rows[key] = { key: key, name: name, cat: base.cat, count: 0, notes: {}, nums: [], labels: [], idx: EQ.list.indexOf(base) };
        order.push(r);
      }
      r.count++;
      if (def.material) { var mn = def.materialNote || 'umgedreht'; r.notes[mn] = (r.notes[mn] || 0) + 1; }
      if (it.number !== '' && it.number != null && r.nums.indexOf(String(it.number)) < 0) r.nums.push(String(it.number));
      if (it.label && r.labels.indexOf(it.label) < 0) r.labels.push(it.label);
    });
    order.sort(function (a, b) { return a.idx - b.idx || a.key.localeCompare(b.key, 'de', { numeric: true }); });
    order.forEach(function (r) {
      var d = [];
      Object.keys(r.notes).forEach(function (n) { d.push('davon ' + r.notes[n] + ' ' + n); });
      if (r.nums.length) d.push('Nr. ' + r.nums.sort(function (a, b) { return a.localeCompare(b, 'de', { numeric: true }); }).join(', '));
      if (r.labels.length) d.push(r.labels.join(', '));
      r.detail = d.join(' · ');
    });
    return order;
  }
  // Alle Aufbauten: je Gerät der höchste Bedarf, im Hinweis die Anzahl je Aufbau
  function materialRowsAll(region) {
    var map = {}, order = [];
    S.doc.setups.forEach(function (st) {
      materialRows(region, st.items).forEach(function (r) {
        var m = map[r.key];
        if (!m) { m = map[r.key] = { key: r.key, name: r.name, cat: r.cat, idx: r.idx, count: 0, per: [] }; order.push(m); }
        m.count = Math.max(m.count, r.count);
        m.per.push(st.name + ': ' + r.count);
      });
    });
    order.sort(function (a, b) { return a.idx - b.idx || a.key.localeCompare(b.key, 'de', { numeric: true }); });
    order.forEach(function (m) { m.detail = m.per.join(' · '); });
    return order;
  }
  function rowsFor(region, scope) { return scope === 'all' && S.doc.setups.length > 1 ? materialRowsAll(region) : materialRows(region); }
  function scopeName(scope) {
    if (S.doc.setups.length < 2) return '';
    return scope === 'all' ? 'alle Aufbauten (Höchstbedarf)' : 'Aufbau „' + S.setupName() + '“';
  }
  var CAT_NAMES = { gross: 'Großgeräte', klein: 'Kleingeräte' };
  function materialGroups(rows) {
    var g = [];
    ['gross', 'klein'].forEach(function (c) {
      var r = rows.filter(function (x) { return (x.cat || 'gross') === c; });
      if (r.length) g.push({ name: CAT_NAMES[c], rows: r });
    });
    return g;
  }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var matRegion = 'all', matSetup = 'cur';
  function materialText(region, scope) {
    var rows = rowsFor(region, scope), total = 0, out = [], sn = scopeName(scope);
    out.push('Materialliste' + (S.doc.title ? ' – ' + S.doc.title : ''));
    out.push(S.hallInfo().name + ', ' + regionName(region) + (sn ? ', ' + sn : ''));
    materialGroups(rows).forEach(function (g) {
      out.push('', g.name + ':');
      g.rows.forEach(function (r) { total += r.count; out.push('  ' + r.count + ' × ' + r.name + (r.detail ? ' (' + r.detail + ')' : '')); });
    });
    if (!rows.length) out.push('', 'Keine Geräte.');
    else out.push('', 'Gesamt: ' + total + (total === 1 ? ' Gerät' : ' Geräte'));
    return out.join('\n');
  }

  function renderMaterial() {
    var rows = rowsFor(matRegion, matSetup), total = 0, h = '';
    materialGroups(rows).forEach(function (g) {
      h += '<h3>' + esc(g.name) + '</h3><table>';
      g.rows.forEach(function (r) {
        total += r.count;
        h += '<tr><td class="n">' + r.count + ' ×</td><td>' + esc(r.name) + (r.detail ? '<br><span class="d">' + esc(r.detail) + '</span>' : '') + '</td></tr>';
      });
      h += '</table>';
    });
    h = rows.length ? h + '<p class="mat-sum">Gesamt: ' + total + (total === 1 ? ' Gerät' : ' Geräte') + '</p>'
      : '<p class="mat-empty">Im Bereich „' + esc(regionName(matRegion)) + '“ sind keine Geräte eingeplant.</p>';
    document.getElementById('mat-list').innerHTML = h;
    document.getElementById('mat-print').disabled = !rows.length;
    document.getElementById('mat-copy').disabled = !rows.length;
    document.getElementById('mat-msg').textContent = '';
  }

  function openMaterial() {
    var region = currentRegion(), sel = document.getElementById('mat-scope');
    var multi = C.dividers.length > 0 && region !== 'all';
    sel.innerHTML = multi
      ? '<option value="' + region + '">Aktuelle Ansicht: ' + esc(regionName(region)) + '</option><option value="all">Ganze Halle</option>'
      : '<option value="all">Ganze Halle</option>';
    document.getElementById('mat-scope-wrap').hidden = !multi;
    matRegion = multi ? region : 'all';
    sel.value = matRegion;
    var ms = document.getElementById('mat-setup'), many = S.doc.setups.length > 1;
    ms.innerHTML = many ? '<option value="cur">Aktueller Aufbau: ' + esc(S.setupName()) + '</option><option value="all">Alle ' + S.doc.setups.length + ' Aufbauten (Höchstbedarf)</option>' : '';
    document.getElementById('mat-setup-wrap').hidden = !many;
    if (!many) matSetup = 'cur';
    ms.value = matSetup;
    renderMaterial();
    document.getElementById('mat-dlg').hidden = false;
    document.getElementById('mat-close').focus();
  }
  function closeMaterial() { document.getElementById('mat-dlg').hidden = true; }

  function materialHTML(region, scope) {
    var rows = rowsFor(region, scope), total = 0, sn = scopeName(scope);
    var h = '<p class="meta">' + esc(S.hallInfo().name + ' · ' + regionName(region) + (sn ? ' · ' + sn : '')) + '</p>';
    materialGroups(rows).forEach(function (g) {
      h += '<h2>' + esc(g.name) + '</h2><table><tr><th class="chk"></th><th class="n">Anzahl</th><th>Gerät</th><th>Hinweis</th></tr>';
      g.rows.forEach(function (r) {
        total += r.count;
        h += '<tr><td class="chk"><span></span></td><td class="n">' + r.count + '</td><td>' + esc(r.name) + (r.detail ? '<span class="dd"><br>' + esc(r.detail) + '</span>' : '') + '</td><td>' + esc(r.detail || '') + '</td></tr>';
      });
      h += '</table>';
    });
    h += rows.length ? '<p class="meta sum"><b>Gesamt: ' + total + (total === 1 ? ' Gerät' : ' Geräte') + '</b></p>' : '<p class="meta">Keine Geräte eingeplant.</p>';
    return h;
  }

  // Druckbereich vorbereiten: mode 'plan' | 'mat'; withList: 'side' | 'page' | false
  function setPrintMode(mode, withList) {
    var area = document.getElementById('print-area');
    area.classList.remove('mat', 'with-list', 'side', 'page', 'cards');
    if (mode === 'mat' || mode === 'cards') area.classList.add(mode);
    if (withList) area.classList.add('with-list', withList);
    var done = function () { area.classList.remove('mat', 'with-list', 'side', 'page', 'cards'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
  }

  function printMaterial() {
    document.getElementById('print-mat').innerHTML = materialHTML(matRegion, matSetup);
    document.getElementById('print-title').textContent = 'Materialliste' + (S.doc.title ? ' – ' + S.doc.title : '');
    setPrintMode('mat', false);
    window.print();
  }

  function copyMaterial() {
    var text = materialText(matRegion, matSetup), msg = document.getElementById('mat-msg');
    var ok = function () { msg.textContent = 'Liste kopiert – z. B. in den Stundenentwurf einfügen.'; };
    var fallback = function () {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      var res = false;
      try { res = document.execCommand('copy'); } catch (e) { res = false; }
      ta.remove();
      msg.textContent = res ? 'Liste kopiert – z. B. in den Stundenentwurf einfügen.' : 'Kopieren hat nicht geklappt.';
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback);
    else fallback();
  }

  function bindMaterial() {
    document.getElementById('mat-scope').addEventListener('change', function () { matRegion = this.value; renderMaterial(); });
    document.getElementById('mat-setup').addEventListener('change', function () { matSetup = this.value; renderMaterial(); });
    document.getElementById('mat-print').addEventListener('click', printMaterial);
    document.getElementById('mat-copy').addEventListener('click', copyMaterial);
    document.getElementById('mat-close').addEventListener('click', closeMaterial);
    document.getElementById('mat-dlg').addEventListener('click', function (e) { if (e.target.id === 'mat-dlg') closeMaterial(); });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !document.getElementById('mat-dlg').hidden) closeMaterial(); });
  }

  function openPrint() {
    document.getElementById('prn-list').checked = !!expOpts.printList;
    document.getElementById('prn-pos').value = expOpts.printListPos || 'side';
    syncPrintControls();
    syncCardsInfo();
    document.getElementById('print-dlg').hidden = false;
    document.getElementById('prn-go').focus();
  }
  function syncPrintControls() {
    var on = document.getElementById('prn-list').checked;
    document.getElementById('prn-pos-wrap').hidden = !on;
    var n = equipIn(currentRegion()).length;
    document.getElementById('prn-info').textContent = on
      ? 'Materialliste für „' + regionName(currentRegion()) + '“: ' + (n === 1 ? '1 Gerät' : n + ' Geräte') + '.'
      : '';
  }
  function closePrint() { document.getElementById('print-dlg').hidden = true; }

  // ---------------------------------------------------------------- Stationskarten
  // Stationen = Geräte mit Nummer (gleiche Nummer = eine Station); ohne Nummer zählt die Beschriftung
  function stations() {
    var map = {}, list = [];
    S.doc.items.forEach(function (it) {
      if (it.type !== 'equip') return;
      var num = String(it.number || '').trim(), lbl = String(it.label || '').trim();
      var key = num ? 'n:' + num : lbl ? 'l:' + lbl.toLowerCase() : null;
      if (!key) return;
      var s = map[key];
      if (!s) { s = map[key] = { num: num, labels: [], ids: [], items: [] }; list.push(s); }
      s.ids.push(it.id); s.items.push(it);
      if (lbl && s.labels.indexOf(lbl) < 0) s.labels.push(lbl);
    });
    list.forEach(function (s) {
      s.title = s.num ? 'Station ' + s.num : s.labels[0];
      s.sub = s.num ? s.labels.join(' · ') : '';
    });
    list.sort(function (a, b) {
      if (a.num && b.num) return a.num.localeCompare(b.num, 'de', { numeric: true });
      if (a.num || b.num) return a.num ? -1 : 1;
      return a.title.localeCompare(b.title, 'de');
    });
    return list;
  }
  function syncCardsInfo() {
    var n = stations().length;
    document.getElementById('cards-info').textContent = n
      ? n + (n === 1 ? ' Station' : ' Stationen') + ' gefunden (Geräte mit Nummer; gleiche Nummer = eine Station). Je Karte: Ausschnitt, Material und Platz für die Aufgabe.'
      : 'Noch keine Stationen: Geräten in den Eigenschaften eine Nummer geben (gleiche Nummer = eine Station) oder eine Beschriftung.';
    document.getElementById('cards-go').disabled = !n;
  }
  var cardUrls = [];
  function printCards() {
    var list = stations();
    if (!list.length) return;
    var per = parseInt(document.getElementById('cards-per').value, 10) || 1, notes = document.getElementById('cards-notes').checked;
    var btn = document.getElementById('cards-go');
    btn.disabled = true; btn.textContent = '⏳ Karten werden erstellt …';
    cardUrls.forEach(function (u) { URL.revokeObjectURL(u); }); cardUrls = [];
    var ratio = 4 / 3, long = IOS ? 1100 : 1500, i = 0;
    function next() {
      if (i >= list.length) { finish(); return; }
      var s = list[i++], b = E.boundsOf(s.ids);
      if (!b) { s.url = ''; next(); return; }
      var pad = 1.5, w = Math.max(b.w + 2 * pad, 6), h = Math.max(b.h + 2 * pad, 4.5);
      var box = { x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - h / 2, width: w, height: h };
      var cv = E.exportCanvas(1, { box: box, title: '', ratio: ratio, longSide: long });
      cv.toBlob(function (blob) {
        cv.width = cv.height = 0;
        s.url = blob ? URL.createObjectURL(blob) : '';
        if (s.url) cardUrls.push(s.url);
        next();
      }, 'image/png');
    }
    function finish() {
      var h = '', doc = S.displayTitle();
      for (var p = 0; p < list.length; p += per) {
        h += '<div class="card-page per-' + per + '">';
        list.slice(p, p + per).forEach(function (s) {
          var mat = materialRows('all', s.items).map(function (r) { return '<li>' + r.count + ' × ' + esc(r.name) + '</li>'; }).join('');
          h += '<section class="card">' + (doc ? '<p class="doc">' + esc(doc) + '</p>' : '') + '<h2>' + esc(s.title) + '</h2>' + (s.sub ? '<p class="sub">' + esc(s.sub) + '</p>' : '') +
            '<div class="card-body">' + (s.url ? '<img alt="" src="' + s.url + '">' : '') + '<div class="card-text"><b>Material</b><ul>' + mat + '</ul>' +
            (notes ? '<div class="notes"><b>Aufgabe / Hinweise</b><i></i><i></i><i></i><i></i><i></i></div>' : '') + '</div></div></section>';
        });
        h += '</div>';
      }
      document.getElementById('print-cards').innerHTML = h;
      btn.disabled = false; btn.textContent = '🗂 Stationskarten drucken';
      closePrint();
      setPrintMode('cards', false);
      var imgs = Array.prototype.slice.call(document.querySelectorAll('#print-cards img')), left = imgs.length;
      var go = function () { window.print(); };
      if (!left) { go(); return; }
      imgs.forEach(function (im) {
        var one = function () { if (--left === 0) go(); };
        if (im.complete) one(); else { im.onload = one; im.onerror = one; }
      });
    }
    next();
  }

  function printView() {
    var withList = document.getElementById('prn-list').checked ? document.getElementById('prn-pos').value : false;
    expOpts.printList = !!withList;
    if (withList) expOpts.printListPos = withList;
    try { localStorage.setItem(EXP_KEY, JSON.stringify(expOpts)); } catch (e) { /* egal */ }
    closePrint();
    var url = is3D() ? HP.view3d.exportPNG(2, { longSide: Math.min(2600, EXPORT_LONG_3D) }) : E.exportPNG(2, { title: '', longSide: Math.min(2600, EXPORT_LONG) });
    $('#print-title').textContent = S.displayTitle() || 'Hallenaufbau';
    document.getElementById('print-mat').innerHTML = withList
      ? (withList === 'page' ? '<h1>Materialliste' + (S.doc.title ? ' – ' + esc(S.doc.title) : '') + '</h1>' : '<h1 class="side-h">Materialliste</h1>') + materialHTML(currentRegion())
      : '';
    setPrintMode('plan', withList);
    var img = $('#print-img');
    img.onload = function () { img.onload = null; window.print(); };
    img.src = url;
  }

  function bindPrint() {
    document.getElementById('prn-list').addEventListener('change', syncPrintControls);
    document.getElementById('cards-go').addEventListener('click', printCards);
    document.getElementById('prn-go').addEventListener('click', printView);
    document.getElementById('prn-close').addEventListener('click', closePrint);
    document.getElementById('print-dlg').addEventListener('click', function (e) { if (e.target.id === 'print-dlg') closePrint(); });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !document.getElementById('print-dlg').hidden) closePrint(); });
  }

  // ---------------------------------------------------------------- Vollbild
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function fsSupported() {
    var d = document.documentElement;
    return !!(document.fullscreenEnabled || document.webkitFullscreenEnabled) && !!(d.requestFullscreen || d.webkitRequestFullscreen);
  }
  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  function toggleFullscreen() {
    if (fsElement()) {
      var ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (ex) { var r = ex.call(document); if (r && r.catch) r.catch(function () {}); }
      return;
    }
    if (!fsSupported()) {
      window.alert('Dieser Browser erlaubt kein Vollbild für Webseiten (z. B. Safari auf dem iPhone).\n\n' +
        'Tipp: In Safari auf „Teilen“ → „Zum Home-Bildschirm“ tippen. Vom Home-Bildschirm gestartet, läuft der Hallenplaner ohne Browserleisten.');
      return;
    }
    var d = document.documentElement, req = d.requestFullscreen || d.webkitRequestFullscreen;
    try {
      var res = req.call(d, { navigationUI: 'hide' });
      if (res && res.catch) res.catch(function () { window.alert('Vollbild wurde vom Browser abgelehnt.'); });
    } catch (e) { window.alert('Vollbild wurde vom Browser abgelehnt.'); }
  }
  function syncFullscreen() {
    var on = !!fsElement(), b = $('#btn-fs');
    b.setAttribute('aria-pressed', on);
    b.querySelector('.lb').textContent = on ? 'Beenden' : 'Vollbild';
    b.title = on ? 'Vollbild beenden (Taste F oder Esc)' : 'Vollbild ein/aus (Taste F)';
    var app = document.getElementById('app');
    if (app.classList.contains('is-fullscreen') !== on) {
      // Beim Wechsel ins Vollbild sind beide Seitenmenüs zunächst ausgeblendet
      app.classList.remove('fs-pal', 'fs-props');
      app.classList.toggle('is-fullscreen', on);
    }
    syncPanelButtons();
  }
  function syncPanelButtons() {
    var app = document.getElementById('app'), fs = app.classList.contains('is-fullscreen');
    $('#btn-palette').setAttribute('aria-pressed', fs ? app.classList.contains('fs-pal') : !app.classList.contains('palette-closed'));
    $('#btn-props').setAttribute('aria-pressed', fs && app.classList.contains('fs-props'));
  }
  function bindFullscreen() {
    var b = $('#btn-fs');
    // Bereits ohne Browserleisten gestartet (Home-Bildschirm): Knopf überflüssig
    if (isStandalone() && !fsSupported()) { b.hidden = true; return; }
    b.addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    syncFullscreen();
  }

  // ---------------------------------------------------------------- Touch-Gesten
  // Safari (iPad) hat im Vollbild eigene Gesten: nach unten wischen oder zwei Finger zusammenziehen
  // beendet das Vollbild. Auf Plan und 3D-Fläche verarbeitet der Planer alle Gesten selbst – das wird
  // Safari über preventDefault mitgeteilt, damit es nicht zusätzlich reagiert.
  function guardTouch(el) {
    if (!el) return;
    var stop = function (e) { if (e.cancelable) e.preventDefault(); };
    el.addEventListener('touchstart', stop, { passive: false });
    el.addEventListener('touchmove', stop, { passive: false });
  }
  function bindTouchGuards() {
    guardTouch(document.getElementById('stage'));
    guardTouch(document.querySelector('#view3d canvas'));
    // Safari-eigene Pinch-Ereignisse (gesturestart/-change) überall abfangen
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) {
      document.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false });
    });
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
      var app = $('#app');
      if (app.classList.contains('is-fullscreen')) app.classList.toggle('fs-pal');
      else app.classList.toggle('palette-closed');
      syncPanelButtons();
    });
    $('#btn-props').addEventListener('click', function () {
      $('#app').classList.toggle('fs-props');
      syncPanelButtons();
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
        var data = null;
        try { data = JSON.parse(r.result); } catch (err) { window.alert('Die Datei konnte nicht geladen werden: ' + err.message); e.target.value = ''; return; }
        e.target.value = '';
        if (data && data.app === 'hallenplaner-profil') {
          if (window.confirm('Das ist eine Profil-Datei (Standardmaße und Stationen), kein Plan. Profil übernehmen?')) {
            try { loadProfile(data); window.alert(document.getElementById('prof-msg').textContent); }
            catch (err2) { window.alert(err2.message); }
          }
          return;
        }
        try { E.select(null); S.load(data); }
        catch (err) { window.alert('Die Datei konnte nicht geladen werden: ' + err.message); return; }
        offerPlanTemplates(data);
      };
      r.readAsText(f);
    });
    $('#btn-save').addEventListener('click', saveJSON);
    $('#btn-png').addEventListener('click', exportPNG);
    $('#btn-print').addEventListener('click', openPrint);
    $('#btn-mat').addEventListener('click', openMaterial);
    $('#btn-clear').addEventListener('click', clearHall);
    $('#title').addEventListener('input', function (e) { S.setTitle(e.target.value); });

    Array.prototype.forEach.call(document.querySelectorAll('.tool'), function (b) {
      b.addEventListener('click', function () { E.setTool(b.dataset.tool); });
    });
    $('#btn-undo').addEventListener('click', function () { S.undo(); });
    $('#btn-redo').addEventListener('click', function () { S.redo(); });
    $('#btn-dup').addEventListener('click', function () { E.duplicateSelected(); });
    $('#btn-rot').addEventListener('click', function () { E.rotateSelected(90); });
    $('#btn-del').addEventListener('click', function () { E.removeSelected(); });
    $('#tg-multi').addEventListener('click', function () { E.setMultiMode(!E.multiMode()); });
    $('#tg-grid').addEventListener('click', function () { S.setting('grid', !S.doc.settings.grid); });
    $('#tg-snap').addEventListener('click', function () { S.setting('snap', !S.doc.settings.snap); });
    $('#tg-rot').addEventListener('click', function () { S.setting('rotationSnap', !S.doc.settings.rotationSnap); });
    $('#tg-lock').addEventListener('click', function () { S.setting('lockLines', !S.doc.settings.lockLines); });
    $('#btn-zin').addEventListener('click', function () { E.zoomBy(1.25); });
    $('#btn-zout').addEventListener('click', function () { E.zoomBy(0.8); });
    $('#btn-fit').addEventListener('click', function () { E.fit(); });
    $('#region').addEventListener('change', function (e) {
      var v = e.target.value;
      if (v === 'eigen') { buildRegionSelect(); openHall(); return; }
      E.select(null);
      if (v === 'einfach') {
        S.setHallType('einfach');
      } else if (v.indexOf('e:') === 0) {
        S.setting('region', v.slice(2));
      } else {
        if (S.hallType() !== 'dreifach') S.setHallType('dreifach');
        S.setting('region', v);
      }
      E.fit();
    });
    $('#hall-go').addEventListener('click', applyHallForm);
    $('#hall-close').addEventListener('click', closeHall);
    $('#hall-dlg').addEventListener('click', function (e) { if (e.target.id === 'hall-dlg') closeHall(); });
    $('#hall-dlg').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); applyHallForm(); }
      if (e.key === 'Escape') closeHall();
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
      // Solange ein Dialog offen ist, wirken die Tastenkürzel nicht auf den Plan
      if (!document.getElementById('export-dlg').hidden || !document.getElementById('mat-dlg').hidden || !document.getElementById('print-dlg').hidden || !document.getElementById('hall-dlg').hidden || !document.getElementById('lesson-dlg').hidden) return;
      if (k === 'Escape' && !$('#setup-menu').hidden) { closeSetupMenu(); return; }
      if (mod && (k === 's' || k === 'S')) { e.preventDefault(); saveJSON(); return; }
      if (typing) { if (k === 'Escape') e.target.blur(); return; }
      if (mod && (k === 'z' || k === 'Z')) { e.preventDefault(); if (e.shiftKey) S.redo(); else S.undo(); return; }
      if (mod && (k === 'y' || k === 'Y')) { e.preventDefault(); S.redo(); return; }
      if (mod && (k === 'd' || k === 'D')) { e.preventDefault(); E.duplicateSelected(); return; }
      if (mod && (k === 'a' || k === 'A')) { e.preventDefault(); if (!is3D()) E.selectAll(); return; }
      if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); E.removeSelected(); return; }
      if (k === 'Escape') { E.cancelDraft(); E.setTool('select'); E.select(null); return; }
      if (!mod && !e.altKey && (k === 'f' || k === 'F') && !$('#btn-fs').hidden) { e.preventDefault(); toggleFullscreen(); return; }
      if (k === ' ') { e.preventDefault(); if (!e.repeat) E.setSpace(true); return; }
      if (k === 'Alt') { e.preventDefault(); E.setNoRotationSnap(true); return; }
      if (k.indexOf('Arrow') === 0 && E.selection().length) {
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
      bindMaterial();
      bindPrint();
      bindFullscreen();
      bindTouchGuards();
      bindSetups();
      bindUnload();
      bindProfile();
      bindLessons();
      buildSetups();
      dirtyMark();
      $('#title').value = S.doc.title || '';
      if (window.matchMedia && window.matchMedia('(orientation: portrait) and (max-width: 1100px)').matches) $('#app').classList.add('palette-closed');
      syncPanelButtons();
      buildProps();
      refreshToolbar();
    },
    refresh: function () { buildProps(); refreshToolbar(); },
    refreshToolbar: refreshToolbar,
    setups: buildSetups,
    dirtyMark: dirtyMark,
    sportToggles: buildSportToggles,
    scaleBar: updateScaleBar,
    loaded: function () { $('#title').value = S.doc.title || ''; buildSportToggles(); buildSetups(); }
  };
})();
