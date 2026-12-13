/* 투포 여행 가계부 — 앱 시작 */
(function () {
  'use strict';

  // 서비스 워커는 즉시 등록한다 (load 이벤트를 기다리면 이미 지나갔을 수 있음)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch((err) => {
      console.warn('Service worker 등록 실패', err);
    });
  }

  async function boot() {
    try {
      await Store.reload();
    } catch (e) {
      document.getElementById('view').innerHTML = '<div class="view-inner"><div class="info-box danger">' +
        UI.icon('alert') + '<div><b>데이터를 열 수 없습니다.</b><br>' + U.esc(e.message || String(e)) +
        '<br><br>Safari 설정에서 저장 공간이 허용되어 있는지 확인해 주세요.</div></div></div>';
      return;
    }

    Store.onChange(function () {
      // 폼 입력 중에는 자동 재렌더로 입력이 사라지지 않도록 현재 화면이 폼이면 건너뛴다
      if (document.getElementById('expense-form')) return;
      // v1.10.0 (개선15) — 여행 정보 폼도 같은 이유로 보호한다(동기화 pull이 입력 중인 칸을 지우지 않게).
      if (document.getElementById('travel-form')) return;
      // 동기화로 배경 갱신이 올 때 입력 중인 칸(가족 코드 등)을 지우지 않는다
      const ae = document.activeElement;
      const view = document.getElementById('view');
      if (ae && view && view.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
      UI.render();
    });

    // v1.10.0 (개선2) — 저장 공간 회수(iOS) 위험을 줄이기 위해 영구 저장을 1회 요청한다.
    // 권한이 없거나 실패해도 조용히 넘어가고, 다시 요청하지 않는다.
    try {
      if (navigator.storage && navigator.storage.persisted && navigator.storage.persist) {
        navigator.storage.persisted().then((ok) => {
          if (!ok) navigator.storage.persist().catch(() => {});
        }).catch(() => {});
      }
    } catch (e) { /* 지원하지 않는 브라우저 */ }

    // 가족 코드 동기화 — 저장소가 준비된 뒤 시작한다(설정은 기기 로컬).
    if (window.Sync) {
      try { Sync.init(); } catch (e) { console.warn('동기화 초기화 실패', e); }
    }

    if (!location.hash) {
      try { history.replaceState(null, '', '#/home'); } catch (e) { location.hash = '#/home'; }
    }

    await UI.render();

    // 하루 한 번 자동 백업 시도
    const b = Store.state.settings.backup;
    const today = U.todayISO();
    if (!b || !b.at || String(b.at).slice(0, 10) !== today) {
      Store.autoBackup('daily').then(() => { if (location.hash === '#/home' || location.hash === '') UI.render(); }).catch(() => {});
    }

    window.addEventListener('online', () => UI.toast('온라인 상태입니다.', 'ok'));
    window.addEventListener('offline', () => UI.toast('오프라인 · 저장과 조회는 그대로 동작합니다.'));

    window.addEventListener('unhandledrejection', (ev) => {
      console.error(ev.reason);
    });

    // iOS 홈 화면 실행 여부 안내(첫 실행 1회)
    try {
      const standalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
      if (!standalone && !sessionStorage.getItem('tupo-install-hint')) {
        sessionStorage.setItem('tupo-install-hint', '1');
        if (/iPhone|iPad|iPod/.test(navigator.userAgent)) {
          setTimeout(() => UI.toast('공유 → 홈 화면에 추가로 앱처럼 사용할 수 있어요.'), 1800);
        }
      }
    } catch (e) { /* private mode 등 */ }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
