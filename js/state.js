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

  function newDoc() {
    var items = HP.fields.defaults().map(function (f) { f.id = uid(); return f; });
    return { app: 'hallenplaner', version: 1, title: '', hall: { length: C.hall.length, width: C.hall.width },
      settings: defaultSettings(), items: items };
  }

  function normalize(doc) {
    if (!doc || typeof doc !== 'object' || !Array.isArray(doc.items)) throw new Error('Keine gültige Hallenplaner-Datei.');
    var d = { app: 'hallenplaner', version: 1, title: String(doc.title || ''), hall: doc.hall || { length: C.hall.length, width: C.hall.width },
      settings: defaultSettings(), items: [] };
    var s = doc.settings || {};
    Object.keys(d.settings).forEach(function (k) {
      if (k === 'sports') Object.assign(d.settings.sports, s.sports || {});
      else if (s[k] !== undefined) d.settings[k] = s[k];
    });
    doc.items.forEach(function (it) {
      if (!it || typeof it !== 'object' || !it.type) return;
      var c = JSON.parse(JSON.stringify(it));
      if (!c.id) c.id = uid();
      d.items.push(c);
    });
    return d;
  }

  function emit(kind) { listeners.forEach(function (fn) { fn(kind); }); }

  var S = {
    doc: null,
    uid: uid,
    on: function (fn) { listeners.push(fn); },

    init: function () {
      var saved = null;
      try { saved = localStorage.getItem(C.storageKey); } catch (e) { saved = null; }
      if (saved) {
        try { S.doc = normalize(JSON.parse(saved)); } catch (e) { S.doc = null; }
      }
      if (!S.doc) S.doc = newDoc();
      undoStack = []; redoStack = [];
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
      var before = JSON.stringify(S.doc.items);
      fn(S.doc);
      var after = JSON.stringify(S.doc.items);
      if (before === after) { emit('items'); return; }
      undoStack.push(before);
      if (undoStack.length > C.historyLimit) undoStack.shift();
      redoStack = [];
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
      S.save();
      emit('title');
    },

    canUndo: function () { return undoStack.length > 0; },
    canRedo: function () { return redoStack.length > 0; },
    undo: function () {
      if (!undoStack.length) return;
      redoStack.push(JSON.stringify(S.doc.items));
      S.doc.items = JSON.parse(undoStack.pop());
      S.save(); emit('items');
    },
    redo: function () {
      if (!redoStack.length) return;
      undoStack.push(JSON.stringify(S.doc.items));
      S.doc.items = JSON.parse(redoStack.pop());
      S.save(); emit('items');
    },

    reset: function () {
      S.doc = newDoc();
      undoStack = []; redoStack = [];
      S.save(); emit('load');
    },
    load: function (data) {
      S.doc = normalize(data);
      undoStack = []; redoStack = [];
      S.save(); emit('load');
    },

    save: function () {
      try { localStorage.setItem(C.storageKey, JSON.stringify(S.doc)); } catch (e) { /* Speicher nicht verfügbar */ }
    },

    fileName: function (ext) {
      var d = new Date();
      var date = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      var t = (S.doc.title || 'Aufbau').toLowerCase()
        .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'aufbau';
      return date + '_' + t + '.' + ext;
    },

    exportJSON: function () { return JSON.stringify(S.doc, null, 2); }
  };

  HP.state = S;
})();
