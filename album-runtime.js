/* Album runtime - renders one album. Data comes from #album-data. */
(function () {
  'use strict';

  var dataEl = document.getElementById('album-data');
  var data = {};
  try { data = JSON.parse(dataEl.textContent); } catch (err) { data = {}; }

  var pages = (data.pages || []).slice();
  if (pages.length % 2 === 1) pages.push(null);
  if (pages.length < 2) pages = [null, null];
  var lastView = pages.length / 2 - 1;

  var TURN_MS = 760;
  var AUTO_MS = 5000;
  var FADE_IN = 1600;
  var FADE_OUT = 4200;
  var VOLUME = 0.62;

  var stage = document.getElementById('stage');
  var cover = document.getElementById('cover');
  var bookwrap = document.getElementById('bookwrap');
  var book = document.getElementById('book');
  var hl = document.getElementById('hl');
  var hr = document.getElementById('hr');
  var rotate = document.getElementById('rotate');
  var ctl = document.getElementById('ctl');
  var credit = document.getElementById('credit');
  var audio = document.getElementById('audio');
  var installBtn = document.getElementById('install');

  var opened = false;
  var view = 0;
  var flip = null;
  var paused = false;
  var ctlVisible = false;
  var justSwiped = false;
  var swipeX = null;
  var autoTimer = null;
  var fadeTimer = null;
  var ctlTimer = null;

  if (data.background) stage.style.backgroundImage = 'url("' + data.background + '")';
  if (data.credit) { credit.textContent = data.credit; credit.hidden = false; }
  if (data.music) { audio.src = data.music; audio.loop = true; }

  function paint(el, url) { el.style.backgroundImage = url ? 'url("' + url + '")' : ''; }

  function setView(n) {
    paint(hl, pages[2 * n]);
    paint(hr, pages[2 * n + 1]);
  }

  function clearAuto() {
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
  }

  function scheduleAuto() {
    clearAuto();
    if (!opened || paused || flip || view >= lastView) return;
    autoTimer = setTimeout(function () { turn('fwd'); }, AUTO_MS);
  }

  function fadeAudio(target, ms, pauseAtEnd) {
    if (!audio || !data.music) return;
    if (fadeTimer) { clearInterval(fadeTimer); fadeTimer = null; }
    var from = audio.volume;
    var start = performance.now();
    fadeTimer = setInterval(function () {
      var p = Math.min(1, (performance.now() - start) / ms);
      audio.volume = Math.max(0, Math.min(1, from + (target - from) * p));
      if (p >= 1) {
        clearInterval(fadeTimer); fadeTimer = null;
        if (pauseAtEnd) { try { audio.pause(); } catch (e) {} }
      }
    }, 40);
  }

  function showCtl() {
    if (!ctlVisible) { ctlVisible = true; ctl.hidden = false; }
    if (ctlTimer) clearTimeout(ctlTimer);
    ctlTimer = setTimeout(function () { ctlVisible = false; ctl.hidden = true; }, 2400);
  }

  function preload() {
    for (var i = view + 1; i <= view + 2; i++) {
      if (i > lastView) continue;
      [pages[2 * i], pages[2 * i + 1]].forEach(function (url) {
        if (!url) return;
        var img = new Image();
        img.src = url;
      });
    }
  }

  function open() {
    if (opened) return;
    opened = true;
    stage.classList.add('wa-open');
    cover.hidden = true;
    bookwrap.hidden = false;
    setView(0);
    if (data.music) {
      audio.volume = 0;
      var p = audio.play();
      if (p && p.then) p.then(function () { fadeAudio(VOLUME, FADE_IN); }).catch(function () {});
    }
    scheduleAuto();
    preload();
  }

  function turn(dir) {
    if (!opened || flip) return;
    var to = dir === 'fwd' ? view + 1 : view - 1;
    if (to < 0 || to > lastView) return;
    clearAuto();

    var from = view;
    var f = { from: from, to: to, dir: dir };
    flip = f;

    if (dir === 'fwd') { paint(hl, pages[2 * from]); paint(hr, pages[2 * to + 1]); }
    else { paint(hl, pages[2 * to]); paint(hr, pages[2 * from + 1]); }

    var el = document.createElement('div');
    el.className = 'wa-flip wa-flip-' + dir;
    el.style.animationDuration = TURN_MS + 'ms';
    var front = document.createElement('div');
    front.className = 'wa-face wa-face-front';
    var back = document.createElement('div');
    back.className = 'wa-face wa-face-back';
    if (dir === 'fwd') { paint(front, pages[2 * from + 1]); paint(back, pages[2 * to]); }
    else { paint(front, pages[2 * from]); paint(back, pages[2 * to + 1]); }
    el.appendChild(front);
    el.appendChild(back);
    book.appendChild(el);
    book.classList.add('wa-turning');

    el.addEventListener('animationend', function () {
      if (!flip || flip.from !== from) return;
      flip = null;
      view = to;
      if (el.parentNode) el.parentNode.removeChild(el);
      book.classList.remove('wa-turning');
      setView(view);
      scheduleAuto();
      preload();
      if (view === lastView && data.music && !paused) fadeAudio(0, FADE_OUT, true);
    }, { once: true });
  }

  function tap() {
    if (justSwiped) { justSwiped = false; return; }
    if (!opened) { open(); return; }
    turn('fwd');
  }

  function togglePause() {
    paused = !paused;
    ctl.textContent = '';
    ctl.appendChild(icon(paused));
    ctl.setAttribute('aria-label', paused ? 'Play' : 'Pause');
    if (paused) {
      clearAuto();
      if (data.music && !audio.paused) fadeAudio(0, 600, true);
    } else {
      if (data.music) {
        var p = audio.play();
        if (p && p.then) p.then(function () { fadeAudio(VOLUME, 900); }).catch(function () {});
      }
      scheduleAuto();
    }
    showCtl();
  }

  function icon(isPaused) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    if (isPaused) {
      var poly = document.createElementNS(ns, 'path');
      poly.setAttribute('d', 'M8 5.2v13.6L19 12z');
      poly.setAttribute('fill', 'currentColor');
      svg.appendChild(poly);
    } else {
      [8, 14].forEach(function (x) {
        var r = document.createElementNS(ns, 'rect');
        r.setAttribute('x', String(x));
        r.setAttribute('y', '5');
        r.setAttribute('width', '2.6');
        r.setAttribute('height', '14');
        r.setAttribute('rx', '1.3');
        r.setAttribute('fill', 'currentColor');
        svg.appendChild(r);
      });
    }
    return svg;
  }

  stage.addEventListener('click', tap);

  stage.addEventListener('touchstart', function (e) {
    swipeX = e.touches[0] ? e.touches[0].clientX : null;
  }, { passive: true });

  stage.addEventListener('touchend', function (e) {
    var start = swipeX;
    swipeX = null;
    if (start === null || !opened) return;
    var t = e.changedTouches[0];
    var dx = (t ? t.clientX : start) - start;
    if (Math.abs(dx) < 40) return;
    justSwiped = true;
    setTimeout(function () { justSwiped = false; }, 400);
    turn(dx < 0 ? 'fwd' : 'back');
  });

  window.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); turn('fwd'); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); turn('back'); }
    else if (e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      if (!opened) { open(); return; }
      togglePause();
    }
  });

  if (ctl) {
    ctl.textContent = '';
    ctl.appendChild(icon(false));
    ctl.addEventListener('click', function (e) {
      e.stopPropagation();
      togglePause();
    });
  }

  function updateRotateHint() {
    if (!rotate) return;
    rotate.hidden = !(window.innerHeight > window.innerWidth && window.innerWidth < 900);
  }
  updateRotateHint();
  window.addEventListener('resize', updateRotateHint);
  window.addEventListener('orientationchange', updateRotateHint);

  /* install as an app */
  var promptEvent = null;
  function hideInstall() { if (installBtn) installBtn.hidden = true; promptEvent = null; }
  if (installBtn) {
    installBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var ev = promptEvent;
      if (!ev) { hideInstall(); return; }
      hideInstall();
      ev.prompt();
      if (ev.userChoice && ev.userChoice.then) ev.userChoice.then(function (r) { if (r.outcome !== 'accepted') hideInstall(); });
    });
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    if (window.matchMedia('(display-mode: standalone)').matches) return;
    promptEvent = e;
    if (installBtn) installBtn.hidden = false;
  });
  window.addEventListener('appinstalled', hideInstall);

  if ('serviceWorker' in navigator && data.serviceWorker !== false) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
    });
  }
})();
