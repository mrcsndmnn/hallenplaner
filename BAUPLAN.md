# Hallenplaner – Bauplan für Claude Code

Browserbasierter Editor zum Planen von Geräteaufbauten in der Sporthalle.
Zielgeräte: **Laptop (Maus + Tastatur)** und **Tablet (Touch)**.
Stand: Dezember 2026 · Status: Prototyp gebaut (Schritte 1–9 umgesetzt, inkl. 3D-Ansicht)

---

## 1. Ziel des Prototyps

- Draufsicht einer Standard-Sporthalle, maßstabsgetreu in Metern
- Spielfeldlinien für **Handball, Volleyball, Basketball und Badminton** als Vorlage
- Linien **einfügen, umfärben, verschieben, löschen** (einzeln oder als ganzes Feld)
- **Grundausstattung an Sportgeräten** einfügen, verschieben, drehen, skalieren
- Aufbauten speichern, laden, als Bild exportieren und drucken
- Läuft **offline per Doppelklick** auf `index.html` – ohne Installation und ohne Server

---

## 2. Technische Entscheidungen

| Thema | Entscheidung | Begründung |
|---|---|---|
| Plattform | HTML + CSS + JavaScript, kein Build-Tool | einfach, überall lauffähig |
| Zeichenfläche | **Konva.js** (Canvas) | Verschieben/Drehen/Skalieren (Transformer) und Touch bereits eingebaut |
| Einbindung | `konva.min.js` **lokal im Ordner** `lib/` | funktioniert offline |
| Skripte | klassische `<script>`-Tags, **keine ES-Module** | ES-Module werden über `file://` blockiert |
| Datenmodell | alle Maße intern in **Metern**, Umrechnung über `pxPerMeter` | Maßstab und Zoom unabhängig von Daten |
| Speichern | JSON-Datei (Download/Upload) + Autosave in `localStorage` | Austausch zwischen Laptop und Tablet über Datei |
| Export | PNG (`stage.toDataURL({pixelRatio: 3})`) und Druckansicht | Aushang, Stundenentwurf |

### Ordnerstruktur

```
hallenplaner/
├── index.html
├── css/style.css
├── lib/konva.min.js
├── lib/three.min.js
├── js/
│   ├── config.js       // Hallenmaße, Farben, Raster
│   ├── fields.js       // Feldgeometrien (Handball, Volleyball, Basketball, Badminton)
│   ├── equipment.js    // Gerätekatalog mit Maßen und Zeichenfunktionen
│   ├── state.js        // Datenmodell, Undo/Redo, Speichern/Laden
│   ├── editor.js       // Auswahl, Transformer, Raster, Einrasten
│   ├── view3d.js       // 3D-Ansicht (Three.js)
│   ├── ui.js           // Werkzeugleiste, Eigenschaften-Panel, Gerätepalette
│   └── app.js          // Start, Verdrahtung
└── CLAUDE.md           // Kurzfassung dieses Bauplans für Claude Code
```

---

## 3. Die Halle

**Standard: Dreifeldhalle 27 × 45 m** (übliche Schulsporthalle nach DIN 18032; nur sie fasst ein Handballfeld).

- Hallenwand als dicker grauer Rahmen
- **Hallenteilung**: Trennvorhänge bei 15 m und 30 m (gestrichelt, ein-/ausblendbar)
- Option „nur ein Hallendrittel“ (15 × 27 m) als Ansicht
- Hallenmaße in `config.js` änderbar, damit später die eigene Halle eingetragen werden kann

---

## 4. Spielfelder (Vorlagen)

Linienbreite 5 cm. Jedes Feld ist eine **Gruppe**: als Ganzes verschieb- und um 90° drehbar, Farbe für das ganze Feld änderbar, nach „Gruppe auflösen“ auch einzelne Linien bearbeitbar.

**Farbvorschlag (änderbar):** Handball blau · Basketball rot · Volleyball gelb/orange · Badminton grün · Hallenteilung grau gestrichelt

### Handball 40 × 20 m
- Seiten-, Tor- und Mittellinie
- Torraumlinie (6 m): 3 m gerade Linie parallel zur Torlinie, an beiden Enden Viertelkreise mit r = 6 m um die Innenkante der Torpfosten
- Freiwurflinie (9 m): gleiche Form mit r = 9 m, **gestrichelt** (15 cm Strich / 15 cm Lücke), endet an der Seitenlinie
- 7-m-Linie: 1 m lang, 7 m vor dem Tor
- Torwartgrenzlinie: 15 cm, 4 m vor dem Tor
- Tor 3 m breit (als Gerät separat setzbar)
- Platzierung: mittig in der Halle

### Basketball 28 × 15 m (FIBA)
- Seiten-, End- und Mittellinie, Mittelkreis r = 1,80 m
- Zone: 4,90 m breit, 5,80 m tief (Endlinie bis Freiwurflinie)
- Freiwurfkreis r = 1,80 m um die Mitte der Freiwurflinie
- Dreipunktlinie: Bogen r = 6,75 m um den Korbmittelpunkt (1,575 m vor der Endlinie), seitlich gerade Linien 0,90 m innerhalb der Seitenlinie
- No-Charge-Halbkreis r = 1,25 m
- Platzierung: mittig in der Halle

### Volleyball 18 × 9 m
- Seiten-, Grund- und Mittellinie, Angriffslinien 3 m beiderseits der Mittellinie
- Platzierung: **3 Felder quer**, je eines mittig in jedem Hallendrittel

### Badminton 13,40 × 6,10 m
- Außenlinien (Doppel), Einzel-Seitenlinien 0,46 m innen
- Vordere Aufschlaglinie 1,98 m vom Netz
- Hintere Aufschlaglinie Doppel 0,76 m vor der Grundlinie
- Mittellinie von der vorderen Aufschlaglinie bis zur Grundlinie
- Platzierung: **2 Felder quer pro Hallendrittel** (6 Felder gesamt)

> Die Anordnung ist ein Vorschlag. Sie wird später an die echte Halle angepasst.

**Sichtbarkeit:** Pro Sportart ein Schalter (ein-/ausblenden), damit das Bild für die Stunde übersichtlich bleibt.

---

## 5. Freie Linien

- Werkzeug „Linie“: Start und Ende per Klick bzw. Antippen
- Werkzeuge „Rechteck“ und „Kreis“ für eigene Markierungen
- Eigenschaften: Farbe (Farbpalette mit 8 Hallenfarben + freie Auswahl), Breite, durchgezogen/gestrichelt
- Endpunkte als große Ziehpunkte (Touch-tauglich)

---

## 6. Gerätekatalog (Grundausstattung)

Draufsicht als vereinfachte, gut erkennbare Symbole mit Beschriftung. Maße sind **Richtwerte** und sollen später durch die Maße der eigenen Geräte ersetzt werden (alle in `equipment.js`).

### Großgeräte
| Gerät | Draufsicht (ca.) | Darstellung |
|---|---|---|
| Weichbodenmatte | 3,00 × 2,00 m | blaues Rechteck, abgerundet |
| Turnmatte | 2,00 × 1,00 m | grünes/blaues Rechteck |
| Langbank (Turnbank) | 3,00 × 0,30 m | Holzfarbe, mit Fußandeutung |
| Langbank eingehängt | 3,00 × 0,30 m | wie Langbank, Pfeile zeigen bergauf, hohes Ende mit Haken |
| Kleiner Kasten | 0,50 × 0,50 m | Holzseiten, oben gepolstert |
| Sprungkasten | 1,50 × 0,80 m | trapezförmig, Holzfarbe, Teilanzahl beschriftbar |
| Kastendeckel / Kastenoberteil | 1,40 × 0,40 m | Lederfarbe |
| Bock | 0,60 × 0,40 m (Füße ca. 0,90 × 0,70 m) | Lederkörper mit vier Füßen |
| Sprungbrett (Reuther) | 1,20 × 0,60 m | Keilform |
| Minitrampolin | 1,20 × 1,20 m | Rahmen mit Sprungtuch |
| Barren | 3,50 × 1,50 m | zwei Holme mit Gestell |
| Reck | 2,40 m Stange + Abspannung | Linie mit Spannseilen |
| Sprossenwand | 1,00 × 0,15 m | an der Wand, Leiterdarstellung |
| Ringe / Taue | Ø 0,30 m | Deckengerät, Symbol mit Kreis |
| Handballtor | 3,00 × 1,00 m | Tor mit Netzandeutung |
| Kleinfeldtor | 1,20 × 0,60 m | wie Handballtor, kleiner |
| Basketballkorb | Brett 1,80 m breit | an der Wand/Endlinie |
| Netzpfosten mit Netz | variabel | zwei Pfosten + Netzlinie, Länge ziehbar |
| Hochsprungständer | 2 × Ø 0,40 m | Paar mit Latte |

### Kleingeräte
| Gerät | Draufsicht (ca.) |
|---|---|
| Hütchen / Pylone | Ø 0,25 m |
| Markierungsteller | Ø 0,20 m |
| Reifen | Ø 0,75 m |
| Ball | Ø 0,22 m |
| Medizinball | Ø 0,30 m |
| Sprungseil | 2,50 m (Linie) |
| Stange / Slalomstange | Ø 0,10 m |
| Rollbrett | 0,60 × 0,40 m |
| Kegel | Ø 0,10 m |
| Kiste | 0,60 × 0,40 m |
| Eimer | Ø 0,30 m |

**Funktionen für Geräte:**
- Einfügen per Antippen in der Palette (erscheint in der Mitte des sichtbaren Bereichs) oder per Ziehen auf die Halle
- Verschieben, Drehen (Einrasten in 15°-Schritten, mit Taste/Schalter abschaltbar), Skalieren
- Option „Originalmaß“: setzt die Größe auf das Katalogmaß zurück
- Beschriftung (z. B. „Station 3“), Farbe, Nummer
- Duplizieren, Sperren, nach vorne/nach hinten

---

## 7. Bedienung Laptop und Tablet

| Aktion | Laptop | Tablet |
|---|---|---|
| Auswählen | Klick | Antippen |
| Verschieben | Ziehen | Ziehen mit einem Finger |
| Drehen/Skalieren | Transformer-Griffe | **große Griffe (mind. 24 px)** |
| Zoomen | Mausrad / Strg + Mausrad | Zwei-Finger-Pinch |
| Ansicht verschieben | Leertaste + Ziehen oder mittlere Maustaste | Zwei-Finger-Ziehen |
| Löschen | Entf | Mülleimer-Knopf |
| Rückgängig/Wiederholen | Strg+Z / Strg+Y | Knöpfe in der Werkzeugleiste |
| Duplizieren | Strg+D | Knopf |
| Feinverschieben | Pfeiltasten (Shift = 1 m) | – |

Wichtig:
- **Jede Funktion muss über Knöpfe erreichbar sein**, nicht nur per Tastatur oder Rechtsklick
- Keine Hover-Effekte als einzige Information
- Knöpfe mindestens 44 × 44 px
- Layout: Werkzeugleiste oben, Gerätepalette links (einklappbar), Eigenschaften rechts bzw. unten im Hochformat
- Hoch- und Querformat am Tablet unterstützen
- `touch-action: none` auf der Zeichenfläche, damit der Browser nicht selbst zoomt oder scrollt

---

## 8. Raster, Speichern, Export

- Raster 0,5 m (ein-/ausblendbar), Einrasten optional
- Maßstabsleiste (z. B. „5 m“) unten links
- Ebenen: **Hallenlinien** (sperrbar, damit beim Geräteaufbau nichts verrutscht) und **Geräte**
- Undo/Redo mit mindestens 50 Schritten
- Speichern als `.json` (Dateiname mit Datum und Titel), Laden per Dateiauswahl
- Autosave in `localStorage` (mit try/catch)
- Titelfeld für den Aufbau (z. B. „Klasse 5 – Gerätelandschaft Springen“)
- Export als PNG und Druckansicht (Querformat A4, mit Titel)

---

## 9. Umsetzungsschritte für Claude Code

Jeder Schritt wird einzeln beauftragt, getestet (Laptop **und** Tablet) und erst dann folgt der nächste.

**Schritt 1 – Grundgerüst** ✅
Ordnerstruktur, `index.html`, Konva lokal eingebunden, Halle 27 × 45 m mit Wand und Hallenteilung, Zoom und Verschieben der Ansicht (Maus + Touch), Maßstabsleiste.
*Fertig, wenn:* Die Halle füllt den Bildschirm, lässt sich zoomen und verschieben – am Laptop und am Tablet.

**Schritt 2 – Spielfelder** ✅
`fields.js` mit allen vier Feldern nach Abschnitt 4, Gruppen, Sichtbarkeitsschalter pro Sportart, Standardfarben.
*Fertig, wenn:* Alle Felder liegen maßstabsgetreu richtig und lassen sich einzeln ein-/ausblenden.

**Schritt 3 – Linien bearbeiten** ✅
Auswahl, Farbe/Breite/Strichart ändern, verschieben, löschen, Gruppe auflösen, freie Linien/Rechtecke/Kreise zeichnen, Ebene „Hallenlinien“ sperren.
*Fertig, wenn:* Jede Linie per Touch auswählbar und änderbar ist.

**Schritt 4 – Geräte** ✅
`equipment.js` mit dem Katalog aus Abschnitt 6, Gerätepalette, Einfügen, Transformer (Verschieben, Drehen, Skalieren), Beschriftung, Duplizieren.
*Fertig, wenn:* Eine Gerätelandschaft mit 10 Geräten lässt sich am Tablet flüssig aufbauen.

**Schritt 5 – Komfort** ✅
Undo/Redo, Raster und Einrasten, Tastenkürzel, Eigenschaften-Panel, Hoch-/Querformat.

**Schritt 6 – Speichern und Export** ✅
JSON speichern/laden, Autosave, PNG-Export, Druckansicht.

### 3D-Ansicht

Geplant wird weiter in 2D; die 3D-Ansicht zeigt denselben Aufbau räumlich. Sie wird **aus dem Datenmodell erzeugt** (Grundformen statt fertiger 3D-Modelle), braucht keine Grafikvorlagen und läuft offline.

| Thema | Entscheidung | Begründung |
|---|---|---|
| Bibliothek | **Three.js r160**, `lib/three.min.js` (klassische Datei) | letzte Version ohne Modulzwang – läuft per Doppelklick über `file://` |
| Geräte | aus Quadern, Zylindern, Kegeln usw. zusammengesetzt (`js/view3d.js`) | leicht, schnell auf dem Tablet, Maße folgen automatisch dem 2D-Plan |
| Höhen | Feld `height` je Gerät in `equipment.js`, im Eigenschaften-Panel pro Gerät änderbar; Kasten: 0,20 m je Teil | eigene Geräte später eintragbar |
| Boden | Spielfeldlinien als Bodenbild aus denselben Feldgeometrien | 2D und 3D zeigen immer dieselben Linien |
| Darstellung | Wände von innen sichtbar (Blick von außen geht durch die vordere Wand), Trennvorhänge halbdurchsichtig, Schatten | Übersicht und Raumgefühl |

**Schritt 7 – 3D-Halle** ✅
Umschalter 2D/3D in der Werkzeugleiste, Hallenboden mit allen Linien, Wände, Prallschutz, Trennvorhänge, Kamera (ein Finger/Maus: drehen · zwei Finger/rechte Maustaste/Umschalt: verschieben · Pinch/Mausrad: zoomen), Ansichten „Schräg“, „Von oben“, „Tribüne“.

**Schritt 8 – Großgeräte in 3D** ✅
Alle Großgeräte als 3D-Körper mit Höhen (Kasten nach Teilezahl, Reck, Barren, Tore mit Netz, Basketballkorb, Netzanlage, Ringe/Tau von der Decke …). Gerät antippen wählt es aus; Änderungen im Eigenschaften-Panel erscheinen sofort in 3D.

**Schritt 9 – Kleingeräte, Beschriftung, Schülerblick, Export** ✅
Kleingeräte in 3D, Beschriftung und Nummer schweben über dem Gerät, „Schülerblick“ (Standort antippen, Augenhöhe 1,40 m, Umschauen durch Ziehen), „Bild“ und „Drucken“ verwenden in der 3D-Ansicht das 3D-Bild.

**Ergänzungen (Dezember 2026)** ✅
- Neue Geräte: **Langbank umgedreht** (Sitzfläche unten, Füße und Laufbalken oben), **Kastenmittelteil** (offener Rahmen), **Kastenoberteil umgedreht** (Leder unten, Öffnung oben)
- Hallentyp **1-Fach-Halle** 27 × 15 m (Größe eines Hallendrittels) mit eigener Feldvorlage (1 × Volleyball, 2 × Badminton). Der Wechsel des Hallentyps ersetzt nur die Spielfelder; Geräte und eigene Linien bleiben, Rückgängig ist möglich.
- **Stapeln:** Überlappen sich Geräte im Plan, liegt in 3D das spätere (weiter vorne liegende) auf dem früheren. Auflagen sind Matten, Bänke, Kastenteile, Bock und Sprungbrett; Wand-, Decken- und Standgeräte (Tore, Reck, Netz, Ringe …) stehen immer auf dem Boden. Unterscheidbarkeit: abgerundete Matten mit Naht, dunkle Kanten, gleichfarbige Lagen abwechselnd aufgehellt; in 2D Schatten und Lagen-Nummer, im Eigenschaften-Panel „Liegt auf …“.
- **Bild-Export mit Formatwahl:** Ausschnitt „Gewählter Hallenbereich“ oder „Wie am Bildschirm“; Format „Automatisch“ (Seitenverhältnis des Ausschnitts) oder A4/A3, 4:3, 3:2, 16:9, 1:1 mit Ausrichtung Auto/Quer/Hoch. Das Bild wird dabei nur erweitert, nie beschnitten (Nachbarbereiche abgedunkelt); Live-Vorschau mit Pixelgröße, Auswahl wird gemerkt.
- **Halle leeren** und **Materialliste** (anzeigen, mit Abhak-Kästchen drucken, als Text kopieren) – jeweils für den aktuellen Bereich. Optional mit dem Plan: beim Drucken (neben dem Plan / eigene Seite) und im Bild-Export.

**Erweiterungen (Dezember 2026, zweite Runde)** ✅
- **Maße als Standard** je Gerät (Browser-Speicher `hallenplaner.equipStd`), Werksmaß wiederherstellbar
- **Pfeile** (Laufwege) und **Zonen** (gefüllte Rechtecke/Kreise), auch in 3D
- **Mehrfachauswahl** mit Ausrichten/Verteilen, **eigene Stationen** als Vorlage (`hallenplaner.templates`), **Hilfslinien und Abstandsanzeige** beim Ziehen
- **Mehrere Aufbauten** je Datei, Materialliste über alle Aufbauten (Höchstbedarf), **Stationskarten**, Hinweis auf ungespeicherte Änderungen
- **Eigene Hallenmaße** per Formular (Länge, Breite, 1–4 Hallenteile), **Offline-Betrieb** per Service Worker

**Später (Ideen):** Texturen (z. B. aus Canva, nahtlos kachelbar) für Boden, Matten und Leder; detaillierte 3D-Modelle (glTF, Lizenz prüfen); Rundgang durch mehrere Aufbauten; eigene Gerätegrafiken (SVG/PNG) hochladen; eigene Stationen in der Datei mitspeichern bzw. austauschen.

---

## 10. Startprompt für Claude Code

> Lies `CLAUDE.md`. Wir bauen einen browserbasierten Hallenplaner für Sportstunden als reine HTML/JS-Anwendung ohne Build-Tool, mit Konva.js lokal in `lib/`, klassischen Script-Tags (keine ES-Module), Bedienung per Maus und Touch. Setze jetzt nur **Schritt 1** um: Ordnerstruktur, Halle 27 × 45 m mit Hallenteilung bei 15 m und 30 m, Zoom und Verschieben der Ansicht per Mausrad/Pinch, Maßstabsleiste. Alle Maße intern in Metern. Zeig mir danach, wie ich es teste.

Für jeden weiteren Schritt: „Setze jetzt Schritt X aus `CLAUDE.md` um.“

---

## 11. Offene Punkte (von Marc zu liefern)

- [ ] Echte Maße der eigenen Halle (falls nicht 27 × 45 m)
- [ ] Tatsächliche Linienfarben in der eigenen Halle
- [ ] Maße der vorhandenen Geräte (vor allem Kasten, Bock, Barren, Bänke)
- [ ] Fehlende Geräte ergänzen (z. B. Pedalos; Rollbrett und Kleiner Kasten sind ergänzt)
- [ ] Gewünschter Stil der Gerätesymbole: schlicht oder detailliert
- [ ] Höhen der eigenen Geräte für die 3D-Ansicht (Kastenteile, Bock, Barren, Reck, Bänke) und Hallenhöhe
