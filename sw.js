/* 투포 여행 가계부 — Service Worker (앱 셸 전체 캐싱, 오프라인 동작)
   캐시 이름은 릴리스 버전과 함께 올린다: v1.10.3 (2026-12-16, 숫자 카운트업·스켈레톤 로딩·세그먼트 컨트롤·입력 오류 흔들기·로딩 버튼/성공 체크·알림 배지)
   v1.10.2 (2026-12-13, 지출 등록·수정의 현지/원화 금액 칸과 원화 미확정 목록 입력칸에 1,000단위 자동 쉼표)
   v1.10.1 (2026-12-13, 일자별 「여행 전 지출」 묶음 제목과 여행 폼 안내에서 「여행 중 지출에 포함」 문구 제거)
   v1.10.0 (2026-12-13, 정합성·데이터 안전 — 「여행 전 지출」 개명·복원 방식 3택·동기화 삭제 우선/충돌 복구·서버 시각 기준·백업에서 가족 코드 제외)

   v1.10.0 (C2 v2) — cache.addAll은 파일 1건만 실패해도 설치가 통째로 실패하고,
   ?v 없는 자산 주소는 배포 직후 「새 index + 구 캐시 JS」가 섞여 실행될 수 있었다.
   그래서 CORE 18개(index.html·manifest·css·js 15)는 fetch → res.ok·content-type 검사 → put으로 원자 설치하고,
   1건이라도 실패하면 새 캐시를 지우고 install을 실패시킨다(구 SW·구 캐시는 그대로 남는다).
   아이콘·캐릭터(NON-CORE 7개)는 있으면 좋은 자산이라 부분 실패를 허용한다(allSettled).
   css·js 주소에는 index.html과 같은 ?v=1.10.3을 붙여 새 index와 옛 스크립트가 섞이지 않게 한다. */
const CACHE_NAME = 'tupo-ledger-v1.10.3';
const V = '?v=1.10.3';

// CORE — 없으면 앱이 뜨지 않는 18개. 1건 실패 = 설치 실패
const CORE = [
  'index.html',
  'manifest.webmanifest',
  'css/app.css' + V,
  'js/db.js' + V,
  'js/util.js' + V,
  'js/xlsx.js' + V,
  'js/store.js' + V,
  'js/sync.js' + V,
  'js/pdf.js' + V,
  'js/ui.js' + V,
  'js/screens-home.js' + V,
  'js/screens-travels.js' + V,
  'js/screens-travel.js' + V,
  'js/screens-form.js' + V,
  'js/screens-stats.js' + V,
  'js/screens-manage.js' + V,
  'js/screens-import.js' + V,
  'js/app.js' + V
];

// NON-CORE — 있으면 좋은 자산. 1건 실패해도 설치를 막지 않는다
const NON_CORE = [
  'assets/mascot-couple.png',
  'assets/mascot-bigpo.png',
  'assets/mascot-sopo.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];

/** 응답이 실제로 그 자산인지 확인한다 — 200이지만 HTML 오류 페이지가 오는 서버를 걸러 낸다. */
function looksRight(url, res) {
  if (!res || !res.ok) return false;
  const type = String(res.headers.get('content-type') || '').toLowerCase();
  if (!type) return true; // content-type을 안 주는 정적 서버도 있다
  if (/\.js(\?|$)/.test(url)) return /javascript|ecmascript/.test(type);
  if (/\.css(\?|$)/.test(url)) return /text\/css/.test(type);
  if (/index\.html$/.test(url)) return /text\/html/.test(type);
  return !/text\/html/.test(type); // manifest 등은 JSON 계열이면 통과
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      for (const url of CORE) {
        const res = await fetch(new Request(url, { cache: 'no-cache' }));
        if (!looksRight(url, res)) {
          const err = new Error('CORE 자산을 받지 못했습니다: ' + url + ' (' + (res && res.status) + ')');
          err.asset = url;
          throw err;
        }
        await cache.put(url, res.clone());
      }
      // CORE가 모두 준비된 뒤에야 NON-CORE를 채운다(부분 실패 허용).
      await Promise.allSettled(NON_CORE.map(async (url) => {
        try {
          const res = await fetch(new Request(url, { cache: 'no-cache' }));
          if (res && res.ok) await cache.put(url, res.clone());
        } catch (e) { /* 아이콘 하나 실패는 설치를 막지 않는다 */ }
      }));
    } catch (e) {
      // 부분 캐시로 활성화되면 다음 배포가 또 꼬인다 — 새 캐시를 지우고 설치를 실패시킨다.
      await caches.delete(CACHE_NAME).catch(() => {});
      throw e;
    }
    await self.skipWaiting();
  })());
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
