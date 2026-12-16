/* 더보기 · 카드 · 카테고리 · 원화 미확정 · 휴지통 · 백업 · 설정 */
(function () {
  'use strict';

  /* ---------------- 더보기 ---------------- */
  UI.route('/more', function () {
    const tid = UI.currentTravelId();
    const t = tid ? Store.travel(tid) : null;
    const g = Store.globalStats();
    const bs = UI.backupStatusLine();

    let html = '';
    if (t) {
      const s = Store.summary(t.id);
      html += '<a class="card pad" href="#/travel/' + t.id + '" style="display:block;text-decoration:none;color:inherit;margin-bottom:16px">' +
        '<div class="row between"><div><div class="eyebrow">현재 여행</div><div style="font-size:17px;font-weight:750;letter-spacing:-.3px;margin-top:2px">' + U.esc(t.name) + '</div>' +
        '<div class="small muted mt8">' + U.fmtDateShort(t.startDate) + ' – ' + U.fmtDateShort(t.endDate) + ' · 지출 ' + s.expenseCount + '건</div></div>' +
        '<div style="text-align:right"><div class="small muted">총 지출</div><div style="font-size:17px;font-weight:750" class="num">' + U.fmtKrw(s.totalKrw) + '</div></div></div>' +
        '</a>';
    }

    // 여행 관리 — 2×2 타일(카테고리·원화 미확정·카드·휴지통). 여행 목록은 홈 상단·전체 보기·사이드바로 바로 간다(v1.9.0).
    html += '<div class="section" style="margin-top:0"><div class="section-head"><h2>여행 관리</h2></div><div class="menu-grid">' +
      (t ?
        '<a class="menu-tile" href="#/travel/' + t.id + '/categories"><span class="mi">' + UI.icon('tag') + '</span><span class="mt">카테고리 관리</span><span class="ms">' + Store.categoriesOf(t.id).length + '개 · 순서 변경</span></a>' +
        '<a class="menu-tile warn" href="#/travel/' + t.id + '/unconfirmed"><span class="mi">' + UI.icon('cash') + '</span><span class="mt">원화 미확정</span><span class="ms">' + Store.summary(t.id).unconfirmedCount + '건</span>' +
        UI.badge(Store.summary(t.id).unconfirmedCount, { label: '원화 미확정 ' + Store.summary(t.id).unconfirmedCount + '건' }) + '</a>'
        : '<a class="menu-tile" href="#/travel/new" style="grid-column:1/-1"><span class="mi">' + UI.icon('plus') + '</span><span class="mt">여행 만들기</span><span class="ms">먼저 여행을 만들어 주세요 · 카테고리와 원화 미확정은 여행을 만든 뒤에 쓸 수 있어요</span></a>') +
      '<a class="menu-tile" href="#/cards"><span class="mi">' + UI.icon('card') + '</span><span class="mt">카드 관리</span><span class="ms">' + g.cardCount + '개 등록됨</span></a>' +
      '<a class="menu-tile" href="#/trash"><span class="mi">' + UI.icon('trash') + '</span><span class="mt">휴지통</span><span class="ms">' + g.trashCount + '건 · 복구 가능</span>' +
      UI.badge(g.trashCount, { cls: 'tile-badge danger', label: '휴지통 ' + g.trashCount + '건' }) + '</a>' +
      '</div></div>';

    const syncInfo = window.Sync ? Sync.statusInfo() : null;
    const syncLine = syncInfo ? (syncInfo.key === 'off' ? '꺼짐 · 이 기기만 사용' : syncInfo.label + ' · ' + syncInfo.text) : '꺼짐 · 이 기기만 사용';
    html += '<div class="section"><div class="section-head"><h2>함께 쓰기</h2><span class="sub">2인 실시간</span></div><div class="menu-grid one">' +
      '<a class="menu-tile" href="#/sync"><span class="mi">' + UI.icon('cloud') + '</span><span class="mt">공용 동기화 (2인 함께 쓰기)</span><span class="ms">' + U.esc(syncLine) + '</span></a>' +
      '</div></div>';

    html += '<div class="section"><div class="section-head"><h2>데이터</h2></div><div class="menu-grid">' +
      '<a class="menu-tile" href="#/import"><span class="mi">' + UI.icon('upload') + '</span><span class="mt">엑셀 가져오기</span><span class="ms">과거 여행 일괄 등록</span></a>' +
      '<a class="menu-tile" href="#/backup"><span class="mi">' + UI.icon('download') + '</span><span class="mt">백업 · 복원</span><span class="ms">JSON · 자동 백업 ' + (bs.ok === true ? '정상' : bs.ok === false ? '실패' : '대기') + '</span></a>' +
      '<a class="menu-tile" href="#/settings"><span class="mi">' + UI.icon('settings') + '</span><span class="mt">앱 설정</span><span class="ms">테마 · 기본 통화 · 저장 공간</span></a>' +
      '<a class="menu-tile" href="#/guide"><span class="mi">' + UI.icon('home') + '</span><span class="mt">설치 안내</span><span class="ms">홈 화면에 추가하기</span></a>' +
      '</div></div>';

    html += '<div class="section"><div class="section-head"><h2>앱 정보</h2></div><div class="card"><div class="kv" style="padding:13px 15px"><span class="k">버전</span><span class="v">1.10.3 (PWA)</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">저장 위치</span><span class="v">IndexedDB · 연결 시 Supabase</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">서버 · 로그인</span><span class="v">가족 코드(선택)</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">오프라인</span><span class="v">' + (navigator.onLine ? '온라인' : '오프라인에서도 동작') + '</span></div></div>' +
      '<div class="help" style="margin-top:10px">투포 여행 가계부는 빅포와 소포의 여행 지출을 관리하는 개인용 앱입니다. 가족 코드를 연결하면 두 기기가 같은 장부를 함께 씁니다.</div></div>';

    return { title: '더보기', sub: '관리 · 데이터 · 설정', tab: 'more', backTo: '#/home', html: html };
  });

  /* ---------------- 카드 관리 ---------------- */
  UI.route('/cards', function () {
    const cards = Store.sortedCards();
    const usage = {};
    Store.state.expenses.filter((e) => !e.deleted && e.paymentMethod === 'card').forEach((e) => {
      const key = e.cardId || ('snap:' + ((e.cardSnapshot && e.cardSnapshot.name) || '카드'));
      if (!usage[key]) usage[key] = { krw: 0, count: 0 };
      usage[key].krw += Store.krwOf(e);
      usage[key].count++;
    });

    let html = '<div class="info-box"><span class="ii">' + UI.icon('card') + '</span><div>카드는 한 번 등록하면 <b>모든 여행에서 재사용</b>할 수 있습니다. 카드를 삭제해도 과거 지출의 카드명은 스냅샷으로 그대로 남습니다.</div></div>';

    if (!cards.length) {
      html += '<div class="card pad mt16">' + UI.emptyState('💳', '등록된 카드가 없어요', '카드를 등록하면 지출 등록 때 빠르게 선택할 수 있고, 카드별 사용액도 볼 수 있어요.', '<button class="btn primary" data-act="add">카드 추가</button>') + '</div>';
    } else {
      html += '<div class="section"><div class="section-head"><h2>내 카드</h2><span class="sub">' + cards.length + '개</span></div><div class="card">' +
        cards.map((c) => {
          const u = usage[c.id] || { krw: 0, count: 0 };
          return '<div class="list-row"><div class="lr-main"><div class="lr-title">' + UI.icon('card', 'i') + ' ' + U.esc(c.name) +
            ' <span class="pill ' + (c.owner === '소포' ? 'small' : 'big') + '">' + U.esc(c.owner) + '</span></div>' +
            '<div class="lr-sub">' + (c.issuer ? U.esc(c.issuer) + ' · ' : '') + '사용 ' + u.count + '건</div></div>' +
            '<div class="lr-right"><div class="v">' + U.fmtKrw(u.krw) + '</div><div class="lr-sub">누적(확정)</div></div>' +
            '<button class="mini-btn" data-edit="' + c.id + '" aria-label="수정">' + UI.icon('edit') + '</button>' +
            '<button class="mini-btn" data-del="' + c.id + '" aria-label="삭제">' + UI.icon('trash') + '</button></div>';
        }).join('') + '</div>' +
        '<button class="btn ghost wide mt12" data-act="add">' + UI.icon('plus', 'i') + '카드 추가</button>' +
        '<div class="help" style="margin-top:10px">누적 사용액은 원화 확정 금액 기준입니다. 현금 결제는 카드 통계에 포함되지 않습니다.</div></div>';
    }

    return {
      title: '카드 관리',
      sub: '모든 여행에서 재사용',
      tab: 'more',
      backTo: '#/more',
      html: html,
      mount: function (el) {
        const add = () => UI.formSheet({
          title: '카드 추가',
          sub: '카드명·카드사·소유자를 입력하세요.',
          fields: [
            { key: 'name', label: '카드명', placeholder: '예: 트래블로그', required: true },
            { key: 'issuer', label: '카드사', placeholder: '예: 하나카드' },
            { key: 'owner', label: '소유자', kind: 'select', value: '빅포', options: ['빅포', '소포'] }
          ],
          confirmText: '추가',
          onSubmit: async (v) => {
            if (!v.name) throw new Error('카드명을 입력해 주세요.');
            await Store.addCard(v);
            UI.toast('카드를 추가했어요.', 'ok');
          }
        });
        el.querySelectorAll('[data-act="add"]').forEach((b) => { b.onclick = add; });
        el.querySelectorAll('[data-edit]').forEach((b) => {
          b.onclick = () => {
            const c = Store.card(b.getAttribute('data-edit'));
            if (!c) return;
            UI.formSheet({
              title: '카드 수정',
              fields: [
                { key: 'name', label: '카드명', value: c.name, required: true },
                { key: 'issuer', label: '카드사', value: c.issuer },
                { key: 'owner', label: '소유자', kind: 'select', value: c.owner, options: ['빅포', '소포'] }
              ],
              confirmText: '저장',
              onSubmit: async (v) => {
                if (!v.name) throw new Error('카드명을 입력해 주세요.');
                await Store.updateCard(c.id, v);
                UI.toast('카드 정보를 저장했어요.', 'ok');
              }
            });
          };
        });
        el.querySelectorAll('[data-del]').forEach((b) => {
          b.onclick = async () => {
            const c = Store.card(b.getAttribute('data-del'));
            if (!c) return;
            const ok = await UI.confirm({
              title: '카드를 삭제할까요?',
              message: '<b>' + U.esc(c.name) + '</b><br>이 카드로 기록한 과거 지출은 삭제되지 않고 카드명도 그대로 유지됩니다. 앞으로 새 지출에서만 선택할 수 없게 됩니다.',
              confirmText: '삭제', danger: true
            });
            if (!ok) return;
            const used = await Store.deleteCard(c.id);
            UI.toast(used ? '카드를 삭제했어요. 과거 지출 ' + used + '건은 그대로 유지됩니다.' : '카드를 삭제했어요.', 'ok');
          };
        });
      }
    };
  });

  /* ---------------- 카테고리 관리 ---------------- */
  UI.route('/travel/:id/categories', function (p) {
    const t = Store.travel(p.id);
    if (!t) return null;
    const cats = Store.categoriesOf(t.id);
    const counts = {};
    Store.expensesOf(t.id).forEach((e) => { counts[e.categoryId] = (counts[e.categoryId] || 0) + 1; });

    let html = '<div class="info-box"><span class="ii">' + UI.icon('tag') + '</span><div>신규 여행에는 기본 13개가 자동 등록됩니다. 이름을 바꾸거나 삭제해도 <b>과거 지출은 유실되지 않고</b> 통계·엑셀에 그대로 반영됩니다.</div></div>';
    html += '<div class="section"><div class="section-head"><h2>카테고리</h2><span class="sub">' + cats.length + '개 · 위/아래로 순서 변경</span></div>' +
      '<div class="card">' + cats.map((c, i) =>
        '<div class="list-row"><div class="ord">' + (i + 1) + '</div>' +
        '<div class="lr-main"><div class="lr-title">' + UI.catGlyph(c.name, '', UI.isDark() ? U.catStyle(c.name).inkDark : U.catStyle(c.name).ink) + U.esc(c.name) + (c.isDefault ? '' : ' <span class="badge">직접 추가</span>') + '</div>' +
        '<div class="lr-sub">지출 ' + (counts[c.id] || 0) + '건에 사용</div></div>' +
        '<div class="drag-btns"><button class="mini-btn" data-up="' + c.id + '" ' + (i === 0 ? 'disabled' : '') + ' aria-label="위로">' + UI.icon('up') + '</button>' +
        '<button class="mini-btn" data-down="' + c.id + '" ' + (i === cats.length - 1 ? 'disabled' : '') + ' aria-label="아래로">' + UI.icon('down') + '</button></div>' +
        '<button class="mini-btn" data-ren="' + c.id + '" aria-label="이름 수정">' + UI.icon('edit') + '</button>' +
        '<button class="mini-btn" data-cdel="' + c.id + '" aria-label="삭제">' + UI.icon('trash') + '</button></div>').join('') +
      '</div><button class="btn ghost wide mt12" data-act="add">' + UI.icon('plus', 'i') + '카테고리 추가</button></div>';

    html += '<div class="info-box mt16" style="background:var(--surface-2);border-color:var(--line)"><span class="ii">' + UI.icon('alert') + '</span><div><b>현금</b>은 카테고리이자 결제 수단입니다. 식비를 현금으로 냈다면 카테고리 <b>식비</b> + 결제 수단 <b>현금</b>으로 기록하세요.</div></div>';

    return {
      title: '카테고리 관리',
      sub: t.name,
      tab: 'more',
      backTo: '#/travel/' + t.id,
      html: html,
      mount: function (el) {
        el.querySelector('[data-act="add"]').onclick = () => UI.prompt({
          title: '카테고리 추가',
          label: '카테고리 이름',
          placeholder: '예: 온천',
          confirmText: '추가'
        }).then(async (name) => {
          if (!name) return;
          try { await Store.addCategory(t.id, name); UI.toast('카테고리를 추가했어요.', 'ok'); }
          catch (e) { UI.toast(e.message, 'err'); }
        });
        el.querySelectorAll('[data-up]').forEach((b) => { b.onclick = () => Store.moveCategory(b.getAttribute('data-up'), -1); });
        el.querySelectorAll('[data-down]').forEach((b) => { b.onclick = () => Store.moveCategory(b.getAttribute('data-down'), 1); });
        el.querySelectorAll('[data-ren]').forEach((b) => {
          b.onclick = () => {
            const c = Store.category(b.getAttribute('data-ren'));
            if (!c) return;
            UI.prompt({ title: '카테고리 이름 수정', label: '새 이름', value: c.name, confirmText: '저장' }).then(async (name) => {
              if (!name) return;
              try { await Store.renameCategory(c.id, name); UI.toast('이름을 바꿨어요.', 'ok'); }
              catch (e) { UI.toast(e.message, 'err'); }
            });
          };
        });
        el.querySelectorAll('[data-cdel]').forEach((b) => {
          b.onclick = async () => {
            const c = Store.category(b.getAttribute('data-cdel'));
            if (!c) return;
            const used = Store.expensesOf(t.id).filter((e) => e.categoryId === c.id).length;
            const ok = await UI.confirm({
              title: '카테고리를 삭제할까요?',
              message: '<b>' + U.esc(c.name) + '</b>' + (used ? '<br>이 카테고리를 쓴 지출 <b>' + used + '건</b>은 삭제되지 않고, 통계에는 “' + U.esc(c.name) + ' (삭제됨)”으로 남습니다.' : '') + '<br>앞으로 새 지출에서는 선택할 수 없습니다.',
              confirmText: '삭제', danger: true
            });
            if (!ok) return;
            await Store.deleteCategory(c.id);
            UI.toast('카테고리를 삭제했어요.' + (used ? ' 과거 지출 ' + used + '건은 유지됩니다.' : ''), 'ok');
          };
        });
      }
    };
  });

  /* ---------------- 원화 미확정 ---------------- */
  /*
   * v1.9.6 — 상세 수정 화면으로 들어가지 않고 목록 행 안에서 원화 금액을 바로 입력하고,
   * 입력한 건을 한 번에 확정한다. 제목(화살표)을 누른 경우에만 기존처럼 지출 수정 화면으로 간다.
   */
  function unconfirmedRow(e) {
    const est = Store.estimatedKrw(e);
    const ph = est === null ? '금액' : '예상 ' + U.fmtNumber(est);
    return '<div class="unc-row" data-row="' + e.id + '">' +
      '<button type="button" class="unc-main" data-open="' + e.id + '" aria-label="' + U.esc(e.title) + ' 상세 수정">' +
      '<span class="lr-main"><span class="lr-title"><span class="tt">' + U.esc(e.title) + '</span>' + UI.payerPill(e.payer) + '</span>' +
      '<span class="lr-sub">' + U.fmtDateShort(e.date) + ' · ' + U.esc(e.categoryName || '') + ' · ' + U.fmtLocal(e.localAmount, e.currency) + '</span></span>' +
      '<span class="chev">' + UI.icon('chev') + '</span></button>' +
      '<label class="unc-krw"><span class="u-k">₩</span>' +
      '<input class="unc-input" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done" data-krw="' + e.id + '" ' +
      'placeholder="' + U.esc(ph) + '" aria-label="' + U.esc(e.title) + ' 원화 금액"></label>' +
      '</div>';
  }

  /** 입력한 건 일괄 확정 바 — 화면 위·아래에 같은 바를 두고 함께 갱신한다 */
  function bulkBarHtml() {
    return '<div class="unc-bulk"><div class="ub-info"><b data-bulk-count>0</b>건 입력됨</div>' +
      '<button type="button" class="btn primary sm" data-bulk-apply disabled>입력한 건 일괄 확정</button></div>';
  }

  /** 미확정 목록의 인라인 입력·일괄 확정 연결 (여행별·전체 공통) */
  function bindUnconfirmed(el) {
    const inputs = Array.prototype.slice.call(el.querySelectorAll('[data-krw]'));
    const bars = Array.prototype.slice.call(el.querySelectorAll('.unc-bulk'));

    function readValue(inp) { return U.num(inp.value); }

    function syncBar() {
      let count = 0;
      inputs.forEach((inp) => {
        const n = readValue(inp);
        const ok = n !== null && n >= 0;
        inp.parentNode.classList.toggle('has', ok);
        // 음수도 '입력한 건'으로 세어 두고, 확정할 때 안내하며 막는다(버튼이 이유 없이 잠기지 않게).
        if (n !== null) count++;
      });
      bars.forEach((bar) => {
        const c = bar.querySelector('[data-bulk-count]');
        if (c) c.textContent = String(count);
        const b = bar.querySelector('[data-bulk-apply]');
        if (b) b.disabled = count === 0;
      });
      return count;
    }

    async function applyAll(btn) {
      const targets = [];
      const bad = [];
      inputs.forEach((inp) => {
        const n = readValue(inp);
        if (n === null) return;                    // 빈 칸은 건너뛴다
        if (n < 0) { bad.push(inp); return; }
        targets.push({ id: inp.getAttribute('data-krw'), krw: n });
      });
      if (bad.length) {
        UI.invalid(bad[0], '0 이상의 원화 금액만 확정할 수 있어요.');
        return;
      }
      if (!targets.length) return;
      const h = UI.busy(btn, { label: '확정 중…' });
      if (!h) return;
      let done = 0;
      let failed = 0;
      // 저장하는 동안 화면이 다시 그려져 로딩·체크 표시가 사라지지 않게 잠시 미룬다.
      UI.holdRender(true);
      try {
        for (let i = 0; i < targets.length; i++) {
          const e = Store.expense(targets[i].id);
          if (!e) { failed++; continue; }
          try {
            await Store.saveExpense(Object.assign({}, e, { krwAmount: targets[i].krw, krwConfirmed: true }), e.id);
            done++;
          } catch (err) { failed++; }
        }
      } finally {
        // 체크(“N건 확정”)를 보여 준 뒤에 화면을 새로 그린다. 잠금은 반드시 풀어 준다.
        setTimeout(() => { UI.holdRender(false); UI.render(); }, done ? 520 : 140);
      }
      if (done) {
        h.done(done + '건 확정');
        UI.toast(done + '건을 원화 확정했어요.' + (failed ? ' ' + failed + '건은 저장하지 못했어요.' : ''), 'ok');
      } else {
        h.fail();
        UI.toast('확정하지 못했어요. 잠시 후 다시 시도해 주세요.', 'err');
      }
    }

    inputs.forEach((inp) => {
      // v1.10.2 — 입력하는 동안 1,000단위 쉼표(커서 유지). 숫자·소수점·음수만 남긴다.
      U.bindMoneyInput(inp, syncBar);
      inp.addEventListener('blur', () => {
        const n = readValue(inp);
        if (n !== null && n >= 0) inp.value = U.fmtNumber(n, Number.isInteger(n) ? 0 : 2);
        syncBar();
      });
      inp.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); inp.blur(); }
      });
    });

    el.querySelectorAll('[data-open]').forEach((b) => {
      b.onclick = () => {
        const e = Store.expense(b.getAttribute('data-open'));
        if (!e) return;
        UI.go('#/travel/' + e.travelId + '/edit/' + e.id);
      };
    });

    bars.forEach((bar) => {
      const b = bar.querySelector('[data-bulk-apply]');
      if (b) b.onclick = () => applyAll(b);
    });

    syncBar();
  }

  UI.route('/travel/:id/unconfirmed', function (p) {
    const t = Store.travel(p.id);
    if (!t) return null;
    const list = Store.expensesOf(t.id, { unconfirmed: true });
    const s = Store.summary(t.id);
    let html = '<div class="info-box warn"><span class="ii">' + UI.icon('alert') + '</span><div>원화 미확정 <b>' + list.length + '건</b>은 원화 총지출·카테고리·카드 통계에 포함되지 않습니다. 현지 금액은 그대로 보존됩니다.</div></div>';
    if (!list.length) {
      html += '<div class="card pad mt16">' + UI.emptyState('✅', '원화 미확정이 없어요', '모든 지출의 원화 금액이 확정되었습니다.', '') + '</div>';
    } else {
      html += bulkBarHtml();
      html += '<div class="list mt10">' + list.map((e) => unconfirmedRow(e)).join('') + '</div>';
      html += '<div class="help" style="margin-top:10px">현지 통화별 합계: ' + s.currencies.map((c) => c.code + ' ' + U.fmtNumber(c.total, U.currencyInfo(c.code).decimals)).join(' · ') + '</div>';
      html += '<div class="help">행의 원화 칸에 카드 청구 금액을 입력하고 <b>입력한 건 일괄 확정</b>을 누르면 한 번에 확정됩니다. 제목을 누르면 상세 수정 화면으로 갑니다.</div>';
    }
    return {
      title: '원화 미확정',
      sub: t.name,
      tab: 'expenses',
      backTo: '#/travel/' + t.id,
      html: html,
      mount: bindUnconfirmed
    };
  });

  UI.route('/unconfirmed', function () {
    const travels = Store.sortedTravels().filter((t) => Store.summary(t.id).unconfirmedCount > 0);
    let html = '<div class="info-box warn"><span class="ii">' + UI.icon('alert') + '</span><div>원화 금액이 비어 있는 지출만 모았습니다. 임의 환율로 환산하지 않으며, 입력하면 바로 확정됩니다.</div></div>';
    if (!travels.length) {
      html += '<div class="card pad mt16">' + UI.emptyState('✅', '원화 미확정이 없어요', '모든 여행의 지출이 확정되었습니다.', '') + '</div>';
    } else {
      html += bulkBarHtml();
      travels.forEach((t) => {
        html += '<div class="section"><div class="section-head"><h2>' + U.esc(t.name) + '</h2><a class="link" href="#/travel/' + t.id + '/unconfirmed">' + Store.summary(t.id).unconfirmedCount + '건</a></div>' +
          '<div class="list">' + Store.expensesOf(t.id, { unconfirmed: true }).map((e) => unconfirmedRow(e)).join('') + '</div></div>';
      });
      html += '<div class="help">행의 원화 칸에 카드 청구 금액을 입력하고 <b>입력한 건 일괄 확정</b>을 누르면 한 번에 확정됩니다. 제목을 누르면 상세 수정 화면으로 갑니다.</div>';
    }
    return {
      title: '원화 미확정',
      sub: '전체 여행',
      tab: 'more',
      backTo: '#/home',
      html: html,
      mount: bindUnconfirmed
    };
  });

  /* ---------------- 휴지통 ---------------- */
  /**
   * v1.10.0 (R1) — 백업 복원 방식 3택 시트. 고른 값을 돌려주고, 취소하 null.
   * ②는 백업 이후 상대가 추가한 항목이 삭제 표시되는 건수를 미리 알려 준다.
   */
  function restoreModeSheet(opts) {
    opts = opts || {};
    const n = opts.deleteCount;
    const nTxt = (n === null || n === undefined)
      ? '상대 기기에서 백업 이후 추가한 항목이 있으면 삭제 표시됩니다(지금 확인하지 못했습니다).'
      : '상대 기기에서 백업 이후 추가한 항목 <b>' + n + '건</b>이 삭제 표시됩니다(지금 기준).';
    return new Promise((resolve) => {
      const body =
        '<div class="grip"></div><h3>복원 방법을 고르세요</h3>' +
        '<div class="sheet-sub">백업으로 이 기기 기록을 되돌립니다. 동기화 중이라 다른 기기를 어떻게 할지도 함께 정합니다.</div>' +
        '<div class="list">' +
        '<button class="list-row" data-mode="①"><div class="lr-main"><div class="lr-title">① 이 기기만 되돌리기 <span class="badge gray">기본</span></div>' +
        '<div class="lr-sub">동기화를 끄고 이 기기만 백업 내용으로 바꿉니다. 다른 기기 기록은 서버에 그대로 남습니다.</div></div><span class="chev">' + UI.icon('chev') + '</span></button>' +
        '<button class="list-row" data-mode="②"><div class="lr-main"><div class="lr-title">② 모든 기기를 이 백업으로</div>' +
        '<div class="lr-sub">' + nTxt + ' 되돌릴 수 없으니 상대 기기와 먼저 이야기해 주세요.</div></div><span class="chev">' + UI.icon('chev') + '</span></button>' +
        '<button class="list-row" data-mode="③"><div class="lr-main"><div class="lr-title">③ 새 가족 코드로 분리</div>' +
        '<div class="lr-sub">새 코드를 만들어 이 기기 기록을 그 방에 올립니다. 지금 코드 방은 건드리지 않습니다.</div></div><span class="chev">' + UI.icon('chev') + '</span></button>' +
        '</div>' +
        '<div class="sheet-actions"><button class="btn ghost" data-x="cancel">취소</button></div>';
      const { root } = UI.overlay(body);
      root.querySelector('[data-x="cancel"]').onclick = () => { UI.closeOverlay(); resolve(null); };
      root.querySelectorAll('[data-mode]').forEach((b) => {
        b.onclick = () => { const m = b.getAttribute('data-mode'); UI.closeOverlay(); resolve(m); };
      });
    });
  }

  /** 동기화 재연결 방식 2택 — (기본) 병합 / 덮어쓰기 */
  function reconnectModeSheet(code) {
    return new Promise((resolve) => {
      const body =
        '<div class="grip"></div><h3>동기화를 다시 켤까요?</h3>' +
        '<div class="sheet-sub"><b>' + U.esc(code) + '</b> 방의 기록과 이 기기 기록을 어떻게 맞출지 고르세요.</div>' +
        '<div class="list">' +
        '<button class="list-row" data-mode="merge"><div class="lr-main"><div class="lr-title">병합 <span class="badge green">기본</span></div>' +
        '<div class="lr-sub">양쪽 기록을 합칩니다. 같은 항목은 나중에 고친 쪽이 남습니다.</div></div><span class="chev">' + UI.icon('chev') + '</span></button>' +
        '<button class="list-row" data-mode="overwrite"><div class="lr-main"><div class="lr-title">이 기기 기록으로 덮어쓰기</div>' +
        '<div class="lr-sub">이 기기의 기록을 서버 기준으로 올립니다. 서버에만 있던 항목은 남습니다.</div></div><span class="chev">' + UI.icon('chev') + '</span></button>' +
        '</div>' +
        '<div class="sheet-actions"><button class="btn ghost" data-x="cancel">취소</button></div>';
      const { root } = UI.overlay(body);
      root.querySelector('[data-x="cancel"]').onclick = () => { UI.closeOverlay(); resolve(null); };
      root.querySelectorAll('[data-mode]').forEach((b) => {
        b.onclick = () => { const m = b.getAttribute('data-mode'); UI.closeOverlay(); resolve(m); };
      });
    });
  }

  /** 복원 실행 — 데이터 복원 + 동기화 모드 적용을 한곳에서 처리한다. */
  async function runRestore(obj) {
    let preview = null;
    if (window.Sync && Sync.state.enabled) {
      preview = await Sync.previewRestore(obj);
    }
    const counts = obj.counts || {};
    let mode = null;
    if (window.Sync && Sync.state.enabled) {
      mode = await restoreModeSheet({ deleteCount: (preview && preview.ok) ? preview.deleteCount : null });
      if (!mode) return { cancelled: true };
      if (mode === '②') {
        const ok = await UI.confirm({
          title: '모든 기기를 이 백업으로 되돌릴까요?',
          message: '내보낸 시각: <b>' + U.fmtDateTime(obj.exportedAt) + '</b><br>여행 ' + (counts.travels !== undefined ? counts.travels : obj.travels.length) +
            ' · 지출 ' + (counts.expenses !== undefined ? counts.expenses : obj.expenses.length) + ' · 카드 ' + obj.cards.length +
            '<br><br>' + ((preview && preview.ok) ? '상대 기기에서 백업 이후 추가한 항목 <b>' + preview.deleteCount + '건</b>이 삭제 표시됩니다.' : '상대 기기 기록에도 반영됩니다.') +
            '<br>현재 데이터는 <b>복원 전 자동 백업</b>으로 먼저 보관됩니다.',
          confirmText: '모든 기기에 반영', danger: true
        });
        if (!ok) return { cancelled: true };
      }
    } else {
      const ok = await UI.confirm({
        title: '이 백업으로 복원할까요?',
        message: '내보낸 시각: <b>' + U.fmtDateTime(obj.exportedAt) + '</b><br>여행 ' + (counts.travels !== undefined ? counts.travels : obj.travels.length) + ' · 지출 ' + (counts.expenses !== undefined ? counts.expenses : obj.expenses.length) + ' · 카드 ' + obj.cards.length +
          '<br><br>현재 데이터는 <b>복원 전 자동 백업</b>으로 먼저 보관됩니다.',
        confirmText: '복원'
      });
      if (!ok) return { cancelled: true };
    }

    const at = U.nowISO();
    const res = await Store.restoreFromPayload(obj);
    let syncNote = '';
    if (window.Sync) {
      const chosen = mode || '①';
      if (chosen === '③') {
        const code = Sync.newCode();
        const ok = await UI.confirm({
          title: '새 가족 코드로 분리할까요?',
          message: '새 코드: <b style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace">' + U.esc(code) + '</b><br>이 기기의 복원된 기록을 이 코드 방에 올립니다.',
          confirmText: '만들고 연결'
        });
        if (ok) {
          UI.toast('복원된 기록을 새 코드 방에 올리는 중…');
          const out = await Sync.applyRestoreMode('③', { at: at, roomKey: code });
          syncNote = ' · 새 가족 코드 ' + (out && out.roomKey ? out.roomKey : code);
        }
      } else if (chosen === '②') {
        UI.toast('복원된 기록을 모든 기기에 반영하는 중…');
        const out = await Sync.applyRestoreMode('②', { at: at });
        if (out && out.ok === false) {
          UI.toast('동기화 반영에 실패했어요. 동기화를 잠시 멈췄으니 설정에서 「지금 동기화」를 눌러 이어서 진행해 주세요.', 'err');
        } else {
          syncNote = ' · 모든 기기에 반영';
        }
      } else {
        await Sync.applyRestoreMode('①', { at: at });
        syncNote = ' · 동기화 꺼짐(이 기기만)';
      }
    }
    return { res: res, syncNote: syncNote };
  }

  /** 휴지통의 동기화 충돌 후보 섹션 — 후보가 있을 때만 보이고, 배지 수 = 복구 버튼 수 */
  function mountTrashConflicts(el) {
    if (!window.Sync || !Sync.conflictCandidates) return;
    Sync.conflictCandidates().then((list) => {
      const box = el.querySelector('#trash-conflicts');
      const listEl = el.querySelector('#trash-conflict-list');
      const cnt = el.querySelector('#trash-conflict-count');
      if (!box || !listEl || !list || !list.length) return;
      box.hidden = false;
      if (cnt) cnt.textContent = list.length + '건';
      listEl.innerHTML = list.map((c) => {
        const p = c.savedPayload || {};
        const title = p.title || p.name || c.itemId;
        const sub = c.itemType === 'expense'
          ? (U.fmtDateShort(p.date || '') + ' · ' + U.fmtLocal(p.localAmount, p.currency))
          : c.itemType;
        return '<div class="list-row"><div class="lr-main"><div class="lr-title">' + U.esc(title) + '</div>' +
          '<div class="lr-sub">' + U.esc(sub) + '<br>' + U.fmtDateTime(c.at) + ' 삭제 · 동기화 충돌</div></div>' +
          '<button class="btn sm soft" data-cf="' + U.esc(c.key) + '">되살리기</button></div>';
      }).join('');
      listEl.querySelectorAll('[data-cf]').forEach((b) => {
        b.onclick = async () => {
          b.disabled = true;
          try {
            await Sync.restoreConflict(b.getAttribute('data-cf'));
            UI.toast('충돌로 보관된 항목을 되살렸어요.', 'ok');
          } catch (e) {
            b.disabled = false;
            UI.toast(e.message || String(e), 'err');
          }
        };
      });
    }).catch(() => {});
  }

  UI.route('/trash', function () {
    const deleted = Store.state.expenses.filter((e) => e.deleted);
    const byTravel = {};
    deleted.forEach((e) => {
      if (!byTravel[e.travelId]) byTravel[e.travelId] = [];
      byTravel[e.travelId].push(e);
    });
    let html = '<div class="info-box"><span class="ii">' + UI.icon('trash') + '</span><div>삭제한 지출은 즉시 사라지지 않고 <b>휴지통</b>에 보관됩니다. 원래 여행으로 복구하거나 영구 삭제할 수 있습니다.</div></div>';
    // v1.10.0 (R3) — 동기화 충돌로 지워진 항목(후보 1건) 섹션. 후보 수만큼 「되살리기」 버튼이 생긴다.
    html += '<div class="section" id="trash-conflicts" hidden><div class="section-head"><h2>동기화 충돌로 지워진 항목</h2><span class="sub" id="trash-conflict-count">0건</span></div>' +
      '<div class="list" id="trash-conflict-list"></div>' +
      '<div class="help">다른 기기에서 고친 내용이 이 기기의 삭제와 부딪혀 버려질 때 1건씩 보관합니다. 「되살리기」를 누르면 그 내용으로 복구됩니다.</div></div>';
    if (!deleted.length) {
      html += '<div class="card pad mt16">' + UI.emptyState('🗑️', '휴지통이 비어 있어요', '지출을 삭제하면 이곳에서 복구할 수 있습니다.', '') + '</div>';
      return { title: '휴지통', sub: '0건', tab: 'more', backTo: '#/more', html: html, mount: mountTrashConflicts };
    }
    html += '<div class="section"><div class="section-head"><h2>삭제된 지출</h2><span class="sub">' + deleted.length + '건</span></div>';
    Object.keys(byTravel).forEach((tid) => {
      const t = Store.travel(tid);
      const list = byTravel[tid].sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));
      html += '<div class="exp-group"><div class="exp-date"><span>' + U.esc(t ? t.name : '삭제된 여행') + '</span><span>' + list.length + '건</span></div>' +
        '<div class="list">' + list.map((e) =>
          '<div class="list-row"><div class="lr-main"><div class="lr-title">' + U.esc(e.title) + ' <span class="pill ' + (U.PAYER_KEYS[e.payer] || 'shared') + '">' + U.esc(e.payer) + '</span></div>' +
          '<div class="lr-sub">' + U.fmtDateShort(e.date) + ' · ' + U.fmtLocal(e.localAmount, e.currency) + (e.krwConfirmed ? ' · ' + U.fmtKrw(e.krwAmount) : ' · 원화 미확정') + '<br>' + U.fmtDateTime(e.deletedAt) + ' 삭제</div></div>' +
          '<button class="btn sm soft" data-restore="' + e.id + '">복구</button>' +
          '<button class="mini-btn" data-purge="' + e.id + '" aria-label="영구 삭제">' + UI.icon('trash') + '</button></div>').join('') + '</div></div>';
    });
    html += '<button class="btn danger wide mt16" data-act="empty">' + UI.icon('trash', 'i') + '휴지통 비우기 (전체)</button>' +
      '<div class="help" style="text-align:center">영구 삭제한 지출은 백업 파일이 아니면 되살릴 수 없습니다.</div></div>';

    return {
      title: '휴지통',
      sub: deleted.length + '건',
      tab: 'more',
      backTo: '#/more',
      html: html,
      mount: function (el) {
        mountTrashConflicts(el);
        el.querySelectorAll('[data-restore]').forEach((b) => {
          b.onclick = async () => {
            await Store.restoreExpense(b.getAttribute('data-restore'));
            UI.toast('지출을 복구했어요.', 'ok');
          };
        });
        el.querySelectorAll('[data-purge]').forEach((b) => {
          b.onclick = async () => {
            const e = Store.expense(b.getAttribute('data-purge'));
            if (!e) return;
            const ok = await UI.confirm({ title: '영구 삭제할까요?', message: '<b>' + U.esc(e.title) + '</b><br>이 작업은 되돌릴 수 없습니다. 백업 파일에만 남아 있을 수 있습니다.', confirmText: '영구 삭제', danger: true });
            if (!ok) return;
            await Store.purgeExpense(e.id);
            UI.toast('영구 삭제했어요.', 'ok');
          };
        });
        const emptyBtn = el.querySelector('[data-act="empty"]');
        if (emptyBtn) emptyBtn.onclick = async () => {
          const ok = await UI.confirm({ title: '휴지통을 비울까요?', message: '휴지통의 <b>' + deleted.length + '건</b>이 모두 영구 삭제됩니다. 되돌릴 수 없습니다.', confirmText: '비우기', danger: true });
          if (!ok) return;
          const n = await Store.emptyTrash();
          UI.toast(n + '건을 영구 삭제했어요.', 'ok');
        };
      }
    };
  });

  /* ---------------- 백업 · 복원 ---------------- */
  function kindLabel(kind) {
    return { auto: '자동', 'pre-restore': '복원 전', 'pre-import': '가져오기 전', manual: '수동' }[kind] || kind;
  }

  UI.route('/backup', function () {
    const bs = Store.state.settings.backup;
    const lm = Store.state.settings.lastManualBackup;
    const backups = Store.state.backups;
    const g = Store.globalStats();

    let html = '<div class="card pad">' +
      '<div class="row between"><div><div class="eyebrow">마지막 자동 백업</div>' +
      '<div style="font-size:17px;font-weight:750;margin-top:3px">' + (bs && bs.at ? U.fmtDateTime(bs.at) : '기록 없음') + '</div>' +
      '<div class="small muted mt8">' + (bs && bs.status === 'success' ? '앱 내부 저장소(IndexedDB)에 저장됨' : bs && bs.status === 'fail' ? '실패: ' + U.esc(bs.error || '') : '데이터를 변경하면 자동으로 시도합니다') + '</div></div>' +
      '<span class="badge ' + (bs && bs.status === 'success' ? 'green' : bs && bs.status === 'fail' ? 'red' : 'gray') + '">' + (bs && bs.status === 'success' ? '성공' : bs && bs.status === 'fail' ? '실패' : '대기') + '</span></div>' +
      '<div class="hr"></div>' +
      '<div class="kv"><span class="k">자동 백업 슬롯</span><span class="v">' + backups.length + ' / ' + Store.MAX_SLOT_BACKUPS + '개</span></div>' +
      '<div class="kv"><span class="k">마지막 수동 백업(파일)</span><span class="v">' + (lm && lm.at ? U.fmtDateTime(lm.at) + ' · ' + (lm.status === 'success' ? '성공' : '실패') : '없음') + '</span></div>' +
      '<div class="kv"><span class="k">백업 대상</span><span class="v">여행 ' + g.travelCount + ' · 지출 ' + g.expenseCount + ' · 휴지통 ' + g.trashCount + '</span></div>' +
      '</div>';

    html += '<div class="section"><div class="section-head"><h2>수동 백업 · 복원</h2></div>' +
      '<button class="btn primary wide" id="bk-download">' + UI.icon('download', 'i') + '지금 백업하기 (JSON 파일)</button>' +
      '<button class="btn ghost wide mt8" id="bk-restore">' + UI.icon('upload', 'i') + '백업 파일 불러오기 (복원)</button>' +
      '<input type="file" id="bk-file" accept=".json,application/json,text/plain" style="display:none">' +
      '<div class="help">JSON 파일은 아이폰 파일 앱이나 iCloud Drive에 저장할 수 있습니다. 새 아이폰에서 이 파일을 불러오면 그대로 복원됩니다.</div></div>';

    html += '<div class="section"><div class="section-head"><h2>자동 백업 슬롯</h2><span class="sub">최근 5개 유지</span></div>';
    if (!backups.length) {
      html += '<div class="card pad"><div class="empty" style="padding:22px"><div class="es">아직 자동 백업 기록이 없습니다. 데이터를 변경하면 자동으로 시도합니다.</div></div></div>';
    } else {
      html += '<div class="card">' + backups.map((b) =>
        '<div class="list-row"><div class="lr-main"><div class="lr-title">' + kindLabel(b.kind) + ' 백업 ' +
        (b.status === 'fail' ? '<span class="badge red">실패</span>' : '') + '</div>' +
        '<div class="lr-sub">' + U.fmtDateTime(b.at) + ' · ' + (b.size ? (b.size / 1024).toFixed(1) + 'KB' : '—') + (b.error ? ' · ' + U.esc(b.error) : '') + '</div></div>' +
        (b.status === 'success' ? '<button class="btn sm ghost" data-slot="' + b.id + '">복원</button>' : '') + '</div>').join('') + '</div>';
    }
    html += '</div>';

    html += '<div class="info-box warn mt16"><span class="ii">' + UI.icon('alert') + '</span><div><b>아이폰(iOS) 제약 안내</b><br>' +
      '· PWA는 백그라운드에서 항상 실행되지 않습니다. 자동 백업은 앱을 여는 중·데이터 변경 시에만 시도됩니다.<br>' +
      '· iOS는 파일 앱/iCloud Drive에 앱이 임의로 파일을 자동 저장하는 것을 허용하지 않습니다. 그래서 자동 백업은 <b>앱 내부 슬롯</b>에 저장하고, 실제 파일 저장은 <b>지금 백업하기</b>로 직접 받아 주세요.<br>' +
      '· 자동 백업이 실패하면 위에 <b>실패</b>로 표시되며, 성공으로 표시하지 않습니다.</div></div>';

    return {
      title: '백업 · 복원',
      sub: '데이터 유실 방지',
      tab: 'more',
      backTo: '#/more',
      html: html,
      mount: function (el) {
        const file = el.querySelector('#bk-file');
        el.querySelector('#bk-download').onclick = async () => {
          const h = UI.busy(el.querySelector('#bk-download'), { label: '백업 중…' });
          if (!h) return;
          try {
            const payload = Store.backupPayload();
            const json = JSON.stringify(payload, null, 2);
            const stamp = U.todayISO().replace(/-/g, '') + '_' + U.nowHHmm().replace(':', '');
            U.downloadBlob(new Blob([json], { type: 'application/json' }), '투포여행가계부_백업_' + stamp + '.json');
            await Store.saveSettings({ lastManualBackup: { at: U.nowISO(), status: 'success', size: json.length } });
            h.done('백업 완료');
            UI.toast('백업 파일을 저장했어요.', 'ok');
            setTimeout(() => UI.render(), 620);
          } catch (e) {
            h.fail();
            await Store.saveSettings({ lastManualBackup: { at: U.nowISO(), status: 'fail', error: e.message } });
            UI.toast('백업 실패: ' + e.message, 'err');
          }
        };
        el.querySelector('#bk-restore').onclick = () => file.click();
        file.onchange = async () => {
          const f = file.files && file.files[0];
          if (!f) return;
          try {
            const text = await f.text();
            let obj;
            try { obj = JSON.parse(text); } catch (e) { throw new Error('JSON 형식이 아닙니다. 파일이 손상되었을 수 있습니다.'); }
            const v = Store.validateBackup(obj);
            if (!v.ok) {
              await UI.alert({ title: '복원할 수 없습니다', message: '<div class="info-box danger" style="margin-top:6px"><span class="ii">' + UI.icon('alert') + '</span><div>' + v.errors.map(U.esc).join('<br>') + '</div></div>' });
              return;
            }
            const out = await runRestore(obj);
            if (!out || out.cancelled) return;
            const res = out.res || {};
            UI.toast('복원 완료 · 여행 ' + (res.travels || 0) + ' · 지출 ' + (res.expenses || 0) + '건' + (out.syncNote || '') + (res.settingsKept ? ' · 설정은 이 기기 값을 유지했습니다' : ''), 'ok');
            UI.go('#/home');
          } catch (e) {
            UI.alert({ title: '복원 실패', message: '<div class="info-box danger">' + UI.icon('alert') + '<div>' + U.esc(e.message) + '</div></div>' });
          } finally {
            file.value = '';
          }
        };
        el.querySelectorAll('[data-slot]').forEach((b) => {
          b.onclick = async () => {
            const rec = Store.state.backups.find((x) => x.id === b.getAttribute('data-slot'));
            if (!rec || !rec.data) return;
            try {
              const out = await runRestore(rec.data);
              if (!out || out.cancelled) return;
              const res = out.res || {};
              UI.toast('복원 완료 · 지출 ' + (res.expenses || 0) + '건' + (out.syncNote || '') + (res.settingsKept ? ' · 설정은 이 기기 값을 유지했습니다' : ''), 'ok');
              UI.go('#/home');
            } catch (e) { UI.toast('복원 실패: ' + e.message, 'err'); }
          };
        });
      }
    };
  });

  /* ---------------- 공용 동기화 (2인 함께 쓰기) ---------------- */
  function syncHeadlineOf(s) {
    if (s.key === 'off') return '꺼짐 · 이 기기만 사용';
    if (s.key === 'error') return '동기화 오류';
    if (s.key === 'offline') return '오프라인 대기';
    if (s.key === 'syncing') return '동기화 중…';
    if (s.key === 'pending') return '연결됨 · 업로드 대기';
    if (s.key === 'ready') return '연결됨 · 첫 동기화 전';
    return '연결됨';
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* 권한이 없으면 아래 방식 */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'readonly');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  UI.route('/sync', function () {
    if (!window.Sync) {
      return { title: '공용 동기화', sub: '가족 코드', tab: 'more', backTo: '#/more', html: '<div class="info-box danger"><span class="ii">' + UI.icon('alert') + '</span><div>동기화 모듈을 불러오지 못했습니다. 앱을 새로 열어 주세요.</div></div>' };
    }
    const s = Sync.statusInfo();
    const enabled = !!Sync.state.enabled;
    const code = Sync.state.roomKey || '';
    const lastCode = (Store.setting('sync', null) || {}).roomKey || '';
    const restored = Sync.restoredInfo ? Sync.restoredInfo() : null;

    let html = '<div class="card pad sync-hero">' +
      '<div class="row between" style="align-items:flex-start;gap:12px">' +
      '<div style="flex:1;min-width:0"><div class="eyebrow">동기화 상태</div>' +
      '<div class="sync-head" id="sync-state-text">' + U.esc(syncHeadlineOf(s)) + '</div>' +
      '<div class="small muted mt8" id="sync-state-detail">' + U.esc(s.detail) + '</div></div>' +
      '<span class="badge ' + s.cls + '" id="sync-state-label">' + U.esc(s.label) + '</span></div>' +
      '<div class="hr"></div>' +
      '<div class="kv"><span class="k">가족 코드</span><span class="v">' + (code ? U.esc(code) : '없음') + '</span></div>' +
      '<div class="kv"><span class="k">마지막 동기화</span><span class="v" id="sync-last">' + (Sync.state.lastSyncAt ? U.fmtDateTime(Sync.state.lastSyncAt) : '아직 없음') + '</span></div>' +
      '<div class="kv"><span class="k">업로드 대기</span><span class="v" id="sync-pending">' + Sync.state.pending + '건</span></div>' +
      '</div>';

    if (restored) {
      // v1.10.0 (R1) — 복원하며 동기화를 끈 상태를 계속 알린다(꺼진 줄 모르는 기간이 곱 데이터 분기).
      html += '<div class="info-box warn mt16"><span class="ii">' + UI.icon('alert') + '</span><div><b>동기화 꺼짐(복원됨)</b><br>' +
        U.fmtDateTime(restored.at) + ' 백업으로 복원한 뒤 이 기기만 쓰는 상태입니다. 다시 연결하면 두 기기 기록을 병합합니다.</div></div>';
    }

    if (enabled) {
      html += '<div class="section"><div class="section-head"><h2>가족 코드</h2><span class="sub">두 기기가 같은 코드를 씀</span></div><div class="card pad">' +
        '<div class="code-box"><span class="code-text" id="sync-code-text">' + U.esc(code) + '</span>' +
        '<button class="btn sm soft" type="button" data-act="copy">' + UI.icon('copy', 'i') + '복사</button></div>' +
        '<div class="help">이 코드를 아는 기기만 이 장부를 읽고 쓸 수 있습니다. 비밀번호처럼 다루고, 필요하면 연결을 끊고 새 코드를 만드세요.</div>' +
        '<div class="btn-row mt16"><button class="btn primary" type="button" data-act="sync-now">' + UI.icon('sync', 'i') + '지금 동기화</button>' +
        '<button class="btn ghost" type="button" data-act="disconnect">연결 끊기</button></div>' +
        '</div></div>';
    } else {
      html += '<div class="section"><div class="section-head"><h2>새 가족 코드 만들기</h2><span class="sub">처음 시작하는 기기</span></div><div class="card pad">' +
        '<div class="small">이 기기의 <b>여행 · 지출 · 카드 · 카테고리</b>를 새 방에 올리고 코드를 만듭니다. 다른 기기에서 같은 코드를 입력하면 함께 쓰게 됩니다.</div>' +
        '<button class="btn primary wide mt16" type="button" data-act="create">' + UI.icon('plus', 'i') + '새 가족 코드 만들기</button>' +
        '<div class="help">연결 전에 이 기기의 데이터를 자동으로 백업합니다.</div></div></div>' +
        '<div class="section"><div class="section-head"><h2>가족 코드로 연결</h2><span class="sub">이미 코드가 있는 기기</span></div><div class="card pad">' +
        '<label class="form-label" for="sync-input">가족 코드 <span class="req">8자 이상</span></label>' +
        '<input class="input" id="sync-input" type="text" placeholder="tupo-xxxx-xxxx" value="' + U.esc(lastCode) + '" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="40">' +
        '<div class="help" id="sync-input-help">다른 기기에서 만든 코드를 그대로 입력하세요. 연결 전에 이 기기의 데이터를 자동 백업합니다.</div>' +
        '<div class="help">가족 코드를 바꾸면 이 기기의 업로드 대기·삭제 표시를 새 코드 기준으로 다시 만듭니다.</div>' +
        '<button class="btn primary wide mt16" type="button" data-act="connect">연결하기</button></div></div>';
    }

    html += '<div class="info-box mt16"><span class="ii">' + UI.icon('cloud') + '</span><div><b>동기화되는 것</b><br>' +
      '여행 · 지출(휴지통 포함) · 카드 · 카테고리. 삭제도 함께 반영되고, 같은 항목을 두 기기에서 고치면 <b>나중에 고친 쪽</b>이 남습니다.<br>' +
      '화면 테마·기본 통화 같은 기기 설정은 이 기기에만 저장됩니다.</div></div>';

    html += '<div class="info-box mt12" style="background:var(--surface-2)"><span class="ii">' + UI.icon('shield') + '</span><div><b>오프라인에서도 그대로</b><br>' +
      '지하철·비행기 모드에서도 입력·수정·삭제는 바로 저장됩니다. 온라인이 되면 자동으로 올리고, 다른 기기의 기록을 받아옵니다.</div></div>';

    html += '<div class="dev-note">가족 코드는 서버의 방 이름을 아는 사람만 접근하는 열쇠입니다. 코드를 잃어버리면 새 코드로 다시 연결할 수 있습니다.</div>';

    return {
      title: '공용 동기화',
      sub: '가족 코드로 2인 함께 쓰기',
      tab: 'more',
      backTo: '#/more',
      html: html,
      mount: function (el) {
        const copyBtn = el.querySelector('[data-act="copy"]');
        if (copyBtn) copyBtn.onclick = async () => {
          const ok = await copyText(Sync.state.roomKey || '');
          if (ok) UI.doneFlash(copyBtn, { ms: 1000 });
          UI.toast(ok ? '가족 코드를 복사했어요.' : '복사하지 못했습니다. 코드를 길게 눌러 선택해 주세요.', ok ? 'ok' : 'err');
        };

        const createBtn = el.querySelector('[data-act="create"]');
        if (createBtn) createBtn.onclick = async () => {
          const code = Sync.newCode();
          const ok = await UI.confirm({
            title: '새 가족 코드를 만들까요?',
            message: '코드: <b style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace">' + U.esc(code) + '</b><br>' +
              '이 기기의 여행·지출·카드·카테고리를 서버에 올립니다.<br>연결 전에 이 기기 데이터를 자동 백업합니다.',
            confirmText: '만들고 연결'
          });
          if (!ok) return;
          const hCreate = UI.busy(createBtn, { label: '만드는 중…' });
          if (!hCreate) return;
          try {
            await Sync.connect(code);
            hCreate.done('연결됨');
            UI.toast('가족 코드를 만들었어요. 다른 기기에서 이 코드를 입력하세요.', 'ok');
            setTimeout(() => UI.render(), 620);
          } catch (e) {
            hCreate.fail();
            UI.toast(e.message || String(e), 'err');
          }
        };

        const connectBtn = el.querySelector('[data-act="connect"]');
        const input = el.querySelector('#sync-input');
        const help = el.querySelector('#sync-input-help');
        if (connectBtn && input) connectBtn.onclick = async () => {
          const code = Sync.normalizeCode(input.value);
          if (code.length < 8) {
            if (help) { help.textContent = '가족 코드는 8자 이상이어야 합니다. 만든 기기의 코드를 그대로 입력해 주세요.'; help.style.color = 'var(--danger)'; }
            return;
          }
          const cur = Store.setting('sync', null);
          if (cur && cur.enabled && cur.roomKey && cur.roomKey !== code) {
            const ok = await UI.confirm({
              title: '다른 가족 코드로 연결할까요?',
              message: '지금은 <b>' + U.esc(cur.roomKey) + '</b>에 연결되어 있습니다.<br>새 코드로 바꾸면 이 기기는 새 방의 기록과 합쳐집니다.',
              confirmText: '바꾸기'
            });
            if (!ok) return;
          }
          const hConn = UI.busy(connectBtn, { label: '연결 중…' });
          if (!hConn) return;
          try {
            // v1.10.0 (R1) — 복원 뒤 다시 켜는 경우 병합/덮어쓰기를 고르게 한다(기본 병합).
            let reconnectMode = 'merge';
            const rest = Sync.restoredInfo ? Sync.restoredInfo() : null;
            if (rest) {
              const picked = await reconnectModeSheet(code);
              if (!picked) { hConn.stop(); return; }
              reconnectMode = picked;
            }
            await Sync.connect(code, { reconnectMode: reconnectMode });
            hConn.done('연결됨');
            UI.toast(reconnectMode === 'overwrite' ? '이 기기 기록으로 다시 연결했어요.' : '가족 코드에 연결했어요.', 'ok');
            setTimeout(() => UI.render(), 620);
          } catch (e) {
            hConn.fail();
            UI.toast(e.message || String(e), 'err');
            await UI.render();
          }
        };

        const nowBtn = el.querySelector('[data-act="sync-now"]');
        if (nowBtn) nowBtn.onclick = async () => {
          if (!navigator.onLine) { UI.toast('오프라인입니다. 온라인이 되면 자동으로 동기화합니다.', 'err'); return; }
          const hNow = UI.busy(nowBtn, { label: '동기화 중…' });
          if (!hNow) return;
          UI.holdRender(true);                 // 동기화가 화면을 다시 그려도 로딩·체크 표시가 남게
          let res = null;
          try {
            res = await Sync.syncNow({ full: true });
          } catch (e) {
            res = { error: e.message || String(e) };
          }
          if (res && res.error) { hNow.fail(); UI.toast(res.error, 'err'); }
          else if (res && res.skipped) { hNow.fail(); UI.toast('지금은 동기화할 수 없습니다. 잠시 후 다시 시도해 주세요.', 'err'); }
          else {
            hNow.done('동기화 완료');
            UI.toast('동기화 완료 · 올림 ' + ((res && res.pushed) || 0) + '건 · 받음 ' + ((res && res.pulled) || 0) + '건', 'ok');
          }
          setTimeout(() => { UI.holdRender(false); UI.render(); }, 760);
        };

        const offBtn = el.querySelector('[data-act="disconnect"]');
        if (offBtn) offBtn.onclick = async () => {
          const ok = await UI.confirm({
            title: '동기화 연결을 끊을까요?',
            message: '이 기기에 저장된 여행·지출은 그대로 남고, 이 기기만 사용하는 상태로 돌아갑니다.<br>서버에 있는 기록은 지워지지 않아 같은 코드로 다시 연결할 수 있습니다.',
            confirmText: '연결 끊기', danger: true
          });
          if (!ok) return;
          offBtn.disabled = true;
          await Sync.disconnect();
          UI.toast('연결을 끊었어요. 이 기기만 사용합니다.', 'ok');
          await UI.render();
        };
      }
    };
  });

  /* ---------------- 설정 ---------------- */
  const THEME_OPTIONS = [
    { key: 'system', label: '시스템', icon: 'settings', hint: '기기 설정을 따름' },
    { key: 'light', label: '라이트', icon: 'sun', hint: '크림·버터옐로우' },
    { key: 'dark', label: '다크', icon: 'moon', hint: '차콜·허니 포인트' }
  ];

  function themeOptions() {
    const cur = UI.themePref();
    return '<div class="theme-seg" id="st-theme">' + THEME_OPTIONS.map((o) =>
      '<button type="button" class="theme-opt' + (cur === o.key ? ' on' : '') + '" data-theme="' + o.key + '" aria-pressed="' + (cur === o.key ? 'true' : 'false') + '">' +
      UI.icon(o.icon) + '<span>' + o.label + '</span>' +
      '<span class="theme-preview"><span style="background:' + (o.key === 'dark' ? '#1E1F22' : '#FFFFFF') + ';border:1px solid var(--line)"></span>' +
      '<span style="background:' + (o.key === 'dark' ? '#E8B95E' : '#F3C774') + '"></span>' +
      '<span style="background:' + (o.key === 'dark' ? '#141517' : '#FAF2DF') + ';border:1px solid var(--line)"></span></span>' +
      '</button>').join('') + '</div>';
  }

  UI.route('/settings', function () {
    const cur = Store.setting('lastCurrency', 'JPY');
    const payer = Store.setting('lastPayer', '빅포');
    const g = Store.globalStats();
    const bs = UI.backupStatusLine();

    let html = '<div class="section" style="margin-top:0"><div class="section-head"><h2>화면 테마</h2><span class="sub">' + (UI.isDark() ? '다크 모드' : '라이트 모드') + ' 사용 중</span></div><div class="card pad">' +
      themeOptions() +
      '<div class="help">기본은 <b>시스템 설정</b>을 따라가며, 직접 고르면 이 기기(IndexedDB)에 저장됩니다.</div></div></div>';

    html += '<div class="section"><div class="section-head"><h2>입력 기본값</h2></div><div class="card pad">' +
      '<div class="field"><label class="form-label">기본 현지 통화</label><select class="select" id="st-currency">' +
      U.CURRENCIES.map((c) => '<option value="' + c.code + '"' + (cur === c.code ? ' selected' : '') + '>' + c.code + ' · ' + c.name + '</option>').join('') +
      '</select><div class="help">새 지출을 열 때 처음 선택되는 통화입니다.</div></div>' +
      '<div class="field"><label class="form-label">기본 결제 주체</label><div class="seg" id="st-payer">' +
      U.PAYERS.map((p) => '<button type="button" class="sb' + (payer === p ? ' on' : '') + '" data-payer="' + p + '">' + p + '</button>').join('') +
      '</div></div>' +
      '<button class="btn primary wide mt16" id="st-save">기본값 저장</button>' +
      '</div></div>';

    html += '<div class="section"><div class="section-head"><h2>데이터 현황</h2></div><div class="card">' +
      '<div class="kv" style="padding:13px 15px"><span class="k">여행</span><span class="v">' + g.travelCount + '개 (보관 ' + g.archivedTravels + ')</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">지출</span><span class="v">' + g.expenseCount + '건</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">원화 미확정</span><span class="v">' + g.unconfirmedCount + '건</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">휴지통</span><span class="v">' + g.trashCount + '건</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">자동 백업</span><span class="v"><span class="badge ' + bs.cls + '">' + (bs.ok === true ? '성공' : bs.ok === false ? '실패' : '기록 없음') + '</span> ' + (bs.at ? U.fmtDateTime(Store.state.settings.backup.at) : '') + '</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">저장 공간</span><span class="v" id="st-storage">확인 중…</span></div>' +
      '</div><div class="help">데이터는 이 아이폰의 IndexedDB(tupo_travel_ledger_db)에만 저장되며 서버로 전송되지 않습니다.</div></div>';

    html += '<div class="section"><div class="section-head"><h2>앱</h2></div><div class="menu-grid">' +
      '<a class="menu-tile" href="#/backup"><span class="mi">' + UI.icon('shield') + '</span><span class="mt">백업 · 복원</span><span class="ms">JSON 파일</span></a>' +
      '<a class="menu-tile" href="#/guide"><span class="mi">' + UI.icon('home') + '</span><span class="mt">설치 안내</span><span class="ms">홈 화면에 추가</span></a>' +
      '<a class="menu-tile" href="#/cards"><span class="mi">' + UI.icon('card') + '</span><span class="mt">카드 관리</span><span class="ms">' + g.cardCount + '개</span></a>' +
      '<a class="menu-tile" href="#/import"><span class="mi">' + UI.icon('upload') + '</span><span class="mt">엑셀 가져오기</span><span class="ms">과거 여행</span></a>' +
      '</div></div>';

    html += '<div class="dev-note">투포 여행 가계부 v1.10.3 · 숫자 카운트업(홈·여행·통계 금액이 부드럽게 올라감) · 스켈레톤 로딩(앱을 열 때·엑셀 읽는 동안 실제 카드 모양 placeholder) · 상태 필터 세그먼트 컨트롤 · 잘못된 입력 흔들기(지출·여행·미확정) · 로딩 버튼과 성공 체크(저장·환율·일괄 확정·동기화·백업) · 확인 필요 건수 알림 배지(더보기 탭·타일) · 「사전 준비」 → 「여행 전 지출」 개명·결제 주체 기준 통일 · 일자별 「여행 전 지출」 묶음 제목·여행 폼 안내의 부제 문구 제거 · 백업 복원 방식 3택(이 기기만·모든 기기·새 코드) · 동기화 삭제 우선 + 충돌 복구 후보 · 서버 시각 기준 동기화 · 백업에 가족 코드 제외 · 서비스워커 CORE 원자 설치와 자산 버전 키 · CSV 수식 무력화 · 지출 0건 엑셀 요약 저장 · PDF 결제 주체 % 통일 · 저장 공간 영구 저장 요청 · 여행 폼 입력 보호 · 표지 사진·앱 로고를 눌러 이미지만 크게 보기(전체 화면 라이트박스) · 홈 대표 여행 카드 전체를 눌러 여행으로(「지출 등록」·「통계」 버튼) · 하단 플로팅 메뉴를 아이폰 사진 앱처럼 화면 아래쪽에 더 바짝 내림 · 화면 밀집도·폰트 소폭 축소(한 화면에 지출 한 줄 더) · 지출 입력 중 예상 원화 실시간 표시(예상 금액 채우기) · 원화 미확정 목록에서 바로 입력·입력한 건 일괄 확정 · 여행 폼 최신 환율 불러오기(open.er-api.com → currency-api) · 여행 요약 6칸 · 전체 1일 평균 추가 · 스크롤하면 하단 독이 활성 탭만 남기고 접힘 · 하단 독 슬라이딩 리퀴드 글래스 렌즈·손가락 드래그 · 통계 섹션 세로 간격 22px 통일 · 지출 목록 제목 옆 「사전 결제」 배지 제거 · 결제 주체별 지출 목록 드릴다운 · 수정·저장 후 목록 스크롤 위치 유지 · 커버 사진 고화질(1200px·WebP) · 지출 검색 돋보기 정렬 · 여행 「…」 메뉴 자동 닫힘 · 기간 달력 · 가족 코드 2인 실시간 동기화 · 엑셀 요약 시트 · A4 PDF 리포트 · 금액 입력칸(현지·원화·원화 미확정) 1,000단위 자동 쉼표 · 오프라인 우선 PWA</div>';

    return {
      title: '앱 설정',
      sub: '테마 · 기본값 · 저장 공간',
      tab: 'more',
      backTo: '#/more',
      html: html,
      mount: function (el) {
        el.querySelectorAll('#st-theme [data-theme]').forEach((b) => {
          b.onclick = () => UI.setTheme(b.getAttribute('data-theme'));
        });
        let payerSel = payer;
        el.querySelectorAll('#st-payer [data-payer]').forEach((b) => {
          b.onclick = () => {
            payerSel = b.getAttribute('data-payer');
            el.querySelectorAll('#st-payer [data-payer]').forEach((x) => x.classList.toggle('on', x === b));
          };
        });
        el.querySelector('#st-save').onclick = async () => {
          const hSave = UI.busy(el.querySelector('#st-save'), { label: '저장 중…' });
          if (!hSave) return;
          await Store.saveSettings({ lastCurrency: el.querySelector('#st-currency').value, lastPayer: payerSel });
          hSave.done('저장했어요');
          UI.toast('기본값을 저장했어요.', 'ok');
        };
        if (navigator.storage && navigator.storage.estimate) {
          navigator.storage.estimate().then((est) => {
            const target = el.querySelector('#st-storage');
            if (target) target.textContent = (est.usage / 1024 / 1024).toFixed(1) + 'MB 사용';
          }).catch(() => {});
        } else {
          const target = el.querySelector('#st-storage');
          if (target) target.textContent = '알 수 없음';
        }
      }
    };
  });

  /* ---------------- 설치 안내 ---------------- */
  UI.route('/guide', function () {
    const html = '<div class="card pad">' +
      '<div class="eyebrow">iPhone 설치</div><h2 style="font-size:19px;font-weight:780;letter-spacing:-.4px;margin-top:4px">홈 화면에 추가하면 앱처럼 열려요</h2>' +
      '<ol style="margin:14px 0 0;padding-left:20px;font-size:14px;line-height:2;color:var(--ink-2)">' +
      '<li>Safari에서 이 앱 주소를 엽니다.</li>' +
      '<li>하단(또는 상단) <b>공유</b> 버튼을 누릅니다.</li>' +
      '<li><b>홈 화면에 추가</b>를 선택합니다.</li>' +
      '<li>홈 화면의 <b>투포 가계부</b> 아이콘으로 실행합니다.</li>' +
      '</ol>' +
      '<div class="info-box mt16"><span class="ii">' + UI.icon('alert') + '</span><div>PWA는 <b>HTTPS</b>(또는 localhost)에서만 설치·오프라인 캐싱이 동작합니다. 이 앱은 서버를 사용하지 않지만, 최초 설치와 업데이트를 위해 앱 파일을 제공하는 HTTPS 주소가 필요합니다.</div></div>' +
      '</div>' +
      '<div class="section"><div class="section-head"><h2>기기별 화면</h2></div><div class="card pad" style="font-size:13px;line-height:1.75;color:var(--ink-2)">' +
      '<p><b>아이폰</b><br>하단 탭바 5개와 세이프 에어리어(노치·홈 인디케이터)에 맞춘 화면. 입력 칸은 자동 확대가 일어나지 않도록 16px 이상을 유지합니다.</p><div class="hr"></div>' +
      '<p><b>아이패드</b><br>세로·가로 모두 넓은 중앙 컨테이너와 2열 카드 배치로 보여 줍니다.</p><div class="hr"></div>' +
      '<p><b>PC(데스크톱)</b><br>왼쪽 사이드바 메뉴와 넓은 콘텐츠 영역으로 바뀝니다.</p><div class="hr"></div>' +
      '<p><b>다크 모드</b><br>기기 설정을 따라가며, <b>더보기 → 앱 설정 → 화면 테마</b>에서 시스템/라이트/다크를 직접 고를 수 있습니다.</p>' +
      '</div></div>' +
      '<div class="section"><div class="section-head"><h2>알아두어야 할 제한사항</h2></div><div class="card pad" style="font-size:13px;line-height:1.75;color:var(--ink-2)">' +
      '<p><b>1. 자동 백업</b><br>iOS PWA는 백그라운드 실행이 제한되어, 자동 백업은 앱을 쓰는 중에만 시도됩니다. 앱 내부 IndexedDB 슬롯에 최근 5개를 보관하며, 실제 파일(iCloud/파일 앱) 저장은 <b>지금 백업하기</b>로 직접 받아 주세요.</p><div class="hr"></div>' +
      '<p><b>2. 데이터 저장 위치</b><br>모든 데이터는 이 아이폰의 IndexedDB에만 있습니다. 앱을 삭제하거나 아이폰을 바꾸면 사라지므로, 여행 전후로 JSON 백업을 꼭 받아 두세요.</p><div class="hr"></div>' +
      '<p><b>3. 저장 공간 정리</b><br>iOS가 저장 공간을 회수하면 PWA 데이터가 지워질 수 있습니다. 주기적인 파일 백업이 가장 안전합니다.</p><div class="hr"></div>' +
      '<p><b>4. 엑셀 읽기</b><br>.xlsx 읽기는 iOS 16.4 이상 Safari의 압축 해제 기능을 사용합니다. 안 열리면 파일을 .csv로 저장해 올려 주세요.</p><div class="hr"></div>' +
      '<p><b>5. 가족 코드 동기화(선택)</b><br>더보기 → 공용 동기화에서 가족 코드를 연결하면 빅포와 소포가 각자 아이폰에서 입력하고 8~10초 안에 서로의 기록을 받아 봅니다. 연결하지 않으면 예전처럼 이 기기에만 저장되며, 화면 테마 같은 기기 설정은 동기화되지 않습니다.</p>' +
      '</div></div>' +
      '<div class="section"><div class="section-head"><h2>실제 기기 확인 항목</h2></div><div class="card"><div class="kv" style="padding:13px 15px"><span class="k">비행기 모드에서 지출 등록</span><span class="v">확인</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">홈 화면 실행 시 전체 화면</span><span class="v">확인</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">노치 · 홈 인디케이터 겹침 없음</span><span class="v">확인</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">아이패드 세로/가로 레이아웃</span><span class="v">확인</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">다크 모드 전환</span><span class="v">확인</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">JSON 백업 파일 저장/복원</span><span class="v">확인</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">엑셀 업로드(.xlsx/.csv)</span><span class="v">확인</span></div></div>' +
      '<div class="help" style="margin-top:10px">데스크톱·모바일 미리보기 이미지는 preview 폴더에 있습니다.</div></div>';

    return { title: '설치 안내', sub: 'iPhone · 오프라인', tab: 'more', backTo: '#/more', html: html };
  });
})();
