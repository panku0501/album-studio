/* Album Studio - boot + routing */
(function () {
  'use strict';
  var S = window.Studio, UI = S.ui, U = S.util;

  function route() {
    var hash = location.hash || '#/';
    window.scrollTo(0, 0);
    if (hash.indexOf('#/a/') === 0) {
      UI.renderEditor(hash.split('/')[2]);
    } else {
      UI.renderLibrary();
    }
  }

  window.addEventListener('hashchange', route);

  document.addEventListener('DOMContentLoaded', function () {
    UI.initDrag();
    route();

    var sheet = U.$('#sheet');
    sheet.addEventListener('click', function (e) {
      if (e.target === sheet) { sheet.hidden = true; sheet.textContent = ''; }
    });

    U.$('#tokenBtn').addEventListener('click', function () { UI.openTokenSheet(); });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && UI.closePreview && !U.$('#preview').hidden) UI.closePreview();
    });

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }
  });
})();
