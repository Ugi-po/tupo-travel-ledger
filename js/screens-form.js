/* 지출 등록 · 수정 (시간은 선택 사항) */
(function () {
  'use strict';

  let draft = null; // {travelId, expenseId, at, values} — 메모리 전용(새로고침하면 사라짐)
  // v1.10.0 (B2) — 반쯤 쓴 임시 초안은 10분이 지나면 조용히 버린다.
  const DRAFT_TTL_MS = 10 * 60 * 1000;

  function draftAlive() {
    return !!(draft && draft.at && (Date.now() - draft.at) < DRAFT_TTL_MS);
  }

  function dropExpiredDraft() {
    if (draft && !draftAlive()) draft = null;
  }

  function guessCurrency(country) {
    return U.guessCurrency(country);
  }

  function defaultDate() {
    // 최근 입력한 날짜를 그대로 기억한다 (여행 중 연속 입력 편의)
    const last = Store.setting('lastDate', null);
    if (last && U.parseISODate(last)) return last;
    return U.todayISO();
  }

  function catChips(cats, selected, frequentIds) {
    return cats.map((c) => {
      const on = selected === c.id;
      const fav = frequentIds.indexOf(c.id) >= 0;
      return '<button type="button" class="chip ' + (on ? 'on' : '') + '" data-cat="' + c.id + '">' +
        UI.catGlyph(c.name) + U.esc(c.name) + (fav ? '<span class="cnt">★</span>' : '') + '</button>';
    }).join('');
  }

  function paymentChips(cards, method, cardId, legacySnapshot, frequentIds) {
    let html = '<button type="button" class="chip ' + (method === 'cash' ? 'on' : '') + '" data-cash="1">' + UI.icon('cash', 'i') + ' 현금</button>';
    if (legacySnapshot) {
      html += '<button type="button" class="chip ' + (method === 'card' && cardId === '__legacy__' ? 'on' : '') + '" data-card="__legacy__">' +
        UI.icon('card', 'i') + ' ' + U.esc(legacySnapshot.name || '카드') + ' <span class="cnt">삭제됨</span></button>';
    }
    html += cards.map((c) =>
      '<button type="button" class="chip ' + (method === 'card' && cardId === c.id ? 'on' : '') + '" data-card="' + c.id + '">' +
      UI.icon('card', 'i') + ' ' + U.esc(c.name) + ' <span class="cnt">' + (frequentIds && frequentIds.indexOf(c.id) >= 0 ? '★ ' : '') + U.esc(c.owner) + '</span></button>').join('');
    return html;
  }

  function historyHtml(e) {
    const h = Array.isArray(e.editHistory) ? e.editHistory : [];
    if (!h.length) return '<div class="help">아직 수정 이력이 없습니다.</div>';
    return h.slice().reverse().map((entry) => {
      const changes = (entry.changes || []).map((ch) =>
        '<div>' + U.esc(ch.label) + ': <b>' + U.esc(ch.before) + '</b><span class="arrow">→</span><b>' + U.esc(ch.after) + '</b></div>').join('');
      return '<div class="history-item"><div class="h-when">' + U.fmtDateTime(entry.at) + '</div><div class="h-ch">' + changes + '</div></div>';
    }).join('');
  }

  UI.route('/travel/:id/new', function (p) {
    const t = Store.travel(p.id);
    if (!t) return null;
    // 복제로 만든 임시값이 일반 등록 화면까지 따라오지 않게 정리한다.
    if (draft && draft.dupSourceId) draft = null;
    dropExpiredDraft();
    return formScreen(t, null);
  });

  UI.route('/travel/:id/edit/:expId', function (p) {
    const t = Store.travel(p.id);
    if (!t) return null;
    const e = Store.expense(p.expId);
    if (!e || e.travelId !== t.id) {
      return { title: '지출 수정', html: '<div class="info-box danger">' + UI.icon('alert') + '<div>지출을 찾을 수 없습니다. 이미 삭제되었을 수 있습니다.</div></div>', backTo: '#/travel/' + t.id, tab: 'expenses' };
    }
    return formScreen(t, e);
  });

  /** 기존 지출을 새 지출 초안으로 — 원화 확정 금액은 비우고 날짜·시간만 새 기준으로 */
  function duplicateValues(t, e) {
    const today = U.todayISO();
    const inTrip = today >= t.startDate && today <= t.endDate;
    return {
      date: inTrip ? today : e.date,
      time: '',
      title: e.title,
      place: e.place || '',
      categoryId: e.categoryId || null,
      currency: e.currency,
      localAmount: e.localAmount === null || e.localAmount === undefined ? '' : String(e.localAmount),
      krwAmount: '',
      payer: e.payer,
      paymentMethod: e.paymentMethod === 'cash' ? 'cash' : 'card',
      cardId: e.cardId || null,
      memo: e.memo || ''
    };
  }

  UI.route('/travel/:id/dup/:expId', function (p) {
    const t = Store.travel(p.id);
    if (!t) return null;
    const e = Store.expense(p.expId);
    if (!e || e.travelId !== t.id) {
      return { title: '지출 복제', html: '<div class="info-box danger">' + UI.icon('alert') + '<div>복제할 지출을 찾을 수 없습니다. 이미 삭제되었을 수 있습니다.</div></div>', backTo: '#/travel/' + t.id + '/expenses', tab: 'expenses' };
    }
    draft = { travelId: t.id, expenseId: null, at: Date.now(), values: duplicateValues(t, e), dupSourceId: e.id };
    return formScreen(t, null, { duplicateOf: e });
  });

  /**
   * 수정 화면으로 들어오기 직전에 보던 화면 — 저장·취소·삭제 후 그 화면(과 스크롤 위치)으로 돌아간다.
   * 대시보드의 최근 지출, 지출 목록, 통계의 지출 목록에서 들어올 수 있다. 직접 주소로 연 경우엔 null.
   */
  function editReturnPath(t) {
    const prev = (UI.previousPath && UI.previousPath()) || '';
    const allowed = ['/travel/' + t.id, '/travel/' + t.id + '/expenses', '/travel/' + t.id + '/stats',
      '/travel/' + t.id + '/unconfirmed', '/unconfirmed', '/home'];
    if (allowed.indexOf(prev) < 0) return null;
    // 지출 목록에서 결제 주체로 걸러 보던 중이면 그 필터까지 그대로 돌아간다(v1.8.5).
    if (prev === '/travel/' + t.id + '/expenses') {
      const payer = window.ExpenseListState && window.ExpenseListState.payer;
      if (payer && U.PAYER_SLUGS[payer]) return '#' + prev + '?payer=' + U.PAYER_SLUGS[payer];
    }
    return '#' + prev;
  }

  function formScreen(t, e, opts) {
    const isEdit = !!e;
    const dupOf = (opts && opts.duplicateOf) || null;
    const isDup = !!dupOf;
    // 목록으로 돌아갈 곳: 수정이면 들어오기 전 화면, 새 지출이면 기존과 같은 곳.
    const backPath = (isEdit && editReturnPath(t)) || (isEdit || isDup ? '#/travel/' + t.id + '/expenses' : '#/travel/' + t.id);
    const cats = Store.categoriesOf(t.id);
    const freqCards = Store.frequentCards(t.id, 4);
    const cards = freqCards.concat(Store.sortedCards().filter((c) => !freqCards.some((f) => f.id === c.id)));
    const frequent = Store.frequentCategories(t.id, 5).map((c) => c.id);
    dropExpiredDraft();
    const d = (draft && draft.travelId === t.id && draft.expenseId === (e ? e.id : null)) ? draft.values : null;
    const draftAgeMin = d ? Math.max(1, Math.floor((Date.now() - (draft.at || Date.now())) / 60000)) : 0;

    const lastCard = Store.setting('lastCardId', null);
    let defCardId = null;
    if (cards.length) defCardId = (lastCard && cards.find((c) => c.id === lastCard)) ? lastCard : cards[0].id;
    const defMethod = Store.setting('lastPaymentMethod', cards.length ? 'card' : 'cash');

    const values = d || {
      date: e ? e.date : defaultDate(),
      time: e ? (e.time || '') : '', // 시간은 선택 사항 — 기본값 비움
      title: e ? e.title : '',
      place: e ? e.place : '',
      categoryId: e ? e.categoryId : (frequent[0] || (cats[0] && cats[0].id) || null),
      currency: e ? e.currency : (Store.setting('lastCurrency', null) || guessCurrency(t.country)),
      localAmount: e ? (e.localAmount === null || e.localAmount === undefined ? '' : String(e.localAmount)) : '',
      krwAmount: e && e.krwConfirmed ? String(e.krwAmount) : '',
      payer: e ? e.payer : Store.setting('lastPayer', '빅포'),
      paymentMethod: e ? e.paymentMethod : (defMethod === 'cash' ? 'cash' : 'card'),
      cardId: e ? e.cardId : defCardId,
      memo: e ? e.memo : ''
    };
    const legacyCategory = !!(isEdit && e && e.categoryId && !cats.some((c) => c.id === e.categoryId));
    if (values.categoryId && !cats.some((c) => c.id === values.categoryId)) {
      values.categoryId = legacyCategory ? '__legacy__' : (cats[0] ? cats[0].id : null);
    }
    const legacyCard = !!(isEdit && e && e.paymentMethod === 'card' && e.cardSnapshot && (!e.cardId || !Store.card(e.cardId)));
    if (legacyCard) values.cardId = '__legacy__';
    if (values.paymentMethod === 'card' && !values.cardId) values.cardId = defCardId;
    if (!cards.length && values.paymentMethod === 'card') values.paymentMethod = 'cash';

    const currencies = U.CURRENCIES.map((c) =>
      '<option value="' + c.code + '"' + (values.currency === c.code ? ' selected' : '') + '>' + c.code + ' · ' + c.name + ' (' + c.symbol + ')</option>').join('');

    let html = '<form id="expense-form" autocomplete="off" novalidate>';
    if (d) {
      // v1.10.0 (B2) — 복원한 초안임을 알리고, 원하면 한 번에 지울 수 있게 한다.
      html += '<div class="info-box" id="ef-draft-note" style="margin-bottom:12px"><span class="ii">' + UI.icon('restore') + '</span>' +
        '<div>작성 중이던 내용을 불러왔습니다 · ' + draftAgeMin + '분 전 <button type="button" class="link-btn" id="ef-draft-clear">지우기</button>' +
        '<div class="help" style="margin-top:4px">10분이 지나면 자동으로 버려집니다. 저장하지 않고 앱을 닫으면 초안은 남지 않습니다.</div></div></div>';
    }
    if (isDup) {
      html += '<div class="info-box" style="margin-bottom:12px"><span class="ii">' + UI.icon('restore') + '</span><div><b>‘' + U.esc(dupOf.title) + '’</b>에서 복제했습니다. 원화 확정 금액은 비워 두었으니 필요하면 입력하세요.</div></div>';
    }
    html += '<div class="card pad">' +
      '<div class="field-row">' +
      '<div><label class="form-label" for="ef-date">날짜 <span class="req">필수</span></label><input class="input" id="ef-date" type="date" value="' + U.esc(values.date) + '" required></div>' +
      '<div><label class="form-label" for="ef-time">시간 <span class="opt">선택</span></label>' +
      '<div class="time-row"><input class="input" id="ef-time" type="time" value="' + U.esc(values.time) + '">' +
      '<button type="button" class="btn sm ghost" id="ef-now">지금</button></div></div>' +
      '</div>' +
      '<div class="help" style="margin-top:8px">시간을 비워 두어도 저장됩니다. 목록은 입력한 순서대로 표시됩니다.</div>' +
      '<div class="field"><label class="form-label" for="ef-title">지출 내역 <span class="req">필수</span></label>' +
      '<input class="input" id="ef-title" type="text" maxlength="60" placeholder="예: 점심 라멘" value="' + U.esc(values.title) + '" required enterkeyhint="next"></div>' +
      '<div class="field"><label class="form-label" for="ef-place">장소 <span class="opt">선택</span></label>' +
      '<input class="input" id="ef-place" type="text" maxlength="50" placeholder="매장명 또는 위치" value="' + U.esc(values.place) + '"></div>' +
      '</div>' +

      '<div class="form-section"><label class="form-label">카테고리 <span class="req">필수</span> <span class="opt">· 자주 쓰는 순 ★</span></label>' +
      '<div class="chips">' +
      (legacyCategory ? '<button type="button" class="chip ' + (values.categoryId === '__legacy__' ? 'on' : '') + '" data-cat="__legacy__">' +
        UI.catGlyph(e.categoryName || '기타') + U.esc(e.categoryName || '기타') + ' <span class="cnt">삭제됨</span></button>' : '') +
      catChips(cats, values.categoryId === '__legacy__' ? null : values.categoryId, frequent) + '</div>' +
      (legacyCategory ? '<div class="help">삭제된 카테고리로 저장된 지출입니다. 그대로 두면 기록이 유지됩니다.</div>' : '') + '</div>' +

      '<div class="form-section"><label class="form-label" for="ef-local">금액 <span class="req">필수</span></label>' +
      '<div class="input-group"><select class="select" id="ef-currency">' + currencies + '</select>' +
      '<input class="input money" id="ef-local" type="text" inputmode="decimal" placeholder="0" value="' + U.esc(U.moneyText(values.localAmount)) + '"></div>' +
      '<div class="field mt12"><label class="form-label" for="ef-krw">원화 금액 <span class="opt">선택 · 나중에 입력 가능</span></label>' +
      '<input class="input money" id="ef-krw" type="text" inputmode="decimal" placeholder="예: 17,200" value="' + U.esc(U.moneyText(values.krwAmount)) + '">' +
      '<div class="fx-est" id="ef-est" aria-live="polite" hidden>' +
      '<div class="fx-est-main"><span class="fx-est-lab">예상 약</span> <b class="fx-est-val" id="ef-est-val">—</b> <span class="fx-est-note">(기준 환율 참고)</span></div>' +
      '<button type="button" class="btn sm ghost fx-est-btn" id="ef-est-fill">예상 금액 채우기</button>' +
      '</div>' +
      '<div class="help" id="ef-krw-help">비워 두면 <b>원화 미확정</b>으로 저장되고, 나중에 입력하면 자동 확정됩니다.</div></div></div>' +

      '<div class="form-section"><label class="form-label">결제 주체 <span class="req">필수</span></label>' +
      '<div class="seg" id="ef-payers">' + U.PAYERS.map((p) =>
        '<button type="button" class="sb' + (values.payer === p ? ' on' : '') + '" data-payer="' + p + '">' +
        UI.payerFace(p) + '<span class="sb-t">' + p + '</span></button>').join('') + '</div>' +
      '<div class="help" id="ef-payer-help">' + (values.payer === '사전 결제' ? '사전 결제는 여행 중 지출·여행 중 1일 평균·정산에서 제외되고, 여행 전체 총지출과 전체 1일 평균에는 포함됩니다.' : '빅포·소포·공동 비용은 여행 중 지출로 합산됩니다.') + '</div></div>' +

      '<div class="form-section"><label class="form-label">결제 수단 <span class="req">필수</span></label>' +
      '<div class="chips" id="ef-payment">' + paymentChips(cards, values.paymentMethod, values.cardId, legacyCard ? e.cardSnapshot : null, freqCards.map((c) => c.id)) + '</div>' +
      (legacyCard ? '<div class="help">삭제된 카드로 결제한 기록입니다. 그대로 두면 카드명이 유지됩니다.</div>' : '') +
      (cards.length ? '' : '<div class="help">등록된 카드가 없습니다. 현금으로 저장하거나 <a href="#/cards">카드를 먼저 등록</a>해 주세요.</div>') +
      '<button type="button" class="link-btn" id="ef-add-card" style="margin-top:4px">+ 카드 빠르게 추가</button></div>' +

      '<div class="form-section"><label class="form-label" for="ef-memo">메모 <span class="opt">선택</span></label>' +
      '<textarea class="textarea" id="ef-memo" maxlength="300" placeholder="예: 2인 기준, 팁 포함">' + U.esc(values.memo) + '</textarea></div>';

    if (isEdit) {
      html += '<div class="form-section"><button type="button" class="btn ghost wide" id="ef-duplicate">' + UI.icon('plus-circle', 'i') + ' 복제해서 새로 쓰기</button>' +
        '<div class="help" style="text-align:center">제목·장소·카테고리·금액·결제 정보를 그대로 채워 새 지출로 열어요.</div></div>' +
        '<div class="form-section"><div class="section-head" style="margin-left:2px"><h2>수정 이력</h2><span class="sub">' + (e.editHistory ? e.editHistory.length : 0) + '회</span></div>' +
        '<div class="card pad">' + historyHtml(e) + '</div></div>' +
        '<div class="form-section"><button type="button" class="btn danger wide" id="ef-delete">' + UI.icon('trash', 'i') + ' 휴지통으로 이동</button>' +
        '<div class="help" style="text-align:center">삭제해도 휴지통에서 언제든 복구할 수 있습니다.</div></div>';
    }

    html += '<div class="form-sticky"><button type="button" class="btn ghost" id="ef-cancel">취소</button>' +
      '<button type="submit" class="btn primary save" id="ef-save">' + (isEdit ? '수정 저장' : '저장') + '</button></div></form>';

    return {
      title: isDup ? '지출 복제' : isEdit ? '지출 수정' : '지출 등록',
      sub: isDup ? '새 지출로 저장' : t.name,
      tab: 'add',
      hideTab: true,
      backTo: backPath,
      tight: false,
      html: html,
      mount: function (el) { mountForm(el, t, e, isEdit, isDup, backPath); }
    };
  }

  function mountForm(el, t, e, isEdit, isDup, backPath) {
    const form = el.querySelector('#expense-form');
    const dateEl = el.querySelector('#ef-date');
    const timeEl = el.querySelector('#ef-time');
    const titleEl = el.querySelector('#ef-title');
    const placeEl = el.querySelector('#ef-place');
    const currencyEl = el.querySelector('#ef-currency');
    const localEl = el.querySelector('#ef-local');
    const krwEl = el.querySelector('#ef-krw');
    const krwHelp = el.querySelector('#ef-krw-help');
    const estBox = el.querySelector('#ef-est');
    const estVal = el.querySelector('#ef-est-val');
    const estFill = el.querySelector('#ef-est-fill');
    const fx = Store.fxOf(t.id);
    const memoEl = el.querySelector('#ef-memo');
    const payerHelp = el.querySelector('#ef-payer-help');
    const saveBtn = el.querySelector('#ef-save');

    const draftClear = el.querySelector('#ef-draft-clear');
    if (draftClear) draftClear.onclick = () => { draft = null; UI.render(); };

    let payer = e ? e.payer : Store.setting('lastPayer', '빅포');

    let categoryId = (el.querySelector('[data-cat].on') || {}).getAttribute
      ? (el.querySelector('[data-cat].on') || {}).getAttribute('data-cat')
      : (e ? e.categoryId : null);

    let paymentMethod = e ? e.paymentMethod : (el.querySelector('[data-cash].on') ? 'cash' : 'card');
    let cardId = e ? e.cardId : null;
    if (!cardId) {
      const onCard = el.querySelector('[data-card].on');
      cardId = onCard ? onCard.getAttribute('data-card') : null;
    }
    if (!el.querySelector('[data-card].on') && !el.querySelector('[data-cash].on')) {
      const firstCard = el.querySelector('[data-card]');
      if (firstCard) { cardId = firstCard.getAttribute('data-card'); paymentMethod = 'card'; firstCard.classList.add('on'); }
      else { paymentMethod = 'cash'; const cash = el.querySelector('[data-cash]'); if (cash) cash.classList.add('on'); }
    }

    function syncKrwHelp() {
      if (currencyEl.value === 'KRW') {
        krwHelp.innerHTML = '통화가 <b>KRW</b>이므로 현지 금액과 원화 금액이 같게 저장됩니다.';
      } else {
        krwHelp.innerHTML = '비워 두면 <b>원화 미확정</b>으로 저장되고, 나중에 입력하면 자동 확정됩니다.';
      }
    }
    syncKrwHelp();

    /**
     * 지출 입력 중 예상 원화 (v1.9.7) — Store.estimatedKrw와 같은 식(localAmount ÷ 단위 × 원)으로
     * 계산해 원화 칸 아래에 참고용으로만 보여 준다. 원화 칸은 절대 자동으로 채우지 않는다.
     */
    function estimateNow() {
      if (!fx) return null;
      const cur = currencyEl.value;
      if (!cur || cur === 'KRW' || cur !== fx.currency) return null;
      const local = U.num(localEl.value);
      if (local === null || !isFinite(local) || local <= 0) return null;
      const est = Math.round(local * fx.perUnit);
      return isFinite(est) && est > 0 ? est : null;
    }

    function updateEstimate() {
      if (!estBox) return;
      const est = estimateNow();
      if (est === null) {
        estBox.hidden = true;
        estBox.classList.remove('soft');
        estBox.removeAttribute('data-est');
        return;
      }
      const typed = krwEl.value.trim();
      const hasKrw = typed !== '' && U.num(typed) !== null;
      estVal.textContent = U.fmtKrw(est);
      estBox.dataset.est = String(est);
      estBox.hidden = false;
      estBox.classList.toggle('soft', hasKrw);
      if (estFill) estFill.hidden = hasKrw;
      estBox.setAttribute('title', fx.unit + ' ' + fx.currency + ' = ' + U.fmtKrw(fx.krw) + ' 기준으로 계산한 참고 금액입니다.');
    }

    currencyEl.addEventListener('change', () => {
      syncKrwHelp();
      if (currencyEl.value === 'KRW') {
        const v = localEl.value.trim() || krwEl.value.trim();
        if (v) { localEl.value = v; krwEl.value = v; }
      }
      updateEstimate();
    });
    // v1.10.2 — 금액 칸에 1,000단위 쉼표를 입력하는 동안 바로 넣는다(커서는 제자리).
    U.bindMoneyInput(localEl, (next) => {
      if (currencyEl.value === 'KRW') krwEl.value = next;
      updateEstimate();
    });
    U.bindMoneyInput(krwEl, (next) => {
      if (currencyEl.value === 'KRW') localEl.value = next;
      updateEstimate();
    });

    const nowBtn = el.querySelector('#ef-now');
    if (nowBtn) nowBtn.onclick = () => { timeEl.value = U.nowHHmm(); capture(el); };

    el.querySelectorAll('[data-cat]').forEach((b) => {
      b.onclick = () => {
        categoryId = b.getAttribute('data-cat');
        el.querySelectorAll('[data-cat]').forEach((x) => x.classList.toggle('on', x === b));
      };
    });

    el.querySelectorAll('[data-payer]').forEach((b) => {
      b.onclick = () => {
        payer = b.getAttribute('data-payer');
        el.querySelectorAll('[data-payer]').forEach((x) => x.classList.toggle('on', x === b));
        payerHelp.textContent = payer === '사전 결제'
          ? '사전 결제는 여행 중 지출·여행 중 1일 평균·정산에서 제외되고, 여행 전체 총지출과 전체 1일 평균에는 포함됩니다.'
          : '빅포·소포·공동 비용은 여행 중 지출로 합산됩니다.';
      };
    });

    el.querySelectorAll('[data-card]').forEach((b) => {
      b.onclick = () => {
        paymentMethod = 'card';
        cardId = b.getAttribute('data-card');
        el.querySelectorAll('[data-card]').forEach((x) => x.classList.toggle('on', x === b));
        el.querySelector('[data-cash]').classList.remove('on');
      };
    });
    const cashBtn = el.querySelector('[data-cash]');
    if (cashBtn) cashBtn.onclick = () => {
      paymentMethod = 'cash';
      cardId = null;
      el.querySelectorAll('[data-card]').forEach((x) => x.classList.remove('on'));
      cashBtn.classList.add('on');
    };

    el.querySelector('#ef-add-card').onclick = () => {
      capture(el);
      UI.formSheet({
        title: '카드 추가',
        sub: '한 번 등록하면 모든 여행에서 다시 쓸 수 있어요.',
        fields: [
          { key: 'name', label: '카드명', value: '', placeholder: '예: 트래블로그', required: true },
          { key: 'issuer', label: '카드사', value: '', placeholder: '예: 하나카드' },
          { key: 'owner', label: '소유자', kind: 'select', value: '빅포', options: ['빅포', '소포'] }
        ],
        confirmText: '카드 추가',
        onSubmit: async (v) => {
          if (!v.name) throw new Error('카드명을 입력해 주세요.');
          const created = await Store.addCard(v);
          // 폼을 다시 그려 새 카드를 칩에 즉시 반영하고 선택한다 (입력값은 draft로 복원)
          if (!draft || draft.travelId !== t.id || draft.expenseId !== (e ? e.id : null)) {
            draft = { travelId: t.id, expenseId: e ? e.id : null, at: Date.now(), values: collect() };
          }
          draft.at = Date.now();
          draft.values.paymentMethod = 'card';
          draft.values.cardId = created.id;
          UI.toast('카드를 추가하고 선택했어요.', 'ok');
          setTimeout(() => { UI.render(); }, 40);
        }
      });
    };

    function collect() {
      return {
        date: dateEl.value,
        time: timeEl.value,
        title: titleEl.value,
        place: placeEl.value,
        categoryId: categoryId,
        currency: currencyEl.value,
        localAmount: localEl.value,
        krwAmount: krwEl.value,
        payer: payer,
        paymentMethod: paymentMethod,
        cardId: cardId,
        memo: memoEl.value
      };
    }
    function capture() {
      draft = { travelId: t.id, expenseId: e ? e.id : null, at: Date.now(), values: collect() };
    }
    function clearDraft() { draft = null; }

    // 참고용 예상 금액을 원화 칸에 옮겨 적기 — 누를 때만, 사용자가 빈 칸일 때만 동작한다.
    if (estFill) {
      estFill.onclick = () => {
        const est = estimateNow();
        if (est === null) return;
        krwEl.value = U.moneyText(est);
        updateEstimate();
        capture();
        UI.toast('예상 금액을 원화 칸에 넣었어요. 저장하면 확정됩니다.', 'ok');
      };
    }
    updateEstimate();

    [dateEl, timeEl, titleEl, placeEl, localEl, krwEl, memoEl].forEach((x) => x.addEventListener('change', () => capture()));
    if (currencyEl) currencyEl.addEventListener('change', () => capture());
    el.querySelectorAll('[data-cat],[data-payer],[data-card],[data-cash]').forEach((x) => x.addEventListener('click', () => setTimeout(() => capture(), 0)));

    el.querySelector('#ef-cancel').onclick = async () => {
      const dirty = !!collect().title || !!collect().localAmount;
      if (dirty) {
        const ok = await UI.confirm({ title: '작성을 취소할까요?', message: '입력한 내용은 저장되지 않습니다.', confirmText: '나가기', danger: true });
        if (!ok) return;
      }
      clearDraft();
      stopLeaveWatch();
      // 수정 화면에서 돌아오면 보던 화면의 스크롤 위치를 되살린다(히스토리에도 남기지 않는다).
      UI.go(backPath, { replace: true, restore: true });
    };

    if (isEdit) {
      const dupBtn = el.querySelector('#ef-duplicate');
      if (dupBtn) dupBtn.onclick = () => { clearDraft(); UI.go('#/travel/' + t.id + '/dup/' + e.id); };
      el.querySelector('#ef-delete').onclick = async () => {
        const ok = await UI.confirm({
          title: '휴지통으로 이동할까요?',
          message: '<b>' + U.esc(e.title) + '</b><br>삭제해도 휴지통에서 원래 여행으로 복구할 수 있습니다.',
          confirmText: '휴지통으로 이동', danger: true
        });
        if (!ok) return;
        await Store.deleteExpense(e.id);
        clearDraft();
        stopLeaveWatch();
        UI.toast('휴지통으로 옮겼어요. 더보기 → 휴지통에서 복구할 수 있어요.', 'ok');
        UI.go(backPath, { replace: true, restore: true });
      };
    }

    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const v = collect();
      // v1.10.3 — 빠진 항목·형식 오류는 그 칸을 흔들어 알리고 포커스를 옮긴다.
      const catWrap = el.querySelector('[data-cat]') ? el.querySelector('[data-cat]').closest('.chips') : null;
      if (!v.date) { UI.invalid(dateEl, '날짜를 선택해 주세요.'); return; }
      if (!v.title.trim()) { UI.invalid(titleEl, '지출 내역을 입력해 주세요.'); return; }
      if (!v.categoryId) { UI.invalid(catWrap || titleEl, '카테고리를 선택해 주세요.'); return; }
      if (v.localAmount.trim() === '' || U.num(v.localAmount) === null) { UI.invalid(localEl, '현지 금액을 입력해 주세요.'); return; }
      if (v.currency !== 'KRW' && v.krwAmount !== '' && U.num(v.krwAmount) === null) { UI.invalid(krwEl, '원화 금액을 숫자로 입력해 주세요.'); return; }
      if (!v.payer) { UI.invalid(el.querySelector('#ef-payers'), '결제 주체를 선택해 주세요.'); return; }
      if (v.paymentMethod === 'card' && !v.cardId) { UI.invalid(el.querySelector('#ef-payment'), '결제 카드를 선택하거나 현금을 선택해 주세요.'); return; }
      const h = UI.busy(saveBtn, { label: isEdit ? '수정 중…' : '저장 중…' });
      if (!h) return;
      try {
        const legacyCatSel = v.categoryId === '__legacy__';
        const legacyCardSel = v.cardId === '__legacy__';
        await Store.saveExpense({
          travelId: t.id,
          date: v.date,
          time: v.time,
          title: v.title,
          place: v.place,
          categoryId: legacyCatSel ? null : v.categoryId,
          categoryName: legacyCatSel && e ? e.categoryName : undefined,
          currency: v.currency,
          localAmount: v.localAmount,
          krwAmount: v.krwAmount === '' ? null : v.krwAmount,
          payer: v.payer,
          paymentMethod: v.paymentMethod,
          cardId: legacyCardSel ? null : v.cardId,
          keepCardSnapshot: legacyCardSel && e ? e.cardSnapshot : null,
          memo: v.memo
        }, e ? e.id : null);
        clearDraft();
        stopLeaveWatch();
        UI.toast(isEdit ? '수정했어요.' : '저장했어요.', 'ok');
        UI.go(isEdit ? backPath : '#/travel/' + t.id + '/expenses', { replace: true, restore: true });
      } catch (err) {
        h.fail();
        UI.toast(err.message || String(err), 'err');
      }
    };

    // 화면 이탈 시 임시 보관 — 저장·취소·삭제는 해시가 바뀌지 않는 replace 이동이라
    // 그 경로에서는 직접 리스너를 떼고, 남아 있어도 이 폼이 이미 화면에서 빠졌으면 건너뛴다.
    function onLeave() {
      if (form.isConnected && document.getElementById('expense-form')) capture();
      window.removeEventListener('hashchange', onLeave);
    }
    window.addEventListener('hashchange', onLeave);
    function stopLeaveWatch() { window.removeEventListener('hashchange', onLeave); }
  }
})();
