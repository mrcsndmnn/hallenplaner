// Hallenplaner – Datenmodell, Rückgängig/Wiederholen, Speichern/Laden
(function () {
  var C = HP.config;
  var listeners = [];
  var undoStack = [], redoStack = [];
  var counter = 0;

  function uid() {
    counter += 1;
    return 'i' + Date.now().toString(36) + counter.toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }

  function defaultSettings() {
    return {
      grid: true, snap: false, rotationSnap: true, dividers: true, lockLines: false,
      region: 'all',
      sports: { handball: true, basketball: true, volleyball: true, badminton: true }
    };
  }

  function clamp(v, a, b) { v = Number(v); if (!isFinite(v)) v = a; return Math.max(a, Math.min(b, v)); }
  // dims nur für 'eigen': { length, width, parts }
  function hallOf(type, dims) {
    var t = C.hallTypes[type] ? type : 'dreifach', h = C.hallTypes[t];
    if (t === 'eigen') {
      var lim = C.customLimits, d = dims || {};
      return { type: t, length: Math.round(clamp(d.length || h.length, lim.minL, lim.maxL) * 10) / 10,
        width: Math.round(clamp(d.width || h.width, lim.minW, lim.maxW) * 10) / 10,
        parts: Math.round(clamp(d.parts || 1, 1, lim.maxParts)) };
    }
    return { type: t, length: h.length, width: h.width };
  }
  // Maße, Name und Trennvorhänge einer Halle
  function hallInfo(hall) {
    var t = hall && C.hallTypes[hall.type] ? hall.type : 'dreifach', h = C.hallTypes[t];
    if (t !== 'eigen') return { type: t, name: h.name, length: h.length, width: h.width, dividers: h.dividers.slice() };
    var dv = [];
    for (var i = 1; i < hall.parts; i++) dv.push(Math.round(hall.length * i / hall.parts * 100) / 100);
    return { type: t, name: h.name, length: hall.length, width: hall.width, dividers: dv, parts: hall.parts };
  }
  // Hallenmaße des Dokuments in die laufende Konfiguration übernehmen
  function applyHall() {
    var h = hallInfo(S.doc && S.doc.hall);
    C.hall.length = h.length; C.hall.width = h.width;
    C.dividers = h.dividers;
  }
  function fieldItems(type, hall) {
    return HP.fields.defaults(type, hall ? hallInfo(hall) : null).map(function (f) { f.id = uid(); return f; });
  }
  function snap() { return JSON.stringify({ setups: S.doc.setups, active: S.doc.active, hall: S.doc.hall }); }
  function restore(json) {
    var o = JSON.parse(json);
    S.doc.setups = o.setups; S.doc.active = o.active; S.doc.hall = o.hall;
    applyHall();
  }

  // Mehrere Aufbauten je Datei (z. B. Aufwärmen, Hauptteil, Abbau): doc.setups[doc.active].items
  // ist über doc.items erreichbar, damit der übrige Code nur „die aktuellen Elemente“ kennt.
  function attach(d) {
    Object.defineProperty(d, 'items', {
      get: function () { return d.setups[d.active].items; },
      set: function (v) { d.setups[d.active].items = v; },
      enumerable: false, configurable: true
    });
    return d;
  }
  function setupId() { return 's' + uid(); }
  // Spielfelder (und ihre aufgelösten Linien) für einen neuen, leeren Aufbau übernehmen
  function courtItems(items) {
    return items.filter(function (i) { return i.type === 'field' || (i.sport && i.type !== 'equip'); })
      .map(function (i) { var c = JSON.parse(JSON.stringify(i)); c.id = uid(); return c; });
  }

  function newDoc(type) {
    type = type || C.defaultHall || 'einfach';
    var items = fieldItems(type);
    return attach({ app: 'hallenplaner', version: 2, title: '', hall: hallOf(type),
      settings: defaultSettings(), setups: [{ id: setupId(), name: 'Aufbau 1', items: items }], active: 0 });
  }

  function normItems(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (it) {
      if (!it || typeof it !== 'object' || !it.type) return;
      var c = JSON.parse(JSON.stringify(it));
      if (!c.id) c.id = uid();
      out.push(c);
    });
    return out;
  }

  function normalize(doc) {
    var hasSetups = doc && typeof doc === 'object' && Array.isArray(doc.setups) && doc.setups.length;
    if (!doc || typeof doc !== 'object' || (!hasSetups && !Array.isArray(doc.items))) throw new Error('Keine gültige Hallenplaner-Datei.');
    var d = { app: 'hallenplaner', version: 2, title: String(doc.title || ''),
      hall: hallOf(doc.hall && doc.hall.type ? doc.hall.type : (doc.hall && doc.hall.length < 40 ? 'einfach' : 'dreifach'), doc.hall),
      settings: defaultSettings(), setups: [], active: 0 };
    // Plan stammt aus einer Stundenvorlage: Dateiname der Vorlage (verhindert, dass beim Speichern derselbe Name entsteht)
    if (doc.vorlage) d.vorlage = String(doc.vorlage).slice(0, 120);
    var s = doc.settings || {};
    Object.keys(d.settings).forEach(function (k) {
      if (k === 'sports') Object.assign(d.settings.sports, s.sports || {});
      else if (s[k] !== undefined) d.settings[k] = s[k];
    });
    if (hasSetups) {
      doc.setups.forEach(function (st, i) {
        if (!st || typeof st !== 'object') return;
        d.setups.push({ id: String(st.id || setupId()), name: String(st.name || ('Aufbau ' + (i + 1))).slice(0, 40), items: normItems(st.items) });
      });
      var a = parseInt(doc.active, 10);
      d.active = a >= 0 && a < d.setups.length ? a : 0;
    }
    if (!d.setups.length) d.setups.push({ id: setupId(), name: 'Aufbau 1', items: normItems(doc.items) });
    return attach(d);
  }

  // Ungespeicherte Änderungen (bezogen auf die zuletzt gespeicherte oder geöffnete Datei)
  var DIRTY_KEY = 'hallenplaner.dirty';
  function setDirty(v) {
    S.dirty = !!v;
    try { if (v) localStorage.setItem(DIRTY_KEY, '1'); else localStorage.removeItem(DIRTY_KEY); } catch (e) { /* */ }
  }

  function emit(kind) { listeners.forEach(function (fn) { fn(kind); }); }

  var S = {
    doc: null,
    dirty: false,
    uid: uid,
    on: function (fn) { listeners.push(fn); },

    init: function () {
      var saved = null;
      try { saved = localStorage.getItem(C.storageKey); } catch (e) { saved = null; }
      if (saved) {
        try { S.doc = normalize(JSON.parse(saved)); } catch (e) { S.doc = null; }
      }
      if (!S.doc) S.doc = newDoc();
      applyHall();
      undoStack = []; redoStack = [];
      try { S.dirty = localStorage.getItem(DIRTY_KEY) === '1'; } catch (e) { S.dirty = false; }
    },

    find: function (id) {
      for (var i = 0; i < S.doc.items.length; i++) if (S.doc.items[i].id === id) return S.doc.items[i];
      return null;
    },
    index: function (id) {
      for (var i = 0; i < S.doc.items.length; i++) if (S.doc.items[i].id === id) return i;
      return -1;
    },

    // Änderung an den Elementen mit Rückgängig-Schritt
    change: function (fn) {
      var before = snap();
      fn(S.doc);
      applyHall();
      var after = snap();
      if (before === after) { emit('items'); return; }
      undoStack.push(before);
      if (undoStack.length > C.historyLimit) undoStack.shift();
      redoStack = [];
      setDirty(true);
      S.save();
      emit('items');
    },

    // Einstellungen (ohne Rückgängig)
    setting: function (key, value) {
      S.doc.settings[key] = value;
      S.save();
      emit('settings');
    },
    setSport: function (sport, on) {
      S.doc.settings.sports[sport] = on;
      S.save();
      emit('settings');
    },
    setTitle: function (t) {
      S.doc.title = t;
      setDirty(true);
      S.save();
      emit('title');
    },
    // Titel für Bild, Druck und Dateiname: bei mehreren Aufbauten mit dem Namen des aktuellen
    displayTitle: function () {
      var t = S.doc.title || '';
      if (S.doc.setups.length > 1) t = (t ? t + ' – ' : '') + S.setupName();
      return t;
    },
    setupName: function (i) { var s = S.doc.setups[i === undefined ? S.doc.active : i]; return s ? s.name : ''; },

    // ---- Aufbauten
    setActive: function (i) {
      if (i === S.doc.active || i < 0 || i >= S.doc.setups.length) return;
      S.doc.active = i;
      S.save();
      emit('setup');
    },
    addSetup: function (copy) {
      var cur = S.doc.items, n = S.doc.setups.length + 1, name = copy ? S.setupName() + ' (Kopie)' : 'Aufbau ' + n;
      var names = S.doc.setups.map(function (s) { return s.name; });
      while (!copy && names.indexOf(name) >= 0) { n++; name = 'Aufbau ' + n; }
      var items = copy ? cur.map(function (i) { var c = JSON.parse(JSON.stringify(i)); c.id = uid(); return c; }) : courtItems(cur);
      S.change(function (d) {
        d.setups.splice(d.active + 1, 0, { id: setupId(), name: name.slice(0, 40), items: items });
        d.active += 1;
      });
      emit('setup');
    },
    renameSetup: function (name) {
      name = String(name || '').trim().slice(0, 40);
      if (!name) return;
      S.change(function (d) { d.setups[d.active].name = name; });
      emit('setup');
    },
    removeSetup: function () {
      if (S.doc.setups.length < 2) return;
      S.change(function (d) {
        d.setups.splice(d.active, 1);
        d.active = Math.min(d.active, d.setups.length - 1);
      });
      emit('setup');
    },
    moveSetup: function (dir) {
      var i = S.doc.active, j = i + dir;
      if (j < 0 || j >= S.doc.setups.length) return;
      S.change(function (d) {
        var x = d.setups.splice(i, 1)[0];
        d.setups.splice(j, 0, x);
        d.active = j;
      });
      emit('setup');
    },
    // Enthält der Plan etwas, das man verlieren könnte (Geräte oder Eigenes)?
    hasContent: function () {
      return S.doc.setups.length > 1 || S.doc.setups.some(function (s) { return s.items.some(function (i) { return i.type === 'equip' || (i.type !== 'field' && !i.sport); }); });
    },
    markSaved: function () { setDirty(false); emit('dirty'); },

    canUndo: function () { return undoStack.length > 0; },
    canRedo: function () { return redoStack.length > 0; },
    undo: function () {
      if (!undoStack.length) return;
      redoStack.push(snap());
      restore(undoStack.pop());
      setDirty(true);
      S.save(); emit('items'); emit('setup');
    },
    redo: function () {
      if (!redoStack.length) return;
      undoStack.push(snap());
      restore(redoStack.pop());
      setDirty(true);
      S.save(); emit('items'); emit('setup');
    },

    hallType: function () { return S.doc.hall.type; },
    hallInfo: function () { return hallInfo(S.doc.hall); },
    // Hallentyp wechseln: Spielfelder werden durch die Vorlage der neuen Halle ersetzt,
    // Geräte und eigene Linien bleiben erhalten (Rückgängig möglich)
    setHallType: function (type, dims) {
      if (!C.hallTypes[type]) return;
      var nh = hallOf(type, dims), oh = S.doc.hall;
      if (nh.type === oh.type && nh.length === oh.length && nh.width === oh.width && (nh.parts || 0) === (oh.parts || 0)) return;
      S.doc.settings.region = 'all';
      S.change(function (d) {
        d.hall = nh;
        d.setups.forEach(function (st) {
          st.items = st.items.filter(function (i) { return i.sport === 'center' || !(i.type === 'field' || (i.sport && i.type !== 'equip')); }).concat(fieldItems(type, nh));
        });
      });
    },

    reset: function () {
      var type = S.doc ? S.doc.hall.type : C.defaultHall;
      S.doc = newDoc(type);
      applyHall();
      undoStack = []; redoStack = [];
      setDirty(false);
      S.save(); emit('load');
    },
    load: function (data) {
      S.doc = normalize(data);
      applyHall();
      undoStack = []; redoStack = [];
      setDirty(false);
      S.save(); emit('load');
    },

    save: function () {
      try { localStorage.setItem(C.storageKey, JSON.stringify(S.doc)); } catch (e) { /* Speicher nicht verfügbar */ }
    },

    fileName: function (ext) {
      var d = new Date();
      var date = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      var t = (S.displayTitle() || 'Aufbau').toLowerCase()
        .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'aufbau';
      // Aus einer Vorlage entstandene Pläne bekommen nie den Dateinamen der Vorlage
      if (S.doc.vorlage) t += '_eigene-fassung';
      return date + '_' + t + '.' + ext;
    },
    // Stundenvorlage als Kopie öffnen: gilt sofort als „noch nicht als eigene Datei gespeichert“
    loadTemplate: function (data, datei) {
      var d = JSON.parse(JSON.stringify(data));
      d.vorlage = String(datei || 'vorlage');
      S.load(d);
      setDirty(true);
      S.save();
      emit('dirty');
    },

    exportJSON: function () { return JSON.stringify(S.doc, null, 2); }
  };

  HP.state = S;
})();
