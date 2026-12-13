/* 투포 여행 가계부 — 공통 유틸리티 */
(function (global) {
  'use strict';

  const CURRENCIES = [
    { code: 'JPY', symbol: '¥', decimals: 0, name: '일본 엔' },
    { code: 'USD', symbol: '$', decimals: 2, name: '미국 달러' },
    { code: 'EUR', symbol: '€', decimals: 2, name: '유로' },
    { code: 'TWD', symbol: 'NT$', decimals: 0, name: '대만 달러' },
    { code: 'THB', symbol: '฿', decimals: 2, name: '태국 바트' },
    { code: 'VND', symbol: '₫', decimals: 0, name: '베트남 동' },
    { code: 'GBP', symbol: '£', decimals: 2, name: '영국 파운드' },
    { code: 'CNY', symbol: '¥', decimals: 2, name: '중국 위안' },
    { code: 'AUD', symbol: 'A$', decimals: 2, name: '호주 달러' },
    { code: 'KRW', symbol: '₩', decimals: 0, name: '대한민국 원' },
    { code: 'HKD', symbol: 'HK$', decimals: 2, name: '홍콩 달러' },
    { code: 'SGD', symbol: 'S$', decimals: 2, name: '싱가포르 달러' },
    { code: 'PHP', symbol: '₱', decimals: 2, name: '필리핀 페소' },
    { code: 'MYR', symbol: 'RM', decimals: 2, name: '말레이시아 링깃' },
    { code: 'CAD', symbol: 'C$', decimals: 2, name: '캐나다 달러' },
    { code: 'CHF', symbol: 'CHF', decimals: 2, name: '스위스 프랑' }
  ];
  const PAYERS = ['빅포', '소포', '공동 비용', '사전 결제'];
  const TRIP_PAYERS = ['빅포', '소포', '공동 비용'];
  const PAYER_KEYS = {
    '빅포': 'big', '소포': 'small', '공동 비용': 'shared', '사전 결제': 'pre'
  };
  /* 주소(?payer=)에 쓰는 결제 주체 값 — 짧은 영문 슬러그. 한글 값도 함께 받아 준다. */
  const PAYER_SLUGS = {
    '빅포': 'bigpo', '소포': 'sopo', '공동 비용': 'shared', '사전 결제': 'pre'
  };

  /** 결제 주체 → 주소용 슬러그 (없으면 '') */
  function payerSlug(payer) {
    return PAYER_SLUGS[payer] || '';
  }

  /** 주소의 payer 값(슬러그·한글·키) → 결제 주체 (모르는 값이면 '') */
  function payerFromParam(value) {
    const v = String(value === null || value === undefined ? '' : value).trim();
    if (!v) return '';
    for (let i = 0; i < PAYERS.length; i++) {
      const p = PAYERS[i];
      if (v === p || v === PAYER_SLUGS[p] || v === PAYER_KEYS[p]) return p;
    }
    return '';
  }

  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

  /* 카테고리 마크 — SVG 라인 아이콘 + 파스텔 박스 (라이트/다크 배경·선 색) */
  const CAT_STYLE = {
    '비행기': { icon: 'cat-plane', tint: '#E8EEF7', tintDark: '#232C3A', ink: '#54749E', inkDark: '#A8C4E6' },
    '숙박': { icon: 'cat-bed', tint: '#E4EFE6', tintDark: '#22302A', ink: '#4E7D5E', inkDark: '#9BCBAB' },
    '식비': { icon: 'cat-food', tint: '#FBEBDD', tintDark: '#352A20', ink: '#BC703C', inkDark: '#EFAE7E' },
    '렌트카': { icon: 'cat-car', tint: '#E9EDF6', tintDark: '#252C38', ink: '#5A6E93', inkDark: '#A8B7D9' },
    '주유': { icon: 'cat-fuel', tint: '#F1EFE0', tintDark: '#2E2C21', ink: '#8A7A36', inkDark: '#D8C77E' },
    '주차': { icon: 'cat-parking', tint: '#E9EBF2', tintDark: '#262832', ink: '#57658E', inkDark: '#AAB6DC' },
    '톨비': { icon: 'cat-toll', tint: '#EFEAF3', tintDark: '#2C2732', ink: '#7A6392', inkDark: '#C4ABDC' },
    '교통': { icon: 'cat-transit', tint: '#E3EAF3', tintDark: '#232B33', ink: '#4C7492', inkDark: '#9CC0DA' },
    '쇼핑': { icon: 'cat-shopping', tint: '#EFE8F4', tintDark: '#2D2733', ink: '#7E5F9B', inkDark: '#C6A7E0' },
    '기념품': { icon: 'cat-gift', tint: '#F7E9EC', tintDark: '#342629', ink: '#B06171', inkDark: '#E4A6B2' },
    '관광': { icon: 'cat-map', tint: '#F5EFD9', tintDark: '#302C1F', ink: '#947D2E', inkDark: '#DCC77E' },
    '현금': { icon: 'cat-cash', tint: '#E7F0E3', tintDark: '#253022', ink: '#5B8450', inkDark: '#A5CF94' },
    '기타': { icon: 'cat-receipt', tint: '#EDEBE6', tintDark: '#292722', ink: '#7A7469', inkDark: '#BDB5A8' }
  };
  const CUSTOM_TINTS = [
    { tint: '#EAEFE6', tintDark: '#26302A', ink: '#557A5F', inkDark: '#A6CBAC' },
    { tint: '#F6E9DF', tintDark: '#332A22', ink: '#A8764A', inkDark: '#DFB080' },
    { tint: '#E6EDF5', tintDark: '#252C36', ink: '#4F7196', inkDark: '#9CBCD8' },
    { tint: '#F0E7F4', tintDark: '#2C2634', ink: '#7B5F97', inkDark: '#C0A5D8' },
    { tint: '#F4EFD8', tintDark: '#302C1E', ink: '#8C7A33', inkDark: '#D5C071' },
    { tint: '#E7F0ED', tintDark: '#23302C', ink: '#4E7F73', inkDark: '#93C8BB' }
  ];

  function catStyle(name) {
    const key = String(name || '');
    if (CAT_STYLE[key]) return CAT_STYLE[key];
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    const c = CUSTOM_TINTS[h % CUSTOM_TINTS.length];
    return { icon: 'cat-tag', tint: c.tint, tintDark: c.tintDark, ink: c.ink, inkDark: c.inkDark };
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  /** 로컬 시간대 기준 YYYY-MM-DD */
  function toISODate(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function todayISO() { return toISODate(new Date()); }

  function nowHHmm() {
    const d = new Date();
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function nowISO() { return new Date().toISOString(); }

  /** 'YYYY-MM-DD' → Date (로컬 자정) */
  function parseISODate(s) {
    if (!s) return null;
    const m = String(s).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  }

  function fmtDateShort(s) {
    const d = parseISODate(s);
    if (!d) return s || '';
    return (d.getMonth() + 1) + '.' + d.getDate() + ' (' + WEEK[d.getDay()] + ')';
  }
  function fmtDateLong(s) {
    const d = parseISODate(s);
    if (!d) return s || '';
    return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WEEK[d.getDay()] + ')';
  }
  /** 'YYYY-MM-DD' → '11월 22일 (일)' */
  function fmtDayLong(s) {
    const d = parseISODate(s);
    if (!d) return s || '';
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WEEK[d.getDay()] + ')';
  }

  /** 'YYYY-MM-DD' → '일' */
  function weekdayOf(s) {
    const d = parseISODate(s);
    return d ? WEEK[d.getDay()] : '';
  }

  function fmtDateTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function daysInclusive(start, end) {
    const a = parseISODate(start), b = parseISODate(end);
    if (!a || !b) return 1;
    const diff = Math.round((b - a) / 86400000) + 1;
    return diff > 0 ? diff : 1;
  }
  function addDays(s, n) {
    const d = parseISODate(s);
    if (!d) return s;
    d.setDate(d.getDate() + n);
    return toISODate(d);
  }

  function currencyInfo(code) {
    return CURRENCIES.find((c) => c.code === code) || { code: code || 'KRW', symbol: code || '', decimals: 2, name: code || '' };
  }

  /** 국가명으로 여행 기본 통화를 짐작한다 (입력 기본값용) */
  function guessCurrency(country) {
    const c = String(country || '');
    if (/일본|Japan|도쿄|오사카|삿포로|홋카이도|교토|후쿠오카/i.test(c)) return 'JPY';
    if (/미국|United States|USA/i.test(c)) return 'USD';
    if (/대만|Taiwan/i.test(c)) return 'TWD';
    if (/태국|Thailand/i.test(c)) return 'THB';
    if (/베트남|Vietnam/i.test(c)) return 'VND';
    if (/영국|United Kingdom|England/i.test(c)) return 'GBP';
    if (/중국|China/i.test(c)) return 'CNY';
    if (/호주|Australia/i.test(c)) return 'AUD';
    if (/유럽|프랑스|독일|이탈리아|스페인|France|Germany|Italy|Spain/i.test(c)) return 'EUR';
    if (/한국|대한민국|Korea/i.test(c)) return 'KRW';
    return 'JPY';
  }

  /** 기준 환율 입력 단위 — 100단위로 표시하는 통화(엔)와 1단위 통화 구분 */
  function fxUnitOf(code) {
    return code === 'JPY' ? 100 : 1;
  }

  /**
   * 기준 환율 표시값 — 1단위당 원화(perUnitKrw)를 기준 단위(unit) 금액으로 옮긴다.
   * 100엔처럼 큰 단위는 1원 단위 정수로, 1단위 통화도 100원을 넘으면 정수로 정리한다.
   * (예: JPY 8.207 → 100엔 821원 · USD 1,317.02 → 1달러 1,317원)
   */
  function fxKrwForUnit(perUnitKrw, unit) {
    const rate = Number(perUnitKrw);
    const u = Number(unit) > 0 ? Number(unit) : 1;
    if (!isFinite(rate) || rate <= 0) return null;
    const v = rate * u;
    return v >= 100 ? Math.round(v) : Math.round(v * 100) / 100;
  }

  /** 환율 API의 기준 시각 문자열 → YYYY-MM-DD (해석할 수 없으면 '') */
  function isoFromDateText(txt) {
    const s = String(txt || '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const d = new Date(s);
    return isNaN(d.getTime()) ? '' : toISODate(d);
  }

  /**
   * 최신 환율 조회 — 1 CODE가 몇 원인지. 무료·API 키 없음·CORS 허용 공개 API만 쓴다.
   * 1순위 open.er-api.com, 실패하면 jsdelivr의 @fawazahmed0/currency-api.
   * 성공: { perUnit, date, source } · 실패: Error(사용자에게 그대로 보여 줄 한국어 문구)
   */
  async function fetchKrwRate(code, fetchImpl) {
    const cur = String(code || '').toUpperCase();
    if (!cur || cur === 'KRW') throw new Error('원화(KRW)는 환율을 불러올 필요가 없어요.');
    const f = fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!f) throw new Error('이 브라우저에서는 환율을 불러올 수 없어요. 직접 입력해 주세요.');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('오프라인 상태예요. 인터넷에 연결되면 다시 시도해 주세요.');
    }
    const ask = async (url, parse) => {
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, 9000) : null;
      let res = null;
      try {
        res = await f(url, { cache: 'no-store', mode: 'cors', credentials: 'omit', signal: ctrl ? ctrl.signal : undefined });
      } catch (e) {
        return null;
      } finally {
        if (timer) clearTimeout(timer);
      }
      if (!res || !res.ok) return null;
      let body = null;
      try { body = await res.json(); } catch (e) { return null; }
      return parse(body);
    };
    const first = await ask('https://open.er-api.com/v6/latest/' + cur, (j) => {
      if (!j || j.result !== 'success' || !j.rates) return null;
      const v = Number(j.rates.KRW);
      if (!isFinite(v) || v <= 0) return null;
      return { perUnit: v, date: isoFromDateText(j.time_last_update_utc), source: 'open.er-api.com' };
    });
    if (first) return first;
    const key = cur.toLowerCase();
    const second = await ask('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/' + key + '.json', (j) => {
      const row = j && j[key];
      const v = row ? Number(row.krw) : NaN;
      if (!isFinite(v) || v <= 0) return null;
      return { perUnit: v, date: isoFromDateText(j.date), source: 'currency-api' };
    });
    if (second) return second;
    throw new Error('환율을 불러오지 못했어요. 직접 입력해 주세요.');
  }

  function groupThousands(str) {
    const parts = String(str).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }

  /**
   * v1.10.2 — 금액 입력칸용 1,000단위 쉼표.
   * 정수부만 3자리마다 쉼표를 넣고, 소수점·소수부·맨 앞 '-'는 그대로 둔다.
   * 입력 도중의 "1234." · "1234.0" · ".5"도 깨지지 않게 살린다.
   * 저장·계산은 U.num()이 쉼표를 지우고 읽으므로 값 자체는 그대로 쓸 수 있다.
   */
  function moneyText(v) {
    if (v === null || v === undefined) return '';
    let s = String(v).replace(/[^\d.,\-]/g, '');
    const neg = s.charAt(0) === '-';
    s = s.replace(/-/g, '');
    const dot = s.indexOf('.');
    let intPart = dot >= 0 ? s.slice(0, dot) : s;
    const fracPart = dot >= 0 ? s.slice(dot + 1).replace(/\./g, '') : null;
    intPart = intPart.replace(/,/g, '').replace(/^0+(?=\d)/, '');
    let out = (neg ? '-' : '') + intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (fracPart !== null) out += '.' + fracPart;
    return out;
  }

  /** 쉼표를 뺀 글자 수(significant)를 기준으로 서식이 바뀐 문자열의 커서 위치를 찾는다 */
  function caretFor(text, significant) {
    if (!significant || significant <= 0) return 0;
    let seen = 0;
    for (let i = 0; i < text.length; i++) {
      if (text.charAt(i) !== ',') seen++;
      if (seen >= significant) return i + 1;
    }
    return text.length;
  }

  /**
   * v1.10.2 — 입력칸에 1,000단위 쉼표를 실시간으로 넣는다.
   * 지금 값은 즉시 서식하고, input마다 서식한 뒤 커서는 '쉼표를 뺀 글자 수' 기준으로 되돌려
   * 중간 수정·지우기에서 커서가 맨 뒤로 튀지 않는다. onChange에는 서식된 값을 넘긴다.
   */
  function bindMoneyInput(el, onChange) {
    if (!el) return null;
    el.value = moneyText(el.value);
    el.addEventListener('input', function () {
      const raw = el.value;
      const caret = el.selectionStart;
      const before = (caret === null || caret === undefined) ? raw.length : caret;
      const significant = raw.slice(0, before).replace(/,/g, '').length;
      const next = moneyText(raw);
      if (next !== raw) {
        el.value = next;
        const pos = caretFor(next, significant);
        try { el.setSelectionRange(pos, pos); } catch (e) {}
      }
      if (onChange) onChange(next);
    });
    return el;
  }

  function fmtNumber(n, decimals) {
    if (n === null || n === undefined || n === '' || isNaN(Number(n))) return '—';
    const d = decimals === undefined ? 0 : decimals;
    return groupThousands(Number(n).toFixed(d));
  }

  function fmtLocal(amount, code) {
    const info = currencyInfo(code);
    if (amount === null || amount === undefined || amount === '' || isNaN(Number(amount))) return '—';
    return info.symbol + ' ' + fmtNumber(amount, info.decimals);
  }

  function fmtKrw(n) {
    if (n === null || n === undefined || n === '' || isNaN(Number(n))) return '—';
    return '₩' + fmtNumber(Math.round(Number(n)), 0);
  }

  function fmtKrwPlain(n) {
    if (n === null || n === undefined || n === '' || isNaN(Number(n))) return '—';
    return fmtNumber(Math.round(Number(n)), 0) + '원';
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function num(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v).trim();
    if (!s) return null;
    // 통화 기호·단위·공백 제거, 콤마 제거
    s = s.replace(/[₩$€£¥₫฿₱]/g, '').replace(/NT\$|HK\$|A\$|S\$|RM|CHF/gi, '')
      .replace(/원|엔|달러|유로|바트|동|위안|페소|링깃|프랑|krw|jpy|usd|eur|twd|thb|vnd|gbp|cny|aud|hkd|sgd|php|myr|cad|chf/gi, '')
      .replace(/,/g, '').replace(/\s/g, '');
    if (s === '' || s === '-' || s === '.') return null;
    // 괄호 음수 (1,200) 표기
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    const n = Number(s);
    if (!isFinite(n)) return null;
    return neg ? -n : n;
  }

  function round2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }

  function debounce(fn, ms) {
    let t = null;
    return function () {
      const args = arguments, ctx = this;
      clearTimeout(t);
      t = setTimeout(() => fn.apply(ctx, args), ms);
    };
  }

  function clone(o) {
    if (o === null || o === undefined) return o;
    if (typeof structuredClone === 'function') {
      try { return structuredClone(o); } catch (e) {}
    }
    return JSON.parse(JSON.stringify(o));
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 1500);
  }

  function safeFileName(s) {
    return String(s || '투포').replace(/[\\/:*?"<>|\n\r\t]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 60);
  }

  function readFileAsArrayBuffer(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error || new Error('파일을 읽지 못했습니다.'));
      r.readAsArrayBuffer(file);
    });
  }

  function readFileAsText(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error || new Error('파일을 읽지 못했습니다.'));
      r.readAsText(file, 'utf-8');
    });
  }

  function normalizeHeader(s) {
    return String(s || '').replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '')
      .replace(/[\s_\-./·:]/g, '').toLowerCase();
  }

  function sum(arr) { return arr.reduce((a, b) => a + (Number(b) || 0), 0); }

  function monthDay(s) {
    const d = parseISODate(s);
    return d ? (d.getMonth() + 1) + '/' + d.getDate() : s;
  }

  global.U = {
    CURRENCIES, PAYERS, TRIP_PAYERS, PAYER_KEYS, PAYER_SLUGS, WEEK, CAT_STYLE,
    payerSlug, payerFromParam,
    catStyle, pad2, toISODate, todayISO, nowHHmm, nowISO, parseISODate,
    fmtDateShort, fmtDateLong, fmtDayLong, weekdayOf, fmtDateTime, daysInclusive, addDays,
    currencyInfo, guessCurrency, fxUnitOf, fxKrwForUnit, isoFromDateText, fetchKrwRate,
    fmtNumber, fmtLocal, fmtKrw, fmtKrwPlain, groupThousands, moneyText, caretFor, bindMoneyInput,
    uid, esc, num, round2, debounce, clone, downloadBlob, safeFileName,
    readFileAsArrayBuffer, readFileAsText, normalizeHeader, sum, monthDay
  };
})(window);
