/* ICAI PrepStudio v7.10 — True Offline Android & iPadOS PWA Service Worker
 * - Precaches slim HTML shell, manifest, PNG icons, modular JS/CSS, master data JSON,
 *   ./law-papers/*, ./papers/*, and core CDN libraries + KaTeX .woff2 fonts
 * - Uses Network-First for app shell, ./data/*, ./law-papers/*, and ./papers/* so updates apply smoothly
 * - Normalizes root / and /index.html nav cache keys so shortcut URLs (?view=law, ?action=act-cards) work offline
 * - Never intercepts api.github.com, raw.githubusercontent.com, or generativelanguage.googleapis.com
 */

const SHELL_CACHE = 'icai-prepstudio-v7.10.1-shell';
const CDN_CACHE = 'icai-prepstudio-v7.10-cdn';
const DATA_CACHE = 'icai-prepstudio-v7.10-data';

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './styles.css',
  './js/core.js',
  './js/sync.js',
  './js/tools.js',
  './js/glossary.js',
  './js/law-sections.js',
  './js/law.js',
  './js/app.js'
];

const DATA_ASSETS = [
  './data/builtin-paper.json',
  './data/econ-glossary.json',
  './data/formulas.json',
  './law-papers/manifest.json',
  './law-papers/icai-jan-2026-p2-law.json',
  './law-papers/icai-sep-2025-p2-law.json',
  './law-papers/icai-may-2025-p2-law.json',
  './law-papers/icai-jan-2025-p2-law.json',
  './law-papers/icai-sep-2024-p2-law.json',
  './law-papers/icai-jun-2024-p2-law.json',
  './papers/manifest.json',
  './papers/icai-jan-2026-p3-qa-rtp.json',
  './papers/icai-jan-2026-p4-be-mtp1.json',
  './papers/icai-jan-2026-p4-be-mtp2.json',
  './papers/icai-jan-2026-p4-be-rtp.json',
  './papers/icai-may-2026-p3-qa-rtp.json',
  './papers/icai-may-2026-p4-be-mtp1.json',
  './papers/icai-may-2026-p4-be-mtp2.json',
  './papers/icai-may-2026-p4-be-rtp.json',
  './papers/icai-sep-2026-p3-qa-rtp.json',
  './papers/icai-sep-2026-p4-be-rtp.json'
];

const CDN_ASSETS = [
  'https://cdn.jsdelivr.net/npm/chart.js@4.6.3/dist/chart.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js',
  // Verified HTTP 200 core KaTeX 0.16.11 woff2 fonts for offline math rendering
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Main-Regular.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Main-Bold.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Main-Italic.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Main-BoldItalic.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Math-Italic.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Math-BoldItalic.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_AMS-Regular.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Size1-Regular.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Size2-Regular.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Size3-Regular.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Size4-Regular.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_SansSerif-Regular.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_SansSerif-Bold.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_SansSerif-Italic.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Caligraphic-Regular.woff2',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/KaTeX_Typewriter-Regular.woff2'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL_CACHE);
    // Require all core shell files so a partial install never replaces a healthy cache
    await Promise.all(SHELL_ASSETS.map(url => shell.add(new Request(url, { cache: 'reload' }))));
    const data = await caches.open(DATA_CACHE);
    await Promise.allSettled(DATA_ASSETS.map(url => data.add(new Request(url, { cache: 'reload' }))));
    const cdn = await caches.open(CDN_CACHE);
    await Promise.allSettled(CDN_ASSETS.map(url => cdn.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  const keep = new Set([SHELL_CACHE, CDN_CACHE, DATA_CACHE]);
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => !keep.has(k)).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.hostname === 'api.github.com' || url.hostname === 'raw.githubusercontent.com' || url.hostname === 'generativelanguage.googleapis.com') return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // 1. CDN assets: Cache-First + Runtime Cache (only cache valid non-opaque HTTP 200 responses)
  if (url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'cdnjs.cloudflare.com') {
    event.respondWith((async () => {
      const cache = await caches.open(CDN_CACHE);
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.status === 200 && !fresh.redirected) {
          event.waitUntil(cache.put(req, fresh.clone()).catch(() => {}));
        }
        return fresh;
      } catch {
        return new Response('', { status: 503, statusText: 'Offline CDN resource unavailable' });
      }
    })());
    return;
  }

  const scopePath = new URL(self.registration.scope).pathname.replace(/\/?$/, '/');
  const relPath = url.pathname.startsWith(scopePath) ? url.pathname.slice(scopePath.length) : '';

  // 2. Same-origin scope-anchored ./papers/*, ./law-papers/*, and ./data/* files: Network-First
  if (url.origin === self.location.origin && (relPath.startsWith('papers/') || relPath.startsWith('law-papers/') || relPath.startsWith('data/'))) {
    event.respondWith((async () => {
      const cache = await caches.open(DATA_CACHE);
      const cleanKey = new Request(url.origin + url.pathname);
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.status === 200 && !fresh.redirected) {
          event.waitUntil(cache.put(cleanKey, fresh.clone()).catch(() => {}));
        }
        return fresh;
      } catch {
        const cached = await cache.match(cleanKey);
        if (cached) return cached;
        return new Response(JSON.stringify({ error: 'Offline' }), {
          status: 503, headers: { 'Content-Type': 'application/json' }
        });
      }
    })());
    return;
  }

  // 3. Same-origin modular app shell: Network-First, fallback to index.html ONLY on navigations
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const cleanKey = new Request(url.origin + url.pathname);
      const rootKey = new Request(url.origin + scopePath);
      const indexKey = new Request(url.origin + scopePath + 'index.html');
      const isNavRoot = url.pathname === scopePath ||
        url.pathname === scopePath.slice(0, -1) ||
        url.pathname === scopePath + 'index.html';
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.status === 200 && !fresh.redirected) {
          if (req.mode === 'navigate') {
            if (isNavRoot) {
              const c1 = fresh.clone();
              const c2 = fresh.clone();
              event.waitUntil(Promise.all([
                cache.put(rootKey, c1),
                cache.put(indexKey, c2)
              ]).catch(() => {}));
            } else {
              event.waitUntil(cache.put(cleanKey, fresh.clone()).catch(() => {}));
            }
          } else {
            event.waitUntil(cache.put(req, fresh.clone()).catch(() => {}));
          }
        }
        return fresh;
      } catch {
        if (req.mode === 'navigate') {
          const cached = (await cache.match(req)) || (await cache.match(cleanKey)) || (await cache.match(indexKey)) || (await cache.match(rootKey));
          if (cached) return cached;
          return new Response('Offline — open ICAI PrepStudio once while online to cache the app.', {
            status: 503, headers: { 'Content-Type': 'text/plain' }
          });
        }
        const cached = (await cache.match(req)) || (await cache.match(cleanKey));
        if (cached) return cached;
        return new Response('', { status: 503, statusText: 'Offline asset unavailable' });
      }
    })());
  }
});
