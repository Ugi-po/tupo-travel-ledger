/* 홈 · 여행 만들기/수정 */
(function () {
  'use strict';

  function tripCard(t) {
    const s = Store.summary(t.id);
    const st = Store.travelStatus(t);
    const statusLabel = st === 'active' ? '여행 중' : st === 'upcoming' ? '예정' : st === 'ended' ? '종료' : '보관';
    const days = U.daysInclusive(t.startDate, t.endDate);
    return '<a class="trip-card' + (t.coverImage ? ' has-cover' : '') + '" href="#/travel/' + t.id + '" data-trip="' + t.id + '">' +
      (t.coverImage ? '<div class="tc-cover"><img src="' + U.esc(t.coverImage) + '" alt="" loading="lazy"></div>' : '') +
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
    const bs = UI.backupStatusLine();

    let html = '';

    // 가족 코드 동기화 상태 칩 (동기화가 켜져 있을 때, 또는 복원하며 끈 상태일 때)
    if (window.Sync && (Sync.state.enabled || (Sync.restoredInfo && Sync.restoredInfo()))) {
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
        // 카드 전체를 누르면 여행으로 들어간다(v1.9.10) — 내부 버튼(지출 등록·통계)은 각자 동작.
        html += '<div class="hero hero-link" role="link" tabindex="0" aria-label="' + U.esc(feat.name) + ' 여행 열기"' +
          ' data-href="#/travel/' + feat.id + '" style="margin-bottom:14px">' +
          '<div class="hero-top"><div class="hero-name">' + U.esc(feat.name) + '</div><span class="status-chip ' + st + '"><span class="dot"></span>' + label + '</span>' +
          '<span class="hero-go" aria-hidden="true">›</span></div>' +
          '<div class="hero-meta">' + (feat.country ? U.esc(feat.country) + ' · ' : '') + U.fmtDateShort(feat.startDate) + ' – ' + U.fmtDateShort(feat.endDate) + ' · ' + s.tripDays + '일</div>' +
          '<div class="hero-money"><div class="hero-money-l">' +
          '<div class="hero-total-label">총 지출</div>' +
          '<div class="hero-total" data-cu="' + Math.round(s.totalKrw) + '" data-cu-fmt="krw" data-cu-key="home-hero">' + U.fmtKrw(s.totalKrw) + '</div>' +
          '<div class="hero-sub">사전 결제 포함 · 지출 ' + s.expenseCount + '건</div>' +
          (s.estimatedCount ? '<div class="hero-est">예상 포함 약 ' + U.fmtKrw(s.estimatedTotalKrw) + ' (참고)</div>' : '') +
          '</div>' + UI.mascot('couple', 'hero-mascot') + '</div>' +
          '<div class="hero-actions"><a class="btn primary" href="#/travel/' + feat.id + '/new">' + UI.icon('plus', 'i') + '지출 등록</a>' +
          '<a class="btn secondary" href="#/travel/' + feat.id + '/stats">' + UI.icon('chart', 'i') + '통계</a></div>' +
          '</div>';
      }

      if (s_unconfirmed(live)) {
        html += '<div class="banner" style="margin-bottom:14px"><span class="ii">' + UI.icon('alert') + '</span>' +
          '<div class="bt"><div class="b1">원화 미확정 지출이 있어요</div><div class="b2">카드 청구 금액이 확인되면 채워 주세요</div></div>' +
          '<a class="link-btn" href="#/unconfirmed">보기</a></div>';
      }

      // 대표 여행(feat)은 위 히어로 카드에 이미 보이므로 「내 여행」 목록에서 뺀다(v1.9.0).
      const rest = feat ? live.filter((t) => t.id !== feat.id) : live;
      if (rest.length) {
        html += '<div class="section" style="margin-top:4px"><div class="section-head"><h2>내 여행</h2>' +
          '<a class="link" href="#/travels">전체 보기 ' + live.length + '개</a></div>' +
          '<div class="trip-grid">' + rest.map(tripCard).join('') + '</div>' +
          '<a class="btn ghost wide mt12" href="#/travel/new">' + UI.icon('plus', 'i') + '새 여행 만들기</a></div>';
      } else {
        // 남는 여행이 없으면 카드 목록 없이 「새 여행 만들기」만 깔끔하게 둔다.
        html += '<div class="section" style="margin-top:4px"><a class="btn ghost wide" href="#/travel/new">' +
          UI.icon('plus', 'i') + '새 여행 만들기</a></div>';
      }

      if (archived.length) {
        html += '<div class="section"><div class="section-head"><h2>보관함</h2><span class="sub">' + archived.length + '개</span></div>' +
          '<div class="trip-grid">' + archived.map(tripCard).join('') + '</div></div>';
      }
    }

    html += '<div class="dev-note">투포 여행 가계부 v1.10.3 · ' + (window.Sync && Sync.restoredInfo && Sync.restoredInfo() ? '동기화 꺼짐(복원됨)' : window.Sync && Sync.state.enabled ? '가족 코드 동기화 켜짐' : '이 기기에만 저장됩니다') + '</div>';

    return {
      title: '투포 여행 가계부',
      sub: bs.text,
      brand: true,
      tab: 'home',
      html: html,
      actions: '<a class="icon-btn" href="#/travels" aria-label="여행 목록">' + UI.icon('suitcase') + '</a>',
      mount: function (el) {
        bindHeroLink(el);
        const chip = el.querySelector('#sync-chip');
        if (!chip || !window.Sync) return;
        chip.onclick = async () => {
          if (!Sync.state.enabled) { UI.go('#/sync'); return; }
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

  /**
   * 대표 여행 히어로 카드 — 박스 어디를 눌러도 그 여행으로 들어간다(v1.9.10).
   * 내부의 「지출 등록」·「통계」 링크는 자기 주소로 가야 하므로 건드리지 않고,
   * 키보드는 카드에 포커스가 있을 때 Enter·Space로 연다(안쪽 링크의 키 입력도 그대로).
   */
  function bindHeroLink(el) {
    const hero = el.querySelector('.hero.hero-link');
    if (!hero) return;
    const href = hero.getAttribute('data-href');
    if (!href) return;
    const open = function (e) {
      if (e) e.preventDefault();
      UI.go(href);
    };
    hero.addEventListener('click', function (e) {
      if (e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (e.target && e.target.closest && e.target.closest('a, button')) return;
      open(e);
    });
    hero.addEventListener('keydown', function (e) {
      if (e.target !== hero) return;
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') open(e);
    });
  }

  /* ---------------- 여행 기간 · 커버 사진 (v1.8.0) ---------------- */

  /** '2.13 (토) – 2.17 (수) · 3박 4일' 아래 줄 */
  function rangeSubText(start, end) {
    if (!U.parseISODate(start) || !U.parseISODate(end)) return '시작일과 종료일을 골라 주세요';
    const days = U.daysInclusive(start, end);
    if (end < start) return '종료일이 시작일보다 빠릅니다';
    return (days - 1) + '박 ' + days + '일 · 탭해서 기간 고르기';
  }

  function coverPickHtml(t) {
    const url = (t && t.coverImage) || '';
    return '<div class="cover-pick' + (url ? ' has' : '') + '" id="tf-cover"' + (url ? ' data-cover="' + U.esc(url) + '"' : '') + '>' +
      '<div class="cp-thumb"></div>' +
      '<div class="cp-body"><div class="cp-title" id="tf-cover-title">' + (url ? '커버 사진 사용 중' : '사진 없음') + '</div>' +
      '<div class="cp-sub" id="tf-cover-sub">' + (url ? coverSizeText(url) : '고르면 1200px로 자동 줄여 저장합니다') + '</div></div>' +
      '<div class="cp-actions">' +
      '<button type="button" class="cp-btn" id="tf-cover-pick">' + (url ? '바꾸기' : '사진 선택') + '</button>' +
      (url ? '<button type="button" class="cp-btn del" id="tf-cover-del">삭제</button>' : '') +
      '</div></div>' +
      '<input class="file-hidden" id="tf-cover-file" type="file" accept="image/*" aria-label="여행 커버 사진 선택">';
  }

  function coverFmtLabel(url) {
    const m = /^data:image\/([a-z0-9.+-]+)/i.exec(String(url || ''));
    const kind = m ? m[1].toLowerCase() : '';
    if (kind === 'webp') return 'WebP';
    if (kind === 'jpeg' || kind === 'jpg') return 'JPEG';
    if (kind) return kind.toUpperCase();
    return '사진';
  }

  function coverSizeText(url) {
    const bytes = Math.round(String(url).length * 0.75);
    return coverFmtLabel(url) + ' · 약 ' + Math.max(1, Math.round(bytes / 1024)) + 'KB · 1200px 이내';
  }

  /** 사진 → 캔버스 리사이즈(긴 변 1200px 이내·단계별 축소) + WebP(미지원 시 JPEG) 압축 → Data URL */
  const COVER_MAX = 1200;
  const COVER_QUALITY = 0.88;
  const COVER_MAX_BYTES = 260 * 1024;

  /* 캔버스 WebP 인코딩 지원 여부 — iOS 구버전처럼 WebP를 못 쓰면 PNG로 떨어지므로 JPEG로 대체한다 */
  const COVER_WEBP = (function () {
    try {
      const c = document.createElement('canvas');
      c.width = 2;
      c.height = 2;
      return c.toDataURL('image/webp', 0.8).indexOf('data:image/webp') === 0;
    } catch (e) { return false; }
  })();
  const COVER_TYPE = COVER_WEBP ? 'image/webp' : 'image/jpeg';

  /** 한 단계 그리기 — 매 단계 고품질 스무딩으로 축소해 고대비 선·글자의 계단 현상을 줄인다 */
  function coverDraw(src, sw, sh, dw, dh) {
    const canvas = document.createElement('canvas');
    canvas.width = dw;
    canvas.height = dh;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, dw, dh);
    ctx.drawImage(src, 0, 0, sw, sh, 0, 0, dw, dh);
    return canvas;
  }

  /** 캔버스 → Data URL (WebP 우선, 260KB를 넘으면 품질을 낮춰 다시 인코딩) */
  function encodeCover(canvas) {
    let fmt = COVER_TYPE;
    let q = COVER_QUALITY;
    let data = canvas.toDataURL(fmt, q);
    if (fmt === 'image/webp' && data.indexOf('data:image/webp') !== 0) {
      fmt = 'image/jpeg';
      data = canvas.toDataURL(fmt, q);
    }
    let guard = 0;
    while (data.length * 0.75 > COVER_MAX_BYTES && guard < 5) {
      guard++;
      q = Math.max(0.6, q - 0.07);
      data = canvas.toDataURL(fmt, q);
    }
    return { data: data, fmt: fmt, quality: q };
  }

  function compressCover(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type || '')) {
        reject(new Error('이미지 파일을 선택해 주세요.'));
        return;
      }
      const url = URL.createObjectURL(file);
      const img = new Image();
      const fail = function (msg) {
        URL.revokeObjectURL(url);
        reject(new Error(msg));
      };
      img.onload = function () {
        try {
          const nw = img.naturalWidth || img.width;
          const nh = img.naturalHeight || img.height;
          if (!nw || !nh) throw new Error('사진 크기를 읽지 못했어요.');
          // 원본이 1200px 이하면 확대하지 않는다
          const scale = Math.min(1, COVER_MAX / Math.max(nw, nh));
          let w = Math.max(1, Math.round(nw * scale));
          let h = Math.max(1, Math.round(nh * scale));

          // 단계별 축소: 목표의 2배보다 큰 동안 절반씩 줄여 마지막 한 번만 목표 크기로 그린다
          let src = img;
          let srcW = nw;
          let srcH = nh;
          while (srcW > w * 2 && srcH > h * 2) {
            const stepW = Math.max(w, Math.round(srcW / 2));
            const stepH = Math.max(h, Math.round(srcH / 2));
            src = coverDraw(src, srcW, srcH, stepW, stepH);
            srcW = stepW;
            srcH = stepH;
          }
          let canvas = coverDraw(src, srcW, srcH, w, h);
          let out = encodeCover(canvas);

          // 극단적으로 무거운 사진만: 260KB를 넘으면 조금씩 더 줄여 용량 상한을 지킨다
          let guard = 0;
          while (out.data.length * 0.75 > COVER_MAX_BYTES && guard < 2 && Math.max(canvas.width, canvas.height) > 600) {
            guard++;
            w = Math.max(1, Math.round(canvas.width * 0.8));
            h = Math.max(1, Math.round(canvas.height * 0.8));
            canvas = coverDraw(canvas, canvas.width, canvas.height, w, h);
            out = encodeCover(canvas);
          }

          URL.revokeObjectURL(url);
          resolve({
            dataUrl: out.data,
            format: out.fmt === 'image/webp' ? 'WebP' : 'JPEG',
            quality: out.quality,
            width: canvas.width,
            height: canvas.height,
            bytes: Math.round(out.data.length * 0.75)
          });
        } catch (err) {
          fail(err.message || '사진을 줄이지 못했어요.');
        }
      };
      img.onerror = function () { fail('사진을 읽지 못했어요. 다른 사진으로 해 보세요.'); };
      img.src = url;
    });
  }

  /** 월간 기간 달력 — 첫 탭 = 시작일, 두 탭 = 종료일(앞 날짜를 탭하면 순서 자동 스왑) */
  const WEEK_KO = ['일', '월', '화', '수', '목', '금', '토'];

  function bindRangePicker(el) {
    const startEl = el.querySelector('#tf-start');
    const endEl = el.querySelector('#tf-end');
    const btn = el.querySelector('#tf-range-btn');
    const panel = el.querySelector('#tf-cal');
    const mainEl = el.querySelector('#tf-range-main');
    const subEl = el.querySelector('#tf-range-sub');
    if (!startEl || !endEl || !btn || !panel) return;

    const view = { y: 0, m: 0 };
    const sel = { anchor: '', hover: '' };

    const dayIso = (y, m, d) => y + '-' + U.pad2(m + 1) + '-' + U.pad2(d);

    function syncSummary() {
      if (sel.anchor) {
        if (mainEl) mainEl.textContent = U.fmtDateShort(sel.anchor) + ' – 종료일 선택';
        if (subEl) subEl.textContent = '달력에서 종료일을 탭하세요';
        return;
      }
      if (mainEl) mainEl.textContent = (startEl.value && endEl.value)
        ? U.fmtDateShort(startEl.value) + ' – ' + U.fmtDateShort(endEl.value)
        : '기간을 선택해 주세요';
      if (subEl) subEl.textContent = rangeSubText(startEl.value, endEl.value);
    }

    function viewFrom(iso) {
      const d = U.parseISODate(iso) || new Date();
      view.y = d.getFullYear();
      view.m = d.getMonth();
    }

    function shift(months) {
      const d = new Date(view.y, view.m + months, 1);
      view.y = d.getFullYear();
      view.m = d.getMonth();
      paint();
    }

    function rangeNow() {
      if (sel.anchor) {
        const b = sel.hover || sel.anchor;
        return sel.anchor < b ? [sel.anchor, b, true] : [b, sel.anchor, true];
      }
      const a = startEl.value;
      const b = endEl.value && endEl.value >= a ? endEl.value : a;
      return a ? [a, b, false] : ['', '', false];
    }

    function paint() {
      const y = view.y;
      const m = view.m;
      const firstDow = new Date(y, m, 1).getDay();
      const daysInMonth = new Date(y, m + 1, 0).getDate();
      const prevDays = new Date(y, m, 0).getDate();
      const today = U.todayISO();
      const span = rangeNow();
      const lo = span[0];
      const hi = span[1];
      const preview = span[2];

      const years = [];
      const baseY = new Date().getFullYear();
      for (let yy = baseY - 3; yy <= baseY + 5; yy++) years.push(yy);
      if (years.indexOf(y) < 0) { years.push(y); years.sort((a, b) => a - b); }

      let cells = '';
      for (let i = 0; i < firstDow; i++) {
        const d = prevDays - firstDow + 1 + i;
        cells += '<button type="button" class="rc-day out" tabindex="-1" data-d="' + dayIso(y, m - 1, d) + '"><span class="n">' + d + '</span></button>';
      }
      for (let d = 1; d <= daysInMonth; d++) {
        const iso = dayIso(y, m, d);
        const dow = (firstDow + d - 1) % 7;
        const cls = ['rc-day'];
        if (dow === 0) cls.push('sun');
        if (dow === 6) cls.push('sat');
        if (iso === today) cls.push('today');
        if (lo && iso >= lo && iso <= hi) cls.push('band');
        if (preview) cls.push('preview');
        if (lo && iso === lo) cls.push('at-start');
        if (hi && iso === hi) cls.push('at-end');
        if ((lo && iso === lo) || (hi && iso === hi)) cls.push('edge');
        if (sel.anchor && iso === sel.anchor) cls.push('pending');
        cells += '<button type="button" class="' + cls.join(' ') + '" data-d="' + iso + '"' +
          ' aria-label="' + U.fmtDateLong(iso) + '"><span class="n">' + d + '</span></button>';
      }
      const tail = (7 - ((firstDow + daysInMonth) % 7)) % 7;
      for (let d = 1; d <= tail; d++) {
        cells += '<button type="button" class="rc-day out" tabindex="-1" data-d="' + dayIso(y, m + 1, d) + '"><span class="n">' + d + '</span></button>';
      }

      const hint = sel.anchor ? '이제 종료일을 탭하세요' : '시작일을 탭하세요';
      syncSummary();

      panel.innerHTML =
        '<div class="rc-head">' +
        '<button type="button" class="rc-nav" data-nav="-1" aria-label="이전 달">' + UI.icon('back') + '</button>' +
        '<div class="rc-title">' +
        '<select id="tf-cal-y" aria-label="연도">' + years.map((yy) => '<option value="' + yy + '"' + (yy === y ? ' selected' : '') + '>' + yy + '년</option>').join('') + '</select>' +
        '<select id="tf-cal-m" aria-label="월">' + Array.from({ length: 12 }, (_, i) => i).map((mm) => '<option value="' + mm + '"' + (mm === m ? ' selected' : '') + '>' + (mm + 1) + '월</option>').join('') + '</select>' +
        '</div>' +
        '<button type="button" class="rc-nav next" data-nav="1" aria-label="다음 달">' + UI.icon('back') + '</button>' +
        '</div>' +
        '<div class="rc-grid">' + WEEK_KO.map((w, i) => '<div class="rc-dow' + (i === 0 ? ' sun' : '') + '">' + w + '</div>').join('') + cells + '</div>' +
        '<div class="rc-foot"><span class="rc-hint" id="tf-cal-hint">' + hint + '</span>' +
        '<span class="rc-tools"><button type="button" id="tf-cal-today">오늘</button>' +
        '<button type="button" id="tf-cal-close">닫기</button></span></div>';
    }

    function open() {
      viewFrom(startEl.value || U.todayISO());
      sel.anchor = '';
      sel.hover = '';
      panel.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      paint();
    }

    function close() {
      panel.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      sel.anchor = '';
      sel.hover = '';
      syncSummary();
    }

    function pick(iso) {
      if (!U.parseISODate(iso)) return;
      const d = U.parseISODate(iso);
      if (d.getFullYear() !== view.y || d.getMonth() !== view.m) viewFrom(iso);
      if (!sel.anchor) {
        sel.anchor = iso;
        sel.hover = '';
        paint();
        return;
      }
      let a = sel.anchor;
      let b = iso;
      if (b < a) { const tmp = a; a = b; b = tmp; }
      startEl.value = a;
      endEl.value = b;
      sel.anchor = '';
      sel.hover = '';
      syncSummary();
      paint();
      window.setTimeout(function () { if (!sel.anchor && !panel.hidden) close(); }, 240);
    }

    btn.addEventListener('click', function () {
      if (panel.hidden) open();
      else close();
    });

    panel.addEventListener('click', function (e) {
      const nav = e.target.closest('[data-nav]');
      if (nav) { shift(Number(nav.getAttribute('data-nav'))); return; }
      if (e.target.closest('#tf-cal-today')) {
        viewFrom(U.todayISO());
        sel.anchor = '';
        sel.hover = '';
        paint();
        return;
      }
      if (e.target.closest('#tf-cal-close')) { close(); return; }
      const day = e.target.closest('[data-d]');
      if (day) pick(day.getAttribute('data-d'));
    });

    panel.addEventListener('mouseover', function (e) {
      if (!sel.anchor) return;
      const day = e.target.closest('[data-d]');
      if (!day) return;
      const iso = day.getAttribute('data-d');
      if (iso !== sel.hover) { sel.hover = iso; paint(); }
    });

    panel.addEventListener('change', function (e) {
      if (e.target.id === 'tf-cal-y') { view.y = Number(e.target.value); paint(); }
      if (e.target.id === 'tf-cal-m') { view.m = Number(e.target.value); paint(); }
    });

    ['change', 'input'].forEach(function (ev) {
      startEl.addEventListener(ev, syncSummary);
      endEl.addEventListener(ev, syncSummary);
    });

    syncSummary();
  }

  /** 커버 사진 선택 · 삭제 — 고른 사진을 압축해 폼에 보관한다 */
  function bindCover(el) {
    const wrap = el.querySelector('#tf-cover');
    const fileEl = el.querySelector('#tf-cover-file');
    if (!wrap || !fileEl) return function () { return undefined; };
    let current = wrap.getAttribute('data-cover') || null;

    function paint() {
      const thumb = wrap.querySelector('.cp-thumb');
      const title = wrap.querySelector('#tf-cover-title');
      const sub = wrap.querySelector('#tf-cover-sub');
      const pick = wrap.querySelector('#tf-cover-pick');
      let del = wrap.querySelector('#tf-cover-del');
      wrap.classList.toggle('has', !!current);
      if (current) wrap.setAttribute('data-cover', current);
      else wrap.removeAttribute('data-cover');
      if (current) thumb.innerHTML = '<img src="' + U.esc(current) + '" alt="여행 커버 사진 미리보기">';
      else thumb.innerHTML = UI.icon('cat-map');
      title.textContent = current ? '커버 사진 사용 중' : '사진 없음';
      sub.textContent = current ? coverSizeText(current) : '고르면 1200px로 자동 줄여 저장합니다';
      if (pick) pick.textContent = current ? '바꾸기' : '사진 선택';
      if (current && !del) {
        del = document.createElement('button');
        del.type = 'button';
        del.className = 'cp-btn del';
        del.id = 'tf-cover-del';
        del.textContent = '삭제';
        pick.parentNode.appendChild(del);
        del.onclick = remove;
      } else if (!current && del) {
        del.remove();
      }
    }

    function remove() {
      current = null;
      fileEl.value = '';
      paint();
      UI.toast('커버 사진을 지웠어요. 저장하면 적용됩니다.', 'ok');
    }

    const pickBtn = wrap.querySelector('#tf-cover-pick');
    if (pickBtn) pickBtn.onclick = function () { fileEl.click(); };
    const delBtn = wrap.querySelector('#tf-cover-del');
    if (delBtn) delBtn.onclick = remove;

    paint();

    fileEl.addEventListener('change', async function () {
      const file = fileEl.files && fileEl.files[0];
      if (!file) return;
      try {
        const out = await compressCover(file);
        current = out.dataUrl;
        paint();
        UI.toast('사진을 ' + out.width + '×' + out.height + ' · ' + out.format + ' ' + Math.max(1, Math.round(out.bytes / 1024)) + 'KB로 담았어요.', 'ok');
      } catch (err) {
        fileEl.value = '';
        UI.toast(err.message, 'err');
      }
    });

    return function () { return current || null; };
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
    return '<form id="travel-form" autocomplete="off" novalidate>' +
      '<div class="card pad">' +
      '<div class="form-section"><label class="form-label" for="tf-name">여행명 <span class="req">필수</span></label>' +
      '<input class="input" id="tf-name" type="text" placeholder="예: 2026 오사카 · 교토" value="' + U.esc(t ? t.name : '') + '" required maxlength="40"></div>' +
      '<div class="form-section"><label class="form-label" for="tf-country">국가 <span class="opt">선택</span></label>' +
      '<input class="input" id="tf-country" type="text" placeholder="예: 일본" value="' + U.esc(t ? t.country : '') + '" maxlength="30"></div>' +
      '<div class="form-section"><label class="form-label">여행 기간 <span class="req">필수</span></label>' +
      '<button type="button" class="range-btn" id="tf-range-btn" aria-expanded="false" aria-controls="tf-cal">' +
      '<span class="rb-ico">' + UI.icon('calendar') + '</span>' +
      '<span class="rb-body"><span class="rb-main" id="tf-range-main">' + U.fmtDateShort(start) + ' – ' + U.fmtDateShort(end) + '</span>' +
      '<span class="rb-sub" id="tf-range-sub">' + rangeSubText(start, end) + '</span></span>' +
      '<span class="rb-chev">' + UI.icon('down') + '</span></button>' +
      '<div class="range-cal" id="tf-cal" hidden></div>' +
      '<div class="field-row mt10"><div><div class="help" style="margin:0 0 5px">시작일</div><input class="input" id="tf-start" type="date" value="' + U.esc(start) + '" required></div>' +
      '<div><div class="help" style="margin:0 0 5px">종료일</div><input class="input" id="tf-end" type="date" value="' + U.esc(end) + '" required></div></div>' +
      '<div class="help">달력에서 시작일 → 종료일을 차례로 탭하면 기간이 한 번에 채워집니다(직접 입력도 가능). 시작일 전에 쓴 지출은 <b>여행 전 지출</b>로 모입니다.</div></div>' +
      '<div class="form-section"><label class="form-label">여행 커버 사진 <span class="opt">선택</span></label>' +
      coverPickHtml(t) + '</div>' +
      '<div class="form-section"><label class="form-label" for="tf-fx-currency">기준 환율 <span class="opt">선택</span></label>' +
      '<select class="select" id="tf-fx-currency" aria-label="기준 통화">' + fxOptions + '</select>' +
      '<div class="fx-line">' +
      '<span class="fx-eq" id="tf-fx-eq">' + fxUnit + ' ' + U.esc(fxCur) + ' =</span>' +
      '<input class="input" id="tf-fx-rate" type="text" inputmode="decimal" placeholder="예: 950" value="' + U.esc(fxRate) + '" aria-label="기준 환율 원화 금액">' +
      '<span class="fx-krw">원</span>' +
      '</div>' +
      '<div class="fx-actions">' +
      '<button type="button" class="btn sm soft" id="tf-fx-fetch"' + (fxCur === 'KRW' ? ' disabled' : '') + '>' + UI.icon('sync', 'i') + ' 최신 환율 불러오기</button>' +
      '<span class="fx-note" id="tf-fx-note" role="status" aria-live="polite">' + (fxCur === 'KRW' ? '원화(KRW)는 기준 환율이 필요 없어요.' : '') + '</span>' +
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
    const fxBtn = el.querySelector('#tf-fx-fetch');
    const fxNote = el.querySelector('#tf-fx-note');
    bindRangePicker(el);
    const coverOf = bindCover(el);

    /** 통화에 맞춰 기준 환율 안내·불러오기 버튼 상태를 맞춘다(원화는 환율이 필요 없다) */
    function paintFxUi() {
      const code = fxCurEl ? fxCurEl.value : '';
      if (fxEq) fxEq.textContent = U.fxUnitOf(code) + ' ' + code + ' =';
      if (fxBtn) fxBtn.disabled = !code || code === 'KRW';
      if (fxNote && code === 'KRW') { fxNote.className = 'fx-note'; fxNote.textContent = '원화(KRW)는 기준 환율이 필요 없어요.'; }
    }

    if (fxCurEl && fxEq) {
      fxCurEl.addEventListener('change', () => {
        if (fxRateEl) fxRateEl.value = '';
        if (fxNote) { fxNote.className = 'fx-note'; fxNote.textContent = ''; }
        paintFxUi();
      });
    }

    if (fxBtn && fxRateEl) {
      const idleLabel = fxBtn.innerHTML;
      fxBtn.addEventListener('click', async () => {
        const code = fxCurEl ? fxCurEl.value : '';
        if (!code || code === 'KRW') return;
        const unit = U.fxUnitOf(code);
        // v1.10.3 — 불러오는 동안 로딩 스피너 + 중복 클릭 방지, 성공하면 버튼에 체크
        const h = UI.busy(fxBtn, { label: '불러오는 중…' });
        if (!h) return;
        if (fxNote) { fxNote.className = 'fx-note'; fxNote.textContent = '최신 환율을 확인하고 있어요…'; }
        try {
          const r = await U.fetchKrwRate(code);
          const amount = U.fxKrwForUnit(r.perUnit, unit);
          if (amount === null) throw new Error('환율을 읽지 못했어요. 직접 입력해 주세요.');
          fxRateEl.value = U.fmtNumber(amount, Number.isInteger(amount) ? 0 : 2);
          if (fxNote) {
            fxNote.className = 'fx-note ok';
            fxNote.textContent = (r.date ? r.date + ' 기준 · ' : '') + unit + ' ' + code + ' = ' +
              U.fmtKrw(amount) + ' · 필요하면 직접 고쳐도 돼요.';
          }
          h.stop();
          UI.doneFlash(fxBtn);
          UI.toast('최신 환율을 채웠어요.', 'ok');
        } catch (err) {
          h.fail();
          if (fxNote) {
            fxNote.className = 'fx-note err';
            fxNote.textContent = (err && err.message ? err.message : '환율을 불러오지 못했어요. 직접 입력해 주세요.');
          }
        } finally {
          // 완료 체크(1.5초) 뒤에는 원래 라벨로 돌아가고, 버튼 상태는 통화에 맞춰 다시 맞춘다.
          setTimeout(paintFxUi, 1600);
          if (fxBtn.innerHTML === idleLabel) paintFxUi();
        }
      });
    }
    paintFxUi();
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
        fxUnit: fxCurrency ? U.fxUnitOf(fxCurrency) : null,
        coverImage: coverOf()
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
        if (cancel) cancel.onclick = () => UI.go('#/home', { replace: true, restore: true });
        form.onsubmit = async (e) => {
          e.preventDefault();
          const v = collect();
          const fx = fxFromForm(v);
          // v1.10.3 — 빠진 항목은 그 칸을 흔들어 알리고 포커스를 옮긴다.
          if (!v.name) { UI.invalid(el.querySelector('#tf-name'), '여행명을 입력해 주세요.'); return; }
          if (!v.startDate || !v.endDate) { UI.invalid(el.querySelector(!v.startDate ? '#tf-start' : '#tf-end'), '여행 기간을 입력해 주세요.'); return; }
          if (v.endDate < v.startDate) { UI.invalid(el.querySelector('#tf-end'), '종료일이 시작일보다 빠릅니다.'); return; }
          if (fx.error) { UI.invalid(el.querySelector('#tf-fx-rate'), fx.error); return; }
          const h = UI.busy(form.querySelector('.save'), { label: '만드는 중…' });
          if (!h) return;
          try {
            const t = await Store.createTravel({
              name: v.name, country: v.country, startDate: v.startDate, endDate: v.endDate,
              fxCurrency: fx.fxRate === null ? null : v.fxCurrency, fxRate: fx.fxRate, fxUnit: v.fxUnit,
              coverImage: v.coverImage || null
            });
            UI.toast('여행을 만들었어요.', 'ok');
            UI.go('#/travel/' + t.id, { replace: true });
          } catch (err) { h.fail(); UI.toast(err.message, 'err'); }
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
        el.querySelector('[data-act="cancel"]').onclick = () => UI.go('#/travel/' + t.id, { replace: true, restore: true });
        form.onsubmit = async (e) => {
          e.preventDefault();
          const v = collect();
          const fx = fxFromForm(v);
          if (!v.name) { UI.invalid(el.querySelector('#tf-name'), '여행명을 입력해 주세요.'); return; }
          if (!v.startDate || !v.endDate) { UI.invalid(el.querySelector(!v.startDate ? '#tf-start' : '#tf-end'), '여행 기간을 입력해 주세요.'); return; }
          if (v.endDate < v.startDate) { UI.invalid(el.querySelector('#tf-end'), '종료일이 시작일보다 빠릅니다.'); return; }
          if (fx.error) { UI.invalid(el.querySelector('#tf-fx-rate'), fx.error); return; }
          const h = UI.busy(form.querySelector('.save'), { label: '저장 중…' });
          if (!h) return;
          try {
            await Store.updateTravel(t.id, {
              name: v.name, country: v.country, startDate: v.startDate, endDate: v.endDate,
              fxCurrency: fx.fxRate === null ? null : v.fxCurrency, fxRate: fx.fxRate, fxUnit: v.fxUnit,
              coverImage: v.coverImage || null
            });
            UI.toast('저장했어요.', 'ok');
            UI.go('#/travel/' + t.id, { replace: true, restore: true });
          } catch (err) { h.fail(); UI.toast(err.message, 'err'); }
        };
      }
    };
  });
})();
