/* ICAI PrepStudio v5.3 — True Offline PWA Service Worker
 * Place this file in the root of your GitHub repository alongside index.html.
 * - Precaches app shell + CDN libraries (Chart.js, PDF.js, KaTeX)
 * - Runtime-caches KaTeX fonts & assets so math & charts work 100% offline
 * - Uses Network-First for index.html and ./papers/* so GitHub Pages updates apply smoothly
 * - Never intercepts api.github.com so Cloud Sync & Progress Sync always stay live
 */

const SHELL_CACHE = 'icai-prepstudio-v5.3-shell';
const CDN_CACHE = 'icai-prepstudio-v5-cdn';
const DATA_CACHE = 'icai-prepstudio-v5-papers';

const SHELL_ASSETS = [
  './',
  './index.html'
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
  if (url.hostname === 'api.github.com' || url.hostname === 'raw.githubusercontent.com') return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // 1. CDN assets (Chart.js, PDF.js, KaTeX CSS/JS & woff2 fonts): Cache-First + Runtime Cache
  if (url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'cdnjs.cloudflare.com') {
    event.respondWith((async () => {
      const cache = await caches.open(CDN_CACHE);
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const fresh = await fetch(req);
        if (fresh && (fresh.ok || fresh.type === 'opaque')) {
          cache.put(req, fresh.clone());
        }
        return fresh;
      } catch {
        return new Response('', { status: 503, statusText: 'Offline CDN resource unavailable' });
      }
    })());
    return;
  }

  // 2. Same-origin ./papers/* files: Network-First, fall back to cached copy (ignoring ?t= cache-buster)
  if (url.origin === self.location.origin && url.pathname.includes('/papers/')) {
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

  // 3. Same-origin app shell: Network-First so updates apply smoothly, fallback to cache offline
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) cache.put(req, fresh.clone());
        return fresh;
      } catch {
        const cached = (await cache.match(req)) || (await cache.match('./index.html')) || (await cache.match('./'));
        if (cached) return cached;
        return new Response('Offline — open ICAI PrepStudio once while online to cache the app.', {
          status: 503, headers: { 'Content-Type': 'text/plain' }
        });
      }
    })());
  }
});
