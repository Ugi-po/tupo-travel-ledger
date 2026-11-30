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

  function go(hash) {
    if (!hash) return;
    // 화면을 옮길 때는 열려 있던 시트·모달을 먼저 닫는다(뒤에 남아 있지 않도록).
    closeOverlay();
    if (location.hash === hash) { UI.render(); return; }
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

  /* 하단 독 — 리퀴드 글래스 캡슐(4탭) + 분리된 원형 + 버튼 */
  function tabbarHtml(active) {
    const tid = currentTravelId();
    const expHref = tid ? '#/travel/' + tid + '/expenses' : '#/travel/new';
    const statHref = tid ? '#/travel/' + tid + '/stats' : '#/travel/new';
    const addHref = tid ? '#/travel/' + tid + '/new' : '#/travel/new';
    const items = [
      { key: 'home', href: '#/home', icon: 'home', label: '홈' },
      { key: 'expenses', href: expHref, icon: 'list', label: '지출' },
      { key: 'stats', href: statHref, icon: 'chart', label: '통계' },
      { key: 'more', href: '#/more', icon: 'more', label: '더보기' }
    ];
    return '<div class="tab-dock">' +
      '<div class="tab-pill">' +
      items.map((it) => '<a class="tab' + (active === it.key ? ' active' : '') + '" href="' + it.href + '"' +
        (active === it.key ? ' aria-current="page"' : '') + '>' + icon(it.icon) + '<span>' + it.label + '</span></a>').join('') +
      '</div>' +
      '<a class="tab add" href="' + addHref + '" aria-label="지출 추가">' + icon('plus') + '</a>' +
      '</div>';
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

  function renderAppbar(cfg) {
    const bar = document.getElementById('appbar');
    if (!cfg) cfg = {};
    if (cfg.brand) {
      bar.innerHTML = '<div class="brand"><img class="logo" src="icons/icon-192.png" alt="투포" width="36" height="36"><div class="title-wrap">' +
        '<div class="t1">' + U.esc(cfg.title || '투포 여행 가계부') + '</div>' +
        '<div class="t2">' + U.esc(cfg.sub || '') + '</div></div></div>' +
        (cfg.actions || '');
    } else {
      bar.innerHTML = (cfg.back === false ? '' : '<button class="back-btn" id="nav-back" aria-label="뒤로">' + icon('back') + '</button>') +
        '<div class="title-wrap" style="flex:1"><div class="t1">' + U.esc(cfg.title || '') + '</div>' +
        (cfg.sub ? '<div class="t2">' + U.esc(cfg.sub) + '</div>' : '') + '</div>' +
        (cfg.actions || '');
    }
    const back = bar.querySelector('#nav-back');
    if (back) {
      back.onclick = () => {
        if (cfg.backTo) go(cfg.backTo);
        else if (history.length > 1) history.back();
        else go('#/home');
      };
    }
  }

  let lastScroll = {};
  let lastPath = '';

  async function render() {
    if (!Store.state.loaded) return;
    applyTheme();
    let path = (location.hash || '#/home').replace(/^#/, '');
    if (path === '/' || path === '') path = '/home';
    const found = matchRoute(path);
    const view = document.getElementById('view');
    if (!found) { go('#/home'); return; }

    if (lastPath === path) lastScroll[path] = view.scrollTop;
    let res;
    try {
      res = found.handler(found.params);
    } catch (e) {
      console.error(e);
      res = { title: '오류', html: '<div class="info-box danger">' + icon('alert') + '<div>화면을 표시하는 중 오류가 발생했습니다.<br>' + U.esc(e.message || String(e)) + '</div></div>' };
    }
    if (!res) { go('#/home'); return; }

    renderAppbar(res.appbar || { title: res.title, sub: res.sub, back: res.back, backTo: res.backTo, brand: res.brand, actions: res.actions });
    renderSidebar(res.tab);
    const tabEl = document.getElementById('tabbar');
    if (res.hideTab) {
      tabEl.style.display = 'none';
      tabEl.innerHTML = '';
    } else {
      tabEl.style.display = '';
      tabEl.innerHTML = tabbarHtml(res.tab);
    }
    view.innerHTML = '<div class="view-inner ' + (res.tight ? 'tight' : '') + '">' + res.html + '</div>';
    currentView = view;
    if (res.mount) {
      try { res.mount(view.querySelector('.view-inner')); } catch (e) {
        console.error(e);
        toast('화면 준비 중 오류: ' + e.message, 'err');
      }
    }
    if (lastPath === path && lastScroll[path]) view.scrollTop = lastScroll[path];
    else view.scrollTop = 0;
    lastPath = path;
  }

  function rerender() { return render(); }

  const UI = {
    icon, catIcon, catGlyph, route, go, toast, overlay, closeOverlay, confirm: confirmDialog, alert: alertDialog,
    prompt: promptSheet, formSheet, payerPill, payerFace, payerName, payerLead, mascot, statusChip, emptyState, progressBar,
    backupStatusLine, currentTravelId, render, rerender, tabbarHtml, renderSidebar,
    applyTheme, setTheme, themePref, resolvedTheme, isDark, palette, donut,
    get view() { return currentView; }
  };

  global.UI = UI;

  // 뒤로 가기·주소 변경으로 화면이 바뀌어도 이전 화면의 시트가 남지 않게 한다.
  window.addEventListener('hashchange', () => { closeOverlay(); UI.render(); });
  window.addEventListener('popstate', () => { closeOverlay(); });
})(window);
