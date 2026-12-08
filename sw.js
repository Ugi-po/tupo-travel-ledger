/* 투포 여행 가계부 — Service Worker (앱 셸 전체 캐싱, 오프라인 동작)
   캐시 이름은 릴리스 버전과 함께 올린다: v1.9.10 (2026-12-08, 홈 대표 여행 히어로 카드 전체를 눌러 여행으로 — 「지출 등록」·「통계」 두 버튼) */
const CACHE_NAME = 'tupo-ledger-v1.9.10';
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/db.js',
  'js/util.js',
  'js/xlsx.js',
  'js/store.js',
  'js/sync.js',
  'js/pdf.js',
  'js/ui.js',
  'js/screens-home.js',
  'js/screens-travels.js',
  'js/screens-travel.js',
  'js/screens-form.js',
  'js/screens-stats.js',
  'js/screens-manage.js',
  'js/screens-import.js',
  'js/app.js',
  'assets/mascot-couple.png',
  'assets/mascot-bigpo.png',
  'assets/mascot-sopo.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // v1.9.6 — 외부 도메인(환율 API 등) 요청은 가로채지 않고 브라우저에 그대로 맡긴다(CORS·캐시 무관).
  if (url.origin !== self.location.origin) return;

  // 페이지 이동은 캐시된 index.html로 폴백
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match('index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: false }).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match('index.html'));
    })
  );
});
