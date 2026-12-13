/* 투포 여행 가계부 — 오프라인 A4 PDF 리포트 (외부 라이브러리 없음)
 * - 고해상도 <canvas>에 A4 페이지를 그려 JPEG로 만들고, 순수 JS PDF 컨테이너로 묶는다.
 * - 폰트 파일·CDN을 쓰지 않으므로 아이폰 홈 화면 PWA(standalone·오프라인)에서도 그대로 생성된다.
 * - 한글·₩ 기호는 캔버스 렌더링 결과(이미지)로 들어가 깨지지 않는다.
 */
(function (global) {
  'use strict';

  const PAGE = { w: 595.28, h: 841.89 };   // A4 (pt)
  const SCALE = 2;                          // 1190 × 1684 px (~144dpi)
  const M = 40;                             // 페이지 여백
  const CONTENT_W = PAGE.w - M * 2;
  const BOTTOM = PAGE.h - 56;
  const FONT_STACK = '"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR","Helvetica Neue",Arial,sans-serif';

  const C = {
    cream: '#FAF2DF', creamDeep: '#F4E7CC', surface: '#FFFFFF', surface2: '#FDF8EC', surface3: '#F7EEDB',
    ink: '#1C1D1F', ink2: '#3B3C40', muted: '#6E6A61', faint: '#9A9488',
    line: '#E9DCC3', butter: '#F3C774', butterDeep: '#E2AA46', honey: '#C08A2C',
    big: '#C08A2C', small: '#C0704F', shared: '#68859C', pre: '#9AA060',
    warn: '#8A5F0E', warnSoft: '#FBF1D9'
  };
  const PAYER_COLOR = { '빅포': C.big, '소포': C.small, '공동 비용': C.shared, '사전 결제': C.pre };
  const CAT_PALETTE = ['#C08A2C', '#B8563C', '#55738C', '#6D7A3A', '#8A5A12', '#B06171', '#7A6392',
    '#4E7D5E', '#C0704F', '#5A6E93', '#947D2E', '#7A7469', '#9AA060'];

  function fontStr(size, weight) { return (weight || 400) + ' ' + size + 'px ' + FONT_STACK; }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function fillRound(ctx, x, y, w, h, r, color) {
    ctx.fillStyle = color;
    roundRect(ctx, x, y, w, h, r);
    ctx.fill();
  }

  function strokeRound(ctx, x, y, w, h, r, color, lw) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw || 0.8;
    roundRect(ctx, x, y, w, h, r);
    ctx.stroke();
  }

  /* ---------------- 페이지 렌더러 ---------------- */
  function Renderer() {
    this.pages = [];
    this.ctx = null;
    this.y = M;
    this.tripName = '';
    this.newPage();
  }

  Renderer.prototype.newPage = function () {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(PAGE.w * SCALE);
    canvas.height = Math.round(PAGE.h * SCALE);
    const ctx = canvas.getContext('2d');
    ctx.scale(SCALE, SCALE);
    ctx.fillStyle = C.cream;
    ctx.fillRect(0, 0, PAGE.w, PAGE.h);
    const first = this.pages.length === 0;
    this.pages.push({ canvas: canvas, ctx: ctx });
    this.ctx = ctx;
    this.y = M;
    if (!first) this.runningHead();
  };

  Renderer.prototype.runningHead = function () {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = fontStr(8.2, 600);
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('여행 지출 리포트', M, M - 6);
    ctx.textAlign = 'right';
    ctx.fillText(this.tripName || '', PAGE.w - M, M - 6);
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(M, M + 6);
    ctx.lineTo(PAGE.w - M, M + 6);
    ctx.stroke();
    ctx.restore();
    this.y = M + 18;
  };

  Renderer.prototype.ensure = function (h) {
    if (this.y + h > BOTTOM) this.newPage();
  };

  Renderer.prototype.text = function (str, x, y, opt) {
    const o = opt || {};
    const ctx = this.ctx;
    ctx.save();
    ctx.font = fontStr(o.size || 10, o.weight || 400);
    ctx.fillStyle = o.color || C.ink;
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(str, x, y);
    ctx.restore();
  };

  Renderer.prototype.width = function (str, size, weight) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = fontStr(size || 10, weight || 400);
    const w = ctx.measureText(str).width;
    ctx.restore();
    return w;
  };

  Renderer.prototype.ellipsis = function (str, maxW, size, weight) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = fontStr(size || 10, weight || 400);
    let s = String(str === null || str === undefined ? '' : str);
    if (ctx.measureText(s).width <= maxW) { ctx.restore(); return s; }
    while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    ctx.restore();
    return s + '…';
  };

  Renderer.prototype.wrap = function (str, maxW, size, weight) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = fontStr(size || 10, weight || 400);
    const words = String(str || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    words.forEach((w) => {
      const next = cur ? cur + ' ' + w : w;
      if (ctx.measureText(next).width <= maxW || !cur) cur = next;
      else { lines.push(cur); cur = w; }
    });
    if (cur) lines.push(cur);
    ctx.restore();
    return lines.length ? lines : [''];
  };

  Renderer.prototype.rule = function (y, color, lw) {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = color || C.line;
    ctx.lineWidth = lw || 0.7;
    ctx.beginPath();
    ctx.moveTo(M, y);
    ctx.lineTo(PAGE.w - M, y);
    ctx.stroke();
    ctx.restore();
  };

  /* ---------------- 리포트 구성 ---------------- */
  function sectionTitle(r, title, note) {
    r.ensure(32);
    r.text(title, M, r.y, { size: 13, weight: 700, color: C.ink });
    if (note) r.text(note, PAGE.w - M, r.y + 3, { size: 8.5, color: C.muted, align: 'right' });
    r.y += 21;
  }

  function card(r, x, y, w, h) {
    fillRound(r.ctx, x, y, w, h, 12, C.surface);
    strokeRound(r.ctx, x, y, w, h, 12, C.line, 0.8);
  }

  function drawMasthead(r, t, s) {
    r.text('투포 여행 가계부', M, r.y, { size: 8.8, weight: 700, color: C.honey });
    r.text('A4 지출 리포트', PAGE.w - M, r.y, { size: 8.8, weight: 600, color: C.muted, align: 'right' });
    r.y += 16;

    let size = 23;
    let lines = r.wrap(t.name, CONTENT_W, size, 700);
    if (lines.length > 2) { size = 19; lines = r.wrap(t.name, CONTENT_W, size, 700); }
    lines.forEach((ln) => {
      r.text(ln, M, r.y, { size: size, weight: 700, color: C.ink });
      r.y += size * 1.28;
    });

    const meta = (t.country ? t.country + ' · ' : '') + U.fmtDateLong(t.startDate) + ' – ' + U.fmtDateShort(t.endDate) + ' · ' + s.tripDays + '일';
    r.text(meta, M, r.y + 1, { size: 9.6, color: C.muted });
    r.y += 20;
  }

  function drawHero(r, s) {
    const h = 126;
    r.y += 4;
    r.ensure(h + 6);
    const x = M, y = r.y, w = CONTENT_W;
    card(r, x, y, w, h);

    // 버터 포인트 바
    const ctx = r.ctx;
    ctx.save();
    roundRect(ctx, x, y, w, h, 12);
    ctx.clip();
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, C.butter);
    grad.addColorStop(1, C.butterDeep);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, 4);
    ctx.restore();

    r.text('총 지출', x + 18, y + 20, { size: 9.5, weight: 600, color: C.muted });
    r.text(U.fmtKrw(s.totalKrw), x + 18, y + 34, { size: 30, weight: 700, color: C.ink });
    r.text('사전 결제 포함 · 지출 ' + s.expenseCount + '건', x + 18, y + 82, { size: 9, color: C.muted });

    const rx = x + w - 18;
    const rows = [
      ['여행 중 지출', U.fmtKrw(s.tripKrw)],
      ['사전 결제', U.fmtKrw(s.preKrw)],
      ['1일 평균 (여행 중)', U.fmtKrw(Math.round(s.dailyAvg))],
      ['1일 평균 (전체)', U.fmtKrw(Math.round(s.dailyAvgAll))]
    ];
    const lx = x + w * 0.52;
    rows.forEach((row, i) => {
      const ry = y + 20 + i * 27;
      r.text(row[0], lx, ry, { size: 8.6, color: C.muted });
      r.text(row[1], rx, ry - 1, { size: 11.5, weight: 700, color: C.ink, align: 'right' });
      if (i < rows.length - 1) {
        const ctx2 = r.ctx;
        ctx2.save();
        ctx2.strokeStyle = C.line;
        ctx2.lineWidth = 0.6;
        ctx2.beginPath();
        ctx2.moveTo(lx, ry + 18);
        ctx2.lineTo(rx, ry + 18);
        ctx2.stroke();
        ctx2.restore();
      }
    });

    r.y = y + h + 12;

    if (s.unconfirmedCount) {
      const bh = 22;
      r.ensure(bh + 6);
      const by = r.y;
      fillRound(r.ctx, x, by, w, bh, 9, C.warnSoft);
      r.text('원화 미확정 ' + s.unconfirmedCount + '건은 총 지출 합계에서 제외되어 있습니다.', x + 12, by + 7, { size: 8.8, color: C.warn });
      r.y = by + bh + 8;
    }
  }

  function drawPayerSection(r, s) {
    sectionTitle(r, '결제 주체별', '원화 확정 기준');
    const items = [
      { name: '빅포', v: s.byPayer['빅포'] || 0, color: C.big },
      { name: '소포', v: s.byPayer['소포'] || 0, color: C.small },
      { name: '공동 비용', v: s.byPayer['공동 비용'] || 0, color: C.shared }
    ];
    if (s.preKrw > 0) items.push({ name: '사전 결제', v: s.byPayer['사전 결제'] || 0, color: C.pre });
    const rowH = 34;
    const h = items.length * rowH + 26;
    r.ensure(h + 4);
    const x = M, y = r.y, w = CONTENT_W;
    card(r, x, y, w, h);
    const maxV = Math.max.apply(null, items.map((it) => it.v).concat([1]));
    items.forEach((it, i) => {
      const ry = y + 12 + i * rowH;
      const ctx = r.ctx;
      ctx.save();
      ctx.fillStyle = it.color;
      ctx.beginPath();
      ctx.arc(x + 20, ry + 6, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      r.text(it.name, x + 30, ry, { size: 9.6, weight: 600, color: C.ink });
      const pctBase = it.name === '사전 결제' ? s.totalKrw : s.tripKrw;   // v1.10.0 (개선6) — 통계와 같은 분모
      const pct = pctBase ? Math.round(it.v / pctBase * 1000) / 10 : 0;
      r.text(U.fmtKrw(it.v), x + w - 58, ry - 1, { size: 10.2, weight: 700, color: C.ink, align: 'right' });
      r.text(pct.toFixed(1) + '%', x + w - 16, ry + 1, { size: 8.4, color: C.muted, align: 'right' });
      // 막대
      const tx = x + 30, tw = w - 46;
      fillRound(r.ctx, tx, ry + 18, tw, 4, 2, '#F0E5CE');
      const fw = Math.max(it.v > 0 ? 3 : 0, tw * (it.v / maxV));
      if (fw > 0) fillRound(r.ctx, tx, ry + 18, fw, 4, 2, it.color);
    });
    r.text(s.preKrw > 0
      ? '빅포 + 소포 + 공동 비용 = 여행 중 지출 · 사전 결제는 총 지출에만 더해집니다.'
      : '빅포 + 소포 + 공동 비용 = 여행 중 지출 (사전 결제 없음)', x + 16, y + h - 17, { size: 7.8, color: C.faint });
    r.y = y + h + 14;
  }

  function drawCategorySection(r, s) {
    const cats = (s.categories || []);
    sectionTitle(r, '카테고리별 지출', '비중 = 총 지출 대비');
    if (!cats.length) {
      r.ensure(28);
      r.text('기록된 지출이 없습니다.', M, r.y, { size: 9.5, color: C.muted });
      r.y += 22;
      return;
    }
    const rowH = 26;
    const pad = 10;
    const maxV = Math.max.apply(null, cats.map((c) => c.krw).concat([1]));
    let idx = 0;
    while (idx < cats.length) {
      r.ensure(pad + rowH * 2);
      const maxRows = Math.max(1, Math.floor((BOTTOM - r.y - pad) / rowH));
      const take = Math.min(maxRows, cats.length - idx);
      const y = r.y, w = CONTENT_W;
      const h = pad + take * rowH;
      card(r, M, y, w, h);
      for (let k = 0; k < take; k++) {
        const c = cats[idx + k];
        const color = CAT_PALETTE[(idx + k) % CAT_PALETTE.length];
        const ry = y + pad - 2 + k * rowH;
        const pct = s.totalKrw ? c.krw / s.totalKrw * 100 : 0;
        r.text(r.ellipsis(c.name, CONTENT_W - 180, 9.3, 600), M + 16, ry, { size: 9.3, weight: 600, color: C.ink });
        r.text(U.fmtKrw(c.krw), PAGE.w - M - 66, ry - 1, { size: 9.4, weight: 600, color: C.ink, align: 'right' });
        r.text(pct.toFixed(1) + '%', PAGE.w - M - 16, ry + 1, { size: 8.2, color: C.muted, align: 'right' });
        const tx = M + 16, tw = CONTENT_W - 32;
        fillRound(r.ctx, tx, ry + 13, tw, 4, 2, '#F0E5CE');
        const fw = Math.max(c.krw > 0 ? 3 : 0, tw * (c.krw / maxV));
        if (fw > 0) fillRound(r.ctx, tx, ry + 13, fw, 4, 2, color);
      }
      r.y = y + h + 12;
      idx += take;
      if (idx < cats.length) {
        r.newPage();
        r.text('카테고리별 지출 (계속)', M, r.y, { size: 11, weight: 700, color: C.ink });
        r.y += 18;
      }
    }
  }

  function drawTableHeaderRow(r, note) {
    const y = r.y;
    const cols = tableCols();
    r.text('카테고리', M + cols[0] + 4, y, { size: 8.2, weight: 600, color: C.muted });
    r.text('지출 내역', M + cols[1] + 4, y, { size: 8.2, weight: 600, color: C.muted });
    r.text('결제 주체', M + cols[2] + 4, y, { size: 8.2, weight: 600, color: C.muted });
    r.text('현지 금액', M + cols[4] - 4, y, { size: 8.2, weight: 600, color: C.muted, align: 'right' });
    r.text('원화 금액', M + cols[5] - 4, y, { size: 8.2, weight: 600, color: C.muted, align: 'right' });
    r.rule(y + 12, C.line, 0.7);
    r.y = y + 16;
    if (note) {
      r.text(note, M, r.y, { size: 8, color: C.faint });
      r.y += 12;
    }
  }

  function tableCols() {
    const cat = 78, payer = 52, local = 88, krw = 78;
    const title = CONTENT_W - cat - payer - local - krw;
    return [0, cat, cat + title, cat + title + payer, cat + title + payer + local, CONTENT_W];
  }

  function dayBand(r, g, cont) {
    const gy = r.y;
    fillRound(r.ctx, M, gy, CONTENT_W, 23, 7, C.surface3);
    const base = g.type === 'prep' ? '여행 전 지출 · 여행 전' : g.dayIndex + '일차 · ' + U.fmtDayLong(g.date);
    r.text(cont ? base + ' (계속)' : base, M + 10, gy + 6, { size: 9.4, weight: 700, color: C.ink });
    if (!cont) r.text(g.krw ? U.fmtKrw(g.krw) : '—', PAGE.w - M - 10, gy + 6, { size: 9.4, weight: 700, color: C.ink, align: 'right' });
    r.y = gy + 26;
  }

  function drawDayTable(r, t) {
    const groups = Store.groupByDay(t.id).slice().sort((a, b) => a.dayIndex - b.dayIndex);
    if (!groups.length) return;
    // 표가 페이지 맨 아래에서 시작해 첫 줄만 남는 일을 막는다
    if (r.y + 108 > BOTTOM) r.newPage();
    sectionTitle(r, '일자별 지출 내역', '여행 전 지출 포함');
    drawTableHeaderRow(r);

    const cols = tableCols();
    const rowH = 20;
    let total = 0;
    groups.forEach((g) => {
      // 일자 헤더 + 최소 2행이 들어갈 공간 확보
      if (r.y + 24 + rowH * 2 > BOTTOM) {
        r.newPage();
        r.text('일자별 지출 내역 (계속)', M, r.y, { size: 11, weight: 700, color: C.ink });
        r.y += 18;
        drawTableHeaderRow(r);
      }
      dayBand(r, g);

      const items = g.items.slice().sort((a, b) => {
        const ka = String(a.date) + ' ' + String(a.time || '00:00');
        const kb = String(b.date) + ' ' + String(b.time || '00:00');
        return ka.localeCompare(kb);
      });
      items.forEach((e) => {
        if (r.y + rowH > BOTTOM) {
          r.newPage();
          r.text('일자별 지출 내역 (계속)', M, r.y, { size: 11, weight: 700, color: C.ink });
          r.y += 18;
          drawTableHeaderRow(r);
          dayBand(r, g, true);
        }
        const ry = r.y;
        const cat = e.categoryId ? Store.category(e.categoryId) : null;
        const catName = cat ? cat.name : ((e.categoryName || '기타') + (e.categoryId ? '' : ''));
        r.text(r.ellipsis(catName, cols[1] - cols[0] - 8, 8.4), M + cols[0] + 4, ry + 4, { size: 8.4, color: C.muted });
        const title = e.title || '';
        const place = e.place ? ' · ' + e.place : '';
        r.text(r.ellipsis(title + place, cols[2] - cols[1] - 8, 9, 500), M + cols[1] + 4, ry + 3, { size: 9, weight: 500, color: C.ink });
        r.text(r.ellipsis(e.payer || '공동 비용', cols[3] - cols[2] - 6, 8.2), M + cols[2] + 4, ry + 4, { size: 8.2, color: C.muted });
        r.text(U.fmtLocal(e.localAmount, e.currency), M + cols[4] - 4, ry + 4, { size: 8.2, color: C.ink2, align: 'right' });
        if (e.krwConfirmed) {
          const krw = Number(e.krwAmount) || 0;
          total += krw;
          r.text(U.fmtKrw(krw), M + cols[5] - 4, ry + 3, { size: 8.8, weight: 600, color: C.ink, align: 'right' });
        } else {
          r.text('미확정', M + cols[5] - 4, ry + 4, { size: 8, color: C.warn, align: 'right' });
        }
        r.rule(ry + rowH - 1, '#F2E8D6', 0.6);
        r.y = ry + rowH;
      });
    });

    r.ensure(30);
    r.rule(r.y + 2, C.line, 0.8);
    r.y += 8;
    r.text('합계 (원화 확정)', M + 4, r.y, { size: 9.4, weight: 700, color: C.ink });
    r.text(U.fmtKrw(total), PAGE.w - M - 4, r.y - 1, { size: 11.5, weight: 700, color: C.ink, align: 'right' });
    r.y += 22;
  }

  function drawFooters(r, t, generatedAt) {
    const total = r.pages.length;
    r.pages.forEach((p, i) => {
      const ctx = p.ctx;
      ctx.save();
      ctx.strokeStyle = C.line;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(M, PAGE.h - 34);
      ctx.lineTo(PAGE.w - M, PAGE.h - 34);
      ctx.stroke();
      ctx.font = fontStr(7.4, 400);
      ctx.fillStyle = C.faint;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText('투포 여행 가계부 · ' + t.name.slice(0, 46) + ' · ' + generatedAt, M, PAGE.h - 27);
      ctx.textAlign = 'right';
      ctx.fillText((i + 1) + ' / ' + total, PAGE.w - M, PAGE.h - 27);
      ctx.restore();
    });
  }

  /* ---------------- PDF 컨테이너 (순수 JS) ---------------- */
  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function dataUrlToJpeg(url) {
    const comma = url.indexOf(',');
    return b64ToBytes(url.slice(comma + 1));
  }

  function utf16hex(s) {
    let out = 'FEFF';
    for (let i = 0; i < s.length; i++) out += ('0000' + s.charCodeAt(i).toString(16).toUpperCase()).slice(-4);
    return out;
  }

  function pdfString(s) {
    if (/^[\x20-\x7E]*$/.test(s)) return '(' + s.replace(/[\\()]/g, '\\$&') + ')';
    return '<' + utf16hex(s) + '>';
  }

  function pdfDate(d) {
    const p = (n) => String(n).padStart(2, '0');
    return "D:" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + "+09'00'";
  }

  /** images: [{bytes, width, height}] → Uint8Array(pdf) */
  function buildPdf(images, meta) {
    const enc = new TextEncoder();
    const chunks = [];
    let len = 0;
    const offsets = {};
    const push = (u8) => { chunks.push(u8); len += u8.length; };
    const pushStr = (s) => push(enc.encode(s));

    const objCount = 3 + images.length * 3;
    const pageId = (i) => 4 + i * 3;
    const contentId = (i) => 5 + i * 3;
    const imageId = (i) => 6 + i * 3;

    pushStr('%PDF-1.4\n');
    pushStr('%\xE2\xE3\xCF\xD3\n');

    const begin = (id) => { offsets[id] = len; pushStr(id + ' 0 obj\n'); };
    const end = () => pushStr('endobj\n');

    begin(1);
    pushStr('<< /Type /Catalog /Pages 2 0 R >>\n');
    end();

    begin(2);
    pushStr('<< /Type /Pages /Kids [');
    images.forEach((_, i) => { pushStr(' ' + pageId(i) + ' 0 R'); });
    pushStr(' ] /Count ' + images.length + ' >>\n');
    end();

    begin(3);
    pushStr('<< /Title ' + pdfString(meta.title || '') +
      ' /Author ' + pdfString(meta.author || '') +
      ' /Creator ' + pdfString(meta.creator || '') +
      ' /Producer ' + pdfString(meta.producer || '') +
      ' /CreationDate (' + pdfDate(meta.date || new Date()) + ') >>\n');
    end();

    images.forEach((img, i) => {
      begin(pageId(i));
      pushStr('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PAGE.w + ' ' + PAGE.h + ']' +
        ' /Resources << /XObject << /Im0 ' + imageId(i) + ' 0 R >> >>' +
        ' /Contents ' + contentId(i) + ' 0 R >>\n');
      end();

      const content = 'q\n' + PAGE.w + ' 0 0 ' + PAGE.h + ' 0 0 cm\n/Im0 Do\nQ\n';
      begin(contentId(i));
      pushStr('<< /Length ' + enc.encode(content).length + ' >>\nstream\n');
      pushStr(content);
      pushStr('endstream\n');
      end();

      begin(imageId(i));
      pushStr('<< /Type /XObject /Subtype /Image /Width ' + img.width + ' /Height ' + img.height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + img.bytes.length + ' >>\nstream\n');
      push(img.bytes);
      pushStr('\nendstream\n');
      end();
    });

    const xrefStart = len;
    let xref = 'xref\n0 ' + (objCount + 1) + '\n0000000000 65535 f \n';
    for (let id = 1; id <= objCount; id++) {
      xref += String(offsets[id] || 0).padStart(10, '0') + ' 00000 n \n';
    }
    pushStr(xref);
    pushStr('trailer\n<< /Size ' + (objCount + 1) + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + xrefStart + '\n%%EOF\n');

    const out = new Uint8Array(len);
    let p = 0;
    chunks.forEach((c) => { out.set(c, p); p += c.length; });
    return out;
  }

  /* ---------------- 공개 API ---------------- */
  function build(travelId) {
    const t = Store.travel(travelId);
    if (!t) throw new Error('여행을 찾을 수 없습니다.');
    const s = Store.summary(travelId);
    const now = new Date();

    const r = new Renderer();
    r.tripName = t.name;
    drawMasthead(r, t, s);
    drawHero(r, s);
    drawPayerSection(r, s);
    drawCategorySection(r, s);
    drawDayTable(r, t);
    drawFooters(r, t, U.fmtDateTime(now.toISOString()));

    const images = r.pages.map((p) => ({
      bytes: dataUrlToJpeg(p.canvas.toDataURL('image/jpeg', 0.9)),
      width: p.canvas.width,
      height: p.canvas.height
    }));

    const pdf = buildPdf(images, {
      title: t.name + ' 여행 지출 리포트',
      author: '투포 여행 가계부',
      creator: '투포 여행 가계부 v1.10.1',
      producer: '투포 여행 가계부 (순수 JS PDF)',
      date: now
    });

    const stamp = String(now.getFullYear()) + U.pad2(now.getMonth() + 1) + U.pad2(now.getDate());
    const filename = (U.safeFileName(t.name) || '여행') + '_리포트_' + stamp + '.pdf';
    return {
      blob: new Blob([pdf], { type: 'application/pdf' }),
      bytes: pdf,
      filename: filename,
      pageCount: r.pages.length,
      size: pdf.length,
      canvases: r.pages.map((p) => p.canvas)
    };
  }

  global.PdfReport = { build: build, buildPdf: buildPdf, PAGE: PAGE };
})(window);
