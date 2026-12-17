# Hinweise für Claude – Hallenplaner

Browserbasierter Editor zum Planen von Geräteaufbauten in der Sporthalle (Laptop mit Maus/Tastatur und Tablet mit Touch).
Der vollständige Bauplan steht in [BAUPLAN.md](BAUPLAN.md).

## Feste technische Regeln

- Reines HTML + CSS + JavaScript, **kein Build-Tool**, keine Abhängigkeiten außer `lib/konva.min.js` (Konva 9) und `lib/three.min.js` (Three.js r160, klassische Datei – nicht auf eine Modul-Version aktualisieren), beide lokal.
- **Klassische `<script>`-Tags, keine ES-Module** – die App muss per Doppelklick auf `index.html` (file://) offline laufen.
- Alle Maße intern in **Metern**. Die Stage-Skalierung ist „Pixel pro Meter“ (inkl. Zoom).
- Alle Module hängen an `window.HP` (`HP.config`, `HP.fields`, `HP.equipment`, `HP.state`, `HP.editor`, `HP.view3d`, `HP.ui`).
- Jede Funktion muss auch über Knöpfe erreichbar sein (Tablet), Knöpfe mindestens 44 × 44 px, Griffe mindestens 24 px.

## Dateien

| Datei | Inhalt |
|---|---|
| `js/config.js` | Hallenmaße, Hallenteilung, Farben, Raster, Speicher-Schlüssel |
| `js/fields.js` | Feldgeometrien (Handball, Basketball, Volleyball, Badminton) und Standard-Anordnung |
| `js/equipment.js` | Gerätekatalog (Maße, Farben, Zeichenfunktionen) |
| `js/state.js` | Datenmodell, Undo/Redo (100 Schritte), Autosave in `localStorage`, Laden/Speichern |
| `js/editor.js` | Konva-Stage, Zoom/Pan/Pinch, Auswahl, Transformer, Raster/Einrasten, Zeichenwerkzeuge, PNG-Export |
| `js/view3d.js` | 3D-Ansicht: Halle, Geräte als 3D-Körper, Kamera (Umlauf, Ansichten, Schülerblick), 3D-PNG |
| `js/ui.js` | Werkzeugleiste, Gerätepalette, Eigenschaften-Panel, Tastenkürzel, Druckansicht |
| `js/app.js` | Start und Verdrahtung |
| `favicon.svg`, `favicon.ico`, `icons/` | App-Icon (Hallen-Draufsicht mit Langbank, Hütchen und Ball): SVG ist die Vorlage, PNG/ICO daraus gerendert; `apple-touch-icon.png` ohne Rundung (iOS rundet selbst) |
| `manifest.webmanifest` | Name, Farben und Icons für „Zum Home-Bildschirm“ |
| `stundenvorlagen/` | Öffentliche Stundenvorlagen (Plan-`.json` + erzeugendes `.aufbau.js`) für den Knopf „Stundenvorlagen“. `index.json` ist die Liste, die der Planer liest – nach jeder Änderung `node stundenvorlagen/liste-erzeugen.js` ausführen. Vorlagen werden immer als Kopie geöffnet (`HP.state.loadTemplate`, Feld `doc.vorlage`, Dateiname beim Speichern mit `_eigene-fassung`). |
| `aufbauten/` | Lokale Entwürfe des Skills `stundenaufbau` (`.claude/skills/`), per `.gitignore` nicht im Repo |
| `sw.js` | Service Worker (Offline): Startseite Netz zuerst, `?v=`-Dateien aus dem Zwischenspeicher; liest die zu speichernden Dateien selbst aus `index.html` und räumt alte Versionen weg – bei neuen Dateien nichts eintragen, nur `?v=` anhängen |

## Datenmodell (`HP.state.doc`)

`{ app, version: 2, title, hall, settings, setups: [{ id, name, items[] }], active }` – mehrere Aufbauten je Datei. `doc.items` ist ein (nicht gespeicherter) Zugriff auf `setups[active].items`; der übrige Code arbeitet nur mit `doc.items`. Alte Dateien mit `items` werden beim Laden in einen Aufbau „Aufbau 1“ umgewandelt. Jedes Element hat `id` und `type`:

- `field`: `sport, x, y, rotation, color, width` (Linien werden aus `fields.js` erzeugt)
- `line`: `x1, y1, x2, y2, color, width, dash`, optional `arrow: 'end'|'both'` (Pfeil) · `rect`: `x, y, w, h, rotation, …` · `circle`: `x, y, r, …` (beide optional `fill: true` = Zone) · `arc`: `x, y, r, start, end, rotation, …`
- `equip`: `kind, x, y, w, h, rotation, color, label, number, parts`, optional `height` (3D)
- `doc.hall.type`: `dreifach` (45 × 27), `einfach` (27 × 15) oder `eigen` (`length`, `width`, `parts` = 1–4 gleich große Hallenteile); `HP.state.hallInfo()` liefert Name, Maße und Trennvorhänge, `applyHall()` überträgt sie nach `HP.config.hall`/`dividers`. Undo-Schritte enthalten alle Aufbauten, den aktiven Aufbau **und** die Halle. Ein neuer Plan ohne gespeicherten Stand startet mit `HP.config.defaultHall` (`einfach`); `reset()` (Knopf „Neu“) behält den aktuellen Hallentyp.
- Browser-Speicher (nicht in der Datei): `hallenplaner.autosave.v1` (Plan), `hallenplaner.dirty` (nicht als Datei gespeichert), `hallenplaner.equipStd` (eigene Standardmaße), `hallenplaner.templates` (eigene Stationen), `hallenplaner.icons`, `hallenplaner.export`.
- Profil-Datei (`ui.js`, „Mein Profil“): `{ app: 'hallenplaner-profil', version: 1, saved, equipStd, templates, prefs: { icons, export } }`; Laden ergänzt (gleiche Stations-ID wird ersetzt, inhaltsgleiche übersprungen). Plan-Dateien enthalten zusätzlich `stations` (eigene Stationen beim Speichern) – `normalize()` ignoriert das Feld, `ui.js` bietet fehlende Stationen nach dem Öffnen an.
- Stapeln: `HP.equipment.stack(items)` liefert je Gerät `base` (Unterkante), `level`, `under`; genutzt von 2D (Schatten, Lagen-Nummer) und 3D (Höhe).
- optional: `sport` (bei aufgelösten Feldlinien), `locked`

Jede Änderung an Elementen läuft über `HP.state.change(fn)` (erzeugt einen Undo-Schritt); danach zeichnet der Editor neu.

Auswahl im Editor: `selectedId` (ein Element, mit Transformer) oder `multi` (ab zwei Elementen, ohne Transformer, eigene Markierungen; gemeinsames Ziehen über `groupDrag`). `HP.editor.selection()` liefert immer die Liste der gewählten Elemente.

## Stand

Schritte 1–9 aus dem Bauplan sind umgesetzt (7–9 = 3D-Ansicht). Die 3D-Szene wird bei jeder Änderung aus `HP.state.doc` neu aufgebaut; 3D-Koordinaten: x = Hallenlänge, z = 2D-y, y = Höhe. Offene Punkte und Ideen: siehe Abschnitte 9 („Später“) und 11 in `BAUPLAN.md`.
## iPad / Safari

- Safari auf iPad/iPhone hat ein enges Limit für Canvas-Speicher. Bild-Export daher **nie** über `stage.toDataURL()` (legt je Ebene zwei Canvas in voller Größe an), sondern über `HP.editor.exportCanvas()` bzw. `HP.view3d.exportCanvas()`: eine einzige Zeichenfläche, nach `toBlob` sofort mit `width = height = 0` freigeben. Auf iOS kleinere Bildgrößen (2D 2800 px, 3D 2048 px).
- Im Vollbild beendet Safari (iPad) das Vollbild bei Wischen nach unten oder Pinch. Auf `#stage` und der 3D-Canvas daher `touchstart`/`touchmove` mit `preventDefault()` (passive: false) abfangen, außerdem `gesturestart/-change/-end` (siehe `bindTouchGuards()` in `ui.js`).


## Veröffentlichen

- GitHub Pages veröffentlicht automatisch aus `main` (https://mrcsndmnn.github.io/hallenplaner/).
- Bei **jeder** Änderung die Versionsnummer in `index.html` erhöhen (alle `?v=…`-Anhänge und `hallenplaner-version`), sonst zeigen Browser noch zwischengespeicherte alte Dateien.
