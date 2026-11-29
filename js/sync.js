/* 투포 여행 가계부 — 가족 코드(2인) 실시간 동기화
 *
 * 오프라인 우선: 저장·수정·삭제는 언제나 이 기기의 IndexedDB에 먼저 반영되고,
 * 동기화가 켜져 있으면 Supabase(PostgREST)에 증분 upsert 한다.
 * - 충돌: updatedAt(ISO) 최신 우선(Last-Write-Wins), 삭제도 deleted 표시로 동기화
 * - 자동: 온라인 복귀·앱 복귀(visibilitychange) 시 즉시, 화면이 보이는 동안 9초 주기 pull
 * - 연결 전 createBackup('auto')로 이 기기 데이터를 먼저 백업한다.
 */
(function (global) {
  'use strict';

  const BASE = 'https://uvhzaztkalypcsatwhfo.supabase.co';
  const API_KEY = 'sb_publishable_irYsRq-TXqadBneN2u7LVA_5okcqa3m';
  const TABLE = 'tupo_sync_items';
  const STORES = { travel: 'travels', expense: 'expenses', card: 'cards', category: 'categories' };
  const POLL_MS = 9000;          // 화면이 보이고 온라인일 때 pull 주기
  const OVERLAP_MS = 30000;      // 기기 시계 오차·경합을 흡수하는 겹침 구간
  const PUSH_DEBOUNCE_MS = 900;  // 입력 직후 업로드
  const PAGE_SIZE = 1000;
  const PUSH_CHUNK = 100;

  const state = {
    enabled: false,
    roomKey: null,
    lastSyncAt: null,
    lastPulledAt: null,
    lastError: null,
    pending: 0,
    syncing: false
  };

  let remoteMap = null;          // 최근 pull에서 본 항목별 updated_at
  let syncTimer = null;
  let pollTimer = null;
  let tickCount = 0;
  let bound = false;
  let chain = Promise.resolve();

  /* ---------------- 공통 ---------------- */
  function ms(iso) {
    const t = Date.parse(iso || '');
    return isFinite(t) ? t : 0;
  }

  function toIso(v) {
    const t = Date.parse(v || '');
    return isFinite(t) ? new Date(t).toISOString() : String(v || '');
  }

  function keyOf(type, id) { return type + ':' + id; }

  function HttpError(status, body) {
    const e = new Error('HTTP ' + status + (body ? ' · ' + body : ''));
    e.status = status;
    e.body = body;
    return e;
  }

  async function safeText(res) {
    try { return (await res.text()).slice(0, 160); } catch (e) { return ''; }
  }

  function headers(extra) {
    return Object.assign({
      apikey: API_KEY,
      'x-room-key': state.roomKey || '',
      Accept: 'application/json'
    }, extra || {});
  }

  /* ---------------- 설정(기기 로컬) ---------------- */
  function applyConfig(cfg) {
    state.enabled = !!(cfg && cfg.enabled && cfg.roomKey);
    state.roomKey = cfg && cfg.roomKey ? String(cfg.roomKey) : null;
    state.lastSyncAt = cfg && cfg.lastSyncAt ? cfg.lastSyncAt : null;
    state.lastPulledAt = cfg && cfg.lastPulledAt ? cfg.lastPulledAt : null;
  }

  function config() {
    return Store.setting('sync', null) || {};
  }

  async function saveConfig(patch) {
    const next = Object.assign({}, config(), patch);
    await Store.saveSettings({ sync: next });
    applyConfig(next);
    notify();
  }

  /* ---------------- 상태 ---------------- */
  function statusInfo() {
    if (!state.enabled) {
      return {
        key: 'off', label: '꺼짐', text: '이 기기만 사용', cls: 'gray',
        detail: '가족 코드로 연결하면 두 기기가 같은 여행 장부를 함께 씁니다.'
      };
    }
    if (state.syncing) {
      return { key: 'syncing', label: '동기화 중', text: '서버와 주고받는 중', cls: 'amber', detail: '잠시만 기다려 주세요.' };
    }
    if (state.lastError) {
      return { key: 'error', label: '오류', text: '동기화 오류', cls: 'red', detail: state.lastError };
    }
    if (!navigator.onLine) {
      return { key: 'offline', label: '오프라인', text: '오프라인 대기', cls: 'amber', detail: '온라인이 되면 기록을 올리고 다른 기기의 기록을 받아옵니다.' };
    }
    if (state.pending > 0) {
      return { key: 'pending', label: '연결됨', text: '업로드 대기 ' + state.pending + '건', cls: 'amber', detail: '곧 자동으로 올라갑니다.' };
    }
    if (state.lastSyncAt) {
      return { key: 'ok', label: '연결됨', text: '마지막 동기화 ' + U.fmtDateTime(state.lastSyncAt), cls: 'green', detail: '다른 기기의 입력이 자동으로 반영됩니다.' };
    }
    return { key: 'ready', label: '연결됨', text: '첫 동기화 전', cls: 'green', detail: '지금 동기화를 눌러 주세요.' };
  }

  function headline(s) {
    s = s || statusInfo();
    if (s.key === 'off') return '꺼짐 · 이 기기만 사용';
    if (s.key === 'error') return '동기화 오류';
    if (s.key === 'offline') return '오프라인 대기';
    if (s.key === 'syncing') return '동기화 중…';
    if (s.key === 'pending') return '연결됨 · 업로드 대기';
    if (s.key === 'ready') return '연결됨 · 첫 동기화 전';
    return '연결됨';
  }

  async function refreshPending() {
    try {
      const list = await DB.getAll('sync_pending');
      state.pending = (list || []).length;
    } catch (e) { state.pending = 0; }
  }

  const listeners = [];
  function onChange(fn) { if (typeof fn === 'function') listeners.push(fn); }

  function notify() {
    try { patchDom(); } catch (e) { /* 화면이 없을 수 있음 */ }
    listeners.forEach((fn) => { try { fn(state); } catch (e) { /* noop */ } });
  }

  /* ---------------- 로컬 변경 → 대기열 ---------------- */
  async function markPending(itemType, itemId) {
    const key = keyOf(itemType, itemId);
    await DB.put('sync_pending', { key: key, itemType: itemType, itemId: itemId, at: U.nowISO() });
  }

  async function clearPending(key) {
    try { await DB.del('sync_pending', key); } catch (e) { /* 없으면 무시 */ }
  }

  /** 로컬 저장/수정 — 동기화가 켜져 있을 때만 업로드 대기열에 넣는다. */
  async function noteLocal(itemType, itemId) {
    if (!state.enabled || !state.roomKey || !itemId) return;
    try {
      await markPending(itemType, itemId);
      await DB.del('sync_tombstones', keyOf(itemType, itemId));
      await refreshPending();
    } catch (e) { /* 저장 자체를 막지 않는다 */ }
    scheduleSync(PUSH_DEBOUNCE_MS);
    notify();
  }

  /** 로컬 영구 삭제 — 삭제 표시(tombstone)를 남겨 다른 기기에도 지운다. */
  async function noteDeleted(itemType, itemId, at) {
    if (!state.enabled || !state.roomKey || !itemId) return;
    const when = at || U.nowISO();
    const key = keyOf(itemType, itemId);
    try {
      await DB.put('sync_tombstones', { key: key, itemType: itemType, itemId: itemId, at: when });
      await DB.put('sync_pending', { key: key, itemType: itemType, itemId: itemId, at: when });
      await refreshPending();
    } catch (e) { /* noop */ }
    scheduleSync(PUSH_DEBOUNCE_MS);
    notify();
  }

  /** 이 기기의 현재 데이터 전부를 올린다(처음 연결·복원 직후). */
  async function markAllLocal() {
    const types = Object.keys(STORES);
    for (let i = 0; i < types.length; i++) {
      const type = types[i];
      const records = await DB.getAll(STORES[type]);
      for (const rec of records) {
        if (rec && rec.id) await markPending(type, rec.id);
      }
    }
    const tombs = await DB.getAll('sync_tombstones');
    for (const t of tombs) {
      await DB.put('sync_pending', { key: t.key, itemType: t.itemType, itemId: t.itemId, at: t.at || U.nowISO() });
    }
    await refreshPending();
  }

  /** 백업 복원 직후 — 복원된 내용을 다시 올릴 수 있게 대기열을 새로 만든다. */
  async function resetLocalSnapshot() {
    if (!state.enabled || !state.roomKey) return;
    try {
      const olds = await DB.getAll('sync_pending');
      for (const p of olds) await DB.del('sync_pending', p.key);
      const types = Object.keys(STORES);
      for (let i = 0; i < types.length; i++) {
        const records = await DB.getAll(STORES[types[i]]);
        for (const rec of records) {
          if (!rec || !rec.id) continue;
          await markPending(types[i], rec.id);
          await DB.del('sync_tombstones', keyOf(types[i], rec.id));
        }
      }
      const tombs = await DB.getAll('sync_tombstones');
      for (const t of tombs) {
        await DB.put('sync_pending', { key: t.key, itemType: t.itemType, itemId: t.itemId, at: t.at || U.nowISO() });
      }
      await refreshPending();
    } catch (e) { /* noop */ }
    scheduleSync(600, { full: true });
  }

  /* ---------------- 서버 통신 ---------------- */
  async function restGet(query) {
    const res = await fetch(BASE + '/rest/v1/' + TABLE + query, {
      method: 'GET',
      headers: headers(),
      cache: 'no-store'
    });
    if (!res.ok) throw HttpError(res.status, await safeText(res));
    return res.json();
  }

  async function restUpsert(rows) {
    const res = await fetch(BASE + '/rest/v1/' + TABLE, {
      method: 'POST',
      headers: headers({
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      }),
      body: JSON.stringify(rows),
      cache: 'no-store'
    });
    if (!res.ok) throw HttpError(res.status, await safeText(res));
  }

  async function pullRows(sinceIso) {
    const out = [];
    let offset = 0;
    for (;;) {
      let q = '?select=item_type,item_id,payload,updated_at,deleted' +
        '&order=item_type.asc,item_id.asc' +
        '&limit=' + PAGE_SIZE + '&offset=' + offset;
      if (sinceIso) {
        const since = new Date(ms(sinceIso) - OVERLAP_MS).toISOString();
        q += '&updated_at=gt.' + encodeURIComponent(since);
      }
      const rows = await restGet(q);
      if (!Array.isArray(rows) || !rows.length) break;
      out.push.apply(out, rows);
      if (rows.length < PAGE_SIZE) break;
      offset += rows.length;
    }
    return out;
  }

  /** 원격 행을 LWW로 병합. 반환값은 실제로 이 기기 데이터가 바뀐 건수. */
  async function mergeRows(rows) {
    const map = Object.create(null);
    let changed = 0;
    for (const row of rows) {
      if (!row || !row.item_type || !row.item_id) continue;
      const type = row.item_type;
      const store = STORES[type];
      if (!store) continue;
      const key = keyOf(type, row.item_id);
      const remoteAt = toIso(row.updated_at);
      map[key] = remoteAt;

      const rec = await DB.get(store, row.item_id);
      const tomb = await DB.get('sync_tombstones', key);
      const localAt = rec ? (rec.updatedAt || rec.createdAt || '') : (tomb ? tomb.at : '');
      const remoteMs = ms(remoteAt);
      const localMs = ms(localAt);
      // 영구 삭제: 지출 외 타입은 deleted=true 자체가 삭제, 지출은 __deleted 표시가 있을 때만 완전 삭제
      // (지출은 휴지통도 deleted=true + 실제 기록 payload로 동기화한다.)
      const tombPayload = !!row.payload && row.payload.__deleted === true;
      const isHardDelete = !!row.deleted && (type !== 'expense' || !row.payload || tombPayload);

      if (!localAt || remoteMs > localMs) {
        // 원격이 더 최신 — 그대로 반영
        if (isHardDelete) {
          if (rec) { await DB.del(store, row.item_id); changed++; }
          await DB.put('sync_tombstones', { key: key, itemType: type, itemId: row.item_id, at: remoteAt });
          await clearPending(key);
        } else if (row.payload) {
          const next = Object.assign({}, row.payload);
          if (!next.id) next.id = row.item_id;
          if (!next.updatedAt) next.updatedAt = remoteAt;
          await DB.put(store, next);
          if (tomb) await DB.del('sync_tombstones', key);
          await clearPending(key);
          changed++;
        }
      } else if (remoteMs === localMs && remoteMs > 0) {
        // 같은 시점 — 이미 같은 내용으로 본다. 남아 있는 삭제 표시만 정리.
        if (!isHardDelete && tomb) await DB.del('sync_tombstones', key);
      } else if (remoteMs < localMs) {
        // 이 기기가 더 최신 — 다시 올린다
        await markPending(type, row.item_id);
      }
    }
    remoteMap = map;
    return changed;
  }

  async function pushPending() {
    const list = await DB.getAll('sync_pending');
    if (!list || !list.length) return 0;
    const items = [];
    for (const p of list) {
      const store = STORES[p.itemType];
      if (!store) { await clearPending(p.key); continue; }
      const rec = await DB.get(store, p.itemId);
      const tomb = await DB.get('sync_tombstones', p.key);
      let row = null;
      if (rec) {
        row = {
          room_key: state.roomKey,
          item_type: p.itemType,
          item_id: p.itemId,
          payload: rec,
          updated_at: rec.updatedAt || rec.createdAt || U.nowISO(),
          deleted: p.itemType === 'expense' && !!rec.deleted
        };
      } else if (tomb) {
        // 서버의 payload는 NOT NULL — 삭제 표시는 최소 객체(__deleted)로 보낸다.
        row = {
          room_key: state.roomKey,
          item_type: p.itemType,
          item_id: p.itemId,
          payload: { __deleted: true, id: p.itemId },
          updated_at: tomb.at || U.nowISO(),
          deleted: true
        };
      } else {
        await clearPending(p.key);
        continue;
      }
      const remoteAt = remoteMap && remoteMap[p.key];
      if (remoteAt && ms(remoteAt) > ms(row.updated_at)) {
        // 서버가 더 최신 — 다음 pull에서 병합되므로 올리지 않는다
        await clearPending(p.key);
        continue;
      }
      items.push({ p: p, row: row });
    }

    let pushed = 0;
    for (let i = 0; i < items.length; i += PUSH_CHUNK) {
      const slice = items.slice(i, i + PUSH_CHUNK);
      await restUpsert(slice.map((x) => x.row));
      pushed += slice.length;
      for (const x of slice) {
        const cur = await DB.get('sync_pending', x.p.key);
        if (cur && cur.at === x.p.at) await DB.del('sync_pending', x.p.key);
      }
    }
    return pushed;
  }

  /* ---------------- 한 번의 동기화 ---------------- */
  function friendlyError(e) {
    if (!navigator.onLine) return '오프라인 상태입니다. 온라인이 되면 자동으로 다시 시도합니다.';
    if (e && (e.status === 401 || e.status === 403)) {
      return '가족 코드로 서버에 접근할 수 없습니다. 코드를 확인한 뒤 다시 연결해 주세요.';
    }
    if (e && e.status === 400) {
      return '서버가 동기화 요청을 거부했습니다. 잠시 후 다시 시도합니다.';
    }
    if (e instanceof TypeError || /Failed to fetch|NetworkError|Load failed|Network request failed/i.test(String(e && e.message))) {
      return '서버에 연결할 수 없습니다. 잠시 후 자동으로 다시 시도합니다.';
    }
    return (e && e.message) ? '동기화 오류: ' + e.message : '동기화 오류가 발생했습니다.';
  }

  async function runSyncInner(opts) {
    opts = opts || {};
    if (!state.enabled || !state.roomKey) return { skipped: 'off' };
    if (!navigator.onLine) { notify(); return { skipped: 'offline' }; }
    state.syncing = true;
    state.lastError = null;
    notify();
    const startedAt = U.nowISO();
    let pulled = 0;
    let pushed = 0;
    try {
      const rows = await pullRows(opts.full ? null : state.lastPulledAt);
      pulled = await mergeRows(rows);
      if (pulled) {
        await Store.reload();
        Store.touch();
      }
      if (opts.pushAll) await markAllLocal();
      pushed = await pushPending();
      state.lastSyncAt = U.nowISO();
      state.lastError = null;
      await saveConfig({ lastSyncAt: state.lastSyncAt, lastPulledAt: startedAt });
    } catch (e) {
      state.lastError = friendlyError(e);
    } finally {
      state.syncing = false;
      await refreshPending();
      notify();
    }
    return { pulled: pulled, pushed: pushed, error: state.lastError };
  }

  /** 동기화 실행 — 동시 요청은 순서대로 처리한다. */
  function runSync(opts) {
    const run = () => runSyncInner(opts);
    chain = chain.then(run, run);
    return chain;
  }

  function scheduleSync(delay, opts) {
    if (!state.enabled || !state.roomKey) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { runSync(opts || {}); }, typeof delay === 'number' ? delay : PUSH_DEBOUNCE_MS);
  }

  /** 수동/버튼 동기화 — 전체 pull로 놓친 변경까지 확인한다. */
  function syncNow(opts) {
    opts = opts || {};
    return runSync({ full: opts.full !== false, pushAll: !!opts.pushAll });
  }

  /* ---------------- 연결 / 해제 ---------------- */
  function normalizeCode(v) {
    return String(v || '').trim().toLowerCase().replace(/\s+/g, '');
  }

  function newCode() {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789'; // 0·1·i·l·o 처럼 헷갈리는 글자 제외
    const n = 8;
    const buf = new Uint32Array(n);
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(buf);
    } else {
      for (let i = 0; i < n; i++) buf[i] = Math.floor(Math.random() * 4294967296);
    }
    let s = '';
    for (let i = 0; i < n; i++) s += chars.charAt(buf[i] % chars.length);
    return 'tupo-' + s.slice(0, 4) + '-' + s.slice(4);
  }

  async function connect(rawCode) {
    const code = normalizeCode(rawCode);
    if (code.length < 8) throw new Error('가족 코드는 8자 이상이어야 합니다.');
    if (!/^[a-z0-9._-]+$/.test(code)) throw new Error('가족 코드에는 영문 소문자·숫자·- _ . 만 쓸 수 있습니다.');
    if (!navigator.onLine) throw new Error('인터넷에 연결된 상태에서 가족 코드를 연결해 주세요.');

    // 연결 전 자동 백업 — 병합으로 이 기기 데이터가 바뀌기 전에 보관한다.
    await Store.createBackup('auto');

    remoteMap = null;
    await saveConfig({ enabled: true, roomKey: code, lastSyncAt: null, lastPulledAt: null });
    state.lastError = null;
    const res = await runSync({ full: true, pushAll: true });
    if (state.lastError) throw new Error(state.lastError);
    return res;
  }

  async function disconnect() {
    await saveConfig({ enabled: false, lastSyncAt: null, lastPulledAt: null });
    state.lastError = null;
    remoteMap = null;
    clearTimeout(syncTimer);
    await refreshPending();
    notify();
  }

  /* ---------------- 자동 실행 ---------------- */
  function tick() {
    if (!state.enabled || state.syncing || !navigator.onLine) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    tickCount++;
    // 평소에는 증분 pull, 5분에 한 번은 전체 pull로 기기 시계 오차를 보정한다.
    runSync({ full: tickCount % 33 === 0 });
  }

  function bindEvents() {
    if (bound) return;
    bound = true;
    global.addEventListener('online', () => { notify(); if (state.enabled) scheduleSync(80, { full: true }); });
    global.addEventListener('offline', () => { notify(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        if (state.enabled) scheduleSync(250, { full: false });
      }
      notify();
    });
    global.addEventListener('focus', () => { if (state.enabled) scheduleSync(600, { full: false }); });
    clearInterval(pollTimer);
    pollTimer = setInterval(tick, POLL_MS);
  }

  function init() {
    applyConfig(config());
    bindEvents();
    refreshPending().then(notify);
    if (state.enabled && navigator.onLine) scheduleSync(700, { full: true });
    notify();
  }

  /* ---------------- 화면 조각 ---------------- */
  function chipHtml() {
    const s = statusInfo();
    return '<button type="button" class="sync-chip ' + s.key + '" id="sync-chip" aria-label="동기화: ' + U.esc(s.text) + '">' +
      '<span class="sc-dot"></span>' +
      '<span class="sc-label">' + U.esc(s.label) + '</span>' +
      '<span class="sc-text">' + U.esc(s.text) + '</span>' +
      (s.key === 'error' ? '<span class="sc-link">설정</span>' : '') +
      '</button>';
  }

  function patchDom() {
    if (typeof document === 'undefined') return;
    const s = statusInfo();
    const chip = document.getElementById('sync-chip');
    if (chip) {
      chip.className = 'sync-chip ' + s.key;
      const label = chip.querySelector('.sc-label');
      const text = chip.querySelector('.sc-text');
      if (label) label.textContent = s.label;
      if (text) text.textContent = s.text;
    }
    const head = document.getElementById('sync-state-text');
    if (head) head.textContent = headline(s);
    const badge = document.getElementById('sync-state-label');
    if (badge) { badge.className = 'badge ' + s.cls; badge.textContent = s.label; }
    const detail = document.getElementById('sync-state-detail');
    if (detail) detail.textContent = s.detail;
    const pendingEl = document.getElementById('sync-pending');
    if (pendingEl) pendingEl.textContent = state.pending + '건';
    const lastEl = document.getElementById('sync-last');
    if (lastEl) lastEl.textContent = state.lastSyncAt ? U.fmtDateTime(state.lastSyncAt) : '아직 없음';
  }

  global.Sync = {
    BASE: BASE, API_KEY: API_KEY, TABLE: TABLE, STORES: STORES, POLL_MS: POLL_MS,
    state: state,
    init: init,
    statusInfo: statusInfo,
    headline: headline,
    chipHtml: chipHtml,
    patchDom: patchDom,
    onChange: onChange,
    newCode: newCode,
    normalizeCode: normalizeCode,
    connect: connect,
    disconnect: disconnect,
    syncNow: syncNow,
    scheduleSync: scheduleSync,
    noteLocal: noteLocal,
    noteDeleted: noteDeleted,
    markAllLocal: markAllLocal,
    resetLocalSnapshot: resetLocalSnapshot,
    refreshPending: refreshPending
  };
})(window);
