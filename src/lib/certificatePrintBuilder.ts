import { buildQrSvgDataUrl } from '../examStudio/utils/qrSvgGenerator';
import {
  AWARD_CATALOG,
  type CertificateTemplateId,
  type RemedialKnowledgePack,
  type StudentAwardRecord,
} from './learningRadarCatalog';

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface CertificatePrintOptions {
  awards: StudentAwardRecord[];
  templateId: CertificateTemplateId;
  centerName?: string;
  campusLine?: string;
  signerRole?: string;
  signerName?: string;
  verifyBaseUrl?: string;
}

const DEFAULT_CENTER = 'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ';
const DEFAULT_CAMPUS = 'CS1: 35 Lý Thường Kiệt · CS2: 80B Lê Lợi, P. Long Xuyên, An Giang';

function getAwardBadgeMeta(awardType: StudentAwardRecord['awardType']) {
  return AWARD_CATALOG.find((a) => a.type === awardType) || AWARD_CATALOG[2];
}

function buildVerifyQr(award: StudentAwardRecord, verifyBaseUrl: string): string {
  const url = `${verifyBaseUrl.replace(/\/$/, '')}/?verify_award=${encodeURIComponent(award.awardCode)}`;
  return buildQrSvgDataUrl(url, '#1E3A8A', '#FFFFFF');
}

function formatViDate(isoDate: string): string {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) {
    const d = new Date();
    return `Ngày ${d.getDate()} tháng ${d.getMonth() + 1} năm ${d.getFullYear()}`;
  }
  return `Ngày ${Number(m[3])} tháng ${Number(m[2])} năm ${m[1]}`;
}

function renderPillarMiniStrip(a: StudentAwardRecord): string {
  return `<div class="pillar-strip">
    <div class="p-box"><span>Nền tảng (35%)</span><b>${a.masteryScore}/100</b></div>
    <div class="p-box"><span>Tiến bộ (30%)</span><b>${a.growthScore}/100</b></div>
    <div class="p-box"><span>Tự học (20%)</span><b>${a.selfLearningScore}/100</b></div>
    <div class="p-box"><span>Sáng tạo (15%)</span><b>${a.smartThinkingScore}/100</b></div>
    <div class="p-box p-total"><span>Thước Đôi</span><b>${a.holisticIndex}/100</b></div>
  </div>`;
}

function renderLandscapeA4Page(
  award: StudentAwardRecord,
  isComebackTheme: boolean,
  opts: Required<Omit<CertificatePrintOptions, 'awards' | 'templateId'>>,
): string {
  const meta = getAwardBadgeMeta(award.awardType);
  const qr = buildVerifyQr(award, opts.verifyBaseUrl);
  const heading = isComebackTheme ? 'GIẤY TUYÊN DƯƠNG BỨT PHÁ' : 'GIẤY KHEN THÀNH TÍCH';
  const themeClass = isComebackTheme ? 'cert-comeback' : 'cert-royal';
  const subLabel = award.subject
    ? `Lớp ${award.centerClass} · Môn ${award.subject}${award.school ? ` · ${award.school}` : ''}`
    : `Lớp ${award.centerClass}${award.school ? ` · ${award.school}` : ''}`;

  return `<section class="a4-land ${themeClass}">
    <div class="cert-outer">
      <div class="cert-inner">
        <div class="cert-top">
          <div class="cert-brand">
            <div class="brand-title">${escapeHtml(opts.centerName)}</div>
            <div class="brand-sub">${escapeHtml(opts.campusLine)}</div>
          </div>
          <div class="badge-ribbon">${escapeHtml(meta.badgeTag)} · ${escapeHtml(award.periodLabel || 'Học kỳ hiện tại')}</div>
        </div>
        <div class="cert-center">
          <div class="cert-heading">${heading}</div>
          <div class="cert-award-title">DANH HIỆU: ${escapeHtml(award.title || meta.title)}</div>
          <div class="cert-lead">Trân trọng trao tặng học sinh</div>
          <div class="cert-student-name">${escapeHtml(award.studentName)}</div>
          <div class="cert-student-meta">${escapeHtml(subLabel)}</div>
          <div class="cert-reason">“${escapeHtml(award.reasonText || meta.defaultReason)}”</div>
          ${renderPillarMiniStrip(award)}
        </div>
        <div class="cert-footer">
          <div class="cert-qr-wrap">
            <img src="${qr}" alt="QR xác thực" class="cert-qr" />
            <div>
              <div class="qr-code-label">Mã xác thực Nhân Trí</div>
              <div class="qr-code-val">${escapeHtml(award.awardCode)}</div>
              <div class="qr-code-hint">Quét để đối chiếu bản ghi chính thức</div>
            </div>
          </div>
          <div class="cert-sign">
            <div class="sign-date">Long Xuyên, ${escapeHtml(formatViDate(award.issuedDate))}</div>
            <div class="sign-role">${escapeHtml(opts.signerRole)}</div>
            <div class="sign-space"></div>
            <div class="sign-name">${escapeHtml(award.issuedByName || opts.signerName)}</div>
          </div>
        </div>
      </div>
    </div>
  </section>`;
}

function renderMiniA5DualPages(
  awards: StudentAwardRecord[],
  opts: Required<Omit<CertificatePrintOptions, 'awards' | 'templateId'>>,
): string {
  const pages: string[] = [];
  for (let i = 0; i < awards.length; i += 2) {
    const pair = awards.slice(i, i + 2);
    const cards = pair
      .map((a) => {
        const meta = getAwardBadgeMeta(a.awardType);
        const qr = buildVerifyQr(a, opts.verifyBaseUrl);
        return `<div class="a5-slip">
          <div class="a5-border">
            <div class="a5-head">
              <div>
                <div class="a5-center">${escapeHtml(opts.centerName)}</div>
                <div class="a5-title">PHIẾU KHEN · ${escapeHtml(a.title || meta.title)}</div>
              </div>
              <span class="a5-pill">${escapeHtml(meta.badgeTag)}</span>
            </div>
            <div class="a5-body">
              <div class="a5-name">${escapeHtml(a.studentName)}</div>
              <div class="a5-meta">Lớp ${escapeHtml(a.centerClass)}${a.subject ? ` · ${escapeHtml(a.subject)}` : ''} · ${escapeHtml(a.periodLabel || 'Tuần này')}</div>
              <div class="a5-reason">${escapeHtml(a.reasonText || meta.defaultReason)}</div>
            </div>
            <div class="a5-foot">
              <div class="a5-qr-row">
                <img src="${qr}" alt="QR" class="a5-qr" />
                <div class="a5-code">
                  <div>Thước Đôi: <b>${a.holisticIndex}/100</b> (Nền ${a.masteryScore} · Tiến bộ ${a.growthScore} · Tự học ${a.selfLearningScore} · Sáng tạo ${a.smartThinkingScore})</div>
                  <div>Mã: <b>${escapeHtml(a.awardCode)}</b></div>
                </div>
              </div>
              <div class="a5-sign">
                <div>${escapeHtml(formatViDate(a.issuedDate))}</div>
                <b>${escapeHtml(a.issuedByName || opts.signerName)}</b>
              </div>
            </div>
          </div>
        </div>`;
      })
      .join('<div class="cut-line"><span>✂ Cắt theo đường nét đứt (2 phiếu A5 / tờ A4)</span></div>');
    pages.push(`<section class="a4-port-dual">${cards}</section>`);
  }
  return pages.join('\n');
}

function renderBadgeSheetPages(
  awards: StudentAwardRecord[],
  opts: Required<Omit<CertificatePrintOptions, 'awards' | 'templateId'>>,
): string {
  const pages: string[] = [];
  for (let i = 0; i < awards.length; i += 4) {
    const chunk = awards.slice(i, i + 4);
    const cells = chunk
      .map((a) => {
        const meta = getAwardBadgeMeta(a.awardType);
        const qr = buildVerifyQr(a, opts.verifyBaseUrl);
        return `<div class="badge-card">
          <div class="badge-top">
            <span class="badge-org">NHÂN TRÍ · ĐIỂM SÁNG</span>
            <span class="badge-chip">${escapeHtml(meta.badgeTag)}</span>
          </div>
          <div class="badge-h1">${escapeHtml(a.title || meta.title)}</div>
          <div class="badge-student">${escapeHtml(a.studentName)}</div>
          <div class="badge-class">Lớp ${escapeHtml(a.centerClass)}${a.subject ? ` · ${escapeHtml(a.subject)}` : ''}</div>
          <div class="badge-reason">${escapeHtml(a.reasonText || meta.defaultReason)}</div>
          <div class="badge-bottom">
            <img src="${qr}" alt="QR" class="badge-qr" />
            <div class="badge-meta">
              <div><b>Thước Đôi ${a.holisticIndex}/100</b></div>
              <div>${escapeHtml(a.periodLabel || formatViDate(a.issuedDate))}</div>
              <div>GV: ${escapeHtml(a.issuedByName || opts.signerName)}</div>
              <div class="badge-code">${escapeHtml(a.awardCode)}</div>
            </div>
          </div>
        </div>`;
      })
      .join('');
    pages.push(`<section class="a4-port-grid"><div class="badge-grid">${cells}</div></section>`);
  }
  return pages.join('\n');
}

const CERTIFICATE_PRINT_CSS = `
*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;background:#e2e8f0;color:#0f172a}
section{background:#fff;margin:0 auto 10px;page-break-after:always;break-after:page;overflow:hidden}
body>section:last-child{page-break-after:auto;break-after:auto;margin-bottom:0}
.a4-land{width:297mm;height:210mm;padding:10mm}
.cert-outer{width:100%;height:100%;border:3.5px solid #1e3a8a;padding:4mm;border-radius:4mm;position:relative;background:linear-gradient(135deg,#fffdf7 0%,#ffffff 55%,#f8fafc 100%)}
.cert-comeback .cert-outer{border-color:#047857;background:linear-gradient(135deg,#f0fdf4 0%,#ffffff 55%,#fffbeb 100%)}
.cert-inner{width:100%;height:100%;border:1.5px dashed #d97706;border-radius:2.5mm;padding:7mm 10mm;display:flex;flex-direction:column;justify-content:space-between}
.cert-comeback .cert-inner{border-color:#10b981}
.cert-top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1.5px solid #e2e8f0;padding-bottom:3.5mm}
.brand-title{font-size:13pt;font-weight:900;color:#1e3a8a;letter-spacing:.3px}
.cert-comeback .brand-title{color:#065f46}
.brand-sub{font-size:8.5pt;color:#475569;margin-top:1mm}
.badge-ribbon{background:#1e3a8a;color:#fef3c7;font-size:9pt;font-weight:800;padding:2mm 4.5mm;border-radius:999px;letter-spacing:.4px}
.cert-comeback .badge-ribbon{background:#047857;color:#ecfdf5}
.cert-center{text-align:center;padding:2mm 4mm}
.cert-heading{font-size:26pt;font-weight:900;color:#b45309;letter-spacing:1.4px;font-family:Georgia,'Times New Roman',serif}
.cert-comeback .cert-heading{color:#047857}
.cert-award-title{display:inline-block;margin-top:2mm;padding:1.4mm 5mm;border-radius:999px;background:#fef3c7;color:#92400e;font-size:11pt;font-weight:800;border:1px solid #f59e0b}
.cert-comeback .cert-award-title{background:#d1fae5;color:#065f46;border-color:#34d399}
.cert-lead{font-size:10.5pt;color:#475569;margin-top:4mm;font-style:italic}
.cert-student-name{font-size:24pt;font-weight:900;color:#0f172a;margin-top:1.5mm;letter-spacing:.5px}
.cert-student-meta{font-size:10.5pt;font-weight:700;color:#1e3a8a;margin-top:1mm}
.cert-reason{max-width:225mm;margin:4mm auto 0;font-size:11pt;line-height:1.45;color:#1e293b;font-style:italic;background:#f8fafc;border:1px solid #e2e8f0;padding:3mm 5mm;border-radius:2.5mm}
.pillar-strip{display:grid;grid-template-columns:repeat(5,1fr);gap:2.5mm;max-width:225mm;margin:4mm auto 0}
.p-box{background:#f8fafc;border:1px solid #cbd5e1;border-radius:2mm;padding:1.8mm 2mm;text-align:center}
.p-box span{display:block;font-size:7.5pt;color:#64748b;font-weight:600}
.p-box b{display:block;font-size:10pt;color:#0f172a;font-weight:900;margin-top:.5mm}
.p-total{background:#1e3a8a;border-color:#1e3a8a}
.p-total span{color:#bfdbfe}
.p-total b{color:#fef3c7}
.cert-footer{display:flex;justify-content:space-between;align-items:flex-end;padding-top:2mm}
.cert-qr-wrap{display:flex;align-items:center;gap:3mm;text-align:left}
.cert-qr{width:20mm;height:20mm;border:1px solid #cbd5e1;border-radius:1.5mm;padding:1mm;background:#fff}
.qr-code-label{font-size:8pt;font-weight:700;color:#475569}
.qr-code-val{font-size:9.5pt;font-weight:900;color:#0f172a;font-family:monospace}
.qr-code-hint{font-size:7.5pt;color:#64748b}
.cert-sign{text-align:center;min-width:68mm}
.sign-date{font-size:9pt;font-style:italic;color:#475569}
.sign-role{font-size:9.5pt;font-weight:800;color:#1e3a8a;margin-top:1mm}
.sign-space{height:13mm}
.sign-name{font-size:11pt;font-weight:900;color:#0f172a}
.a4-port-dual{width:210mm;height:297mm;padding:8mm 10mm;display:flex;flex-direction:column;justify-content:space-between}
.a5-slip{height:134mm}
.a5-border{height:100%;border:2.5px solid #1e3a8a;border-radius:3.5mm;padding:5.5mm 7mm;display:flex;flex-direction:column;justify-content:space-between;background:linear-gradient(135deg,#fffdf7,#ffffff)}
.a5-head{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #cbd5e1;padding-bottom:2.5mm}
.a5-center{font-size:8.5pt;font-weight:800;color:#1e3a8a}
.a5-title{font-size:13pt;font-weight:900;color:#b45309;margin-top:.5mm}
.a5-pill{background:#1e3a8a;color:#fef3c7;font-size:8pt;font-weight:800;padding:1.2mm 3.5mm;border-radius:999px}
.a5-body{text-align:center;padding:3mm 0}
.a5-name{font-size:19pt;font-weight:900;color:#0f172a}
.a5-meta{font-size:9.5pt;font-weight:700;color:#1e3a8a;margin-top:1mm}
.a5-reason{margin-top:3mm;font-size:10pt;line-height:1.45;color:#1e293b;background:#f8fafc;border:1px solid #e2e8f0;padding:3mm 4mm;border-radius:2mm;font-style:italic}
.a5-foot{display:flex;justify-content:space-between;align-items:flex-end;gap:4mm}
.a5-qr-row{display:flex;align-items:center;gap:2.5mm}
.a5-qr{width:17mm;height:17mm;border:1px solid #cbd5e1;padding:.8mm;border-radius:1.5mm;background:#fff}
.a5-code{font-size:7.5pt;color:#475569;line-height:1.4;max-width:95mm}
.a5-sign{text-align:right;font-size:8.5pt;color:#475569}
.a5-sign b{display:block;font-size:9.5pt;color:#0f172a;margin-top:5mm}
.cut-line{border-top:1.5px dashed #94a3b8;text-align:center;position:relative;margin:2mm 0}
.cut-line span{background:#fff;padding:0 3mm;font-size:7.5pt;color:#64748b;position:relative;top:-2.2mm}
.a4-port-grid{width:210mm;height:297mm;padding:9mm}
.badge-grid{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:6mm;width:100%;height:100%}
.badge-card{border:2px dashed #1e3a8a;border-radius:3.5mm;padding:5.5mm;display:flex;flex-direction:column;justify-content:space-between;background:linear-gradient(155deg,#eff6ff 0%,#ffffff 45%,#fffbeb 100%)}
.badge-top{display:flex;justify-content:space-between;align-items:center}
.badge-org{font-size:7.5pt;font-weight:900;color:#1e3a8a;letter-spacing:.3px}
.badge-chip{background:#f59e0b;color:#0f172a;font-size:7.5pt;font-weight:900;padding:1mm 2.5mm;border-radius:999px}
.badge-h1{font-size:13pt;font-weight:900;color:#b45309;margin-top:2mm;text-align:center}
.badge-student{font-size:15pt;font-weight:900;color:#0f172a;text-align:center;margin-top:1mm}
.badge-class{font-size:8.5pt;font-weight:700;color:#1e3a8a;text-align:center}
.badge-reason{font-size:8.8pt;line-height:1.4;color:#334155;background:#fff;border:1px solid #e2e8f0;border-radius:2mm;padding:2.5mm;margin:2.5mm 0;font-style:italic;flex:1;display:flex;align-items:center;justify-content:center;text-align:center}
.badge-bottom{display:flex;align-items:center;gap:2.5mm;border-top:1px solid #e2e8f0;padding-top:2.5mm}
.badge-qr{width:16mm;height:16mm;border:1px solid #cbd5e1;padding:.7mm;background:#fff;border-radius:1.2mm}
.badge-meta{font-size:7.5pt;color:#475569;line-height:1.35}
.badge-code{font-family:monospace;font-weight:800;color:#0f172a}
@media print{body{background:#fff}section{margin:0}}
`;

export function buildCertificatesPrintHtml(options: CertificatePrintOptions): string {
  const awards = options.awards || [];
  const isLandscape =
    options.templateId === 'GOLD_ROYAL_A4' || options.templateId === 'COMEBACK_STAR_A4';
  const pageRule = isLandscape
    ? '@page{size:A4 landscape;margin:0}'
    : '@page{size:A4 portrait;margin:0}';

  const resolvedOpts = {
    centerName: options.centerName || DEFAULT_CENTER,
    campusLine: options.campusLine || DEFAULT_CAMPUS,
    signerRole: options.signerRole || 'ĐẠI DIỆN BAN CHỦ NHIỆM',
    signerName: options.signerName || 'Cô Nguyễn Thị Mẫn',
    verifyBaseUrl: options.verifyBaseUrl || 'https://daythemnhantri.com',
  };

  let bodyHtml = '';
  if (options.templateId === 'GOLD_ROYAL_A4' || options.templateId === 'COMEBACK_STAR_A4') {
    bodyHtml = awards
      .map((a) =>
        renderLandscapeA4Page(a, options.templateId === 'COMEBACK_STAR_A4', resolvedOpts),
      )
      .join('\n');
  } else if (options.templateId === 'MINI_A5_DUAL') {
    bodyHtml = renderMiniA5DualPages(awards, resolvedOpts);
  } else {
    bodyHtml = renderBadgeSheetPages(awards, resolvedOpts);
  }

  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8" /><title>Giấy Khen Nhân Trí (${awards.length} bản)</title><style>${pageRule}\n${CERTIFICATE_PRINT_CSS}</style></head><body>${bodyHtml}</body></html>`;
}

export function buildAwardZaloCongratsText(award: StudentAwardRecord): string {
  const meta = getAwardBadgeMeta(award.awardType);
  return [
    `🏆 [TRUNG TÂM NHÂN TRÍ · VINH DANH HỌC SINH]`,
    `Xin chúc mừng em ${award.studentName} (${award.centerClass}) đạt danh hiệu "${award.title || meta.title}" (${award.periodLabel || 'Tuần này'})!`,
    `✨ Ghi nhận: ${award.reasonText || meta.defaultReason}`,
    `📊 Thước Đôi Nhân Trí: ${award.holisticIndex}/100 (Nền tảng ${award.masteryScore} · Tiến bộ ${award.growthScore} · Tự học ${award.selfLearningScore} · Sáng tạo ${award.smartThinkingScore}).`,
    `🔖 Mã xác thực: ${award.awardCode} · Cảm ơn Quý Phụ huynh đã luôn đồng hành cùng Trung tâm!`,
  ].join('\n');
}

export function buildRemedialPackPrintHtml(params: {
  pack: RemedialKnowledgePack;
  studentName?: string;
  centerClass?: string;
  weakTopic?: string;
  baseOrigin?: string;
}): string {
  const { pack, studentName, centerClass, weakTopic } = params;
  const origin = (params.baseOrigin || 'https://daythemnhantri.com').replace(/\/$/, '');
  const practiceUrl = pack.practiceSlug
    ? `${origin}/?practice=${encodeURIComponent(pack.practiceSlug)}`
    : origin;
  const qr = buildQrSvgDataUrl(practiceUrl, '#1E3A8A', '#FFFFFF');
  const pointsHtml = (pack.summaryPoints || [])
    .map((pt, i) => `<li><b>Ý ${i + 1}:</b> ${escapeHtml(pt)}</li>`)
    .join('');

  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8" /><title>Phiếu Bổ Túc — ${escapeHtml(pack.topicTitle)}</title><style>
@page{size:A4 portrait;margin:12mm}
*{box-sizing:border-box;font-family:'Segoe UI',Roboto,Arial,sans-serif}
body{margin:0;color:#0f172a;line-height:1.5}
.head{border-bottom:2px solid #1e3a8a;padding-bottom:8px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:flex-end}
.org{font-size:11pt;font-weight:900;color:#1e3a8a}
.title{font-size:16pt;font-weight:900;color:#0f172a;margin:6px 0}
.meta{font-size:9.5pt;color:#475569}
.box{border:1px solid #cbd5e1;border-radius:8px;padding:12px 14px;margin-bottom:12px;background:#f8fafc}
ul{margin:6px 0 0 18px}
li{margin-bottom:6px;font-size:10.5pt}
.foot{display:flex;align-items:center;gap:14px;border-top:1px dashed #94a3b8;padding-top:12px;margin-top:16px}
.qr{width:84px;height:84px;border:1px solid #cbd5e1;padding:4px;border-radius:6px}
.lines{margin-top:14px;border:1px dashed #94a3b8;border-radius:8px;padding:10px 14px;min-height:90mm}
.lines h4{margin:0 0 8px;font-size:10pt;color:#1e3a8a}
.line-row{border-bottom:1px dotted #cbd5e1;height:24px}
</style></head><body>
<div class="head">
  <div>
    <div class="org">${DEFAULT_CENTER} · PHIẾU BỔ TÚC KIẾN THỨC NỀN</div>
    <div class="title">${escapeHtml(pack.topicTitle)}</div>
    <div class="meta">Môn ${escapeHtml(pack.subject)} · Khối ${pack.gradeMin}–${pack.gradeMax} · Thời lượng kèm: ${pack.durationMinutes} phút</div>
  </div>
  ${studentName ? `<div style="text-align:right;font-size:9.5pt"><b>HS: ${escapeHtml(studentName)}</b><br/>Lớp ${escapeHtml(centerClass || '')}</div>` : ''}
</div>
${weakTopic ? `<div class="box"><b>Lỗ hổng cần gỡ ngay:</b> ${escapeHtml(weakTopic)}</div>` : ''}
<div class="box"><b>Kiến thức trọng tâm cần nắm chắc:</b><ul>${pointsHtml}</ul></div>
<div class="lines"><h4>Phần làm bài thực hành cùng GV Trả bài &amp; Tự sửa lỗi sai:</h4>${'<div class="line-row"></div>'.repeat(11)}</div>
<div class="foot">
  <img src="${qr}" alt="QR Tự luyện" class="qr" />
  <div style="font-size:9.5pt">
    <b>Quét QR làm đề tự luyện 10 phút trên Cổng Nhân Trí</b><br/>
    Mã chuyên đề: <code>${escapeHtml(pack.practiceSlug || 'luyen-tap')}</code><br/>
    Link: ${escapeHtml(practiceUrl)}
  </div>
</div>
</body></html>`;
}
