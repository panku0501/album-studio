/* Album Studio - core: helpers, storage, image processing, GitHub, album artifact */
(function () {
  'use strict';
  var S = window.Studio = window.Studio || {};

  S.REPO = 'album-studio';
  S.API = 'https://api.github.com';
  S.TOKEN_KEY = 'albumstudio.token.v1';
  S.LIB_KEY = 'albumstudio.library.v1';
  S.DB_NAME = 'albumstudio';
  S.DB_VERSION = 1;
  S.BOKEH = 'assets/bokeh.jpg';

  /* ---------------- helpers ---------------- */
  var U = S.util = {};

  U.$ = function (sel, root) { return (root || document).querySelector(sel); };
  U.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  U.el = function (tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  U.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  U.slugify = function (s) {
    return String(s || '').toLowerCase()
      .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'album';
  };

  U.uid = function () {
    return 'al-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  };

  U.bytes = function (n) {
    if (!n) return '0 KB';
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  };

  U.when = function (ts) {
    if (!ts) return '';
    var d = new Date(ts);
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  };

  U.toast = function (msg, ms) {
    var t = U.$('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(U.toast._t);
    U.toast._t = setTimeout(function () { t.classList.remove('on'); }, ms || 2600);
  };

  U.blobToBase64 = function (blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () {
        var s = String(fr.result);
        resolve(s.slice(s.indexOf(',') + 1));
      };
      fr.onerror = function () { reject(fr.error || new Error('read failed')); };
      fr.readAsDataURL(blob);
    });
  };

  U.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /* ---------------- local library (metadata) ---------------- */
  S.library = {
    all: function () {
      try { return JSON.parse(localStorage.getItem(S.LIB_KEY) || '[]'); } catch (e) { return []; }
    },
    save: function (list) {
      localStorage.setItem(S.LIB_KEY, JSON.stringify(list));
    },
    upsert: function (meta) {
      var list = S.library.all().filter(function (a) { return a.id !== meta.id; });
      list.unshift(meta);
      S.library.save(list);
    },
    remove: function (id) {
      S.library.save(S.library.all().filter(function (a) { return a.id !== id; }));
    },
    get: function (id) {
      return S.library.all().filter(function (a) { return a.id === id; })[0] || null;
    }
  };

  /* ---------------- IndexedDB (album working copies with photo blobs) ---------------- */
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve, reject) {
      var req = indexedDB.open(S.DB_NAME, S.DB_VERSION);
      req.onupgradeneeded = function () {
        var d = req.result;
        if (!d.objectStoreNames.contains('albums')) d.createObjectStore('albums', { keyPath: 'id' });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbp;
  }

  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (resolve, reject) {
        var t = d.transaction('albums', mode);
        var store = t.objectStore('albums');
        var out = fn(store);
        t.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : out); };
        t.onerror = function () { reject(t.error); };
        t.onabort = function () { reject(t.error); };
      });
    });
  }

  S.db = {
    get: function (id) { return tx('readonly', function (s) { return s.get(id); }); },
    put: function (rec) { return tx('readwrite', function (s) { s.put(rec); }); },
    del: function (id) { return tx('readwrite', function (s) { s.delete(id); }); }
  };

  /* ---------------- image processing ---------------- */
  S.img = {
    load: async function (file) {
      if (window.createImageBitmap) {
        try {
          return await createImageBitmap(file, { imageOrientation: 'from-image' });
        } catch (e) { /* fall through */ }
      }
      return await new Promise(function (resolve, reject) {
        var url = URL.createObjectURL(file);
        var im = new Image();
        im.onload = function () { URL.revokeObjectURL(url); resolve(im); };
        im.onerror = function () { URL.revokeObjectURL(url); reject(new Error('image load failed')); };
        im.src = url;
      });
    },

    resize: async function (file, maxEdge, quality) {
      var src = await S.img.load(file);
      var w = src.width, h = src.height;
      var scale = Math.min(1, maxEdge / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * scale));
      var ch = Math.max(1, Math.round(h * scale));
      var canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fbf5e9';
      ctx.fillRect(0, 0, cw, ch);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, 0, 0, cw, ch);
      if (src.close) src.close();
      var blob = await new Promise(function (resolve) {
        canvas.toBlob(function (b) { resolve(b); }, 'image/jpeg', quality || 0.86);
      });
      if (!blob) throw new Error('could not process image');
      return { blob: blob, w: cw, h: ch };
    },

    thumbDataUrl: async function (file, w) {
      w = w || 240;
      var src = await S.img.load(file);
      var h = Math.round(w * 0.6667);
      var canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#f0e6d6';
      ctx.fillRect(0, 0, w, h);
      var scale = Math.max(w / src.width, h / src.height);
      var dw = src.width * scale, dh = src.height * scale;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
      if (src.close) src.close();
      return canvas.toDataURL('image/jpeg', 0.72);
    },

    /* square icon, cover-cropped, optional cream padding for maskable */
    icon: async function (file, size, pad) {
      var src = await S.img.load(file);
      var canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fbf5e9';
      ctx.fillRect(0, 0, size, size);
      var inner = Math.round(size * (1 - (pad || 0) * 2));
      var off = Math.round((size - inner) / 2);
      var scale = Math.max(inner / src.width, inner / src.height);
      var dw = src.width * scale, dh = src.height * scale;
      ctx.save();
      ctx.beginPath();
      ctx.rect(off, off, inner, inner);
      ctx.clip();
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, off + (inner - dw) / 2, off + (inner - dh) / 2, dw, dh);
      ctx.restore();
      if (src.close) src.close();
      return await new Promise(function (resolve) {
        canvas.toBlob(function (b) { resolve(b); }, 'image/png');
      });
    }
  };

  /* ---------------- GitHub ---------------- */
  var G = S.gh = {};

  G.token = function () { return localStorage.getItem(S.TOKEN_KEY) || ''; };
  G.setToken = function (t) {
    if (t) localStorage.setItem(S.TOKEN_KEY, t.trim());
    else localStorage.removeItem(S.TOKEN_KEY);
  };

  G.req = async function (path, opts) {
    opts = opts || {};
    var token = G.token();
    if (!token) throw new Error('NO_TOKEN');
    var headers = {
      'Authorization': 'Bearer ' + token,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (opts.body) headers['Content-Type'] = 'application/json';
    var res = await fetch(S.API + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store'
    });
    if (res.status === 204) return null;
    var text = await res.text();
    var json = null;
    try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }
    if (!res.ok) {
      var err = new Error((json && json.message) || ('GitHub error ' + res.status));
      err.status = res.status;
      err.body = json;
      throw err;
    }
    return json;
  };

  G.whoami = async function () {
    var me = await G.req('/user');
    return me.login;
  };

  G.repoInfo = async function (owner, repo) {
    return await G.req('/repos/' + owner + '/' + repo);
  };

  G.head = async function (owner, repo, branch) {
    var ref = await G.req('/repos/' + owner + '/' + repo + '/git/ref/heads/' + branch);
    var sha = ref.object.sha;
    var commit = await G.req('/repos/' + owner + '/' + repo + '/git/commits/' + sha);
    return { sha: sha, tree: commit.tree.sha };
  };

  G.tree = async function (owner, repo, sha) {
    var t = await G.req('/repos/' + owner + '/' + repo + '/git/trees/' + sha + '?recursive=1');
    return (t.tree || []);
  };

  G.commit = async function (owner, repo, branch, parentSha, baseTree, entries, message) {
    var tree = await G.req('/repos/' + owner + '/' + repo + '/git/trees', {
      method: 'POST',
      body: { base_tree: baseTree, tree: entries }
    });
    var commit = await G.req('/repos/' + owner + '/' + repo + '/git/commits', {
      method: 'POST',
      body: { message: message, tree: tree.sha, parents: [parentSha] }
    });
    await G.req('/repos/' + owner + '/' + repo + '/git/refs/heads/' + branch, {
      method: 'PATCH',
      body: { sha: commit.sha, force: false }
    });
    return commit.sha;
  };

  G.blob = async function (owner, repo, blob) {
    var b64 = await U.blobToBase64(blob);
    var r = await G.req('/repos/' + owner + '/' + repo + '/git/blobs', {
      method: 'POST',
      body: { content: b64, encoding: 'base64' }
    });
    return r.sha;
  };
})();
