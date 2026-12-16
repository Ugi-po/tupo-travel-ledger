/* 여행별 통계 — 도넛 차트 · 결제 주체 · 날짜 · 카드 · 통화 */
(function () {
  'use strict';

  let openCat = null;
  let openCatTravel = null;

  function catExpenses(travelId, cat) {
    const list = Store.expensesOf(travelId);
    if (cat.categoryId) return list.filter((e) => e.categoryId === cat.categoryId);
    return list.filter((e) => !e.categoryId && (e.categoryName || '기타') === cat.name.replace(' (삭제됨)', ''));
  }

  UI.route('/travel/:id/stats', function (p) {
    const t = Store.travel(p.id);
    if (!t) return null;
    const s = Store.summary(t.id);
    const hasData = s.expenseCount > 0;
    if (openCatTravel !== t.id) { openCat = null; openCatTravel = t.id; }

    let html = '';

    if (!hasData) {
      html += '<div class="card pad">' + UI.emptyState(UI.mascot('couple', 'empty-mascot'), '아직 통계가 없어요', '지출을 기록하면 카테고리·날짜·카드별 통계가 자동으로 만들어집니다.', '<a class="btn primary" href="#/travel/' + t.id + '/new">지출 기록</a>') + '</div>';
      return { title: '통계', sub: t.name, tab: 'stats', backTo: '#/travel/' + t.id, html: html,
        switcher: 'stats', travelId: t.id };
    }

    /* 1. 카테고리별 지출 — 도넛 */
    const rows = s.categories.map((c, i) => ({ value: c.krw, color: UI.palette(i), cat: c, idx: i }));
    const donutRows = rows.filter((r) => r.value > 0);
    html += '<div class="card donut-card">' +
      '<div class="row between" style="padding:0 1px"><h2 style="font-size:17px;font-weight:780;letter-spacing:-.4px">카테고리별 지출</h2>' +
      '<span class="small muted">' + s.expenseCount + '건</span></div>' +
      '<div class="donut-body"><div class="donut-side">' +
      (s.totalKrw > 0
        ? UI.donut(donutRows, '총 지출', U.fmtKrw(s.totalKrw), { value: s.totalKrw, key: 'stats-donut-' + t.id })
        : '<div style="padding:18px 0 8px" class="center"><div class="donut-v" style="font-size:20px">' + U.fmtKrw(0) + '</div><div class="help">원화 확정된 지출이 아직 없습니다.</div></div>') +
      '<div style="text-align:center;margin:-4px 0 6px" class="help">항목을 누르면 그 카테고리 지출이 펼쳐집니다.</div>' +
      '</div>' +
      '<div class="cat-rows">' +
      rows.map((r) => {
        const c = r.cat;
        const pct = s.totalKrw ? (c.krw / s.totalKrw * 100) : 0;
        const key = 'c' + r.idx;
        const open = openCat === key;
        const items = catExpenses(t.id, c);
        return '<button class="cat-row ' + (open ? 'open' : '') + '" data-cat="' + key + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
          '<span class="cr-dot" style="background:' + r.color + '"></span>' +
          '<span class="cr-name">' + U.esc(c.name) + '<span class="cnt">' + c.count + '건</span></span>' +
          '<span class="cr-amt">' + U.fmtKrw(c.krw) + '</span>' +
          '<span class="cr-pct">' + pct.toFixed(0) + '%</span>' +
          '<span class="cr-chev">' + UI.icon('chev') + '</span></button>' +
          (open ? '<div class="cat-expand"><div class="exp-list">' +
            (items.length ? items.map((e) => window.ExpenseItem.html(e)).join('')
              : '<div class="help" style="padding:10px 2px">원화 미확정 지출만 있어 표시할 내역이 없습니다.</div>') +
            '</div><div style="padding:6px 2px 10px"><button class="link-btn" data-goto="' + r.idx + '">지출 목록에서 보기 →</button></div></div>' : '');
      }).join('') +
      '</div></div>' +
      (s.categories.some((c) => c.krw === 0) ? '<div class="help" style="padding:0 1px 14px">원화 미확정 지출은 카테고리 금액에 포함되지 않습니다.</div>' : '<div style="height:8px"></div>') +
      '</div>';

    /* 2. 결제 주체별 — 통계 하단 유지 */
    const maxPayer = Math.max(s.byPayer['빅포'], s.byPayer['소포'], s.byPayer['공동 비용'], 1);
    const payerCard = '<div class="section"><div class="section-head"><h2>결제 주체별</h2><span class="sub">사전 결제는 정산 제외</span></div>' +
      '<div class="card pad">' +
      ['빅포', '소포', '공동 비용', '사전 결제'].map((p) => {
        const key = U.PAYER_KEYS[p];
        const v = s.byPayer[p] || 0;
        const base = p === '사전 결제' ? s.totalKrw : s.tripKrw;
        return '<a class="bar-row tap" href="#/travel/' + t.id + '/expenses?payer=' + U.payerSlug(p) + '" aria-label="' + U.esc(p) + ' 지출 목록 보기">' +
          '<div class="br-top"><div class="br-name">' + UI.payerLead(p, key) +
          (p === '사전 결제' ? ' <span class="badge amber">정산 제외</span>' : '') + '</div>' +
          '<div class="br-val">' + U.fmtKrw(v) + '<span class="pct">' + (base ? Math.round(v / base * 100) : 0) + '%</span></div>' +
          '<span class="br-chev">' + UI.icon('chev') + '</span></div>' +
          '<div class="bar-track"><div class="bar-fill ' + key + '" style="width:' + (p === '사전 결제' ? (v ? 100 : 0) : (v / maxPayer * 100)).toFixed(1) + '%"></div></div></a>';
      }).join('') +
      '<div class="help">빅포 + 소포 + 공동 비용 = 여행 중 지출 ' + U.fmtKrw(s.tripKrw) + ' · 사전 결제는 여행 전체 총지출에만 포함됩니다. 주체를 누르면 그 지출만 모아 봅니다.</div>' +
      '</div></div>';

    /* 3. 날짜별 추이 — v1.10.0 (B1) 막대는 datesTrip(사전 결제 제외 = 여행 중 지출) 기준 */
    const dateMap = {};
    (s.datesTrip || []).forEach((d) => { dateMap[d.date] = d; });
    const days = [];
    for (let i = 0; i < s.tripDays; i++) {
      const d = U.addDays(t.startDate, i);
      days.push({ date: d, krw: dateMap[d] ? dateMap[d].krw : 0, count: dateMap[d] ? dateMap[d].count : 0 });
    }
    const outside = (s.datesTrip || []).filter((d) => d.date < t.startDate || d.date > t.endDate);
    const maxDay = Math.max.apply(null, days.map((d) => d.krw).concat(outside.map((d) => d.krw)).concat([1]));
    const dateCard = '<div class="section"><div class="section-head"><h2>날짜별 추이</h2><span class="sub">원화 확정 기준</span></div>' +
      '<div class="card pad"><div class="scroll-x"><div class="day-chart" style="min-width:' + Math.max(260, days.length * 34) + 'px">' +
      days.map((d) => {
        const h = d.krw ? Math.max(4, Math.round(d.krw / maxDay * 100)) : 0;
        return '<div class="dc ' + (d.krw ? '' : 'zero') + '" title="' + d.date + ' ' + U.fmtKrw(d.krw) + '">' +
          '<div class="bar" style="height:' + h + '%"></div><div class="lbl">' + U.monthDay(d.date) + '</div></div>';
      }).join('') + '</div></div>' +
      (outside.length ? '<div class="help">여행 기간 밖(여행 전 지출): ' + outside.map((d) => U.monthDay(d.date) + ' ' + U.fmtKrw(d.krw) +
        (d.preKrw ? ' (사전 결제 ' + U.fmtKrw(d.preKrw) + '은 제외)' : '')).join(' · ') + '</div>' : '') +
      '<div class="help">막대는 여행 중 지출(사전 결제 제외) 기준입니다.</div>' +
      '</div></div>';

    /* 4. 카드별 / 통화별 */
    const cardsCard = '<div class="section"><div class="section-head"><h2>카드별 사용 금액</h2><span class="sub">현금 제외</span></div>' +
      '<div class="card">' + (s.cards.length ? s.cards.map((c) => {
        const owner = c.owner === '소포' ? '<span class="pill small">소포</span>' : c.owner === '빅포' ? '<span class="pill big">빅포</span>' : '';
        return '<div class="list-row"><div class="lr-main"><div class="lr-title">' + UI.icon('card', 'i') + ' ' + U.esc(c.name) + ' ' + owner + '</div>' +
          '<div class="lr-sub">' + c.count + '건</div></div><div class="lr-right"><div class="v">' + U.fmtKrw(c.krw) + '</div></div></div>';
      }).join('') : '<div class="empty" style="padding:24px"><div class="es">카드 결제 기록이 없습니다.</div></div>') + '</div>' +
      '<div class="help">카드가 삭제되어도 과거 지출의 카드명은 그대로 표시됩니다.</div></div>';

    const curCard = '<div class="section"><div class="section-head"><h2>현지 통화별 합계</h2><span class="sub">환율 환산 없음</span></div>' +
      '<div class="card">' + s.currencies.map((c) => {
        const info = U.currencyInfo(c.code);
        return '<div class="list-row"><div class="lr-main"><div class="lr-title">' + info.symbol + ' ' + c.code + ' <span class="muted tiny">' + U.esc(info.name) + '</span></div>' +
          '<div class="lr-sub">' + c.count + '건</div></div><div class="lr-right"><div class="v">' + U.fmtNumber(c.total, info.decimals) + '</div></div></div>';
      }).join('') + '</div>' +
      '<div class="help">현지 통화 금액은 통화별로만 합산하며, 임의 환율로 원화 환산하지 않습니다.</div></div>';

    /* 5. 여행 요약 (상단 카드 대신 하단에서 확인) */
    const summaryCard = '<div class="section"><div class="section-head"><h2>여행 요약</h2><span class="sub">원화 확정 기준</span></div>' +
      '<div class="payer-split six">' +
      '<div class="ps"><div class="k">여행 일수</div><div class="v">' + s.tripDays + '일</div></div>' +
      '<div class="ps"><div class="k">전체 총지출</div><div class="v" data-cu="' + Math.round(s.totalKrw) + '" data-cu-fmt="krw" data-cu-key="stats-sum-total-' + t.id + '">' + U.fmtKrw(s.totalKrw) + '</div></div>' +
      '<div class="ps"><div class="k">1일 평균 (전체)</div><div class="v" data-cu="' + Math.round(s.dailyAvgAll) + '" data-cu-fmt="krw" data-cu-key="stats-sum-avgall-' + t.id + '">' + U.fmtKrw(Math.round(s.dailyAvgAll)) + '</div></div>' +
      '<div class="ps"><div class="k">1일 평균 (여행 중)</div><div class="v" data-cu="' + Math.round(s.dailyAvg) + '" data-cu-fmt="krw" data-cu-key="stats-sum-avg-' + t.id + '">' + U.fmtKrw(Math.round(s.dailyAvg)) + '</div></div>' +
      '<div class="ps"><div class="k">여행 중 지출</div><div class="v" data-cu="' + Math.round(s.tripKrw) + '" data-cu-fmt="krw" data-cu-key="stats-sum-trip-' + t.id + '">' + U.fmtKrw(s.tripKrw) + '</div></div>' +
      '<div class="ps"><div class="k">사전 결제</div><div class="v" data-cu="' + Math.round(s.preKrw) + '" data-cu-fmt="krw" data-cu-key="stats-sum-pre-' + t.id + '">' + U.fmtKrw(s.preKrw) + '</div></div>' +
      '</div>' +
      (s.unconfirmedCount
        ? '<a class="banner mt12" href="#/travel/' + t.id + '/unconfirmed" style="text-decoration:none;display:flex"><span class="ii">' + UI.icon('alert') + '</span><div class="bt"><div class="b1">원화 미확정 ' + s.unconfirmedCount + '건</div><div class="b2">원화 합계에서 제외되어 있습니다 · 입력하러 가기</div></div></a>'
        : '<div class="help">모든 지출의 원화 금액이 확정되었습니다.</div>') +
      '</div>';

    html += '<div class="cols">' + payerCard + dateCard + '</div>' +
      '<div class="cols">' + cardsCard + curCard + '</div>' +
      summaryCard;

    if (s.unconfirmed.length) {
      html += '<div class="section"><div class="section-head"><h2>원화 미확정</h2><a class="link" href="#/travel/' + t.id + '/unconfirmed">모두 보기</a></div>' +
        '<div class="exp-list">' + s.unconfirmed.slice(0, 3).map((e) => window.ExpenseItem.html(e)).join('') + '</div></div>';
    }

    return {
      title: '통계',
      sub: t.name,
      tab: 'stats',
      backTo: '#/travel/' + t.id,
      html: html,
      switcher: 'stats',
      travelId: t.id,
      mount: function (el) {
        el.querySelectorAll('[data-cat]').forEach((b) => {
          b.onclick = () => {
            const key = b.getAttribute('data-cat');
            openCat = (openCat === key) ? null : key;
            UI.render();
          };
        });
        el.querySelectorAll('[data-goto]').forEach((b) => {
          b.onclick = (ev) => {
            ev.stopPropagation();
            const idx = Number(b.getAttribute('data-goto'));
            const cat = s.categories[idx];
            window.ExpenseListState.travelId = t.id;
            window.ExpenseListState.filter = 'all';
            window.ExpenseListState.categoryId = cat && cat.categoryId ? cat.categoryId : (cat ? 'name:' + cat.name.replace(' (삭제됨)', '') : null);
            UI.go('#/travel/' + t.id + '/expenses');
          };
        });
        el.querySelectorAll('[data-exp]').forEach((b) => {
          b.onclick = () => UI.go('#/travel/' + t.id + '/edit/' + b.getAttribute('data-exp'));
        });
      }
    };
  });
})();
