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

    html += '<div class="section" style="margin-top:0"><div class="section-head"><h2>여행 관리</h2></div><div class="menu-grid">' +
      '<a class="menu-tile" href="#/travels"><span class="mi">' + UI.icon('suitcase') + '</span><span class="mt">여행 목록</span><span class="ms">' + Store.state.travels.length + '개 · 검색 · 정렬</span></a>' +
      (t ?
        '<a class="menu-tile" href="#/travel/' + t.id + '/categories"><span class="mi">' + UI.icon('tag') + '</span><span class="mt">카테고리 관리</span><span class="ms">' + Store.categoriesOf(t.id).length + '개 · 순서 변경</span></a>' +
        '<a class="menu-tile warn" href="#/travel/' + t.id + '/unconfirmed"><span class="mi">' + UI.icon('cash') + '</span><span class="mt">원화 미확정</span><span class="ms">' + Store.summary(t.id).unconfirmedCount + '건</span></a>'
        : '<a class="menu-tile" href="#/travel/new"><span class="mi">' + UI.icon('plus') + '</span><span class="mt">여행 만들기</span><span class="ms">먼저 여행을 만들어 주세요</span></a>') +
      '<a class="menu-tile" href="#/cards"><span class="mi">' + UI.icon('card') + '</span><span class="mt">카드 관리</span><span class="ms">' + g.cardCount + '개 등록됨</span></a>' +
      '<a class="menu-tile" href="#/trash"><span class="mi">' + UI.icon('trash') + '</span><span class="mt">휴지통</span><span class="ms">' + g.trashCount + '건 · 복구 가능</span></a>' +
      '</div></div>';

    html += '<div class="section"><div class="section-head"><h2>데이터</h2></div><div class="menu-grid">' +
      '<a class="menu-tile" href="#/import"><span class="mi">' + UI.icon('upload') + '</span><span class="mt">엑셀 가져오기</span><span class="ms">과거 여행 일괄 등록</span></a>' +
      '<a class="menu-tile" href="#/backup"><span class="mi">' + UI.icon('download') + '</span><span class="mt">백업 · 복원</span><span class="ms">JSON · 자동 백업 ' + (bs.ok === true ? '정상' : bs.ok === false ? '실패' : '대기') + '</span></a>' +
      '<a class="menu-tile" href="#/settings"><span class="mi">' + UI.icon('settings') + '</span><span class="mt">앱 설정</span><span class="ms">테마 · 기본 통화 · 저장 공간</span></a>' +
      '<a class="menu-tile" href="#/guide"><span class="mi">' + UI.icon('home') + '</span><span class="mt">설치 안내</span><span class="ms">홈 화면에 추가하기</span></a>' +
      '</div></div>';

    html += '<div class="section"><div class="section-head"><h2>앱 정보</h2></div><div class="card"><div class="kv" style="padding:13px 15px"><span class="k">버전</span><span class="v">1.5.0 (PWA)</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">저장 위치</span><span class="v">이 아이폰의 IndexedDB</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">서버 · 로그인</span><span class="v">사용하지 않음</span></div>' +
      '<div class="kv" style="padding:13px 15px"><span class="k">오프라인</span><span class="v">' + (navigator.onLine ? '온라인' : '오프라인에서도 동작') + '</span></div></div>' +
      '<div class="help" style="margin-top:10px">투포 여행 가계부는 빅포와 소포의 여행 지출을 아이폰 한 대에서 관리하는 개인용 앱입니다.</div></div>';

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
  function unconfirmedRow(e) {
    return '<div class="list-row"><div class="lr-main"><div class="lr-title">' + U.esc(e.title) + ' ' + UI.payerPill(e.payer) + '</div>' +
      '<div class="lr-sub">' + U.fmtDateShort(e.date) + ' · ' + U.esc(e.categoryName || '') + ' · ' + U.fmtLocal(e.localAmount, e.currency) + '</div></div>' +
      '<button class="btn sm soft" data-confirm="' + e.id + '">원화 입력</button></div>';
  }

  function openKrwPrompt(e) {
    UI.prompt({
      title: '원화 금액 입력',
      sub: '<b>' + U.esc(e.title) + '</b> · ' + U.fmtLocal(e.localAmount, e.currency) + '<br>카드 청구 금액을 입력하면 원화 확정으로 바뀝니다.',
      label: '원화 금액 (원)',
      type: 'text',
      inputmode: 'decimal',
      placeholder: '예: 17200',
      confirmText: '확정'
    }).then(async (val) => {
      if (val === null) return;
      const n = U.num(val);
      if (n === null || n < 0) { UI.toast('숫자로 입력해 주세요.', 'err'); return; }
      const data = Object.assign({}, e, { krwAmount: n, krwConfirmed: true });
      await Store.saveExpense(data, e.id);
      UI.toast('원화 금액을 확정했어요.', 'ok');
    });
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
      html += '<div class="exp-list mt16">' + list.map((e) => unconfirmedRow(e)).join('') + '</div>';
      html += '<div class="help" style="margin-top:10px">현지 통화별 합계: ' + s.currencies.map((c) => c.code + ' ' + U.fmtNumber(c.total, U.currencyInfo(c.code).decimals)).join(' · ') + '</div>';
    }
    return {
      title: '원화 미확정',
      sub: t.name,
      tab: 'expenses',
      backTo: '#/travel/' + t.id,
      html: html,
      mount: function (el) {
        el.querySelectorAll('[data-confirm]').forEach((b) => {
          b.onclick = () => {
            const e = Store.expense(b.getAttribute('data-confirm'));
            if (e) openKrwPrompt(e);
          };
        });
      }
    };
  });

  UI.route('/unconfirmed', function () {
    const travels = Store.sortedTravels().filter((t) => Store.summary(t.id).unconfirmedCount > 0);
    let html = '<div class="info-box warn"><span class="ii">' + UI.icon('alert') + '</span><div>원화 금액이 비어 있는 지출만 모았습니다. 임의 환율로 환산하지 않으며, 입력하면 바로 확정됩니다.</div></div>';
    if (!travels.length) {
      html += '<div class="card pad mt16">' + UI.emptyState('✅', '원화 미확정이 없어요', '모든 여행의 지출이 확정되었습니다.', '') + '</div>';
    } else {
      travels.forEach((t) => {
        html += '<div class="section"><div class="section-head"><h2>' + U.esc(t.name) + '</h2><a class="link" href="#/travel/' + t.id + '/unconfirmed">' + Store.summary(t.id).unconfirmedCount + '건</a></div>' +
          '<div class="list">' + Store.expensesOf(t.id, { unconfirmed: true }).map((e) => unconfirmedRow(e)).join('') + '</div></div>';
      });
    }
    return {
      title: '원화 미확정',
      sub: '전체 여행',
      tab: 'more',
      backTo: '#/home',
      html: html,
      mount: function (el) {
        el.querySelectorAll('[data-confirm]').forEach((b) => {
          b.onclick = () => { const e = Store.expense(b.getAttribute('data-confirm')); if (e) openKrwPrompt(e); };
        });
      }
    };
  });

  /* ---------------- 휴지통 ---------------- */
  UI.route('/trash', function () {
    const deleted = Store.state.expenses.filter((e) => e.deleted);
    const byTravel = {};
    deleted.forEach((e) => {
      if (!byTravel[e.travelId]) byTravel[e.travelId] = [];
      byTravel[e.travelId].push(e);
    });
    let html = '<div class="info-box"><span class="ii">' + UI.icon('trash') + '</span><div>삭제한 지출은 즉시 사라지지 않고 <b>휴지통</b>에 보관됩니다. 원래 여행으로 복구하거나 영구 삭제할 수 있습니다.</div></div>';
    if (!deleted.length) {
      html += '<div class="card pad mt16">' + UI.emptyState('🗑️', '휴지통이 비어 있어요', '지출을 삭제하면 이곳에서 복구할 수 있습니다.', '') + '</div>';
      return { title: '휴지통', sub: '0건', tab: 'more', backTo: '#/more', html: html };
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
          try {
            const payload = Store.backupPayload();
            const json = JSON.stringify(payload, null, 2);
            const stamp = U.todayISO().replace(/-/g, '') + '_' + U.nowHHmm().replace(':', '');
            U.downloadBlob(new Blob([json], { type: 'application/json' }), '투포여행가계부_백업_' + stamp + '.json');
            await Store.saveSettings({ lastManualBackup: { at: U.nowISO(), status: 'success', size: json.length } });
            UI.toast('백업 파일을 저장했어요.', 'ok');
            UI.render();
          } catch (e) {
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
            const counts = obj.counts || {};
            const ok = await UI.confirm({
              title: '이 백업으로 복원할까요?',
              message: '내보낸 시각: <b>' + U.fmtDateTime(obj.exportedAt) + '</b><br>여행 ' + (counts.travels !== undefined ? counts.travels : obj.travels.length) + ' · 지출 ' + (counts.expenses !== undefined ? counts.expenses : obj.expenses.length) + ' · 카드 ' + obj.cards.length +
                '<br><br>현재 데이터는 <b>복원 전 자동 백업</b>으로 먼저 보관됩니다.',
              confirmText: '복원'
            });
            if (!ok) return;
            const res = await Store.restoreFromPayload(obj);
            UI.toast('복원 완료 · 여행 ' + res.travels + ' · 지출 ' + res.expenses + '건', 'ok');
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
            const ok = await UI.confirm({
              title: '이 시점으로 복원할까요?',
              message: U.fmtDateTime(rec.at) + ' (' + kindLabel(rec.kind) + ')<br>현재 데이터는 복원 전 자동 백업으로 보관됩니다.',
              confirmText: '복원'
            });
            if (!ok) return;
            try {
              const res = await Store.restoreFromPayload(rec.data);
              UI.toast('복원 완료 · 지출 ' + res.expenses + '건', 'ok');
              UI.go('#/home');
            } catch (e) { UI.toast('복원 실패: ' + e.message, 'err'); }
          };
        });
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

    html += '<div class="dev-note">투포 여행 가계부 v1.5.0 · 엑셀 요약 시트 · A4 PDF 리포트 · 오프라인 우선 PWA · 서버 없음</div>';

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
          await Store.saveSettings({ lastCurrency: el.querySelector('#st-currency').value, lastPayer: payerSel });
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
      '<p><b>5. 서버·계정 없음</b><br>빅포와 소포가 각자 입력하거나 실시간으로 공유하는 기능은 없습니다. 한 대의 아이폰에서 한 사람이 두 사람의 지출을 입력합니다.</p>' +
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
