// Phase 2: Official A4 Print-Ready & Cloudflare Browser Rendering PDF Document Engine
import type { DatabaseState, Student } from '../../src/types.ts';
import {
  buildNtHeaderLogoHtml,
  buildNtWatermarkLayerHtml,
  buildNtWatermarkPrintCss,
  OFFICIAL_HOTLINE_LABEL,
  resolveBrandLogoUrl,
} from '../../src/lib/brandWatermark.ts';

export type OfficialReportType = 'GRADE_REPORT' | 'TUITION_RECEIPT' | 'CERTIFICATE';

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function vnd(n: number): string {
  return `${Math.round(Number(n || 0)).toLocaleString('vi-VN')} đ`;
}

export function renderOfficialA4ReportHtml(
  db: DatabaseState,
  student: Student,
  type: OfficialReportType,
): string {
  const brand = db.siteConfigOverrides?.centerName || 'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ';
  const address =
    db.siteConfigOverrides?.campus1 || 'Cơ sở 1: 35 Lý Thường Kiệt, TP. Long Xuyên, Tỉnh An Giang';
  const hotline = db.siteConfigOverrides?.hotlineZalo || OFFICIAL_HOTLINE_LABEL;
  const domain = db.siteConfigOverrides?.domain || 'daythemnhantri.com';
  const logoUrl = resolveBrandLogoUrl(`https://${domain}`);
  const todayVn = new Date().toLocaleDateString('vi-VN');

  const scores = (db.scores || []).filter((s) => s.studentId === student.id);
  const attendance = (db.attendance || []).filter((a) => a.studentId === student.id);
  const tuition = (db.tuition || []).filter((t) => t.studentId === student.id);

  const avg =
    scores.length > 0
      ? (scores.reduce((acc, s) => acc + Number(s.score || 0), 0) / scores.length).toFixed(2)
      : '—';
  const presentCount = attendance.filter((a) => a.status === 'PRESENT').length;
  const attRate = attendance.length > 0 ? `${Math.round((presentCount / attendance.length) * 100)}%` : '100%';

  let docTitle = 'PHIẾU BÁO ĐIỂM HỌC TẬP GDPT 2018';
  let mainSection = '';

  if (type === 'GRADE_REPORT') {
    docTitle = 'PHIẾU BÁO ĐIỂM HỌC TẬP GDPT 2018';
    const rows = scores
      .map(
        (s, idx) => `
        <tr>
          <td class="num">${idx + 1}</td>
          <td>${esc(s.subject)}</td>
          <td>${esc(s.examType)}</td>
          <td class="num">${esc(s.date)}</td>
          <td class="num strong">${esc(s.score)} / ${esc(s.maxScore)}</td>
          <td>${esc(s.aiSummary || 'Hoàn thành tốt nội dung kiểm tra')}</td>
        </tr>`,
      )
      .join('');
    mainSection = `
      <div class="meta-grid">
        <div><span>Họ và tên học viên:</span><strong>${esc(student.fullName)}</strong></div>
        <div><span>Mã học viên:</span><strong>${esc(student.code)}</strong></div>
        <div><span>Lớp trung tâm:</span><strong>${esc(student.centerClass)} (Khối ${esc(student.grade)})</strong></div>
        <div><span>Lớp / Trường chính khóa:</span><strong>${esc(student.schoolClass ? `${student.schoolClass} · ` : '')}${esc(student.school || '—')}</strong></div>
        <div><span>Điểm TB tích lũy:</span><strong class="accent">${avg} / 10</strong></div>
        <div><span>Tỷ lệ chuyên cần:</span><strong class="accent">${attRate}</strong></div>
      </div>
      <table>
        <thead>
          <tr><th>STT</th><th>Môn học</th><th>Hình thức</th><th>Ngày</th><th>Điểm</th><th>Nhận xét giáo viên</th></tr>
        </thead>
        <tbody>
          ${rows || '<tr><td colspan="6" style="text-align:center;color:#64748b;">Chưa có dữ liệu điểm số trong kỳ hiện tại.</td></tr>'}
        </tbody>
      </table>`;
  } else if (type === 'TUITION_RECEIPT') {
    docTitle = 'BIÊN LAI THU HỌC PHÍ ĐIỆN TỬ';
    const latest = tuition[0];
    const vietQrUrl = latest
      ? `https://img.vietqr.io/image/VCB-0151000592688-compact2.png?amount=${Math.max(0, Number(latest.totalAmount) - Number(latest.paidAmount))}&addInfo=${encodeURIComponent(`HP ${student.code} ${latest.monthLabel}`)}`
      : '';
    mainSection = `
      <div class="meta-grid">
        <div><span>Học viên:</span><strong>${esc(student.fullName)} (${esc(student.code)})</strong></div>
        <div><span>Phụ huynh:</span><strong>${esc(student.parentName || '—')} · ${esc(student.parentPhone || '—')}</strong></div>
        <div><span>Lớp trung tâm:</span><strong>${esc(student.centerClass)}</strong></div>
        <div><span>Kỳ thu:</span><strong>${esc(latest?.monthLabel || 'Tháng hiện tại')}</strong></div>
      </div>
      ${
        latest
          ? `<table>
              <thead><tr><th>Hạng mục</th><th style="text-align:right;">Số tiền (VNĐ)</th></tr></thead>
              <tbody>
                <tr><td>Học phí chính khóa (${esc(student.packageType)})</td><td class="num">${vnd(latest.baseAmount)}</td></tr>
                <tr><td>Bán trú / Chăm sóc buổi trưa</td><td class="num">${vnd(latest.boardingAmount)}</td></tr>
                <tr><td>Đưa đón học sinh</td><td class="num">${vnd(latest.shuttleAmount)}</td></tr>
                <tr><td>Miễn giảm / Ưu đãi</td><td class="num">-${vnd(latest.discountAmount)}</td></tr>
                <tr class="total-row"><td>TỔNG CỘNG PHẢI THU</td><td class="num">${vnd(latest.totalAmount)}</td></tr>
                <tr><td>Đã thanh toán (${esc(latest.paymentMethod || 'Chưa thanh toán')})</td><td class="num strong">${vnd(latest.paidAmount)}</td></tr>
              </tbody>
            </table>
            ${
              Number(latest.totalAmount) > Number(latest.paidAmount)
                ? `<div class="qr-box">
                    <img src="${vietQrUrl}" alt="VietQR" width="140" height="140" />
                    <div>
                      <strong>Quét mã VietQR để thanh toán nhanh</strong>
                      <p>Nội dung chuyển khoản: <code>HP ${esc(student.code)} ${esc(latest.monthLabel)}</code></p>
                      <p>Số tiền còn lại: <strong>${vnd(Number(latest.totalAmount) - Number(latest.paidAmount))}</strong></p>
                    </div>
                  </div>`
                : '<div class="paid-stamp">ĐÃ THANH TOÁN ĐỦ HỌC PHÍ</div>'
            }`
          : '<p>Hiện chưa phát sinh hóa đơn học phí cho học viên này.</p>'
      }`;
  } else {
    docTitle = 'GIẤY CHỨNG NHẬN HỌC VIÊN TIÊU BIỂU';
    mainSection = `
      <div class="cert-box">
        <p class="cert-lead">Ban Giám đốc Trung Tâm Dạy Thêm Học Thêm Nhân Trí trân trọng chứng nhận em:</p>
        <div class="cert-name">${esc(student.fullName)}</div>
        <p class="cert-meta">Mã học viên: <strong>${esc(student.code)}</strong> · Lớp TT: <strong>${esc(student.centerClass)}</strong> · Trường: <strong>${esc(student.school || 'Long Xuyên')}</strong></p>
        <p class="cert-body">Đã tích cực học tập, rèn luyện đạo đức và hoàn thành xuất sắc chương trình bồi dưỡng kiến thức theo định hướng Chương trình GDPT 2018 với điểm trung bình tích lũy <strong>${avg}/10</strong> và tỷ lệ chuyên cần <strong>${attRate}</strong>.</p>
      </div>`;
  }

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${docTitle} - ${esc(student.fullName)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: "Times New Roman", Georgia, serif; color: #0f172a; background: #e2e8f0; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    .toolbar { position: sticky; top: 0; z-index: 20; background: #1e3a8a; color: #fff; padding: 10px 20px; display: flex; justify-content: space-between; align-items: center; font-family: Arial, sans-serif; font-size: 13px; }
    .toolbar button { background: #fff; color: #1e3a8a; border: none; padding: 7px 14px; border-radius: 6px; font-weight: 700; cursor: pointer; }
    .sheet { position: relative; z-index: 1; width: 210mm; min-height: 297mm; margin: 16px auto; background: #fff; padding: 18mm 18mm 20mm; box-shadow: 0 8px 30px rgba(15,23,42,0.12); overflow: hidden; }
    .sheet-inner { position: relative; z-index: 1; }
    .header { display: flex; justify-content: space-between; align-items: center; gap: 12px; border-bottom: 2px solid #1e3a8a; padding-bottom: 10px; margin-bottom: 18px; }
    .header-left { display: flex; align-items: center; gap: 10px; }
    .brand { font-size: 14px; font-weight: 700; color: #1e3a8a; text-transform: uppercase; }
    .sub { font-size: 11px; color: #475569; margin-top: 3px; }
    .doc-title { text-align: center; font-size: 20px; font-weight: 700; color: #1e3a8a; margin: 14px 0 18px; letter-spacing: 0.5px; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 18px; margin-bottom: 16px; font-size: 13px; background: rgba(248,250,252,0.9); border: 1px solid #cbd5e1; padding: 12px; border-radius: 6px; }
    .meta-grid span { color: #475569; margin-right: 6px; }
    .accent { color: #047857; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 10px; background: rgba(255,255,255,0.88); }
    th, td { border: 1px solid #cbd5e1; padding: 8px 9px; text-align: left; }
    th { background: #eff6ff; color: #1e3a8a; font-weight: 700; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .strong { font-weight: 700; color: #1e3a8a; }
    .total-row { background: #f1f5f9; font-weight: 700; }
    .qr-box { display: flex; gap: 16px; align-items: center; margin-top: 18px; padding: 12px; border: 1px dashed #1e3a8a; border-radius: 8px; font-size: 13px; background: rgba(255,255,255,0.9); }
    .paid-stamp { margin-top: 18px; display: inline-block; padding: 8px 16px; border: 2px solid #047857; color: #047857; font-weight: 700; border-radius: 6px; }
    .cert-box { border: 3px double #1e3a8a; padding: 34px 28px; text-align: center; margin: 22px 0; background: rgba(255,255,255,0.85); }
    .cert-lead { font-size: 15px; margin: 0 0 14px; }
    .cert-name { font-size: 28px; font-weight: 700; color: #1e3a8a; text-transform: uppercase; margin: 12px 0; }
    .cert-meta { font-size: 14px; color: #334155; }
    .cert-body { font-size: 15px; line-height: 1.75; margin-top: 18px; }
    .sign-grid { display: grid; grid-template-columns: 1fr 1fr; margin-top: 36px; text-align: center; font-size: 13px; }
    .sign-space { height: 64px; }
    ${buildNtWatermarkPrintCss({ opacity: 0.065, logoSizePx: 320 })}
    @media print {
      body { background: #fff; }
      .toolbar { display: none; }
      .sheet { margin: 0; box-shadow: none; width: auto; min-height: auto; padding: 0; overflow: visible; }
    }
  </style>
</head>
<body>
  ${buildNtWatermarkLayerHtml(logoUrl, `NHÂN TRÍ · ${domain.toUpperCase()}`)}
  <div class="toolbar">
    <span>Bản in chuẩn A4 gắn Logo &amp; Watermark Nhân Trí (${esc(domain)})</span>
    <button onclick="window.print()">In / Lưu thành PDF</button>
  </div>
  <div class="sheet">
    <div class="sheet-inner">
      <div class="header">
        <div class="header-left">
          ${buildNtHeaderLogoHtml(logoUrl, 52)}
          <div>
            <div class="brand">${esc(brand)}</div>
            <div class="sub">${esc(address)} · Zalo/Hotline: ${esc(hotline)}</div>
          </div>
        </div>
        <div style="text-align:right;font-size:12px;">
          <div><strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong></div>
          <div>Độc lập – Tự do – Hạnh phúc</div>
          <div class="sub">Long Xuyên, ngày ${todayVn}</div>
        </div>
      </div>
      <div class="doc-title">${docTitle}</div>
      ${mainSection}
      <div class="sign-grid">
        <div>
          <strong>XÁC NHẬN PHỤ HUYNH / HỌC VIÊN</strong>
          <div class="sub">(Ký và ghi rõ họ tên)</div>
          <div class="sign-space"></div>
        </div>
        <div>
          <strong>GIÁM ĐỐC TRUNG TÂM NHÂN TRÍ</strong>
          <div class="sub">(Ký tên và đóng dấu)</div>
          <div class="sign-space"></div>
          <strong>${esc(brand)}</strong>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}
