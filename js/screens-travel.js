/* 여행 대시보드 · 일자별 지출 목록 · 내보내기 */
(function () {
  'use strict';

  /* 지출 목록 화면의 필터 상태(통계에서 카테고리로 이동할 때 사용) */
  const listState = { travelId: null, filter: 'all', categoryId: null, payer: '', q: '' };
  window.ExpenseListState = listState;

  function payerText(e) { return e.payer || '공동 비용'; }

  /** 지출 목록에서 그 결제 주체만 보는 주소 */
  function payerHref(travelId, payer) {
    return '#/travel/' + travelId + '/expenses' + (payer ? '?payer=' + U.payerSlug(payer) : '');
  }

  function expenseItem(e, opts) {
    opts = opts || {};
    const cat = e.categoryId ? Store.category(e.categoryId) : null;
    const catName = cat ? cat.name : (e.categoryName || '기타');
    const subParts = ['<span>' + U.esc(catName) + '</span>'];
    const detail = e.place || e.memo || '';
    if (detail) subParts.push('<span>' + U.esc(detail) + '</span>');
    subParts.push('<span>' + U.esc(payerText(e)) + '</span>');
    const est = Store.estimatedKrw(e);
    const right = e.krwConfirmed
      ? '<div class="exp-krw">' + U.fmtKrw(e.krwAmount) + '</div>'
      : '<div class="exp-krw unconf">원화 미확정</div>' +
      (est === null ? '' : '<div class="exp-est">예상 약 ' + U.fmtKrw(est) + '</div>');
    const local = e.currency === 'KRW' ? '' : '<div class="exp-local">' + U.fmtLocal(e.localAmount, e.currency) + '</div>';
    const deletedTag = e.deleted ? '<span class="badge gray">삭제됨</span>' : '';
    // 결제 주체는 아래 보조 줄(카테고리 · 장소 · 결제 주체)에만 표시한다(v1.8.6).
    return '<button class="exp-item ' + (e.deleted ? 'deleted' : '') + '" data-exp="' + e.id + '"' + (opts.disabled ? ' disabled' : '') + '>' +
      UI.catIcon(catName) +
      '<div class="exp-mid">' +
      '<div class="exp-title"><span class="tt">' + U.esc(e.title) + '</span>' + deletedTag + '</div>' +
      '<div class="exp-sub">' + subParts.join('<span class="sep">·</span>') + '</div>' +
      '</div>' +
      '<div class="exp-right">' + right + local + '</div></button>';
  }

  function dayHead(g) {
    if (g.type === 'prep') {
      // v1.10.1 — 날짜 기준 묶음은 「여행 전 지출」. 부제 「여행 중 지출에 포함」은 없애고 이름·금액만 둔다.
      return '<div class="day-head"><span class="di">' + UI.icon('suitcase') + '</span><span>여행 전 지출</span>' +
        '<span class="d-sum">' + U.fmtKrw(g.krw) + '</span></div>';
    }
    return '<div class="day-head"><span class="di">' + UI.icon('calendar') + '</span><span>' + U.fmtDayLong(g.date) + '</span>' +
      '<span class="d-day">' + g.dayIndex + '일차</span><span class="d-sum">' + U.fmtKrw(g.krw) + '</span></div>';
  }

  function dayGroupsHtml(t, filtered) {
    const groups = Store.groupByDay(t.id, filtered);
    if (!groups.length) {
      return '<div class="empty"><div class="emoji">' + UI.mascot('couple', 'empty-mascot sm') + '</div><div class="et">해당하는 지출이 없어요</div>' +
        '<div class="es">다른 일차나 카테고리를 선택해 보세요.</div></div>';
    }
    return groups.map((g) =>
      '<div class="day-block" data-group="' + g.key + '">' + dayHead(g) +
      '<div class="exp-list">' + g.items.map((e) => expenseItem(e)).join('') + '</div></div>').join('');
  }

  function recentHtml(travelId, limit) {
    const list = Store.expensesOf(travelId).slice(0, limit || 5);
    if (!list.length) return '';
    return '<div class="exp-list">' + list.map((e) => expenseItem(e)).join('') + '</div>';
  }

  /* ---------------- 여행 대시보드 ---------------- */
  UI.route('/travel/:id', function (p) {
    const t = Store.travel(p.id);
    if (!t) return null;
    if (Store.setting('lastTravelId') !== t.id) {
      Store.saveSettings({ lastTravelId: t.id }).catch(function () {});
    }
    const s = Store.summary(t.id);
    const st = Store.travelStatus(t);
    const statusLabel = st === 'active' ? '여행 중' : st === 'upcoming' ? '예정' : st === 'ended' ? '종료' : '보관함';
    const maxPayer = Math.max(s.byPayer['빅포'], s.byPayer['소포'], s.byPayer['공동 비용'], 1);

    let html = '';
    // 표지 사진(v1.9.11) — 썸네일을 누르면 그 사진만 크게 본다(캡션은 여행명).
    const coverThumb = t.coverImage
      ? '<button type="button" class="hero-cover" data-lb data-lb-caption="' + U.esc(t.name) + '" data-lb-label="표지 사진 크게 보기"' +
        ' aria-label="' + U.esc(t.name) + ' 표지 사진 크게 보기" title="표지 사진 크게 보기">' +
        '<img src="' + U.esc(t.coverImage) + '" alt=""></button>'
      : '';
    html += '<div class="hero">' +
      '<div class="hero-top">' + coverThumb +
      '<div class="hero-name">' + U.esc(t.name) + '</div>' +
      '<span class="status-chip ' + st + '"><span class="dot"></span>' + statusLabel + '</span></div>' +
      '<div class="hero-meta">' + (t.country ? U.esc(t.country) + ' · ' : '') + U.fmtDateShort(t.startDate) + ' – ' + U.fmtDateShort(t.endDate) + ' · ' + s.tripDays + '일</div>' +
      '<div class="hero-total-label">총 지출</div>' +
      '<div class="hero-total" data-cu="' + Math.round(s.totalKrw) + '" data-cu-fmt="krw" data-cu-key="travel-hero-' + t.id + '">' + U.fmtKrw(s.totalKrw) + '</div>' +
      '<div class="hero-sub">사전 결제 포함 · 지출 ' + s.expenseCount + '건</div>' +
      (s.estimatedCount ? '<div class="hero-est">예상 포함 약 ' + U.fmtKrw(s.estimatedTotalKrw) + ' (참고)</div>' : '') +
      (s.fx ? '<div class="hero-fx">기준 환율 ' + s.fx.unit + ' ' + U.esc(s.fx.currency) + ' = ' + U.fmtKrw(s.fx.krw) + '</div>' : '') +
      '<div class="hero-actions"><a class="btn white" href="#/travel/' + t.id + '/new">' + UI.icon('plus', 'i') + '지출 등록</a>' +
      '<a class="btn primary" href="#/travel/' + t.id + '/expenses">' + UI.icon('list', 'i') + '지출 목록</a></div>' +
      '</div>';

    if (s.unconfirmedCount) {
      html += '<a class="banner mt12" href="#/travel/' + t.id + '/unconfirmed" style="text-decoration:none;display:flex">' +
        '<span class="ii">' + UI.icon('alert') + '</span>' +
        '<div class="bt"><div class="b1">원화 미확정 ' + s.unconfirmedCount + '건' + (s.estimatedCount ? ' · 예상 참고 ' + U.fmtKrw(s.estimatedKrw) : '') + '</div>' +
        '<div class="b2">원화 금액을 입력하면 자동으로 확정됩니다</div></div>' +
        '<span class="badge amber">입력하기</span></a>';
    }

    // 결제 주체별 (통계 하단과 동일한 집계 유지)
    html += '<div class="section"><div class="section-head"><h2>결제 주체별</h2><span class="sub">원화 확정 기준</span></div>' +
      '<div class="card pad">' +
      ['빅포', '소포', '공동 비용'].map((p) => {
        const key = U.PAYER_KEYS[p];
        const v = s.byPayer[p] || 0;
        return '<a class="bar-row tap" href="' + payerHref(t.id, p) + '" aria-label="' + U.esc(p) + ' 지출 목록 보기">' +
          '<div class="br-top"><div class="br-name">' + UI.payerLead(p, key) + '</div>' +
          '<div class="br-val">' + U.fmtKrw(v) + '<span class="pct">' + (s.tripKrw ? Math.round(v / s.tripKrw * 100) : 0) + '%</span></div>' +
          '<span class="br-chev">' + UI.icon('chev') + '</span></div>' +
          '<div class="bar-track"><div class="bar-fill ' + key + '" style="width:' + (v / maxPayer * 100).toFixed(1) + '%"></div></div></a>';
      }).join('') +
      '<a class="bar-row tap pre-row" href="' + payerHref(t.id, '사전 결제') + '" style="margin-top:4px;padding-top:14px;border-top:1px dashed var(--line)" aria-label="사전 결제 지출 목록 보기">' +
      '<div class="br-top"><div class="br-name"><span class="dot" style="background:var(--pre)"></span>사전 결제 <span class="badge amber" style="margin-left:2px">정산 제외</span></div>' +
      '<div class="br-val">' + U.fmtKrw(s.preKrw) + '</div><span class="br-chev">' + UI.icon('chev') + '</span></div>' +
      '<div class="bar-track"><div class="bar-fill pre" style="width:' + (s.preKrw ? 100 : 0) + '%"></div></div></a>' +
      '<div class="help" style="margin-top:10px">빅포 + 소포 + 공동 비용 = 여행 중 지출. 사전 결제는 총지출에만 더해집니다. 주체를 누르면 그 지출만 모아 봅니다.</div>' +
      '</div></div>';

    // 최근 지출
    html += '<div class="section"><div class="section-head"><h2>최근 지출</h2><a class="link" href="#/travel/' + t.id + '/expenses">전체 ' + s.expenseCount + '건</a></div>';
    if (s.expenseCount) html += recentHtml(t.id, 5);
    else html += '<div class="card pad">' + UI.emptyState(UI.mascot('sopo', 'empty-mascot'), '아직 기록된 지출이 없어요', '여행 중 현지 통화와 금액만 빠르게 입력해 보세요. 소포가 기다리고 있어요.', '<a class="btn primary" href="#/travel/' + t.id + '/new">첫 지출 기록</a>') + '</div>';
    html += '</div>';

    // 바로가기
    html += '<div class="section"><div class="section-head"><h2>바로가기</h2></div><div class="menu-grid">' +
      '<a class="menu-tile" href="#/travel/' + t.id + '/stats"><span class="mi">' + UI.icon('donut') + '</span><span class="mt">통계 · 대시보드</span><span class="ms">카테고리 · 날짜 · 카드</span></a>' +
      '<a class="menu-tile" href="#/travel/' + t.id + '/categories"><span class="mi">' + UI.icon('tag') + '</span><span class="mt">카테고리 관리</span><span class="ms">' + Store.categoriesOf(t.id).length + '개 · 순서 변경</span></a>' +
      '<a class="menu-tile" href="#/cards"><span class="mi">' + UI.icon('card') + '</span><span class="mt">카드 관리</span><span class="ms">' + Store.sortedCards().length + '개 등록됨</span></a>' +
      '<a class="menu-tile" href="#/travel/' + t.id + '/unconfirmed"><span class="mi">' + UI.icon('cash') + '</span><span class="mt">원화 미확정</span><span class="ms">' + s.unconfirmedCount + '건</span></a>' +
      '<a class="menu-tile" href="#/import"><span class="mi">' + UI.icon('upload') + '</span><span class="mt">엑셀 가져오기</span><span class="ms">과거 여행 일괄 등록</span></a>' +
      '<button class="menu-tile" data-act="export"><span class="mi">' + UI.icon('download') + '</span><span class="mt">내보내기</span><span class="ms">XLSX · PDF · CSV</span></button>' +
      '<a class="menu-tile" href="#/trash"><span class="mi">' + UI.icon('trash') + '</span><span class="mt">휴지통</span><span class="ms">복구 · 영구 삭제</span></a>' +
      '<a class="menu-tile" href="#/travel/' + t.id + '/edit"><span class="mi">' + UI.icon('edit') + '</span><span class="mt">여행 정보 수정</span><span class="ms">이름 · 기간 · 국가</span></a>' +
      '</div></div>';

    return {
      title: t.name,
      sub: (t.country ? t.country + ' · ' : '') + U.fmtDateShort(t.startDate) + ' – ' + U.fmtDateShort(t.endDate),
      tab: 'home',
      backTo: '#/home',
      html: html,
      switcher: 'travel',
      travelId: t.id,
      actions: '<button class="icon-btn" data-act="menu" aria-label="여행 메뉴">' + UI.icon('more') + '</button>',
      mount: function (el) {
        const exportBtn = el.querySelector('[data-act="export"]');
        if (exportBtn) exportBtn.onclick = () => openExport(t);
        const menuBtn = document.querySelector('#appbar [data-act="menu"]');
        if (menuBtn) menuBtn.onclick = () => openTravelMenu(t);
        el.querySelectorAll('[data-exp]').forEach((b) => {
          b.onclick = () => UI.go('#/travel/' + t.id + '/edit/' + b.getAttribute('data-exp'));
        });
      }
    };
  });

  function openTravelMenu(t) {
    const isArchived = !!t.archived;
    const body = '<div class="grip"></div><h3>' + U.esc(t.name) + '</h3><div class="sheet-sub">여행 관리</div>' +
      '<div class="list">' +
      '<a class="list-row" href="#/travel/' + t.id + '/edit"><div class="lr-main"><div class="lr-title">' + UI.icon('edit', 'i') + ' 여행 정보 수정</div></div><span class="chev">' + UI.icon('chev') + '</span></a>' +
      '<button class="list-row" data-act="archive"><div class="lr-main"><div class="lr-title">' + UI.icon('archive', 'i') + ' ' + (isArchived ? '보관함에서 꺼내기' : '보관함으로 이동') + '</div><div class="lr-sub">' + (isArchived ? '다시 여행 목록에 표시합니다' : '과거 여행은 보관함에 정리하고 그대로 조회할 수 있습니다') + '</div></div></button>' +
      '<button class="list-row" data-act="xlsx"><div class="lr-main"><div class="lr-title">' + UI.icon('download', 'i') + ' 엑셀(XLSX) 내보내기</div><div class="lr-sub">요약 + 지출 내역</div></div></button>' +
      '<button class="list-row" data-act="pdf"><div class="lr-main"><div class="lr-title">' + UI.icon('download', 'i') + ' PDF 리포트 저장</div><div class="lr-sub">A4 · 오프라인</div></div></button>' +
      '<button class="list-row" data-act="csv"><div class="lr-main"><div class="lr-title">' + UI.icon('download', 'i') + ' CSV 내보내기</div></div></button>' +
      '<a class="list-row" href="#/travel/' + t.id + '/categories"><div class="lr-main"><div class="lr-title">' + UI.icon('tag', 'i') + ' 카테고리 관리</div></div><span class="chev">' + UI.icon('chev') + '</span></a>' +
      '</div>' +
      '<div class="sheet-actions"><button class="btn ghost" data-x="close">닫기</button></div>';
    const { root } = UI.overlay(body);
    root.querySelector('[data-x="close"]').onclick = UI.closeOverlay;
    root.querySelector('[data-act="archive"]').onclick = async () => {
      UI.closeOverlay();
      const ok = await UI.confirm({
        title: isArchived ? '보관함에서 꺼낼까요?' : '보관함으로 옮길까요?',
        message: isArchived ? '여행 목록에 다시 표시됩니다.' : '지출·통계·내보내기는 그대로 유지되며, 언제든 다시 꺼낼 수 있습니다.',
        confirmText: isArchived ? '꺼내기' : '보관하기'
      });
      if (!ok) return;
      await Store.setArchived(t.id, !isArchived);
      UI.toast(isArchived ? '보관함에서 꺼냈어요.' : '보관함으로 옮겼어요.', 'ok');
      UI.go(isArchived ? '#/travel/' + t.id : '#/home');
    };
    root.querySelector('[data-act="xlsx"]').onclick = () => { UI.closeOverlay(); LedgerIO.exportTravel(t.id, 'xlsx'); };
    root.querySelector('[data-act="pdf"]').onclick = () => { UI.closeOverlay(); LedgerIO.exportTravel(t.id, 'pdf'); };
    root.querySelector('[data-act="csv"]').onclick = () => { UI.closeOverlay(); LedgerIO.exportTravel(t.id, 'csv'); };
  }

  function openExport(t) {
    const body = '<div class="grip"></div><h3>내보내기</h3><div class="sheet-sub">' + U.esc(t.name) + '의 지출을 파일로 저장합니다.</div>' +
      '<div class="list">' +
      '<button class="list-row" data-act="xlsx"><div class="lr-main"><div class="lr-title">' + UI.icon('download', 'i') + ' 엑셀 파일 (.xlsx)</div><div class="lr-sub">요약 + 지출 내역 · 엑셀에서 바로 열기</div></div><span class="chev">' + UI.icon('download') + '</span></button>' +
      '<button class="list-row" data-act="pdf"><div class="lr-main"><div class="lr-title">' + UI.icon('download', 'i') + ' PDF 리포트 (.pdf)</div><div class="lr-sub">A4 리포트 · 오프라인에서도 저장 · 인쇄·공유</div></div><span class="chev">' + UI.icon('download') + '</span></button>' +
      '<button class="list-row" data-act="csv"><div class="lr-main"><div class="lr-title">' + UI.icon('download', 'i') + ' CSV 파일 (.csv)</div><div class="lr-sub">UTF-8 BOM · 다른 앱에서도 호환</div></div><span class="chev">' + UI.icon('download') + '</span></button>' +
      '</div>' +
      '<div class="info-box mt16"><span class="ii">' + UI.icon('alert') + '</span><div>과거·보관된 여행도 똑같이 내보낼 수 있습니다. JSON 전체 백업은 <b>더보기 → 백업·복원</b>에서 받으세요.</div></div>' +
      '<div class="sheet-actions"><button class="btn ghost" data-x="close">닫기</button></div>';
    const { root } = UI.overlay(body);
    root.querySelector('[data-x="close"]').onclick = UI.closeOverlay;
    root.querySelector('[data-act="xlsx"]').onclick = () => { UI.closeOverlay(); LedgerIO.exportTravel(t.id, 'xlsx'); };
    root.querySelector('[data-act="pdf"]').onclick = () => { UI.closeOverlay(); LedgerIO.exportTravel(t.id, 'pdf'); };
    root.querySelector('[data-act="csv"]').onclick = () => { UI.closeOverlay(); LedgerIO.exportTravel(t.id, 'csv'); };
  }

  /* ---------------- 일자별 지출 목록 ---------------- */
  UI.route('/travel/:id/expenses', function (p) {
    const t = Store.travel(p.id);
    if (!t) return null;
    if (listState.travelId !== t.id) {
      listState.travelId = t.id;
      listState.filter = 'all';
      listState.categoryId = null;
      listState.payer = '';
      listState.q = '';
    }
    if (typeof listState.q !== 'string') listState.q = '';

    // 대시보드·통계의 결제 주체를 누르면 ?payer= 로 들어온다 — 그 주체로 바로 걸러 보여 준다.
    // 주소가 이 화면의 결제 주체 필터의 기준이다: 값이 없으면 전체, 모르는 값도 전체.
    const query = (UI.query && UI.query()) || {};
    listState.payer = Object.prototype.hasOwnProperty.call(query, 'payer')
      ? U.payerFromParam(query.payer) : '';

    const base = Store.expensesOf(t.id);
    const cats = Store.categoriesOf(t.id);
    const catNameOf = (e) => {
      const c = e.categoryId ? Store.category(e.categoryId) : null;
      return c ? c.name : (e.categoryName || '기타');
    };
    const catOptions = ['<option value="">모든 카테고리</option>'].concat(
      cats.map((c) => '<option value="' + c.id + '"' + (listState.categoryId === c.id ? ' selected' : '') + '>' + U.esc(c.name) + '</option>')
    ).concat(
      Array.from(new Set(base.filter((e) => !e.categoryId || !cats.some((c) => c.id === e.categoryId)).map((e) => e.categoryName || '기타')))
        .map((n) => '<option value="name:' + U.esc(n) + '"' + (listState.categoryId === 'name:' + n ? ' selected' : '') + '>' + U.esc(n) + ' (삭제됨)</option>')
    ).join('');

    function matchesCategory(e) {
      if (!listState.categoryId) return true;
      if (listState.categoryId.indexOf('name:') === 0) return (e.categoryName || '기타') === listState.categoryId.slice(5);
      return e.categoryId === listState.categoryId;
    }

    function matchesPayer(e) {
      return !listState.payer || payerText(e) === listState.payer;
    }

    function matchesQuery(e) {
      const q = (listState.q || '').trim().toLowerCase();
      if (!q) return true;
      const hay = [e.title, e.place, e.memo, catNameOf(e)].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    }

    function compute() {
      const byCat = base.filter(matchesCategory);
      const byPayer = byCat.filter(matchesPayer);
      const items = byPayer.filter(matchesQuery);
      const groupsAll = Store.groupByDay(t.id, items);
      const total = items.reduce((a, e) => a + (e.krwConfirmed ? Number(e.krwAmount) || 0 : 0), 0);
      const estimated = items.reduce((a, e) => {
        const v = Store.estimatedKrw(e);
        return a + (v === null ? 0 : v);
      }, 0);
      // 주체 칩의 건수는 카테고리·검색까지 적용한 결과에서 센다(일차 칩 건수와 같은 기준).
      const searched = byCat.filter(matchesQuery);
      const payerCounts = { all: searched.length };
      U.PAYERS.forEach((p) => { payerCounts[p] = 0; });
      searched.forEach((e) => { payerCounts[payerText(e)] = (payerCounts[payerText(e)] || 0) + 1; });
      return { byCat: byCat, byPayer: byPayer, items: items, groupsAll: groupsAll, total: total, estimated: estimated, payerCounts: payerCounts };
    }

    let cur = compute();
    if (listState.filter !== 'all' && !cur.groupsAll.some((g) => g.key === listState.filter)) listState.filter = 'all';
    const shown = listState.filter === 'all' ? cur.groupsAll : cur.groupsAll.filter((g) => g.key === listState.filter);

    function chipsHtml(c) {
      const chips = [{ key: 'all', label: '전체', n: c.items.length }].concat(
        c.groupsAll.map((g) => ({ key: g.key, label: g.type === 'prep' ? '여행 전 지출' : g.dayIndex + '일차', n: g.count }))
      );
      return chips.map((ch) => '<button class="chip ' + (listState.filter === ch.key ? 'on' : '') + '" data-filter="' + ch.key + '">' + ch.label +
        '<span class="cnt">' + ch.n + '</span></button>').join('');
    }

    /* 결제 주체 필터 칩 — 전체 / 빅포 / 소포 / 공동 비용 / 사전 결제 */
    function payerChipsHtml(c) {
      const chips = [{ key: '', label: '전체', n: c.payerCounts.all }].concat(
        U.PAYERS.map((p) => ({ key: p, label: p, n: c.payerCounts[p] || 0, dot: U.PAYER_KEYS[p] }))
      );
      return chips.map((ch) => '<button type="button" class="chip payer-chip' + (listState.payer === ch.key ? ' on' : '') +
        '" data-payer="' + U.esc(ch.key) + '" aria-pressed="' + (listState.payer === ch.key ? 'true' : 'false') + '">' +
        (ch.dot ? '<span class="pdot ' + ch.dot + '"></span>' : '') + U.esc(ch.label) +
        '<span class="cnt">' + ch.n + '</span></button>').join('');
    }

    function bodyHtml(c, shownGroups) {
      const q = (listState.q || '').trim();
      const pay = listState.payer;
      let out = '';
      if (shownGroups.length) {
        out += shownGroups.map((g) =>
          '<div class="day-block" data-group="' + g.key + '">' + dayHead(g) +
          '<div class="exp-list">' + g.items.map((e) => expenseItem(e)).join('') + '</div></div>').join('');
      } else if (!c.items.length && base.length) {
        const emptyTitle = q && pay ? '‘' + U.esc(q) + '’ · ' + U.esc(pay) + ' 지출이 없어요'
          : q ? '‘' + U.esc(q) + '’ 검색 결과 없음'
          : pay ? U.esc(pay) + ' 지출이 없어요' : '해당하는 지출이 없어요';
        const emptySub = q && pay ? '검색어를 지우거나 결제 주체를 전체로 바꿔 보세요.'
          : q ? '다른 검색어로 찾아보거나 검색어를 지워 보세요.'
          : pay ? '결제 주체를 바꾸거나 전체로 보세요.' : '다른 일차나 카테고리를 선택해 보세요.';
        out += '<div class="empty" style="padding:28px 8px"><div class="emoji">' + UI.mascot('couple', 'empty-mascot sm') + '</div><div class="et">' +
          emptyTitle + '</div><div class="es">' + emptySub + '</div>' +
          (q ? '<div class="mt16"><button class="btn sm ghost" data-act="clear-q">검색어 지우기</button></div>' : '') +
          (pay ? '<div class="mt16"><button class="btn sm ghost" data-act="clear-payer">전체 보기</button></div>' : '') + '</div>';
      } else if (!c.items.length) {
        out += '<div class="empty" style="padding:28px 8px"><div class="emoji">' + UI.mascot('sopo', 'empty-mascot sm') + '</div><div class="et">지출이 없어요</div>' +
          '<div class="es">여행 중 지출을 기록하면 일자별로 정리됩니다.</div>' +
          '<div class="mt16"><a class="btn primary" href="#/travel/' + t.id + '/new">지출 등록</a></div></div>';
      } else {
        out += '<div class="empty" style="padding:28px 8px"><div class="emoji">' + UI.mascot('sopo', 'empty-mascot sm') + '</div><div class="et">해당하는 지출이 없어요</div>' +
          '<div class="es">다른 일차나 카테고리를 선택해 보세요.</div></div>';
      }
      if (c.items.length) {
        const estTxt = c.estimated ? ' · 예상 참고 ' + U.fmtKrw(c.estimated) : '';
        const sumTxt = '합계(원화 확정) ' + U.fmtKrw(c.total);
        let line;
        if (q) line = (pay ? pay + ' 지출 · ' : '') + '검색 ' + c.items.length + '건 · ' + sumTxt + estTxt;
        else if (pay) line = pay + ' 지출 ' + c.items.length + '건 · ' + sumTxt + estTxt;
        else line = '목록 합계(원화 확정) ' + U.fmtKrw(c.total) + ' · ' + c.items.length + '건' + estTxt;
        out += '<div class="list-total" id="exp-total">' + line + '</div>';
      }
      return out;
    }

    const payerLabel = () => '결제 주체' + (listState.payer ? ' · ' + listState.payer + '만 보는 중' : '');

    let html = '<div class="card" style="padding-bottom:6px">' +
      '<div class="list-head"><h2>일자별 지출</h2>' +
      '<select class="select select-sm" id="cat-filter" aria-label="카테고리 선택">' + catOptions + '</select></div>' +
      '<div class="search-row"><div class="search-field exp-search' + ((listState.q || '').trim() ? ' has-clear' : '') + '">' +
      '<span class="si">' + UI.icon('search') + '</span>' +
      '<input class="input" id="exp-q" type="search" enterkeyhint="search" autocomplete="off" aria-label="지출 검색" ' +
      'placeholder="지출·장소·카테고리·메모 검색" value="' + U.esc(listState.q || '') + '">' +
      '<button type="button" class="q-clear" id="exp-q-clear" aria-label="검색어 지우기"' + ((listState.q || '').trim() ? '' : ' hidden') + '>×</button>' +
      '</div></div>' +
      '<div class="filter-bar payer-bar"><div class="fl" id="exp-payer-label">' + U.esc(payerLabel()) + '</div>' +
      '<div class="chips" id="exp-payers">' + payerChipsHtml(cur) + '</div></div>' +
      '<div class="filter-bar chips-bar"><div class="fl">일자</div><div class="chips" id="exp-chips">' + chipsHtml(cur) + '</div></div>' +
      '<div id="exp-body" style="padding:0 16px 12px">' + bodyHtml(cur, shown) + '</div>' +
      '</div>';

    // 모르는 주체 값이면 전체로 보여 주고 주소도 깔끔하게 되돌린다.
    if (Object.prototype.hasOwnProperty.call(query, 'payer') && !listState.payer) {
      try { history.replaceState(null, '', payerHref(t.id, '')); } catch (e) { /* 주소는 그대로 둔다 */ }
    }

    // 통계에서 드릴다운해 들어왔다면 뒤로가기는 통계로 돌아간다.
    const cameFrom = (UI.previousPath && UI.previousPath()) || '';
    const backTo = cameFrom === '/travel/' + t.id + '/stats'
      ? '#/travel/' + t.id + '/stats' : '#/travel/' + t.id;

    return {
      title: '지출 목록',
      sub: t.name,
      tab: 'expenses',
      backTo: backTo,
      html: html,
      switcher: 'expenses',
      travelId: t.id,
      actions: '<a class="icon-btn" href="#/travel/' + t.id + '/new" aria-label="지출 등록">' + UI.icon('plus') + '</a>',
      mount: function (el) {
        const qEl = el.querySelector('#exp-q');
        const clearBtn = el.querySelector('#exp-q-clear');
        const chipsEl = el.querySelector('#exp-chips');
        const payerEl = el.querySelector('#exp-payers');
        const payerLabelEl = el.querySelector('#exp-payer-label');
        const bodyEl = el.querySelector('#exp-body');

        function refresh() {
          let c = compute();
          if (listState.filter !== 'all' && !c.groupsAll.some((g) => g.key === listState.filter)) listState.filter = 'all';
          const groups = listState.filter === 'all' ? c.groupsAll : c.groupsAll.filter((g) => g.key === listState.filter);
          chipsEl.innerHTML = chipsHtml(c);
          if (payerEl) payerEl.innerHTML = payerChipsHtml(c);
          if (payerLabelEl) payerLabelEl.textContent = payerLabel();
          bodyEl.innerHTML = bodyHtml(c, groups);
          if (clearBtn) clearBtn.hidden = !(listState.q || '').trim();
          const field = qEl ? qEl.closest('.search-field') : null;
          if (field) field.classList.toggle('has-clear', !!(listState.q || '').trim());
        }

        function setQ(value) {
          listState.q = value;
          refresh();
        }

        /* 결제 주체를 바꾸면 주소(?payer=)도 같이 바꾼다 — 뒤로가기·새로고침에도 같은 화면이 된다. */
        function setPayer(p) {
          listState.payer = U.PAYERS.indexOf(p) >= 0 ? p : '';
          listState.filter = 'all';
          const hash = payerHref(t.id, listState.payer);
          if (location.hash !== hash) {
            try { history.replaceState(null, '', hash); } catch (e) { /* 주소는 그대로 둔다 */ }
          }
          UI.render();
        }

        if (qEl) {
          qEl.addEventListener('input', () => setQ(qEl.value));
          qEl.addEventListener('search', () => setQ(qEl.value));
        }
        if (clearBtn) clearBtn.onclick = () => { if (qEl) qEl.value = ''; setQ(''); if (qEl) qEl.focus(); };

        // 칩·지출 행·빈 상태 버튼은 새로 그려지므로 위임으로 처리한다.
        el.addEventListener('click', (ev) => {
          const pchip = ev.target.closest('[data-payer]');
          if (pchip) { setPayer(pchip.getAttribute('data-payer')); return; }
          const chip = ev.target.closest('[data-filter]');
          if (chip) { listState.filter = chip.getAttribute('data-filter'); UI.render(); return; }
          const item = ev.target.closest('[data-exp]');
          if (item) { UI.go('#/travel/' + t.id + '/edit/' + item.getAttribute('data-exp')); return; }
          const clr = ev.target.closest('[data-act="clear-q"]');
          if (clr) { if (qEl) qEl.value = ''; setQ(''); return; }
          const cpay = ev.target.closest('[data-act="clear-payer"]');
          if (cpay) setPayer('');
        });

        const catSel = el.querySelector('#cat-filter');
        if (catSel) catSel.onchange = () => { listState.categoryId = catSel.value || null; listState.filter = 'all'; UI.render(); };
      }
    };
  });

  /* ---------------- 파일 내보내기 ---------------- */
  // v1.10.3 — 같은 파일을 두 번 누르면 두 번 만들어지지 않게 잠근다(시트는 바로 닫히므로 버튼 대신 안내).
  let exportRunning = false;

  const LedgerIO = {
    exportTravel: function (travelId, format) {
      const t = Store.travel(travelId);
      if (!t) { UI.toast('여행을 찾을 수 없습니다.', 'err'); return; }
      if (format === 'pdf') return LedgerIO.exportPdf(travelId);
      if (exportRunning) { UI.toast('파일을 만드는 중이에요. 잠시만 기다려 주세요.'); return; }
      const rows = Store.exportRows(travelId);
      const stamp = U.todayISO();
      const safeName = U.safeFileName(t.name);
      if (rows.length <= 1) {
        // v1.10.0 (개선5) — 지출 0건이면 엑셀은 요약 시트 1장만 저장한다. CSV·PDF는 계속 막되 이유를 함께 알린다.
        if (format !== 'xlsx') {
          UI.toast(format === 'csv' ? '내보낼 지출이 없습니다. CSV는 지출 표만 담습니다.' : '내보낼 지출이 없습니다.', 'err');
          return;
        }
        try {
          const blob = Spreadsheet.buildXlsx([
            { name: '요약', rows: Store.summaryRows(travelId), widths: [26, 18, 12, 10], merges: ['A1:D1'], freeze: false, headerRow: false }
          ]);
          U.downloadBlob(blob, safeName + '_요약_' + stamp + '.xlsx');
          UI.toast('지출이 없어 요약 시트만 저장했어요.', 'ok');
        } catch (e) {
          UI.toast('내보내기 실패: ' + e.message, 'err');
        }
        return;
      }
      const base = safeName + '_지출내역_' + stamp;
      exportRunning = true;
      try {
        if (format === 'csv') {
          U.downloadBlob(Spreadsheet.buildCsv(rows), base + '.csv');
        } else {
          // 요약 시트 + 지출 내역 시트(13열 그대로 → 기존 일괄 업로드 재가져오기 호환)
          const blob = Spreadsheet.buildXlsx(Store.exportSheets(travelId));
          U.downloadBlob(blob, base + '.xlsx');
        }
        UI.toast((format === 'csv' ? 'CSV' : '엑셀') + ' 파일을 저장했어요.', 'ok');
      } catch (e) {
        UI.toast('내보내기 실패: ' + e.message, 'err');
      } finally {
        exportRunning = false;
      }
    },
    exportPdf: function (travelId) {
      const t = Store.travel(travelId);
      if (!t) { UI.toast('여행을 찾을 수 없습니다.', 'err'); return; }
      if (!Store.expensesOf(travelId).length) { UI.toast('내보낼 지출이 없습니다. PDF 리포트는 지출 내역이 있어야 만들 수 있어요.', 'err'); return; }
      if (exportRunning) { UI.toast('파일을 만드는 중이에요. 잠시만 기다려 주세요.'); return; }
      exportRunning = true;
      UI.toast('A4 리포트를 만드는 중…');
      // 토스트가 먼저 그려진 뒤 캔버스 렌더링이 시작되도록 한 프레임 양보
      setTimeout(function () {
        try {
          const out = PdfReport.build(travelId);
          U.downloadBlob(out.blob, out.filename);
          UI.toast('PDF 리포트(' + out.pageCount + '쪽)를 저장했어요.', 'ok');
        } catch (e) {
          UI.toast('PDF 생성 실패: ' + e.message, 'err');
        } finally {
          exportRunning = false;
        }
      }, 80);
    },
    template: function (format) {
      const rows = Store.templateRows();
      try {
        if (format === 'csv') {
          U.downloadBlob(Spreadsheet.buildCsv(rows), '투포_업로드양식.csv');
        } else {
          const blob = Spreadsheet.buildXlsx([
            { name: '지출내역', rows: rows, widths: [18, 17, 16, 22, 12, 10, 12, 12, 12, 11, 10, 14, 24] },
            {
              name: '작성안내',
              rows: [
                ['투포 여행 가계부 — 업로드 양식 안내'],
                [''],
                ['1. 첫 줄(헤더)은 그대로 두고 2번째 줄부터 지출을 입력하세요.'],
                ['2. 날짜는 2026-10-02 또는 2026-10-02 12:30 형식으로 입력합니다. 시간은 생략해도 됩니다.'],
                ['3. 현지 통화는 JPY, USD, EUR, TWD, THB, VND, GBP, CNY, AUD, KRW 등을 사용합니다.'],
                ['4. 원화 금액을 비워 두면 "원화 미확정"으로 저장됩니다.'],
                ['5. 결제 주체는 빅포, 소포, 공동 비용, 사전 결제 중 하나입니다.'],
                ['6. 결제 수단은 카드 또는 현금입니다. 카드명을 적으면 카드가 없을 때 자동 등록할 수 있습니다.'],
                ['7. 카테고리가 없으면 자동 등록하거나 기존 카테고리에 매칭할 수 있습니다.'],
                ['8. 여행명을 비우면 가져오기 화면에서 선택한 여행으로 들어갑니다.']
              ],
              widths: [90]
            }
          ]);
          U.downloadBlob(blob, '투포_업로드양식.xlsx');
        }
        UI.toast('양식을 저장했어요.', 'ok');
      } catch (e) {
        UI.toast('양식 생성 실패: ' + e.message, 'err');
      }
    }
  };

  window.LedgerIO = LedgerIO;
  window.ExpenseItem = { html: expenseItem, catGlyph: UI.catGlyph, dayHead: dayHead, dayGroupsHtml: dayGroupsHtml };
})();
