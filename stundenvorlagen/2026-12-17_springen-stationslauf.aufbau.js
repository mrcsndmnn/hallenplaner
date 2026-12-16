// Stationslauf „Springen“, 2. Klasse – 1-Fach-Halle (x 0–27 m, y 0–15 m)
// Erzeugt mit: node stundenvorlagen/2026-12-17_springen-stationslauf.aufbau.js
const { neuerPlan } = require('../.claude/skills/stundenaufbau/werkzeug.js');

const plan = neuerPlan({ titel: 'Springen – Stationslauf (Kl. 2)', halle: 'einfach', bereich: 'all',
  sportarten: { handball: false, basketball: false, volleyball: false, badminton: false } });

// ---------------------------------------------------------------- Aufwärmen
const auf = plan.aufbau('Aufwärmen');
// Hütchen-Viereck für die Tiersprünge, Laufrichtung im Uhrzeigersinn
[[3, 2.5], [24, 2.5], [24, 12.5], [3, 12.5]].forEach(([x, y]) => auf.geraet('huetchen', x, y));
auf.pfeil(4, 2.5, 23, 2.5);
auf.pfeil(24, 3.5, 24, 11.5);
auf.pfeil(23, 12.5, 4, 12.5);
auf.pfeil(3, 11.5, 3, 3.5);

// ---------------------------------------------------------------- Hauptteil
const a = plan.aufbau('Hauptteil: Stationen');

// Station 1 – Kastensprung auf den Weichboden (Sprungrichtung zur Hallenmitte)
a.station(1, 'Kastensprung', s => {
  s.geraet('langbank', 3.5, 3.5, { drehung: 90 });
  s.geraet('kasten', 3.5, 5.85, { drehung: 90, teile: 3 });
  s.geraet('weichboden', 3.5, 8.3, { drehung: 90 });
  s.pfeil(3.5, 1.6, 3.5, 2.0);
  s.pfeil(5.1, 9.2, 5.1, 2.4, { gestrichelt: true, farbe: '#6b7280' }); // Rückweg
});

// Station 2 – Reifenbahn „Himmel und Hölle“ (1-2-1-2-1-2-1), gehüpft wird nach rechts
a.station(2, 'Reifenbahn', s => {
  const y = 3, d = 0.4;
  [9.0, 9.8, 10.6, 11.4, 12.2, 13.0, 13.8].forEach((x, i) => {
    if (i % 2 === 0) s.geraet('reifen', x, y);
    else { s.geraet('reifen', x, y - d); s.geraet('reifen', x, y + d); }
  });
  s.pfeil(7.9, 3, 8.5, 3);
  s.pfeil(14.3, 4.6, 8.7, 4.6, { gestrichelt: true, farbe: '#6b7280' }); // Rückweg
});

// Station 3 – Krokodilfluss (Fluss wird von links nach rechts breiter: 0,4 m → 1,6 m)
a.station(3, 'Krokodilfluss', s => {
  s.geraet('sprungseil', 19.75, 5.0);
  s.geraet('sprungseil', 22.25, 5.0);
  const w = 13.5; // Neigung des zweiten Ufers
  s.geraet('sprungseil', 19.75, 5.7, { drehung: w });
  s.geraet('sprungseil', 22.25, 6.3, { drehung: w });
  s.pfeil(21, 2.0, 21, 4.6);                                               // Anlauf zur Hallenmitte
  s.pfeil(24.6, 7.2, 24.6, 2.0, { gestrichelt: true, farbe: '#6b7280' }); // Rückweg
});

// Station 4 – Bankhüpfen (zwei Bänke, damit zwei Kinder gleichzeitig üben)
a.station(4, 'Bankhüpfen', s => {
  s.geraet('langbank', 21, 9.8);
  s.geraet('langbank', 21, 11.8);
  s.pfeil(18.0, 10.8, 18.9, 10.8);                                         // Start an den Bankenden
  s.pfeil(22.9, 13.2, 19.1, 13.2, { gestrichelt: true, farbe: '#6b7280' }); // Rückweg
});

// Station 5 – Bodenschlange (zwei Kinder bewegen das Langseil am Boden)
a.station(5, 'Bodenschlange', s => {
  s.geraet('sprungseil', 12, 11.5, { laenge: 4, text: 'Langseil' });
  s.geraet('huetchen', 9.7, 11.5);
  s.geraet('huetchen', 14.3, 11.5);
  s.pfeil(12, 9.0, 12, 10.9, { beide: true });
});

// Treffpunkt für den Stationswechsel (Wechsel im Uhrzeigersinn: 1 → 2 → 3 → 4 → 5)
a.kreis(7, 12.2, 1.4, { farbe: '#2b9348', zone: true });

plan.speichern('aufbauten/2026-12-17_springen-stationslauf.json');
