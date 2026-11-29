/* 홈 · 여행 만들기/수정 */
(function () {
  'use strict';

  function tripCard(t) {
    const s = Store.summary(t.id);
    const st = Store.travelStatus(t);
    const statusLabel = st === 'active' ? '여행 중' : st === 'upcoming' ? '예정' : st === 'ended' ? '종료' : '보관';
    const days = U.daysInclusive(t.startDate, t.endDate);
    return '<a class="trip-card" href="#/travel/' + t.id + '">' +
      '<div class="tc-top">' +
      '<div class="tc-name">' + U.esc(t.name) + '</div>' +
      '<span class="badge ' + (st === 'active' ? 'green' : st === 'upcoming' ? 'amber' : 'gray') + '">' + statusLabel + '</span>' +
      '</div>' +
      '<div class="tc-meta">' + (t.country ? '<span>' + U.esc(t.country) + '</span><span class="sep">·</span>' : '') +
      '<span>' + U.fmtDateShort(t.startDate) + ' – ' + U.fmtDateShort(t.endDate) + '</span>' +
      '<span class="sep">·</span><span>' + days + '일</span>' +
      (s.unconfirmedCount ? '<span class="sep">·</span><span style="color:var(--pre);font-weight:700">미확정 ' + s.unconfirmedCount + '건</span>' : '') +
      '</div>' +
      '<div class="tc-bottom">' +
      '<div class="tc-amt"><label>총 지출</label>' + U.fmtKrw(s.totalKrw) + '</div>' +
      '<div class="tc-count">지출 ' + s.expenseCount + '건</div>' +
      '</div></a>';
  }

  UI.route('/home', function () {
    const travels = Store.sortedTravels();
    const live = travels.filter((t) => !t.archived);
    const archived = travels.filter((t) => t.archived);
    const g = Store.globalStats();
    const bs = UI.backupStatusLine();

    let html = '';

    // 가족 코드 동기화 상태 칩 (동기화가 켜져 있을 때만)
    if (window.Sync && Sync.state.enabled) {
      html += '<div class="sync-row">' + Sync.chipHtml() + '</div>';
    }

    // 자동 백업 실패 안내
    if (bs.ok === false) {
      html += '<div class="banner" style="margin-bottom:14px"><span class="ii">' + UI.icon('alert') + '</span>' +
        '<div class="bt"><div class="b1">자동 백업이 실패했습니다</div><div class="b2">' + U.esc(bs.text) + '</div></div>' +
        '<a class="link-btn" href="#/backup">확인</a></div>';
    }

    if (!travels.length) {
      html += '<div class="hero" style="margin-bottom:16px">' +
        '<div class="hero-top"><div class="hero-name">투포 여행 가계부</div><span class="status-chip"><span class="dot"></span>오프라인 준비됨</span></div>' +
        '<div class="hero-meta">빅포와 소포의 여행 지출, 두 사람 폰에 실시간으로.</div>' +
        '<div class="hero-total-label">시작해 볼까요?</div>' +
        '<div class="hero-total" style="font-size:23px;line-height:1.35;letter-spacing:-.4px">첫 여행을 만들면<br>바로 기록할 수 있어요</div>' +
        '<div class="hero-actions"><a class="btn white" href="#/import">엑셀 가져오기</a><a class="btn primary" href="#/travel/new">여행 만들기</a></div>' +
        '</div>' +
        '<div class="card pad">' + UI.emptyState(UI.mascot('couple', 'empty-mascot'), '아직 여행이 없어요', '여행명·국가·기간만 입력하면 기본 카테고리 13개가 자동으로 준비됩니다.', '<a class="btn primary" href="#/travel/new">새 여행 만들기</a>') + '</div>';
    } else {
      const active = live.filter((t) => Store.travelStatus(t) === 'active');
      const upcoming = live.filter((t) => Store.travelStatus(t) === 'upcoming').sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)));
      const feat = active[0] || upcoming[0] || live[0];
      if (feat) {
        const s = Store.summary(feat.id);
        const st = Store.travelStatus(feat);
        const label = st === 'active' ? '여행 중' : st === 'upcoming' ? '곧 떠나요' : '최근 여행';
        html += '<div class="hero" style="margin-bottom:14px">' +
          '<div class="hero-top"><div class="hero-name">' + U.esc(feat.name) + '</div><span class="status-chip ' + st + '"><span class="dot"></span>' + label + '</span></div>' +
          '<div class="hero-meta">' + (feat.country ? U.esc(feat.country) + ' · ' : '') + U.fmtDateShort(feat.startDate) + ' – ' + U.fmtDateShort(feat.endDate) + ' · ' + s.tripDays + '일</div>' +
          '<div class="hero-money"><div class="hero-money-l">' +
          '<div class="hero-total-label">총 지출</div>' +
          '<div class="hero-total">' + U.fmtKrw(s.totalKrw) + '</div>' +
          '<div class="hero-sub">사전 결제 포함 · 지출 ' + s.expenseCount + '건</div>' +
          (s.estimatedCount ? '<div class="hero-est">예상 포함 약 ' + U.fmtKrw(s.estimatedTotalKrw) + ' (참고)</div>' : '') +
          '</div>' + UI.mascot('couple', 'hero-mascot') + '</div>' +
          '<div class="hero-actions"><a class="btn white" href="#/travel/' + feat.id + '">여행 열기</a><a class="btn primary" href="#/travel/' + feat.id + '/new">' + UI.icon('plus', 'i') + '지출 기록</a></div>' +
          '</div>';
      }

      if (s_unconfirmed(live)) {
        html += '<div class="banner" style="margin-bottom:14px"><span class="ii">' + UI.icon('alert') + '</span>' +
          '<div class="bt"><div class="b1">원화 미확정 지출이 있어요</div><div class="b2">카드 청구 금액이 확인되면 채워 주세요</div></div>' +
          '<a class="link-btn" href="#/unconfirmed">보기</a></div>';
      }

      html += '<div class="section" style="margin-top:4px"><div class="section-head"><h2>내 여행</h2>' +
        '<a class="link" href="#/travels">전체 보기 ' + live.length + '개</a></div>' +
        '<div class="trip-grid">' + live.map(tripCard).join('') + '</div>' +
        '<a class="btn ghost wide mt12" href="#/travel/new">' + UI.icon('plus', 'i') + '새 여행 만들기</a></div>';

      if (archived.length) {
        html += '<div class="section"><div class="section-head"><h2>보관함</h2><span class="sub">' + archived.length + '개</span></div>' +
          '<div class="trip-grid">' + archived.map(tripCard).join('') + '</div></div>';
      }
    }

    html += '<div class="section"><div class="section-head"><h2>데이터</h2></div>' +
      '<div class="card pad">' +
      '<div class="kv"><span class="k">' + UI.icon('db', 'i') + ' 저장된 지출</span><span class="v">' + g.expenseCount + '건 · 카드 ' + g.cardCount + '개</span></div>' +
      '<div class="kv"><span class="k">' + UI.icon('shield', 'i') + ' 자동 백업</span><span class="v"><span class="badge ' + bs.cls + '">' + (bs.ok === true ? '성공' : bs.ok === false ? '실패' : '기록 없음') + '</span></span></div>' +
      '<div class="kv"><span class="k">' + UI.icon('alert', 'i') + ' 원화 미확정</span><span class="v">' + g.unconfirmedCount + '건</span></div>' +
      '<div class="kv"><span class="k">' + UI.icon('trash', 'i') + ' 휴지통</span><span class="v">' + g.trashCount + '건</span></div></div>' +
      '<div class="menu-grid mt12">' +
      '<a class="menu-tile" href="#/travels"><span class="mi">' + UI.icon('suitcase') + '</span><span class="mt">여행 목록</span><span class="ms">진행 중 · 예정 · 종료</span></a>' +
      '<a class="menu-tile" href="#/import"><span class="mi">' + UI.icon('upload') + '</span><span class="mt">엑셀 가져오기</span><span class="ms">과거 여행 한 번에</span></a>' +
      '<a class="menu-tile" href="#/backup"><span class="mi">' + UI.icon('download') + '</span><span class="mt">백업 · 복원</span><span class="ms">JSON으로 안전하게</span></a>' +
      '<a class="menu-tile" href="#/settings"><span class="mi">' + UI.icon('settings') + '</span><span class="mt">설정</span><span class="ms">테마 · 기본값</span></a>' +
      '</div></div>';

    html += '<div class="dev-note">투포 여행 가계부 v1.7 · ' + (window.Sync && Sync.state.enabled ? '가족 코드 동기화 켜짐' : '이 기기에만 저장됩니다') + '</div>';

    return {
      title: '투포 여행 가계부',
      sub: bs.text,
      brand: true,
      tab: 'home',
      html: html,
      actions: '<a class="icon-btn" href="#/travels" aria-label="여행 목록">' + UI.icon('suitcase') + '</a>',
      mount: function (el) {
        const chip = el.querySelector('#sync-chip');
        if (!chip || !window.Sync) return;
        chip.onclick = async () => {
          if (Sync.statusInfo().key === 'error') { UI.go('#/sync'); return; }
          if (Sync.state.syncing) return;
          if (!navigator.onLine) { UI.toast('오프라인입니다. 온라인이 되면 자동으로 동기화합니다.', 'err'); return; }
          chip.classList.add('busy');
          const res = await Sync.syncNow({ full: true });
          chip.classList.remove('busy');
          if (res && res.error) UI.toast(res.error, 'err');
          else UI.toast('동기화 완료 · 올림 ' + ((res && res.pushed) || 0) + '건 · 받음 ' + ((res && res.pulled) || 0) + '건', 'ok');
          UI.render();
        };
      }
    };
  });

  function s_unconfirmed(list) {
    return list.some((t) => Store.summary(t.id).unconfirmedCount > 0);
  }

  function travelFormHtml(t) {
    const isNew = !t;
    const today = U.todayISO();
    const start = t ? t.startDate : today;
    const end = t ? t.endDate : U.addDays(today, 3);
    const fxCur = (t && t.fxCurrency) || U.guessCurrency(t ? t.country : '');
    const fxUnit = U.fxUnitOf(fxCur);
    const fxRate = t && t.fxRate ? String(t.fxRate) : '';
    const fxOptions = U.CURRENCIES.map((c) =>
      '<option value="' + c.code + '"' + (fxCur === c.code ? ' selected' : '') + '>' + c.code + ' · ' + U.esc(c.name) + '</option>').join('');
    return '<form id="travel-form" autocomplete="off">' +
      '<div class="card pad">' +
      '<div class="form-section"><label class="form-label" for="tf-name">여행명 <span class="req">필수</span></label>' +
      '<input class="input" id="tf-name" type="text" placeholder="예: 2026 오사카 · 교토" value="' + U.esc(t ? t.name : '') + '" required maxlength="40"></div>' +
      '<div class="form-section"><label class="form-label" for="tf-country">국가 <span class="opt">선택</span></label>' +
      '<input class="input" id="tf-country" type="text" placeholder="예: 일본" value="' + U.esc(t ? t.country : '') + '" maxlength="30"></div>' +
      '<div class="form-section"><label class="form-label">여행 기간 <span class="req">필수</span></label>' +
      '<div class="field-row"><div><div class="help" style="margin:0 0 5px">시작일</div><input class="input" id="tf-start" type="date" value="' + U.esc(start) + '" required></div>' +
      '<div><div class="help" style="margin:0 0 5px">종료일</div><input class="input" id="tf-end" type="date" value="' + U.esc(end) + '" required></div></div>' +
      '<div class="help">여행 시작일 전에 쓴 지출은 지출 목록에서 <b>사전 준비</b>로 모입니다.</div></div>' +
      '<div class="form-section"><label class="form-label" for="tf-fx-currency">기준 환율 <span class="opt">선택</span></label>' +
      '<select class="select" id="tf-fx-currency" aria-label="기준 통화">' + fxOptions + '</select>' +
      '<div class="fx-line">' +
      '<span class="fx-eq" id="tf-fx-eq">' + fxUnit + ' ' + U.esc(fxCur) + ' =</span>' +
      '<input class="input" id="tf-fx-rate" type="text" inputmode="decimal" placeholder="예: 950" value="' + U.esc(fxRate) + '" aria-label="기준 환율 원화 금액">' +
      '<span class="fx-krw">원</span>' +
      '</div>' +
      '<div class="help">예: <b>100 JPY = 950원</b>. 원화 미확정 지출에만 <b>예상 약 ₩…</b> 참고로 표시하고, 확정 합계에는 더하지 않습니다.</div></div>' +
      '</div>' +
      (isNew ? '<div class="info-box mt16"><span class="ii">' + UI.icon('tag') + '</span><div>여행을 만들면 기본 카테고리 <b>13개</b>(식비·관광·교통·기념품·쇼핑·렌트카·주유·주차·톨비·현금·기타·비행기·숙박)가 자동으로 등록됩니다.</div></div>' : '') +
      '<div class="form-sticky"><button type="button" class="btn ghost" data-act="cancel">취소</button>' +
      '<button type="submit" class="btn primary save">' + (isNew ? '여행 만들기' : '저장') + '</button></div>' +
      '</form>';
  }

  /** 여행 폼 연결 — 통화를 바꾸면 단위 라벨을 다시 그리고 환율 입력은 비운다 */
  function bindTravelForm(el) {
    const fxCurEl = el.querySelector('#tf-fx-currency');
    const fxRateEl = el.querySelector('#tf-fx-rate');
    const fxEq = el.querySelector('#tf-fx-eq');
    if (fxCurEl && fxEq) {
      fxCurEl.addEventListener('change', () => {
        fxEq.textContent = U.fxUnitOf(fxCurEl.value) + ' ' + fxCurEl.value + ' =';
        if (fxRateEl) fxRateEl.value = '';
      });
    }
    return function collect() {
      const fxCurrency = fxCurEl ? fxCurEl.value : null;
      const rateRaw = fxRateEl ? fxRateEl.value.trim() : '';
      return {
        name: el.querySelector('#tf-name').value.trim(),
        country: el.querySelector('#tf-country').value.trim(),
        startDate: el.querySelector('#tf-start').value,
        endDate: el.querySelector('#tf-end').value,
        fxCurrency: fxCurrency,
        fxRate: rateRaw,
        fxRateRaw: rateRaw,
        fxUnit: fxCurrency ? U.fxUnitOf(fxCurrency) : null
      };
    };
  }

  /** 환율 입력 검증 — 빈 값은 null(사용 안 함), 숫자가 아니면 오류 문구 */
  function fxFromForm(v) {
    if (v.fxRateRaw === '' || v.fxRateRaw === null || v.fxRateRaw === undefined) {
      return { fxRate: null, error: null };
    }
    const n = U.num(v.fxRateRaw);
    if (n === null || n <= 0) return { fxRate: null, error: '기준 환율을 0보다 큰 숫자로 입력해 주세요.' };
    return { fxRate: n, error: null };
  }

  UI.route('/travel/new', function () {
    return {
      title: '새 여행',
      sub: '여행 기본 정보',
      tab: null,
      hideTab: true,
      backTo: '#/home',
      html: travelFormHtml(null),
      mount: function (el) {
        const form = el.querySelector('#travel-form');
        const collect = bindTravelForm(el);
        const cancel = el.querySelector('[data-act="cancel"]');
        if (cancel) cancel.onclick = () => UI.go('#/home');
        form.onsubmit = async (e) => {
          e.preventDefault();
          const v = collect();
          const fx = fxFromForm(v);
          if (!v.name) { UI.toast('여행명을 입력해 주세요.', 'err'); return; }
          if (!v.startDate || !v.endDate) { UI.toast('여행 기간을 입력해 주세요.', 'err'); return; }
          if (v.endDate < v.startDate) { UI.toast('종료일이 시작일보다 빠릅니다.', 'err'); return; }
          if (fx.error) { UI.toast(fx.error, 'err'); return; }
          try {
            const t = await Store.createTravel({
              name: v.name, country: v.country, startDate: v.startDate, endDate: v.endDate,
              fxCurrency: fx.fxRate === null ? null : v.fxCurrency, fxRate: fx.fxRate, fxUnit: v.fxUnit
            });
            UI.toast('여행을 만들었어요.', 'ok');
            UI.go('#/travel/' + t.id);
          } catch (err) { UI.toast(err.message, 'err'); }
        };
      }
    };
  });

  UI.route('/travel/:id/edit', function (p) {
    const t = Store.travel(p.id);
    if (!t) return null;
    return {
      title: '여행 정보 수정',
      sub: t.name,
      tab: null,
      hideTab: true,
      backTo: '#/travel/' + t.id,
      html: travelFormHtml(t),
      mount: function (el) {
        const form = el.querySelector('#travel-form');
        const collect = bindTravelForm(el);
        el.querySelector('[data-act="cancel"]').onclick = () => UI.go('#/travel/' + t.id);
        form.onsubmit = async (e) => {
          e.preventDefault();
          const v = collect();
          const fx = fxFromForm(v);
          if (!v.name) { UI.toast('여행명을 입력해 주세요.', 'err'); return; }
          if (!v.startDate || !v.endDate) { UI.toast('여행 기간을 입력해 주세요.', 'err'); return; }
          if (v.endDate < v.startDate) { UI.toast('종료일이 시작일보다 빠릅니다.', 'err'); return; }
          if (fx.error) { UI.toast(fx.error, 'err'); return; }
          try {
            await Store.updateTravel(t.id, {
              name: v.name, country: v.country, startDate: v.startDate, endDate: v.endDate,
              fxCurrency: fx.fxRate === null ? null : v.fxCurrency, fxRate: fx.fxRate, fxUnit: v.fxUnit
            });
            UI.toast('저장했어요.', 'ok');
            UI.go('#/travel/' + t.id);
          } catch (err) { UI.toast(err.message, 'err'); }
        };
      }
    };
  });
})();
