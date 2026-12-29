/* ICAI PrepStudio v7.0 — GitHub Cloud Sync & Debounced Auto-Sync */
(() => {
  'use strict';
  const { utf8ToBase64, base64ToUtf8, slugify, GITHUB_ACTION_YAML } = window.ICAI_CORE;

  const CloudSync = (() => {
    const SAFE_SEG_RE = /^[A-Za-z0-9._-]+$/;
    const lastReadSha = new Map();
    let autoSyncTimer = null;
    let pendingAutoFn = null;
    let autoInFlight = false;
    let autoNeedsRerun = false;
    let autoDirtyOffline = false;
    let lifecycleBound = false;

    function normalizeBranch(branch) {
      return String(branch ?? '').trim() || 'main';
    }

    function normalizeToken(token) {
      return String(token ?? '').trim();
    }

    function isValidSegment(seg) {
      return !!seg && seg !== '.' && seg !== '..' && SAFE_SEG_RE.test(seg);
    }

    function assertValidSegment(seg, label) {
      const clean = String(seg ?? '').trim();
      if (!isValidSegment(clean)) {
        throw new Error(`Invalid GitHub ${label}: "${clean || '(empty)'}".`);
      }
      return clean;
    }

    function normalizePath(rawPath, { allowEmpty = false, label = 'path' } = {}) {
      const cleaned = String(rawPath ?? '').trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      if (!cleaned) {
        if (allowEmpty) return '';
        throw new Error(`Invalid ${label}: path cannot be empty.`);
      }
      const parts = cleaned.split('/').filter(Boolean);
      if (!parts.length) {
        if (allowEmpty) return '';
        throw new Error(`Invalid ${label}: path cannot be empty.`);
      }
      for (const seg of parts) {
        if (seg === '.' || seg === '..' || /[\u0000-\u001f?#%]/.test(seg)) {
          throw new Error(`Invalid ${label}: unsafe segment "${seg}".`);
        }
      }
      return parts.join('/');
    }

    function normalizeFolder(rawFolder) {
      const cleaned = String(rawFolder ?? '').trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      if (!cleaned) return 'papers';
      return normalizePath(cleaned, { label: 'folder path' });
    }

    function encodePath(filePath) {
      return normalizePath(filePath).split('/').map(encodeURIComponent).join('/');
    }

    function targetKey(owner, repo, branch, filePath) {
      return `${owner.toLowerCase()}/${repo.toLowerCase()}@${branch}:${filePath}`;
    }

    function detectRepoFromUrl() {
      const host = (typeof location !== 'undefined' && location.hostname) || '';
      if (host.endsWith('.github.io')) {
        const owner = host.replace(/\.github\.io$/, '');
        const segs = ((typeof location !== 'undefined' && location.pathname) || '').split('/').filter(Boolean);
        const first = segs[0] && !/\.html?$/i.test(segs[0]) ? segs[0] : '';
        return { owner, repo: first || `${owner}.github.io`, branch: 'main', folder: 'papers' };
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
      return !!(t.owner && t.repo && t.token && !t.missingPrivateRepo && !t.invalidPrivateRepo);
    }

    function bindAutoSyncLifecycle() {
      if (lifecycleBound || typeof window === 'undefined') return;
      lifecycleBound = true;
      window.addEventListener('online', () => {
        if (autoDirtyOffline && pendingAutoFn) {
          scheduleAutoSync(pendingAutoFn, 600);
        }
      });
      const flushIfPending = () => {
        if (!pendingAutoFn || !autoSyncTimer) return;
        clearTimeout(autoSyncTimer);
        autoSyncTimer = null;
        runPendingAutoSync();
      };
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden') flushIfPending();
        });
      }
      window.addEventListener('pagehide', flushIfPending);
    }

    function runPendingAutoSync() {
      const fn = pendingAutoFn;
      if (!fn) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        autoDirtyOffline = true;
        return;
      }
      if (autoInFlight) {
        autoNeedsRerun = true;
        return;
      }
      autoInFlight = true;
      autoNeedsRerun = false;
      autoDirtyOffline = false;
      Promise.resolve()
        .then(() => fn())
        .catch(err => {
          console.warn('Auto-sync failed:', err);
        })
        .finally(() => {
          autoInFlight = false;
          if (autoNeedsRerun && pendingAutoFn) {
            autoNeedsRerun = false;
            scheduleAutoSync(pendingAutoFn, 1000);
          }
        });
    }

    function scheduleAutoSync(fn, delayMs = 4500) {
      if (typeof fn !== 'function') return;
      bindAutoSyncLifecycle();
      pendingAutoFn = fn;
      if (autoSyncTimer) clearTimeout(autoSyncTimer);
      autoSyncTimer = setTimeout(() => {
        autoSyncTimer = null;
        runPendingAutoSync();
      }, delayMs);
    }

    async function ghFetch(path, { method = 'GET', token = '', body = null } = {}) {
      const headers = { 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
      const cleanToken = normalizeToken(token);
      if (cleanToken) headers['Authorization'] = `Bearer ${cleanToken}`;
      if (body) headers['Content-Type'] = 'application/json';
      const res = await fetch(`https://api.github.com${path}`, { method, headers, cache: 'no-store', body: body ? JSON.stringify(body) : null });
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = { message: text }; }
      if (!res.ok) {
        const err = new Error((data && data.message) || `HTTP ${res.status}`);
        err.status = res.status;
        err.data = data;
        throw err;
      }
      return data;
    }

    function isTooLargeError(err) {
      if (!err || err.status !== 403) return false;
      const msg = String(err.message || '');
      if (/too[\s_-]*large|up to 1\s*mb|exceeds the maximum size|maximum blob size/i.test(msg)) return true;
      const errs = err.data && Array.isArray(err.data.errors) ? err.data.errors : [];
      return errs.some(e => e && (e.code === 'too_large' || /too[\s_-]*large|1\s*mb/i.test(String(e.message || ''))));
    }

    function resolveTarget(cfg, repoOverride = null) {
      const owner = assertValidSegment((repoOverride && repoOverride.owner !== undefined) ? repoOverride.owner : cfg?.owner, 'username/owner');
      const repo = assertValidSegment((repoOverride && repoOverride.repo !== undefined) ? repoOverride.repo : cfg?.repo, 'repository name');
      const branch = normalizeBranch((repoOverride && repoOverride.branch !== undefined) ? repoOverride.branch : cfg?.branch);
      const token = normalizeToken((repoOverride && repoOverride.token !== undefined) ? repoOverride.token : cfg?.token);
      return { owner, repo, branch, token };
    }

    async function getLargeFileMetaFallback(owner, repo, branch, normPath, token) {
      const slashIdx = normPath.lastIndexOf('/');
      const parentDir = slashIdx >= 0 ? normPath.slice(0, slashIdx) : '';
      const fileName = slashIdx >= 0 ? normPath.slice(slashIdx + 1) : normPath;
      const repoPrefix = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
      const dirSuffix = parentDir ? `/${encodePath(parentDir)}` : '';
      try {
        const listing = await ghFetch(`${repoPrefix}/contents${dirSuffix}?ref=${encodeURIComponent(branch)}`, { token });
        if (Array.isArray(listing)) {
          const hit = listing.find(it => it && it.type === 'file' && it.sha && (it.path === normPath || it.name === fileName));
          if (hit) {
            return { path: hit.path || normPath, name: hit.name || fileName, sha: hit.sha, size: hit.size || 0, encoding: 'none', type: 'file', _largeBlob: true };
          }
        }
      } catch (dirErr) {
        if (dirErr && (dirErr.status === 401 || dirErr.status === 404)) throw dirErr;
      }
      const tree = await ghFetch(`${repoPrefix}/git/trees/${encodeURIComponent(branch)}?recursive=1`, { token });
      const nodes = tree && Array.isArray(tree.tree) ? tree.tree : [];
      const hit = nodes.find(it => it && it.type === 'blob' && it.sha && it.path === normPath);
      if (hit) {
        return { path: hit.path, name: fileName, sha: hit.sha, size: hit.size || 0, encoding: 'none', type: 'file', _largeBlob: true };
      }
      throw new Error(`Unable to locate blob SHA for large file "${normPath}" (>1 MB).`);
    }

    async function getFileMeta(cfg, filePath, repoOverride = null) {
      const { owner, repo, branch, token } = resolveTarget(cfg, repoOverride);
      const normPath = normalizePath(filePath);
      const safePath = normPath.split('/').map(encodeURIComponent).join('/');
      try {
        const data = await ghFetch(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${safePath}?ref=${encodeURIComponent(branch)}`, { token });
        if (Array.isArray(data)) throw new Error(`Expected file at "${filePath}", but found a directory.`);
        return data;
      } catch (err) {
        if (err.status === 404) return null;
        if (isTooLargeError(err)) {
          return getLargeFileMetaFallback(owner, repo, branch, normPath, token);
        }
        throw err;
      }
    }

    async function readFileContent(cfg, meta, repoOverride = null, options = {}) {
      if (!meta) return null;
      if (Array.isArray(meta)) throw new Error('Expected file metadata, got a directory.');
      if (options && options.updateCache === false && meta.path) {
        // Explicit no-cache-mutation path preserved for preview callers
      }
      if (typeof meta.content === 'string' && meta.content.length > 0) {
        return base64ToUtf8(meta.content);
      }
      if (meta.sha && (meta.encoding === 'none' || meta._largeBlob || (meta.size && meta.size > 0))) {
        const { owner, repo, token } = resolveTarget(cfg, repoOverride);
        const blob = await ghFetch(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/blobs/${encodeURIComponent(meta.sha)}`, { token });
        if (!blob || typeof blob.content !== 'string' || (!blob.content.length && (blob.size || meta.size) > 0)) {
          throw new Error(`Unable to fetch Git blob content for ${meta.path || meta.sha}.`);
        }
        return blob.content ? base64ToUtf8(blob.content) : '';
      }
      if (meta.size === 0) return '';
      throw new Error(`GitHub returned empty content for "${meta.path || 'file'}" (expected blob).`);
    }

    async function putFile(cfg, filePath, contentStr, commitMsg, repoOverride = null, options = {}) {
      const { owner, repo, branch, token } = resolveTarget(cfg, repoOverride);
      if (!token) throw new Error('A GitHub token with Contents: Read and write is required.');
      const normPath = normalizePath(filePath);
      const safePath = normPath.split('/').map(encodeURIComponent).join('/');
      const payload = { message: commitMsg, content: utf8ToBase64(contentStr), branch };
      if (options && Object.prototype.hasOwnProperty.call(options, 'expectedSha') && options.expectedSha !== undefined) {
        if (options.expectedSha) payload.sha = options.expectedSha;
      } else {
        const existing = await getFileMeta(cfg, normPath, { owner, repo, branch, token });
        if (existing && existing.sha) payload.sha = existing.sha;
      }
      const res = await ghFetch(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${safePath}`, { method: 'PUT', token, body: payload });
      if (res && res.content && res.content.sha) {
        lastReadSha.set(targetKey(owner, repo, branch, normPath), res.content.sha);
      }
      return res;
    }

    async function deleteFile(cfg, filePath, commitMsg) {
      const { owner, repo, branch, token } = resolveTarget(cfg);
      if (!token) throw new Error('A GitHub token with Contents: Read and write is required.');
      const normPath = normalizePath(filePath);
      const safePath = normPath.split('/').map(encodeURIComponent).join('/');
      const existing = await getFileMeta(cfg, normPath, { owner, repo, branch, token });
      if (!existing || !existing.sha) return false;
      await ghFetch(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${safePath}`, {
        method: 'DELETE',
        token,
        body: { message: commitMsg, sha: existing.sha, branch }
      });
      lastReadSha.delete(targetKey(owner, repo, branch, normPath));
      return true;
    }

    async function testConnection(cfg) {
      const owner = assertValidSegment(cfg?.owner, 'username/owner');
      const repo = assertValidSegment(cfg?.repo, 'repository name');
      const token = normalizeToken(cfg?.token);
      const repoData = await ghFetch(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, { token });
      if (!token) return { ok: true, mode: 'read-only', defaultBranch: repoData.default_branch || 'main' };
      return { ok: true, mode: (repoData.permissions && repoData.permissions.push) ? 'read-write' : 'token-read-only', defaultBranch: repoData.default_branch || 'main' };
    }

    async function readManifestWithSha(cfg, folder) {
      const manifestPath = normalizePath(`${folder}/manifest.json`, { label: 'manifest path' });
      const meta = await getFileMeta(cfg, manifestPath);
      if (!meta) {
        return { manifest: { updatedAt: new Date().toISOString(), papers: [] }, sha: null, exists: false, manifestPath };
      }
      const rawText = await readFileContent(cfg, meta);
      let parsed = null;
      try {
        parsed = JSON.parse(rawText);
      } catch (err) {
        throw new Error(`Existing ${manifestPath} contains invalid JSON (${err.message}). Aborting to avoid wiping remote catalog.`);
      }
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.papers)) {
        throw new Error(`Existing ${manifestPath} is missing a valid "papers" array. Aborting to avoid wiping remote catalog.`);
      }
      return { manifest: parsed, sha: meta.sha || null, exists: true, manifestPath };
    }

    function isShaConflictError(err, shaUsed) {
      if (!err) return false;
      if (err.status === 409) return true;
      if (err.status === 422 && shaUsed === null && /sha|exist/i.test(String(err.message || ''))) return true;
      return false;
    }

    async function updateManifestWithRetry(cfg, folder, mutator, commitMsg) {
      const maxAttempts = 3;
      let lastErr = null;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const { manifest, sha, manifestPath } = await readManifestWithSha(cfg, folder);
        const shouldWrite = mutator(manifest);
        if (shouldWrite === false) return manifest;
        manifest.updatedAt = new Date().toISOString();
        try {
          await putFile(cfg, manifestPath, JSON.stringify(manifest, null, 2), commitMsg, null, { expectedSha: sha });
          return manifest;
        } catch (err) {
          lastErr = err;
          if (attempt < maxAttempts && isShaConflictError(err, sha)) continue;
          throw err;
        }
      }
      throw lastErr || new Error('Failed to update manifest after conflict retries.');
    }

    async function pushPapersAndUpdateManifest(cfg, papersToPush, onProgress) {
      const { owner, repo, token } = resolveTarget(cfg);
      if (!owner || !repo || !token) throw new Error('Connect GitHub repo & token in Cloud Sync first.');
      const folder = normalizeFolder(cfg.folder);
      if (!Array.isArray(papersToPush) || !papersToPush.length) {
        const { manifest } = await readManifestWithSha(cfg, folder);
        if (manifest && typeof manifest === 'object') manifest.cloudUpdatedAt = {};
        return manifest;
      }
      for (const p of papersToPush) {
        if (!p || !Array.isArray(p.questions)) {
          throw new Error(`Paper "${(p && (p.title || p.id)) || 'unknown'}" is missing a valid questions array.`);
        }
      }

      const uploaded = [];
      let uploadErr = null;
      for (let i = 0; i < papersToPush.length; i++) {
        const p = papersToPush[i];
        const remotePath = normalizePath(p.cloudFile || `${folder}/${slugify(p.id || p.title)}.json`, { label: 'paper file path' });
        if (onProgress) onProgress(`Uploading (${i + 1}/${papersToPush.length}): ${p.title}...`);
        const exportPayload = {
          meta: {
            id: p.id, title: p.title, subject: p.subject, paperType: p.paperType || 'PYQ',
            examMonth: p.examMonth || '', examYear: p.examYear || null,
            durationMinutes: p.durationMinutes || 120, positiveMarks: p.positiveMarks ?? 1, negativeMarks: p.negativeMarks ?? 0.25
          },
          glossary: p.glossary || {},
          questions: p.questions
        };
        try {
          await putFile(cfg, remotePath, JSON.stringify(exportPayload, null, 2), `feat(papers): upload ${p.title}`);
          const entry = {
            id: p.id, title: p.title, subject: p.subject || 'CA Foundation', paperType: p.paperType || 'PYQ',
            examMonth: p.examMonth || '', examYear: p.examYear || null,
            questionCount: p.questions.length, file: remotePath, updatedAt: new Date().toISOString()
          };
          uploaded.push({ paper: p, entry, remotePath });
        } catch (err) {
          uploadErr = err;
          break;
        }
      }

      let finalManifest = null;
      let manifestErr = null;
      const cloudUpdatedAt = {};
      if (uploaded.length > 0) {
        if (onProgress) onProgress(`Auto-updating ${folder}/manifest.json...`);
        try {
          finalManifest = await updateManifestWithRetry(
            cfg,
            folder,
            (manifest) => {
              for (const u of uploaded) {
                manifest.papers = manifest.papers.filter(x => x && x.id !== u.entry.id && x.file !== u.entry.file);
                manifest.papers.push(u.entry);
              }
              return true;
            },
            `chore(manifest): sync ${uploaded.length} paper(s)`
          );
          for (const u of uploaded) {
            u.paper.cloudFile = u.remotePath;
            u.paper.cloudUpdatedAt = u.entry.updatedAt;
            cloudUpdatedAt[u.entry.id] = u.entry.updatedAt;
          }
          if (finalManifest && typeof finalManifest === 'object') {
            finalManifest.cloudUpdatedAt = cloudUpdatedAt;
          }
        } catch (err) {
          manifestErr = err;
        }
      }

      if (uploadErr && manifestErr) {
        throw new Error(`${uploadErr.message} (also failed to sync manifest for ${uploaded.length} uploaded paper(s): ${manifestErr.message})`);
      }
      if (uploadErr) throw uploadErr;
      if (manifestErr) throw manifestErr;
      return finalManifest;
    }

    async function deletePaperFromCloud(cfg, paper) {
      if (!cfg || !String(cfg.owner || '').trim() || !String(cfg.repo || '').trim() || !normalizeToken(cfg.token)) return false;
      const folder = normalizeFolder(cfg.folder);
      const remotePath = normalizePath(paper.cloudFile || `${folder}/${slugify(paper.id || paper.title)}.json`, { label: 'paper file path' });
      await deleteFile(cfg, remotePath, `chore(papers): delete ${paper.title}`);
      await updateManifestWithRetry(
        cfg,
        folder,
        (manifest) => {
          const before = manifest.papers.length;
          manifest.papers = manifest.papers.filter(x => x && x.id !== paper.id && x.file !== remotePath);
          return manifest.papers.length !== before;
        },
        `chore(manifest): remove ${paper.id}`
      );
      return true;
    }

    function isSameOriginCatalogTarget(cfg, folder) {
      if (typeof location === 'undefined' || location.protocol === 'file:') return false;
      const d = detectRepoFromUrl();
      if (!d.owner || !d.repo) return false;
      const owner = String(cfg?.owner ?? '').trim().toLowerCase();
      const repo = String(cfg?.repo ?? '').trim().toLowerCase();
      const branch = normalizeBranch(cfg?.branch).toLowerCase();
      const cfgFolder = d.folder.toLowerCase();
      if (!owner || !repo) return true;
      return owner === d.owner.toLowerCase() && repo === d.repo.toLowerCase() && branch === 'main' && folder.toLowerCase() === cfgFolder;
    }

    async function fetchRemoteCatalog(cfg) {
      const folder = normalizeFolder(cfg?.folder);
      const bust = `?t=${Date.now()}`;
      if (isSameOriginCatalogTarget(cfg, folder)) {
        try {
          const safeFolder = encodePath(folder);
          const r = await fetch(`./${safeFolder}/manifest.json${bust}`, { cache: 'no-store' });
          if (r.ok) {
            const j = await r.json();
            if (j && Array.isArray(j.papers)) {
              return j.papers.map(p => {
                const safeFile = encodePath(p.file);
                return { ...p, file: normalizePath(p.file), fetchUrl: `./${safeFile}${bust}` };
              });
            }
          }
        } catch {}
      }
      const rawOwner = String(cfg?.owner ?? '').trim();
      const rawRepo = String(cfg?.repo ?? '').trim();
      if (rawOwner && rawRepo) {
        const owner = assertValidSegment(rawOwner, 'username/owner');
        const repo = assertValidSegment(rawRepo, 'repository name');
        const branch = normalizeBranch(cfg?.branch);
        const token = normalizeToken(cfg?.token);
        try {
          const { manifest, exists } = await readManifestWithSha({ owner, repo, branch, token }, folder);
          if (exists && Array.isArray(manifest.papers)) {
            return manifest.papers.map(p => {
              const normFile = normalizePath(p.file);
              const safeFile = normFile.split('/').map(encodeURIComponent).join('/');
              return {
                ...p,
                file: normFile,
                fetchUrl: `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${safeFile}?ref=${encodeURIComponent(branch)}`
              };
            });
          }
        } catch (err) {
          if (err.status && err.status !== 404) throw err;
        }
        try {
          const safeFolder = encodePath(folder);
          const dir = await ghFetch(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${safeFolder}?ref=${encodeURIComponent(branch)}`, { token });
          if (Array.isArray(dir)) {
            return dir
              .filter(it => it.type === 'file' && it.name.endsWith('.json') && it.name !== 'manifest.json')
              .map(it => ({
                id: it.name.replace(/\.json$/i, ''),
                file: it.path,
                fetchUrl: it.download_url,
                sha: it.sha
              }));
          }
        } catch (err) { if (err.status !== 404) throw err; }
      }
      return [];
    }

    function getProgressTarget(cfg) {
      const owner = String(cfg?.owner ?? '').trim();
      const mainRepo = String(cfg?.repo ?? '').trim();
      const mainBranch = normalizeBranch(cfg?.branch);
      const mainToken = normalizeToken(cfg?.token);
      const rawFile = String(cfg?.progressFile ?? '').trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      const file = rawFile || 'progress.json';

      if (cfg && cfg.progressMode === 'private') {
        const rawProgRepo = String(cfg.progressRepo ?? '').trim();
        const progBranch = normalizeBranch(cfg.progressBranch);
        const progToken = normalizeToken(cfg.progressToken) || mainToken;
        if (!rawProgRepo) {
          return { owner, repo: '', branch: progBranch, file, token: progToken, mode: 'private', missingPrivateRepo: true };
        }
        const parts = rawProgRepo.split('/').map(s => s.trim());
        if (parts.length === 2) {
          if (!isValidSegment(parts[0]) || !isValidSegment(parts[1])) {
            return { owner: parts[0], repo: '', branch: progBranch, file, token: progToken, mode: 'private', invalidPrivateRepo: true };
          }
          return { owner: parts[0], repo: parts[1], branch: progBranch, file, token: progToken, mode: 'private' };
        }
        if (parts.length > 2 || !isValidSegment(rawProgRepo)) {
          return { owner, repo: '', branch: progBranch, file, token: progToken, mode: 'private', invalidPrivateRepo: true };
        }
        return { owner, repo: rawProgRepo, branch: progBranch, file, token: progToken, mode: 'private' };
      }

      return { owner, repo: mainRepo, branch: mainBranch, file, token: mainToken, mode: 'same' };
    }

    function assertProgressTarget(target, { requireToken = false } = {}) {
      if (target.missingPrivateRepo) {
        throw new Error('Private Progress Mode is enabled, but no Private Progress Repo is set. Configure it in Cloud Sync.');
      }
      if (target.invalidPrivateRepo) {
        throw new Error('Invalid Private Progress Repo name. Use "repo-name" or "owner/repo-name".');
      }
      assertValidSegment(target.owner, 'username/owner');
      assertValidSegment(target.repo, 'repository name');
      normalizePath(target.file, { label: 'progress file path' });
      if (requireToken && !target.token) {
        throw new Error('A GitHub token with Contents: Read and write is required to push progress.');
      }
    }

    async function readRemoteProgressWithMeta(cfg, options = {}) {
      const updateCache = !options || options.updateCache !== false;
      const target = getProgressTarget(cfg);
      assertProgressTarget(target, { requireToken: false });
      const normFile = normalizePath(target.file, { label: 'progress file path' });
      const tKey = targetKey(target.owner, target.repo, target.branch, normFile);
      const meta = await getFileMeta(cfg, normFile, target);
      if (!meta) {
        // Distinguish missing progress file from missing/unauthorized repo or branch
        const repoData = await ghFetch(`/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}`, { token: target.token });
        if (repoData && repoData.size > 0) {
          try {
            await ghFetch(`/repos/${encodeURIComponent(target.owner)}/${encodeURIComponent(target.repo)}/branches/${encodeURIComponent(target.branch)}`, { token: target.token });
          } catch (err) {
            if (err.status === 404) {
              throw new Error(`Branch "${target.branch}" not found in ${target.owner}/${target.repo}.`);
            }
            throw err;
          }
        }
        if (updateCache) lastReadSha.set(tKey, null);
        return { data: null, sha: null, target };
      }
      const rawText = await readFileContent(cfg, meta, target, { updateCache });
      let parsed = null;
      try {
        parsed = JSON.parse(rawText);
      } catch (err) {
        throw new Error(`Remote ${normFile} contains invalid JSON (${err.message}). Aborting to protect cloud progress.`);
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error(`Remote ${normFile} has an unexpected format. Aborting to protect cloud progress.`);
      }
      if (updateCache) lastReadSha.set(tKey, meta.sha || null);
      return { data: parsed, sha: meta.sha || null, target };
    }

    async function readRemoteProgress(cfg, options = {}) {
      const { data } = await readRemoteProgressWithMeta(cfg, options);
      return data;
    }

    async function writeRemoteProgress(cfg, progressObj, optionsOrSha) {
      const target = getProgressTarget(cfg);
      assertProgressTarget(target, { requireToken: true });
      const normFile = normalizePath(target.file, { label: 'progress file path' });
      const tKey = targetKey(target.owner, target.repo, target.branch, normFile);
      const opts = (optionsOrSha && typeof optionsOrSha === 'object') ? optionsOrSha : { expectedSha: optionsOrSha };
      let expectedSha = Object.prototype.hasOwnProperty.call(opts, 'expectedSha') && opts.expectedSha !== undefined
        ? opts.expectedSha
        : (lastReadSha.has(tKey) ? lastReadSha.get(tKey) : undefined);
      let payloadObj = progressObj;
      const maxAttempts = typeof opts.mergeOnConflict === 'function' ? 3 : 1;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const putOpts = expectedSha !== undefined ? { expectedSha } : {};
          const res = await putFile(cfg, normFile, JSON.stringify(payloadObj, null, 2), `chore(progress): sync progress (${new Date().toISOString().slice(0, 16)})`, target, putOpts);
          if (res && res.content && res.content.sha) lastReadSha.set(tKey, res.content.sha);
          return target;
        } catch (err) {
          if (isShaConflictError(err, expectedSha)) {
            if (typeof opts.mergeOnConflict === 'function' && attempt < maxAttempts) {
              const latest = await readRemoteProgressWithMeta(cfg, { updateCache: false });
              payloadObj = await opts.mergeOnConflict(latest.data);
              expectedSha = latest.sha;
              continue;
            }
            const conflictErr = new Error(`Cloud sync conflict on ${normFile}: another device updated it. Please re-sync to merge safely.`);
            conflictErr.status = 409;
            throw conflictErr;
          }
          throw err;
        }
      }
      return target;
    }

    async function installAutoManifestWorkflow(cfg) {
      const { owner, repo, token } = resolveTarget(cfg);
      if (!owner || !repo || !token) throw new Error('Connect GitHub repo & token first.');
      return putFile(cfg, '.github/workflows/sync-manifest.yml', GITHUB_ACTION_YAML, 'ci: auto-update papers/manifest.json on push');
    }

    return {
      detectRepoFromUrl, loadConfig, saveConfig, hasWriteToken, scheduleAutoSync, testConnection,
      pushPapersAndUpdateManifest, deletePaperFromCloud, fetchRemoteCatalog,
      getProgressTarget, readRemoteProgress, readRemoteProgressWithMeta, writeRemoteProgress, installAutoManifestWorkflow
    };
  })();

  window.CloudSync = CloudSync;
})();
