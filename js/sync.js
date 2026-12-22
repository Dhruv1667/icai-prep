/* ICAI PrepStudio v6.0 — GitHub Cloud Sync & Debounced Auto-Sync */
(() => {
  'use strict';
  const { utf8ToBase64, base64ToUtf8, slugify, GITHUB_ACTION_YAML } = window.ICAI_CORE;

  const CloudSync = (() => {
    let autoSyncTimer = null;

    function detectRepoFromUrl() {
      const host = location.hostname || '';
      if (host.endsWith('.github.io')) {
        const owner = host.replace(/\.github\.io$/, '');
        const segs = (location.pathname || '').split('/').filter(Boolean);
        return { owner, repo: segs[0] || `${owner}.github.io`, branch: 'main', folder: 'papers' };
      }
      return { owner: '', repo: '', branch: 'main', folder: 'papers' };
    }

    async function loadConfig() {
      const saved = await StorageDB.get('meta', 'githubSyncConfig');
      const d = detectRepoFromUrl();
      return Object.assign({
        owner: d.owner, repo: d.repo, branch: 'main', folder: 'papers', token: '', autoPull: true, autoPushProgress: true,
        progressMode: 'same',
        progressRepo: '', progressBranch: 'main', progressFile: 'progress.json', progressToken: ''
      }, saved ? saved.value : {});
    }

    async function saveConfig(cfg) { await StorageDB.put('meta', { key: 'githubSyncConfig', value: cfg }); }

    function hasWriteToken(cfg) {
      if (!cfg) return false;
      const t = getProgressTarget(cfg);
      return !!(t.owner && t.repo && t.token);
    }

    function scheduleAutoSync(fn, delayMs = 4500) {
      if (autoSyncTimer) clearTimeout(autoSyncTimer);
      autoSyncTimer = setTimeout(() => {
        autoSyncTimer = null;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        try { fn(); } catch {}
      }, delayMs);
    }

    async function ghFetch(path, { method = 'GET', token = '', body = null } = {}) {
      const headers = { 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      if (body) headers['Content-Type'] = 'application/json';
      const res = await fetch(`https://api.github.com${path}`, { method, headers, cache: 'no-store', body: body ? JSON.stringify(body) : null });
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = { message: text }; }
      if (!res.ok) { const err = new Error((data && data.message) || `HTTP ${res.status}`); err.status = res.status; throw err; }
      return data;
    }

    async function getFileMeta(cfg, filePath, repoOverride = null) {
      const owner = (repoOverride && repoOverride.owner) || cfg.owner;
      const repo = (repoOverride && repoOverride.repo) || cfg.repo;
      const branch = (repoOverride && repoOverride.branch) || cfg.branch || 'main';
      const token = (repoOverride && repoOverride.token !== undefined) ? repoOverride.token : cfg.token;
      try {
        return await ghFetch(`/repos/${owner}/${repo}/contents/${encodeURIComponent(filePath).replace(/%2F/g, '/')}?ref=${encodeURIComponent(branch)}`, { token });
      } catch (err) {
        if (err.status === 404) return null;
        throw err;
      }
    }

    async function putFile(cfg, filePath, contentStr, commitMsg, repoOverride = null) {
      const owner = (repoOverride && repoOverride.owner) || cfg.owner;
      const repo = (repoOverride && repoOverride.repo) || cfg.repo;
      const branch = (repoOverride && repoOverride.branch) || cfg.branch || 'main';
      const token = (repoOverride && repoOverride.token !== undefined) ? repoOverride.token : cfg.token;
      const existing = await getFileMeta(cfg, filePath, repoOverride);
      const payload = { message: commitMsg, content: utf8ToBase64(contentStr), branch };
      if (existing && existing.sha) payload.sha = existing.sha;
      return ghFetch(`/repos/${owner}/${repo}/contents/${encodeURIComponent(filePath).replace(/%2F/g, '/')}`, { method: 'PUT', token, body: payload });
    }

    async function deleteFile(cfg, filePath, commitMsg) {
      const existing = await getFileMeta(cfg, filePath);
      if (!existing || !existing.sha) return false;
      await ghFetch(`/repos/${cfg.owner}/${cfg.repo}/contents/${encodeURIComponent(filePath).replace(/%2F/g, '/')}`, { method: 'DELETE', token: cfg.token, body: { message: commitMsg, sha: existing.sha, branch: cfg.branch } });
      return true;
    }

    async function testConnection(cfg) {
      if (!cfg.owner || !cfg.repo) throw new Error('Enter GitHub Username and Repository Name.');
      const repoData = await ghFetch(`/repos/${cfg.owner}/${cfg.repo}`, { token: cfg.token });
      if (!cfg.token) return { ok: true, mode: 'read-only', defaultBranch: repoData.default_branch || 'main' };
      return { ok: true, mode: (repoData.permissions && repoData.permissions.push) ? 'read-write' : 'token-read-only', defaultBranch: repoData.default_branch || 'main' };
    }

    async function pushPapersAndUpdateManifest(cfg, papersToPush, onProgress) {
      if (!cfg.owner || !cfg.repo || !cfg.token) throw new Error('Connect GitHub repo & token in Cloud Sync first.');
      const folder = (cfg.folder || 'papers').replace(/^\/|\/$/g, '');
      const manifestPath = `${folder}/manifest.json`;
      let manifest = { updatedAt: new Date().toISOString(), papers: [] };
      const existingManifest = await getFileMeta(cfg, manifestPath);
      if (existingManifest && existingManifest.content) {
        try { const parsed = JSON.parse(base64ToUtf8(existingManifest.content)); if (parsed && Array.isArray(parsed.papers)) manifest = parsed; } catch {}
      }
      for (let i = 0; i < papersToPush.length; i++) {
        const p = papersToPush[i];
        const remotePath = p.cloudFile || `${folder}/${slugify(p.id || p.title)}.json`;
        if (onProgress) onProgress(`Uploading (${i + 1}/${papersToPush.length}): ${p.title}...`);
        const exportPayload = {
          meta: { id: p.id, title: p.title, subject: p.subject, paperType: p.paperType || 'PYQ', examMonth: p.examMonth || '', examYear: p.examYear || null, durationMinutes: p.durationMinutes || 120, positiveMarks: p.positiveMarks ?? 1, negativeMarks: p.negativeMarks ?? 0.25 },
          glossary: p.glossary || {}, questions: p.questions
        };
        await putFile(cfg, remotePath, JSON.stringify(exportPayload, null, 2), `feat(papers): upload ${p.title}`);
        const entry = { id: p.id, title: p.title, subject: p.subject || 'CA Foundation', paperType: p.paperType || 'PYQ', examMonth: p.examMonth || '', examYear: p.examYear || null, questionCount: p.questions.length, file: remotePath, updatedAt: new Date().toISOString() };
        const idx = manifest.papers.findIndex(x => x.id === p.id || x.file === remotePath);
        if (idx >= 0) manifest.papers[idx] = entry; else manifest.papers.push(entry);
        p.cloudFile = remotePath;
      }
      if (onProgress) onProgress('Auto-updating papers/manifest.json...');
      manifest.updatedAt = new Date().toISOString();
      await putFile(cfg, manifestPath, JSON.stringify(manifest, null, 2), `chore(manifest): sync ${papersToPush.length} paper(s)`);
      return manifest;
    }

    async function deletePaperFromCloud(cfg, paper) {
      if (!cfg.owner || !cfg.repo || !cfg.token) return false;
      const folder = (cfg.folder || 'papers').replace(/^\/|\/$/g, '');
      const remotePath = paper.cloudFile || `${folder}/${slugify(paper.id || paper.title)}.json`;
      await deleteFile(cfg, remotePath, `chore(papers): delete ${paper.title}`);
      const manifestPath = `${folder}/manifest.json`;
      const existingManifest = await getFileMeta(cfg, manifestPath);
      if (existingManifest && existingManifest.content) {
        try {
          const manifest = JSON.parse(base64ToUtf8(existingManifest.content));
          if (manifest && Array.isArray(manifest.papers)) {
            manifest.papers = manifest.papers.filter(x => x.id !== paper.id && x.file !== remotePath);
            manifest.updatedAt = new Date().toISOString();
            await putFile(cfg, manifestPath, JSON.stringify(manifest, null, 2), `chore(manifest): remove ${paper.id}`);
          }
        } catch {}
      }
      return true;
    }

    async function fetchRemoteCatalog(cfg) {
      const folder = (cfg.folder || 'papers').replace(/^\/|\/$/g, '');
      const bust = `?t=${Date.now()}`;
      if (location.protocol !== 'file:') {
        try {
          const r = await fetch(`./${folder}/manifest.json${bust}`, { cache: 'no-store' });
          if (r.ok) { const j = await r.json(); if (j && Array.isArray(j.papers)) return j.papers.map(p => ({ ...p, fetchUrl: `./${p.file}${bust}` })); }
        } catch {}
      }
      if (cfg.owner && cfg.repo) {
        try {
          const dir = await ghFetch(`/repos/${cfg.owner}/${cfg.repo}/contents/${folder}?ref=${encodeURIComponent(cfg.branch)}`, { token: cfg.token });
          if (Array.isArray(dir)) {
            return dir.filter(it => it.type === 'file' && it.name.endsWith('.json') && it.name !== 'manifest.json')
              .map(it => ({ id: it.name.replace(/\.json$/i, ''), file: it.path, fetchUrl: it.download_url, sha: it.sha }));
          }
        } catch (err) { if (err.status !== 404) throw err; }
      }
      return [];
    }

    function getProgressTarget(cfg) {
      const usePrivate = cfg.progressMode === 'private' && cfg.progressRepo;
      return {
        owner: cfg.owner,
        repo: usePrivate ? cfg.progressRepo.trim() : cfg.repo,
        branch: usePrivate ? (cfg.progressBranch || 'main').trim() : (cfg.branch || 'main'),
        file: (cfg.progressFile || 'progress.json').replace(/^\/+/, '') || 'progress.json',
        token: (usePrivate && cfg.progressToken) ? cfg.progressToken.trim() : cfg.token
      };
    }

    async function readRemoteProgress(cfg) {
      const target = getProgressTarget(cfg);
      if (!target.owner || !target.repo) throw new Error('Configure GitHub Username and Repo in Cloud Sync first.');
      const meta = await getFileMeta(cfg, target.file, target);
      if (!meta || !meta.content) return null;
      return JSON.parse(base64ToUtf8(meta.content));
    }

    async function writeRemoteProgress(cfg, progressObj) {
      const target = getProgressTarget(cfg);
      if (!target.owner || !target.repo || !target.token) throw new Error('A GitHub token with Contents: Read and write is required to push progress.');
      await putFile(cfg, target.file, JSON.stringify(progressObj, null, 2), `chore(progress): sync progress (${new Date().toISOString().slice(0,16)})`, target);
      return target;
    }

    async function installAutoManifestWorkflow(cfg) {
      if (!cfg.owner || !cfg.repo || !cfg.token) throw new Error('Connect GitHub repo & token first.');
      return putFile(cfg, '.github/workflows/sync-manifest.yml', GITHUB_ACTION_YAML, 'ci: auto-update papers/manifest.json on push');
    }

    return {
      detectRepoFromUrl, loadConfig, saveConfig, hasWriteToken, scheduleAutoSync, testConnection,
      pushPapersAndUpdateManifest, deletePaperFromCloud, fetchRemoteCatalog,
      getProgressTarget, readRemoteProgress, writeRemoteProgress, installAutoManifestWorkflow
    };
  })();

  window.CloudSync = CloudSync;
})();
