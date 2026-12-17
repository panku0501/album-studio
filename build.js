/* Album Studio - album artifact (the exact thing that gets published) */
(function () {
  'use strict';
  var S = window.Studio = window.Studio || {};
  var U = S.util;

  var cache = { css: null, runtime: null, bokeh: null };

  var A = S.artifact = {
    async load() {
      if (!cache.css) cache.css = await fetch('album.css', { cache: 'no-store' }).then(function (r) { return r.text(); });
      if (!cache.runtime) cache.runtime = await fetch('album-runtime.js', { cache: 'no-store' }).then(function (r) { return r.text(); });
      if (!cache.bokeh) cache.bokeh = await fetch('assets/bokeh.jpg', { cache: 'no-store' }).then(function (r) { return r.blob(); });
      return cache;
    },

    /* spread photos are paired in order: [0,1] = spread 1, [2,3] = spread 2 ... */
    layout: function (rec, urlOf) {
      var pages = [];
      pages.push(urlOf('title'));
      pages.push(null);
      var spreads = rec.blobs.spreads || [];
      for (var i = 0; i < spreads.length; i += 2) {
        pages.push(urlOf('s', i));
        pages.push(i + 1 < spreads.length ? urlOf('s', i + 1) : null);
      }
      pages.push(rec.blobs.last ? urlOf('last') : null);
      pages.push(null);
      return pages;
    },

    data: function (rec, pages, opts) {
      opts = opts || {};
      return {
        title: rec.couple || rec.name || 'Album',
        subtitle: rec.date || '',
        pages: pages,
        background: opts.background === undefined ? 'bokeh.jpg' : opts.background,
        music: opts.music || null,
        credit: opts.credit || '',
        serviceWorker: opts.serviceWorker !== false
      };
    },

    html: function (data, opts) {
      opts = opts || {};
      var title = data.title || 'Album';
      var head = opts.inline
        ? '<style>\n' + cache.css + '\n</style>'
        : '<link rel="stylesheet" href="./album.css" />';
      var scriptTag = opts.inline
        ? '<script>\n' + cache.runtime + '\n</script>'
        : '<script defer src="./album-runtime.js"></script>';
      var sub = data.subtitle ? '\n      <span class="wa-sub">' + U.esc(data.subtitle) + '</span>' : '';
      return '<!doctype html>\n<html lang="en">\n  <head>\n' +
        '    <meta charset="utf-8" />\n' +
        '    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />\n' +
        '    <title>' + U.esc(title) + '</title>\n' +
        '    <meta name="robots" content="noindex, nofollow" />\n' +
        '    <meta name="theme-color" content="#fbf5e9" />\n' +
        '    <meta name="mobile-web-app-capable" content="yes" />\n' +
        '    <meta name="apple-mobile-web-app-capable" content="yes" />\n' +
        '    <meta name="apple-mobile-web-app-status-bar-style" content="default" />\n' +
        '    <meta name="apple-mobile-web-app-title" content="' + U.esc(title) + '" />\n' +
        (opts.inline ? '' :
          '    <link rel="manifest" href="./manifest.webmanifest" />\n' +
          '    <link rel="icon" href="./icons/icon-192.png" />\n' +
          '    <link rel="apple-touch-icon" href="./icons/icon-192.png" />\n') +
        '    <style>:root{--ds-page:#fbf5e9}html,body{background:#fbf5e9}</style>\n' +
        '    ' + head + '\n' +
        '  </head>\n  <body>\n' +
        '    <div class="wa-stage" id="stage">\n' +
        '      <button type="button" class="wa-cover" id="cover" aria-label="Open the album">\n' +
        '        <span class="wa-title">' + U.esc(title) + '</span>' + sub + '\n' +
        '        <span class="wa-hint">Tap to open</span>\n' +
        '      </button>\n' +
        '      <div class="wa-bookwrap" id="bookwrap" hidden>\n' +
        '        <div class="wa-book" id="book">\n' +
        '          <div class="wa-half wa-half-left" id="hl"></div>\n' +
        '          <div class="wa-half wa-half-right" id="hr"></div>\n' +
        '        </div>\n' +
        '        <div class="wa-rotate" id="rotate" hidden>\n' +
        '          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M2 12a10 10 0 0 1 2-6"/></svg>\n' +
        '          <span>Phone ghumao — landscape me poora spread dikhega</span>\n' +
        '        </div>\n' +
        '      </div>\n' +
        '      <button type="button" class="wa-control" id="ctl" hidden aria-label="Pause"></button>\n' +
        '      <p class="wa-credit" id="credit" hidden></p>\n' +
        '      <audio id="audio" loop preload="auto"></audio>\n' +
        '    </div>\n' +
        '    <button type="button" class="wa-install" id="install" hidden aria-label="Install this album as an app">Install album</button>\n' +
        '    <script id="album-data" type="application/json">' + JSON.stringify(data).replace(/</g, '\\u003c') + '</script>\n' +
        '    ' + scriptTag + '\n' +
        '  </body>\n</html>\n';
    },

    manifest: function (rec, data) {
      var name = rec.name || (rec.couple ? rec.couple + ' — Wedding Album' : 'Album');
      var shortName = (rec.couple || name).slice(0, 14);
      return JSON.stringify({
        name: name,
        short_name: shortName,
        description: (rec.couple || name) + (rec.date ? ', ' + rec.date : '') + '.',
        id: './',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#fbf5e9',
        theme_color: '#fbf5e9',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      }, null, 2);
    },

    sw: function (slug, files, version) {
      var precache = files.filter(function (f) { return !/sw\.js$/.test(f); }).map(function (f) { return './' + f; });
      return 'const VERSION = \'' + version + '\';\n' +
        'const BASE = \'./\';\n' +
        'const CACHE = \'album-' + slug + '-\' + VERSION;\n' +
        'const PRECACHE = ' + JSON.stringify(precache, null, 2) + ';\n\n' +
        'self.addEventListener(\'install\', (event) => {\n' +
        '  event.waitUntil((async () => {\n' +
        '    const cache = await caches.open(CACHE);\n' +
        '    await Promise.all(PRECACHE.map(async (url) => {\n' +
        '      try {\n' +
        '        const response = await fetch(url, { cache: \'reload\' });\n' +
        '        if (response.ok || response.type === \'opaque\') await cache.put(url, response);\n' +
        '      } catch (error) { console.warn(\'[sw] precache miss\', url); }\n' +
        '    }));\n' +
        '    await self.skipWaiting();\n' +
        '  })());\n' +
        '});\n\n' +
        'self.addEventListener(\'activate\', (event) => {\n' +
        '  event.waitUntil((async () => {\n' +
        '    const keys = await caches.keys();\n' +
        '    await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));\n' +
        '    await self.clients.claim();\n' +
        '  })());\n' +
        '});\n\n' +
        'self.addEventListener(\'fetch\', (event) => {\n' +
        '  const request = event.request;\n' +
        '  if (request.method !== \'GET\') return;\n' +
        '  const url = new URL(request.url);\n' +
        '  if (url.origin !== self.location.origin) return;\n' +
        '  if (request.mode === \'navigate\') {\n' +
        '    event.respondWith((async () => {\n' +
        '      const cached = await caches.match(BASE + \'index.html\');\n' +
        '      if (cached) return cached;\n' +
        '      try { return await fetch(request); } catch (error) { return (await caches.match(BASE)) || Response.error(); }\n' +
        '    })());\n' +
        '    return;\n' +
        '  }\n' +
        '  event.respondWith((async () => {\n' +
        '    const cached = await caches.match(request);\n' +
        '    if (cached) return cached;\n' +
        '    const response = await fetch(request);\n' +
        '    if (response.ok) { const cache = await caches.open(CACHE); cache.put(request, response.clone()); }\n' +
        '    return response;\n' +
        '  })());\n' +
        '});\n';
    },

    /* returns [{path (relative to the album folder), blob}] */
    files: async function (rec, slug, onProgress) {
      await A.load();
      var out = [];
      var pages = [];
      var img = [];
      var n = 0;

      function addText(path, text) {
        out.push({ path: path, blob: new Blob([text], { type: 'text/plain;charset=utf-8' }) });
      }

      var titleName = 'img/title.jpg';
      pages.push(titleName); pages.push(null);
      out.push({ path: titleName, blob: rec.blobs.title });

      var spreads = rec.blobs.spreads || [];
      for (var i = 0; i < spreads.length; i += 2) {
        var left = 'img/s' + pad(Math.floor(i / 2) + 1) + '-L.jpg';
        pages.push(left);
        out.push({ path: left, blob: spreads[i] });
        if (i + 1 < spreads.length) {
          var right = 'img/s' + pad(Math.floor(i / 2) + 1) + '-R.jpg';
          pages.push(right);
          out.push({ path: right, blob: spreads[i + 1] });
        } else {
          pages.push(null);
        }
      }

      if (rec.blobs.last) {
        pages.push('img/last.jpg');
        out.push({ path: 'img/last.jpg', blob: rec.blobs.last });
      } else {
        pages.push(null);
      }
      pages.push(null);

      var musicPath = null;
      if (rec.blobs.music) {
        var ext = (rec.blobs.music.type || '').indexOf('mpeg') >= 0 ? 'mp3' : 'm4a';
        musicPath = 'audio/music.' + ext;
        out.push({ path: musicPath, blob: rec.blobs.music });
      }

      out.push({ path: 'bokeh.jpg', blob: cache.bokeh });
      out.push({ path: 'album.css', blob: new Blob([cache.css], { type: 'text/css;charset=utf-8' }) });
      out.push({ path: 'album-runtime.js', blob: new Blob([cache.runtime], { type: 'text/javascript;charset=utf-8' }) });

      var data = A.data(rec, pages, {
        background: 'bokeh.jpg',
        music: musicPath,
        serviceWorker: true
      });
      addText('index.html', A.html(data, { inline: false }));
      addText('manifest.webmanifest', A.manifest(rec, data));

      if (onProgress) onProgress('icons');
      var i192 = await S.img.icon(rec.blobs.title, 192, 0);
      var i512 = await S.img.icon(rec.blobs.title, 512, 0);
      var imask = await S.img.icon(rec.blobs.title, 512, 0.12);
      out.push({ path: 'icons/icon-192.png', blob: i192 });
      out.push({ path: 'icons/icon-512.png', blob: i512 });
      out.push({ path: 'icons/icon-maskable-512.png', blob: imask });

      var names = out.map(function (f) { return f.path; }).concat(['sw.js']);
      var version = (rec.id || '').replace(/[^a-z0-9]/gi, '').slice(-8) + '-' + Date.now().toString(36).slice(-4);
      addText('sw.js', A.sw(slug, names, version));

      return out;
    },

    /* preview html with in-memory blob urls */
    preview: async function (rec) {
      await A.load();
      var urls = [];
      var map = {};
      function urlOf(kind, idx) {
        if (kind === 'title') { if (!map.title) { map.title = URL.createObjectURL(rec.blobs.title); urls.push(map.title); } return map.title; }
        if (kind === 'last') { if (!map.last) { map.last = URL.createObjectURL(rec.blobs.last); urls.push(map.last); } return map.last; }
        var key = 's' + idx;
        if (!map[key]) { map[key] = URL.createObjectURL(rec.blobs.spreads[idx]); urls.push(map[key]); }
        return map[key];
      }
      var pages = A.layout(rec, urlOf);
      var data = A.data(rec, pages, {
        background: S.BOKEH,
        music: rec.blobs.music ? URL.createObjectURL(rec.blobs.music) : null,
        serviceWorker: false
      });
      return { html: A.html(data, { inline: true }), urls: urls };
    }
  };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
})();
