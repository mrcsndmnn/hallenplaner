# Hallenplaner

Browserbasierter Editor zum Planen von Geräteaufbauten in der Sporthalle – für Laptop (Maus + Tastatur) und Tablet (Touch).

**Online:** https://mrcsndmnn.github.io/hallenplaner/
**Offline:** Repository herunterladen (Code → Download ZIP), entpacken und `index.html` doppelklicken. Keine Installation, kein Server nötig.

## Funktionen

- Dreifachhalle 45 × 27 m, maßstabsgetreu, mit Hallenteilung bei 15 m und 30 m; Ansicht „ganze Halle“ oder ein Hallendrittel
- **1-Fach-Halle** 27 × 15 m (Größe eines Hallendrittels) mit Volleyball- und zwei Badmintonfeldern – Standard bei einem neuen Plan (erster Start); die Halle lässt sich unter „Ansicht“ jederzeit umstellen, „Neu“ behält die gewählte Halle
- **Eigene Hallenmaße** per Formular (Halle / Bereich → „Eigene Maße eingeben …“): Länge, Breite und 1–4 Hallenteile; Spielfelder werden passend vorgeschlagen
- Spielfelder für Handball, Basketball, Volleyball (3 quer) und Badminton (6 quer), je Sportart ein-/ausblendbar
- **Mittelkreis** einfügbar (Knopf unter den Sportarten): Radius einstellbar (Standard 1,80 m), verschieben, umfärben, löschen, „In die Hallenmitte setzen“
- Felder verschieben, um 90° drehen, umfärben, „Gruppe auflösen“ für einzelne Linien
- Eigene Linien, Rechtecke und Kreise (Farbe, Breite, gestrichelt), **Pfeile** für Laufwege (Spitze an einem oder beiden Enden) und **Zonen** (halbdurchsichtige Flächen, z. B. Sicherheits- oder Landezonen) – beides auch in 3D sichtbar
- 34 Geräte (Groß- und Kleingeräte, u. a. Langbank umgedreht und eingehängt, Kleiner Kasten, Rollbrett, Kegel, Kiste, Eimer, Kastenmittelteil, Kastenoberteil umgedreht): einfügen per Antippen oder Ziehen, verschieben, drehen (15°-Schritte), skalieren, Standardmaß, Beschriftung, Nummer, Duplizieren, Sperren, Reihenfolge
- **Maße als Standard:** eigene Maße eines Geräts (Länge, Breite, Höhe bzw. Kastenteile) per Knopf für alle neu eingefügten Geräte dieser Art übernehmen (★ in der Palette); „Werksmaß wiederherstellen“ macht es rückgängig
- **Mehrfachauswahl:** Schalter „Mehrfach“ (Tablet), Umschalt + Klick, Rahmen ziehen (Umschalt + Ziehen) oder Strg+A; gemeinsam verschieben, drehen (15°/90°), duplizieren, löschen, sperren, umfärben, ausrichten und gleichmäßig verteilen
- **Eigene Stationen:** Auswahl „Als Vorlage speichern“ – erscheint in der Palette unter „Eigene Stationen“ und lässt sich wie ein Gerät einfügen (im Browser gespeichert). Eigene Stationen werden beim Speichern in die Plan-Datei mitgeschrieben; wer den Plan öffnet, kann fehlende Stationen in die eigene Palette übernehmen
- **Stundenvorlagen** (Knopf in der Werkzeugleiste): fertige Aufbauten aus dem Ordner `stundenvorlagen/` öffnen. Eine Vorlage wird immer als Kopie geöffnet; „Speichern“ legt eine eigene Datei an (Name mit „_eigene-fassung“), die Vorlage bleibt unverändert. Nur über die Webseite verfügbar, offline die zuletzt geladenen Vorlagen
- **Mein Profil** (unten in der Palette): eigene Standardmaße, Stationen und Einstellungen als Datei sichern und auf einem anderen Gerät oder in einem anderen Browser wieder laden (vorhandene werden ergänzt, nichts geht verloren)
- **Hilfslinien beim Ziehen:** rastet an Kanten und Mitten anderer Geräte und der Halle ein und zeigt die Abstände zu Wänden und Nachbargeräten (Sicherheitsabstände)
- Raster 0,5 m mit Einrasten, Maßstabsleiste, Maßlineale an den Hallenrändern und Anzeige des Hallentyps, Ebene „Hallenlinien“ sperrbar
- Rückgängig/Wiederholen, automatisches Zwischenspeichern im Browser; ein Punkt am Knopf „Speichern“ zeigt, dass Änderungen noch nicht als Datei gespeichert sind (am PC zusätzlich Nachfrage beim Schließen)
- **Mehrere Aufbauten je Datei** (Leiste oben links auf der Halle, z. B. Aufwärmen, Hauptteil, Abbau): neu (mit Spielfeldern), duplizieren, umbenennen, verschieben, löschen
- **Offline nutzbar:** nach dem ersten Aufruf über den Webserver funktioniert der Planer auch ohne Internet (Service Worker)
- Speichern/Öffnen als `.json`, Export als PNG mit Vorschau (Ausschnitt: Hallenbereich oder wie am Bildschirm; Format automatisch passend oder A4, 4:3, 3:2, 16:9, 1:1 – quer/hoch), Druckansicht (A4 quer)
- **Vollbild** (Knopf „Vollbild“ oder Taste F): blendet Browserleisten und die Seitenmenüs aus, oben bleibt eine schmale Leiste (Menüs ein-/ausblenden, 3D, Werkzeuge, Rückgängig, Kopie/Drehen/Löschen, Zoom); Ansicht und Eigenschaften erscheinen bei Bedarf als Overlay; auf dem iPhone (kein Vollbild für Webseiten) Hinweis auf „Zum Home-Bildschirm“
- **Halle leeren** (Knopf „Leeren“): entfernt alle Geräte im aktuellen Bereich (ganze Halle oder gewähltes Drittel); Linien, Spielfelder und gesperrte Geräte bleiben, „Zurück“ macht es rückgängig
- **Materialliste** (Knopf „Material“): Geräte gezählt und nach Groß-/Kleingeräten sortiert (Kasten nach Teilen, umgedrehte Bänke/Oberteile und eingehängte Bänke mitgezählt, Nummern und Beschriftungen als Hinweis); für aktuelles Drittel oder ganze Halle, bei mehreren Aufbauten auch für alle (Höchstbedarf je Gerät); drucken (mit Abhak-Kästchen) oder als Text kopieren; optional auch beim **Drucken** (neben dem Plan oder auf eigener Seite) und im **Bild** („Materialliste ins Bild“)
- **Stationskarten** (im Druckdialog): je Station (Geräte mit gleicher Nummer) eine Karte mit Planausschnitt, Material und Linien für die Aufgabe – 1, 2 oder 4 Karten je Seite
- **3D-Ansicht** (Knopf „3D“): Halle und Geräte räumlich, drehen/zoomen/verschieben, Ansichten „Schräg“, „Von oben“, „Tribüne“ und **Schülerblick** auf Augenhöhe; Höhe je Gerät einstellbar; Bild und Druck auch aus 3D
- Gerätepalette wahlweise mit **3D-Symbolen** (Standard) oder 2D-Draufsicht (Umschalter „Symbole“)
- **Stapeln:** Geräte, die sich überlappen, liegen in 3D aufeinander (z. B. zwei Weichböden, Bank über Bank, Kastenoberteil auf Kastenmittelteil). Die Reihenfolge („Nach vorne“/„Nach hinten“) bestimmt, was oben liegt. In 2D zeigen Schatten und eine Lagen-Nummer gestapelte Geräte an.

## Bedienung

| Aktion | Laptop | Tablet |
|---|---|---|
| Auswählen | Klick | Antippen |
| Mehrere auswählen | Umschalt + Klick, Umschalt + Ziehen (Rahmen), Strg+A | Schalter „Mehrfach“: antippen, Rahmen ziehen |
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

- Eigene Hallenmaße: im Planer per Formular; Farben und feste Hallentypen: `js/config.js`
- Maße, Höhen und Aussehen der Geräte: `js/equipment.js` (2D) und `js/view3d.js` (3D)
- Spielfeldanordnung: `js/fields.js`

Der vollständige Bauplan steht in [BAUPLAN.md](BAUPLAN.md).

Konva.js und Three.js (beide MIT-Lizenz) liegen unter `lib/`.
