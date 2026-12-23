// Hallenplaner – Werkzeug für Claude Code: baut eine Plan-Datei (.json), die der Planer öffnen kann.
// Lädt dazu die echten Dateien js/config.js, js/fields.js, js/equipment.js und js/state.js,
// damit Gerätemaße, Spielfelder und Dateiformat immer zum aktuellen Stand des Planers passen.
//
// Verwendung (in einem kleinen Aufbau-Skript, z. B. aufbauten/2026-12-17_springen.aufbau.js):
//   const { neuerPlan } = require('../.claude/skills/stundenaufbau/werkzeug.js');
//   const plan = neuerPlan({ titel: 'Springen – Stationslauf', halle: 'dreifach', bereich: '1' });
//   const a = plan.aufbau('Hauptteil');
//   a.station(1, 'Kastensprung', s => { s.geraet('kasten', 5, 6, { teile: 3, drehung: 90 }); });
//   plan.speichern('aufbauten/2026-12-17_springen.json');
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const REPO = path.resolve(__dirname, '..', '..', '..');

// ---------------------------------------------------------------- Planer-Code laden
function ladePlaner() {
  const ctx = { console: console, Math: Math, JSON: JSON, Date: Date };
  ctx.window = ctx;
  vm.createContext(ctx);
  ['js/config.js', 'js/fields.js', 'js/equipment.js', 'js/state.js'].forEach(function (f) {
    const code = fs.readFileSync(path.join(REPO, f), 'utf8');
    vm.runInContext(code, ctx, { filename: f });
  });
  return ctx.HP;
}
const HP = ladePlaner();

const WANDGERAETE = { sprossenwand: 1, handballtor: 1, basketballkorb: 1, ringe: 1, tau: 1, netz: 1, reck: 1, langbank_schraeg: 1 };
const LANDEGERAETE = { weichboden: 1 };
const r2 = function (v) { return Math.round(v * 100) / 100; };

// ---------------------------------------------------------------- Geometrie
function ecken(it) {
  const a = (it.rotation || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [[-it.w / 2, -it.h / 2], [it.w / 2, -it.h / 2], [it.w / 2, it.h / 2], [-it.w / 2, it.h / 2]]
    .map(function (p) { return [it.x + p[0] * c - p[1] * s, it.y + p[0] * s + p[1] * c]; });
}
function box(it) {
  if (it.type === 'line') return { x0: Math.min(it.x1, it.x2), x1: Math.max(it.x1, it.x2), y0: Math.min(it.y1, it.y2), y1: Math.max(it.y1, it.y2) };
  if (it.type === 'circle') return { x0: it.x - it.r, x1: it.x + it.r, y0: it.y - it.r, y1: it.y + it.r };
  const e = ecken(it);
  return { x0: Math.min.apply(null, e.map(function (p) { return p[0]; })), x1: Math.max.apply(null, e.map(function (p) { return p[0]; })),
    y0: Math.min.apply(null, e.map(function (p) { return p[1]; })), y1: Math.max.apply(null, e.map(function (p) { return p[1]; })) };
}
function vereint(bs) {
  return bs.reduce(function (u, b) {
    return { x0: Math.min(u.x0, b.x0), x1: Math.max(u.x1, b.x1), y0: Math.min(u.y0, b.y0), y1: Math.max(u.y1, b.y1) };
  });
}
function abstand(a, b) {
  const dx = Math.max(0, Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1));
  const dy = Math.max(0, Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1));
  return Math.hypot(dx, dy);
}
// Überlappen sich zwei gedrehte Rechtecke? (Trennachsen-Test)
function ueberlappt(a, b) {
  const A = ecken(a), B = ecken(b), P = [A, B];
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 4; i++) {
      const p1 = P[k][i], p2 = P[k][(i + 1) % 4], nx = p2[1] - p1[1], ny = p1[0] - p2[0];
      const pa = A.map(function (q) { return q[0] * nx + q[1] * ny; }), pb = B.map(function (q) { return q[0] * nx + q[1] * ny; });
      if (Math.max.apply(null, pa) <= Math.min.apply(null, pb) + 1e-6 || Math.max.apply(null, pb) <= Math.min.apply(null, pa) + 1e-6) return false;
    }
  }
  return true;
}

// ---------------------------------------------------------------- Plan bauen
function neuerPlan(opt) {
  opt = opt || {};
  const typ = opt.halle || 'dreifach';
  const hall = typ === 'eigen'
    ? { type: 'eigen', length: opt.laenge || 30, width: opt.breite || 20, parts: opt.teile || 1 }
    : { type: typ };
  // Halle über den Planer normalisieren lassen (prüft Typ und Grenzen)
  HP.state.load({ app: 'hallenplaner', version: 2, hall: hall, setups: [{ name: 'x', items: [] }] });
  const H = HP.state.hallInfo();
  const bereich = String(opt.bereich || 'all');
  const grenzen = [0].concat(H.dividers, [H.length]);
  let feld = { x0: 0, x1: H.length, y0: 0, y1: H.width };
  if (bereich !== 'all') {
    const i = parseInt(bereich, 10) - 1;
    if (!(i >= 0 && i < grenzen.length - 1)) throw new Error('Bereich "' + bereich + '" gibt es in dieser Halle nicht (1 bis ' + (grenzen.length - 1) + ' oder "all").');
    feld = { x0: grenzen[i], x1: grenzen[i + 1], y0: 0, y1: H.width };
  }
  const sports = Object.assign({ handball: true, basketball: true, volleyball: true, badminton: true }, opt.sportarten || {});
  const setups = [];

  function spielfelder() {
    if (opt.spielfelder === false) return [];
    return HP.fields.defaults(H.type, H).map(function (f) { f.id = HP.state.uid(); return f; });
  }

  function aufbau(name) {
    const items = spielfelder();
    const meta = [];        // je Element: Station (Nummer) oder null
    setups.push({ id: 's' + HP.state.uid(), name: String(name || ('Aufbau ' + (setups.length + 1))).slice(0, 40), items: items, _meta: meta });
    for (let i = 0; i < items.length; i++) meta.push(null);

    function push(it, st) { it.id = HP.state.uid(); items.push(it); meta.push(st); return it; }

    function api(st) {
      return {
        // Gerät aus dem Katalog (js/equipment.js). x, y = Mittelpunkt in Metern.
        geraet: function (kind, x, y, o) {
          o = o || {};
          const def = HP.equipment.get(kind);
          if (!def) throw new Error('Unbekanntes Gerät "' + kind + '". Erlaubt: ' + HP.equipment.list.map(function (d) { return d.id; }).join(', '));
          const sd = HP.equipment.std(kind);
          const it = { type: 'equip', kind: kind, x: r2(x), y: r2(y), w: r2(o.laenge || sd.w), h: r2(o.breite || sd.h),
            rotation: o.drehung || 0, color: o.farbe || def.color, label: o.text || '', number: '' };
          if (st) it.number = String(st.nr);
          if (o.ohneNummer) it.number = '';
          if (kind === 'kasten') it.parts = Math.max(1, Math.min(8, o.teile || sd.parts || 5));
          else if (sd.parts) it.parts = sd.parts;
          if (o.hoehe) it.height = o.hoehe;
          if (o.gesperrt) it.locked = true;
          return push(it, st);
        },
        linie: function (x1, y1, x2, y2, o) {
          o = o || {};
          const it = { type: 'line', x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2), color: o.farbe || '#d62828', width: o.breite || 0.05, dash: !!o.gestrichelt };
          return push(it, st);
        },
        // Pfeil (Laufweg): Spitze am Ende, beidseitig mit { beide: true }
        pfeil: function (x1, y1, x2, y2, o) {
          o = o || {};
          const it = { type: 'line', x1: r2(x1), y1: r2(y1), x2: r2(x2), y2: r2(y2), color: o.farbe || '#1d5fd1', width: o.breite || 0.08,
            dash: o.gestrichelt === undefined ? false : !!o.gestrichelt, arrow: o.beide ? 'both' : 'end' };
          return push(it, st);
        },
        // Zone = halbdurchsichtige Fläche (Landezone, Sicherheitsbereich, Wartebereich). x, y = Mittelpunkt
        zone: function (x, y, w, h, o) {
          o = o || {};
          const it = { type: 'rect', x: r2(x), y: r2(y), w: r2(w), h: r2(h), rotation: o.drehung || 0, color: o.farbe || '#2b9348', width: 0.04, dash: !!o.gestrichelt, fill: true };
          return push(it, st);
        },
        rahmen: function (x, y, w, h, o) {
          o = o || {};
          const it = { type: 'rect', x: r2(x), y: r2(y), w: r2(w), h: r2(h), rotation: o.drehung || 0, color: o.farbe || '#111827', width: o.breite || 0.05, dash: !!o.gestrichelt };
          return push(it, st);
        },
        kreis: function (x, y, r, o) {
          o = o || {};
          const it = { type: 'circle', x: r2(x), y: r2(y), r: r2(r), color: o.farbe || '#7c3aed', width: o.breite || 0.05, dash: !!o.gestrichelt };
          if (o.zone) it.fill = true;
          return push(it, st);
        }
      };
    }

    const a = api(null);
    a.station = function (nr, name, fn) {
      const st = { nr: nr, name: name };
      const s = api(st);
      // Der Name steht als Beschriftung am ersten Gerät der Station (erscheint auf Plan und Stationskarte)
      const vorher = items.length;
      fn(s);
      const erstes = items.slice(vorher).find(function (i) { return i.type === 'equip'; });
      if (!erstes) throw new Error('Station ' + nr + ' („' + name + '“) enthält kein Gerät – Stationskarten brauchen mindestens eins.');
      if (!erstes.label) erstes.label = 'Station ' + nr + ': ' + name;
      return s;
    };
    return a;
  }

  // ---------------------------------------------------------------- Prüfen
  function pruefen() {
    const fehler = [], hinweise = [];
    setups.forEach(function (su) {
      const pre = '[' + su.name + '] ';
      const eq = [];
      su.items.forEach(function (it, i) {
        if (it.type === 'field' || it.sport) return;
        const st = su._meta[i];
        const b = box(it);
        const wer = (it.type === 'equip' ? (HP.equipment.get(it.kind).name + (it.label ? ' „' + it.label + '“' : '')) : it.type) + (st ? ' (Station ' + st.nr + ')' : '');
        if (b.x0 < -0.01 || b.y0 < -0.01 || b.x1 > H.length + 0.01 || b.y1 > H.width + 0.01) fehler.push(pre + wer + ' ragt aus der Halle (Halle ' + H.length + ' × ' + H.width + ' m).');
        else if (b.x0 < feld.x0 - 0.01 || b.x1 > feld.x1 + 0.01) fehler.push(pre + wer + ' liegt außerhalb des gewählten Hallenbereichs (x ' + feld.x0 + '–' + feld.x1 + ' m).');
        if (it.type !== 'equip') return;
        eq.push({ it: it, st: st, b: b, wer: wer });
        const wand = Math.min(b.x0, b.y0, H.length - b.x1, H.width - b.y1);
        const vorhang = H.dividers.reduce(function (m, d) { return Math.min(m, b.x1 <= d ? d - b.x1 : b.x0 >= d ? b.x0 - d : 0); }, Infinity);
        if (!WANDGERAETE[it.kind] && HP.equipment.get(it.kind).cat === 'gross' && wand < 1.0) hinweise.push(pre + wer + ': nur ' + r2(wand) + ' m bis zur Wand (empfohlen ≥ 1 m, bei Landungen ≥ 2 m).');
        if (LANDEGERAETE[it.kind] && wand < 2.0 && wand >= 1.0) hinweise.push(pre + wer + ': Landefläche nur ' + r2(wand) + ' m von der Wand.');
        if (HP.equipment.get(it.kind).cat === 'gross' && vorhang < 1.0) hinweise.push(pre + wer + ': nur ' + r2(vorhang) + ' m bis zum Trennvorhang.');
      });
      // Überschneidungen zwischen verschiedenen Stationen bzw. ungewolltes Stapeln
      for (let i = 0; i < eq.length; i++) {
        for (let j = i + 1; j < eq.length; j++) {
          const A = eq[i], B = eq[j];
          const gleich = A.st && B.st && A.st.nr === B.st.nr;
          if (!gleich && ueberlappt(A.it, B.it)) fehler.push(pre + A.wer + ' und ' + B.wer + ' überschneiden sich.');
        }
      }
      // Abstand zwischen Stationen
      const proSt = {};
      su.items.forEach(function (it, i) {
        const st = su._meta[i];
        if (!st || it.type === 'field') return;
        (proSt[st.nr] = proSt[st.nr] || []).push(box(it));
      });
      const nrs = Object.keys(proSt);
      for (let i = 0; i < nrs.length; i++) {
        for (let j = i + 1; j < nrs.length; j++) {
          const d = abstand(vereint(proSt[nrs[i]]), vereint(proSt[nrs[j]]));
          if (d < 1.5) hinweise.push(pre + 'Station ' + nrs[i] + ' und Station ' + nrs[j] + ' liegen nur ' + r2(d) + ' m auseinander (empfohlen ≥ 1,5–2 m).');
        }
      }
    });
    return { fehler: fehler, hinweise: hinweise };
  }

  // ---------------------------------------------------------------- Übersicht (Material je Station)
  function uebersicht() {
    const zeilen = [];
    setups.forEach(function (su) {
      zeilen.push('## ' + su.name);
      const proSt = {}, ohne = {};
      su.items.forEach(function (it, i) {
        if (it.type !== 'equip') return;
        const st = su._meta[i];
        const ziel = st ? (proSt[st.nr] = proSt[st.nr] || { name: st.name, m: {} }).m : ohne;
        const n = HP.equipment.get(it.kind).name + (it.kind === 'kasten' ? ' (' + it.parts + ' Teile)' : '');
        ziel[n] = (ziel[n] || 0) + 1;
      });
      Object.keys(proSt).sort(function (a, b) { return a - b; }).forEach(function (nr) {
        const s = proSt[nr];
        zeilen.push('Station ' + nr + ' – ' + s.name + ': ' + Object.keys(s.m).map(function (k) { return s.m[k] + '× ' + k; }).join(', '));
      });
      if (Object.keys(ohne).length) zeilen.push('Ohne Station: ' + Object.keys(ohne).map(function (k) { return ohne[k] + '× ' + k; }).join(', '));
    });
    return zeilen.join('\n');
  }

  function dokument() {
    return {
      app: 'hallenplaner', version: 2, title: String(opt.titel || ''),
      hall: hall,
      settings: { grid: true, snap: false, rotationSnap: true, dividers: true, lockLines: false, region: bereich, sports: sports },
      setups: setups.map(function (s) { return { id: s.id, name: s.name, items: s.items }; }),
      active: 0
    };
  }

  function speichern(datei) {
    if (!setups.length) throw new Error('Der Plan hat noch keinen Aufbau (plan.aufbau("…")).');
    const p = pruefen();
    const doc = dokument();
    // Gegenprobe mit dem echten Lade-Code des Planers
    HP.state.load(JSON.parse(JSON.stringify(doc)));
    HP.state.doc.setups.forEach(function (s) { HP.equipment.stack(s.items); });
    const ziel = path.resolve(process.cwd(), datei);
    fs.mkdirSync(path.dirname(ziel), { recursive: true });
    fs.writeFileSync(ziel, JSON.stringify(doc, null, 2), 'utf8');
    console.log('Gespeichert: ' + ziel);
    console.log('Halle: ' + H.name + ' ' + H.length + ' × ' + H.width + ' m, Bereich: ' + (bereich === 'all' ? 'ganze Halle' : 'Hallenteil ' + bereich + ' (x ' + feld.x0 + '–' + feld.x1 + ' m)'));
    console.log(uebersicht());
    if (p.fehler.length) { console.log('\nFEHLER (bitte beheben):'); p.fehler.forEach(function (f) { console.log('  ✗ ' + f); }); }
    if (p.hinweise.length) { console.log('\nHinweise (prüfen):'); p.hinweise.forEach(function (f) { console.log('  ! ' + f); }); }
    if (!p.fehler.length && !p.hinweise.length) console.log('\nPrüfung: keine Fehler, keine Hinweise.');
    if (p.fehler.length) process.exitCode = 1;
    return p;
  }

  return { halle: H, bereich: feld, aufbau: aufbau, pruefen: pruefen, speichern: speichern, dokument: dokument };
}

// Gerätekatalog ausgeben: node werkzeug.js geraete
if (require.main === module) {
  if (process.argv[2] === 'geraete') {
    HP.equipment.list.forEach(function (d) {
      console.log(d.id.padEnd(18) + d.name.padEnd(28) + (d.w + ' × ' + d.h + ' m').padEnd(14) + 'Höhe ' + d.height + ' m' + (d.parts ? ', ' + d.parts + ' Teile' : '') + (d.stretch ? ', Länge frei' : ''));
    });
  } else {
    console.log('Aufruf: node werkzeug.js geraete   (Gerätekatalog anzeigen)');
  }
}

module.exports = { neuerPlan: neuerPlan, HP: HP };
