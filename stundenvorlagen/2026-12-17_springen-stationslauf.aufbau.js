// Stationslauf „Springen“, 2. Klasse – Hallendrittel 1 (x 0–15 m, y 0–27 m)
// Erzeugt mit: node aufbauten/2026-12-17_springen-stationslauf.aufbau.js
const { neuerPlan } = require('../.claude/skills/stundenaufbau/werkzeug.js');

const plan = neuerPlan({ titel: 'Springen – Stationslauf (Kl. 2)', halle: 'dreifach', bereich: '1',
  sportarten: { handball: false, basketball: false, volleyball: false, badminton: false } });

// ---------------------------------------------------------------- Aufwärmen
const auf = plan.aufbau('Aufwärmen');
// Hütchen-Viereck für Hüpfspiele (Froschhüpfen, Hampelmann, Storchenlauf)
[[3, 5], [12, 5], [12, 22], [3, 22]].forEach(([x, y]) => auf.geraet('huetchen', x, y));
auf.pfeil(4, 5, 11, 5);
auf.pfeil(12, 6, 12, 21);
auf.pfeil(11, 22, 4, 22);
auf.pfeil(3, 21, 3, 6);

// ---------------------------------------------------------------- Hauptteil
const a = plan.aufbau('Hauptteil: Stationen');

// Station 1 – Kastensprung auf den Weichboden (Sprungrichtung zur Hallenmitte)
a.station(1, 'Kastensprung', s => {
  s.geraet('langbank', 4, 3.5, { drehung: 90 });
  s.geraet('kasten', 4, 5.85, { drehung: 90, teile: 3 });
  s.geraet('weichboden', 4, 8.3, { drehung: 90 });
  s.pfeil(4, 1.6, 4, 2.0);
  s.pfeil(5.6, 9.2, 5.6, 2.4, { gestrichelt: true, farbe: '#6b7280' }); // Rückweg
});

// Station 2 – Reifenbahn „Himmel und Hölle“ (1-2-1-2-1-2-1)
a.station(2, 'Reifenbahn', s => {
  const x = 11, d = 0.4;
  [2.5, 3.3, 4.1, 4.9, 5.7, 6.5, 7.3].forEach((y, i) => {
    if (i % 2 === 0) s.geraet('reifen', x, y);
    else { s.geraet('reifen', x - d, y); s.geraet('reifen', x + d, y); }
  });
  s.pfeil(11, 1.4, 11, 2.0);
  s.pfeil(12.6, 7.8, 12.6, 2.2, { gestrichelt: true, farbe: '#6b7280' });
});

// Station 3 – Krokodilfluss (Fluss wird von links nach rechts breiter: 0,4 m → 1,6 m)
a.station(3, 'Krokodilfluss', s => {
  s.geraet('sprungseil', 3.25, 14.0);
  s.geraet('sprungseil', 5.75, 14.0);
  const w = 13.5; // Neigung des zweiten Ufers
  s.geraet('sprungseil', 3.25, 14.7, { drehung: w });
  s.geraet('sprungseil', 5.75, 15.3, { drehung: w });
  s.pfeil(4.5, 11.6, 4.5, 13.6);                     // Anlauf
});

// Station 4 – Luftballon-Zielsprung (Zauberschnur mit Ballons in verschiedenen Höhen)
a.station(4, 'Luftballon-Zielsprung', s => {
  s.geraet('hochsprung', 4.5, 21.5, { text: 'Zauberschnur mit Luftballons' });
  s.pfeil(4.5, 25.2, 4.5, 22.3); // Anlauf von der Wand weg
});

// Station 5 – Bodenschlange (zwei Kinder bewegen das Langseil am Boden)
a.station(5, 'Bodenschlange', s => {
  s.geraet('sprungseil', 11, 22, { laenge: 4, text: 'Langseil' });
  s.geraet('huetchen', 8.7, 22);
  s.geraet('huetchen', 13.3, 22);
  s.pfeil(11, 24.5, 11, 22.6, { beide: true });
});

// Treffpunkt für den Stationswechsel
a.kreis(11, 14.5, 1.5, { farbe: '#2b9348', zone: true });

plan.speichern('aufbauten/2026-12-17_springen-stationslauf.json');
