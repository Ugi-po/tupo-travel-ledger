/* 투포 여행 가계부 — 데이터 저장소/집계/백업/가져오기·내보내기 */
(function (global) {
  'use strict';

  const DEFAULT_CATEGORIES = ['식비', '관광', '교통', '기념품', '쇼핑', '렌트카', '주유', '주차', '톨비', '현금', '기타', '비행기', '숙박'];
  const APP_SETTINGS_KEY = 'app';
  const MAX_SLOT_BACKUPS = 5;

  const state = {
    travels: [],
    expenses: [],
    cards: [],
    categories: [],
    settings: { key: APP_SETTINGS_KEY },
    backups: [],
    loaded: false
  };

  let changeListener = null;
  let autoTimer = null;
  let suppressAuto = 0;
  let backupInFlight = false;

  function defaultSettings() {
    return {
      key: APP_SETTINGS_KEY,
      lastDate: null,
      lastTime: null,
      lastPayer: '빅포',
      lastCurrency: 'JPY',
      lastPaymentMethod: 'card',
      lastCardId: null,
      lastTravelId: null,
      lastUsedCategoryByTravel: {},
      theme: 'system',
      backup: null,
      lastManualBackup: null,
      sync: null
    };
  }

  /* ---------------- 동기화 연동 ---------------- */
  // 저장은 언제나 로컬이 먼저다. 동기화가 켜져 있을 때만 Sync가 업로드 대기열을 기록한다.
  async function syncNote(type, id) {
    if (!global.Sync || !global.Sync.noteLocal) return;
    try { await global.Sync.noteLocal(type, id); } catch (e) { /* 동기화 실패가 저장을 막지 않는다 */ }
  }

  async function syncDelete(type, id, at) {
    if (!global.Sync || !global.Sync.noteDeleted) return;
    try { await global.Sync.noteDeleted(type, id, at); } catch (e) { /* noop */ }
  }

  async function reload() {
    const [travels, expenses, cards, categories, settingsList, backups] = await Promise.all([
      DB.getAll('travels'), DB.getAll('expenses'), DB.getAll('cards'),
      DB.getAll('categories'), DB.getAll('settings'), DB.getAll('backups')
    ]);
    state.travels = travels || [];
    state.expenses = expenses || [];
    state.cards = cards || [];
    state.categories = categories || [];
    state.backups = (backups || []).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const found = (settingsList || []).find((s) => s.key === APP_SETTINGS_KEY);
    state.settings = Object.assign(defaultSettings(), found || {});
    state.loaded = true;
    return state;
  }

  async function saveSettings(patch) {
    state.settings = Object.assign({}, state.settings, patch, { key: APP_SETTINGS_KEY });
    await DB.put('settings', state.settings);
  }

  function setting(key, fallback) {
    const v = state.settings[key];
    return v === undefined || v === null ? fallback : v;
  }

  function onChange(fn) { changeListener = fn; }

  function restoringNow() {
    return !!(global.Sync && global.Sync.state && global.Sync.state.restoring);
  }

  function noteChange() {
    if (suppressAuto > 0) return;
    // v1.10.0 (R1) — 복원 절차가 도는 동안에는 자동 백업을 시도하지 않는다(절차 중간 상태를 백업하지 않도록).
    if (restoringNow()) return;
    clearTimeout(autoTimer);
    autoTimer = setTimeout(() => {
      autoBackup('change').catch(() => {});
    }, 2000);
  }

  function touch() {
    noteChange();
    if (changeListener) {
      try { changeListener(); } catch (e) { /* 렌더 오류가 저장을 막지 않도록 */ }
    }
  }

  /* ---------------- 여행 ---------------- */
  function travel(id) { return state.travels.find((t) => t.id === id) || null; }

  function sortedTravels() {
    return state.travels.slice().sort((a, b) => {
      if (!!a.archived !== !!b.archived) return a.archived ? 1 : -1;
      return String(b.startDate).localeCompare(String(a.startDate));
    });
  }

  function travelStatus(t) {
    const today = U.todayISO();
    if (t.archived) return 'archived';
    if (t.startDate && today < t.startDate) return 'upcoming';
    if (t.endDate && today > t.endDate) return 'ended';
    return 'active';
  }

  /** 기준 환율 — fxUnit(예: 100) 단위 통화가 몇 원인지(fxRate). 입력이 없으면 null로 비운다. */
  function normalizeFx(data) {
    const currency = data && data.fxCurrency ? String(data.fxCurrency) : '';
    const rate = data ? U.num(data.fxRate) : null;
    const unit = data ? U.num(data.fxUnit) : null;
    if (!currency || rate === null || !isFinite(rate) || rate <= 0) {
      return { fxCurrency: null, fxRate: null, fxUnit: null };
    }
    return { fxCurrency: currency, fxRate: rate, fxUnit: unit && unit > 0 ? unit : 1 };
  }

  async function createTravel(data) {
    const now = U.nowISO();
    const fx = normalizeFx(data);
    const t = {
      id: U.uid('trv'),
      name: (data.name || '').trim() || '새 여행',
      country: (data.country || '').trim(),
      startDate: data.startDate || U.todayISO(),
      endDate: data.endDate || data.startDate || U.todayISO(),
      archived: data.archived ? 1 : 0,
      coverImage: data.coverImage || null,
      fxCurrency: fx.fxCurrency,
      fxRate: fx.fxRate,
      fxUnit: fx.fxUnit,
      createdAt: now,
      updatedAt: now
    };
    if (t.endDate < t.startDate) t.endDate = t.startDate;
    await DB.write(['travels', 'categories'], (tx, s) => {
      s.travels.put(t);
      DEFAULT_CATEGORIES.forEach((name, i) => {
        s.categories.put({
          id: U.uid('cat'), travelId: t.id, name: name, order: i,
          isDefault: 1, createdAt: now, updatedAt: now
        });
      });
    });
    await reload();
    await saveSettings({ lastTravelId: t.id });
    await syncNote('travel', t.id);
    const created = categoriesOf(t.id);
    for (const c of created) await syncNote('category', c.id);
    touch();
    return travel(t.id);
  }

  async function updateTravel(id, patch) {
    const t = travel(id);
    if (!t) throw new Error('여행을 찾을 수 없습니다.');
    const next = Object.assign({}, t, patch, { updatedAt: U.nowISO() });
    if (next.endDate < next.startDate) next.endDate = next.startDate;
    Object.assign(next, normalizeFx(next));
    await DB.put('travels', next);
    await reload();
    await syncNote('travel', id);
    touch();
    return travel(id);
  }

  async function setArchived(id, archived) {
    return updateTravel(id, { archived: archived ? 1 : 0, archivedAt: archived ? U.nowISO() : null });
  }

  /* ---------------- 카테고리 ---------------- */
  function categoriesOf(travelId) {
    return state.categories.filter((c) => c.travelId === travelId).sort((a, b) => (a.order || 0) - (b.order || 0));
  }
  function category(id) { return state.categories.find((c) => c.id === id) || null; }

  async function addCategory(travelId, name) {
    name = (name || '').trim();
    if (!name) throw new Error('카테고리 이름을 입력해 주세요.');
    const list = categoriesOf(travelId);
    if (list.some((c) => c.name === name)) throw new Error('이미 같은 이름의 카테고리가 있습니다.');
    const now = U.nowISO();
    const rec = {
      id: U.uid('cat'), travelId: travelId, name: name,
      order: list.length ? Math.max.apply(null, list.map((c) => c.order || 0)) + 1 : 0,
      isDefault: 0, createdAt: now, updatedAt: now
    };
    await DB.put('categories', rec);
    await reload();
    await syncNote('category', rec.id);
    touch();
    return category(rec.id);
  }

  async function renameCategory(id, name) {
    const c = category(id);
    if (!c) throw new Error('카테고리를 찾을 수 없습니다.');
    name = (name || '').trim();
    if (!name) throw new Error('카테고리 이름을 입력해 주세요.');
    const list = categoriesOf(c.travelId).filter((x) => x.id !== id);
    if (list.some((x) => x.name === name)) throw new Error('이미 같은 이름의 카테고리가 있습니다.');
    const next = Object.assign({}, c, { name: name, updatedAt: U.nowISO() });
    await DB.put('categories', next);
    // 과거 지출은 저장 당시 이름(categoryName 스냅샷)을 유지하며, 현재 카테고리 연결은 ID로 유지된다.
    await reload();
    await syncNote('category', id);
    touch();
    return category(id);
  }

  async function moveCategory(id, dir) {
    const c = category(id);
    if (!c) return;
    const list = categoriesOf(c.travelId);
    const idx = list.findIndex((x) => x.id === id);
    const swap = dir < 0 ? idx - 1 : idx + 1;
    if (swap < 0 || swap >= list.length) return;
    const a = list[idx], b = list[swap];
    const ao = a.order === undefined ? idx : a.order;
    const bo = b.order === undefined ? swap : b.order;
    const now = U.nowISO();
    await DB.write('categories', (tx, s) => {
      s.categories.put(Object.assign({}, a, { order: bo, updatedAt: now }));
      s.categories.put(Object.assign({}, b, { order: ao, updatedAt: now }));
    });
    await reload();
    await syncNote('category', a.id);
    await syncNote('category', b.id);
    touch();
  }

  async function deleteCategory(id) {
    const c = category(id);
    if (!c) return;
    const used = state.expenses.filter((e) => e.travelId === c.travelId && !e.deleted && e.categoryId === id).length;
    const at = U.nowISO();
    await DB.del('categories', id);
    await reload();
    await syncDelete('category', id, at);
    touch();
    return used;
  }

  /* ---------------- 카드 ---------------- */
  function card(id) { return state.cards.find((c) => c.id === id) || null; }
  function sortedCards() { return state.cards.slice().sort((a, b) => String(a.owner).localeCompare(String(b.owner)) || String(a.name).localeCompare(String(b.name))); }

  async function addCard(data) {
    const name = (data.name || '').trim();
    if (!name) throw new Error('카드명을 입력해 주세요.');
    const now = U.nowISO();
    const rec = {
      id: U.uid('crd'), name: name, issuer: (data.issuer || '').trim(),
      owner: data.owner === '소포' ? '소포' : '빅포',
      createdAt: now, updatedAt: now
    };
    await DB.put('cards', rec);
    await reload();
    await syncNote('card', rec.id);
    touch();
    return card(rec.id);
  }

  async function updateCard(id, patch) {
    const c = card(id);
    if (!c) throw new Error('카드를 찾을 수 없습니다.');
    if (patch.name !== undefined && !String(patch.name).trim()) throw new Error('카드명을 입력해 주세요.');
    const next = Object.assign({}, c, patch, { updatedAt: U.nowISO() });
    next.name = String(next.name).trim();
    next.owner = next.owner === '소포' ? '소포' : '빅포';
    await DB.put('cards', next);
    await reload();
    await syncNote('card', id);
    touch();
    return card(id);
  }

  async function deleteCard(id) {
    const used = state.expenses.filter((e) => !e.deleted && e.cardId === id).length;
    const at = U.nowISO();
    await DB.del('cards', id);
    await reload();
    await syncDelete('card', id, at);
    touch();
    return used;
  }

  /* ---------------- 지출 ---------------- */
  function expensesOf(travelId, opts) {
    opts = opts || {};
    let list = state.expenses.filter((e) => e.travelId === travelId);
    if (!opts.includeDeleted) list = list.filter((e) => !e.deleted);
    if (opts.deletedOnly) list = list.filter((e) => !!e.deleted);
    if (opts.payer) list = list.filter((e) => e.payer === opts.payer);
    if (opts.unconfirmed) list = list.filter((e) => !e.krwConfirmed);
    if (opts.categoryId) list = list.filter((e) => e.categoryId === opts.categoryId);
    // 날짜 내림차순, 같은 날짜 안에서는 입력한 순서(createdAt 오름차순)
    return list.sort((a, b) => {
      const byDate = String(b.date).localeCompare(String(a.date));
      if (byDate !== 0) return byDate;
      return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    });
  }

  /** 여행 시작일 기준 일차 (1부터). 시작일 이전은 0 이하 */
  function dayIndexOf(t, date) {
    if (!t || !date) return 0;
    const a = U.parseISODate(t.startDate), b = U.parseISODate(date);
    if (!a || !b) return 0;
    return Math.round((b - a) / 86400000) + 1;
  }

  /**
   * 일자별 묶음 — 여행 전 지출(여행 시작 전, 결제 주체 무관) / 1일차 · 2일차 …
   * 그룹은 여행 전 지출 → 최근 일차 순, 그룹 안은 입력한 순서.
   * v1.10.0 (B1) — 날짜 기준 묶음은 「여행 전 지출」로 부른다. 금액의 유일 기준은 결제 주체 `사전 결제`이고,
   * 이 묶음은 여행 전에 쓴 지출 전체(사전 결제 포함)라 여행 중 지출에도 들어간다(화면에 1줄 안내).
   */
  function groupByDay(travelId, list) {
    const t = travel(travelId);
    const src = list ? list : expensesOf(travelId);
    const prep = { key: 'prep', type: 'prep', dayIndex: 0, date: '', label: '여행 전 지출', items: [], krw: 0, count: 0 };
    const map = {};
    src.forEach((e) => {
      const idx = t ? dayIndexOf(t, e.date) : 1;
      let g;
      if (idx < 1) g = prep;
      else {
        const key = 'd' + idx;
        if (!map[key]) map[key] = { key: key, type: 'day', dayIndex: idx, date: e.date, label: idx + '일차', items: [], krw: 0, count: 0 };
        g = map[key];
      }
      g.items.push(e);
      g.count++;
      if (e.krwConfirmed) g.krw += Number(e.krwAmount) || 0;
    });
    const days = Object.values(map).sort((a, b) => b.dayIndex - a.dayIndex);
    days.forEach((g) => { g.items.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || ''))); });
    prep.items.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    const groups = [];
    if (prep.count) groups.push(prep);
    return groups.concat(days);
  }
  function expense(id) { return state.expenses.find((e) => e.id === id) || null; }

  /* ---------------- 기준 환율 · 예상 원화(참고용) ---------------- */
  /** 여행에 저장된 기준 환율 — { currency, unit, krw(단위 금액), perUnit(1단위당 원) } */
  function fxOf(travelId) {
    const t = travel(travelId);
    if (!t || !t.fxCurrency) return null;
    const unit = Number(t.fxUnit) > 0 ? Number(t.fxUnit) : 0;
    const krw = Number(t.fxRate);
    if (!unit || !isFinite(krw) || krw <= 0) return null;
    return { currency: t.fxCurrency, unit: unit, krw: krw, perUnit: krw / unit };
  }

  /**
   * 미확정 지출의 예상 원화 — 참고 표시 전용.
   * krwConfirmed 합계에는 절대 쓰지 않는다(saveExpense가 원화 입력 시에만 확정).
   */
  function estimatedKrw(e) {
    if (!e || e.krwConfirmed) return null;
    const fx = fxOf(e.travelId);
    if (!fx) return null;
    const cur = e.currency || 'KRW';
    if (cur !== fx.currency || cur === 'KRW') return null;
    if (e.localAmount === null || e.localAmount === undefined || e.localAmount === '') return null;
    const local = Number(e.localAmount);
    if (!isFinite(local)) return null;
    return Math.round(local * fx.perUnit);
  }

  const EDIT_FIELDS = ['date', 'time', 'title', 'place', 'categoryId', 'categoryName', 'currency', 'localAmount', 'krwAmount', 'krwConfirmed', 'payer', 'paymentMethod', 'cardId', 'memo'];
  const FIELD_LABELS = {
    date: '날짜', time: '시간', title: '지출 내역', place: '장소', categoryName: '카테고리',
    currency: '현지 통화', localAmount: '현지 금액', krwAmount: '원화 금액', krwConfirmed: '원화 확정',
    payer: '결제 주체', paymentMethod: '결제 수단', cardId: '카드', memo: '메모'
  };

  function displayValue(field, rec) {
    if (rec === null || rec === undefined) return '—';
    switch (field) {
      case 'localAmount': return U.fmtLocal(rec.localAmount, rec.currency);
      case 'krwAmount': return rec.krwAmount === null || rec.krwAmount === undefined ? '미입력' : U.fmtKrw(rec.krwAmount);
      case 'krwConfirmed': return rec.krwConfirmed ? '확정' : '미확정';
      case 'paymentMethod': return rec.paymentMethod === 'cash' ? '현금' : '카드';
      case 'cardId': return (rec.cardSnapshot && rec.cardSnapshot.name) || '—';
      case 'categoryName': return rec.categoryName || '—';
      default: return (rec[field] === null || rec[field] === undefined || rec[field] === '') ? '—' : String(rec[field]);
    }
  }

  function buildSnapshot(rec) {
    const out = {};
    EDIT_FIELDS.forEach((f) => { out[f] = displayValue(f, rec); });
    out._raw = {};
    EDIT_FIELDS.forEach((f) => { out._raw[f] = rec[f] === undefined ? null : rec[f]; });
    return out;
  }

  function diffHistory(before, after) {
    const changes = [];
    // 내부 ID(카테고리/카드)가 아니라 사용자가 보는 값 기준으로 비교한다.
    // 삭제된 카드·카테고리를 그대로 둔 채 저장할 때 의미 없는 이력이 생기지 않도록.
    EDIT_FIELDS.forEach((f) => {
      if (f === 'categoryId') return;
      const a = displayValue(f, before);
      const b = displayValue(f, after);
      if (a !== b) {
        changes.push({ field: f, label: FIELD_LABELS[f] || f, before: a, after: b });
      }
    });
    return changes;
  }

  async function saveExpense(data, existingId) {
    const now = U.nowISO();
    const existing = existingId ? expense(existingId) : null;
    const cat = data.categoryId ? category(data.categoryId) : null;
    const crd = data.cardId ? card(data.cardId) : null;
    const currency = data.currency || 'KRW';
    let localAmount = U.num(data.localAmount);
    let krwAmount = U.num(data.krwAmount);
    if (currency === 'KRW') {
      if (localAmount === null) localAmount = krwAmount;
      if (krwAmount === null) krwAmount = localAmount;
    }
    const rec = {
      id: existing ? existing.id : U.uid('exp'),
      travelId: data.travelId,
      date: data.date,
      time: data.time || '',
      title: (data.title || '').trim(),
      place: (data.place || '').trim(),
      categoryId: data.categoryId || null,
      categoryName: cat ? cat.name : (data.categoryName || '기타'),
      currency: currency,
      localAmount: localAmount,
      krwAmount: krwAmount,
      krwConfirmed: krwAmount !== null && krwAmount !== undefined,
      payer: data.payer,
      paymentMethod: data.paymentMethod === 'cash' ? 'cash' : 'card',
      cardId: data.paymentMethod === 'card' && crd ? crd.id : null,
      cardSnapshot: data.paymentMethod === 'card'
        ? (crd ? { id: crd.id, name: crd.name, issuer: crd.issuer, owner: crd.owner } : (data.keepCardSnapshot || (existing && existing.cardSnapshot) || null))
        : null,
      memo: (data.memo || '').trim(),
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
      deleted: existing ? (existing.deleted ? 1 : 0) : 0,
      deletedAt: existing ? (existing.deletedAt || null) : null,
      editHistory: existing && Array.isArray(existing.editHistory) ? existing.editHistory.slice() : []
    };
    if (!rec.date) throw new Error('날짜를 입력해 주세요.');
    if (!rec.title) throw new Error('지출 내역을 입력해 주세요.');
    if (!rec.categoryId && !rec.categoryName) throw new Error('카테고리를 선택해 주세요.');
    if (localAmount === null || localAmount === undefined || isNaN(localAmount)) throw new Error('현지 금액을 입력해 주세요.');
    if (U.PAYERS.indexOf(rec.payer) < 0) throw new Error('결제 주체를 선택해 주세요.');
    if (rec.paymentMethod === 'card' && !rec.cardId && !rec.cardSnapshot) throw new Error('결제 카드를 선택하거나 현금을 선택해 주세요.');

    if (existing) {
      const changes = diffHistory(existing, rec);
      if (changes.length) {
        rec.editHistory.push({ at: now, changes: changes });
      }
    }

    await DB.put('expenses', rec);
    await saveSettings({
      lastDate: rec.date,
      lastTime: rec.time,
      lastPayer: rec.payer,
      lastCurrency: rec.currency,
      lastPaymentMethod: rec.paymentMethod,
      lastCardId: rec.cardId,
      lastTravelId: rec.travelId
    });
    const used = state.settings.lastUsedCategoryByTravel || {};
    used[rec.travelId] = rec.categoryId;
    await saveSettings({ lastUsedCategoryByTravel: used });

    await reload();
    await syncNote('expense', rec.id);
    touch();
    return expense(rec.id);
  }

  async function deleteExpense(id) {
    const e = expense(id);
    if (!e) throw new Error('지출을 찾을 수 없습니다.');
    const next = Object.assign({}, e, { deleted: 1, deletedAt: U.nowISO(), updatedAt: U.nowISO() });
    await DB.put('expenses', next);
    await reload();
    await syncNote('expense', id);
    touch();
    return next;
  }

  async function restoreExpense(id) {
    const e = expense(id);
    if (!e) throw new Error('지출을 찾을 수 없습니다.');
    const next = Object.assign({}, e, { deleted: 0, deletedAt: null, updatedAt: U.nowISO() });
    await DB.put('expenses', next);
    await reload();
    await syncNote('expense', id);
    touch();
    return next;
  }

  async function purgeExpense(id) {
    const at = U.nowISO();
    await DB.del('expenses', id);
    await reload();
    await syncDelete('expense', id, at);
    touch();
  }

  /**
   * 휴지통 비우기. v1.10.0 (R3 파기 ②) — 삭제 지출을 지우는 것에 더해,
   * 동기화 충돌 후보(savedPayload)가 달린 tombstone의 후보 내용만 지운다(tombstone 자체는 유지 — 지우면 다음 pull에서 되살아날 수 있음).
   */
  async function emptyTrash(travelId) {
    const targets = state.expenses.filter((e) => e.deleted && (!travelId || e.travelId === travelId));
    const at = U.nowISO();
    await DB.write('expenses', (tx, s) => { targets.forEach((e) => s.expenses.delete(e.id)); });
    const tombs = ((await DB.getAll('sync_tombstones')) || []).filter((t) => t && t.savedPayload);
    if (tombs.length) {
      await DB.write('sync_tombstones', (tx, s) => {
        tombs.forEach((t) => {
          const next = Object.assign({}, t);
          delete next.savedPayload;
          s.sync_tombstones.put(next);
        });
      });
    }
    await reload();
    for (const e of targets) await syncDelete('expense', e.id, at);
    touch();
    return targets.length;
  }

  /* ---------------- 동기화 충돌 후보 (R3) ---------------- */
  /** 삭제가 이겨서 버려진 수정 내용을 1건씩 보관한 tombstone 목록 */
  async function conflictCandidates() {
    const list = (await DB.getAll('sync_tombstones')) || [];
    return list
      .filter((t) => t && t.savedPayload && t.savedPayload.__deleted !== true)
      .map((t) => ({ key: t.key, itemType: t.itemType, itemId: t.itemId, at: t.at, savedPayload: t.savedPayload }))
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }

  async function conflictCount() {
    try { return (await conflictCandidates()).length; } catch (e) { return 0; }
  }

  /* ---------------- 집계 ---------------- */
  function krwOf(e) {
    if (!e.krwConfirmed) return 0;
    const n = Number(e.krwAmount);
    return isFinite(n) ? n : 0;
  }

  function summary(travelId) {
    const t = travel(travelId);
    const active = state.expenses.filter((e) => e.travelId === travelId && !e.deleted);
    const trip = active.filter((e) => e.payer !== '사전 결제');
    const pre = active.filter((e) => e.payer === '사전 결제');
    const byPayer = { '빅포': 0, '소포': 0, '공동 비용': 0, '사전 결제': 0 };
    active.forEach((e) => { byPayer[e.payer] = (byPayer[e.payer] || 0) + krwOf(e); });

    const categories = {};
    active.forEach((e) => {
      const cur = e.categoryId ? category(e.categoryId) : null;
      const name = cur ? cur.name : ((e.categoryName || '기타') + ' (삭제됨)');
      const key = cur ? cur.id : ('snap:' + (e.categoryName || '기타'));
      if (!categories[key]) categories[key] = { key: key, categoryId: e.categoryId || null, name: name, krw: 0, local: {}, count: 0 };
      categories[key].krw += krwOf(e);
      categories[key].count++;
      categories[key].local[e.currency] = (categories[key].local[e.currency] || 0) + (Number(e.localAmount) || 0);
    });

    const dates = {};
    active.forEach((e) => {
      if (!dates[e.date]) dates[e.date] = { date: e.date, krw: 0, count: 0, local: {} };
      dates[e.date].krw += krwOf(e);
      dates[e.date].count++;
      dates[e.date].local[e.currency] = (dates[e.date].local[e.currency] || 0) + (Number(e.localAmount) || 0);
    });

    // v1.10.0 (B1) — 날짜별 금액은 결제 주체가 `사전 결제`인 건을 뺀 합(datesTrip)을 쓴다.
    // dates(전 주체)는 다른 용도로 그대로 남긴다. preKrw·preCount는 같은 날짜의 사전 결제 합(안내용).
    const datesTrip = {};
    active.forEach((e) => {
      const key = e.date;
      if (!datesTrip[key]) datesTrip[key] = { date: key, krw: 0, count: 0, local: {}, preKrw: 0, preCount: 0 };
      const row = datesTrip[key];
      if (e.payer === '사전 결제') {
        row.preKrw += krwOf(e);
        row.preCount += 1;
        return;
      }
      row.krw += krwOf(e);
      row.count += 1;
      row.local[e.currency] = (row.local[e.currency] || 0) + (Number(e.localAmount) || 0);
    });

    const cards = {};
    active.forEach((e) => {
      if (e.paymentMethod !== 'card') return;
      const live = e.cardId ? card(e.cardId) : null;
      const key = e.cardId || ('snap:' + ((e.cardSnapshot && e.cardSnapshot.name) || '카드'));
      const name = live ? live.name : (((e.cardSnapshot && e.cardSnapshot.name) || '카드') + (e.cardId ? ' (삭제됨)' : ''));
      if (!cards[key]) cards[key] = { key: key, cardId: e.cardId || null, name: name, krw: 0, count: 0, owner: live ? live.owner : ((e.cardSnapshot && e.cardSnapshot.owner) || '') };
      cards[key].krw += krwOf(e);
      cards[key].count++;
    });

    const currencies = {};
    active.forEach((e) => {
      const c = e.currency || 'KRW';
      if (!currencies[c]) currencies[c] = { code: c, total: 0, count: 0 };
      currencies[c].total += Number(e.localAmount) || 0;
      currencies[c].count++;
    });

    const tripKrw = trip.reduce((a, e) => a + krwOf(e), 0);
    const preKrw = pre.reduce((a, e) => a + krwOf(e), 0);
    const days = t ? U.daysInclusive(t.startDate, t.endDate) : 1;
    const unconfirmed = active.filter((e) => !e.krwConfirmed);
    let estimatedTotal = 0;
    let estimatedCount = 0;
    active.forEach((e) => {
      const v = estimatedKrw(e);
      if (v !== null) { estimatedTotal += v; estimatedCount++; }
    });

    return {
      travel: t,
      fx: fxOf(travelId),
      estimatedKrw: estimatedTotal,
      estimatedCount: estimatedCount,
      estimatedTotalKrw: tripKrw + preKrw + estimatedTotal,
      totalKrw: tripKrw + preKrw,
      tripKrw: tripKrw,
      preKrw: preKrw,
      tripDays: days,
      dailyAvg: tripKrw / (days || 1),
      dailyAvgAll: (tripKrw + preKrw) / (days || 1),
      byPayer: byPayer,
      categories: Object.values(categories).sort((a, b) => b.krw - a.krw),
      dates: Object.values(dates).sort((a, b) => String(a.date).localeCompare(String(b.date))),
      datesTrip: Object.values(datesTrip).sort((a, b) => String(a.date).localeCompare(String(b.date))),
      cards: Object.values(cards).sort((a, b) => b.krw - a.krw),
      currencies: Object.values(currencies).sort((a, b) => b.total - a.total),
      unconfirmed: unconfirmed.sort((a, b) => (String(b.date) + b.time).localeCompare(String(a.date) + a.time)),
      unconfirmedCount: unconfirmed.length,
      expenseCount: active.length,
      tripExpenseCount: trip.length,
      preExpenseCount: pre.length
    };
  }

  function globalStats() {
    const active = state.expenses.filter((e) => !e.deleted);
    const now = U.nowISO();
    return {
      travelCount: state.travels.length,
      activeTravels: state.travels.filter((t) => !t.archived).length,
      archivedTravels: state.travels.filter((t) => t.archived).length,
      expenseCount: active.length,
      trashCount: state.expenses.filter((e) => e.deleted).length,
      cardCount: state.cards.length,
      totalKrw: active.reduce((a, e) => a + krwOf(e), 0),
      unconfirmedCount: active.filter((e) => !e.krwConfirmed).length,
      backupCount: state.backups.length,
      updatedAt: now
    };
  }

  function frequentCategories(travelId, limit) {
    const counts = {};
    expensesOf(travelId).forEach((e) => { counts[e.categoryId] = (counts[e.categoryId] || 0) + 1; });
    return categoriesOf(travelId)
      .map((c) => ({ c: c, n: counts[c.id] || 0 }))
      .sort((a, b) => b.n - a.n)
      .slice(0, limit || 5)
      .map((x) => x.c);
  }

  function frequentCards(travelId, limit) {
    const counts = {};
    expensesOf(travelId).forEach((e) => { if (e.cardId) counts[e.cardId] = (counts[e.cardId] || 0) + 1; });
    return sortedCards()
      .map((c) => ({ c: c, n: counts[c.id] || 0 }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n || a.c.name.localeCompare(b.c.name))
      .slice(0, limit || 4)
      .map((x) => x.c);
  }

  /* ---------------- 내보내기 ---------------- */
  const EXPORT_HEADERS = ['여행명', '날짜', '장소', '지출 내역', '카테고리', '현지 통화', '현지 금액', '원화 금액', '원화 확정 여부', '결제 주체', '결제 수단', '카드', '메모'];

  function exportRows(travelId) {
    const t = travel(travelId);
    const rows = [EXPORT_HEADERS.slice()];
    if (!t) return rows;
    const list = expensesOf(travelId).sort((a, b) => (String(a.date) + String(a.time)).localeCompare(String(b.date) + String(b.time)));
    list.forEach((e) => {
      const cur = e.categoryId ? category(e.categoryId) : null;
      rows.push([
        t.name,
        e.date + (e.time ? ' ' + e.time : ''),
        e.place || '',
        e.title || '',
        cur ? cur.name : (e.categoryName || '기타'),
        e.currency,
        e.localAmount === null || e.localAmount === undefined ? '' : e.localAmount,
        e.krwConfirmed ? e.krwAmount : '',
        e.krwConfirmed ? '확정' : '미확정',
        e.payer,
        e.paymentMethod === 'cash' ? '현금' : '카드',
        (e.cardSnapshot && e.cardSnapshot.name) || '',
        e.memo || ''
      ]);
    });
    return rows;
  }

  /** 요약 시트 — 여행 정보·지출 요약·결제 주체별·카테고리별(비중) */
  function summaryRows(travelId) {
    const t = travel(travelId);
    if (!t) return [[{ v: '여행을 찾을 수 없습니다.', s: 'muted' }]];
    const s = summary(travelId);
    const pctOf = (v) => (s.totalKrw ? v / s.totalKrw : 0);
    const trips = Object.values(s.byPayer || {});
    const tripCount = s.expenseCount - s.preExpenseCount;

    const rows = [];
    rows.push({ type: 'title', cells: ['투포 여행 가계부 · 여행 지출 요약'] });
    rows.push({ type: 'muted', cells: ['내보낸 시각', U.fmtDateTime(U.nowISO())] });
    rows.push([]);

    rows.push({ type: 'section', cells: ['여행 정보'] });
    rows.push([{ v: '여행명', s: 'label' }, t.name]);
    rows.push([{ v: '국가', s: 'label' }, t.country || '—']);
    rows.push([{ v: '기간', s: 'label' }, U.fmtDateShort(t.startDate) + ' ~ ' + U.fmtDateShort(t.endDate) + ' · ' + s.tripDays + '일']);
    rows.push([{ v: '상태', s: 'label' }, travelStatus(t) === 'active' ? '여행 중' : travelStatus(t) === 'upcoming' ? '예정' : travelStatus(t) === 'ended' ? '종료' : '보관함']);
    rows.push([]);

    rows.push({ type: 'section', cells: ['지출 요약 (원화 확정 기준)'] });
    rows.push({ type: 'header', cells: ['항목', '금액(원)', '비중', '건수'] });
    rows.push(['총 지출', { v: s.totalKrw, s: 'total' }, { v: 1, s: 'pct' }, s.expenseCount]);
    rows.push(['여행 중 지출', { v: s.tripKrw, s: 'num' }, { v: pctOf(s.tripKrw), s: 'pct' }, tripCount]);
    rows.push(['사전 결제', { v: s.preKrw, s: 'num' }, { v: pctOf(s.preKrw), s: 'pct' }, s.preExpenseCount]);
    rows.push(['1일 평균 (여행 중 지출 ÷ ' + s.tripDays + '일)', { v: Math.round(s.dailyAvg), s: 'num' }]);
    rows.push(['1일 평균 (전체 총지출 ÷ ' + s.tripDays + '일)', { v: Math.round(s.dailyAvgAll), s: 'num' }]);
    rows.push([{ v: '원화 미확정', s: 'label' }, { v: s.unconfirmedCount + '건', s: 'muted' }, { v: '합계에서 제외', s: 'muted' }]);
    if (s.estimatedCount) {
      rows.push([{ v: '예상 참고', s: 'muted' }, { v: s.estimatedKrw, s: 'muted' },
        { v: '기준 환율로 환산한 참고 금액 · 합계 미포함', s: 'muted' }]);
    }
    rows.push([]);

    rows.push({ type: 'section', cells: ['결제 주체별'] });
    rows.push({ type: 'header', cells: ['결제 주체', '금액(원)', '비중', '건수'] });
    ['빅포', '소포', '공동 비용', '사전 결제'].forEach((p) => {
      const v = s.byPayer[p] || 0;
      const n = expensesOf(travelId).filter((e) => e.payer === p).length;
      if (p === '사전 결제') rows.push([p, { v: v, s: 'num' }, { v: pctOf(v), s: 'pct' }, n]);
      else rows.push([p, { v: v, s: 'num' }, { v: pctOf(v), s: 'pct' }, n]);
    });
    rows.push(['합계', { v: trips.reduce((a, b) => a + b, 0), s: 'total' }, { v: 1, s: 'pct' }, s.expenseCount]);
    if (s.tripKrw) rows.push([{ v: '빅포 + 소포 + 공동 비용 = 여행 중 지출. 사전 결제는 총 지출에만 더해집니다.', s: 'muted' }]);
    rows.push([]);

    rows.push({ type: 'section', cells: ['카테고리별 지출'] });
    rows.push({ type: 'header', cells: ['카테고리', '금액(원)', '비중', '건수'] });
    (s.categories || []).forEach((c) => {
      rows.push([c.name, { v: c.krw, s: 'num' }, { v: pctOf(c.krw), s: 'pct' }, c.count]);
    });
    if (!(s.categories || []).length) rows.push([{ v: '기록된 지출이 없습니다.', s: 'muted' }]);
    rows.push(['합계', { v: s.totalKrw, s: 'total' }, { v: 1, s: 'pct' }, s.expenseCount]);

    return rows;
  }

  /** 여행 엑셀 내보내기용 시트 묶음 — 요약 + 지출 내역(13열, 재업로드 호환) */
  function exportSheets(travelId) {
    const t = travel(travelId);
    const name = (U.safeFileName(t ? t.name : '여행')).slice(0, 28) || '지출내역';
    return [
      { name: '요약', rows: summaryRows(travelId), widths: [26, 18, 12, 10], merges: ['A1:D1'], freeze: false, headerRow: false },
      { name: '지출 내역', rows: exportRows(travelId), widths: [18, 17, 16, 22, 12, 10, 12, 12, 12, 11, 10, 14, 24] }
    ];
  }

  function templateRows() {
    return [
      EXPORT_HEADERS.slice(),
      ['2026 오사카', '2026-10-02 12:30', '도톤보리', '점심 라멘', '식비', 'JPY', 1800, 17200, '확정', '빅포', '카드', '트래블카드', ''],
      ['2026 오사카', '2026-10-02 15:00', '신사이바시', '기념품', '기념품', 'JPY', 3200, '', '미확정', '소포', '현금', '', '영수증은 사진 없이 메모만']
    ];
  }

  /* ---------------- 백업 ---------------- */
  /**
   * v1.10.0 (R6) — 백업에 담아도 되는 기기 설정(허용 목록).
   * `key`·`sync`(가족 코드 = 서버 방 이름)·`backup`·`lastManualBackup`은 절대 담지 않는다.
   * 백업 파일이 다른 기기로 돌아다녀도 그 기기의 가족 코드가 바뀌지 않게 하기 위함이다.
   */
  const BACKUP_SETTINGS_FIELDS = ['theme', 'lastPayer', 'lastCurrency', 'lastPaymentMethod', 'lastTravelId',
    'lastDate', 'lastTime', 'lastCardId', 'lastUsedCategoryByTravel'];

  function backupSettings() {
    const src = state.settings || {};
    const out = {};
    BACKUP_SETTINGS_FIELDS.forEach((f) => {
      if (src[f] !== undefined && src[f] !== null) out[f] = src[f];
    });
    return out;
  }

  function backupPayload() {
    return {
      app: 'tupo-travel-ledger',
      version: 1,
      schema: DB.DB_VERSION,
      exportedAt: U.nowISO(),
      counts: {
        travels: state.travels.length,
        expenses: state.expenses.length,
        deletedExpenses: state.expenses.filter((e) => e.deleted).length,
        cards: state.cards.length,
        categories: state.categories.length
      },
      travels: state.travels.map((t) => Object.assign({}, t)),
      expenses: state.expenses.map((e) => Object.assign({}, e)),
      cards: state.cards.map((c) => Object.assign({}, c)),
      categories: state.categories.map((c) => Object.assign({}, c)),
      settings: backupSettings()
    };
  }

  async function trimBackups() {
    // 최신 5개만 남긴다. 방금 저장한 백업까지 포함하기 위해 DB에서 다시 읽는다.
    const all = await DB.getAll('backups');
    const list = all.filter((b) => b.kind !== 'manual').sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const excess = list.length - MAX_SLOT_BACKUPS;
    if (excess > 0) {
      const remove = list.slice(0, excess);
      await DB.write('backups', (tx, s) => { remove.forEach((b) => s.backups.delete(b.id)); });
    }
  }

  async function createBackup(kind) {
    const at = U.nowISO();
    const record = {
      id: U.uid('bkp'),
      kind: kind || 'auto',
      at: at,
      status: 'success',
      error: null,
      size: 0,
      data: backupPayload()
    };
    try {
      const json = JSON.stringify(record.data);
      record.size = json.length;
      await DB.put('backups', record);
      await trimBackups();
      const patch = {
        backup: { at: at, status: 'success', error: null, kind: record.kind, id: record.id, size: record.size }
      };
      await saveSettings(patch);
      await reload();
      return record;
    } catch (err) {
      const failRecord = {
        id: record.id, kind: record.kind, at: at, status: 'fail',
        error: (err && err.message) || String(err), size: 0, data: null
      };
      try { await DB.put('backups', failRecord); } catch (e) {}
      await saveSettings({
        backup: { at: at, status: 'fail', error: failRecord.error, kind: record.kind, id: record.id, size: 0 }
      });
      await reload();
      throw err;
    }
  }

  async function autoBackup(reason) {
    const last = state.settings.backup;
    if (backupInFlight) return last;
    if (restoringNow()) return last;
    backupInFlight = true;
    try {
      const rec = await createBackup('auto');
      return { at: rec.at, status: 'success', kind: 'auto', id: rec.id };
    } catch (e) {
      return { at: U.nowISO(), status: 'fail', error: e.message, kind: 'auto' };
    } finally {
      backupInFlight = false;
    }
  }

  function validateBackup(obj) {
    const errors = [];
    if (!obj || typeof obj !== 'object') errors.push('JSON 객체가 아닙니다.');
    if (obj && obj.app !== undefined && obj.app !== 'tupo-travel-ledger') errors.push('투포 여행 가계부 백업 파일이 아닙니다.');
    if (!obj || typeof obj.version !== 'number') errors.push('버전 정보(version)가 없습니다.');
    else if (obj.version > 1) errors.push('이 앱보다 최신 버전(' + obj.version + ')의 백업입니다. 앱을 업데이트해 주세요.');
    ['travels', 'expenses', 'cards', 'categories'].forEach((k) => {
      if (!Array.isArray(obj[k])) errors.push(k + ' 목록이 없거나 형식이 잘못되었습니다.');
    });
    if (Array.isArray(obj.travels)) {
      obj.travels.forEach((t, i) => {
        if (!t || typeof t !== 'object' || !t.id || !t.name) errors.push('여행 #' + (i + 1) + ' 정보가 손상되었습니다.');
      });
    }
    if (Array.isArray(obj.expenses)) {
      obj.expenses.forEach((e, i) => {
        if (!e || typeof e !== 'object' || !e.id || !e.travelId) errors.push('지출 #' + (i + 1) + ' 정보가 손상되었습니다.');
      });
    }
    const ids = new Set();
    if (Array.isArray(obj.travels)) obj.travels.forEach((t) => { if (t && t.id) ids.add(t.id); });
    if (Array.isArray(obj.expenses)) {
      obj.expenses.forEach((e) => {
        if (e && e.travelId && !ids.has(e.travelId)) errors.push('지출 ' + (e.title || e.id) + '의 여행 정보를 찾을 수 없습니다.');
      });
    }
    return { ok: errors.length === 0, errors: errors.slice(0, 12) };
  }

  /**
   * 백업 복원. v1.10.0 (R6) — 설정은 허용 목록 필드만 덮어쓰고, 가족 코드(sync)·백업 상태는 이 기기 값을 유지한다.
   * 복원 자체는 데이터만 바꾼다(동기화 처리·모드 선택은 호출자가 Sync로 진행).
   */
  async function restoreFromPayload(obj) {
    const v = validateBackup(obj);
    if (!v.ok) {
      const err = new Error(v.errors.join(' '));
      err.validation = v;
      throw err;
    }
    // 복원 전 현재 데이터 자동 백업
    try { await createBackup('pre-restore'); } catch (e) { /* 공간 부족 등은 복원을 막지 않음 */ }
    const cur = state.settings || defaultSettings();
    const hasSettings = !!(obj.settings && typeof obj.settings === 'object');
    const settings = Object.assign(defaultSettings(), cur, { key: APP_SETTINGS_KEY });
    if (hasSettings) {
      BACKUP_SETTINGS_FIELDS.forEach((f) => {
        if (obj.settings[f] !== undefined) settings[f] = obj.settings[f];
      });
    }
    // 이 기기의 가족 코드·동기화 상태·백업 기록은 그대로 둔다.
    settings.sync = cur.sync || null;
    settings.backup = cur.backup || null;
    settings.lastManualBackup = cur.lastManualBackup || null;
    await DB.write(['travels', 'expenses', 'cards', 'categories', 'settings'], (tx, s) => {
      s.travels.clear(); s.expenses.clear(); s.cards.clear(); s.categories.clear();
      obj.travels.forEach((t) => s.travels.put(t));
      obj.expenses.forEach((e) => s.expenses.put(e));
      obj.cards.forEach((c) => s.cards.put(c));
      obj.categories.forEach((c) => s.categories.put(c));
      s.settings.put(settings);
    });
    await reload();
    touch();
    return {
      travels: obj.travels.length,
      expenses: obj.expenses.length,
      cards: obj.cards.length,
      categories: obj.categories.length,
      settingsKept: !hasSettings
    };
  }

  /* ---------------- 일괄 가져오기 ---------------- */
  async function importExpenses(opts) {
    const { travelId, rows } = opts;
    const t = travel(travelId);
    if (!t) throw new Error('대상 여행을 찾을 수 없습니다.');
    if (!rows || !rows.length) throw new Error('가져올 지출이 없습니다.');

    await createBackup('pre-import');

    const now = U.nowISO();
    const existingCats = categoriesOf(travelId);
    const catByName = {};
    existingCats.forEach((c) => { catByName[c.name] = c; });
    const purposes = {}; // name -> canonical name

    // 카테고리/카드 준비
    const newCategoryNames = [];
    rows.forEach((r) => {
      const name = r.categoryName || opts.defaultCategoryName || '기타';
      if (!catByName[name] && newCategoryNames.indexOf(name) < 0) newCategoryNames.push(name);
    });
    const newCards = {};
    rows.forEach((r) => {
      if (r.paymentMethod === 'card' && r.cardName && !state.cards.some((c) => c.name === r.cardName)) {
        if (!newCards[r.cardName]) newCards[r.cardName] = { name: r.cardName, owner: r.cardOwner || '빅포', issuer: '' };
      }
    });

    const createdCats = {};
    newCategoryNames.forEach((name) => {
      const id = U.uid('cat');
      createdCats[name] = { id: id, travelId: travelId, name: name, order: 100 + categoriesOf(travelId).length, isDefault: 0, createdAt: now, updatedAt: now };
    });
    const createdCards = {};
    Object.keys(newCards).forEach((name) => {
      createdCards[name] = { id: U.uid('crd'), name: name, issuer: newCards[name].issuer, owner: newCards[name].owner, createdAt: now, updatedAt: now };
    });

    const records = rows.map((r) => {
      const catName = r.categoryName || opts.defaultCategoryName || '기타';
      const cat = catByName[catName] || createdCats[catName];
      let cardRec = null;
      if (r.paymentMethod === 'card' && r.cardName) {
        cardRec = state.cards.find((c) => c.name === r.cardName) || createdCards[r.cardName] || null;
      }
      const currency = r.currency || 'KRW';
      let localAmount = U.num(r.localAmount);
      let krwAmount = U.num(r.krwAmount);
      if (currency === 'KRW') {
        if (localAmount === null) localAmount = krwAmount;
        if (krwAmount === null) krwAmount = localAmount;
      }
      return {
        id: U.uid('exp'),
        travelId: travelId,
        date: r.date,
        time: r.time || '',
        title: r.title,
        place: r.place || '',
        categoryId: cat ? cat.id : null,
        categoryName: cat ? cat.name : catName,
        currency: currency,
        localAmount: localAmount,
        krwAmount: krwAmount,
        krwConfirmed: krwAmount !== null && krwAmount !== undefined,
        payer: U.PAYERS.indexOf(r.payer) >= 0 ? r.payer : (opts.defaultPayer || '공동 비용'),
        paymentMethod: r.paymentMethod === 'cash' ? 'cash' : 'card',
        cardId: r.paymentMethod === 'card' && cardRec ? cardRec.id : null,
        cardSnapshot: r.paymentMethod === 'card' && cardRec ? { id: cardRec.id, name: cardRec.name, issuer: cardRec.issuer, owner: cardRec.owner } : null,
        memo: r.memo || '',
        createdAt: now,
        updatedAt: now,
        deleted: 0,
        deletedAt: null,
        editHistory: [],
        importedAt: now
      };
    });

    suppressAuto++;
    try {
      await DB.write(['categories', 'cards', 'expenses', 'travels'], (tx, s) => {
        Object.values(createdCats).forEach((c) => s.categories.put(c));
        Object.values(createdCards).forEach((c) => s.cards.put(c));
        records.forEach((r) => s.expenses.put(r));
      });
    } finally {
      suppressAuto--;
    }
    await reload();
    for (const r of records) await syncNote('expense', r.id);
    for (const name of Object.keys(createdCats)) await syncNote('category', createdCats[name].id);
    for (const name of Object.keys(createdCards)) await syncNote('card', createdCards[name].id);
    touch();
    return {
      imported: records.length,
      createdCategories: Object.keys(createdCats),
      createdCards: Object.keys(createdCards)
    };
  }

  global.Store = {
    DEFAULT_CATEGORIES, APP_SETTINGS_KEY, MAX_SLOT_BACKUPS, EXPORT_HEADERS,
    state, reload, saveSettings, setting, onChange, noteChange, touch,
    travel, sortedTravels, travelStatus, createTravel, updateTravel, setArchived,
    categoriesOf, category, addCategory, renameCategory, moveCategory, deleteCategory,
    card, sortedCards, addCard, updateCard, deleteCard,
    expensesOf, expense, saveExpense, deleteExpense, restoreExpense, purgeExpense, emptyTrash,
    normalizeFx, fxOf, estimatedKrw,
    dayIndexOf, groupByDay,
    summary, globalStats, krwOf, frequentCategories, frequentCards,
    exportRows, summaryRows, exportSheets, templateRows, backupPayload, validateBackup, createBackup, autoBackup,
    restoreFromPayload, importExpenses, buildSnapshot, diffHistory, displayValue,
    BACKUP_SETTINGS_FIELDS, backupSettings, conflictCandidates, conflictCount
  };
})(window);
