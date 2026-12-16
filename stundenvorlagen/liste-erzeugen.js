// Hallenplaner – Inhaltsliste der Stundenvorlagen erzeugen
// Eine Webseite kann den Inhalt eines Ordners nicht selbst auflisten. Deshalb liest der Planer
// stundenvorlagen/index.json. Nach jedem Hinzufügen, Ändern oder Löschen einer Vorlage ausführen:
//   node stundenvorlagen/liste-erzeugen.js
'use strict';
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const HALLEN = { dreifach: 'Dreifachhalle 45 × 27 m', einfach: '1-Fach-Halle 27 × 15 m' };

function beschreibeHalle(doc) {
  const h = doc.hall || {}, region = doc.settings && doc.settings.region;
  let t = h.type === 'eigen' ? 'Eigene Halle ' + h.length + ' × ' + h.width + ' m' : (HALLEN[h.type] || HALLEN.dreifach);
  if (region && region !== 'all') t += ', ' + (h.type === 'dreifach' || !h.type ? 'Hallendrittel ' : 'Hallenteil ') + region;
  return t.replace(/\./g, ',');
}

const liste = [];
fs.readdirSync(DIR).filter(function (f) { return /\.json$/i.test(f) && f !== 'index.json'; }).sort().forEach(function (f) {
  if (!/^[\w.\-]+\.json$/.test(f)) { console.log('Übersprungen (Dateiname nur mit a–z, 0–9, - _ . ohne Umlaute/Leerzeichen): ' + f); return; }
  let doc;
  try { doc = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); }
  catch (e) { console.log('Übersprungen (kein gültiges JSON): ' + f); return; }
  if (!doc || doc.app !== 'hallenplaner' || !Array.isArray(doc.setups || doc.items)) { console.log('Übersprungen (kein Hallenplaner-Plan): ' + f); return; }
  const setups = doc.setups || [{ name: 'Aufbau 1', items: doc.items }];
  let stationen = 0;
  setups.forEach(function (s) {
    const nrs = {};
    (s.items || []).forEach(function (it) { if (it && it.type === 'equip' && String(it.number || '').trim()) nrs[String(it.number).trim()] = 1; });
    stationen = Math.max(stationen, Object.keys(nrs).length);
  });
  liste.push({ datei: f, titel: String(doc.title || f.replace(/\.json$/i, '')), halle: beschreibeHalle(doc),
    aufbauten: setups.map(function (s) { return String(s.name || ''); }), stationen: stationen });
});

fs.writeFileSync(path.join(DIR, 'index.json'), JSON.stringify({ app: 'hallenplaner-vorlagen', version: 1, vorlagen: liste }, null, 2) + '\n', 'utf8');
console.log('stundenvorlagen/index.json: ' + liste.length + (liste.length === 1 ? ' Vorlage' : ' Vorlagen'));
liste.forEach(function (v) { console.log('  ' + v.datei + ' – ' + v.titel); });
