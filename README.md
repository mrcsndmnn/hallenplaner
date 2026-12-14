# Hallenplaner

Browserbasierter Editor zum Planen von Geräteaufbauten in der Sporthalle – für Laptop (Maus + Tastatur) und Tablet (Touch).

**Online:** https://mrcsndmnn.github.io/hallenplaner/
**Offline:** Repository herunterladen (Code → Download ZIP), entpacken und `index.html` doppelklicken. Keine Installation, kein Server nötig.

## Funktionen

- Dreifachhalle 45 × 27 m, maßstabsgetreu, mit Hallenteilung bei 15 m und 30 m; Ansicht „ganze Halle“ oder ein Hallendrittel
- **1-Fach-Halle** 27 × 15 m (Größe eines Hallendrittels) mit Volleyball- und zwei Badmintonfeldern
- Spielfelder für Handball, Basketball, Volleyball (3 quer) und Badminton (6 quer), je Sportart ein-/ausblendbar
- **Mittelkreis** einfügbar (Knopf unter den Sportarten): Radius einstellbar (Standard 1,80 m), verschieben, umfärben, löschen, „In die Hallenmitte setzen“
- Felder verschieben, um 90° drehen, umfärben, „Gruppe auflösen“ für einzelne Linien
- Eigene Linien, Rechtecke und Kreise (Farbe, Breite, gestrichelt)
- 28 Geräte (Groß- und Kleingeräte, u. a. Langbank umgedreht, Kastenmittelteil, Kastenoberteil umgedreht): einfügen per Antippen oder Ziehen, verschieben, drehen (15°-Schritte), skalieren, Originalmaß, Beschriftung, Nummer, Duplizieren, Sperren, Reihenfolge
- Raster 0,5 m mit Einrasten, Maßstabsleiste, Maßlineale an den Hallenrändern und Anzeige des Hallentyps, Ebene „Hallenlinien“ sperrbar
- Rückgängig/Wiederholen, automatisches Zwischenspeichern im Browser
- Speichern/Öffnen als `.json`, Export als PNG mit Vorschau (Ausschnitt: Hallenbereich oder wie am Bildschirm; Format automatisch passend oder A4, 4:3, 3:2, 16:9, 1:1 – quer/hoch), Druckansicht (A4 quer)
- **Vollbild** (Knopf „Vollbild“ oder Taste F): blendet Browserleisten und die Seitenmenüs aus, oben bleibt eine schmale Leiste (Menüs ein-/ausblenden, 3D, Werkzeuge, Rückgängig, Kopie/Drehen/Löschen, Zoom); Ansicht und Eigenschaften erscheinen bei Bedarf als Overlay; auf dem iPhone (kein Vollbild für Webseiten) Hinweis auf „Zum Home-Bildschirm“
- **Halle leeren** (Knopf „Leeren“): entfernt alle Geräte im aktuellen Bereich (ganze Halle oder gewähltes Drittel); Linien, Spielfelder und gesperrte Geräte bleiben, „Zurück“ macht es rückgängig
- **Materialliste** (Knopf „Material“): Geräte gezählt und nach Groß-/Kleingeräten sortiert (Kasten nach Teilen, umgedrehte Bänke/Oberteile mitgezählt, Nummern und Beschriftungen als Hinweis); für aktuelles Drittel oder ganze Halle; drucken (mit Abhak-Kästchen) oder als Text kopieren; optional auch beim **Drucken** (neben dem Plan oder auf eigener Seite) und im **Bild** („Materialliste ins Bild“)
- **3D-Ansicht** (Knopf „3D“): Halle und Geräte räumlich, drehen/zoomen/verschieben, Ansichten „Schräg“, „Von oben“, „Tribüne“ und **Schülerblick** auf Augenhöhe; Höhe je Gerät einstellbar; Bild und Druck auch aus 3D
- Gerätepalette wahlweise mit **3D-Symbolen** (Standard) oder 2D-Draufsicht (Umschalter „Symbole“)
- **Stapeln:** Geräte, die sich überlappen, liegen in 3D aufeinander (z. B. zwei Weichböden, Bank über Bank, Kastenoberteil auf Kastenmittelteil). Die Reihenfolge („Nach vorne“/„Nach hinten“) bestimmt, was oben liegt. In 2D zeigen Schatten und eine Lagen-Nummer gestapelte Geräte an.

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
