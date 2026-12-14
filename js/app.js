// Hallenplaner – Start und Verdrahtung
(function () {
  var S = HP.state, E = HP.editor, U = HP.ui;

  function start() {
    if (!window.Konva) {
      document.body.innerHTML = '<p style="padding:20px;font-family:sans-serif">Konva konnte nicht geladen werden. Liegt <code>lib/konva.min.js</code> im Ordner?</p>';
      return;
    }
    S.init();
    E.init(document.getElementById('stage'));
    U.init();

    S.on(function (kind) {
      if (HP.view3d) HP.view3d.invalidate();
      if (kind === 'items') { E.render(); U.refresh(); }
      else if (kind === 'settings') { E.render(); E.applySettings(); U.sportToggles(); U.refresh(); }
      else if (kind === 'load') { E.select(null); E.render(); E.applySettings(); E.fit(); U.loaded(); U.refresh(); }
      else if (kind === 'setup') { E.select(null); E.render(); U.setups(); U.refresh(); }
      if (kind !== 'setup') U.dirtyMark();
    });
    E.on(function (kind) {
      if (kind === 'view') U.scaleBar();
      else if (kind === 'select' || kind === 'tool') {
        U.refresh();
        if (HP.view3d) HP.view3d.selectionChanged();
      }
    });
    U.scaleBar();
  }

  // Offline-Betrieb (nur über http/https, nicht beim Öffnen als Datei)
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* ohne Offline-Betrieb weiter */ });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
