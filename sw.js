// Hallenplaner – Offline-Betrieb
// Die Startseite wird bevorzugt aus dem Netz geladen (damit Updates sofort ankommen) und für den
// Offline-Fall zwischengespeichert. Alle Dateien mit ?v=VERSION ändern bei jedem Update ihre Adresse
// und kommen deshalb direkt aus dem Zwischenspeicher. Beim Laden der Startseite werden die darin
// verlinkten Dateien vorab gespeichert und Dateien alter Versionen entfernt.
var CACHE = 'hallenplaner';

function assetsOf(html) {
  var out = ['./'], re = /(?:src|href)="([^"]+\?v=[^"]+)"/g, m;
  while ((m = re.exec(html))) {
    if (!/^(https?:)?\/\//.test(m[1])) out.push(m[1]);
  }
  return out;
}

// Startseite holen, speichern, die verlinkten Dateien nachladen und Altes aufräumen
function refresh(given) {
  return (given ? Promise.resolve(given) : fetch('./', { cache: 'no-cache' })).then(function (res) {
    if (!res.ok || (res.headers.get('Content-Type') || '').indexOf('text/html') < 0) return;
    return res.text().then(function (html) {
      var keep = assetsOf(html).map(function (u) { return new URL(u, self.registration.scope).href; });
      // Als neue Antwort speichern (eine umgeleitete Antwort dürfte offline nicht ausgeliefert werden)
      var page = new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      return caches.open(CACHE).then(function (c) {
        return c.put('./', page).then(function () {
          return Promise.all(keep.slice(1).map(function (u) {
            return c.match(u).then(function (hit) { return hit || c.add(u).catch(function () { /* einzelne Datei fehlt */ }); });
          }));
        }).then(function () {
          return c.keys().then(function (reqs) {
            return Promise.all(reqs.map(function (r) {
              if (keep.indexOf(r.url) < 0 && r.url.indexOf('/stundenvorlagen/') < 0) return c.delete(r);
            }));
          });
        });
      });
    });
  }).catch(function () { /* offline */ });
}

self.addEventListener('install', function (e) {
  e.waitUntil(refresh().then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Seitenaufruf: Netz zuerst, sonst gespeicherte Startseite
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (res) {
      if (res.ok && new URL(res.url || req.url).pathname.replace(/index\.html$/, '') === new URL(self.registration.scope).pathname) e.waitUntil(refresh(res.clone()));
      return res;
    }).catch(function () {
      return caches.open(CACHE).then(function (c) { return c.match('./'); }).then(function (hit) {
        return hit || new Response('<p style="font-family:sans-serif;padding:20px">Der Hallenplaner ist offline noch nicht verfügbar. Bitte einmal mit Internetverbindung öffnen.</p>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      });
    }));
    return;
  }

  // Stundenvorlagen: Netz zuerst (neue Vorlagen erscheinen sofort), offline die zuletzt geladene Fassung
  if (url.pathname.indexOf('/stundenvorlagen/') >= 0 && /\.json$/.test(url.pathname)) {
    var key = url.origin + url.pathname;
    e.respondWith(fetch(req).then(function (res) {
      if (res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(key, copy); }); }
      return res;
    }).catch(function () {
      return caches.open(CACHE).then(function (c) { return c.match(key); }).then(function (hit) { return hit || Response.error(); });
    }));
    return;
  }

  // Versionierte Dateien: Zwischenspeicher zuerst
  if (url.search.indexOf('v=') >= 0) {
    e.respondWith(caches.open(CACHE).then(function (c) {
      return c.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) {
          if (res.ok) c.put(req, res.clone());
          return res;
        });
      });
    }));
  }
});
