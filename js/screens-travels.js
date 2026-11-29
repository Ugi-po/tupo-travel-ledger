/* 여행 목록 — 전체/진행 중/예정/종료 필터 + 검색 + 정렬 */
(function () {
  'use strict';

  const state = { q: '', filter: 'all', sort: 'recent' };

  const FILTERS = [
    { key: 'all', label: '전체' },
    { key: 'active', label: '진행 중' },
    { key: 'upcoming', label: '예정' },
    { key: 'ended', label: '종료' }
  ];
  const SORTS = [
    { key: 'recent', label: '최근 여행순' },
    { key: 'old', label: '오래된 여행순' },
    { key: 'name', label: '이름순' },
    { key: 'amount', label: '지출 많은 순' }
  ];

  function statusKey(t) {
    const st = Store.travelStatus(t);
    return st === 'archived' ? 'ended' : st;
  }

  function matched() {
    const q = state.q.trim().toLowerCase();
    let list = Store.sortedTravels().filter((t) => {
      if (state.filter !== 'all' && statusKey(t) !== state.filter) return false;
      if (!q) return true;
      return (String(t.name) + ' ' + String(t.country || '')).toLowerCase().indexOf(q) >= 0;
    });
    if (state.sort === 'old') list = list.slice().sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)));
    else if (state.sort === 'name') list = list.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko'));
    else if (state.sort === 'amount') list = list.slice().sort((a, b) => Store.summary(b.id).totalKrw - Store.summary(a.id).totalKrw);
    return list;
  }

  function card(t) {
    const s = Store.summary(t.id);
    const st = Store.travelStatus(t);
    const cls = st === 'active' ? 'green' : st === 'upcoming' ? 'amber' : 'gray';
    const label = st === 'active' ? '여행 중' : st === 'upcoming' ? '예정' : st === 'ended' ? '종료' : '보관';
    const days = U.daysInclusive(t.startDate, t.endDate);
    return '<a class="trip-card' + (t.coverImage ? ' has-cover' : '') + '" href="#/travel/' + t.id + '" data-trip="' + t.id + '">' +
      (t.coverImage ? '<div class="tc-cover"><img src="' + U.esc(t.coverImage) + '" alt="" loading="lazy"></div>' : '') +
      '<div class="tc-top"><div class="tc-name">' + U.esc(t.name) + '</div><span class="badge ' + cls + '">' + label + '</span></div>' +
      '<div class="tc-meta">' + (t.country ? '<span>' + U.esc(t.country) + '</span><span class="sep">·</span>' : '') +
      '<span>' + U.fmtDateShort(t.startDate) + ' – ' + U.fmtDateShort(t.endDate) + '</span><span class="sep">·</span><span>' + days + '일</span></div>' +
      '<div class="tc-bottom"><div class="tc-amt"><label>총 지출</label>' + U.fmtKrw(s.totalKrw) + '</div>' +
      '<div class="tc-count">지출 ' + s.expenseCount + '건' + (s.unconfirmedCount ? ' · <span style="color:var(--pre)">미확정 ' + s.unconfirmedCount + '</span>' : '') + '</div></div>' +
      '</a>';
  }

  function listHtml() {
    const list = matched();
    if (!list.length) {
      const q = state.q.trim();
      return UI.emptyState(UI.mascot('couple', 'empty-mascot'),
        q ? '검색 결과가 없어요' : (state.filter === 'all' ? '아직 여행이 없어요' : '해당하는 여행이 없어요'),
        q ? '다른 이름이나 나라로 다시 찾아볼까요?' : '여행명·국가·기간만 입력하면 기본 카테고리 13개가 자동으로 준비됩니다.',
        q ? '' : '<a class="btn primary" href="#/travel/new">새 여행 만들기</a>');
    }
    return '<div class="trip-grid">' + list.map(card).join('') + '</div>';
  }

  function countHtml() {
    const n = matched().length;
    return '여행 ' + n + '개' + (state.q.trim() ? ' · “' + U.esc(state.q.trim()) + '” 검색' : '');
  }

  UI.route('/travels', function () {
    const all = Store.sortedTravels();
    const counts = { all: all.length, active: 0, upcoming: 0, ended: 0 };
    all.forEach((t) => { counts[statusKey(t)]++; });

    let html = '<div class="search-field">' +
      '<span class="si">' + UI.icon('search') + '</span>' +
      '<input class="input" id="trv-q" type="search" enterkeyhint="search" placeholder="여행명 · 국가 검색" value="' + U.esc(state.q) + '" autocomplete="off"></div>' +
      '<div class="chips mt12" id="trv-filters">' +
      FILTERS.map((f) => '<button class="chip ' + (state.filter === f.key ? 'on' : '') + '" data-f="' + f.key + '">' + f.label + '<span class="cnt">' + (counts[f.key] || 0) + '</span></button>').join('') +
      '</div>' +
      '<div class="toolbar"><select class="select" id="trv-sort" aria-label="정렬">' +
      SORTS.map((s) => '<option value="' + s.key + '"' + (state.sort === s.key ? ' selected' : '') + '>' + s.label + '</option>').join('') +
      '</select></div>' +
      '<div class="row between mt16" style="margin:16px 4px 10px"><span class="small muted" id="trv-count">' + countHtml() + '</span>' +
      '<a class="link" href="#/travel/new" style="font-size:13px">+ 새 여행</a></div>' +
      '<div data-list>' + listHtml() + '</div>';

    return {
      title: '여행 목록',
      sub: '전체 ' + all.length + '개 · 진행 중 ' + counts.active + ' · 예정 ' + counts.upcoming,
      tab: 'travels',
      backTo: '#/home',
      html: html,
      actions: '<a class="icon-btn" href="#/travel/new" aria-label="새 여행">' + UI.icon('plus') + '</a>',
      mount: function (el) {
        const q = el.querySelector('#trv-q');
        const listEl = el.querySelector('[data-list]');
        const countEl = el.querySelector('#trv-count');
        const refresh = () => {
          listEl.innerHTML = listHtml();
          countEl.innerHTML = countHtml();
        };
        q.addEventListener('input', () => { state.q = q.value; refresh(); });
        q.addEventListener('search', () => { state.q = q.value; refresh(); });
        el.querySelectorAll('#trv-filters [data-f]').forEach((b) => {
          b.onclick = () => { state.filter = b.getAttribute('data-f'); UI.render(); };
        });
        el.querySelector('#trv-sort').onchange = (e) => { state.sort = e.target.value; UI.render(); };
        listEl.addEventListener('click', (e) => {
          const a = e.target.closest('[data-trip]');
          if (!a) return;
          e.preventDefault();
          UI.go('#/travel/' + a.getAttribute('data-trip'));
        });
      }
    };
  });
})();
