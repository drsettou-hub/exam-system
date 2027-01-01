/**
 * sw.js — Service Worker لمنظومة إدارة الامتحانات
 * معهد التكنولوجيا — جامعة قاصدي مرباح ورقلة
 * يدعم العمل دون إنترنت، حفظ اللقطات المحلية، ومزامنة الطابور عند عودة الشبكة.
 */

const CACHE_NAME = 'ukmo-it-exams-v2.0.0';
const APP_SHELL = [
  './',
  './index.html',
  './display.html',
  './guard.html',
  './disciplinary.html',
  './sw.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(APP_SHELL).catch(() => {});
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // طلبات Google Apps Script (API): شبكة أولاً مع عدم التخزين المؤقت عند nocache=1
  if (url.hostname.includes('script.google.com') || url.searchParams.get('nocache') === '1') {
    event.respondWith(
      fetch(req).catch(() =>
        new Response(JSON.stringify({ ok: false, offline: true, message: 'انقطع الاتصال بالشبكة.' }), {
          headers: { 'Content-Type': 'application/json; charset=utf-8' }
        })
      )
    );
    return;
  }

  // ملفات الواجهة الثابتة: Stale-While-Revalidate مع احتياطي للعمل دون إنترنت
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'exam-sync-queue') {
    event.waitUntil(
      self.clients.matchAll().then((clients) => {
        clients.forEach((client) => client.postMessage({ type: 'TRIGGER_SYNC_QUEUE' }));
      })
    );
  }
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
