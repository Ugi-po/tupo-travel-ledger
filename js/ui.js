/* 투포 여행 가계부 — 공통 UI (테마, 앱바, 탭바·사이드바, 라우터, 시트, 토스트, 차트) */
(function (global) {
  'use strict';

  const routes = [];
  let currentView = null;
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  /* ---------------- 테마 ---------------- */
  const THEME_META = { light: '#FAF2DF', dark: '#141517' };

  function themePref() {
    const v = (global.Store && Store.state && Store.state.loaded) ? Store.setting('theme', 'system') : 'system';
    return (v === 'light' || v === 'dark') ? v : 'system';
  }

  function resolvedTheme(pref) {
    if (pref === 'light' || pref === 'dark') return pref;
    return (mq && mq.matches) ? 'dark' : 'light';
  }

  function applyTheme() {
    const theme = resolvedTheme(themePref());
    const root = document.documentElement;
    if (root.getAttribute('data-theme') !== theme) root.setAttribute('data-theme', theme);
    root.style.colorScheme = theme;
    const meta = document.getElementById('meta-theme');
    if (meta) meta.setAttribute('content', THEME_META[theme]);
    return theme;
  }

  async function setTheme(pref) {
    const next = (pref === 'light' || pref === 'dark') ? pref : 'system';
    await Store.saveSettings({ theme: next });
    applyTheme();
    render();
  }

  if (mq) {
    const onChange = () => {
      if (themePref() !== 'system') return;
      applyTheme();
      if (Store.state && Store.state.loaded) render();
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  const PALETTE_LIGHT = ['#1C1D1F', '#E0A63C', '#C4703F', '#6F804F', '#5C7A94', '#8C6A9A', '#B5545A', '#A98545', '#7E8A6B', '#4E7C74', '#C08C7A', '#6B6E8C', '#8A7F6A'];
  const PALETTE_DARK = ['#EFE6D2', '#EFC06A', '#E39367', '#A9BE82', '#93B7D4', '#C3A6D6', '#E19096', '#D9BC7A', '#AFC2A0', '#8FC9BE', '#E0AE9C', '#A8ADCF', '#C6BBA6'];

  function isDark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }
  function palette(i) {
    const list = isDark() ? PALETTE_DARK : PALETTE_LIGHT;
    return list[i % list.length];
  }

  /* ---------------- 아이콘 ---------------- */
  function icon(name, cls) {
    return '<svg class="' + (cls || '') + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }

  function catIcon(name, cls) {
    const st = U.catStyle(name);
    return '<span class="cat-ico ' + (cls || '') + '" style="--tint:' + st.tint + ';--tint-d:' + st.tintDark + ';--cat-ink:' + st.ink + ';--cat-ink-d:' + st.inkDark + '" aria-hidden="true">' +
      '<svg><use href="#i-' + st.icon + '"></use></svg></span>';
  }

  /** 한 줄 안에 쓰는 작은 카테고리 라인 아이콘 — 기본은 주변 글자색(currentColor), 색을 주면 그 색으로 */
  function catGlyph(name, cls, color) {
    const st = U.catStyle(name);
    return '<svg class="cat-glyph ' + (cls || '') + '"' + (color ? ' style="color:' + color + '"' : '') + ' aria-hidden="true"><use href="#i-' + st.icon + '"></use></svg>';
  }

  /* ---------------- 라우터 ---------------- */
  function route(pattern, handler) {
    routes.push({ parts: pattern.split('/').filter(Boolean), handler: handler, pattern: pattern });
  }

  function matchRoute(path) {
    const segs = path.split('/').filter(Boolean);
    for (let i = 0; i < routes.length; i++) {
      const r = routes[i];
      if (r.parts.length !== segs.length) continue;
      const params = {};
      let ok = true;
      for (let k = 0; k < r.parts.length; k++) {
        const p = r.parts[k];
        if (p[0] === ':') params[p.slice(1)] = decodeURIComponent(segs[k]);
        else if (p !== segs[k]) { ok = false; break; }
      }
      if (ok) return { handler: r.handler, params: params };
    }
    return null;
  }

  /**
   * 화면 이동. opts.restore=true 이면 "이전 화면으로 돌아가기"(뒤로·저장/취소/삭제 후 복귀)로 보고
   * 그 화면에 기억해 둔 스크롤 위치를 되살린다. opts.replace=true 이면 히스토리에 새 칸을 만들지 않고
   * 현재 칸을 바꾼다(저장 후 수정 화면이 히스토리에 남지 않도록).
   */
  function go(hash, opts) {
    if (!hash) return;
    // 화면을 옮길 때는 열려 있던 시트·모달을 먼저 닫는다(뒤에 남아 있지 않도록).
    closeOverlay();
    opts = opts || {};
    if (location.hash === hash) {
      navIntent = opts.restore ? 'restore' : '';
      UI.render();
      return;
    }
    navIntent = opts.restore ? 'restore' : 'forward';
    if (opts.replace) {
      try {
        history.replaceState(null, '', hash);
      } catch (e) {
        location.hash = hash;
        return;
      }
      // replaceState는 hashchange를 일으키지 않으므로 직접 그린다.
      UI.render();
      return;
    }
    location.hash = hash;
  }

  /* ---------------- 토스트 / 오버레이 ---------------- */
  function toast(message, type) {
    const wrap = document.getElementById('toast-wrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity .25s ease, transform .25s ease';
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
    }, type === 'err' ? 3800 : 2400);
  }

  function closeOverlay() {
    const root = document.getElementById('overlay-root');
    if (root) root.innerHTML = '';
  }

  function overlay(innerHtml, onMount) {
    const root = document.getElementById('overlay-root');
    root.innerHTML = '<div class="overlay" id="overlay"><div class="sheet" role="dialog" aria-modal="true">' + innerHtml + '</div></div>';
    const ov = root.querySelector('.overlay');
    ov.addEventListener('click', (e) => {
      if (e.target === ov) { closeOverlay(); return; }
      // 시트 안의 화면 이동 링크는 시트를 먼저 닫고 이동한다.
      const link = e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (link) closeOverlay();
    });
    if (onMount) onMount(root.querySelector('.sheet'));
    return { root: root.querySelector('.sheet'), close: closeOverlay };
  }

  function confirmDialog(opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const body =
        '<div class="grip"></div>' +
        '<h3>' + U.esc(opts.title || '확인') + '</h3>' +
        (opts.message ? '<div class="sheet-sub">' + opts.message + '</div>' : '') +
        '<div class="sheet-actions">' +
        '<button class="btn ghost" data-x="cancel">' + U.esc(opts.cancelText || '취소') + '</button>' +
        '<button class="btn ' + (opts.danger ? 'danger' : 'primary') + '" data-x="ok">' + U.esc(opts.confirmText || '확인') + '</button>' +
        '</div>';
      const { root } = overlay(body);
      root.querySelector('[data-x="cancel"]').onclick = () => { closeOverlay(); resolve(false); };
      root.querySelector('[data-x="ok"]').onclick = () => { closeOverlay(); resolve(true); };
    });
  }

  function alertDialog(opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const body =
        '<div class="grip"></div>' +
        '<h3>' + U.esc(opts.title || '안내') + '</h3>' +
        '<div class="sheet-sub">' + (opts.message || '') + '</div>' +
        '<div class="sheet-actions"><button class="btn primary" data-x="ok">확인</button></div>';
      const { root } = overlay(body);
      root.querySelector('[data-x="ok"]').onclick = () => { closeOverlay(); resolve(true); };
    });
  }

  /** 입력 한 개를 받는 시트 */
  function promptSheet(opts) {
    return new Promise((resolve) => {
      const body =
        '<div class="grip"></div>' +
        '<h3>' + U.esc(opts.title || '입력') + '</h3>' +
        (opts.sub ? '<div class="sheet-sub">' + opts.sub + '</div>' : '') +
        '<label class="form-label">' + U.esc(opts.label || '') + '</label>' +
        '<input class="input" id="prompt-input" type="' + (opts.type || 'text') + '" value="' + U.esc(opts.value || '') + '" placeholder="' + U.esc(opts.placeholder || '') + '" ' + (opts.inputmode ? 'inputmode="' + opts.inputmode + '"' : '') + '>' +
        (opts.help ? '<div class="help">' + opts.help + '</div>' : '') +
        '<div class="sheet-actions">' +
        '<button class="btn ghost" data-x="cancel">취소</button>' +
        '<button class="btn primary" data-x="ok">' + U.esc(opts.confirmText || '저장') + '</button>' +
        '</div>';
      const { root } = overlay(body);
      const input = root.querySelector('#prompt-input');
      setTimeout(() => input.focus(), 60);
      const done = (val) => { closeOverlay(); resolve(val); };
      root.querySelector('[data-x="cancel"]').onclick = () => done(null);
      root.querySelector('[data-x="ok"]').onclick = () => done(input.value.trim());
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(input.value.trim()); });
    });
  }

  /** 여러 입력을 받는 시트: fields=[{key,label,type,value,placeholder,options,required,help,inputmode,wide}] */
  function formSheet(opts) {
    return new Promise((resolve) => {
      const fields = opts.fields || [];
      let html = '<div class="grip"></div><h3>' + U.esc(opts.title || '입력') + '</h3>' +
        (opts.sub ? '<div class="sheet-sub">' + opts.sub + '</div>' : '');
      fields.forEach((f) => {
        html += '<div class="field' + (f.wide ? ' wide' : '') + '"><label class="form-label">' + U.esc(f.label) + (f.required ? ' <span class="req">필수</span>' : '') + '</label>';
        if (f.kind === 'select') {
          html += '<select class="select" data-f="' + f.key + '">' + (f.options || []).map((o) => {
            const val = typeof o === 'string' ? o : o.value;
            const lab = typeof o === 'string' ? o : o.label;
            return '<option value="' + U.esc(val) + '"' + (String(f.value) === String(val) ? ' selected' : '') + '>' + U.esc(lab) + '</option>';
          }).join('') + '</select>';
        } else {
          html += '<input class="input" data-f="' + f.key + '" type="' + (f.type || 'text') + '" value="' + U.esc(f.value || '') + '" placeholder="' + U.esc(f.placeholder || '') + '"' + (f.inputmode ? ' inputmode="' + f.inputmode + '"' : '') + '>';
        }
        if (f.help) html += '<div class="help">' + f.help + '</div>';
        html += '</div>';
      });
      if (opts.note) html += '<div class="info-box mt16"><span class="ii">' + icon('alert') + '</span><div>' + opts.note + '</div></div>';
      html += '<div class="sheet-actions"><button class="btn ghost" data-x="cancel">취소</button>' +
        '<button class="btn ' + (opts.danger ? 'danger' : 'primary') + '" data-x="ok">' + U.esc(opts.confirmText || '저장') + '</button></div>';

      const { root } = overlay(html);
      const first = root.querySelector('input,select');
      if (first) setTimeout(() => first.focus(), 60);
      root.querySelector('[data-x="cancel"]').onclick = () => { closeOverlay(); resolve(null); };
      root.querySelector('[data-x="ok"]').onclick = async () => {
        const values = {};
        root.querySelectorAll('[data-f]').forEach((el) => { values[el.getAttribute('data-f')] = el.value.trim(); });
        try {
          if (opts.onSubmit) {
            const out = await opts.onSubmit(values, root);
            if (out === false) return;
          }
          closeOverlay();
          resolve(values);
        } catch (e) {
          toast(e.message || String(e), 'err');
        }
      };
    });
  }

  /* ---------------- 캐릭터 ---------------- */
  /** 캐릭터 이미지 — couple | bigpo | sopo (모두 배경 투명 PNG) */
  function mascot(name, cls) {
    return '<img class="mascot ' + (cls || '') + '" src="assets/mascot-' + name + '.png" alt="" ' +
      'width="440" height="468" decoding="async" draggable="false">';
  }

  /** 결제 주체 미니 얼굴 — 빅포·소포만 캐릭터가 있다 */
  function payerFace(payer, cls) {
    const name = payer === '빅포' ? 'bigpo' : payer === '소포' ? 'sopo' : null;
    if (!name) return '';
    return '<img class="payer-face ' + (cls || '') + '" src="assets/mascot-' + name + '.png" alt="" ' +
      'width="128" height="128" decoding="async" draggable="false">';
  }

  function payerName(payer, cls) {
    const face = payerFace(payer, cls);
    return face ? '<span class="payer-name">' + face + U.esc(payer) + '</span>' : U.esc(payer);
  }

  /** 결제 주체별 목록 앞머리 — 얼굴이 있으면 얼굴, 없으면 색 점 */
  function payerLead(payer, key) {
    const face = payerFace(payer);
    if (face) return face + U.esc(payer);
    return '<span class="dot" style="background:var(--' + key + ')"></span>' + U.esc(payer);
  }

  /* ---------------- 조각 ---------------- */
  function payerPill(payer) {
    const cls = U.PAYER_KEYS[payer] || 'shared';
    return '<span class="pill ' + cls + '">' + U.esc(payer) + '</span>';
  }

  function statusChip(travel) {
    const st = Store.travelStatus(travel);
    const label = st === 'active' ? '여행 중' : st === 'upcoming' ? '예정' : st === 'ended' ? '종료' : '보관함';
    return '<span class="status-chip ' + st + '"><span class="dot"></span>' + label + '</span>';
  }

  function emptyState(emoji, title, sub, actionHtml, cls) {
    return '<div class="empty' + (cls ? ' ' + cls : '') + '"><div class="emoji">' + emoji + '</div><div class="et">' + U.esc(title) + '</div>' +
      (sub ? '<div class="es">' + U.esc(sub) + '</div>' : '') +
      (actionHtml ? '<div class="empty-act mt16">' + actionHtml + '</div>' : '') + '</div>';
  }

  function progressBar(value, total, cls) {
    const pct = total > 0 ? Math.max(0, Math.min(100, (value / total) * 100)) : 0;
    return '<div class="bar-track"><div class="bar-fill ' + (cls || '') + '" style="width:' + pct.toFixed(1) + '%"></div></div>';
  }

  function backupStatusLine() {
    const b = Store.state.settings.backup;
    if (!b || !b.at) return { text: '자동 백업 기록 없음', cls: 'gray', ok: null, at: null };
    const t = U.fmtDateTime(b.at);
    if (b.status === 'success') return { text: '자동 백업 성공 · ' + t, cls: 'green', ok: true, at: b.at };
    return { text: '자동 백업 실패 · ' + t, cls: 'red', ok: false, at: b.at };
  }

  function currentTravelId() {
    const last = Store.setting('lastTravelId');
    const t = last ? Store.travel(last) : null;
    if (t) return t.id;
    const list = Store.sortedTravels().filter((x) => !x.archived);
    if (list.length) return list[0].id;
    const all = Store.sortedTravels();
    return all.length ? all[0].id : null;
  }

  /** 카테고리별 지출 도넛 차트 */
  function donut(rows, label, valueText) {
    const total = rows.reduce((a, r) => a + r.value, 0);
    const R = 46;
    const C = 2 * Math.PI * R;
    let offset = 0;
    const segs = rows.map((r, i) => {
      const len = total > 0 ? C * (r.value / total) : 0;
      const seg = '<circle class="donut-seg" cx="60" cy="60" r="' + R + '" fill="none" stroke="' + (r.color || palette(i)) + '" stroke-width="14" ' +
        'stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" ' +
        'transform="rotate(-90 60 60)"></circle>';
      offset += len;
      return seg;
    }).join('');
    return '<div class="donut-wrap">' +
      '<svg class="donut" viewBox="0 0 120 120" role="img" aria-label="' + U.esc(label) + ' 도넛 차트">' +
      '<circle class="donut-track" cx="60" cy="60" r="' + R + '" fill="none" stroke-width="14"></circle>' + segs + '</svg>' +
      '<div class="donut-center"><div class="donut-k">' + U.esc(label) + '</div><div class="donut-v">' + U.esc(valueText) + '</div></div>' +
      '</div>';
  }

  /* ---------------- 내비게이션 ---------------- */
  function navItems(tid) {
    return [
      { key: 'home', href: '#/home', icon: 'home', label: '홈' },
      { key: 'travels', href: '#/travels', icon: 'suitcase', label: '여행 목록' },
      { key: 'expenses', href: tid ? '#/travel/' + tid + '/expenses' : '#/travels', icon: 'list', label: '지출' },
      { key: 'stats', href: tid ? '#/travel/' + tid + '/stats' : '#/travels', icon: 'donut', label: '통계' },
      { key: 'more', href: '#/more', icon: 'more', label: '더보기' }
    ];
  }

  /* 하단 독 — 리퀴드 글래스 캡슐(4탭) + 분리된 원형 + 버튼
     v1.9.3: 캡슐 안에 활성 탭을 따라 미끄러지는 단일 유리 렌즈(.tab-indicator)를 둔다. */
  const TAB_KEYS = ['home', 'expenses', 'stats', 'more'];

  function tabModel() {
    const tid = currentTravelId();
    const expHref = tid ? '#/travel/' + tid + '/expenses' : '#/travel/new';
    const statHref = tid ? '#/travel/' + tid + '/stats' : '#/travel/new';
    const addHref = tid ? '#/travel/' + tid + '/new' : '#/travel/new';
    return {
      addHref: addHref,
      items: [
        { key: 'home', href: '#/home', icon: 'home', label: '홈' },
        { key: 'expenses', href: expHref, icon: 'list', label: '지출' },
        { key: 'stats', href: statHref, icon: 'chart', label: '통계' },
        { key: 'more', href: '#/more', icon: 'more', label: '더보기' }
      ]
    };
  }

  function tabbarHtml(active) {
    const model = tabModel();
    return '<div class="tab-dock">' +
      '<div class="tab-pill">' +
      '<div class="tab-indicator" aria-hidden="true"></div>' +
      model.items.map((it) => '<a class="tab' + (active === it.key ? ' active' : '') + '" href="' + it.href + '" draggable="false"' +
        (active === it.key ? ' aria-current="page"' : '') + '>' + icon(it.icon) + '<span>' + it.label + '</span></a>').join('') +
      '</div>' +
      '<a class="tab add" href="' + model.addHref + '" aria-label="지출 추가" draggable="false">' + icon('plus') + '</a>' +
      '</div>';
  }

  /* ---- 하단 독: 유리 렌즈 이동 · DOM 재사용 · 손가락 드래그 ---- */
  let ignoreTabClickUntil = 0;

  function tabLinks(pill) {
    return Array.prototype.slice.call(pill.querySelectorAll('a.tab'));
  }

  function placeIndicator(activeKey, immediate) {
    const tabEl = document.getElementById('tabbar');
    if (!tabEl) return;
    const pill = tabEl.querySelector('.tab-pill');
    if (!pill) return;
    const ind = pill.querySelector('.tab-indicator');
    const links = tabLinks(pill);
    if (!ind || !links.length) return;
    const idx = TAB_KEYS.indexOf(activeKey);
    const a = idx >= 0 ? links[idx] : null;
    if (!a) { ind.style.opacity = '0'; return; }
    const w = a.offsetWidth || Math.round((pill.clientWidth - 12) / links.length);
    const x = a.offsetLeft;
    ind.style.width = Math.round(w) + 'px';
    ind.style.opacity = '1';
    ind.classList.remove('is-dragging');
    if (immediate) {
      ind.style.transition = 'none';
      ind.style.translate = Math.round(x) + 'px';
      void ind.offsetWidth;            // 즉시 자리 잡기(애니메이션 없이)
      ind.style.transition = '';
      return;
    }
    if (ind.style.translate === Math.round(x) + 'px') return;
    ind.style.translate = Math.round(x) + 'px';
    ind.classList.remove('is-sliding');
    void ind.offsetWidth;              // 애니메이션 재시작
    ind.classList.add('is-sliding');
    clearTimeout(ind._wobble);
    ind._wobble = setTimeout(() => ind.classList.remove('is-sliding'), 540);
  }

  /** 드래그 — 손가락을 따라 렌즈가 움직이고, 놓은 자리에서 가장 가까운 탭으로 이동 */
  function bindTabDrag(pill) {
    if (!pill || pill.dataset.dragBound) return;
    pill.dataset.dragBound = '1';
    let drag = null;

    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    pill.addEventListener('pointerdown', (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      const ind = pill.querySelector('.tab-indicator');
      const links = tabLinks(pill);
      if (!ind || !links.length || ind.style.opacity === '0') return;
      drag = {
        id: ev.pointerId, startX: ev.clientX, startY: ev.clientY, moved: false,
        ind: ind, links: links,
        width: links[0].offsetWidth,
        minX: links[0].offsetLeft,
        maxX: links[links.length - 1].offsetLeft
      };
    });

    pill.addEventListener('pointermove', (ev) => {
      if (!drag || ev.pointerId !== drag.id) return;
      const dx = ev.clientX - drag.startX;
      const dy = ev.clientY - drag.startY;
      if (!drag.moved) {
        // 살짝 흔들린 탭은 그대로 두고, 가로로 확실히 문지르면 드래그로 본다.
        if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
        drag.moved = true;
        drag.ind.classList.remove('is-sliding');
        drag.ind.classList.add('is-dragging');
        try { pill.setPointerCapture(drag.id); } catch (e) { /* 캡처 실패해도 계속 */ }
      }
      if (ev.cancelable) ev.preventDefault();
      const rect = pill.getBoundingClientRect();
      const x = clamp(ev.clientX - rect.left - drag.width / 2, drag.minX, drag.maxX);
      drag.ind.style.translate = Math.round(x) + 'px';
    });

    const finish = (ev) => {
      if (!drag || ev.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      try { pill.releasePointerCapture(d.id); } catch (e) { /* 캡처 없으면 무시 */ }
      if (!d.moved) return;                       // 단순 탭 — 기본 클릭에 맡긴다.
      d.ind.classList.remove('is-dragging');
      const activeKey = document.getElementById('tabbar').dataset.active || '';
      if (ev.type === 'pointercancel') { placeIndicator(activeKey); return; }
      const rect = pill.getBoundingClientRect();
      const fingerX = ev.clientX - rect.left;
      let best = 0;
      let bestDist = Infinity;
      d.links.forEach((a, i) => {
        const c = a.offsetLeft + a.offsetWidth / 2;
        const dist = Math.abs(c - fingerX);
        if (dist < bestDist) { bestDist = dist; best = i; }
      });
      const target = d.links[best];
      const same = TAB_KEYS[best] === activeKey;
      if (!target || same) { placeIndicator(activeKey); return; }
      ignoreTabClickUntil = Date.now() + 700;      // 드래그 뒤 따라오는 클릭은 한 번 무시
      go(target.getAttribute('href'));             // 탭을 누른 것과 같은 경로로 이동
    };

    pill.addEventListener('pointerup', finish);
    pill.addEventListener('pointercancel', finish);
    pill.addEventListener('click', (ev) => {
      if (Date.now() < ignoreTabClickUntil) {
        ignoreTabClickUntil = 0;
        ev.preventDefault();
        ev.stopPropagation();
      }
    }, true);
  }

  /**
   * 하단 독 그리기 — 매 render마다 innerHTML을 갈아끼우지 않고
   * 이미 있는 DOM의 href·active·aria-current만 갱신한 뒤 렌즈 위치를 옮긴다.
   */
  function renderTabbar(res) {
    const tabEl = document.getElementById('tabbar');
    if (!tabEl) return;
    res = res || {};
    if (res.hideTab) {
      tabEl.style.display = 'none';
      tabEl.dataset.ready = '';          // 다시 보이면 애니메이션 없이 제자리로
      return;
    }
    tabEl.style.display = '';
    const model = tabModel();
    let dock = tabEl.querySelector('.tab-dock');
    const wasHidden = tabEl.dataset.ready !== '1';
    if (!dock) {
      tabEl.innerHTML = tabbarHtml(res.tab);
      dock = tabEl.querySelector('.tab-dock');
      bindTabDrag(tabEl.querySelector('.tab-pill'));
    } else {
      const pill = dock.querySelector('.tab-pill');
      const links = pill ? tabLinks(pill) : [];
      model.items.forEach((it, i) => {
        const a = links[i];
        if (!a) return;
        if (a.getAttribute('href') !== it.href) a.setAttribute('href', it.href);
        const on = res.tab === it.key;
        a.classList.toggle('active', on);
        if (on) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
      const add = dock.querySelector('a.tab.add');
      if (add && add.getAttribute('href') !== model.addHref) add.setAttribute('href', model.addHref);
    }
    tabEl.dataset.active = res.tab || '';
    placeIndicator(res.tab, wasHidden);
    tabEl.dataset.ready = '1';
  }

  function renderSidebar(active) {
    const el = document.getElementById('sidebar');
    if (!el) return;
    const tid = currentTravelId();
    const t = tid ? Store.travel(tid) : null;
    el.innerHTML =
      '<a class="side-brand" href="#/home" style="text-decoration:none;color:inherit">' +
      '<img class="logo" src="icons/icon-192.png" alt="투포" width="40" height="40">' +
      '<span class="sb-text"><span class="sb-t1">투포 가계부</span><span class="sb-t2">' + (t ? U.esc(t.name) : '여행 지출 관리') + '</span></span></a>' +
      '<div class="side-label">메뉴</div><div class="side-group">' +
      navItems(tid).map((it) => '<a class="side-link ' + (active === it.key ? 'active' : '') + '" href="' + it.href + '">' + icon(it.icon) + it.label + '</a>').join('') +
      '</div>' +
      '<div class="side-foot">' +
      '<a class="btn primary wide" href="' + (tid ? '#/travel/' + tid + '/new' : '#/travel/new') + '">' + icon('plus', 'i') + '지출 기록</a>' +
      '<a class="side-link" href="#/backup">' + icon('shield') + '백업 · 복원</a>' +
      '</div>';
  }

  /**
   * 여행 전환 시트(v1.9.0) — 지출 목록·통계·대시보드 앱바의 여행 제목을 누르면 열린다.
   * 다른 여행을 고르면 보던 화면 그대로 그 여행으로 이동하고 lastTravelId도 바꾼다.
   */
  function openTravelSwitcher(section, currentId) {
    const list = Store.sortedTravels();
    if (!list.length) return;
    const what = section === 'stats' ? '통계' : section === 'expenses' ? '지출 목록' : '대시보드';
    const rows = list.map((t) => {
      const st = Store.travelStatus(t);
      const on = t.id === currentId;
      const s = Store.summary(t.id);
      const label = st === 'active' ? '여행 중' : st === 'upcoming' ? '예정' : st === 'ended' ? '종료' : '보관';
      const badgeCls = st === 'active' ? 'green' : st === 'upcoming' ? 'amber' : 'gray';
      return '<button type="button" class="list-row travel-sw' + (on ? ' on' : '') + '" data-sw="' + U.esc(t.id) + '"' +
        (on ? ' aria-current="true"' : '') + '>' +
        '<div class="lr-main"><div class="lr-title">' + U.esc(t.name) +
        ' <span class="badge ' + badgeCls + '">' + label + '</span></div>' +
        '<div class="lr-sub">' + (t.country ? U.esc(t.country) + ' · ' : '') + U.fmtDateShort(t.startDate) + ' – ' + U.fmtDateShort(t.endDate) +
        ' · ' + U.fmtKrw(s.totalKrw) + '</div></div>' +
        (on ? '<span class="sw-on">' + icon('check') + '</span>' : '<span class="sw-go">' + icon('chev') + '</span>') +
        '</button>';
    }).join('');
    const body = '<div class="grip"></div><h3>여행 전환</h3>' +
      '<div class="sheet-sub">다른 여행의 ' + what + '을 보려면 골라 주세요.</div>' +
      '<div class="list travel-sw-list">' + rows + '</div>' +
      '<div class="sheet-actions"><button class="btn ghost" data-x="close">닫기</button></div>';
    const { root } = overlay(body);
    root.querySelector('[data-x="close"]').onclick = closeOverlay;
    root.querySelectorAll('[data-sw]').forEach((b) => {
      b.onclick = async () => {
        const id = b.getAttribute('data-sw');
        closeOverlay();
        if (id === currentId) return;
        try { await Store.saveSettings({ lastTravelId: id }); } catch (e) { /* 설정 저장이 실패해도 이동은 한다 */ }
        go('#/travel/' + id + (section === 'travel' ? '' : '/' + section));
      };
    });
  }

  function renderAppbar(cfg) {
    const bar = document.getElementById('appbar');
    if (!cfg) cfg = {};
    if (cfg.brand) {
      bar.innerHTML = '<div class="brand"><img class="logo" src="icons/icon-192.png" alt="투포" width="36" height="36"><div class="title-wrap">' +
        '<div class="t1">' + U.esc(cfg.title || '투포 여행 가계부') + '</div>' +
        '<div class="t2">' + U.esc(cfg.sub || '') + '</div></div></div>' +
        (cfg.actions || '');
    } else {
      // 여행이 2개 이상이면 여행 제목/부제 영역이 여행 전환 버튼이 된다(▾ 힌트 포함).
      const canSwitch = !!cfg.switcher && window.Store && Store.state.loaded && Store.sortedTravels().length > 1;
      const titleWrap = canSwitch
        ? '<button type="button" class="title-wrap switchable" id="nav-switch" style="flex:1" aria-haspopup="dialog" aria-label="' +
          U.esc(cfg.title || '') + ' · 여행 전환">' +
          '<span class="t1">' + U.esc(cfg.title || '') + '</span>' +
          '<span class="t2"><span class="t2n">' + U.esc(cfg.sub || '') + '</span>' + icon('down', 'sw-chev') + '</span></button>'
        : '<div class="title-wrap" style="flex:1"><div class="t1">' + U.esc(cfg.title || '') + '</div>' +
          (cfg.sub ? '<div class="t2">' + U.esc(cfg.sub) + '</div>' : '') + '</div>';
      bar.innerHTML = (cfg.back === false ? '' : '<button class="back-btn" id="nav-back" aria-label="뒤로">' + icon('back') + '</button>') +
        titleWrap +
        (cfg.actions || '');
      const sw = bar.querySelector('#nav-switch');
      if (sw) {
        const currentId = cfg.travelId || currentTravelId();
        sw.onclick = () => openTravelSwitcher(cfg.switcher, currentId);
      }
    }
    const back = bar.querySelector('#nav-back');
    if (back) {
      back.onclick = () => {
        // 뒤로가기는 "돌아가기" — 그 화면에서 보던 위치가 있으면 되살린다.
        if (cfg.backTo) go(cfg.backTo, { restore: true });
        else if (history.length > 1) history.back();
        else go('#/home', { restore: true });
      };
    }
  }

  /* ---------------- 스크롤 위치 기억·복원 ----------------
   * 목록(일자별 지출·대시보드·여행 목록)에서 항목을 눌러 수정 화면에 들어갔다가
   * 저장·취소·삭제·뒤로가기로 돌아오면 보던 자리를 그대로 되살린다.
   * 새로 여는 화면(수정 폼·새 지출·탭 전환)은 언제나 맨 위에서 시작한다.
   * 실제 스크롤은 #view 컨테이너가 하고, 문서가 스크롤되는 환경도 함께 살핀다. */
  const SCROLL_TTL = 60 * 60 * 1000; // 1시간이 지난 기억은 쓰지 않는다
  const SCROLL_MAX = 80;             // 기억하는 화면 수 상한
  const scrollMemory = Object.create(null);
  const navStack = [];               // 이 세션에서 지나온 화면 경로(끝이 현재 화면)
  let navIntent = '';                // go()·popstate가 남긴 이동 의도: forward | restore | pop
  let lastPath = '';
  let lastHash = '';                 // 쿼리까지 포함한 마지막 주소(같은 경로의 필터 변경 감지)

  /** 지금 주소의 경로 — 쿼리(?payer=…)는 라우팅에서 제외한다. */
  function pathNow() {
    let p = (location.hash || '#/home').replace(/^#/, '');
    const qi = p.indexOf('?');
    if (qi >= 0) p = p.slice(0, qi);
    if (p === '/' || p === '') p = '/home';
    return p;
  }

  /** 지금 주소의 쿼리 값 — 예: '#/travel/x/expenses?payer=bigpo' → { payer: 'bigpo' } */
  function queryNow() {
    const h = location.hash || '';
    const qi = h.indexOf('?');
    const out = {};
    if (qi < 0) return out;
    h.slice(qi + 1).split('&').forEach((pair) => {
      if (!pair) return;
      const eq = pair.indexOf('=');
      let k = eq < 0 ? pair : pair.slice(0, eq);
      let v = eq < 0 ? '' : pair.slice(eq + 1).replace(/\+/g, ' ');
      try { k = decodeURIComponent(k); } catch (e) { /* 잘못된 인코딩은 그대로 */ }
      try { v = decodeURIComponent(v); } catch (e) { /* 잘못된 인코딩은 그대로 */ }
      if (!Object.prototype.hasOwnProperty.call(out, k)) out[k] = v;
    });
    return out;
  }

  function scrollPos() {
    const v = document.getElementById('view');
    const a = v ? v.scrollTop : 0;
    const b = (typeof window.scrollY === 'number') ? window.scrollY : (window.pageYOffset || 0);
    return Math.max(a || 0, b || 0);
  }

  function rememberScroll(path, y) {
    if (!path) return;
    const v = Math.max(0, Math.round(Number(y) || 0));
    scrollMemory[path] = { y: v, at: Date.now() };
    const keys = Object.keys(scrollMemory);
    if (keys.length > SCROLL_MAX) {
      keys.sort((a, b) => scrollMemory[a].at - scrollMemory[b].at)
        .slice(0, keys.length - SCROLL_MAX)
        .forEach((k) => { delete scrollMemory[k]; });
    }
  }

  /** 지금 화면 바로 전에 보던 화면 경로(없으면 ''). 수정 화면이 돌아갈 곳을 정할 때 쓴다. */
  function previousPath() {
    const n = navStack.length;
    return n >= 2 ? navStack[n - 2] : '';
  }

  function savedScroll(path) {
    const m = path ? scrollMemory[path] : null;
    if (!m) return null;
    if (Date.now() - m.at > SCROLL_TTL) { delete scrollMemory[path]; return null; }
    return m.y;
  }

  /** 스크롤을 애니메이션 없이 지정 위치로 옮긴다(CSS scroll-behavior:smooth 무시). */
  function setScroll(y) {
    const target = Math.max(0, Math.round(Number(y) || 0));
    const v = document.getElementById('view');
    if (v) {
      const prev = v.style.scrollBehavior;
      v.style.scrollBehavior = 'auto';
      v.scrollTop = target;
      if (typeof v.scrollTo === 'function') {
        try { v.scrollTo({ top: target, left: 0, behavior: 'auto' }); } catch (e) { v.scrollTop = target; }
      }
      if (prev) v.style.scrollBehavior = prev;
      else v.style.removeProperty('scroll-behavior');
    }
    if (typeof window.scrollTo === 'function') {
      try { window.scrollTo({ top: target, left: 0, behavior: 'auto' }); } catch (e) { try { window.scrollTo(0, target); } catch (e2) { /* noop */ } }
    }
  }

  /**
   * 저장한 위치로 되돌린다 — DOM을 그린 직후 곧바로 한 번, 그리고 폰트·이미지 레이아웃이
   * 끝나 높이가 달라질 수 있는 몇 프레임 동안 다시 맞춘다(iOS Safari/PWA 포함).
   * 사용자가 그사이 직접 스크롤하면 즉시 손을 뗀다.
   */
  function restoreScroll(path, y) {
    const target = Math.max(0, Math.round(Number(y) || 0));
    const EVENTS = ['touchstart', 'touchmove', 'wheel', 'keydown', 'mousedown'];
    let frames = 0;
    let canceled = false;
    const cancel = () => { canceled = true; };
    EVENTS.forEach((ev) => window.addEventListener(ev, cancel, { passive: true }));

    const alive = () => !canceled && pathNow() === path;

    const finish = () => {
      EVENTS.forEach((ev) => window.removeEventListener(ev, cancel, { passive: true }));
      if (alive()) rememberScroll(path, scrollPos());
    };

    setScroll(target);

    const v = document.getElementById('view');
    if (v) {
      const onImg = () => { if (alive()) setScroll(target); };
      v.querySelectorAll('img').forEach((img) => {
        if (!img.complete) img.addEventListener('load', onImg, { once: true });
        img.addEventListener('error', onImg, { once: true });
      });
    }

    const step = () => {
      if (!alive()) { finish(); return; }
      if (++frames > 8) { finish(); return; }
      setScroll(target);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  async function render() {
    if (!Store.state.loaded) return;
    applyTheme();
    const path = pathNow();
    const found = matchRoute(path);
    const view = document.getElementById('view');
    if (!found) { go('#/home'); return; }
    if (!view) return;

    // 1) 떠나는 화면의 스크롤 위치를 기억한다(같은 화면을 다시 그릴 때도 현재 위치를 기억).
    const prevPath = lastPath;
    const prevY = view.scrollTop;
    if (prevPath) rememberScroll(prevPath, prevY);

    // 2) 이번 이동이 "새 화면"인지 "돌아오기"인지 판정한다.
    const samePath = prevPath === path;
    const asked = navIntent;
    navIntent = '';

    // 방문 스택 갱신 — 의도가 없는 이동(브라우저 뒤로/앞으로)에서 이전 칸으로 돌아가는 것이면 한 칸 당긴다.
    // 링크 탭·go()처럼 "새로 여는" 이동은 같은 경로를 다시 열어도 새 칸으로 쌓는다(그 뒤의 뒤로가기가 정확해진다).
    const askedBack = !asked || asked === 'pop';
    let stackBack = false;
    if (!samePath) {
      const n = navStack.length;
      if (askedBack && n >= 2 && navStack[n - 2] === path) { navStack.pop(); stackBack = true; }
      else {
        navStack.push(path);
        if (navStack.length > SCROLL_MAX) navStack.shift();
      }
    }

    // 이동 의도: go()·링크 탭이면 forward, 브라우저 뒤로/앞으로는 스택으로 판단,
    // 의도가 없으면(주소 직접 변경·이벤트 순서가 다른 브라우저) 스택이 이전 칸이면 뒤로가기로 본다.
    let intent;
    if (samePath) intent = asked === 'restore' ? 'restore' : 'same';
    else if (asked === 'restore') intent = 'restore';
    else if (asked === 'forward') intent = 'forward';
    else intent = stackBack ? 'back' : 'forward';

    let res;
    try {
      res = found.handler(found.params);
    } catch (e) {
      console.error(e);
      res = { title: '오류', html: '<div class="info-box danger">' + icon('alert') + '<div>화면을 표시하는 중 오류가 발생했습니다.<br>' + U.esc(e.message || String(e)) + '</div></div>' };
    }
    if (!res) { go('#/home'); return; }

    renderAppbar(res.appbar || { title: res.title, sub: res.sub, back: res.back, backTo: res.backTo, brand: res.brand, actions: res.actions, switcher: res.switcher, travelId: res.travelId });
    renderSidebar(res.tab);
    renderTabbar(res);
    view.innerHTML = '<div class="view-inner ' + (res.tight ? 'tight' : '') + '">' + res.html + '</div>';
    currentView = view;
    if (res.mount) {
      try { res.mount(view.querySelector('.view-inner')); } catch (e) {
        console.error(e);
        toast('화면 준비 중 오류: ' + e.message, 'err');
      }
    }

    // 3) 스크롤 위치 — 돌아오는 화면은 기억한 자리, 새 화면은 맨 위.
    let target = 0;
    let restore = false;
    if (intent === 'back' || intent === 'restore') {
      const mem = savedScroll(path);
      target = mem === null ? 0 : mem;
      restore = target > 0;
    } else if (intent === 'same') {
      target = Math.max(0, Math.round(prevY || 0));
      restore = target > 0;
    }
    if (restore) restoreScroll(path, target);
    else setScroll(0);
    lastPath = path;
    lastHash = location.hash || '';
  }

  function rerender() { return render(); }

  const UI = {
    icon, catIcon, catGlyph, route, go, toast, overlay, closeOverlay, confirm: confirmDialog, alert: alertDialog,
    query: queryNow, path: pathNow, openTravelSwitcher,
    prompt: promptSheet, formSheet, payerPill, payerFace, payerName, payerLead, mascot, statusChip, emptyState, progressBar,
    backupStatusLine, currentTravelId, render, rerender, tabbarHtml, renderTabbar, placeIndicator, renderSidebar,
    scrollPos, setScroll, rememberScroll, savedScroll, previousPath,
    applyTheme, setTheme, themePref, resolvedTheme, isDark, palette, donut,
    get view() { return currentView; }
  };

  global.UI = UI;

  // 링크(하단 탭·사이드바·타일 등)를 눌러 화면을 옮기는 것은 "새 화면 열기" — 맨 위에서 시작한다.
  document.addEventListener('click', (ev) => {
    const a = ev.target && ev.target.closest ? ev.target.closest('a[href^="#"]') : null;
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (href === '#' || href === location.hash) return;
    navIntent = 'forward';
  }, true);

  // 회전·창 크기 변경으로 탭 폭이 바뀌면 유리 렌즈도 제자리로 다시 놓는다.
  const onTabbarResize = () => {
    const tabEl = document.getElementById('tabbar');
    if (!tabEl || tabEl.style.display === 'none') return;
    placeIndicator(tabEl.dataset.active || '', true);
  };
  window.addEventListener('resize', onTabbarResize);
  window.addEventListener('orientationchange', onTabbarResize);

  // 뒤로 가기·주소 변경으로 화면이 바뀌어도 이전 화면의 시트가 남지 않게 한다.
  // 같은 경로라도 쿼리(?payer=…)가 달라지면 다시 그린다 — 지출 목록의 결제 주체 필터가 주소를 따라간다.
  window.addEventListener('hashchange', () => {
    closeOverlay();
    if ((location.hash || '') === lastHash) return;   // 이미 그려진 화면
    UI.render();                                      // 이동 의도는 render가 스택으로 판정
  });
  // 브라우저 뒤로/앞으로 — 링크 클릭에서도 popstate가 함께 오므로 의도는 render가 방문 스택으로 판정한다.
  window.addEventListener('popstate', () => { closeOverlay(); });
})(window);
