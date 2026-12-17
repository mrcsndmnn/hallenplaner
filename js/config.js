// Hallenplaner – Grundeinstellungen
// Alle Maße in Metern. Hier kann später die eigene Halle eingetragen werden.
window.HP = window.HP || {};

HP.config = {
  // Dreifeldhalle nach DIN 18032: 45 m lang (x), 27 m breit (y)
  hall: {
    length: 45,
    width: 27,
    height: 7,                 // Hallenhöhe (für die 3D-Ansicht)
    wall: 0.4,                 // Dicke der dargestellten Hallenwand
    floor: '#f3e7cc',          // Hallenboden
    wallColor: '#8d939a'
  },

  // Hallentypen: Länge (x) × Breite (y) und Trennvorhänge
  hallTypes: {
    dreifach: { name: 'Dreifachhalle', length: 45, width: 27, dividers: [15, 30] },
    einfach: { name: '1-Fach-Halle', length: 27, width: 15, dividers: [] },
    // Eigene Maße: Länge, Breite und Zahl der Hallenteile stehen im Dokument (doc.hall)
    eigen: { name: 'Eigene Halle', length: 30, width: 20, dividers: [], custom: true }
  },
  // Halle für einen neuen Plan (erster Start, ohne gespeicherten Stand)
  defaultHall: 'einfach',
  customLimits: { minL: 6, maxL: 80, minW: 6, maxW: 60, maxParts: 4 },

  // Trennvorhänge (x-Positionen in m) – werden aus dem Hallentyp gesetzt
  dividers: [15, 30],
  dividerColor: '#6b7280',

  // Standard-Linienbreite der Spielfelder
  lineWidth: 0.05,

  // Raster
  grid: 0.5,
  gridMajor: 5,

  // Standardfarben der Sportarten
  sportColors: {
    handball: '#1d5fd1',
    basketball: '#d62828',
    volleyball: '#f08c00',
    badminton: '#2b9348'
  },
  centerCircle: { r: 1.8, color: '#111827' },   // Mittelkreis: Radius (m) und Farbe
  sportNames: {
    center: 'Mittelkreis',
    handball: 'Handball',
    basketball: 'Basketball',
    volleyball: 'Volleyball',
    badminton: 'Badminton'
  },

  // 8 Hallenfarben für die Farbpalette
  palette: ['#1d5fd1', '#d62828', '#f08c00', '#f5c400', '#2b9348', '#ffffff', '#111827', '#7c3aed'],

  // Ansicht
  minPxPerMeter: 4,
  maxPxPerMeter: 400,

  // Bedienung
  historyLimit: 100,
  rotationStep: 15,
  handlePx: 28,               // Größe der Ziehpunkte in Bildschirm-Pixeln
  hitPx: 20,                  // Mindest-Trefferbreite für Linien in Pixeln

  storageKey: 'hallenplaner.autosave.v1'
};
