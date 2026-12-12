# Hallenplaner

Browserbasierter Editor zum Planen von Geräteaufbauten in der Sporthalle – für Laptop (Maus + Tastatur) und Tablet (Touch).

**Online:** https://mrcsndmnn.github.io/hallenplaner/
**Offline:** Repository herunterladen (Code → Download ZIP), entpacken und `index.html` doppelklicken. Keine Installation, kein Server nötig.

## Funktionen

- Dreifeldhalle 27 × 45 m, maßstabsgetreu, mit Hallenteilung bei 15 m und 30 m; Ansicht „ganze Halle“ oder ein Hallendrittel
- Spielfelder für Handball, Basketball, Volleyball (3 quer) und Badminton (6 quer), je Sportart ein-/ausblendbar
- Felder verschieben, um 90° drehen, umfärben, „Gruppe auflösen“ für einzelne Linien
- Eigene Linien, Rechtecke und Kreise (Farbe, Breite, gestrichelt)
- 25 Geräte (Groß- und Kleingeräte): einfügen per Antippen oder Ziehen, verschieben, drehen (15°-Schritte), skalieren, Originalmaß, Beschriftung, Nummer, Duplizieren, Sperren, Reihenfolge
- Raster 0,5 m mit Einrasten, Maßstabsleiste, Ebene „Hallenlinien“ sperrbar
- Rückgängig/Wiederholen, automatisches Zwischenspeichern im Browser
- Speichern/Öffnen als `.json`, Export als PNG, Druckansicht (A4 quer)
- **3D-Ansicht** (Knopf „3D“): Halle und Geräte räumlich, drehen/zoomen/verschieben, Ansichten „Schräg“, „Von oben“, „Tribüne“ und **Schülerblick** auf Augenhöhe; Höhe je Gerät einstellbar; Bild und Druck auch aus 3D

## Bedienung

| Aktion | Laptop | Tablet |
|---|---|---|
| Auswählen | Klick | Antippen |
| Verschieben | Ziehen | Ziehen mit einem Finger |
| Drehen/Skalieren | Griffe am Rahmen | Griffe am Rahmen |
| Zoomen | Mausrad | Zwei-Finger-Pinch |
| Ansicht verschieben | freie Fläche ziehen, Leertaste + Ziehen, mittlere Maustaste | freie Fläche ziehen, zwei Finger |
| Löschen | Entf | Mülleimer-Knopf |
| Rückgängig/Wiederholen | Strg+Z / Strg+Y | Knöpfe |
| Duplizieren | Strg+D | Knopf |
| Feinverschieben | Pfeiltasten (Umschalt = 1 m) | – |
| Drehen ohne 15°-Raster | Alt gedrückt halten | Schalter „15°“ |

## Anpassen

- Eigene Hallenmaße und Farben: `js/config.js`
- Maße, Höhen und Aussehen der Geräte: `js/equipment.js` (2D) und `js/view3d.js` (3D)
- Spielfeldanordnung: `js/fields.js`

Der vollständige Bauplan steht in [BAUPLAN.md](BAUPLAN.md).

Konva.js und Three.js (beide MIT-Lizenz) liegen unter `lib/`.
