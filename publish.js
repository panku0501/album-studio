/* Album Studio - publish to GitHub Pages */
(function () {
  'use strict';
  var S = window.Studio = window.Studio || {};
  var G = S.gh, U = S.util;

  var P = S.publish = {};

  function folder(slug) { return 'a/' + slug + '/'; }

  P.pagesUrl = function (owner, slug) {
    return 'https://' + owner.toLowerCase() + '.github.io/' + S.REPO + '/' + folder(slug);
  };

  P.status = async function () {
    var out = { signedIn: false, owner: null, repo: false, pages: null, error: null };
    if (!G.token()) return out;
    try {
      out.owner = await G.whoami();
      out.signedIn = true;
      var info = await G.repoInfo(out.owner, S.REPO);
      out.repo = !!info;
      try {
        var pages = await G.req('/repos/' + out.owner + '/' + S.REPO + '/pages');
        out.pages = pages && pages.html_url;
      } catch (e) { out.pages = null; }
    } catch (e) {
      out.error = e.status === 401 ? 'token' : (e.message || 'error');
      out.signedIn = e.status !== 401;
    }
    return out;
  };

  function chooseSlug(rec, tree) {
    var base = U.slugify(rec.name || rec.couple || 'album');
    var taken = {};
    tree.forEach(function (e) {
      var m = /^a\/([^/]+)\//.exec(e.path);
      if (m) taken[m[1]] = true;
    });
    var own = rec.published && rec.published.slug;
    if (own && !taken[own]) return own;
    if (!taken[base]) return base;
    if (own && own.indexOf(base) === 0) return own;
    var i = 2;
    while (taken[base + '-' + i]) i++;
    return base + '-' + i;
  }

  P.run = async function (rec, onStep) {
    onStep = onStep || function () {};
    if (!G.token()) throw new Error('NO_TOKEN');

    onStep('Checking your GitHub account');
    var owner = await G.whoami();

    onStep('Checking the album repo');
    var info;
    try {
      info = await G.repoInfo(owner, S.REPO);
    } catch (e) {
      if (e.status === 404) throw new Error('REPO_MISSING');
      throw e;
    }
    var branch = info.default_branch || 'main';

    onStep('Reading the repo');
    var head;
    try {
      head = await G.head(owner, S.REPO, branch);
    } catch (e) {
      if (e.status === 404 || e.status === 409) {
        await G.req('/repos/' + owner + '/' + S.REPO + '/contents/README.md', {
          method: 'PUT',
          body: { message: 'Start album repo', content: btoa('# Albums\n') }
        });
        head = await G.head(owner, S.REPO, branch);
      } else { throw e; }
    }

    var tree = await G.tree(owner, S.REPO, head.tree);
    var slug = chooseSlug(rec, tree);

    onStep('Preparing your photos');
    var files = await S.artifact.files(rec, slug);

    var entries = [];
    var wanted = {};
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var path = folder(slug) + f.path;
      wanted[path] = true;
      onStep('Uploading ' + (i + 1) + ' of ' + files.length + ' — ' + f.path.split('/').pop());
      var sha = await G.blob(owner, S.REPO, f.blob);
      entries.push({ path: path, mode: '100644', type: 'blob', sha: sha });
    }

    /* drop files this album had before but no longer needs */
    tree.forEach(function (e) {
      if (e.type !== 'blob') return;
      if (e.path.indexOf(folder(slug)) !== 0) return;
      if (wanted[e.path]) return;
      entries.push({ path: e.path, mode: '100644', type: 'blob', sha: null });
    });

    onStep('Saving the album');
    var commit = await G.commit(owner, S.REPO, branch, head.sha, head.tree, entries,
      'Album: ' + (rec.name || rec.couple || slug));

    var url = P.pagesUrl(owner, slug);

    onStep('Waiting for GitHub Pages');
    var live = await waitFor(url, 75000);
    return { owner: owner, slug: slug, url: url, commit: commit, live: live, repoUrl: info.html_url };
  };

  P.remove = async function (rec) {
    if (!G.token()) throw new Error('NO_TOKEN');
    if (!rec.published || !rec.published.slug) return false;
    var owner = await G.whoami();
    var info = await G.repoInfo(owner, S.REPO);
    var branch = info.default_branch || 'main';
    var head = await G.head(owner, S.REPO, branch);
    var tree = await G.tree(owner, S.REPO, head.tree);
    var prefix = folder(rec.published.slug);
    var entries = tree.filter(function (e) {
      return e.type === 'blob' && e.path.indexOf(prefix) === 0;
    }).map(function (e) {
      return { path: e.path, mode: '100644', type: 'blob', sha: null };
    });
    if (!entries.length) return true;
    await G.commit(owner, S.REPO, branch, head.sha, head.tree, entries,
      'Remove album: ' + (rec.name || rec.published.slug));
    return true;
  };

  async function waitFor(url, ms) {
    var deadline = Date.now() + ms;
    while (Date.now() < deadline) {
      try {
        var res = await fetch(url + 'index.html?cb=' + Date.now(), { cache: 'no-store' });
        if (res.ok) {
          var text = await res.text();
          if (text.indexOf('wa-stage') >= 0) return true;
        }
      } catch (e) { /* not up yet */ }
      await U.sleep(4000);
    }
    return false;
  }
})();
