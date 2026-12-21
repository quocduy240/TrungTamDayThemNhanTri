import type { SchoolSubjectCode } from '../types';

export interface GradebookReportNumericRow {
  code: SchoolSubjectCode;
  displayName: string;
  dgtx: string[];
  gk: string;
  ck: string;
  tbm: string;
  isProvisionalTbm?: boolean;
}

export interface GradebookReportQualRow {
  code: SchoolSubjectCode;
  displayName: string;
  dgtx: string[];
  gk: string;
  ck: string;
  tbm: string;
}

export interface GradebookReportExportPayload {
  studentName: string;
  studentCode: string;
  classLabel: string;
  schoolName: string;
  centerClass: string;
  academicYear: string;
  semesterLabel: string;
  numericRows: GradebookReportNumericRow[];
  qualitativeRows: GradebookReportQualRow[];
  academicRank?: string;
  gpaText?: string;
}

function parseScoreVal(raw: string): number | null {
  const n = Number(String(raw || '').replace(',', '.').trim());
  return Number.isFinite(n) ? n : null;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  topOnly = false,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  if (topOnly) {
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
  } else {
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  }
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawStudentAvatarIllustration(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
): void {
  ctx.save();
  // Outer white circle ring
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.stroke();

  // Clip inner portrait
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 3, 0, Math.PI * 2);
  ctx.clip();

  // Soft sky backdrop
  ctx.fillStyle = '#F0F9FF';
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

  // Shoulders / uniform jacket
  ctx.fillStyle = '#64748B';
  ctx.beginPath();
  ctx.ellipse(cx, cy + radius * 0.85, radius * 0.72, radius * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();

  // Red pioneer scarf accent
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.28, cy + radius * 0.36);
  ctx.lineTo(cx + radius * 0.28, cy + radius * 0.36);
  ctx.lineTo(cx, cy + radius * 0.66);
  ctx.closePath();
  ctx.fill();

  // Neck
  ctx.fillStyle = '#FCD5B5';
  ctx.fillRect(cx - radius * 0.14, cy + radius * 0.18, radius * 0.28, radius * 0.24);

  // Head
  ctx.fillStyle = '#FDE2CC';
  ctx.beginPath();
  ctx.ellipse(cx, cy - radius * 0.08, radius * 0.34, radius * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair
  ctx.fillStyle = '#6B4423';
  ctx.beginPath();
  ctx.arc(cx, cy - radius * 0.18, radius * 0.36, Math.PI * 1.02, Math.PI * 1.98);
  ctx.fill();

  // Glasses
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx - radius * 0.13, cy - radius * 0.08, radius * 0.11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + radius * 0.13, cy - radius * 0.08, radius * 0.11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.02, cy - radius * 0.08);
  ctx.lineTo(cx + radius * 0.02, cy - radius * 0.08);
  ctx.stroke();

  // Smile
  ctx.strokeStyle = '#C2410C';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy + radius * 0.06, radius * 0.11, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.restore();
}

function wrapSubjectLines(text: string, maxChars = 19): string[] {
  if (text.length <= maxChars) return [text];
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length <= maxChars) {
      cur = (cur + ' ' + w).trim();
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 2);
}

/**
 * Renders a crisp 2x high-DPI PNG student gradebook report card matching the reference layout.
 */
export function renderGradebookReportPng(payload: GradebookReportExportPayload): string {
  const width = 840;
  const pad = 28;
  const contentW = width - pad * 2;
  const rowH = 54;
  const headerH = 48;

  const t1Height = headerH + payload.numericRows.length * rowH;
  const t2Height = headerH + payload.qualitativeRows.length * rowH;

  // Compute exact dynamic height
  const height =
    pad +
    112 + // Blue student banner
    16 +
    52 + // Dropdown 1 (Class/Year)
    12 +
    52 + // Dropdown 2 (Semester)
    30 +
    30 + // Section 1 heading
    t1Height +
    34 +
    36 + // Blue "BẢNG ĐIỂM" heading
    28 + // Section 2 heading
    t2Height +
    74 + // Footer summary
    pad;

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Không khởi tạo được bộ vẽ ảnh báo cáo điểm.');
  }
  ctx.scale(scale, scale);

  const fontBase = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  // Background white canvas
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  let y = pad;

  // 1. Vibrant Azure Blue Student Banner Card
  const bannerGrad = ctx.createLinearGradient(pad, y, pad + contentW, y + 112);
  bannerGrad.addColorStop(0, '#0284EB');
  bannerGrad.addColorStop(1, '#0073DF');
  roundRectPath(ctx, pad, y, contentW, 112, 18);
  ctx.fillStyle = bannerGrad;
  ctx.fill();

  drawStudentAvatarIllustration(ctx, pad + 62, y + 56, 38);

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `500 20px ${fontBase}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(
    `Học sinh lớp ${payload.classLabel} (${payload.academicYear})`,
    pad + 120,
    y + 38,
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 28px ${fontBase}`;
  ctx.fillText(payload.studentName, pad + 120, y + 76);

  y += 112 + 16;

  // 2. Two Stacked Selector Boxes (mirroring the clean UI boxes)
  const drawSelectorBox = (label: string, topY: number) => {
    roundRectPath(ctx, pad, topY, contentW, 52, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#E2E8F0';
    ctx.stroke();

    ctx.fillStyle = '#111827';
    ctx.font = `600 19px ${fontBase}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pad + 18, topY + 26);

    // Subtle right downward triangle caret
    const cx = pad + contentW - 26;
    const cy = topY + 26;
    ctx.fillStyle = '#94A3B8';
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy - 3);
    ctx.lineTo(cx + 7, cy - 3);
    ctx.lineTo(cx, cy + 5);
    ctx.closePath();
    ctx.fill();
  };

  drawSelectorBox(`${payload.classLabel} (${payload.academicYear})`, y);
  y += 52 + 12;
  drawSelectorBox(payload.semesterLabel, y);
  y += 52 + 30;

  // Helper to draw Circular 22 warm-peach-header grid table
  const colWidths = [258, 250, 92, 92, 92]; // sum = 784 = contentW
  const colStarts = [
    pad,
    pad + colWidths[0],
    pad + colWidths[0] + colWidths[1],
    pad + colWidths[0] + colWidths[1] + colWidths[2],
    pad + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3],
  ];
  const headers = ['Môn học', 'ĐGTX', 'GK', 'CK', 'TBM'];

  const drawTable = (
    topY: number,
    rows: Array<{
      displayName: string;
      dgtx: string[];
      gk: string;
      ck: string;
      tbm: string;
      isQual?: boolean;
    }>,
  ) => {
    const tableH = headerH + rows.length * rowH;

    // Warm blush-peach header fill
    roundRectPath(ctx, pad, topY, contentW, headerH, 12, true);
    ctx.fillStyle = '#FBF0EB';
    ctx.fill();

    // Header labels
    ctx.fillStyle = '#111827';
    ctx.font = `700 18px ${fontBase}`;
    ctx.textBaseline = 'middle';
    headers.forEach((h, i) => {
      ctx.textAlign = 'center';
      ctx.fillText(h, colStarts[i] + colWidths[i] / 2, topY + headerH / 2);
    });

    // Horizontal line under header
    ctx.strokeStyle = '#E5E7EB';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(pad, topY + headerH);
    ctx.lineTo(pad + contentW, topY + headerH);
    ctx.stroke();

    // Rows
    rows.forEach((row, idx) => {
      const rY = topY + headerH + idx * rowH;
      const midY = rY + rowH / 2;

      // Subject name (left aligned, bold)
      const lines = wrapSubjectLines(row.displayName, 20);
      ctx.fillStyle = '#111827';
      ctx.font = `700 18px ${fontBase}`;
      ctx.textAlign = 'left';
      if (lines.length === 1) {
        ctx.fillText(lines[0], colStarts[0] + 14, midY);
      } else {
        ctx.fillText(lines[0], colStarts[0] + 14, midY - 11);
        ctx.fillText(lines[1], colStarts[0] + 14, midY + 11);
      }

      // ĐGTX tokens (centered, red if < 5.0 or CĐ)
      if (row.dgtx.length > 0) {
        ctx.font = `500 18px ${fontBase}`;
        const gap = 14;
        const widths = row.dgtx.map((tok) => ctx.measureText(tok).width);
        const totalW = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, row.dgtx.length - 1);
        let drawX = colStarts[1] + (colWidths[1] - totalW) / 2;
        ctx.textAlign = 'left';
        row.dgtx.forEach((tok, tIdx) => {
          const num = parseScoreVal(tok);
          const isWarn = row.isQual ? tok === 'CĐ' : num !== null && num < 5.0;
          ctx.fillStyle = isWarn ? '#DC2626' : '#1F2937';
          ctx.font = `${isWarn ? '600' : '500'} 18px ${fontBase}`;
          ctx.fillText(tok, drawX, midY);
          drawX += widths[tIdx] + gap;
        });
      }

      // GK, CK, TBM (centered, bold, red if < 5.0 or CĐ)
      const singleCols = [row.gk, row.ck, row.tbm];
      singleCols.forEach((val, sIdx) => {
        if (!val) return;
        const num = parseScoreVal(val);
        const isWarn = row.isQual ? val === 'CĐ' : num !== null && num < 5.0;
        ctx.fillStyle = isWarn ? '#DC2626' : '#111827';
        ctx.font = `700 18px ${fontBase}`;
        ctx.textAlign = 'center';
        ctx.fillText(val, colStarts[2 + sIdx] + colWidths[2 + sIdx] / 2, midY);
      });

      // Row divider
      if (idx < rows.length - 1) {
        ctx.strokeStyle = '#ECEFF2';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad, rY + rowH);
        ctx.lineTo(pad + contentW, rY + rowH);
        ctx.stroke();
      }
    });

    // Vertical column dividers
    ctx.strokeStyle = '#ECEFF2';
    ctx.lineWidth = 1;
    for (let i = 1; i < colStarts.length; i++) {
      ctx.beginPath();
      ctx.moveTo(colStarts[i], topY);
      ctx.lineTo(colStarts[i], topY + tableH);
      ctx.stroke();
    }

    // Outer table border
    roundRectPath(ctx, pad, topY, contentW, tableH, 12);
    ctx.strokeStyle = '#E5E7EB';
    ctx.lineWidth = 1.25;
    ctx.stroke();
  };

  // Section 1 Heading
  ctx.fillStyle = '#111827';
  ctx.font = `800 18px ${fontBase}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ĐÁNH GIÁ BẰNG NHẬN XÉT KẾT HỢP ĐIỂM SỐ', pad, y + 10);
  y += 30;

  drawTable(y, payload.numericRows);
  y += t1Height + 34;

  // Blue Clipboard Icon + BẢNG ĐIỂM Divider
  roundRectPath(ctx, pad, y + 2, 24, 28, 4);
  ctx.strokeStyle = '#0B69C7';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(pad + 6, y + 12);
  ctx.lineTo(pad + 18, y + 12);
  ctx.moveTo(pad + 6, y + 18);
  ctx.lineTo(pad + 18, y + 18);
  ctx.moveTo(pad + 6, y + 24);
  ctx.lineTo(pad + 14, y + 24);
  ctx.stroke();

  ctx.fillStyle = '#0B69C7';
  ctx.font = `800 20px ${fontBase}`;
  ctx.textAlign = 'left';
  ctx.fillText('BẢNG ĐIỂM', pad + 34, y + 17);
  y += 36;

  // Section 2 Heading
  ctx.fillStyle = '#111827';
  ctx.font = `800 18px ${fontBase}`;
  ctx.fillText('ĐÁNH GIÁ BẰNG NHẬN XÉT', pad, y + 10);
  y += 28;

  drawTable(
    y,
    payload.qualitativeRows.map((r) => ({ ...r, isQual: true })),
  );
  y += t2Height + 22;

  // Footer Summary Line
  ctx.fillStyle = '#475569';
  ctx.font = `500 14px ${fontBase}`;
  ctx.textAlign = 'left';
  const summaryParts = [
    `Trung Tâm Nhân Trí · ${payload.centerClass}`,
    payload.schoolName ? payload.schoolName : '',
    payload.gpaText ? `ĐTB: ${payload.gpaText}` : '',
    payload.academicRank ? `Xếp loại TT22: ${payload.academicRank}` : '',
  ].filter(Boolean);
  ctx.fillText(summaryParts.join(' · '), pad, y + 14);

  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 13px ${fontBase}`;
  ctx.fillText(
    `daythemnhantri.com · Xuất ngày ${new Date().toLocaleDateString('vi-VN')} · Hotline/Zalo: 0383 884 575`,
    pad,
    y + 38,
  );

  return canvas.toDataURL('image/png');
}

export function triggerGradebookPngDownload(dataUrl: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Prints the Circular 22 student gradebook report cleanly via a hidden iframe (no window.open).
 */
export function printGradebookReportCard(payload: GradebookReportExportPayload): void {
  const renderDgtxHtml = (tokens: string[], isQual = false) =>
    tokens
      .map((t) => {
        const n = parseScoreVal(t);
        const warn = isQual ? t === 'CĐ' : n !== null && n < 5.0;
        return `<span style="${warn ? 'color:#DC2626;font-weight:600;' : 'color:#1F2937;'}margin:0 4px;">${escapeHtml(t)}</span>`;
      })
      .join('');

  const renderSingleHtml = (val: string, isQual = false) => {
    if (!val) return '';
    const n = parseScoreVal(val);
    const warn = isQual ? val === 'CĐ' : n !== null && n < 5.0;
    return `<strong style="${warn ? 'color:#DC2626;' : 'color:#111827;'}">${escapeHtml(val)}</strong>`;
  };

  const buildRowsHtml = (
    rows: Array<{ displayName: string; dgtx: string[]; gk: string; ck: string; tbm: string }>,
    isQual = false,
  ) =>
    rows
      .map(
        (r) => `<tr>
          <td style="text-align:left;font-weight:700;color:#111827;padding:10px 12px;border:1px solid #E5E7EB;">${escapeHtml(r.displayName)}</td>
          <td style="text-align:center;padding:10px 8px;border:1px solid #E5E7EB;">${renderDgtxHtml(r.dgtx, isQual)}</td>
          <td style="text-align:center;padding:10px 8px;border:1px solid #E5E7EB;">${renderSingleHtml(r.gk, isQual)}</td>
          <td style="text-align:center;padding:10px 8px;border:1px solid #E5E7EB;">${renderSingleHtml(r.ck, isQual)}</td>
          <td style="text-align:center;padding:10px 8px;border:1px solid #E5E7EB;">${renderSingleHtml(r.tbm, isQual)}</td>
        </tr>`,
      )
      .join('');

  const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>Báo cáo điểm - ${escapeHtml(payload.studentName)}</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #111827; margin: 0; background: #fff; }
  .wrap { max-width: 680px; margin: 0 auto; }
  .banner { background: linear-gradient(90deg, #0284EB, #0073DF); color: #fff; border-radius: 14px; padding: 16px 20px; display: flex; align-items: center; gap: 14px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .avatar { width: 52px; height: 52px; border-radius: 999px; background: #fff; color: #0284EB; font-weight: 800; display: flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0; }
  .sub { font-size: 13px; opacity: .92; margin: 0 0 3px; }
  .name { font-size: 20px; font-weight: 700; margin: 0; }
  .meta-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 12px 0 18px; }
  .meta-box { border: 1px solid #E2E8F0; border-radius: 10px; padding: 10px 14px; font-weight: 600; font-size: 14px; }
  h3 { font-size: 13px; font-weight: 800; letter-spacing: .01em; margin: 18px 0 8px; color: #111827; }
  .divider { color: #0B69C7; font-size: 15px; font-weight: 800; margin: 20px 0 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
  thead th { background: #FBF0EB; color: #111827; font-weight: 700; padding: 10px 8px; border: 1px solid #E5E7EB; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .foot { margin-top: 16px; font-size: 12px; color: #475569; border-top: 1px solid #E5E7EB; padding-top: 10px; display: flex; justify-content: space-between; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="banner">
      <div class="avatar">${escapeHtml(payload.studentName.split(/\s+/).slice(-2).map((w) => w[0]?.toUpperCase() || '').join(''))}</div>
      <div>
        <p class="sub">Học sinh lớp ${escapeHtml(payload.classLabel)} (${escapeHtml(payload.academicYear)})</p>
        <p class="name">${escapeHtml(payload.studentName)}</p>
      </div>
    </div>
    <div class="meta-row">
      <div class="meta-box">${escapeHtml(payload.classLabel)} (${escapeHtml(payload.academicYear)})</div>
      <div class="meta-box">${escapeHtml(payload.semesterLabel)}</div>
    </div>
    <h3>ĐÁNH GIÁ BẰNG NHẬN XÉT KẾT HỢP ĐIỂM SỐ</h3>
    <table>
      <thead>
        <tr>
          <th style="width:34%;">Môn học</th>
          <th style="width:30%;">ĐGTX</th>
          <th style="width:12%;">GK</th>
          <th style="width:12%;">CK</th>
          <th style="width:12%;">TBM</th>
        </tr>
      </thead>
      <tbody>${buildRowsHtml(payload.numericRows, false)}</tbody>
    </table>
    <div class="divider">BẢNG ĐIỂM</div>
    <h3>ĐÁNH GIÁ BẰNG NHẬN XÉT</h3>
    <table>
      <thead>
        <tr>
          <th style="width:34%;">Môn học</th>
          <th style="width:30%;">ĐGTX</th>
          <th style="width:12%;">GK</th>
          <th style="width:12%;">CK</th>
          <th style="width:12%;">TBM</th>
        </tr>
      </thead>
      <tbody>${buildRowsHtml(payload.qualitativeRows, true)}</tbody>
    </table>
    <div class="foot">
      <span>Trung Tâm Dạy Thêm Học Thêm Nhân Trí · ${escapeHtml(payload.centerClass)}</span>
      <span>${payload.academicRank ? `Xếp loại TT22: ${escapeHtml(payload.academicRank)}` : ''} · daythemnhantri.com</span>
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) document.body.removeChild(iframe);
      }, 1500);
    }
  }, 250);
}
