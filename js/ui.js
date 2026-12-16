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
    // 라이트박스가 열려 있으면 잠금(inert·스크롤)까지 함께 풀고 닫는다.
    if (document.getElementById('lightbox')) { closeLightbox({ restoreFocus: false }); return; }
    const root = document.getElementById('overlay-root');
    if (root) root.innerHTML = '';
  }

  /* ---------------- 이미지 크게 보기 — 라이트박스 (v1.9.11) ----------------
   * [data-lb] 요소(보통 <button>)를 누르면 그 안의 이미지를 화면 가득 띄운다.
   *   data-lb-src     : 볼 이미지 주소(없으면 안쪽 <img>의 src)
   *   data-lb-caption : 이미지 아래 한 줄 설명(없으면 캡션 없음) — 표지 사진 뷰어의 여행명
   *   data-lb-label   : 대화상자 이름(기본 '이미지 크게 보기')
   * 열린 동안 뒤 화면(#app)은 inert·aria-hidden + 스크롤 잠금, 닫으면 누른 요소로 포커스 복귀.
   * 닫는 길: 우상단 × · 배경(이미지 바깥) 탭 · Esc.
   */
  const lbState = { trigger: null, viewScroll: 0, viewOverflow: '' };

  function closeLightbox(opts) {
    opts = opts || {};
    const host = document.getElementById('overlay-root');
    const el = host ? host.querySelector('#lightbox') : null;
    if (!el) return false;
    const view = document.getElementById('view');
    if (view) {
      view.style.overflow = lbState.viewOverflow || '';
      view.scrollTop = lbState.viewScroll;   // overflow를 되돌리는 사이 0으로 밀리는 브라우저 방어
    }
    document.documentElement.classList.remove('lb-open');
    const app = document.getElementById('app');
    if (app) {
      try { app.inert = false; } catch (e) { /* inert 미지원 */ }
      app.removeAttribute('aria-hidden');
    }
    host.innerHTML = '';
    const trg = lbState.trigger;
    lbState.trigger = null;
    if (opts.restoreFocus !== false && trg && document.contains(trg) && typeof trg.focus === 'function') {
      try { trg.focus({ preventScroll: true }); } catch (e) { try { trg.focus(); } catch (e2) { /* noop */ } }
    }
    return true;
  }

  function openLightbox(src, opts) {
    opts = opts || {};
    const url = String(src || '');
    if (!url) return null;
    const host = document.getElementById('overlay-root');
    if (!host) return null;
    closeLightbox({ restoreFocus: false });
    const cap = opts.caption ? String(opts.caption) : '';
    const label = opts.label || '이미지 크게 보기';
    host.innerHTML =
      '<div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="' + U.esc(label) + '">' +
      '<button type="button" class="lb-close" id="lb-close" aria-label="닫기" title="닫기">' + icon('x') + '</button>' +
      '<figure class="lb-fig' + (cap ? ' has-cap' : '') + '">' +
      '<img class="lb-img" src="' + U.esc(url) + '" alt="' + U.esc(opts.alt || cap) + '" decoding="async" draggable="false">' +
      (cap ? '<figcaption class="lb-cap">' + U.esc(cap) + '</figcaption>' : '') +
      '</figure></div>';
    const el = host.querySelector('#lightbox');
    lbState.trigger = opts.trigger || null;
    const view = document.getElementById('view');
    lbState.viewScroll = view ? view.scrollTop : 0;
    lbState.viewOverflow = view ? view.style.overflow : '';
    if (view) view.style.overflow = 'hidden';
    document.documentElement.classList.add('lb-open');
    const app = document.getElementById('app');
    if (app) {
      try { app.inert = true; } catch (e) { /* inert 미지원 */ }
      app.setAttribute('aria-hidden', 'true');
    }
    el.addEventListener('click', function (e) {
      const t = e.target;
      if (t && t.closest && t.closest('#lb-close')) { closeLightbox(); return; }
      if (t && t.closest && t.closest('.lb-img')) return;   // 이미지 자체를 눌러도 닫지 않는다
      closeLightbox();                                      // 배경(이미지 바깥) 탭
    });
    const btn = el.querySelector('#lb-close');
    if (btn && typeof btn.focus === 'function') btn.focus({ preventScroll: true });
    return el;
  }

  // [data-lb] 열기 — 화면마다 따로 붙이지 않고 문서 하나에서 위임받는다.
  document.addEventListener('click', function (ev) {
    const t = ev.target && ev.target.closest ? ev.target.closest('[data-lb]') : null;
    if (!t) return;
    const img = t.querySelector('img');
    const src = t.getAttribute('data-lb-src') || (img ? img.getAttribute('src') : '') || '';
    if (!src) return;
    ev.preventDefault();
    openLightbox(src, {
      caption: t.getAttribute('data-lb-caption') || '',
      label: t.getAttribute('data-lb-label') || '',
      alt: t.getAttribute('data-lb-alt') || '',
      trigger: t
    });
  });

  document.addEventListener('keydown', function (ev) {
    if (!document.getElementById('lightbox')) return;
    if (ev.key === 'Escape' || ev.key === 'Esc') {
      ev.preventDefault();
      ev.stopPropagation();
      closeLightbox();
      return;
    }
    if (ev.key === 'Tab') {                                  // 대화상자 안에 포커스를 붙잡아 둔다
      ev.preventDefault();
      const c = document.getElementById('lb-close');
      if (c && typeof c.focus === 'function') c.focus({ preventScroll: true });
    }
  }, true);

  function overlay(innerHtml, onMount) {
    if (document.getElementById('lightbox')) closeLightbox({ restoreFocus: false });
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

  /** 카테고리별 지출 도넛 차트 — opts.value를 주면 가운데 금액이 카운트업된다 */
  function donut(rows, label, valueText, opts) {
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
      '<div class="donut-center"><div class="donut-k">' + U.esc(label) + '</div><div class="donut-v"' +
      (opts && opts.value !== undefined && opts.value !== null && isFinite(Number(opts.value))
        ? ' data-cu="' + Number(opts.value) + '" data-cu-fmt="krw"' + (opts.key ? ' data-cu-key="' + U.esc(opts.key) + '"' : '')
        : '') + '>' + U.esc(valueText) + '</div></div>' +
      '</div>';
  }

  /* ---------------- v1.10.3 인터랙션 킷 ----------------
   * 기다리는 순간과 잘못된 입력을 앱답게 만드는 공통 조각.
   *   countUps()   숫자 카운트업 (prefers-reduced-motion이면 값만 바로)
   *   shake()      잘못된 입력·누락 항목 흔들기 + 포커스
   *   invalid()    빨간 안내 토스트 + 흔들기
   *   busy()       버튼 중복 클릭 방지 스피너 → 완료 시 체크
   *   segmented()  여러 선택지를 하나의 세그먼트 컨트롤로
   *   badge()      확인이 필요한 건수 배지
   *   skeleton()   데이터를 기다리는 동안 실제 카드 형태의 placeholder
   */
  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  const CU_MS = 300;                    // 카운트업 길이 — 기다리지 않을 만큼 짧게
  const cuLast = Object.create(null);    // data-cu-key별 직전 숫자(다시 그려도 그 값에서 이어 올라간다)

  function cuText(fmt, v) {
    if (fmt === 'krw') return U.fmtKrw(v);
    if (fmt === 'krw-plain') return U.fmtKrwPlain(v);
    if (fmt === 'decimal') return U.fmtNumber(v, 2);
    return U.fmtNumber(v, 0);
  }

  /** el의 숫자를 to까지 부드럽게 올린다(1,000단위 쉼표·통화기호 유지). */
  function countUp(el, to, opts) {
    opts = opts || {};
    if (!el) return;
    const target = Math.round(Number(to) || 0);
    const fmt = opts.fmt || 'num';
    const suffix = opts.suffix || '';
    const key = opts.key || el.getAttribute('data-cu-key') || '';
    const draw = (v) => { el.textContent = cuText(fmt, v) + suffix; };
    draw(target);
    const from = (key && cuLast[key] !== undefined) ? cuLast[key] : 0;
    if (key) cuLast[key] = target;
    if (reducedMotion() || document.hidden || from === target || Math.abs(target - from) < 2) return;
    const t0 = (window.performance && performance.now) ? performance.now() : Date.now();
    el.classList.add('cu-run');
    const step = (now) => {
      const p = Math.min(1, (now - t0) / CU_MS);
      const eased = 1 - Math.pow(1 - p, 3);
      draw(Math.round(from + (target - from) * eased));
      if (p < 1) requestAnimationFrame(step);
      else { draw(target); el.classList.remove('cu-run'); }
    };
    requestAnimationFrame(step);
  }

  /** 화면 안의 [data-cu] 요소를 모두 카운트업 — data-cu=목표값, data-cu-fmt=krw|num, data-cu-suffix, data-cu-key */
  function countUps(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('[data-cu]').forEach((el) => {
      const to = Number(el.getAttribute('data-cu'));
      if (!isFinite(to)) return;
      countUp(el, to, {
        fmt: el.getAttribute('data-cu-fmt') || 'num',
        suffix: el.getAttribute('data-cu-suffix') || '',
        key: el.getAttribute('data-cu-key') || ''
      });
    });
  }

  /** 잘못된 입력칸을 좌우로 흔들고 그 칸으로 포커스를 옮긴다. */
  function shake(el, opts) {
    opts = opts || {};
    if (!el) return;
    el.classList.remove('is-invalid', 'shake');
    void el.offsetWidth;                  // 애니메이션 재시작
    el.classList.add('shake');
    if (opts.invalid !== false) el.classList.add('is-invalid');
    clearTimeout(el._shakeT);
    el._shakeT = setTimeout(() => el.classList.remove('shake'), 470);
    const clear = () => {
      el.classList.remove('is-invalid');
      el.removeEventListener('input', clear);
      el.removeEventListener('change', clear);
    };
    el.addEventListener('input', clear);
    el.addEventListener('change', clear);
    if (opts.scroll !== false && typeof el.scrollIntoView === 'function') {
      try { el.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' }); } catch (e) { /* noop */ }
    }
    if (opts.focus !== false && typeof el.focus === 'function') {
      try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) { /* noop */ } }
    }
  }

  /** 잘못된 입력 한 곳 — 안내 토스트 + 흔들기 (+ 빨간 테두리) */
  function invalid(el, message) {
    if (message) toast(message, 'err');
    shake(el);
    return false;
  }

  /**
   * 버튼을 로딩 상태로(중복 클릭 방지). 돌려받은 done()/fail()로 끝낸다.
   *   done('저장했어요') → 체크 아이콘 + 초록 버튼(1.5초 뒤 원래대로)
   */
  function busy(btn, opts) {
    opts = opts || {};
    if (!btn || btn.dataset.busy === '1') return null;
    const original = btn.innerHTML;
    btn.dataset.busy = '1';
    btn.classList.add('is-busy');
    btn.classList.remove('is-done');
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    if (opts.label) {
      btn.innerHTML = '<span class="spin" aria-hidden="true"></span><span class="btn-label">' + U.esc(opts.label) + '</span>';
    }
    let ended = false;
    const restore = () => {
      if (!btn.isConnected) return;
      btn.innerHTML = original;
      btn.classList.remove('is-busy', 'is-done');
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      delete btn.dataset.busy;
    };
    return {
      done(label) {
        if (ended) return;
        ended = true;
        btn.innerHTML = icon('check', 'i') + '<span class="btn-label">' + U.esc(label || '완료') + '</span>';
        btn.classList.remove('is-busy');
        btn.classList.add('is-done');
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        delete btn.dataset.busy;
        setTimeout(restore, 1500);
      },
      fail() { if (ended) return; ended = true; restore(); },
      stop() { if (ended) return; ended = true; restore(); }
    };
  }

  /**
   * 버튼에 짧게 체크 표시만 덧붙인다(라벨은 그대로) — 완료 피드백이 필요한 순간에.
   * 예: 최신 환율을 불러온 직후 “✓ 최신 환율 불러오기”
   */
  function doneFlash(btn, opts) {
    opts = opts || {};
    if (!btn) return;
    btn.classList.add('is-done');
    let mark = btn.querySelector('.done-mark');
    if (!mark) {
      mark = document.createElement('span');
      mark.className = 'done-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.innerHTML = '<svg><use href="#i-check"></use></svg>';
      btn.insertBefore(mark, btn.firstChild);
    }
    clearTimeout(btn._doneT);
    btn._doneT = setTimeout(() => {
      if (!btn.isConnected) return;
      btn.classList.remove('is-done');
      const m = btn.querySelector('.done-mark');
      if (m) m.remove();
    }, opts.ms || 1400);
  }

  /** 여러 선택지를 하나의 버튼 그룹으로 — items=[{key,label,count,on,title}] */
  function segmented(items, opts) {
    opts = opts || {};
    const attr = opts.attr || 'data-seg';
    return '<div class="seg' + (opts.sm ? ' seg-sm' : '') + (opts.cls ? ' ' + opts.cls : '') + '"' +
      (opts.id ? ' id="' + U.esc(opts.id) + '"' : '') +
      (opts.label ? ' role="group" aria-label="' + U.esc(opts.label) + '"' : '') + '>' +
      items.map((it) => '<button type="button" class="sb' + (it.on ? ' on' : '') + '" ' + attr + '="' + U.esc(it.key) + '"' +
        ' aria-pressed="' + (it.on ? 'true' : 'false') + '"' + (it.title ? ' title="' + U.esc(it.title) + '"' : '') + '>' +
        U.esc(it.label) + (it.count === undefined || it.count === null ? '' : '<span class="cnt">' + Number(it.count) + '</span>') +
        '</button>').join('') + '</div>';
  }

  /** 확인이 필요한 건수 배지 — 0이면 아무것도 그리지 않는다 */
  function badge(n, opts) {
    opts = opts || {};
    const v = Math.round(Number(n) || 0);
    if (v <= 0) return '';
    const max = opts.max || 99;
    return '<span class="' + (opts.cls || 'tile-badge') + '"' + (opts.label ? ' aria-label="' + U.esc(opts.label) + '"' : '') + '>' +
      (v > max ? max + '+' : v) + '</span>';
  }

  /** 데이터를 기다리는 동안 보여 줄 스켈레톤 — kind: 'home' | 'list' | 'card' | 'lines' */
  function skeleton(kind, opts) {
    opts = opts || {};
    const n = opts.rows || 3;
    const row = '<div class="sk-row skel" aria-hidden="true"><span class="sk-ico"></span>' +
      '<span class="sk-lines2"><span class="sk-line" style="width:62%"></span><span class="sk-line" style="width:40%"></span></span></div>';
    const rows = new Array(n).fill(row).join('');
    if (kind === 'card') return '<div class="sk-card skel" aria-hidden="true"></div>';
    if (kind === 'lines') {
      return '<div class="skel sk-lines" aria-hidden="true"><span class="sk-line" style="width:86%"></span><span class="sk-line" style="width:62%"></span>' +
        '<span class="sk-line" style="width:74%"></span></div>';
    }
    return (opts.hero === false ? '' : '<div class="sk-hero skel" aria-hidden="true"></div>') + '<div class="sk-list">' + rows + '</div>';
  }

  /** 하단 탭 배지에 올릴 확인 필요 건수 — 원화 미확정(모든 여행)은 더보기 탭에 표시 */
  function tabBadgeCounts() {
    let unconfirmed = 0;
    try {
      if (window.Store && Store.state && Store.state.loaded) unconfirmed = Store.globalStats().unconfirmedCount;
    } catch (e) { unconfirmed = 0; }
    return { more: unconfirmed };
  }

  function syncTabBadges(pill) {
    if (!pill) return;
    const counts = tabBadgeCounts();
    tabLinks(pill).forEach((a, i) => {
      const key = TAB_KEYS[i];
      const n = counts[key] || 0;
      let b = a.querySelector('.tab-badge');
      if (n > 0) {
        if (!b) {
          b = document.createElement('span');
          b.className = 'tab-badge';
          a.appendChild(b);
        }
        b.textContent = n > 99 ? '99+' : String(n);
        b.setAttribute('aria-hidden', 'true');
        const lab = (a.querySelector('span:not(.tab-badge)') || {}).textContent || '';
        a.setAttribute('aria-label', lab.trim() + ' · 확인할 원화 미확정 ' + n + '건');
      } else {
        if (b) b.remove();
        a.removeAttribute('aria-label');
      }
    });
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
    const counts = tabBadgeCounts();
    return '<div class="tab-dock">' +
      '<div class="tab-pill">' +
      '<div class="tab-indicator" aria-hidden="true"></div>' +
      model.items.map((it) => '<a class="tab' + (active === it.key ? ' active' : '') + '" href="' + it.href + '" draggable="false"' +
        (active === it.key ? ' aria-current="page"' : '') + '>' + icon(it.icon) + '<span>' + it.label + '</span>' +
        ((counts[it.key] || 0) > 0 ? '<span class="tab-badge" aria-hidden="true">' + (counts[it.key] > 99 ? '99+' : counts[it.key]) + '</span>' : '') +
        '</a>').join('') +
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
      if (pill.parentElement && pill.parentElement.classList.contains('is-compact')) return;  // 접힌 캡슐 탭 = 펴기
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
      const dock = pill.parentElement;
      if (dock && dock.classList.contains('is-compact')) {   // v1.9.4 접힌 캡슐을 누르면 이동 대신 풀사이즈로
        ev.preventDefault();
        ev.stopPropagation();
        ignoreTabClickUntil = 0;
        setCompact(false);
        return;
      }
      if (Date.now() < ignoreTabClickUntil) {
        ignoreTabClickUntil = 0;
        ev.preventDefault();
        ev.stopPropagation();
      }
    }, true);
  }

  /* ---- v1.9.4 하단 독 스크롤 연동 축소(Minimize on Scroll) ----------------
   * 아래로 스크롤하면 활성 탭 아이콘만 남긴 작은 캡슐(.is-compact)로 접히고,
   * 위로 올리거나 맨 위(24px 이내)에 닿으면 4칸 캡슐로 다시 펴진다.
   * iOS 바운스 구간(맨 위·바닥)에서는 상태를 바꾸지 않아 깜빡이지 않는다. */
  const COMPACT_W = 56;            // 접힌 캡슐 한 변
  const COMPACT_AFTER_DOWN = 28;   // 아래로 이만큼 그어야 접는다
  const COMPACT_AFTER_UP = 20;     // 위로 이만큼 그어야 펴진다
  const COMPACT_MIN_TOP = 40;      // 맨 위 40px 안에서는 접지 않는다
  const COMPACT_AT_TOP = 24;       // 24px 안으로 올라오면 편다
  const compactSt = { on: false, lastY: 0, down: 0, up: 0, path: '' };
  let compactLockUntil = 0;        // 화면을 그린 직후의 스크롤은 상태 판정에서 뺀다

  /** 실제로 스크롤되는 상자(#view 또는 문서)의 위치·높이 */
  function scrollMetrics() {
    const v = document.getElementById('view');
    const doc = document.scrollingElement || document.documentElement;
    const el = (v && v.scrollHeight > v.clientHeight + 1) ? v : doc;
    return {
      top: (el && el.scrollTop) || 0,
      h: (el && el.clientHeight) || window.innerHeight || 0,
      total: (el && el.scrollHeight) || 0
    };
  }

  function dockParts() {
    const tabEl = document.getElementById('tabbar');
    if (!tabEl) return null;
    const dock = tabEl.querySelector('.tab-dock');
    const pill = dock ? dock.querySelector('.tab-pill') : null;
    return (dock && pill) ? { tabEl: tabEl, dock: dock, pill: pill } : null;
  }

  /** 접힌 상태면 캡슐 안 원 자리에, 펴진 상태면 활성 탭 자리에 렌즈를 놓는다. */
  function repositionLens(immediate) {
    const p = dockParts();
    if (!p) return;
    const ind = p.pill.querySelector('.tab-indicator');
    if (p.dock.classList.contains('is-compact')) {
      if (!ind) return;
      ind.style.width = (COMPACT_W - 16) + 'px';
      ind.style.translate = '7px';
      ind.style.opacity = '1';
      ind.classList.remove('is-sliding', 'is-dragging');
      return;
    }
    placeIndicator(p.tabEl.dataset.active || '', immediate);
  }

  /**
   * 접기/펴기. immediate면 애니메이션 없이 곧바로 4칸(화면 이동 직후).
   * 활성 탭이 없는 화면에서는 접지 않는다.
   */
  function setCompact(on, immediate) {
    const p = dockParts();
    if (!p) { compactSt.on = false; return; }
    const active = p.tabEl.dataset.active || '';
    const want = !!on && TAB_KEYS.indexOf(active) >= 0 && p.tabEl.style.display !== 'none';
    compactSt.on = want;
    compactSt.down = 0;
    compactSt.up = 0;
    clearTimeout(p.dock._expandT);
    const has = p.dock.classList.contains('is-compact');
    if (want === has) return;
    if (want) {
      p.dock.classList.add('is-compact');
      repositionLens();               // 렌즈가 캡슐 안 원으로 함께 줄어든다
      return;
    }
    p.dock.classList.remove('is-compact');
    if (immediate) {
      p.dock.classList.add('no-anim');
      void p.pill.offsetWidth;        // 4칸 폭을 먼저 확정하고
      placeIndicator(active, true);
      requestAnimationFrame(() => requestAnimationFrame(() => p.dock.classList.remove('no-anim')));
      return;
    }
    const ind = p.pill.querySelector('.tab-indicator');
    if (ind) ind.style.opacity = '0';  // 펴지는 동안은 렌즈를 숨기고
    p.dock._expandT = setTimeout(() => {  // 다 펴진 뒤 활성 탭 자리에 다시 놓는다
      if (!document.contains(p.dock) || p.dock.classList.contains('is-compact')) return;
      if ((p.tabEl.dataset.active || '') !== active) return;
      placeIndicator(active, true);
    }, 560);
  }

  /** 화면 이동(render) — 언제나 4칸으로 펴고 렌즈를 제자리에 맞춘다.
   *  같은 화면을 다시 그리는 경우(설정 변경·동기화)는 접힌 상태를 그대로 둔다. */
  function resetCompact() {
    compactSt.down = 0;
    compactSt.up = 0;
    compactSt.lastY = scrollPos();
    compactLockUntil = Date.now() + 700;
    const p0 = pathNow();
    const moved = p0 !== compactSt.path;
    compactSt.path = p0;
    if (!moved) return;
    const p = dockParts();
    if (!p) return;
    const was = p.dock.classList.contains('is-compact');
    compactSt.on = false;
    if (was) setCompact(false, true);
  }

  function onTabbarScroll() {
    const p = dockParts();
    if (!p) return;
    const m = scrollMetrics();
    const y = Math.max(0, Math.round(m.top));
    const st = compactSt;
    if (Date.now() < compactLockUntil) { st.lastY = y; st.down = 0; st.up = 0; return; }
    if (window.innerWidth >= 1024) { if (st.on) setCompact(false); return; }
    const dy = y - st.lastY;
    st.lastY = y;
    if (m.top <= 0) {                       // 맨 위 오버스크롤(바운스)
      st.down = 0; st.up = 0;
      if (st.on) setCompact(false);
      return;
    }
    if (m.top + m.h >= m.total - 16) {      // 바닥 바운스 — 상태를 건드리지 않는다
      st.down = 0; st.up = 0;
      return;
    }
    if (dy > 0) { st.down += dy; st.up = 0; }
    else if (dy < 0) { st.up -= dy; st.down = 0; }
    if (!st.on) {
      if (st.down >= COMPACT_AFTER_DOWN && y >= COMPACT_MIN_TOP) setCompact(true);
    } else if (st.up >= COMPACT_AFTER_UP || y <= COMPACT_AT_TOP) {
      setCompact(false);
    }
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
      resetCompact();                    // v1.9.4 숨실 때는 4칸으로 돌려놓는다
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
    // v1.10.3 — 확인이 필요한 건수(원화 미확정)를 더보기 탭 배지로 알린다.
    syncTabBadges(tabEl.querySelector('.tab-pill'));
    tabEl.dataset.active = res.tab || '';
    resetCompact();                      // v1.9.4 화면 이동 시에는 항상 풀사이즈로 복원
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
      // 앱 로고(v1.9.11) — 누르면 앱 아이콘만 크게 본다. 앱바는 홈에서만 브랜드형이다.
      bar.innerHTML = '<div class="brand">' +
        '<button type="button" class="logo-btn" data-lb data-lb-src="icons/icon-512.png" data-lb-label="앱 아이콘 크게 보기" aria-label="앱 아이콘 크게 보기" title="앱 아이콘 크게 보기">' +
        '<img class="logo" src="icons/icon-192.png" alt="투포" width="36" height="36"></button>' +
        '<div class="title-wrap">' +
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
    // v1.10.3 — 여러 건을 한 번에 저장하는 동안(원화 일괄 확정·동기화) 화면이 중간에
    // 다시 그려져 작업 표시가 사라지지 않게 잠시 그리기를 미룬다.
    if (holdDepth > 0) { holdPending = true; return; }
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
    // v1.10.3 — 화면의 대표 금액을 0에서 목표 값까지 부드럽게 올린다.
    try { countUps(view.querySelector('.view-inner')); } catch (e) { /* 카운트업 실패가 화면을 막지 않는다 */ }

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

  /* v1.10.3 — 여러 건 저장·동기화 중 재렌더 잠금. holdRender(false)에서 밀린 렌더를 한 번 한다. */
  let holdDepth = 0;
  let holdPending = false;
  function holdRender(on) {
    if (on) { holdDepth++; return; }
    holdDepth = Math.max(0, holdDepth - 1);
    if (holdDepth === 0 && holdPending) { holdPending = false; render(); }
  }

  const UI = {
    icon, catIcon, catGlyph, route, go, toast, overlay, closeOverlay, confirm: confirmDialog, alert: alertDialog,
    lightbox: openLightbox, closeLightbox,
    query: queryNow, path: pathNow, openTravelSwitcher,
    prompt: promptSheet, formSheet, payerPill, payerFace, payerName, payerLead, mascot, statusChip, emptyState, progressBar,
    backupStatusLine, currentTravelId, render, rerender, tabbarHtml, renderTabbar, placeIndicator, renderSidebar,
    scrollPos, setScroll, rememberScroll, savedScroll, previousPath,
    setCompact, resetCompact, compactOn: () => compactSt.on,
    applyTheme, setTheme, themePref, resolvedTheme, isDark, palette, donut,
    countUp, countUps, shake, invalid, busy, doneFlash, segmented, badge, skeleton, reducedMotion, holdRender,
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
    if (window.innerWidth >= 1024) setCompact(false, true);
    repositionLens(true);
  };
  window.addEventListener('resize', onTabbarResize);
  window.addEventListener('orientationchange', onTabbarResize);

  // v1.9.4 — 스크롤에 맞춰 하단 독을 접고 편다(#view가 스크롤 상자, 문서 스크롤 환경도 함께).
  const onScrollPassive = { passive: true };
  const viewScrollEl = document.getElementById('view');
  if (viewScrollEl) viewScrollEl.addEventListener('scroll', onTabbarScroll, onScrollPassive);
  window.addEventListener('scroll', onTabbarScroll, onScrollPassive);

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
