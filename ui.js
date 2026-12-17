/* Album Studio - UI: library and editor */
(function () {
  'use strict';
  var S = window.Studio = window.Studio || {};
  var U = S.util, G = S.gh;
  var $ = U.$, $$ = U.$$;

  var UI = S.ui = {};
  var urlCache = new Map();

  function blobUrl(blob) {
    if (!blob) return '';
    if (urlCache.has(blob)) return urlCache.get(blob);
    var u = URL.createObjectURL(blob);
    urlCache.set(blob, u);
    return u;
  }

  function h(tag, props, kids) {
    var n = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        if (k === 'class') n.className = props[k];
        else if (k === 'text') n.textContent = props[k];
        else if (k === 'html') n.innerHTML = props[k];
        else if (k === 'style') n.setAttribute('style', props[k]);
        else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2).toLowerCase(), props[k]);
        else if (props[k] != null && props[k] !== false) n.setAttribute(k, props[k] === true ? '' : props[k]);
      });
    }
    (kids || []).forEach(function (c) {
      if (c == null || c === false) return;
      n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return n;
  }
  UI.h = h;

  /* ------------------------------------------------------------------ */
  /* Library                                                            */
  /* ------------------------------------------------------------------ */
  UI.renderLibrary = function () {
    var view = $('#view');
    view.textContent = '';
    var list = S.library.all();

    var head = h('section', { class: 'hero' }, [
      h('p', { class: 'eyebrow', text: 'Album Studio' }),
      h('h1', { class: 'hero-title', text: 'Naya album banao' }),
      h('p', { class: 'hero-sub', text: 'Photos chuno, spread set karo, apne GitHub par publish karo. Har album ka apna link aur apna install icon.' }),
      h('button', { class: 'btn primary big', text: 'Naya album', onclick: function () { UI.newAlbum(); } })
    ]);
    view.appendChild(head);

    var sec = h('section', { class: 'section' }, [
      h('h2', { class: 'section-title', text: list.length ? 'Aapke albums' : 'Abhi koi album nahi' })
    ]);

    if (!list.length) {
      sec.appendChild(h('p', { class: 'muted', text: 'Pehla album banao — "Naya album" dabao.' }));
    }

    var grid = h('div', { class: 'album-grid' });
    list.forEach(function (meta) {
      var card = h('article', { class: 'album-card' });
      var thumbWrap = h('div', { class: 'album-thumb' });
      if (meta.thumb) {
        thumbWrap.style.backgroundImage = 'url("' + meta.thumb + '")';
      } else {
        thumbWrap.appendChild(h('span', { class: 'album-thumb-empty', text: (meta.couple || 'Album').slice(0, 2) }));
      }
      if (meta.published) thumbWrap.appendChild(h('span', { class: 'badge live', text: 'Live' }));
      else thumbWrap.appendChild(h('span', { class: 'badge draft', text: 'Draft' }));

      var body = h('div', { class: 'album-body' }, [
        h('h3', { class: 'album-name', text: meta.name || meta.couple || 'Album' }),
        h('p', { class: 'album-meta', text: [meta.couple, meta.date].filter(Boolean).join(' · ') || ' ' }),
        h('p', { class: 'album-meta small', text: meta.published ? meta.published.url.replace('https://', '') : 'Not published yet' })
      ]);

      var actions = h('div', { class: 'album-actions' });
      if (meta.published) {
        actions.appendChild(h('a', { class: 'btn ghost', href: meta.published.url, target: '_blank', rel: 'noopener', text: 'Open' }));
      }
      actions.appendChild(h('button', { class: 'btn ghost', text: 'Edit', onclick: function () { location.hash = '#/a/' + meta.id; } }));
      actions.appendChild(h('button', {
        class: 'btn ghost danger', text: 'Delete', onclick: function () { UI.deleteAlbum(meta); }
      }));

      card.appendChild(thumbWrap);
      card.appendChild(body);
      card.appendChild(actions);
      grid.appendChild(card);
    });
    sec.appendChild(grid);
    view.appendChild(sec);

    var tok = h('section', { class: 'section token-line' });
    renderTokenLine(tok);
    view.appendChild(tok);
  };

  function renderTokenLine(box) {
    box.textContent = '';
    if (!G.token()) {
      box.appendChild(h('p', { class: 'muted small', text: 'Publish karne ke liye ek baar GitHub token daalna hai. ' }));
      box.appendChild(h('button', { class: 'link', text: 'Token set karo', onclick: function () { UI.openTokenSheet(); } }));
      return;
    }
    box.appendChild(h('p', { class: 'muted small', text: 'GitHub connected. Token sirf is phone ke browser me hai. ' }));
    box.appendChild(h('button', { class: 'link', text: 'Badlo / hatao', onclick: function () { UI.openTokenSheet(); } }));
  }

  /* ------------------------------------------------------------------ */
  /* New album / editor                                                 */
  /* ------------------------------------------------------------------ */
  UI.newAlbum = async function () {
    var rec = {
      id: U.uid(),
      couple: '',
      name: '',
      date: '',
      musicName: '',
      blobs: { title: null, last: null, spreads: [], music: null },
      published: null,
      updatedAt: Date.now()
    };
    await S.db.put(rec);
    location.hash = '#/a/' + rec.id;
  };

  UI.renderEditor = async function (id) {
    var view = $('#view');
    view.textContent = '';
    var rec = await S.db.get(id);
    if (!rec) {
      view.appendChild(h('p', { class: 'muted', text: 'Ye album nahi mila.' }));
      return;
    }
    if (!rec.blobs) rec.blobs = { title: null, last: null, spreads: [], music: null };
    UI.current = rec;

    view.appendChild(h('div', { class: 'crumbs' }, [
      h('a', { class: 'link', href: '#/', text: '← Albums' })
    ]));

    /* --- details --- */
    var details = h('section', { class: 'card' }, [
      h('h2', { class: 'section-title', text: 'Album ki detail' })
    ]);

    function field(label, key, placeholder, hint) {
      var input = h('input', {
        class: 'input', type: 'text', value: rec[key] || '', placeholder: placeholder || '',
        oninput: function (e) { rec[key] = e.target.value; UI.saveDebounced(rec); }
      });
      var wrap = h('label', { class: 'field' }, [
        h('span', { class: 'field-label', text: label }),
        input
      ]);
      if (hint) wrap.appendChild(h('span', { class: 'field-hint', text: hint }));
      return wrap;
    }

    details.appendChild(field('Couple ke naam', 'couple', 'Ravina & Pushkar', 'Cover par yahi naam bada dikhega.'));
    details.appendChild(field('Album ka naam', 'name', 'Ravina & Pushkar — Wedding', 'Link aur icon ke liye. Khaali chhodo to couple naam se ban jayega.'));
    details.appendChild(field('Date / chhoti line', 'date', '10 Feb 2026', 'Optional. Cover par naam ke neeche.'));
    view.appendChild(details);

    /* --- music --- */
    var musicBox = h('section', { class: 'card' }, [
      h('h2', { class: 'section-title', text: 'Music (optional)' })
    ]);
    var musicInput = h('input', {
      type: 'file', accept: 'audio/*', class: 'file-cover', id: 'musicInput',
      onchange: async function (e) {
        var f = e.target.files && e.target.files[0];
        if (!f) return;
        rec.blobs.music = f;
        rec.musicName = f.name;
        await UI.saveNow(rec);
        UI.renderEditor(id);
        U.toast('Music lag gaya');
      }
    });
    var musicRow = h('div', { class: 'row' });
    if (rec.blobs.music) {
      musicRow.appendChild(h('span', { class: 'file-pill', text: rec.musicName || 'music' }));
      musicRow.appendChild(h('label', { class: 'btn ghost' }, [document.createTextNode('Badlo'), musicInput]));
      musicRow.appendChild(h('button', {
        class: 'btn ghost danger', text: 'Hatao', onclick: async function () {
          rec.blobs.music = null; rec.musicName = '';
          await UI.saveNow(rec); UI.renderEditor(id);
        }
      }));
    } else {
      musicRow.appendChild(h('label', { class: 'btn ghost' }, [document.createTextNode('Music chuno'), musicInput]));
      musicRow.appendChild(h('span', { class: 'muted small', text: 'Album khulte hi bajega.' }));
    }
    musicBox.appendChild(musicRow);
    view.appendChild(musicBox);

    /* --- title page --- */
    view.appendChild(pagePicker(rec, id, 'title', 'Title page',
      'Landscape photo. Ye spread ke left half par aayega, saamne wala page khaali cream rahega.'));

    /* --- spreads --- */
    view.appendChild(spreadsSection(rec, id));

    /* --- last page --- */
    view.appendChild(pagePicker(rec, id, 'last', 'Last page',
      'Landscape photo. Aakhri spread ke left half par, saamne khaali cream page.'));

    /* --- sticky action bar --- */
    var bar = h('div', { class: 'actionbar' }, [
      h('button', { class: 'btn ghost', text: 'Preview', onclick: function () { UI.openPreview(rec); } }),
      h('button', { class: 'btn primary', text: rec.published ? 'Update' : 'Publish', onclick: function () { UI.openPublish(rec); } })
    ]);
    view.appendChild(bar);

    var info = h('p', { class: 'muted small center pad-b' });
    if (rec.published) {
      info.appendChild(document.createTextNode('Live: '));
      info.appendChild(h('a', { class: 'link', href: rec.published.url, target: '_blank', rel: 'noopener', text: rec.published.url.replace('https://', '') }));
    } else {
      info.textContent = 'Publish karne par link milega.';
    }
    view.appendChild(info);
  };

  function pagePicker(rec, id, key, title, hint) {
    var box = h('section', { class: 'card' }, [
      h('h2', { class: 'section-title', text: title }),
      h('p', { class: 'muted small', text: hint })
    ]);

    var input = h('input', {
      type: 'file', accept: 'image/*', class: 'file-cover', id: key + 'Input',
      onchange: async function (e) {
        var f = e.target.files && e.target.files[0];
        if (!f) return;
        U.toast('Photo taiyar kar raha hoon…', 4000);
        try {
          var r = await S.img.resize(f, 1800, 0.86);
          rec.blobs[key] = r.blob;
          await UI.saveNow(rec);
          UI.renderEditor(id);
          U.toast('Photo lag gayi');
        } catch (err) {
          U.toast('Ye photo nahi padh paya');
        }
      }
    });

    if (rec.blobs[key]) {
      var prev = h('div', { class: 'page-preview' });
      prev.style.backgroundImage = 'url("' + blobUrl(rec.blobs[key]) + '")';
      var row = h('div', { class: 'row' }, [
        h('label', { class: 'btn ghost' }, [document.createTextNode('Badlo'), input]),
        h('button', {
          class: 'btn ghost danger', text: 'Hatao', onclick: async function () {
            rec.blobs[key] = null; await UI.saveNow(rec); UI.renderEditor(id);
          }
        })
      ]);
      box.appendChild(prev);
      box.appendChild(row);
    } else {
      box.appendChild(h('label', { class: 'dropzone' }, [input, h('span', { text: '＋ Photo chuno' })]));
    }
    return box;
  }

  function spreadsSection(rec, id) {
    var n = rec.blobs.spreads.length;
    var spreads = Math.ceil(n / 2);
    var box = h('section', { class: 'card' }, [
      h('h2', { class: 'section-title', text: 'Spreads' }),
      h('p', { class: 'muted small', text: n ? (n + ' photos · ' + spreads + ' spread' + (spreads > 1 ? 's' : '') + '. Handle (⋮⋮) se pakad ke drag karo — order badal jayega.') : 'Jitni photos chahiye, batch me add karo. Do photos = ek spread.' })
    ]);

    var input = h('input', {
      type: 'file', accept: 'image/*', multiple: true, class: 'file-cover', id: 'spreadInput',
      onchange: async function (e) {
        var files = Array.prototype.slice.call(e.target.files || []);
        if (!files.length) return;
        var t = U.$('#toast');
        for (var i = 0; i < files.length; i++) {
          U.toast('Photo ' + (i + 1) + ' / ' + files.length + ' taiyar ho rahi hai…', 8000);
          try {
            var r = await S.img.resize(files[i], 1600, 0.86);
            rec.blobs.spreads.push(r.blob);
          } catch (err) { /* skip bad file */ }
        }
        e.target.value = '';
        await UI.saveNow(rec);
        UI.renderEditor(id);
        U.toast('Photos add ho gayi');
      }
    });

    var grid = h('div', { class: 'grid' });
    for (var i = 0; i < n; i++) {
      grid.appendChild(thumb(rec, id, i));
      if (i % 2 === 1) continue;
      if (i === n - 1 && n % 2 === 1) grid.appendChild(h('div', { class: 'thumb blank' }, [
        h('span', { class: 'blank-label', text: 'Khaali page' })
      ]));
    }
    if (n) box.appendChild(grid);

    box.appendChild(h('label', { class: 'btn ghost wide' }, [
      input, h('span', { text: n ? '＋ Aur photos add karo' : '＋ Photos chuno' })
    ]));
    return box;
  }

  function thumb(rec, id, i) {
    var spreadNo = Math.floor(i / 2) + 1;
    var side = i % 2 === 0 ? 'L' : 'R';
    var node = h('div', { class: 'thumb', 'data-i': String(i) }, [
      h('div', { class: 'ph' }),
      h('span', { class: 'cap', text: 'S' + spreadNo + ' · ' + side }),
      h('button', {
        class: 'grip', 'aria-label': 'Drag to reorder', text: '⋮⋮'
      }),
      h('button', {
        class: 'del', 'aria-label': 'Remove photo', text: '×',
        onclick: async function (ev) {
          ev.stopPropagation();
          rec.blobs.spreads.splice(i, 1);
          await UI.saveNow(rec);
          UI.renderEditor(id);
        }
      })
    ]);
    node.querySelector('.ph').style.backgroundImage = 'url("' + blobUrl(rec.blobs.spreads[i]) + '")';
    return node;
  }

  /* drag to reorder (pointer events, handle only) */
  UI.initDrag = function () {
    var grid = null, from = -1, ghost = null, lastTo = -1;

    document.addEventListener('pointerdown', function (e) {
      var grip = e.target.closest && e.target.closest('.grip');
      if (!grip) return;
      var cell = grip.closest('.thumb');
      grid = grip.closest('.grid');
      if (!cell || !grid) return;
      e.preventDefault();
      from = Number(cell.getAttribute('data-i'));
      lastTo = from;
      cell.classList.add('dragging');
      if (navigator.vibrate) navigator.vibrate(8);
      try { grip.setPointerCapture(e.pointerId); } catch (err) {}
      ghost = cell;

      function move(ev) {
        ev.preventDefault();
        var under = document.elementFromPoint(ev.clientX, ev.clientY);
        var target = under && under.closest ? under.closest('.thumb[data-i]') : null;
        if (!target || !grid.contains(target)) return;
        var to = Number(target.getAttribute('data-i'));
        if (isNaN(to) || to === from) return;
        var rec = UI.current;
        var arr = rec.blobs.spreads;
        var moved = arr.splice(from, 1)[0];
        arr.splice(to, 0, moved);

        /* reorder the live DOM so the drag keeps its pointer capture */
        var cells = Array.prototype.slice.call(grid.querySelectorAll('.thumb[data-i]'));
        var node = cells[from];
        cells.splice(from, 1);
        cells.splice(to, 0, node);
        var blank = grid.querySelector('.thumb.blank');
        cells.forEach(function (c, i) {
          c.setAttribute('data-i', String(i));
          var cap = c.querySelector('.cap');
          if (cap) cap.textContent = 'S' + (Math.floor(i / 2) + 1) + ' · ' + (i % 2 ? 'R' : 'L');
          grid.appendChild(c);
        });
        if (blank) grid.appendChild(blank);
        from = to;
      }

      function up(ev) {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up);
        if (UI.current) UI.saveNow(UI.current);
        var d = document.querySelector('.thumb.dragging');
        if (d) d.classList.remove('dragging');
      }

      document.addEventListener('pointermove', move, { passive: false });
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', up);
    });
  };

  /* save helpers */
  var thumbData = new Map();

  UI.saveNow = async function (rec) {
    rec.updatedAt = Date.now();
    await S.db.put(rec);
    var old = S.library.get(rec.id) || {};
    var thumb = old.thumb || null;
    if (rec.blobs && rec.blobs.title) {
      if (thumbData.has(rec.blobs.title)) {
        thumb = thumbData.get(rec.blobs.title);
      } else {
        try {
          thumb = await S.img.thumbDataUrl(rec.blobs.title);
          thumbData.set(rec.blobs.title, thumb);
        } catch (e) { /* keep old */ }
      }
    }
    S.library.upsert({
      id: rec.id,
      name: rec.name || (rec.couple ? rec.couple + ' — Wedding Album' : 'Untitled album'),
      couple: rec.couple || '',
      date: rec.date || '',
      published: rec.published || null,
      thumb: thumb,
      updatedAt: rec.updatedAt
    });
  };

  var t = null;
  UI.saveDebounced = function (rec) {
    clearTimeout(t);
    t = setTimeout(function () { UI.saveNow(rec); }, 400);
  };
})();
