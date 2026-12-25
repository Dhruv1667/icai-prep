/* ICAI PrepStudio v7.6 — True Offline Android & iPadOS PWA Service Worker
 * - Precaches slim HTML shell, manifest, PNG icons, modular JS/CSS, master data JSON & CDN libraries
 * - Uses Network-First for app shell, ./data/*, and ./papers/* so GitHub Pages updates apply smoothly
 * - Normalizes navigation cache keys so Android shortcut URLs (?view=law, ?action=act-cards) work offline
 * - Never intercepts api.github.com so Cloud Sync & auto-sync stay live
 */

const SHELL_CACHE = 'icai-prepstudio-v7.6-shell';
const CDN_CACHE = 'icai-prepstudio-v5-cdn';
const DATA_CACHE = 'icai-prepstudio-v7.6-data';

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
  './law-papers/icai-jun-2024-p2-law.json'
];

const CDN_ASSETS = [
  'https://cdn.jsdelivr.net/npm/chart.js@4.6.3/dist/chart.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js',
  'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL_CACHE);
    await Promise.allSettled(SHELL_ASSETS.map(url => shell.add(new Request(url, { cache: 'reload' }))));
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

  // 1. CDN assets: Cache-First + Runtime Cache
  if (url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'cdnjs.cloudflare.com') {
    event.respondWith((async () => {
      const cache = await caches.open(CDN_CACHE);
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const fresh = await fetch(req);
        if (fresh && (fresh.ok || fresh.type === 'opaque')) cache.put(req, fresh.clone());
        return fresh;
      } catch {
        return new Response('', { status: 503, statusText: 'Offline CDN resource unavailable' });
      }
    })());
    return;
  }

  // 2. Same-origin ./papers/*, ./law-papers/*, and ./data/* files: Network-First, fallback to cache
  if (url.origin === self.location.origin && (url.pathname.includes('/papers/') || url.pathname.includes('/law-papers/') || url.pathname.includes('/data/'))) {
    event.respondWith((async () => {
      const cache = await caches.open(DATA_CACHE);
      const cleanKey = new Request(url.origin + url.pathname);
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) cache.put(cleanKey, fresh.clone());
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

  // 3. Same-origin modular app shell: Network-First, fallback to cache
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const cleanKey = new Request(url.origin + url.pathname);
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) cache.put(req.mode === 'navigate' ? cleanKey : req, fresh.clone());
        return fresh;
      } catch {
        const cached = (await cache.match(req)) || (await cache.match(cleanKey)) || (await cache.match('./index.html')) || (await cache.match('./'));
        if (cached) return cached;
        return new Response('Offline — open ICAI PrepStudio once while online to cache the app.', {
          status: 503, headers: { 'Content-Type': 'text/plain' }
        });
      }
    })());
  }
});
