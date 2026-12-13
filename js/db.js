/* 투포 여행 가계부 — IndexedDB 저장소
 * DB: tupo_travel_ledger_db (version 2)
 * 모든 데이터는 IndexedDB에 저장하며 localStorage는 사용하지 않는다.
 * v2: 가족 코드 동기화용 sync_pending(업로드 대기) · sync_tombstones(삭제 표시) 스토어 추가.
 */
(function (global) {
  'use strict';

  const DB_NAME = 'tupo_travel_ledger_db';
  const DB_VERSION = 2;
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (ev) => {
        const db = req.result;
        const old = ev.oldVersion || 0;
        // v1 스키마
        if (!db.objectStoreNames.contains('travels')) {
          const s = db.createObjectStore('travels', { keyPath: 'id' });
          s.createIndex('archived', 'archived');
          s.createIndex('startDate', 'startDate');
        }
        if (!db.objectStoreNames.contains('expenses')) {
          const s = db.createObjectStore('expenses', { keyPath: 'id' });
          s.createIndex('travelId', 'travelId');
          s.createIndex('date', 'date');
          s.createIndex('deleted', 'deleted');
          s.createIndex('travel_deleted', ['travelId', 'deleted']);
        }
        if (!db.objectStoreNames.contains('cards')) {
          db.createObjectStore('cards', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('categories')) {
          const s = db.createObjectStore('categories', { keyPath: 'id' });
          s.createIndex('travelId', 'travelId');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('backups')) {
          const s = db.createObjectStore('backups', { keyPath: 'id' });
          s.createIndex('at', 'at');
        }
        // v2 — 가족 코드 동기화 대기열/삭제 표시
        if (!db.objectStoreNames.contains('sync_pending')) {
          db.createObjectStore('sync_pending', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('sync_tombstones')) {
          db.createObjectStore('sync_tombstones', { keyPath: 'key' });
        }
        // 향후 마이그레이션 지점: old < 3 등 조건으로 필드 보정.
        void old;
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          try { db.close(); } catch (e) {}
          // v1.10.0 (개선11) — 닫힌 DB를 계속 재사용하지 않도록 다음 호출이 다시 열게 한다.
          dbPromise = null;
        };
        resolve(db);
      };
      const fail = (err) => {
        // v1.10.0 (개선11) — 실패한 Promise를 붙들고 있으면 새로고침 전까지 모든 저장이 실패한다.
        dbPromise = null;
        reject(err);
      };
      req.onerror = () => fail(req.error || new Error('IndexedDB를 열 수 없습니다.'));
      req.onblocked = () => fail(new Error('다른 탭에서 DB를 사용 중입니다. 앱을 다시 열어 주세요.'));
    });
    return dbPromise;
  }

  function promisify(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function getAll(store) {
    const db = await open();
    return promisify(db.transaction(store, 'readonly').objectStore(store).getAll());
  }

  async function get(store, key) {
    const db = await open();
    return promisify(db.transaction(store, 'readonly').objectStore(store).get(key));
  }

  async function put(store, value) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(value);
      tx.oncomplete = () => resolve(value);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('저장이 취소되었습니다.'));
    });
  }

  async function del(store, key) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('삭제가 취소되었습니다.'));
    });
  }

  /** 여러 스토어를 하나의 트랜잭션으로 변경한다. fn(tx, stores) 안에서 요청을 발행한다. */
  async function write(storeNames, fn) {
    const db = await open();
    const names = Array.isArray(storeNames) ? storeNames : [storeNames];
    return new Promise((resolve, reject) => {
      let tx;
      try {
        tx = db.transaction(names, 'readwrite');
      } catch (e) { reject(e); return; }
      const stores = {};
      names.forEach((n) => { stores[n] = tx.objectStore(n); });
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('트랜잭션이 취소되었습니다.'));
      try {
        result = fn(tx, stores);
        if (result && typeof result.catch === 'function') {
          result.catch((e) => { try { tx.abort(); } catch (_) {} reject(e); });
        }
      } catch (e) {
        try { tx.abort(); } catch (_) {}
        reject(e);
      }
    });
  }

  /** 전 스토어 초기화(복원/테스트용). 한 트랜잭션에서 처리. */
  async function clearAll() {
    const names = ['travels', 'expenses', 'cards', 'categories', 'settings', 'backups', 'sync_pending', 'sync_tombstones'];
    return write(names, (tx, s) => { names.forEach((n) => s[n].clear()); });
  }

  async function estimate() {
    if (navigator.storage && navigator.storage.estimate) {
      try { return await navigator.storage.estimate(); } catch (e) { return null; }
    }
    return null;
  }

  global.DB = { open, getAll, get, put, del, write, clearAll, estimate, DB_NAME, DB_VERSION };
})(window);
