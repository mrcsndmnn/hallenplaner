---
name: stundenaufbau
description: Erstellt aus einer Stundenbeschreibung (z. B. Stationslauf, Gerätelandschaft, Aufwärmen) direkt eine Plan-Datei (.json) für den Hallenplaner, die man im Planer öffnet. Verwenden, wenn ein Geräteaufbau für eine Sportstunde geplant, gezeichnet oder als Hallenplan erstellt werden soll.
---

# Geräteaufbau für eine Sportstunde erstellen

Ziel: Aus der Beschreibung einer Stunde entsteht eine Plan-Datei, die man im Hallenplaner über **„Öffnen“** lädt. Dort lässt sich alles weiter verschieben, in 3D ansehen und mit Material, Plan und Stationskarten ausdrucken.

Die App selbst (`index.html`, `js/`, `css/`) wird dabei **nicht** verändert. Es entstehen nur Dateien im Ordner `aufbauten/`.

## Ablauf

1. **Klären, was fehlt.** Kurz nachfragen, aber nur, wenn es nicht schon in der Anfrage steht:
   - Halle: Dreifachhalle (45 × 27 m), 1-Fach-Halle (27 × 15 m) oder eigene Maße
   - Bereich: ganze Halle oder welches Hallendrittel (1, 2, 3)
   - Klasse/Alter, Zahl der Kinder, Zahl der Stationen
   - Gibt es Geräte, die fehlen oder nur begrenzt da sind (z. B. nur ein Weichboden)?
   - Welche Aufbauten: nur Hauptteil oder auch Aufwärmen/Abschluss?

   Ohne Antwort gelten diese Annahmen: Dreifachhalle, Hallendrittel 1, ein Aufbau „Hauptteil“, Spielfeldlinien ausgeblendet. Die Annahmen bei der Übergabe nennen.
2. **Geräte nachschlagen:** `node .claude/skills/stundenaufbau/werkzeug.js geraete` zeigt die Kürzel, Maße und Höhen aus `js/equipment.js`. Nur diese Kürzel verwenden.
3. **Grundriss planen** (siehe „Planungsregeln“): Stationen auf die Fläche verteilen, Sprung- und Laufrichtungen festlegen, Koordinaten in Metern ausrechnen.
4. **Aufbau-Skript schreiben:** `aufbauten/JJJJ-MM-TT_kurzname.aufbau.js` (Vorlage unten). Das Datum ist der Tag der Stunde oder, wenn er nicht bekannt ist, der heutige Tag.
5. **Ausführen:** `node aufbauten/JJJJ-MM-TT_kurzname.aufbau.js`. Das Werkzeug lädt die echten Planer-Dateien, prüft den Aufbau und schreibt `aufbauten/JJJJ-MM-TT_kurzname.json`.
   - Bei **FEHLER** (Gerät außerhalb der Halle oder des Bereichs, Stationen überschneiden sich) das Skript korrigieren und neu ausführen.
   - **Hinweise** (Abstand zu Wand, Vorhang oder Nachbarstation) entweder durch Umbauen beheben oder bei der Übergabe begründen.
6. **Optional ansehen:** Wenn Chrome verfügbar ist, kann man den Planer über einen lokalen Server öffnen, den Plan mit `HP.state.load(json)` laden und ein Bildschirmfoto machen. Damit prüft man, ob der Aufbau so aussieht wie gedacht.
7. **Übergabe:**
   - Pfad der `.json`-Datei
   - Materialliste je Station (gibt das Werkzeug aus)
   - kurze Beschreibung jeder Station mit Aufgabe, Variante leichter/schwerer und Sicherheitshinweis
   - Hinweis zum Öffnen: Planer → „Öffnen“ → Datei wählen; Stationskarten unter „Drucken“ → „Stationskarten“
   - Plan-Dateien nur committen, wenn der Nutzer das möchte, denn GitHub Pages veröffentlicht alles aus `main` (`aufbauten/` steht deshalb in der `.gitignore`)
8. **Als Stundenvorlage veröffentlichen** (nur auf Wunsch, nach Prüfung durch den Nutzer): `.json` und `.aufbau.js` nach `stundenvorlagen/` kopieren, dann `node stundenvorlagen/liste-erzeugen.js` ausführen (aktualisiert `stundenvorlagen/index.json`) und alles committen. Im Planer erscheint die Vorlage dann unter „Stundenvorlagen“; sie wird dort immer als Kopie geöffnet. Dateinamen nur mit a–z, 0–9, `-`, `_`.

## Koordinaten

- Alle Maße in **Metern**. Der Nullpunkt liegt in der **linken oberen Hallenecke**. `x` läuft entlang der Hallenlänge nach rechts, `y` entlang der Breite nach unten.
- Dreifachhalle 45 × 27 m mit Trennvorhängen bei x = 15 und x = 30:
  - Drittel 1: x 0–15
  - Drittel 2: x 15–30
  - Drittel 3: x 30–45
  - y jeweils 0–27
- 1-Fach-Halle: 27 × 15 m, ohne Vorhänge.
- Bei Geräten und Zonen sind `x, y` der **Mittelpunkt**. `laenge` liegt ohne Drehung entlang x, `breite` entlang y.
- `drehung` in Grad, im Uhrzeigersinn. Bei `drehung: 90` liegt die Länge entlang y, zum Beispiel eine Langbank „von oben nach unten“.
- Wenn Geräte hintereinander stehen (z. B. Bank → Kasten → Weichboden), die Mittelpunkte aus den halben Längen ausrechnen und etwa 0,1 m Luft lassen.

## Werkzeug (`werkzeug.js`)

```js
const { neuerPlan } = require('../.claude/skills/stundenaufbau/werkzeug.js');

const plan = neuerPlan({
  titel: 'Springen – Stationslauf (Kl. 2)',
  halle: 'dreifach',            // 'dreifach' | 'einfach' | 'eigen' (dann laenge, breite, teile)
  bereich: '1',                 // 'all' oder Nummer des Hallenteils
  sportarten: { handball: false, basketball: false, volleyball: false, badminton: false }, // Linien ausblenden
  // spielfelder: false         // Spielfelder gar nicht einfügen
});

const a = plan.aufbau('Hauptteil: Stationen');   // jeder Aufbau = eigener Reiter im Planer

a.station(1, 'Kastensprung', s => {               // Nummer → Stationskarte, Name → Beschriftung am ersten Gerät
  s.geraet('langbank', 4, 3.5, { drehung: 90 });
  s.geraet('kasten', 4, 5.85, { drehung: 90, teile: 3 });
  s.geraet('weichboden', 4, 8.3, { drehung: 90 });
  s.pfeil(4, 1.6, 4, 2.0);                                         // Laufrichtung
  s.pfeil(5.6, 9.2, 5.6, 2.4, { gestrichelt: true, farbe: '#6b7280' }); // Rückweg
});

a.kreis(11, 14.5, 1.5, { farbe: '#2b9348', zone: true });          // Treffpunkt (ohne Station)
plan.speichern('aufbauten/2026-12-17_springen.json');
```

| Aufruf | Zweck | Optionen |
|---|---|---|
| `geraet(kind, x, y, o)` | Gerät aus dem Katalog | `drehung`, `laenge`, `breite`, `teile` (Kasten 1–8), `hoehe` (3D), `text` (Beschriftung), `farbe`, `ohneNummer`, `gesperrt` |
| `pfeil(x1, y1, x2, y2, o)` | Laufweg mit Spitze am Ende | `beide`, `gestrichelt`, `farbe`, `breite` |
| `linie(x1, y1, x2, y2, o)` | Linie, z. B. Absprunglinie | `farbe`, `breite`, `gestrichelt` |
| `zone(x, y, w, h, o)` | halbdurchsichtige Fläche (Landezone, Wartebereich) | `farbe`, `drehung`, `gestrichelt` |
| `rahmen(x, y, w, h, o)` | Rechteck ohne Füllung | wie `zone` |
| `kreis(x, y, r, o)` | Kreis, mit `zone: true` gefüllt | `farbe`, `gestrichelt` |

- Innerhalb von `a.station(nr, name, s => …)` bekommt jedes Gerät die Stationsnummer. Gleiche Nummer bedeutet im Planer eine Station; daraus entstehen Stationskarten und Materialliste.
- Geräte, die nicht zu einer Station gehören, mit `a.geraet(…)` direkt am Aufbau einfügen.
- Farben aus der Hallenpalette: `#1d5fd1` blau, `#d62828` rot, `#f08c00` orange, `#f5c400` gelb, `#2b9348` grün, `#ffffff` weiß, `#111827` schwarz, `#7c3aed` lila. Pfeile für Laufwege sind blau, Rückwege grau gestrichelt (`#6b7280`).

## Planungsregeln

- **Sicherheit zuerst:**
  - Großgeräte mindestens 1 m von Wänden und Trennvorhängen entfernt.
  - Landeflächen und Weichböden mindestens 2 m von der Wand.
  - Sprung- und Landerichtung immer **von der Wand weg**, zur Hallenmitte hin, nie auf den Vorhang oder eine Nachbarstation zu.
- **Abstand zwischen Stationen** mindestens 1,5–2 m. Anlauf-, Lande- und Rückwege dürfen sich nicht kreuzen.
- **Weichboden** ist die Landefläche nach Tiefsprüngen. Kasten oder Bank davor so stellen, dass die Kinder mittig auf den Weichboden springen.
- **Grundschule:** Kasten mit 2–3 Teilen (Kl. 1–2) bzw. 3–4 Teilen (Kl. 3–4), Aufstieg über eine Langbank oder ein Kastenteil. Minitrampolin nur als Station, an der die Lehrkraft steht, mit Weichboden dahinter.
- **Lehrkraft:** Stationen mit Absprung aus der Höhe (Kasten, Trampolin) nicht nebeneinander. Sie sollen von einem Punkt aus gut sichtbar sein; diesen Punkt in der Übergabe nennen.
- **Organisation:** Laufrichtung je Station mit einem Pfeil, Rückweg gestrichelt. Treffpunkt bzw. Wartebereich als grüne Zone. Stationen im Uhrzeigersinn nummerieren, damit der Wechsel einfach ist.
- **Material realistisch halten:** eine Schulhalle hat meist 1–2 Weichböden, 2–3 Kästen, 4–6 Langbänke und 10–20 Reifen. Bei Knappheit Alternativen vorschlagen.
- **Langbank eingehängt** (`langbank_schraeg`): Das hohe Ende liegt ohne Drehung rechts (+x). An der oberen Wand also `drehung: 270`, `hoehe` = Höhe des eingehängten Endes. Matten auf beiden Seiten.
- **Geräte ohne eigenes Symbol** mit dem nächstpassenden Gerät und einer Beschriftung (`text`) darstellen:

| Gewünscht | Darstellen mit |
|---|---|
| Zauberschnur, Gummiband, Luftballons an Schnur | `hochsprung` (Länge frei) + `text` |
| Langseil | `sprungseil` mit `laenge` |
| Teppichfliesen, Inseln | `teller` oder `turnmatte` (klein) |
| Schaumstoffhürden, Kartons | `kastendeckel` oder `huetchen` + `text` |
| Fluss/Graben | zwei `sprungseil`, eines leicht gedreht (Fluss wird breiter) |
| Absprunglinie | `linie` (rot) |

## Beispiel

`stundenvorlagen/2026-12-17_springen-stationslauf.aufbau.js` ist ein vollständiges Beispiel: ein Stationslauf „Springen“ für Klasse 2 in Hallendrittel 1 mit den Aufbauten „Aufwärmen“ und „Hauptteil“. Neue Aufbauten am besten danach anlegen.
