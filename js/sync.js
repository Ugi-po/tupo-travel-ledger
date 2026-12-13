/* 투포 여행 가계부 — 가족 코드(2인) 실시간 동기화
 *
 * 오프라인 우선: 저장·수정·삭제는 언제나 이 기기의 IndexedDB에 먼저 반영되고,
 * 동기화가 켜져 있으면 Supabase(PostgREST)에 증분 upsert 한다.
 * - 충돌: updatedAt(ISO) 최신 우선(Last-Write-Wins), 삭제도 deleted 표시로 동기화
 * - 자동: 온라인 복귀·앱 복귀(visibilitychange) 시 즉시, 화면이 보이는 동안 9초 주기 pull
 * - 연결 전 createBackup('auto')로 이 기기 데이터를 먼저 백업한다.
 *
 * v1.10.0 (정합성·데이터 안전):
 * - R1 복원 모드 3택(①이 기기만 · ②모든 기기 · ③새 코드) + 재연결(병합/덮어쓰기)
 * - R3 삭제가 이긴 수정 내용을 후보(savedPayload) 1건 보관 → 휴지통에서 복구
 * - R5 시간 기준을 서버 값으로: lastPulledAt=결과 max, 업로드 updated_at은 그보다 1ms 뒤
 * - R7 가족 코드를 바꾸면 이전 방의 대기·삭제 표시를 새 방으로 넘기지 않는다
 * - 개선10 연결 실패 시 enabled=false 롤백(폴링이 계속 실패하지 않도록)
 */
(function (global) {
  'use strict';

  const BASE = 'https://uvhzaztkalypcsatwhfo.supabase.co';
  const API_KEY = 'sb_publishable_irYsRq-TXqadBneN2u7LVA_5okcqa3m';
  const TABLE = 'tupo_sync_items';
  const STORES = { travel: 'travels', expense: 'expenses', card: 'cards', category: 'categories' };
  const TYPES = ['travel', 'expense', 'card', 'category'];
  const POLL_MS = 9000;          // 화면이 보이고 온라인일 때 pull 주기
  const OVERLAP_MS = 30000;      // 기기 시계 오차·경합을 흡수하는 겹침 구간
  const PUSH_DEBOUNCE_MS = 900;  // 입력 직후 업로드
  const PAGE_SIZE = 1000;
  const PUSH_CHUNK = 100;
  let RESTORE_RETRY_MS = [9000, 30000, 90000]; // 복원 push 실패 재시도 간격(테스트에서 줄일 수 있음)

  const state = {
    enabled: false,
    roomKey: null,
    lastSyncAt: null,
    lastPulledAt: null,
    lastError: null,
    pending: 0,
    syncing: false,
    restoring: false,   // 복원 절차 진행 중 — 폴링·수동 동기화·자동 백업을 멈춘다
    restore: null       // settings.sync.restore — {mode, at, phase}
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

  function isoAt(t) { return new Date(t).toISOString(); }

  function sleep(msDelay) {
    return new Promise((resolve) => setTimeout(resolve, msDelay));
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
    const r = cfg && cfg.restore;
    state.restore = r && typeof r === 'object' ? r : null;
    state.restoring = !!(state.restore && state.restore.phase && state.restore.phase !== 'done');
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

  /** 복원 뒤 동기화를 끈 상태인지 — 설정·홈에 「동기화 꺼짐(복원됨)」 배지를 계속 보여 준다 */
  function restoredInfo() {
    const c = config();
    if (!c || c.enabled || !c.restoredAt) return null;
    return { at: c.restoredAt, mode: c.mode || '①' };
  }

  /* ---------------- 상태 ---------------- */
  function statusInfo() {
    if (!state.enabled) {
      const restored = restoredInfo();
      if (restored) {
        return {
          key: 'off', label: '꺼짐', text: '동기화 꺼짐(복원됨)', cls: 'gray',
          detail: U.fmtDateTime(restored.at) + ' 복원 뒤 동기화를 끈 상태입니다. 다시 켜면 두 기기 기록을 병합합니다.'
        };
      }
      return {
        key: 'off', label: '꺼짐', text: '이 기기만 사용', cls: 'gray',
        detail: '가족 코드로 연결하면 두 기기가 같은 여행 장부를 함께 씁니다.'
      };
    }
    if (state.restoring) {
      return { key: 'syncing', label: '복원 중', text: '복원 절차 진행 중', cls: 'amber', detail: '복원이 끝날 때까지 자동 동기화를 잠시 멈춥니다.' };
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
    if (s.key === 'off') return restoredInfo() ? '꺼짐 · 복원됨' : '꺼짐 · 이 기기만 사용';
    if (s.key === 'error') return '동기화 오류';
    if (s.key === 'offline') return '오프라인 대기';
    if (s.key === 'syncing') return state.restoring ? '복원 중…' : '동기화 중…';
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
      // 다시 고쳤으니 삭제 표시(와 그 안의 충돌 후보)는 파기한다(R3 파기 ①).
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
      const prev = await DB.get('sync_tombstones', key);
      const next = { key: key, itemType: itemType, itemId: itemId, at: when };
      // 같은 key의 후보(1건)는 유지하고 삭제 시각만 새로 맞춘다.
      if (prev && prev.savedPayload) next.savedPayload = prev.savedPayload;
      await DB.put('sync_tombstones', next);
      await DB.put('sync_pending', { key: key, itemType: itemType, itemId: itemId, at: when });
      await refreshPending();
    } catch (e) { /* noop */ }
    scheduleSync(PUSH_DEBOUNCE_MS);
    notify();
  }

  /** 이 기기의 현재 데이터 전부를 올린다(처음 연결·복원 직후). */
  async function markAllLocal() {
    for (let i = 0; i < TYPES.length; i++) {
      const type = TYPES[i];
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
      for (const type of TYPES) {
        const records = await DB.getAll(STORES[type]);
        for (const rec of records) {
          if (!rec || !rec.id) continue;
          await markPending(type, rec.id);
          await DB.del('sync_tombstones', keyOf(type, rec.id));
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

  /** payload 없이 항목 메타만 전부 읽는다(복원 절차 ②·마지막 대조). */
  async function pullMeta() {
    const out = [];
    let offset = 0;
    for (;;) {
      const q = '?select=item_type,item_id,updated_at,deleted' +
        '&order=item_type.asc,item_id.asc' +
        '&limit=' + PAGE_SIZE + '&offset=' + offset;
      const rows = await restGet(q);
      if (!Array.isArray(rows) || !rows.length) break;
      out.push.apply(out, rows);
      if (rows.length < PAGE_SIZE) break;
      offset += rows.length;
    }
    return out;
  }

  function metaMaxOf(rows) {
    let max = 0;
    (rows || []).forEach((r) => { const t = ms(r && r.updated_at); if (t > max) max = t; });
    return max;
  }

  async function localKeySet() {
    const set = new Set();
    for (const type of TYPES) {
      const records = await DB.getAll(STORES[type]);
      (records || []).forEach((r) => { if (r && r.id) set.add(keyOf(type, r.id)); });
    }
    return set;
  }

  /**
   * 삭제가 이겨서 버려지는 수정 내용을 tombstone에 1건 보관(R3 C5 v2).
   * key당 1건 — 다시 충돌이 오면 최신 payload로 덮는다. tombstone의 at(삭제 시각)은 건드리지 않는다.
   */
  async function saveCandidate(key, type, itemId, payload) {
    if (!payload) return;
    const tomb = await DB.get('sync_tombstones', key);
    const base = tomb || { key: key, itemType: type, itemId: itemId, at: U.nowISO() };
    const next = Object.assign({}, base, { savedPayload: Object.assign({}, payload) });
    await DB.put('sync_tombstones', next);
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
          // (b) 원격 완전 삭제가 이 기기의 '아직 안 올라간 수정'을 지울 때만 후보 보관.
          //     pending이 아니면 정상 삭제 경로이므로 보관하지 않는다(후보는 충돌만 가리켜야 한다).
          //     ③ 이미 이 기기에 tombstone이 있던 상태(양쪽 모두 삭제)에서는 후보를 남기지 않는다.
          let candidate = null;
          if (rec && !rec.deleted && !tomb) {
            const pend = await DB.get('sync_pending', key);
            if (pend) candidate = Object.assign({}, rec);
          }
          if (rec) { await DB.del(store, row.item_id); changed++; }
          const nextTomb = { key: key, itemType: type, itemId: row.item_id, at: remoteAt };
          if (candidate) nextTomb.savedPayload = candidate;
          await DB.put('sync_tombstones', nextTomb);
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
        // (a) 이 기기의 삭제(tombstone)가 상대 수정을 이겼다 — 버려지는 상대 수정 내용을 후보로 1건 보관.
        if (!rec && tomb && !isHardDelete && row.payload && row.payload.__deleted !== true) {
          await saveCandidate(key, type, row.item_id, row.payload);
        }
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
      let rec = await DB.get(store, p.itemId);
      const tomb = await DB.get('sync_tombstones', p.key);
      let row = null;
      const recMs = ms(rec ? (rec.updatedAt || rec.createdAt) : (tomb ? tomb.at : ''));
      const remoteAt = remoteMap && remoteMap[p.key];
      if (remoteAt && ms(remoteAt) > recMs) {
        // 서버가 더 최신 — 다음 pull에서 병합되므로 올리지 않는다
        await clearPending(p.key);
        continue;
      }
      // R5-b: 업로드 updated_at = max(레코드, 원격+1ms, lastPulledAt+1ms) — 동률·시계 오차에서도 내 기록이 잡히게.
      const lastPulledMs = ms(state.lastPulledAt);
      const stamp = Math.max(recMs || Date.now(), remoteAt ? ms(remoteAt) + 1 : 0, lastPulledMs ? lastPulledMs + 1 : 0);
      const stampIso = isoAt(stamp);
      if (rec) {
        if (stamp > recMs) {
          rec = Object.assign({}, rec, { updatedAt: stampIso });
          await DB.put(store, rec);
          const mem = (Store.state[store] || []).find((x) => x && x.id === rec.id);
          if (mem) mem.updatedAt = stampIso;
        }
        row = {
          room_key: state.roomKey,
          item_type: p.itemType,
          item_id: p.itemId,
          payload: rec,                        // savedPayload(충돌 후보)는 tombstone에만 있고 업로드에 넣지 않는다
          updated_at: rec.updatedAt || rec.createdAt || stampIso,
          deleted: p.itemType === 'expense' && !!rec.deleted
        };
      } else if (tomb) {
        // 서버의 payload는 NOT NULL — 삭제 표시는 최소 객체(__deleted)로 보낸다.
        row = {
          room_key: state.roomKey,
          item_type: p.itemType,
          item_id: p.itemId,
          payload: { __deleted: true, id: p.itemId },
          updated_at: stampIso || tomb.at || U.nowISO(),
          deleted: true
        };
      } else {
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
        // 충돌 후보 복구로 올린 항목은 push가 끝난 뒤에야 tombstone을 지운다(실패 시 후보 유지).
        const tomb = await DB.get('sync_tombstones', x.p.key);
        if (tomb && tomb.restoring) await DB.del('sync_tombstones', x.p.key);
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
    if (state.restoring) return { skipped: 'restoring' };
    if (!navigator.onLine) { notify(); return { skipped: 'offline' }; }
    state.syncing = true;
    state.lastError = null;
    notify();
    let pulled = 0;
    let pushed = 0;
    try {
      const rows = await pullRows(opts.full ? null : state.lastPulledAt);
      const resultMax = metaMaxOf(rows);
      pulled = await mergeRows(rows);
      // R5-a: lastPulledAt = max(기존, 이번 pull 결과 max(updated_at)) — 결과 0건이면 그대로 둔다.
      const pulledMs = Math.max(ms(state.lastPulledAt), resultMax);
      if (pulled) {
        await Store.reload();
        Store.touch();
      }
      if (opts.pushAll) await markAllLocal();
      pushed = await pushPending();
      state.lastSyncAt = U.nowISO();
      state.lastError = null;
      await saveConfig({ lastSyncAt: state.lastSyncAt, lastPulledAt: pulledMs ? isoAt(pulledMs) : null });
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
    if (state.restoring) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { runSync(opts || {}); }, typeof delay === 'number' ? delay : PUSH_DEBOUNCE_MS);
  }

  /** 수동/버튼 동기화 — 전체 pull로 놓친 변경까지 확인한다. */
  function syncNow(opts) {
    opts = opts || {};
    if (state.restoring) return Promise.resolve({ skipped: 'restoring' });
    return runSync({ full: opts.full !== false, pushAll: !!opts.pushAll });
  }

  /* ---------------- R1 · 복원 모드 ---------------- */
  /** ② 모드 확인 시트용 미리보기 — 백업 이후 상대 기기에서 추가한 항목 수 */
  async function previewRestore(payload) {
    if (!state.enabled || !state.roomKey || !navigator.onLine) return { ok: false };
    try {
      const meta = await pullMeta();
      const backupKeys = new Set();
      TYPES.forEach((type) => {
        (payload[STORES[type]] || []).forEach((r) => { if (r && r.id) backupKeys.add(keyOf(type, r.id)); });
      });
      const remoteOnly = meta.filter((r) => r && r.item_type && r.item_id && !backupKeys.has(keyOf(r.item_type, r.item_id)));
      const deleteCount = remoteOnly.filter((r) => !r.deleted).length;
      return { ok: true, remoteOnly: remoteOnly, deleteCount: deleteCount, metaMax: metaMaxOf(meta) };
    } catch (e) {
      return { ok: false, error: friendlyError(e) };
    }
  }

  /**
   * 복원 절차 한 바퀴 (② 모드 ①~⑦).
   * - ② pullMeta → metaMax, remoteOnly(서버 key − 로컬 key)
   * - ③ bumpAt = max(restoreAt, metaMax + 1ms)
   * - ④ 복원 4스토어 전 레코드 updatedAt ← bumpAt (스토어별 write 1회)
   * - ⑤ remoteOnly마다 tombstone(at: bumpAt) + pending (skipRemoteTombstones면 생략=덮어쓰기)
   * - ⑥ pushAll → 성공 후 lastPulledAt ← 마지막 meta max + 1ms
   */
  async function restorePass(opts) {
    opts = opts || {};
    const restoreMs = ms(opts.at) || Date.now();
    const meta1 = await pullMeta();
    const metaMax = metaMaxOf(meta1);
    const bumpAt = Math.max(restoreMs, metaMax + 1);
    const bumpIso = isoAt(bumpAt);

    // ④ 복원된 전 레코드를 bumpAt으로 올린다 — 서버의 어떤 값보다 새롭게 해 복원이 덮이지 않게.
    for (const type of TYPES) {
      const records = await DB.getAll(STORES[type]);
      if (!records || !records.length) continue;
      await DB.write(STORES[type], (tx, s) => {
        records.forEach((r) => {
          if (!r || !r.id) return;
          s[STORES[type]].put(Object.assign({}, r, { updatedAt: bumpIso }));
        });
      });
    }

    // ⑤ 백업에 없던 원격 행은 이 기기에서 삭제됐다고 알린다(덮어쓰기 모드에서는 생략).
    if (!opts.skipRemoteTombstones) {
      const localKeys = await localKeySet();
      const remoteOnly = meta1.filter((r) => r && r.item_type && r.item_id && !localKeys.has(keyOf(r.item_type, r.item_id)));
      for (const r of remoteOnly) {
        const key = keyOf(r.item_type, r.item_id);
        await DB.put('sync_tombstones', { key: key, itemType: r.item_type, itemId: r.item_id, at: bumpIso });
        await DB.put('sync_pending', { key: key, itemType: r.item_type, itemId: r.item_id, at: bumpIso });
      }
    }

    // ⑥ 전부 올리고, 성공했을 때만 lastPulledAt을 meta 최대값 + 1ms로 민다.
    remoteMap = null;
    await markAllLocal();
    await pushPending();

    const meta2 = await pullMeta();
    const lastMeta = Math.max(metaMaxOf(meta2), bumpAt);
    await saveConfig({ lastPulledAt: isoAt(lastMeta + 1), lastSyncAt: U.nowISO() });
    await Store.reload();
    Store.touch();
    return { bumpAt: bumpAt, meta: meta2, lastMeta: lastMeta };
  }

  async function restoreRunning(opts) {
    const atIso = opts.at;
    state.restoring = true;
    state.lastError = null;
    await saveConfig({ restore: { mode: '②', at: atIso, phase: 'prepare' } });
    notify();
    let lastErr = null;
    for (let attempt = 0; attempt <= RESTORE_RETRY_MS.length; attempt++) {
      if (attempt > 0) {
        await saveConfig({ restore: { mode: '②', at: atIso, phase: 'push', attempt: attempt } });
        await sleep(RESTORE_RETRY_MS[attempt - 1]);
      }
      try {
        await restorePass(opts);
        lastErr = null;
        break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (lastErr) {
      // 부분 실패 — 잠금(restoring)과 phase:'push'를 유지하고, lastPulledAt도 그대로 둔다.
      // 앱을 닫았다 열면(init) phase !== 'done'이라 이어서 재개한다.
      state.lastError = friendlyError(lastErr);
      await saveConfig({ restore: { mode: '②', at: atIso, phase: 'push' } });
      state.restoring = true;
      notify();
      return { ok: false, error: state.lastError };
    }
    await saveConfig({ restore: { mode: '②', at: atIso, phase: 'done' } });
    state.restoring = false;
    await refreshPending();
    notify();
    // ⑦ 복원이 끝나면 평소 증분 pull로 돌아간다.
    await runSync({ full: false });
    return { ok: true };
  }

  /**
   * 백업으로 복원한 뒤 동기화 처리 방식(①·②·③)을 적용한다.
   * ① 이 기기만: 동기화를 끄고 복원된 시각·모드를 남긴다(설정·홈에 배지).
   * ② 모든 기기: 복원 내용을 서버 기준으로 올리고, 백업에 없던 원격 행은 삭제 표시.
   * ③ 새 가족 코드: 새 방을 만들어 이 기기 데이터를 올린다(서버가 비어 있어 ②③⑤ 불필요).
   */
  async function applyRestoreMode(mode, opts) {
    opts = opts || {};
    const at = opts.at || U.nowISO();
    if (mode === '①') {
      remoteMap = null;
      clearTimeout(syncTimer);
      await saveConfig({
        enabled: false, lastSyncAt: null, lastPulledAt: null,
        restoredAt: at, mode: '①', restore: null, reconnectMode: null
      });
      state.restoring = false;
      state.lastError = null;
      state.syncing = false;
      await refreshPending();
      notify();
      return { mode: '①', ok: true };
    }
    if (mode === '②') {
      return Object.assign({ mode: '②' }, await restoreRunning({ at: at }));
    }
    if (mode === '③') {
      const code = opts.roomKey || newCode();
      const res = await connect(code);
      return Object.assign({ mode: '③', ok: true, roomKey: code }, res || {});
    }
    throw new Error('알 수 없는 복원 모드입니다.');
  }

  /** 앱을 다시 열었을 때 끝나지 않은 ② 복원 절차를 이어서 재개한다. */
  async function resumeRestore() {
    const r = state.restore;
    if (!r || r.phase === 'done') return null;
    if (!state.enabled || !state.roomKey || !navigator.onLine) return null;
    return restoreRunning({ at: r.at });
  }

  /* ---------------- R3 · 충돌 후보 복구 ---------------- */
  async function conflictCount() {
    try { return await Store.conflictCount(); } catch (e) { return 0; }
  }

  async function conflictCandidates() {
    try { return await Store.conflictCandidates(); } catch (e) { return []; }
  }

  /**
   * 후보 복구 — savedPayload를 지금보다 새 시각으로 저장하고, push가 성공한 뒤에 tombstone을 지운다.
   * (실패하면 후보·대기열을 그대로 두고 다시 시도할 수 있다.)
   */
  async function restoreConflict(key) {
    const tomb = await DB.get('sync_tombstones', key);
    if (!tomb || !tomb.savedPayload) throw new Error('복구할 항목을 찾을 수 없습니다.');
    const store = STORES[tomb.itemType];
    if (!store) throw new Error('복구할 수 없는 항목입니다.');
    const payload = Object.assign({}, tomb.savedPayload);
    if (!payload.id) payload.id = tomb.itemId;
    const remoteMs = ms(remoteMap && remoteMap[key]);
    const stamp = Math.max(Date.now(), remoteMs + 1, ms(state.lastPulledAt) + 1);
    payload.updatedAt = isoAt(stamp);
    if (tomb.itemType === 'expense') { payload.deleted = 0; payload.deletedAt = null; }
    await DB.put(store, payload);
    await DB.put('sync_pending', { key: key, itemType: tomb.itemType, itemId: tomb.itemId, at: payload.updatedAt });
    await DB.put('sync_tombstones', Object.assign({}, tomb, { restoring: true }));
    await Store.reload();
    Store.touch();
    await refreshPending();
    notify();
    if (state.enabled && state.roomKey) {
      const res = await runSync({ full: false });
      if (res && res.error) throw new Error(res.error);
    } else {
      await DB.del('sync_tombstones', key);
    }
    await Store.reload();
    Store.touch();
    return payload;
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

  /**
   * 가족 코드 연결. opts.reconnectMode: 'merge'(기본) | 'overwrite'
   * - R7: 코드가 바뀌면 이전 방의 sync_pending·sync_tombstones를 비운다(방 간 데이터 이동 방지).
   * - 개선10: 연결에 실패하면 enabled=false로 되돌린다(roomKey는 남겨 재시도할 수 있게).
   */
  async function connect(rawCode, opts) {
    opts = opts || {};
    const code = normalizeCode(rawCode);
    if (code.length < 8) throw new Error('가족 코드는 8자 이상이어야 합니다.');
    if (!/^[a-z0-9._-]+$/.test(code)) throw new Error('가족 코드에는 영문 소문자·숫자·- _ . 만 쓸 수 있습니다.');
    if (!navigator.onLine) throw new Error('인터넷에 연결된 상태에서 가족 코드를 연결해 주세요.');

    const prev = config();
    const prevCode = prev && prev.roomKey ? String(prev.roomKey) : null;
    const mode = opts.reconnectMode === 'overwrite' ? 'overwrite' : 'merge';

    // 연결 전 자동 백업 — 병합으로 이 기기 데이터가 바뀌기 전에 보관한다.
    await Store.createBackup('auto');

    if (prevCode && prevCode !== code) {
      // 이전 방의 대기·삭제 표시는 새 방으로 넘기지 않는다. 새 방 내용은 pushAll이 새로 만든다.
      await DB.write(['sync_pending', 'sync_tombstones'], (tx, s) => {
        s.sync_pending.clear();
        s.sync_tombstones.clear();
      });
    }

    remoteMap = null;
    await saveConfig({
      enabled: true, roomKey: code, lastSyncAt: null, lastPulledAt: null,
      restoredAt: null, mode: null, restore: null, reconnectMode: mode === 'overwrite' ? 'overwrite' : null
    });
    state.lastError = null;
    try {
      let res;
      if (mode === 'overwrite') {
        // 덮어쓰기 — ② 모드의 ①~④·⑥만 수행하고 ⑤(원격 전용 행 tombstone)는 생략한다.
        const out = await restoreRunning({ at: U.nowISO(), skipRemoteTombstones: true });
        if (!out.ok) throw new Error(out.error || '덮어쓰기에 실패했습니다.');
        res = { overwritten: true };
      } else {
        res = await runSync({ full: true, pushAll: true });
        if (state.lastError) throw new Error(state.lastError);
      }
      return res;
    } catch (e) {
      // 실패 롤백 — 켜진 채로 폴링이 계속 실패하지 않도록 끈다. 대기열은 다음 연결에서 재사용한다.
      await saveConfig({ enabled: false, lastSyncAt: null, lastPulledAt: null });
      state.lastError = friendlyError(e);
      notify();
      throw e;
    }
  }

  async function disconnect() {
    await saveConfig({ enabled: false, lastSyncAt: null, lastPulledAt: null, restoredAt: null, mode: null, restore: null });
    state.lastError = null;
    remoteMap = null;
    clearTimeout(syncTimer);
    await refreshPending();
    notify();
  }

  /* ---------------- 자동 실행 ---------------- */
  /** 자동 폴링·예약 동기화를 멈춘다(검증·복원 잠금처럼 수동으로만 돌릴 때). */
  function stopAuto() {
    clearInterval(pollTimer);
    clearTimeout(syncTimer);
  }

  function tick() {
    if (!state.enabled || state.syncing || state.restoring || !navigator.onLine) return;    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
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
    if (state.restoring && navigator.onLine) {
      // 끝나지 않은 복원 절차가 있으면 이어서 재개한다.
      setTimeout(() => { resumeRestore().catch(() => {}); }, 400);
    } else if (state.enabled && navigator.onLine) {
      scheduleSync(700, { full: true });
    }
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
    BASE: BASE, API_KEY: API_KEY, TABLE: TABLE, STORES: STORES, TYPES: TYPES, POLL_MS: POLL_MS, OVERLAP_MS: OVERLAP_MS,
    state: state,
    init: init,
    applyConfig: applyConfig,
    config: config,
    statusInfo: statusInfo,
    headline: headline,
    restoredInfo: restoredInfo,
    chipHtml: chipHtml,
    patchDom: patchDom,
    onChange: onChange,
    newCode: newCode,
    normalizeCode: normalizeCode,
    connect: connect,
    disconnect: disconnect,
    syncNow: syncNow,
    scheduleSync: scheduleSync,
    stopAuto: stopAuto,
    noteLocal: noteLocal,
    noteDeleted: noteDeleted,
    markAllLocal: markAllLocal,
    resetLocalSnapshot: resetLocalSnapshot,
    refreshPending: refreshPending,
    pullMeta: pullMeta,
    pullRows: pullRows,
    mergeRows: mergeRows,
    pushPending: pushPending,
    previewRestore: previewRestore,
    applyRestoreMode: applyRestoreMode,
    restorePass: restorePass,
    resumeRestore: resumeRestore,
    conflictCount: conflictCount,
    conflictCandidates: conflictCandidates,
    restoreConflict: restoreConflict,
    setRestoreRetryMs: function (arr) { if (Array.isArray(arr)) RESTORE_RETRY_MS = arr.slice(); },
    _internals: { saveCandidate: saveCandidate, localKeySet: localKeySet, metaMaxOf: metaMaxOf }
  };
})(window);
