/* 투포 여행 가계부 — XLSX / CSV 양방향 처리 (외부 라이브러리 없음)
 * - XLSX 쓰기: OOXML(ZIP, 무압축) 직접 생성
 * - XLSX 읽기: ZIP 중앙 디렉터리 파싱 + DecompressionStream('deflate-raw') + XML 파싱
 * - CSV: UTF-8 BOM / EUC-KR 자동 감지, 따옴표·줄바꿈 처리
 */
(function (global) {
  'use strict';

  /* ---------- 공통 ---------- */
  const encoder = new TextEncoder();

  function xmlEscape(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      // OOXML에서 제어문자는 허용되지 않음
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  }

  function colName(n) {
    let s = '';
    n = n + 1;
    while (n > 0) {
      const r = (n - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function colIndex(ref) {
    const m = String(ref || '').match(/^([A-Z]+)/i);
    if (!m) return 0;
    let n = 0;
    const letters = m[1].toUpperCase();
    for (let i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
    return n - 1;
  }

  /* ---------- CRC32 ---------- */
  const CRC_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(u8) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  /* ---------- ZIP 쓰기 (무압축 store) ---------- */
  function dosDateTime(d) {
    const time = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((Math.floor(d.getSeconds() / 2)) & 31);
    const date = (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
    return { time, date };
  }

  function zipStore(files) {
    const now = new Date();
    const { time, date } = dosDateTime(now);
    const chunks = [];
    const central = [];
    let offset = 0;

    files.forEach((f) => {
      const nameBytes = encoder.encode(f.name);
      const data = f.data instanceof Uint8Array ? f.data : encoder.encode(String(f.data));
      const crc = crc32(data);

      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8 파일명
      lv.setUint16(8, 0, true); // store
      lv.setUint16(10, time, true);
      lv.setUint16(12, date, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);
      chunks.push(local, data);

      const cd = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, time, true);
      cv.setUint16(14, date, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cd.set(nameBytes, 46);
      central.push(cd);

      offset += local.length + data.length;
    });

    const cdSize = central.reduce((a, c) => a + c.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const all = chunks.concat(central, [end]);
    let total = 0;
    all.forEach((c) => { total += c.length; });
    const out = new Uint8Array(total);
    let p = 0;
    all.forEach((c) => { out.set(c, p); p += c.length; });
    return out;
  }

  /* ---------- XLSX 쓰기 ---------- */
  /* 셀 서식 인덱스 — app.css의 크림·버터옐로우·차콜 테마에 맞춘 9종 */
  const STYLE_INDEX = { normal: 0, header: 1, title: 2, section: 3, label: 4, num: 5, total: 6, pct: 7, muted: 8 };

  /**
   * rows: 배열(기존 방식) 또는 {cells:[...], type:'title'|'section'|'header'|'muted'|'total'}
   * 셀: 값 / {v: 값, s: 스타일이름}
   * sheet: {name, rows, widths, merges?, freeze?, headerRow?}
   */
  function sheetXml(sheet) {
    const rawRows = sheet.rows || [];
    const rows = rawRows.map((r) => (Array.isArray(r) ? r : (r && r.cells) || []));
    const widths = sheet.widths || [];
    const nCols = Math.max.apply(null, rows.map((r) => r.length).concat([1]));
    const headerRow = sheet.headerRow !== false;

    let cols = '';
    for (let i = 0; i < nCols; i++) {
      const w = widths[i] || (i === 0 ? 16 : 14);
      cols += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
    }

    let body = '';
    rows.forEach((row, ri) => {
      const spec = rawRows[ri];
      const rowType = (!Array.isArray(spec) && spec && spec.type) || (ri === 0 && headerRow ? 'header' : '');
      const rowStyle = rowType && STYLE_INDEX[rowType] !== undefined ? STYLE_INDEX[rowType] : null;
      let cells = '';
      for (let ci = 0; ci < row.length; ci++) {
        const spec = row[ci];
        let val = spec;
        let styleIdx = rowStyle;
        if (spec && typeof spec === 'object' && !(spec instanceof Date)) {
          if (spec.s && STYLE_INDEX[spec.s] !== undefined) styleIdx = STYLE_INDEX[spec.s];
          val = spec.v !== undefined ? spec.v : spec.value;
        }
        if (val === null || val === undefined || val === '') continue;
        const ref = colName(ci) + (ri + 1);
        const style = styleIdx === null ? '' : ' s="' + styleIdx + '"';
        if (typeof val === 'number' && isFinite(val)) {
          cells += '<c r="' + ref + '"' + style + '><v>' + val + '</v></c>';
        } else {
          cells += '<c r="' + ref + '"' + style + ' t="inlineStr"><is><t xml:space="preserve">' + xmlEscape(val) + '</t></is></c>';
        }
      }
      body += '<row r="' + (ri + 1) + '">' + cells + '</row>';
    });

    const merges = (sheet.merges || []).filter(Boolean);
    const mergeXml = merges.length
      ? '<mergeCells count="' + merges.length + '">' + merges.map((m) => '<mergeCell ref="' + xmlEscape(m) + '"/>').join('') + '</mergeCells>'
      : '';

    const freeze = sheet.freeze !== false && headerRow;
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0">' +
      (freeze ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : '') +
      '</sheetView></sheetViews>' +
      '<cols>' + cols + '</cols>' +
      '<sheetData>' + body + '</sheetData>' + mergeXml +
      '</worksheet>';
  }

  const STYLES_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0"/><numFmt numFmtId="165" formatCode="0.0%"/></numFmts>' +
    '<fonts count="6"><font><sz val="11"/><color rgb="FF1C1D1F"/><name val="맑은 고딕"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFFFF9EC"/><name val="맑은 고딕"/><family val="2"/></font>' +
    '<font><b/><sz val="15"/><color rgb="FF1C1D1F"/><name val="맑은 고딕"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FF5A4726"/><name val="맑은 고딕"/><family val="2"/></font>' +
    '<font><sz val="10"/><color rgb="FF6E6A61"/><name val="맑은 고딕"/><family val="2"/></font>' +
    '<font><b/><sz val="12"/><color rgb="FF1C1D1F"/><name val="맑은 고딕"/><family val="2"/></font></fonts>' +
    '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF1C1D1F"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFAF2DF"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF3C774"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border><left/><right/><top/><bottom style="thin"><color rgb="FFE9DCC3"/></bottom><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="9">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right"/></xf>' +
    '<xf numFmtId="164" fontId="5" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>' +
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right"/></xf>' +
    '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';

  /** sheets: [{name, rows, widths, merges?, freeze?, headerRow?}] → Blob(xlsx) */
  function buildXlsx(sheets) {
    if (sheets && !Array.isArray(sheets)) sheets = [sheets];
    sheets = sheets && sheets.length ? sheets : [{ name: 'Sheet1', rows: [['']] }];
    let sheetEntries = '';
    let sheetRels = '';
    let overrides = '';
    sheets.forEach((s, i) => {
      sheetEntries += '<sheet name="' + xmlEscape((s.name || ('Sheet' + (i + 1))).slice(0, 31)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
      sheetRels += '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>';
      overrides += '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
    });

    const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      overrides +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>';

    const rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';

    const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets>' + sheetEntries + '</sheets></workbook>';

    const workbookRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheetRels +
      '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    const files = [
      { name: '[Content_Types].xml', data: contentTypes },
      { name: '_rels/.rels', data: rootRels },
      { name: 'xl/workbook.xml', data: workbook },
      { name: 'xl/_rels/workbook.xml.rels', data: workbookRels },
      { name: 'xl/styles.xml', data: STYLES_XML }
    ];
    sheets.forEach((s, i) => {
      files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXml(s) });
    });

    const bytes = zipStore(files);
    return new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /* ---------- ZIP 읽기 ---------- */
  async function inflateRaw(u8) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('이 브라우저는 압축 해제(DecompressionStream)를 지원하지 않습니다. Safari 16.4 이상을 사용해 주세요.');
    }
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([u8]).stream().pipeThrough(ds);
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  async function unzip(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let eocd = -1;
    const min = Math.max(0, u8.length - 66000);
    for (let i = u8.length - 22; i >= min; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('ZIP 구조를 찾을 수 없습니다. 올바른 .xlsx 파일인지 확인해 주세요.');
    const count = dv.getUint16(eocd + 10, true);
    let off = dv.getUint32(eocd + 16, true);
    const out = {};
    for (let n = 0; n < count; n++) {
      if (off + 46 > u8.length || dv.getUint32(off, true) !== 0x02014b50) {
        throw new Error('ZIP 중앙 디렉터리가 손상되었습니다.');
      }
      const flags = dv.getUint16(off + 8, true);
      const method = dv.getUint16(off + 10, true);
      const compSize = dv.getUint32(off + 20, true);
      const nameLen = dv.getUint16(off + 28, true);
      const extraLen = dv.getUint16(off + 30, true);
      const commentLen = dv.getUint16(off + 32, true);
      const localOff = dv.getUint32(off + 42, true);
      const name = new TextDecoder('utf-8').decode(u8.subarray(off + 46, off + 46 + nameLen));
      if (flags & 1) throw new Error('암호가 설정된 파일은 읽을 수 없습니다.');
      if (compSize === 0xFFFFFFFF) throw new Error('ZIP64 형식은 지원하지 않습니다. 일반 .xlsx로 저장해 주세요.');
      if (dv.getUint32(localOff, true) !== 0x04034b50) throw new Error('ZIP 로컬 헤더가 손상되었습니다.');
      const lNameLen = dv.getUint16(localOff + 26, true);
      const lExtraLen = dv.getUint16(localOff + 28, true);
      const start = localOff + 30 + lNameLen + lExtraLen;
      let data = u8.subarray(start, start + compSize);
      if (method === 8) data = await inflateRaw(data);
      else if (method !== 0) throw new Error('지원하지 않는 ZIP 압축 방식입니다 (' + method + ').');
      out[name] = data;
      off += 46 + nameLen + extraLen + commentLen;
    }
    return out;
  }

  function parseXml(u8) {
    const text = new TextDecoder('utf-8').decode(u8);
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('XML을 해석할 수 없습니다.');
    return doc;
  }

  /** 셀 서식 기준 날짜 여부 판별용 */
  function buildDateStyles(stylesDoc) {
    const dateIds = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
    const customDate = new Set();
    const numFmts = stylesDoc ? stylesDoc.getElementsByTagName('numFmt') : [];
    for (let i = 0; i < numFmts.length; i++) {
      const id = Number(numFmts[i].getAttribute('numFmtId'));
      const code = String(numFmts[i].getAttribute('formatCode') || '').replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '');
      if (/[yYdD]/.test(code) || (/[mM]/.test(code) && /[hHsS]/.test(code))) customDate.add(id);
    }
    const xfs = stylesDoc ? stylesDoc.getElementsByTagName('cellXfs') : [];
    const map = [];
    if (xfs.length && xfs[0].getElementsByTagName('xf')) {
      const list = xfs[0].getElementsByTagName('xf');
      for (let i = 0; i < list.length; i++) {
        const id = Number(list[i].getAttribute('numFmtId') || 0);
        map[i] = dateIds.has(id) || customDate.has(id);
      }
    }
    return map;
  }

  function serialToDateStr(serial, date1904) {
    if (!isFinite(serial)) return String(serial);
    const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
    const ms = epoch + Math.round(serial * 86400 * 1000);
    const d = new Date(ms);
    const y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, da = d.getUTCDate();
    const h = d.getUTCHours(), mi = d.getUTCMinutes();
    const hasTime = Math.abs(serial - Math.floor(serial)) > 1e-9;
    const base = y + '-' + String(mo).padStart(2, '0') + '-' + String(da).padStart(2, '0');
    return hasTime ? base + ' ' + String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0') : base;
  }

  function parseSheetXml(u8, shared, dateStyles, date1904) {
    const doc = parseXml(u8);
    const rowEls = Array.prototype.slice.call(doc.getElementsByTagName('row'));
    const rows = [];
    rowEls.forEach((rowEl, idx) => {
      const rAttr = Number(rowEl.getAttribute('r'));
      const rIndex = rAttr > 0 ? rAttr - 1 : idx;
      const cells = Array.prototype.slice.call(rowEl.getElementsByTagName('c'));
      const arr = [];
      cells.forEach((cell) => {
        const ref = cell.getAttribute('r');
        const ci = ref ? colIndex(ref) : arr.length;
        const t = cell.getAttribute('t') || 'n';
        const s = Number(cell.getAttribute('s') || 0);
        let value = '';
        if (t === 'inlineStr') {
          const is = cell.getElementsByTagName('is')[0];
          value = is ? is.textContent : '';
        } else if (t === 's') {
          const v = cell.getElementsByTagName('v')[0];
          const si = v ? shared[Number(v.textContent)] : '';
          value = si === undefined ? '' : si;
        } else if (t === 'str' || t === 'e') {
          const v = cell.getElementsByTagName('v')[0];
          value = v ? v.textContent : '';
        } else if (t === 'b') {
          const v = cell.getElementsByTagName('v')[0];
          value = v && v.textContent === '1' ? 'TRUE' : 'FALSE';
        } else {
          const v = cell.getElementsByTagName('v')[0];
          const raw = v ? v.textContent : '';
          if (raw !== '' && dateStyles[s]) value = serialToDateStr(Number(raw), date1904);
          else value = raw;
        }
        arr[ci] = value;
      });
      for (let i = 0; i < arr.length; i++) if (arr[i] === undefined) arr[i] = '';
      // 뒤쪽 빈 셀 정리
      let last = arr.length - 1;
      while (last >= 0 && (arr[last] === '' || arr[last] === null || arr[last] === undefined)) last--;
      rows[rIndex] = arr.slice(0, last + 1);
    });
    for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
    return rows;
  }

  async function readXlsx(arrayBuffer) {
    const u8 = new Uint8Array(arrayBuffer);
    const files = await unzip(u8);
    const wbBytes = files['xl/workbook.xml'];
    if (!wbBytes) throw new Error('엑셀 통합 문서(workbook.xml)를 찾을 수 없습니다.');
    const wb = parseXml(wbBytes);
    const date1904 = String((wb.getElementsByTagName('workbookPr')[0] || {}).getAttribute?.('date1904') || '').toLowerCase() === 'true'
      || (wb.getElementsByTagName('workbookPr')[0] && wb.getElementsByTagName('workbookPr')[0].getAttribute('date1904') === '1');

    // sharedStrings
    const shared = [];
    if (files['xl/sharedStrings.xml']) {
      const ss = parseXml(files['xl/sharedStrings.xml']);
      const sis = ss.getElementsByTagName('si');
      for (let i = 0; i < sis.length; i++) shared.push(sis[i].textContent || '');
    }

    const dateStyles = files['xl/styles.xml'] ? buildDateStyles(parseXml(files['xl/styles.xml'])) : [];

    // sheet 목록 (rels 순서 사용)
    const sheetEls = wb.getElementsByTagName('sheet');
    const sheets = [];
    for (let i = 0; i < sheetEls.length; i++) {
      const name = sheetEls[i].getAttribute('name') || ('Sheet' + (i + 1));
      const path = 'xl/worksheets/sheet' + (i + 1) + '.xml';
      let bytes = files[path];
      if (!bytes) {
        // rels에서 실제 경로 탐색
        const rels = files['xl/_rels/workbook.xml.rels'];
        if (rels) {
          const rd = parseXml(rels);
          const rl = rd.getElementsByTagName('Relationship');
          const target = [];
          for (let k = 0; k < rl.length; k++) {
            const t = rl[k].getAttribute('Target') || '';
            if (t.indexOf('worksheets/') >= 0) target.push(t);
          }
          const cand = target[i];
          if (cand) {
            const clean = cand.replace(/^\/?xl\//, '').replace(/^\//, '');
            bytes = files['xl/' + clean] || files[clean];
          }
        }
      }
      if (!bytes) continue;
      sheets.push({ name: name, rows: parseSheetXml(bytes, shared, dateStyles, date1904) });
    }
    if (!sheets.length) throw new Error('읽을 수 있는 워크시트가 없습니다.');
    return sheets;
  }

  /* ---------- CSV ---------- */
  function decodeText(buffer) {
    const u8 = new Uint8Array(buffer);
    if (u8.length >= 3 && u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) {
      return new TextDecoder('utf-8').decode(u8.subarray(3));
    }
    if (u8.length >= 2 && u8[0] === 0xFF && u8[1] === 0xFE) {
      return new TextDecoder('utf-16le').decode(u8.subarray(2));
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(u8);
    } catch (e) {
      try {
        return new TextDecoder('euc-kr').decode(u8);
      } catch (e2) {
        return new TextDecoder('utf-8').decode(u8);
      }
    }
  }

  function detectDelimiter(text) {
    const firstLine = text.split(/\r?\n/).slice(0, 3).join('\n');
    const counts = { ',': 0, '\t': 0, ';': 0 };
    let inQuotes = false;
    for (let i = 0; i < firstLine.length; i++) {
      const ch = firstLine[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && (ch === ',' || ch === '\t' || ch === ';')) counts[ch]++;
    }
    let best = ',';
    Object.keys(counts).forEach((k) => { if (counts[k] > counts[best]) best = k; });
    return best;
  }

  function parseCsvText(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    const delim = detectDelimiter(text);
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else field += ch;
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delim) {
        row.push(field); field = '';
      } else if (ch === '\n') {
        row.push(field); field = '';
        rows.push(row); row = [];
      } else if (ch === '\r') {
        // \r\n 처리
      } else {
        field += ch;
      }
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    // 완전 빈 행 제거
    return rows.filter((r) => r.some((c) => String(c).trim() !== ''))
      .map((r) => r.map(csvUnescape));
  }

  function readCsv(arrayBuffer) {
    return parseCsvText(decodeText(arrayBuffer));
  }

  let csvBom = true;
  // v1.10.0 (개선4) — CSV 수식 인젝션: 엑셀에서 =, +, -, @, 탭, CR로 시작하는 '문자열'은 수식으로 실행된다.
  // 문자열 셀만 앞에 '를 붙이고, 숫자 셀(음수 금액 포함)은 절대 바꾸지 않는다.
  const CSV_RISKY = /^[=+\-@\t\r]/;

  function csvCell(c) {
    if (typeof c === 'number') return String(c);
    let s = c === null || c === undefined ? '' : String(c);
    if (CSV_RISKY.test(s)) s = "'" + s;
    if (/[",\r\n\t]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  /** 재가져오기 — 수식 무력화로 붙인 선행 '를 원래 값으로 돌린다. */
  function csvUnescape(v) {
    const s = v === null || v === undefined ? '' : String(v);
    if (s.length > 1 && s.charAt(0) === "'" && CSV_RISKY.test(s.slice(1))) return s.slice(1);
    return s;
  }

  function buildCsv(rows) {
    const lines = rows.map((r) => r.map(csvCell).join(','));
    const text = (csvBom ? '\uFEFF' : '') + lines.join('\r\n') + '\r\n';
    return new Blob([text], { type: 'text/csv;charset=utf-8' });
  }

  /** .xlsx / .csv 파일 → {format, rows, sheets, sheetName} */
  async function readSpreadsheet(file) {
    const name = (file.name || '').toLowerCase();
    const buf = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
      r.readAsArrayBuffer(file);
    });
    if (name.endsWith('.csv') || name.endsWith('.txt')) {
      const rows = readCsv(buf);
      return { format: 'csv', rows: rows, sheets: [{ name: 'CSV', rows: rows }], sheetName: 'CSV' };
    }
    // 확장자가 없거나 xlsx인 경우 시그니처 확인
    const sig = new Uint8Array(buf.slice(0, 4));
    if (sig[0] === 0x50 && sig[1] === 0x4B) {
      const sheets = await readXlsx(buf);
      return { format: 'xlsx', rows: sheets[0].rows, sheets: sheets, sheetName: sheets[0].name };
    }
    if (name.endsWith('.xls')) {
      throw new Error('구형 .xls 형식은 지원하지 않습니다. 엑셀에서 .xlsx 또는 .csv로 저장해 주세요.');
    }
    // 마지막 시도: 텍스트 CSV
    const rows = readCsv(buf);
    if (rows.length && rows[0].length > 1) {
      return { format: 'csv', rows: rows, sheets: [{ name: 'CSV', rows: rows }], sheetName: 'CSV' };
    }
    throw new Error('엑셀(.xlsx) 또는 CSV(.csv) 파일만 업로드할 수 있습니다.');
  }

  global.Spreadsheet = {
    buildXlsx, readXlsx, readSpreadsheet, readCsv, parseCsvText, buildCsv, decodeText,
    csvCell, csvUnescape,
    colName, colIndex, crc32, zipStore
  };
})(window);
