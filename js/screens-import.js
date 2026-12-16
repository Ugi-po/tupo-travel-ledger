/* 과거 여행 엑셀(.xlsx/.csv) 일괄 가져오기 */
(function () {
  'use strict';

  const FIELD_DEFS = [
    { key: 'date', label: '날짜', required: true, syn: ['날짜', '일자', '일시', '사용일', '사용일자', 'date', '날짜시간', '거래일', '거래일자'] },
    { key: 'title', label: '지출 내역', required: true, syn: ['지출내역', '내역', '지출내용', '내용', '항목', '사용내역', '품목', '금액내역', 'description', 'item', 'title'] },
    { key: 'place', label: '장소', required: false, syn: ['장소', '위치', '매장', '매장명', '가맹점', 'place', 'location'] },
    { key: 'category', label: '카테고리', required: false, syn: ['카테고리', '분류', '구분', '항목분류', 'category', 'catrgory'] },
    { key: 'currency', label: '현지 통화', required: false, syn: ['현지통화', '통화', '통화종류', 'currency', 'currencycode'] },
    { key: 'localAmount', label: '현지 금액', required: true, syn: ['현지금액', '현지금액원', '사용금액', '결제금액', '금액', 'amount', 'localamount'] },
    { key: 'krwAmount', label: '원화 금액', required: false, syn: ['원화금액', '원화', '원화청구액', '청구금액', '원화환산', 'krw', 'krwamount'] },
    { key: 'krwFlag', label: '원화 확정 여부', required: false, syn: ['원화확정여부', '확정여부', '확정', 'confirmed', 'krwconfirmed'] },
    { key: 'payer', label: '결제 주체', required: false, syn: ['결제주체', '결제자', '사용자', '지출자', '결제주체명', 'payer'] },
    { key: 'payment', label: '결제 수단', required: false, syn: ['결제수단', '수단', '결제방법', 'payment', 'paymentmethod'] },
    { key: 'card', label: '카드', required: false, syn: ['카드', '카드명', '카드사', '카드이름', 'card', 'cardname'] },
    { key: 'memo', label: '메모', required: false, syn: ['메모', '비고', '참고', 'note', 'memo', 'remark'] },
    { key: 'travelName', label: '여행명', required: false, syn: ['여행명', '여행', 'trip', 'travelname'] }
  ];

  let imp = null;

  function reset() {
    imp = {
      step: 'select',
      fileName: '',
      format: '',
      sheetName: '',
      headers: [],
      rows: [],
      mapping: {},
      travelMode: 'existing',
      travelId: UI.currentTravelId(),
      newTravel: { name: '', country: '', start: '', end: '' },
      defaultPayer: '공동 비용',
      defaultCategory: '기타',
      defaultCurrency: 'KRW',
      catRes: {},
      cardRes: {},
      error: '',
      result: null,
      doneShown: false,
      parsing: false
    };
  }
  reset();

  /* ---------- 값 정규화 ---------- */
  function normHeader(s) { return U.normalizeHeader(s).replace(/[()[\]{}]/g, ''); }

  /* 헤더 자동 인식 — 여러 시트 중 '지출 내역' 시트/헤더 행을 찾아낸다 */
  const HEADER_SYNONYMS = (function () {
    const out = [];
    FIELD_DEFS.forEach((f) => f.syn.forEach((s) => { const n = normHeader(s); if (n) out.push({ key: f.key, s: n }); }));
    return out;
  })();

  function headerMatchCount(row) {
    const found = {};
    (row || []).forEach((cell) => {
      const h = normHeader(cell);
      if (!h) return;
      HEADER_SYNONYMS.forEach((m) => {
        if (h === m.s || (Math.min(h.length, m.s.length) >= 2 && (h.indexOf(m.s) >= 0 || m.s.indexOf(h) >= 0))) found[m.key] = true;
      });
    });
    return Object.keys(found).length;
  }

  /** 가장 그럴듯한 시트 + 헤더 행 선택 (xlsx 여러 시트·재업로드 대용) */
  function pickSheet(data) {
    const list = (data.sheets && data.sheets.length) ? data.sheets : [{ name: data.sheetName || '', rows: data.rows || [] }];
    let best = null;
    list.forEach((sh, si) => {
      const rows = sh.rows || [];
      const limit = Math.min(rows.length, 12);
      for (let i = 0; i < limit; i++) {
        const score = headerMatchCount(rows[i]);
        if (score < 2) continue;
        const bonus = /지출\s*내역/.test(String(sh.name || '')) ? 0.5 : 0;
        const cand = { sheet: sh, headerIndex: i, score: score + bonus, index: si };
        if (!best || cand.score > best.score) best = cand;
      }
    });
    if (!best) return { rows: data.rows || [], headerIndex: 0, sheetName: data.sheetName || '', matched: false };
    return { rows: best.sheet.rows || [], headerIndex: best.headerIndex, sheetName: best.sheet.name || '', matched: true };
  }

  function autoMap(headers) {
    const map = {};
    const used = {};
    FIELD_DEFS.forEach((f) => {
      const syns = f.syn.map(normHeader);
      let found = -1;
      for (let i = 0; i < headers.length; i++) {
        if (used[i]) continue;
        const h = normHeader(headers[i]);
        if (syns.indexOf(h) >= 0) { found = i; break; }
      }
      if (found < 0) {
        for (let i = 0; i < headers.length; i++) {
          if (used[i]) continue;
          const h = normHeader(headers[i]);
          if (syns.some((s) => s && (h.indexOf(s) >= 0 || s.indexOf(h) >= 0) && Math.min(h.length, s.length) >= 2)) { found = i; break; }
        }
      }
      if (found >= 0) used[found] = true;
      map[f.key] = found;
    });
    return map;
  }

  function serialToDate(serial) {
    const epoch = Date.UTC(1899, 11, 30);
    const d = new Date(epoch + Math.round(serial * 86400000));
    return { date: d.getUTCFullYear() + '-' + U.pad2(d.getUTCMonth() + 1) + '-' + U.pad2(d.getUTCDate()), time: '' };
  }

  function parseDateCell(v) {
    if (v === null || v === undefined) return null;
    if (v instanceof Date && !isNaN(v.getTime())) {
      return { date: U.toISODate(v), time: U.pad2(v.getHours()) + ':' + U.pad2(v.getMinutes()) };
    }
    let s = String(v).trim();
    if (!s) return null;
    s = s.replace(/\u00a0/g, ' ');
    // 엑셀 시리얼
    if (/^\d{5}(\.\d+)?$/.test(s)) return serialToDate(Number(s));
    // 2026-10-02 / 2026.10.02 / 2026/10/02 / 2026년 10월 2일 (+ 시간)
    let m = s.match(/^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?(?:[ T]+(\d{1,2})\s*:\s*(\d{2})(?:\s*:\s*\d{2})?)?/);
    if (m) {
      const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
        return {
          date: y + '-' + U.pad2(mo) + '-' + U.pad2(d),
          time: m[4] !== undefined ? U.pad2(Number(m[4])) + ':' + m[5] : ''
        };
      }
    }
    // 20261002
    m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (m) return { date: m[1] + '-' + m[2] + '-' + m[3], time: '' };
    return null;
  }

  function normCurrency(v) {
    if (v === null || v === undefined) return null;
    const raw = String(v).trim();
    if (!raw) return null;
    const s = raw.toUpperCase().replace(/\s/g, '');
    const map = {
      '¥': 'JPY', '￥': 'JPY', '엔': 'JPY', '엔화': 'JPY', 'JPY': 'JPY',
      '$': 'USD', '달러': 'USD', 'USD': 'USD',
      '€': 'EUR', '유로': 'EUR', 'EUR': 'EUR',
      'NT$': 'TWD', 'TWD': 'TWD', '대만달러': 'TWD',
      '฿': 'THB', 'THB': 'THB', '바트': 'THB',
      '₫': 'VND', 'VND': 'VND', '동': 'VND',
      '£': 'GBP', 'GBP': 'GBP', '파운드': 'GBP',
      '元': 'CNY', 'CNY': 'CNY', '위안': 'CNY', 'RMB': 'CNY',
      'A$': 'AUD', 'AUD': 'AUD', '호주달러': 'AUD',
      '₩': 'KRW', '원': 'KRW', 'KRW': 'KRW', 'WON': 'KRW',
      'HK$': 'HKD', 'HKD': 'HKD', 'S$': 'SGD', 'SGD': 'SGD', 'PHP': 'PHP', 'MYR': 'MYR'
    };
    return map[s] || null;
  }

  function normPayer(v) {
    if (v === null || v === undefined) return null;
    const s = String(v).replace(/\s/g, '').toLowerCase();
    if (!s) return null;
    if (s.indexOf('사전') >= 0 || s === 'pre' || s === 'prepaid') return '사전 결제';
    if (s.indexOf('공동') >= 0 || s.indexOf('공용') >= 0 || s === 'shared' || s === 'common') return '공동 비용';
    if (s.indexOf('빅포') >= 0 || s === 'big') return '빅포';
    if (s.indexOf('소포') >= 0 || s === 'small') return '소포';
    return 'UNKNOWN';
  }

  function normPayment(v) {
    if (v === null || v === undefined) return null;
    const s = String(v).replace(/\s/g, '').toLowerCase();
    if (!s) return null;
    if (s.indexOf('현금') >= 0 || s.indexOf('cash') >= 0 || s.indexOf('현찰') >= 0) return 'cash';
    if (s.indexOf('카드') >= 0 || s.indexOf('card') >= 0 || s.indexOf('신용') >= 0 || s.indexOf('체크') >= 0) return 'card';
    return null;
  }

  function flagUnconfirmed(v) {
    if (v === null || v === undefined) return false;
    const s = String(v).replace(/\s/g, '');
    return s === '미확정' || s.toLowerCase() === 'unconfirmed' || s === 'no' || s === 'false' || s === 'x';
  }

  function travelDateRange() {
    const dates = [];
    imp.rows.forEach((r) => {
      const raw = fieldValue(r, 'date');
      const p = parseDateCell(raw);
      if (p) dates.push(p.date);
    });
    dates.sort();
    return dates.length ? { start: dates[0], end: dates[dates.length - 1] } : { start: U.todayISO(), end: U.todayISO() };
  }

  function fieldValue(row, key) {
    const idx = imp.mapping[key];
    if (idx === undefined || idx < 0) return '';
    const v = row[idx];
    return v === undefined || v === null ? '' : v;
  }

  function uniqueNames(key) {
    const set = [];
    imp.rows.forEach((r) => {
      const v = String(fieldValue(r, key) || '').trim();
      if (v && set.indexOf(v) < 0) set.push(v);
    });
    return set;
  }

  /* ---------- 행 검증/변환 ---------- */
  function buildRow(raw, travel, existingCats) {
    const warnings = [];
    const errors = [];
    const dateRaw = fieldValue(raw, 'date');
    const parsed = parseDateCell(dateRaw);
    if (!parsed) errors.push('날짜를 해석할 수 없음(' + (dateRaw === '' ? '비어 있음' : String(dateRaw).slice(0, 18)) + ')');

    const title = String(fieldValue(raw, 'title') || '').trim();
    if (!title) errors.push('지출 내역이 비어 있음');

    let currency = normCurrency(fieldValue(raw, 'currency'));
    if (!currency) {
      if (String(fieldValue(raw, 'currency') || '').trim()) warnings.push('통화를 알 수 없어 ' + imp.defaultCurrency + '로 처리');
      currency = imp.defaultCurrency;
    }

    let local = U.num(fieldValue(raw, 'localAmount'));
    let krw = U.num(fieldValue(raw, 'krwAmount'));
    if (local === null && currency === 'KRW' && krw !== null) local = krw;
    if (local === null) errors.push('현지 금액이 비어 있거나 숫자가 아님');
    if (currency === 'KRW') {
      if (krw === null) krw = local;
      if (local === null) local = krw;
    }
    if (String(fieldValue(raw, 'krwAmount') || '').trim() && U.num(fieldValue(raw, 'krwAmount')) === null) {
      warnings.push('원화 금액을 숫자로 읽지 못해 미확정 처리');
    }
    if (flagUnconfirmed(fieldValue(raw, 'krwFlag')) && krw !== null) {
      warnings.push('확정 여부가 "미확정"이라 원화 금액을 비워 둠');
      krw = null;
    }

    let payerRaw = fieldValue(raw, 'payer');
    let payer = normPayer(payerRaw);
    if (payer === 'UNKNOWN') { warnings.push('결제 주체 "' + String(payerRaw).slice(0, 12) + '"를 알 수 없어 ' + imp.defaultPayer + '(으)로 처리'); payer = imp.defaultPayer; }
    else if (!payer) { payer = imp.defaultPayer; if (String(payerRaw).trim() === '') warnings.push('결제 주체가 비어 있어 ' + imp.defaultPayer + '(으)로 처리'); }

    let payment = normPayment(fieldValue(raw, 'payment'));
    const cardName = String(fieldValue(raw, 'card') || '').trim();
    if (!payment) payment = cardName ? 'card' : 'cash';
    if (payment === 'card' && !cardName) { warnings.push('카드명이 없어 현금으로 처리'); payment = 'cash'; }

    let categoryName = String(fieldValue(raw, 'category') || '').trim();
    if (!categoryName) { categoryName = imp.defaultCategory; warnings.push('카테고리가 비어 있어 ' + imp.defaultCategory + '(으)로 처리'); }
    const res = imp.catRes[categoryName];
    if (res && res !== '__new__') categoryName = res;

    let cardOut = cardName;
    if (payment === 'card') {
      const cres = imp.cardRes[cardName];
      if (cres === '__ignore__') { payment = 'cash'; cardOut = ''; }
      else if (cres && cres !== '__new__') cardOut = cres;
    }

    if (parsed && travel && travel.startDate && travel.endDate) {
      if (parsed.date < travel.startDate || parsed.date > travel.endDate) {
        warnings.push('여행 기간(' + U.fmtDateShort(travel.startDate) + '~' + U.fmtDateShort(travel.endDate) + ') 밖');
      }
    }

    const data = {
      date: parsed ? parsed.date : '',
      time: parsed ? parsed.time : '',
      title: title,
      place: String(fieldValue(raw, 'place') || '').trim(),
      categoryName: categoryName,
      currency: currency,
      localAmount: local,
      krwAmount: krw,
      payer: payer,
      paymentMethod: payment,
      cardName: cardOut,
      memo: String(fieldValue(raw, 'memo') || '').trim()
    };
    return { ok: errors.length === 0, errors: errors, warnings: warnings, data: data };
  }

  function targetTravelPreview() {
    if (imp.travelMode === 'existing') {
      return Store.travel(imp.travelId) || { name: '', startDate: '', endDate: '' };
    }
    const range = travelDateRange();
    return {
      name: imp.newTravel.name,
      startDate: imp.newTravel.start || range.start,
      endDate: imp.newTravel.end || range.end
    };
  }

  function analyze() {
    const travel = targetTravelPreview();
    const results = imp.rows.map((r) => buildRow(r, travel, null));
    const valid = results.filter((r) => r.ok);
    return {
      results: results,
      valid: valid,
      errorCount: results.length - valid.length,
      warnCount: results.filter((r) => r.warnings.length).length,
      newCats: uniqueNames('category').filter((n) => {
        const res = imp.catRes[n];
        if (res && res !== '__new__') return false;
        return !Store.categoriesOf(imp.travelMode === 'existing' ? imp.travelId : '').some((c) => c.name === n);
      }),
      newCards: uniqueNames('card').filter((n) => {
        const res = imp.cardRes[n];
        if (res && res !== '__new__') return false;
        return !Store.state.cards.some((c) => c.name === n);
      })
    };
  }

  /* ---------- 파일 읽기 ---------- */
  async function readFile(file) {
    // v1.10.3 — 큰 엑셀 파일은 몇 초 걸릴 수 있다. 그동안 실제 화면 모양의 스켈레톤을 보여 준다.
    imp.parsing = true;
    imp.error = '';
    UI.render();
    await new Promise((r) => setTimeout(r, 40));    // 스켈레톤이 먼저 그려지도록 한 프레임 양보
    try {
      const data = await Spreadsheet.readSpreadsheet(file);
      const picked = pickSheet(data);
      const all = picked.rows || [];
      if (!all.length || all.length < picked.headerIndex + 2) throw new Error('파일에 헤더와 데이터 행이 필요합니다.');
      imp.fileName = file.name;
      imp.format = data.format;
      imp.sheetName = picked.sheetName || data.sheetName;
      imp.headers = (all[picked.headerIndex] || []).map((h) => String(h === null || h === undefined ? '' : h));
      imp.rows = all.slice(picked.headerIndex + 1).filter((r) => r && r.some((c) => String(c).trim() !== ''));
      imp.mapping = autoMap(imp.headers);
      imp.catRes = {};
      imp.cardRes = {};

      const range = travelDateRange();
      const travelNameFromFile = (function () {
        const idx = imp.mapping.travelName;
        if (idx === undefined || idx < 0) return '';
        for (let i = 0; i < imp.rows.length; i++) {
          const v = String(imp.rows[i][idx] || '').trim();
          if (v) return v;
        }
        return '';
      })();
      imp.newTravel = {
        name: travelNameFromFile || ('가져온 여행 ' + U.fmtDateShort(range.start)),
        country: '',
        start: range.start,
        end: range.end
      };
      if (imp.travelMode === 'existing' && !Store.travel(imp.travelId)) {
        const cur = UI.currentTravelId();
        if (cur) imp.travelId = cur;
        else imp.travelMode = 'new';
      }
      imp.step = 'map';
      imp.parsing = false;
      UI.render();
    } catch (e) {
      imp.parsing = false;
      imp.error = e.message || String(e);
      imp.step = 'select';
      UI.render();
      UI.toast('파일을 읽지 못했습니다: ' + imp.error, 'err');
    }
  }

  /* ---------- 화면 ---------- */
  function stepSelect() {
    if (imp.parsing) {
      // v1.10.3 — 파일을 읽는 동안 실제 카드 모양의 스켈레톤(입력 UI는 잠시 감춘다).
      const skel = '<div class="card pad">' +
        '<div class="eyebrow">파일 읽는 중</div>' +
        '<h2 style="font-size:18px;font-weight:780;letter-spacing:-.4px;margin:4px 0 0">엑셀·CSV를 살펴보고 있어요</h2>' +
        '<div class="small muted mt8">시트와 컬럼을 읽는 중입니다. 잠시만 기다려 주세요.</div>' +
        '<div class="mt16">' + UI.skeleton('lines') + '</div>' +
        '</div>' +
        '<div class="section">' + UI.skeleton('list', { rows: 3, hero: false }) + '</div>';
      return {
        title: '엑셀 가져오기',
        sub: '파일 읽는 중',
        tab: 'more',
        backTo: '#/more',
        html: skel
      };
    }
    let html = '<div class="card pad"><div class="eyebrow">과거 여행 정리</div>' +
      '<h2 style="font-size:19px;font-weight:780;letter-spacing:-.4px;margin-top:4px">엑셀·CSV로 한 번에 가져오기</h2>' +
      '<div class="small muted mt8">이미 정리해 둔 과거 여행 지출을 업로드하면, 컬럼을 자동으로 맞춰 미리보기 후 등록합니다.</div>' +
      '<div class="drop mt16"><div class="di">' + UI.icon('upload') + '</div><div class="dt">파일 선택</div><div class="ds">.xlsx 또는 .csv · UTF-8 / EUC-KR 모두 지원</div>' +
      '<div class="mt12"><button class="btn primary" id="imp-pick">파일 선택하기</button></div>' +
      '<input type="file" id="imp-file" accept=".xlsx,.csv,.txt" style="display:none"></div>' +
      '<div class="row between mt16"><div class="small muted">표준 양식이 필요하면</div>' +
      '<div class="row"><button class="btn sm ghost" data-tpl="xlsx">XLSX 양식</button><button class="btn sm ghost" data-tpl="csv">CSV 양식</button></div></div>' +
      '</div>';

    if (imp.error) {
      html += '<div class="info-box danger mt16">' + UI.icon('alert') + '<div>' + U.esc(imp.error) + '</div></div>';
    }

    html += '<div class="info-box mt16"><span class="ii">' + UI.icon('shield') + '</span><div><b>안전 장치</b><br>가져오기를 실행하기 직전에 현재 데이터를 자동 백업 스냅샷으로 저장합니다. 문제가 생기면 백업·복원에서 되돌릴 수 있습니다.</div></div>';

    html += '<div class="section"><div class="section-head"><h2>어떤 컬럼을 읽나요?</h2></div><div class="card pad">' +
      '<div class="chip-line">' + FIELD_DEFS.map((f) => '<span class="chip" style="font-size:12px">' + f.label + (f.required ? ' *' : '') + '</span>').join('') + '</div>' +
      '<div class="help">첫 줄은 헤더로 인식합니다. 없어도 자동으로 매핑할 수 있게 다음 단계에서 직접 고를 수 있습니다. 내보내기 파일을 그대로 다시 올려도 됩니다.</div>' +
      '</div></div>';

    return {
      title: '엑셀 가져오기',
      sub: '과거 여행 일괄 등록',
      tab: 'more',
      backTo: '#/more',
      html: html,
      mount: function (el) {
        const input = el.querySelector('#imp-file');
        el.querySelector('#imp-pick').onclick = () => input.click();
        input.onchange = async () => {
          const f = input.files && input.files[0];
          if (!f) return;
          await readFile(f);
        };
        el.querySelectorAll('[data-tpl]').forEach((b) => { b.onclick = () => LedgerIO.template(b.getAttribute('data-tpl')); });
      }
    };
  }

  function optionList() {
    return '<option value="-1">사용 안 함</option>' + imp.headers.map((h, i) => '<option value="' + i + '">' + U.esc(h || ('열 ' + (i + 1))) + '</option>').join('');
  }

  function stepMap() {
    const travel = targetTravelPreview();
    const ana = analyze();
    const existingCats = imp.travelMode === 'existing' && imp.travelId ? Store.categoriesOf(imp.travelId) : [];
    const catNames = uniqueNames('category');
    const cardNames = uniqueNames('card');

    let html = '<div class="card pad">' +
      '<div class="row between"><div><div class="eyebrow">' + (imp.format === 'csv' ? 'CSV' : 'XLSX') + ' · ' + U.esc(imp.sheetName) + '</div>' +
      '<div style="font-size:16px;font-weight:750;margin-top:3px;word-break:break-all">' + U.esc(imp.fileName) + '</div></div>' +
      '<button class="btn sm ghost" id="imp-change">다른 파일</button></div>' +
      '<div class="row mt12" style="gap:6px;flex-wrap:wrap">' +
      '<span class="badge">전체 ' + imp.rows.length + '행</span>' +
      '<span class="badge green">가져올 ' + ana.valid.length + '행</span>' +
      (ana.errorCount ? '<span class="badge red">오류 ' + ana.errorCount + '</span>' : '') +
      (ana.warnCount ? '<span class="badge amber">경고 ' + ana.warnCount + '</span>' : '') +
      '</div></div>';

    /* 대상 여행 */
    html += '<div class="section"><div class="section-head"><h2>어디로 가져올까요?</h2></div><div class="card pad">' +
      '<div class="seg"><button class="sb ' + (imp.travelMode === 'existing' ? 'on' : '') + '" data-mode="existing">기존 여행</button>' +
      '<button class="sb ' + (imp.travelMode === 'new' ? 'on' : '') + '" data-mode="new">새 여행 만들기</button></div>';

    if (imp.travelMode === 'existing') {
      const travels = Store.sortedTravels();
      html += '<div class="field"><label class="form-label">대상 여행</label><select class="select" id="imp-travel">' +
        (travels.length ? travels.map((t) => '<option value="' + t.id + '"' + (t.id === imp.travelId ? ' selected' : '') + '>' +
          U.esc(t.name) + ' (' + U.fmtDateShort(t.startDate) + '~' + U.fmtDateShort(t.endDate) + ')' + (t.archived ? ' · 보관' : '') + '</option>').join('')
          : '<option value="">여행이 없습니다</option>') + '</select>' +
        '<div class="help">새 여행을 바로 만들려면 위에서 <b>새 여행 만들기</b>를 선택하세요.</div></div>';
    } else {
      html += '<div class="field-row mt16"><div><label class="form-label">여행명</label><input class="input" id="imp-new-name" value="' + U.esc(imp.newTravel.name) + '" maxlength="40"></div>' +
        '<div><label class="form-label">국가</label><input class="input" id="imp-new-country" value="' + U.esc(imp.newTravel.country) + '" placeholder="예: 일본" maxlength="30"></div></div>' +
        '<div class="field-row mt12"><div><label class="form-label">시작일</label><input class="input" id="imp-new-start" type="date" value="' + U.esc(imp.newTravel.start || travel.startDate) + '"></div>' +
        '<div><label class="form-label">종료일</label><input class="input" id="imp-new-end" type="date" value="' + U.esc(imp.newTravel.end || travel.endDate) + '"></div></div>' +
        '<div class="help">비워 두면 파일의 날짜 범위로 자동 설정됩니다. 새 여행에는 기본 카테고리 13개가 함께 만들어집니다.</div>';
    }
    html += '</div></div>';

    /* 컬럼 매핑 */
    html += '<div class="section"><div class="section-head"><h2>컬럼 매핑</h2><span class="sub">자동 인식 · 직접 변경 가능</span></div><div class="card pad">' +
      '<div class="map-grid">' + FIELD_DEFS.map((f) =>
        '<div class="map-row"><div class="mk">' + f.label + (f.required ? ' <span style="color:var(--primary-2)">*</span>' : '') + '</div>' +
        '<select class="select" data-map="' + f.key + '">' +
        '<option value="-1">사용 안 함</option>' +
        imp.headers.map((h, i) => '<option value="' + i + '"' + (imp.mapping[f.key] === i ? ' selected' : '') + '>' + U.esc(h || ('열 ' + (i + 1))) + '</option>').join('') +
        '</select></div>').join('') + '</div>' +
      '<div class="help">* 표시는 필수입니다. 날짜·지출 내역·현지 금액이 없으면 해당 행은 건너뜁니다.</div></div></div>';

    /* 기본값 */
    html += '<div class="section"><div class="section-head"><h2>비어 있을 때 기본값</h2></div><div class="card pad">' +
      '<div class="field-row"><div><label class="form-label">결제 주체</label><select class="select" id="imp-def-payer">' +
      U.PAYERS.map((p) => '<option value="' + p + '"' + (imp.defaultPayer === p ? ' selected' : '') + '>' + p + '</option>').join('') + '</select></div>' +
      '<div><label class="form-label">현지 통화</label><select class="select" id="imp-def-cur">' +
      U.CURRENCIES.map((c) => '<option value="' + c.code + '"' + (imp.defaultCurrency === c.code ? ' selected' : '') + '>' + c.code + ' · ' + c.name + '</option>').join('') + '</select></div></div>' +
      '<div class="field"><label class="form-label">카테고리</label><select class="select" id="imp-def-cat">' +
      (existingCats.length ? existingCats.map((c) => '<option value="' + U.esc(c.name) + '"' + (imp.defaultCategory === c.name ? ' selected' : '') + '>' + U.esc(c.name) + '</option>').join('')
        : Store.DEFAULT_CATEGORIES.map((n) => '<option value="' + n + '"' + (imp.defaultCategory === n ? ' selected' : '') + '>' + n + '</option>').join('')) +
      '</select><div class="help">카테고리 컬럼이 비어 있는 행에 적용됩니다.</div></div></div></div>';

    /* 카테고리/카드 매칭 */
    if (catNames.length) {
      html += '<div class="section"><div class="section-head"><h2>카테고리 매칭</h2><span class="sub">' + catNames.length + '종</span></div><div class="card pad">' +
        catNames.map((n) => {
          const matched = existingCats.find((c) => c.name === n);
          const sel = imp.catRes[n] || (matched ? n : '__new__');
          return '<div class="map-row"><div class="mk" style="font-size:12.5px">' + U.esc(n) + '</div><select class="select" data-catres="' + U.esc(n) + '">' +
            '<option value="__new__"' + (sel === '__new__' ? ' selected' : '') + '>새로 만들기' + (matched ? '' : ' (없음)') + '</option>' +
            existingCats.map((c) => '<option value="' + U.esc(c.name) + '"' + (sel === c.name ? ' selected' : '') + '>' + U.esc(c.name) + '에 매칭</option>').join('') +
            '</select></div>';
        }).join('') +
        '<div class="help">파일에만 있는 카테고리는 새로 만들거나 기존 카테고리에 합칠 수 있습니다.</div></div></div>';
    }
    if (cardNames.length) {
      html += '<div class="section"><div class="section-head"><h2>카드 매칭</h2><span class="sub">' + cardNames.length + '종</span></div><div class="card pad">' +
        cardNames.map((n) => {
          const matched = Store.state.cards.find((c) => c.name === n);
          const sel = imp.cardRes[n] || (matched ? n : '__new__');
          return '<div class="map-row"><div class="mk" style="font-size:12.5px">' + U.esc(n) + '</div><select class="select" data-cardres="' + U.esc(n) + '">' +
            '<option value="__new__"' + (sel === '__new__' ? ' selected' : '') + '>새로 만들기' + (matched ? '' : ' (없음)') + '</option>' +
            Store.state.cards.map((c) => '<option value="' + U.esc(c.name) + '"' + (sel === c.name ? ' selected' : '') + '>' + U.esc(c.name) + ' (' + c.owner + ')에 매칭</option>').join('') +
            '<option value="__ignore__"' + (sel === '__ignore__' ? ' selected' : '') + '>무시하고 현금으로</option>' +
            '</select></div>';
        }).join('') +
        '<div class="help">새 카드는 카드 소유자를 빅포로 등록합니다. 필요하면 가져온 뒤 카드 관리에서 수정하세요.</div></div></div>';
    }

    /* 미리보기 — 모바일은 카드 목록, 넓은 화면은 표 */
    const previewRows = ana.results.slice(0, 80);
    html += '<div class="section"><div class="section-head"><h2>미리보기</h2><span class="sub">상위 ' + Math.min(80, ana.results.length) + '행 / 전체 ' + ana.results.length + '행</span></div>' +
      '<div class="imp-cards">' + previewRows.slice(0, 30).map((r, i) => {
        const d = r.data;
        const cls = r.ok ? (r.warnings.length ? 'warn' : '') : 'err';
        const msg = r.ok ? (r.warnings.length ? '⚠ ' + r.warnings.join(' · ') : '정상') : '✕ ' + r.errors.join(' · ');
        const amt = d.localAmount === null ? '—' : U.fmtLocal(d.localAmount, d.currency);
        const krw = d.krwAmount === null ? '원화 미확정' : U.fmtKrw(d.krwAmount);
        return '<div class="imp-card ' + cls + '">' +
          '<div class="ic-top"><span class="ic-idx">' + (i + 2) + '</span><span class="ic-title">' + U.esc(d.title || '(내용 없음)') + '</span>' +
          '<span class="ic-amt">' + amt + '</span></div>' +
          '<div class="ic-meta"><span>' + U.esc(d.date || '날짜 없음') + (d.time ? ' ' + U.esc(d.time) : '') + '</span><span>·</span>' +
          '<span>' + U.esc(d.categoryName) + '</span><span>·</span><span>' + U.esc(d.payer) + '</span><span>·</span>' +
          '<span>' + (d.paymentMethod === 'cash' ? '현금' : '카드' + (d.cardName ? ' ' + U.esc(d.cardName) : '')) + '</span></div>' +
          '<div class="ic-bottom"><span>' + krw + '</span><span class="ic-msg">' + U.esc(msg) + '</span></div>' +
          '</div>';
      }).join('') + '</div>' +
      (previewRows.length > 30 ? '<div class="help">휴대폰 미리보기는 30행까지 표시합니다. 나머지 ' + (previewRows.length - 30) + '행도 함께 가져옵니다.</div>' : '') +
      '<div class="table-wrap imp-table-wrap"><table class="imp"><thead><tr><th>#</th><th>날짜</th><th>지출 내역</th><th>카테고리</th><th>통화</th><th>현지 금액</th><th>원화</th><th>결제 주체</th><th>수단</th><th>카드</th><th>확인</th></tr></thead><tbody>' +
      previewRows.map((r, i) => {
        const d = r.data;
        const cls = r.ok ? (r.warnings.length ? 'warn' : '') : 'err';
        const msg = r.ok ? (r.warnings.length ? '⚠ ' + r.warnings.join(' · ') : '정상') : '✕ ' + r.errors.join(' · ');
        return '<tr class="' + cls + '"><td>' + (i + 2) + '</td><td>' + U.esc(d.date) + (d.time ? ' ' + U.esc(d.time) : '') + '</td>' +
          '<td>' + U.esc(d.title) + '</td><td>' + U.esc(d.categoryName) + '</td><td>' + U.esc(d.currency) + '</td>' +
          '<td>' + (d.localAmount === null ? '—' : U.fmtNumber(d.localAmount, U.currencyInfo(d.currency).decimals)) + '</td>' +
          '<td>' + (d.krwAmount === null ? '미확정' : U.fmtNumber(d.krwAmount)) + '</td><td>' + U.esc(d.payer) + '</td>' +
          '<td>' + (d.paymentMethod === 'cash' ? '현금' : '카드') + '</td><td>' + U.esc(d.cardName || '') + '</td><td class="msg">' + U.esc(msg) + '</td></tr>';
      }).join('') +
      '</tbody></table></div>' +
      (ana.results.length > 80 ? '<div class="help">표 미리보기는 80행까지만 표시합니다. 나머지 ' + (ana.results.length - 80) + '행도 함께 가져옵니다.</div>' : '') +
      '</div>';

    html += '<div class="form-sticky" style="position:static;margin:18px 0 0;padding:0;background:none">' +
      '<button class="btn ghost" id="imp-cancel">취소</button>' +
      '<button class="btn primary save" id="imp-run" ' + (ana.valid.length ? '' : 'disabled') + '>' + ana.valid.length + '행 가져오기</button></div>';

    html += '<div class="help" style="text-align:center;margin-top:8px">실행 직전 현재 데이터를 자동 백업합니다.</div>';

    return {
      title: '가져오기 준비',
      sub: imp.fileName,
      tab: 'more',
      backTo: '#/more',
      html: html,
      mount: function (el) {
        el.querySelector('#imp-change').onclick = () => { reset(); imp.step = 'select'; UI.render(); };
        el.querySelector('#imp-cancel').onclick = () => { reset(); UI.go('#/more'); };

        el.querySelectorAll('[data-mode]').forEach((b) => {
          b.onclick = () => {
            imp.travelMode = b.getAttribute('data-mode');
            if (imp.travelMode === 'new') {
              const range = travelDateRange();
              if (!imp.newTravel.start) imp.newTravel.start = range.start;
              if (!imp.newTravel.end) imp.newTravel.end = range.end;
            }
            UI.render();
          };
        });
        const travelSel = el.querySelector('#imp-travel');
        if (travelSel) travelSel.onchange = () => { imp.travelId = travelSel.value; UI.render(); };
        ['name', 'country', 'start', 'end'].forEach((k) => {
          const input = el.querySelector('#imp-new-' + k);
          if (input) input.onchange = () => { imp.newTravel[k] = input.value; UI.render(); };
        });
        el.querySelectorAll('[data-map]').forEach((sel) => {
          sel.onchange = () => { imp.mapping[sel.getAttribute('data-map')] = Number(sel.value); UI.render(); };
        });
        el.querySelector('#imp-def-payer').onchange = (e) => { imp.defaultPayer = e.target.value; UI.render(); };
        el.querySelector('#imp-def-cur').onchange = (e) => { imp.defaultCurrency = e.target.value; UI.render(); };
        el.querySelector('#imp-def-cat').onchange = (e) => { imp.defaultCategory = e.target.value; UI.render(); };
        el.querySelectorAll('[data-catres]').forEach((sel) => {
          sel.onchange = () => { imp.catRes[sel.getAttribute('data-catres')] = sel.value; UI.render(); };
        });
        el.querySelectorAll('[data-cardres]').forEach((sel) => {
          sel.onchange = () => { imp.cardRes[sel.getAttribute('data-cardres')] = sel.value; UI.render(); };
        });

        const run = el.querySelector('#imp-run');
        if (run) run.onclick = async () => {
          const h = UI.busy(run, { label: '가져오는 중…' });
          if (!h) return;
          try {
            await doImport();
          } catch (e) {
            h.fail();
            run.textContent = '다시 시도';
            UI.toast(e.message || String(e), 'err');
          }
        };
      }
    };
  }

  async function doImport() {
    const ana = analyze();
    const rows = ana.valid.map((r) => r.data);
    if (!rows.length) throw new Error('가져올 수 있는 행이 없습니다.');

    let travelId = imp.travelId;
    if (imp.travelMode === 'new') {
      const range = travelDateRange();
      const name = (imp.newTravel.name || '').trim() || ('가져온 여행 ' + U.fmtDateShort(range.start));
      const t = await Store.createTravel({
        name: name,
        country: imp.newTravel.country || '',
        startDate: imp.newTravel.start || range.start,
        endDate: imp.newTravel.end || range.end
      });
      travelId = t.id;
    }
    if (!tempTravelExists(travelId)) throw new Error('대상 여행을 선택해 주세요.');

    const res = await Store.importExpenses({
      travelId: travelId,
      rows: rows,
      defaultCategoryName: imp.defaultCategory,
      defaultPayer: imp.defaultPayer
    });
    await Store.saveSettings({ lastTravelId: travelId });
    imp.result = Object.assign({ travelId: travelId, skipped: ana.errorCount }, res);
    imp.step = 'done';
    UI.render();
    UI.toast(res.imported + '행을 가져왔어요.', 'ok');
  }

  function tempTravelExists(id) { return !!Store.travel(id); }

  function stepDone() {
    const r = imp.result;
    const t = Store.travel(r ? r.travelId : null);
    const s = t ? Store.summary(t.id) : null;
    let html = '<div class="card pad center" style="padding:28px 20px">' +
      '<div style="width:58px;height:58px;border-radius:50%;background:var(--ok-soft);color:var(--ok);display:grid;place-items:center;margin:0 auto 12px">' + UI.icon('check', 'i') + '</div>' +
      '<h2 style="font-size:20px;font-weight:780;letter-spacing:-.4px">가져오기 완료</h2>' +
      '<div class="small muted mt8">' + (t ? U.esc(t.name) : '') + '에 <b>' + (r ? r.imported : 0) + '건</b>의 지출을 등록했습니다.' + (r && r.skipped ? '<br>오류로 건너뛴 행: ' + r.skipped + '건' : '') + '</div>' +
      '</div>';

    if (r) {
      html += '<div class="card mt12"><div class="kv" style="padding:13px 15px"><span class="k">가져온 지출</span><span class="v">' + r.imported + '건</span></div>' +
        '<div class="kv" style="padding:13px 15px"><span class="k">새로 만든 카테고리</span><span class="v">' + (r.createdCategories.length ? r.createdCategories.map(U.esc).join(', ') : '없음') + '</span></div>' +
        '<div class="kv" style="padding:13px 15px"><span class="k">새로 만든 카드</span><span class="v">' + (r.createdCards.length ? r.createdCards.map(U.esc).join(', ') : '없음') + '</span></div>' +
        (s ? '<div class="kv" style="padding:13px 15px"><span class="k">여행 전체 총지출</span><span class="v">' + U.fmtKrw(s.totalKrw) + '</span></div>' : '') +
        '</div>';
      if (s && s.unconfirmedCount) {
        html += '<div class="info-box warn mt12">' + UI.icon('alert') + '<div>원화 미확정 <b>' + s.unconfirmedCount + '건</b>이 포함되어 있습니다. 원화 미확정 목록에서 채우면 바로 확정됩니다.</div></div>';
      }
    }

    html += '<div class="info-box mt16"><span class="ii">' + UI.icon('shield') + '</span><div>가져오기 직전 데이터는 <b>백업 슬롯</b>에 자동 저장되었습니다. 필요하면 백업·복원에서 되돌릴 수 있습니다.</div></div>';
    html += '<div class="section"><a class="btn primary wide" href="#/travel/' + (r ? r.travelId : '') + '">여행 열기</a>' +
      '<button class="btn ghost wide mt8" id="imp-again">다른 파일 가져오기</button>' +
      '<a class="btn ghost wide mt8" href="#/backup">백업 확인</a></div>';

    return {
      title: '가져오기 완료',
      sub: imp.fileName,
      tab: 'more',
      backTo: '#/more',
      html: html,
      mount: function (el) {
        el.querySelector('#imp-again').onclick = () => { reset(); imp.step = 'select'; UI.render(); };
      }
    };
  }

  UI.route('/import', function () {
    if (imp.step === 'done') {
      // 완료 화면을 이미 보여 준 뒤 다시 메뉴에서 들어오면 새 가져오기로 초기화
      if (imp.doneShown) reset();
      else imp.doneShown = true;
    }
    if (imp.step === 'map') return stepMap();
    if (imp.step === 'done') return stepDone();
    return stepSelect();
  });
})();
