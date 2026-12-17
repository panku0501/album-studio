/* Album Studio - UI: preview, publish, token */
(function () {
  'use strict';
  var S = window.Studio = window.Studio || {};
  var U = S.util, G = S.gh;
  var $ = U.$, h = function () { return S.ui.h.apply(null, arguments); };

  var UI = S.ui;

  /* ---------------- preview ---------------- */
  UI.openPreview = async function (rec) {
    if (!rec.blobs.title) { U.toast('Pehle title page ki photo chuno'); return; }
    if (!rec.blobs.spreads.length) { U.toast('Kam se kam do photos spreads ke liye chahiye'); return; }
    U.toast('Preview ban raha hai…', 1200);
    var built;
    try {
      built = await S.artifact.preview(rec);
    } catch (e) {
      U.toast('Preview nahi ban paya');
      return;
    }
    var ov = $('#preview');
    ov.textContent = '';
    ov.hidden = false;
    var frame = document.createElement('iframe');
    frame.className = 'preview-frame';
    frame.setAttribute('allow', 'autoplay');
    frame.setAttribute('title', 'Album preview');
    frame.srcdoc = built.html;
    var close = h('button', { class: 'preview-close', 'aria-label': 'Close preview', text: '×', onclick: function () { closePreview(); } });
    var bar = h('div', { class: 'preview-bar' }, [
      h('span', { class: 'preview-label', text: 'Preview — tap / swipe se page palto' }),
      close
    ]);
    ov.appendChild(frame);
    ov.appendChild(bar);
    document.body.classList.add('locked');

    function closePreview() {
      ov.hidden = true;
      ov.textContent = '';
      document.body.classList.remove('locked');
      built.urls.forEach(function (u) { URL.revokeObjectURL(u); });
    }
    UI.closePreview = closePreview;
  };

  /* ---------------- publish ---------------- */
  UI.openPublish = async function (rec) {
    if (!rec.blobs.title) { U.toast('Pehle title page ki photo chuno'); return; }
    if (!rec.blobs.spreads.length) { U.toast('Kam se kam do photos spreads ke liye chahiye'); return; }
    if (!G.token()) { UI.openTokenSheet(function () { UI.openPublish(rec); }); return; }

    var sheet = $('#sheet');
    sheet.hidden = false;
    sheet.textContent = '';
    var panel = h('div', { class: 'sheet-panel' });
    var title = h('h2', { class: 'sheet-title', text: rec.published ? 'Album update kar raha hoon' : 'Album publish kar raha hoon' });
    var steps = h('ul', { class: 'steps' });
    var current = h('li', { class: 'step on' }, [h('span', { class: 'dot' }), h('span', { class: 'step-text', text: 'Shuru…' })]);
    steps.appendChild(current);
    panel.appendChild(title);
    panel.appendChild(steps);
    sheet.appendChild(panel);

    function step(msg) {
      current.querySelector('.step-text').textContent = msg;
    }

    try {
      var res = await S.publish.run(rec, step);
      rec.published = { url: res.url, slug: res.slug, at: Date.now(), owner: res.owner };
      await UI.saveNow(rec);
      current.classList.remove('on');
      current.classList.add('done');
      current.querySelector('.step-text').textContent = 'Album live hai';
      showResult(panel, rec, res);
    } catch (e) {
      current.classList.remove('on');
      current.classList.add('fail');
      var msg = 'Kuch galat ho gaya.';
      if (e.message === 'NO_TOKEN') msg = 'Token nahi mila. Token set karo.';
      else if (e.message === 'REPO_MISSING') msg = 'Repo ' + S.REPO + ' nahi mila.';
      else if (e.status === 401) msg = 'Token galat ya expire ho gaya. Naya token daalo.';
      else if (e.status === 403) msg = 'Token ke paas is repo me file likhne ki permission nahi hai (Contents: Read and write).';
      else if (e.status === 404) msg = 'Repo ya permission nahi mila.';
      else if (e.message) msg = e.message;
      current.querySelector('.step-text').textContent = msg;
      var fix = h('div', { class: 'sheet-actions' }, [
        h('button', { class: 'btn ghost', text: 'Band karo', onclick: closeSheet })
      ]);
      if (e.message === 'REPO_MISSING') {
        fix.insertBefore(h('a', {
          class: 'btn primary', href: 'https://github.com/new?name=' + S.REPO + '&description=Albums',
          target: '_blank', rel: 'noopener', text: 'Repo banao'
        }), fix.firstChild);
      } else if (e.status === 401 || e.status === 403) {
        fix.insertBefore(h('button', { class: 'btn primary', text: 'Token badlo', onclick: function () { closeSheet(); UI.openTokenSheet(); } }), fix.firstChild);
      }
      panel.appendChild(fix);
    }
  };

  function showResult(panel, rec, res) {
    panel.appendChild(h('div', { class: 'result' }, [
      h('p', { class: 'result-kicker', text: res.live ? 'Album live hai' : 'Album push ho gaya' }),
      h('p', { class: 'result-url', text: res.url.replace('https://', '') }),
      h('p', { class: 'muted small', text: res.live ? 'Link kholo, phir Chrome me ⋮ → "Add to Home screen" ya neeche "Install album" dabao.' : 'GitHub Pages abhi build kar raha hai. Ek-do minute me link chal jayega.' })
    ]));
    var actions = h('div', { class: 'sheet-actions' }, [
      h('a', { class: 'btn primary', href: res.url, target: '_blank', rel: 'noopener', text: 'Kholo' }),
      h('button', {
        class: 'btn ghost', text: 'Link copy', onclick: async function () {
          try { await navigator.clipboard.writeText(res.url); U.toast('Link copy ho gaya'); }
          catch (e) { U.toast(res.url, 5000); }
        }
      }),
      h('button', { class: 'btn ghost', text: 'Band karo', onclick: closeSheet })
    ]);
    panel.appendChild(actions);
  }

  function closeSheet() {
    var sheet = $('#sheet');
    sheet.hidden = true;
    sheet.textContent = '';
    if (location.hash.indexOf('#/a/') === 0) {
      var id = location.hash.split('/')[2];
      S.ui.renderEditor(id);
    } else {
      S.ui.renderLibrary();
    }
  }
  UI.closeSheet = closeSheet;

  /* ---------------- token ---------------- */
  UI.openTokenSheet = function (after) {
    var sheet = $('#sheet');
    sheet.hidden = false;
    sheet.textContent = '';
    var panel = h('div', { class: 'sheet-panel' });
    panel.appendChild(h('h2', { class: 'sheet-title', text: 'GitHub token' }));
    panel.appendChild(h('p', { class: 'muted small', text: 'Ek fine-grained token chahiye jo sirf ' + S.REPO + ' repo me file likh sake. Token sirf is phone ke browser me rehta hai, kabhi kisi server par nahi bhejta, aur GitHub se kabhi bhi revoke kar sakte ho.' }));

    var input = h('input', {
      class: 'input', type: 'password', placeholder: 'github_pat_…', autocomplete: 'off', spellcheck: 'false'
    });
    input.value = G.token();
    panel.appendChild(h('label', { class: 'field' }, [
      h('span', { class: 'field-label', text: 'Token' }), input
    ]));

    var steps = h('ol', { class: 'howto' }, [
      h('li', {}, [h('span', { text: 'Kholo ' }),
        h('a', { class: 'link', href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener', text: 'github.com/settings/personal-access-tokens/new' })]),
      h('li', { text: 'Token name: Album Studio' }),
      h('li', { text: 'Expiration: 1 year (ya jo aap chahein)' }),
      h('li', { text: 'Repository access → Only select repositories → panku0501/' + S.REPO }),
      h('li', { text: 'Permissions → Repository permissions → Contents: Read and write' }),
      h('li', { text: 'Generate token, copy karo, yahan paste karo' })
    ]);
    panel.appendChild(steps);
    panel.appendChild(h('p', { class: 'muted small', text: 'Revoke karna ho to: github.com/settings/tokens?type=beta' }));

    var actions = h('div', { class: 'sheet-actions' }, [
      h('button', {
        class: 'btn primary', text: 'Save', onclick: async function () {
          var v = input.value.trim();
          if (!v) { U.toast('Token khaali hai'); return; }
          G.setToken(v);
          U.toast('Token save ho gaya');
          sheet.hidden = true;
          sheet.textContent = '';
          if (after) { after(); return; }
          if (location.hash.indexOf('#/a/') === 0) S.ui.renderEditor(location.hash.split('/')[2]);
          else S.ui.renderLibrary();
        }
      }),
      h('button', {
        class: 'btn ghost danger', text: 'Hatao', onclick: function () {
          G.setToken('');
          U.toast('Token hata diya');
          sheet.hidden = true;
          sheet.textContent = '';
          S.ui.renderLibrary();
        }
      }),
      h('button', { class: 'btn ghost', text: 'Band karo', onclick: function () { sheet.hidden = true; sheet.textContent = ''; } })
    ]);
    panel.appendChild(actions);
    sheet.appendChild(panel);
  };

  /* ---------------- delete ---------------- */
  UI.deleteAlbum = async function (meta) {
    var rec = await S.db.get(meta.id);
    var live = rec && rec.published;
    var msg = live
      ? 'Delete "' + (meta.name || 'album') + '"?\n\nGitHub se bhi hat jayega — link band ho jayega.'
      : 'Delete "' + (meta.name || 'album') + '"?';
    if (!confirm(msg)) return;
    if (live && G.token()) {
      try {
        await S.publish.remove(rec);
      } catch (e) {
        U.toast('GitHub se delete nahi hua: ' + (e.message || 'error'), 5000);
        return;
      }
    }
    await S.db.del(meta.id);
    S.library.remove(meta.id);
    U.toast('Album delete ho gaya');
    S.ui.renderLibrary();
  };
})();
