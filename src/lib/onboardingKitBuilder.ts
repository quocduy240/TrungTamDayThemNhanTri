import type { DayOfWeek, SessionPeriod, SiteConfig, Student, TimetableSlot, TuitionRecord } from '../types';
import {
  buildDefaultNotebookLabelPresets,
  buildDefaultNotebookLabelSettings,
  type LabelFontStyle,
  type LabelTemplateId,
  type NotebookLabelPreset,
  type NotebookLabelSettings,
} from '../../worker/lib/notebookLabelCore';
import { buildQrSvgDataUrl } from '../examStudio/utils/qrSvgGenerator';
import { buildDeterministicQrToken, buildStudentQrUrl } from './smartCodeAndQr';
import { buildNotebookLabelBatch, escapeHtml, LABEL_GRID_SPECS } from './notebookLabelEngine';
import { buildLabelFontHeadLinks, buildNotebookLabelPrintCss } from './notebookLabelTemplatesCss';
import { buildTuitionTransferMemo, buildVietQrUrl } from './vietqr';

export interface OnboardingKitSections {
  welcomeLetter: boolean;
  qrCard: boolean;
  timetable: boolean;
  notebookLabels: boolean;
}

export interface OnboardingKitBuildInput {
  student: Student;
  timetableSlots: TimetableSlot[];
  latestUnpaidTuition?: TuitionRecord | null;
  siteConfig?: SiteConfig | null;
  labelPreset: NotebookLabelPreset;
  labelSettings: NotebookLabelSettings;
  labelTemplateId?: LabelTemplateId;
  labelFontStyle?: LabelFontStyle;
  includePinOnLetter: boolean;
  includeVietQrOnLetter: boolean;
  sections: OnboardingKitSections;
  customWelcomeNote?: string;
}

export interface OnboardingKitBuildResult {
  html: string;
  totalPages: number;
  labelPagesCount: number;
  labelCardsCount: number;
  matchedSlotsCount: number;
}

const DAYS_ORDER: { key: DayOfWeek | 'CN'; label: string }[] = [
  { key: 'T2', label: 'Thứ 2' }, { key: 'T3', label: 'Thứ 3' }, { key: 'T4', label: 'Thứ 4' },
  { key: 'T5', label: 'Thứ 5' }, { key: 'T6', label: 'Thứ 6' }, { key: 'T7', label: 'Thứ 7' },
  { key: 'CN', label: 'Chủ Nhật' },
];

const PERIODS_ORDER: { key: SessionPeriod; label: string }[] = [
  { key: 'SANG', label: 'Buổi Sáng' },
  { key: 'CHIEU', label: 'Buổi Chiều' },
  { key: 'TOI', label: 'Buổi Tối' },
];

function formatVndPlain(amount: number): string {
  return `${Math.max(0, Math.round(amount || 0)).toLocaleString('vi-VN')} đ`;
}

function cleanRoomLabel(raw?: string): string {
  const txt = String(raw || '').trim();
  return txt ? txt.replace(/^(?:Phòng|P\.)\s*/i, '') : 'Đang xếp phòng';
}

function packageLabel(st: Student): string {
  const base =
    st.packageType === 'ALL_IN_ONE'
      ? 'Trọn gói Toàn diện'
      : st.packageType === 'PER_SUBJECT'
        ? 'Theo môn lẻ'
        : 'Bồi dưỡng & Trả bài';
  const extras = [st.hasBoarding ? 'Bán trú' : '', st.hasShuttle ? 'Đưa rước' : ''].filter(Boolean);
  return extras.length > 0 ? `${base} (${extras.join(' · ')})` : base;
}

export function suggestOnboardingLabelPreset(
  presets: NotebookLabelPreset[],
  grade?: number,
): NotebookLabelPreset {
  const list = presets.length > 0 ? presets : buildDefaultNotebookLabelPresets();
  if (grade === 6) {
    const k6 = list.find((p) => p.id === 'sys-thcs-school-k6' || (p.grades.length === 1 && p.grades[0] === 6));
    if (k6) return k6;
  }
  if (grade && grade >= 1 && grade <= 5) {
    const pri = list.find((p) => p.id === 'sys-tieu-hoc-full' || p.educationLevel === 'CAP_1');
    if (pri) return pri;
  }
  if (grade && grade >= 10) {
    const hi = list.find((p) => p.id === 'sys-thpt-school-full' || p.educationLevel === 'CAP_3');
    if (hi) return hi;
  }
  if (grade) {
    const match = list.find((p) => p.category === 'SCHOOL_SET' && p.grades.includes(grade));
    if (match) return match;
  }
  return list[0];
}

export function filterStudentTimetableSlots(student: Student, allSlots: TimetableSlot[]): TimetableSlot[] {
  const targetClasses = new Set<string>(
    [student.centerClass, ...(student.enrolledClasses || [])]
      .map((c) => String(c || '').trim().toLowerCase())
      .filter(Boolean),
  );
  return (allSlots || []).filter((slot) => {
    if (slot.status === 'OFF') return false;
    if (slot.studentIds && slot.studentIds.length > 0) return slot.studentIds.includes(student.id);
    const cls = String(slot.centerClass || '').trim().toLowerCase();
    return Boolean(cls) && targetClasses.has(cls);
  });
}

function buildBrandHeaderHtml(siteConfig: SiteConfig | null | undefined, docTag: string): string {
  const brand = siteConfig?.centerName || 'TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ';
  const addr =
    [siteConfig?.campus1, siteConfig?.campus2].filter(Boolean).join(' · ') ||
    'CS1: 35 Lý Thường Kiệt · CS2: 80B Lê Lợi, P. Long Xuyên, An Giang';
  const hotline = siteConfig?.hotlineZalo || '0383.884.575';
  return `<header class="kit-head"><div class="kit-brand"><div class="kit-crest">NT</div><div><h1>${escapeHtml(brand.toUpperCase())}</h1><p>${escapeHtml(addr)} · Hotline/Zalo Cô Mẫn: <strong>${escapeHtml(hotline)}</strong></p></div></div><span class="kit-tag">${escapeHtml(docTag)}</span></header>`;
}

function buildWelcomeLetterPageHtml(input: OnboardingKitBuildInput, portalQrUrl: string): string {
  const { student, siteConfig, latestUnpaidTuition, includePinOnLetter, includeVietQrOnLetter } = input;
  const hotline = siteConfig?.hotlineZalo || '0383.884.575';
  const portalUrl = 'https://daythemnhantri.com/';
  const remaining = latestUnpaidTuition
    ? Math.max(0, (latestUnpaidTuition.totalAmount || 0) - (latestUnpaidTuition.paidAmount || 0))
    : 0;
  const showTuition = Boolean(includeVietQrOnLetter && latestUnpaidTuition && remaining > 0);
  const bankName = siteConfig?.bankName || 'Vietcombank';
  const bankAccount = String(siteConfig?.bankAccount || '').trim();
  const bankOwner = siteConfig?.bankOwner || 'TRUNG TAM NHAN TRI';
  const memo = latestUnpaidTuition
    ? buildTuitionTransferMemo(student.code || student.fullName, latestUnpaidTuition.monthLabel)
    : '';
  const vietQrImg =
    showTuition && bankAccount
      ? buildVietQrUrl({ bankName, accountNo: bankAccount, accountName: bankOwner, amount: remaining, memo })
      : '';
  const pinDisplay = includePinOnLetter
    ? student.accessPin
      ? `<strong class="mono">${escapeHtml(student.accessPin)}</strong>`
      : '<em>Liên hệ Giáo vụ cấp PIN</em>'
    : '<em>Liên hệ Giáo vụ để nhận mã PIN</em>';
  const defaultNote = `Chúc em ${student.fullName} học tập thật vui, tự tin tiến bộ mỗi ngày tại Trung tâm Nhân Trí! Mọi trao đổi về lịch học, trả bài hay sức khỏe của con, Quý Phụ huynh cứ nhắn trực tiếp Zalo Cô Mẫn (${hotline}).`;
  const noteText = (input.customWelcomeNote || '').trim() || defaultNote;

  return `<section class="kit-page">
    ${buildBrandHeaderHtml(siteConfig, 'TRANG 1 · THƯ CHÀO MỪNG')}
    <div class="kit-hero">
      <p class="kit-eyebrow">HỒ SƠ NHẬP HỌC CHÍNH THỨC · ${escapeHtml(student.academicYear || input.labelSettings.schoolYear)}</p>
      <h2>Thân chào em ${escapeHtml(student.fullName)} &amp; Kính chào Quý Phụ huynh ${escapeHtml(student.parentName || '')}!</h2>
      <p class="kit-sub">Cảm ơn Quý Phụ huynh đã tin tưởng gửi gắm con tại Trung Tâm Nhân Trí. Dưới đây là thông tin lớp học và hướng dẫn theo dõi việc học trực tuyến của con.</p>
    </div>
    <div class="info-grid">
      <div><span>Mã học sinh</span><strong class="mono">${escapeHtml(student.code)}</strong></div>
      <div><span>Lớp Trung tâm</span><strong>${escapeHtml(student.centerClass)}</strong></div>
      <div><span>Phòng học</span><strong>Phòng ${escapeHtml(cleanRoomLabel(student.room))}</strong></div>
      <div><span>GV Chủ nhiệm</span><strong>${escapeHtml(student.homeroomTeacher || 'Cô Mẫn & Tổ GV')}</strong></div>
      <div><span>Trường chính khóa</span><strong>${escapeHtml(student.school || 'Đang cập nhật')}</strong></div>
      <div><span>Lớp tại trường</span><strong>${escapeHtml(student.schoolClass || `Khối ${student.grade}`)}</strong></div>
      <div class="span-2"><span>Gói đăng ký</span><strong>${escapeHtml(packageLabel(student))}</strong></div>
    </div>
    <div class="portal-box">
      <div class="portal-left">
        <h3>HƯỚNG DẪN ĐĂNG NHẬP CỔNG PHỤ HUYNH &amp; HỌC SINH</h3>
        <p class="cred-row">• Trang web: <strong>${escapeHtml(portalUrl)}</strong> (chọn mục <em>Cổng Phụ huynh</em> hoặc <em>Cổng Học sinh</em>)</p>
        <p class="cred-row">• SĐT / Zalo đăng nhập: <strong class="mono">${escapeHtml(student.parentPhone || student.parentZalo || 'Đang cập nhật')}</strong>${student.parentEmails?.[0] ? ` · Gmail: <strong>${escapeHtml(student.parentEmails[0])}</strong>` : ''}</p>
        <p class="cred-row">• Mã PIN bảo mật: ${pinDisplay}</p>
        <ol class="steps-list">
          <li>Quét mã QR bên phải bằng Zalo hoặc Camera điện thoại để mở nhanh Cổng Nhân Trí.</li>
          <li>Xem ngay chuyên cần điểm danh, kết quả kiểm tra trả bài hằng ngày và lịch học trực tuyến.</li>
          <li>Vào nút <strong>In nhãn tập A4</strong> &amp; <strong>Tải ảnh thành tích</strong> bất cứ lúc nào hoàn toàn miễn phí.</li>
        </ol>
      </div>
      <div class="portal-qr"><img src="${portalQrUrl}" alt="QR Cổng Nhân Trí" /><span>Quét mở Cổng PH/HS</span></div>
    </div>
    ${
      showTuition && latestUnpaidTuition
        ? `<div class="tuition-box"><div class="tuition-left"><h3>THÔNG TIN HỌC PHÍ THÁNG ĐẦU (${escapeHtml(latestUnpaidTuition.monthLabel)})</h3><p>Số tiền cần đóng: <strong class="money">${escapeHtml(formatVndPlain(remaining))}</strong> · Hạn đóng: <strong>${escapeHtml(latestUnpaidTuition.dueDate || 'Trong tuần đầu')}</strong></p><p>Ngân hàng: <strong>${escapeHtml(bankName)}</strong> · STK: <strong class="mono">${escapeHtml(bankAccount || 'Liên hệ Cô Mẫn')}</strong> (${escapeHtml(bankOwner)})</p><p>Nội dung CK chuẩn: <strong class="mono">${escapeHtml(memo)}</strong></p></div>${vietQrImg ? `<div class="tuition-qr"><img src="${escapeHtml(vietQrImg)}" alt="VietQR học phí" /><span>Quét VietQR</span></div>` : ''}</div>`
        : ''
    }
    <div class="note-box"><p class="note-title">LỜI NHẮN NHẬP HỌC TỪ CÔ MẪN &amp; TRUNG TÂM NHÂN TRÍ</p><p class="note-body">${escapeHtml(noteText)}</p></div>
    <footer class="kit-foot"><span>Trung Tâm Dạy Thêm Học Thêm Nhân Trí · Long Xuyên</span><span>Zalo hỗ trợ phụ huynh: ${escapeHtml(hotline)}</span></footer>
  </section>`;
}

function buildStudentQrSheetHtml(input: OnboardingKitBuildInput, studentQrSvg: string, remedialQrSvg: string): string {
  const { student, siteConfig } = input;
  const hotline = siteConfig?.hotlineZalo || '0383.884.575';
  const cr80Pair = `<div class="cr80-pair">
    <div class="cr80-card cr80-front">
      <div class="cr80-bar"><span class="cr80-logo">NT</span><span>TRUNG TÂM NHÂN TRÍ</span><span class="cr80-pill">THẺ HỌC SINH</span></div>
      <div class="cr80-body">
        <p class="cr80-name">${escapeHtml(student.fullName)}</p>
        <p class="cr80-meta">Lớp TT: <strong>${escapeHtml(student.centerClass)}</strong> · Phòng ${escapeHtml(cleanRoomLabel(student.room))}</p>
        <p class="cr80-meta">${escapeHtml(student.school || '')}${student.schoolClass ? ` · Lớp ${escapeHtml(student.schoolClass)}` : ''}</p>
      </div>
      <div class="cr80-foot"><span>MÃ HS: <strong class="mono">${escapeHtml(student.code)}</strong></span><span>NK ${escapeHtml(student.academicYear || input.labelSettings.schoolYear)}</span></div>
    </div>
    <div class="cr80-card cr80-back">
      <div class="cr80-qr-wrap"><img src="${studentQrSvg}" alt="QR ${escapeHtml(student.code)}" /></div>
      <div class="cr80-back-info">
        <p class="cr80-back-title">QUÉT MÃ ĐIỂM DANH &amp; TRẢ BÀI</p>
        <p class="cr80-back-sub">Em vui lòng đưa mã QR cho Thầy/Cô quét khi đến lớp và khi hoàn thành trả bài.</p>
        <p class="cr80-back-code">Mã HS: <strong>${escapeHtml(student.code)}</strong></p>
        <p class="cr80-back-hotline">Hotline/Zalo: ${escapeHtml(hotline)}</p>
      </div>
    </div>
  </div>`;
  const deskSticker = `<div class="desk-card"><div class="desk-info"><p class="desk-top">THẺ DÁN BÀN / ĐIỂM DANH · NHÂN TRÍ</p><p class="desk-name">${escapeHtml(student.fullName)}</p><p class="desk-meta">Mã: <strong class="mono">${escapeHtml(student.code)}</strong> · Lớp TT: <strong>${escapeHtml(student.centerClass)}</strong></p></div><img class="desk-qr" src="${studentQrSvg}" alt="QR dán bàn" /></div>`;
  const remedialSticker = `<div class="desk-card"><div class="desk-info"><p class="desk-top">QR GỠ CÂU SAI &amp; ÔN BÙ 1 CHẠM</p><p class="desk-name">${escapeHtml(student.fullName)}</p><p class="desk-meta">Quét mở Kho Đề &amp; Sổ Câu Sai riêng của em</p></div><img class="desk-qr" src="${remedialQrSvg}" alt="QR gỡ câu sai" /></div>`;

  return `<section class="kit-page">
    ${buildBrandHeaderHtml(siteConfig, 'TRANG 2 · THẺ QR HỌC SINH')}
    <p class="cut-guide">✂ Hướng dẫn: Cắt theo viền nét đứt, gấp đôi Mặt trước &amp; Mặt sau theo kích thước chuẩn thẻ ATM (85.6 × 54mm) để ép nhựa đeo cổ hoặc bỏ cặp.</p>
    <div class="cr80-stack">${cr80Pair}${cr80Pair}</div>
    <p class="cut-guide" style="margin-top:6mm">✂ 2 Thẻ QR mini (85 × 32mm) dán góc bàn / bìa tập: Điểm danh &amp; Quét gỡ câu sai 1 chạm:</p>
    <div class="desk-row">${deskSticker}${remedialSticker}</div>
    <footer class="kit-foot"><span>Mã QR đồng bộ trực tiếp hệ thống Điểm danh, Trả bài &amp; Sổ Câu Sai Nhân Trí</span><span>Mã HS: ${escapeHtml(student.code)}</span></footer>
  </section>`;
}

function buildPersonalTimetableSheetHtml(
  input: OnboardingKitBuildInput,
  matchedSlots: TimetableSlot[],
  portalQrUrl: string,
): string {
  const { student, siteConfig } = input;
  const hotline = siteConfig?.hotlineZalo || '0383.884.575';
  const slotTypeTag = (type: TimetableSlot['slotType']) =>
    type === 'TRA_BAI' ? 'Trả bài' : type === 'PHU_DAO' ? 'Phụ đạo' : type === 'BU_THE_DUC' ? 'Bù TD' : 'Chính';

  const rowsHtml = PERIODS_ORDER.map((per) => {
    const cells = DAYS_ORDER.map((d) => {
      const list = matchedSlots
        .filter((s) => s.period === per.key && String(s.day) === d.key)
        .sort((a, b) => String(a.timeRange || '').localeCompare(String(b.timeRange || '')));
      if (!list.length) return '<td class="tkb-empty">—</td>';
      return `<td>${list
        .map(
          (s) => `<div class="tkb-slot"><strong>${escapeHtml(s.timeRange)}</strong><div class="tkb-subj">${escapeHtml(s.subject)} <em>(${slotTypeTag(s.slotType)})</em></div><div class="tkb-meta">${escapeHtml(s.teacherName || '')}${s.room ? ` · P.${escapeHtml(cleanRoomLabel(s.room))}` : ''}${s.campus ? ` (${escapeHtml(s.campus)})` : ''}</div></div>`,
        )
        .join('')}</td>`;
    }).join('');
    return `<tr><th>${escapeHtml(per.label)}</th>${cells}</tr>`;
  }).join('');

  return `<section class="kit-page">
    ${buildBrandHeaderHtml(siteConfig, 'TRANG 3 · THỜI KHÓA BIỂU')}
    <div class="tkb-banner"><div><h2>THỜI KHÓA BIỂU CÁ NHÂN — ${escapeHtml(student.fullName.toUpperCase())}</h2><p>Lớp Trung tâm: <strong>${escapeHtml(student.centerClass)}</strong> · Phòng ${escapeHtml(cleanRoomLabel(student.room))} · GVCN: <strong>${escapeHtml(student.homeroomTeacher || 'Cô Mẫn')}</strong></p></div><div class="tkb-count">${matchedSlots.length} ca học/tuần</div></div>
    ${
      matchedSlots.length > 0
        ? `<table class="tkb-table"><thead><tr><th style="width:11%">Buổi</th>${DAYS_ORDER.map((d) => `<th>${escapeHtml(d.label)}</th>`).join('')}</tr></thead><tbody>${rowsHtml}</tbody></table>`
        : `<div class="tkb-placeholder"><div class="tkb-ph-text"><h3>Lịch học chi tiết của lớp ${escapeHtml(student.centerClass)} đang được Giáo vụ xếp ca</h3><p>Quý Phụ huynh quét mã QR bên phải để xem Thời khóa biểu cập nhật theo thời gian thực trên Cổng Nhân Trí, hoặc nhắn Zalo Cô Mẫn (${escapeHtml(hotline)}).</p></div><img src="${portalQrUrl}" alt="QR xem TKB" /></div>`
    }
    <div class="rules-box"><h3>LƯU Ý NỀ NẾP HỌC TẬP TẠI NHÂN TRÍ</h3><ul><li>Em có mặt tại lớp trước giờ học <strong>10 phút</strong> và quét thẻ QR để hệ thống báo điểm danh tự động cho Phụ huynh.</li><li>Mang đầy đủ tập ghi, vở bài tập, đề cương và sách giáo khoa đúng môn học theo lịch trên.</li><li>Khi cần xin nghỉ phép hoặc trùng lịch Thể dục tại trường, Phụ huynh nhắn trước qua Zalo <strong>${escapeHtml(hotline)}</strong> để Trung tâm xếp lịch học bù miễn phí.</li></ul></div>
    <footer class="kit-foot"><span>Dán tờ Thời khóa biểu này tại góc học tập của em để dễ theo dõi mỗi ngày</span><span>daythemnhantri.com</span></footer>
  </section>`;
}

const KIT_BASE_CSS = [
  '@page { size: A4 portrait; margin: 0; }',
  '* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }',
  'html, body { margin: 0; padding: 0; background: #e2e8f0; font-family: "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif; color: #0f172a; }',
  '@media print { html, body { background: #ffffff; } .kit-page, .a4-sheet { margin: 0 !important; box-shadow: none !important; } }',
  '.kit-page { width: 210mm; height: 297mm; padding: 12mm; margin: 0 auto 6mm auto; background: #ffffff; page-break-after: always; break-after: page; overflow: hidden; position: relative; display: flex; flex-direction: column; gap: 4.2mm; }',
  'body > section:last-child { page-break-after: auto !important; break-after: auto !important; margin-bottom: 0 !important; }',
  '.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }',
  '.kit-head { display: flex; justify-content: space-between; align-items: center; gap: 4mm; padding-bottom: 3mm; border-bottom: 0.7mm solid #1e3a8a; }',
  '.kit-brand { display: flex; align-items: center; gap: 3mm; }',
  '.kit-crest { width: 11mm; height: 11mm; border-radius: 2.5mm; background: #1e3a8a; color: #fff; font-weight: 900; font-size: 13pt; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }',
  '.kit-brand h1 { margin: 0; font-size: 12pt; font-weight: 900; color: #1e3a8a; } .kit-brand p { margin: 0.6mm 0 0; font-size: 8pt; color: #475569; }',
  '.kit-tag { background: #eff6ff; border: 0.35mm solid #bfdbfe; color: #1e3a8a; font-size: 7.5pt; font-weight: 800; padding: 1.4mm 2.8mm; border-radius: 1.8mm; white-space: nowrap; }',
  '.kit-hero { background: #f8fafc; border-left: 1.4mm solid #d97706; border-radius: 2mm; padding: 3.5mm 4.5mm; }',
  '.kit-eyebrow { margin: 0; font-size: 7.5pt; font-weight: 800; color: #b45309; letter-spacing: 0.5px; }',
  '.kit-hero h2 { margin: 1mm 0; font-size: 13.5pt; font-weight: 900; color: #0f172a; line-height: 1.25; } .kit-sub { margin: 0; font-size: 9pt; color: #475569; line-height: 1.4; }',
  '.info-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 2.2mm; }',
  '.info-grid > div { border: 0.3mm solid #cbd5e1; border-radius: 2mm; padding: 2.2mm 3.2mm; display: flex; justify-content: space-between; align-items: baseline; gap: 2mm; font-size: 9pt; }',
  '.info-grid > div.span-2 { grid-column: span 2; background: #fffbeb; border-color: #fde68a; } .info-grid span { color: #64748b; font-weight: 600; } .info-grid strong { color: #0f172a; font-weight: 800; text-align: right; }',
  '.portal-box { display: flex; justify-content: space-between; align-items: center; gap: 4mm; border: 0.45mm solid #1e3a8a; border-radius: 2.5mm; padding: 3.5mm 4mm; background: #eff6ff; }',
  '.portal-left { flex: 1; min-width: 0; } .portal-left h3 { margin: 0 0 1.5mm; font-size: 9.5pt; font-weight: 900; color: #1e3a8a; } .cred-row { margin: 0.8mm 0; font-size: 8.8pt; color: #0f172a; }',
  '.steps-list { margin: 1.8mm 0 0; padding-left: 4.5mm; font-size: 8.3pt; color: #334155; line-height: 1.38; }',
  '.portal-qr { width: 32mm; flex-shrink: 0; background: #fff; border: 0.3mm solid #bfdbfe; border-radius: 2mm; padding: 1.8mm; text-align: center; }',
  '.portal-qr img { width: 28mm; height: 28mm; display: block; margin: 0 auto; image-rendering: pixelated; } .portal-qr span { display: block; margin-top: 1mm; font-size: 6.8pt; font-weight: 800; color: #1e3a8a; }',
  '.tuition-box { display: flex; justify-content: space-between; align-items: center; gap: 4mm; border: 0.4mm solid #047857; border-radius: 2.5mm; padding: 3mm 4mm; background: #ecfdf5; }',
  '.tuition-left { flex: 1; font-size: 8.6pt; line-height: 1.45; } .tuition-left h3 { margin: 0 0 1mm; font-size: 9.2pt; font-weight: 900; color: #065f46; } .tuition-left p { margin: 0.5mm 0; } .money { color: #b91c1c; font-size: 10pt; }',
  '.tuition-qr { width: 28mm; flex-shrink: 0; text-align: center; background: #fff; padding: 1.2mm; border-radius: 2mm; border: 0.3mm solid #a7f3d0; }',
  '.tuition-qr img { width: 25mm; height: 25mm; object-fit: contain; display: block; margin: 0 auto; } .tuition-qr span { display: block; font-size: 6.6pt; font-weight: 800; color: #065f46; margin-top: 0.6mm; }',
  '.note-box { border: 0.35mm dashed #d97706; background: #fffbeb; border-radius: 2.5mm; padding: 3.2mm 4mm; } .note-title { margin: 0 0 1mm; font-size: 8pt; font-weight: 900; color: #92400e; } .note-body { margin: 0; font-size: 9pt; color: #1e293b; line-height: 1.45; }',
  '.kit-foot { margin-top: auto; padding-top: 2.5mm; border-top: 0.3mm solid #cbd5e1; display: flex; justify-content: space-between; font-size: 7.8pt; font-weight: 700; color: #64748b; }',
  '.cut-guide { margin: 0; font-size: 8.4pt; color: #475569; font-weight: 600; } .cr80-stack { display: flex; flex-direction: column; gap: 5mm; align-items: center; }',
  '.cr80-pair { display: flex; gap: 4mm; padding: 2mm; border: 0.35mm dashed #94a3b8; border-radius: 2mm; }',
  '.cr80-card { width: 85.6mm; height: 54mm; border-radius: 3mm; border: 0.45mm solid #1e3a8a; overflow: hidden; display: flex; flex-direction: column; background: #fff; }',
  '.cr80-bar { background: #1e3a8a; color: #fff; padding: 2mm 3mm; display: flex; align-items: center; justify-content: space-between; font-size: 7.2pt; font-weight: 800; }',
  '.cr80-logo { background: #fff; color: #1e3a8a; padding: 0.3mm 1.5mm; border-radius: 1mm; font-weight: 900; } .cr80-pill { background: #f59e0b; color: #0f172a; padding: 0.4mm 1.6mm; border-radius: 1mm; font-size: 6.4pt; font-weight: 900; }',
  '.cr80-body { flex: 1; padding: 3mm 3.5mm; display: flex; flex-direction: column; justify-content: center; gap: 1.4mm; } .cr80-name { margin: 0; font-size: 12.5pt; font-weight: 900; color: #0f172a; } .cr80-meta { margin: 0; font-size: 8.2pt; color: #334155; }',
  '.cr80-foot { background: #eff6ff; border-top: 0.3mm solid #bfdbfe; padding: 1.5mm 3.5mm; display: flex; justify-content: space-between; font-size: 7.5pt; font-weight: 700; color: #1e3a8a; }',
  '.cr80-back { flex-direction: row; align-items: center; padding: 3mm; gap: 3mm; background: #f8fafc; }',
  '.cr80-qr-wrap { width: 36mm; height: 36mm; background: #fff; border: 0.3mm solid #cbd5e1; border-radius: 2mm; padding: 1mm; flex-shrink: 0; display: flex; align-items: center; justify-content: center; } .cr80-qr-wrap img { width: 34mm; height: 34mm; display: block; image-rendering: pixelated; }',
  '.cr80-back-info { flex: 1; min-width: 0; } .cr80-back-title { margin: 0 0 1.2mm; font-size: 8.2pt; font-weight: 900; color: #1e3a8a; } .cr80-back-sub { margin: 0 0 1.8mm; font-size: 7.2pt; color: #475569; line-height: 1.3; } .cr80-back-code { margin: 0; font-size: 8pt; color: #0f172a; } .cr80-back-hotline { margin: 0.6mm 0 0; font-size: 7.6pt; font-weight: 800; color: #b45309; }',
  '.desk-row { display: flex; justify-content: center; gap: 6mm; }',
  '.desk-card { width: 85mm; height: 32mm; border: 0.4mm dashed #64748b; border-radius: 2.5mm; padding: 2.5mm 3mm; display: flex; align-items: center; justify-content: space-between; gap: 2.5mm; background: #fffbeb; }',
  '.desk-info { flex: 1; min-width: 0; } .desk-top { margin: 0; font-size: 6.5pt; font-weight: 800; color: #b45309; } .desk-name { margin: 1mm 0; font-size: 10.5pt; font-weight: 900; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .desk-meta { margin: 0; font-size: 7.8pt; color: #334155; }',
  '.desk-qr { width: 24mm; height: 24mm; background: #fff; padding: 0.8mm; border-radius: 1.5mm; border: 0.25mm solid #cbd5e1; flex-shrink: 0; image-rendering: pixelated; }',
  '.tkb-banner { display: flex; justify-content: space-between; align-items: center; background: #eff6ff; border: 0.4mm solid #bfdbfe; border-radius: 2.5mm; padding: 3mm 4mm; }',
  '.tkb-banner h2 { margin: 0; font-size: 11.5pt; font-weight: 900; color: #1e3a8a; } .tkb-banner p { margin: 0.8mm 0 0; font-size: 8.6pt; color: #334155; } .tkb-count { background: #1e3a8a; color: #fff; font-size: 8.5pt; font-weight: 800; padding: 1.5mm 3mm; border-radius: 2mm; white-space: nowrap; }',
  '.tkb-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 7.8pt; } .tkb-table th, .tkb-table td { border: 0.3mm solid #94a3b8; padding: 2mm 1.5mm; vertical-align: top; }',
  '.tkb-table thead th { background: #1e3a8a; color: #fff; font-weight: 800; text-align: center; padding: 2.2mm 1mm; } .tkb-table tbody th { background: #f1f5f9; color: #0f172a; font-weight: 800; text-align: center; vertical-align: middle; } .tkb-empty { text-align: center; color: #94a3b8; vertical-align: middle !important; }',
  '.tkb-slot { background: #f8fafc; border-left: 0.8mm solid #1e3a8a; padding: 1.2mm 1.5mm; border-radius: 1mm; margin-bottom: 1.2mm; } .tkb-slot:last-child { margin-bottom: 0; }',
  '.tkb-slot strong { display: block; color: #1e3a8a; font-size: 7.4pt; } .tkb-subj { font-weight: 800; color: #0f172a; margin-top: 0.4mm; } .tkb-subj em { font-style: normal; color: #b45309; font-weight: 700; font-size: 6.8pt; } .tkb-meta { color: #475569; font-size: 6.9pt; margin-top: 0.4mm; }',
  '.tkb-placeholder { display: flex; align-items: center; justify-content: space-between; gap: 5mm; border: 0.4mm dashed #1e3a8a; border-radius: 2.5mm; padding: 5mm; background: #f8fafc; } .tkb-ph-text h3 { margin: 0 0 1.5mm; font-size: 10.5pt; color: #1e3a8a; } .tkb-ph-text p { margin: 0; font-size: 8.8pt; color: #475569; line-height: 1.45; } .tkb-placeholder img { width: 28mm; height: 28mm; flex-shrink: 0; image-rendering: pixelated; }',
  '.rules-box { background: #f8fafc; border: 0.35mm solid #cbd5e1; border-radius: 2.5mm; padding: 3.5mm 4.5mm; } .rules-box h3 { margin: 0 0 1.5mm; font-size: 9pt; font-weight: 900; color: #0f172a; } .rules-box ul { margin: 0; padding-left: 4.5mm; font-size: 8.5pt; color: #334155; line-height: 1.5; }',
].join('\n');

export function buildStudentOnboardingKitDocument(input: OnboardingKitBuildInput): OnboardingKitBuildResult {
  const { student, sections } = input;
  const settings = input.labelSettings || buildDefaultNotebookLabelSettings();
  const templateId = input.labelTemplateId || settings.defaultTemplateId;
  const fontStyle = input.labelFontStyle || settings.defaultFontStyle || 'STANDARD_SANS';
  const gridSpec = LABEL_GRID_SPECS[settings.defaultGridPreset] || LABEL_GRID_SPECS.GRID_2X7;

  const token = (student.qrToken || '').trim() || buildDeterministicQrToken(student.id, student.code || student.id);
  const studentQrSvg = buildQrSvgDataUrl(buildStudentQrUrl(token), '#0F2D52', '#FFFFFF');
  const portalQrSvg = buildQrSvgDataUrl('https://daythemnhantri.com/', '#0F2D52', '#FFFFFF');
  const remedialQrSvg = buildQrSvgDataUrl(
    `https://daythemnhantri.com/exam-hub?remedial=${encodeURIComponent(student.id)}`,
    '#0F2D52',
    '#FFFFFF',
  );
  const matchedSlots = filterStudentTimetableSlots(student, input.timetableSlots);

  const pageHtmlParts: string[] = [];
  if (sections.welcomeLetter) pageHtmlParts.push(buildWelcomeLetterPageHtml(input, portalQrSvg));
  if (sections.qrCard) pageHtmlParts.push(buildStudentQrSheetHtml(input, studentQrSvg, remedialQrSvg));
  if (sections.timetable) pageHtmlParts.push(buildPersonalTimetableSheetHtml(input, matchedSlots, portalQrSvg));

  let labelCss = '', fontHeadLinks = '', labelPagesCount = 0, labelCardsCount = 0;
  if (sections.notebookLabels) {
    const labelBatch = buildNotebookLabelBatch({
      mode: 'SINGLE_STUDENT_FULL_SET', students: [student], items: input.labelPreset.items,
      templateId, gridPreset: settings.defaultGridPreset, cutMode: settings.defaultCutMode,
      fontStyle, offsetXMm: settings.offsetXMm, offsetYMm: settings.offsetYMm,
      schoolYear: settings.schoolYear, customBrandLine: settings.customBrandLine,
      toggles: {
        showSchool: true, showSchoolClass: true, showCenterClass: false, showSchoolYear: true,
        showCenterBrand: settings.showCenterBrand, showStudentCode: settings.showStudentCode,
        showQrBadge: settings.showQrBadge, autoFillLastPage: settings.autoFillLastPage, pageBreakPerStudent: false,
      },
    });
    labelPagesCount = labelBatch.totalPages;
    labelCardsCount = labelBatch.totalLabels;
    const bodyMatch = labelBatch.fullHtml.match(/<body>([\s\S]*)<\/body>/i);
    if (bodyMatch?.[1]) {
      pageHtmlParts.push(bodyMatch[1]);
      labelCss = buildNotebookLabelPrintCss(gridSpec, templateId, settings.defaultCutMode, fontStyle);
      fontHeadLinks = buildLabelFontHeadLinks(fontStyle);
    }
  }
  const totalPages = (sections.welcomeLetter ? 1 : 0) + (sections.qrCard ? 1 : 0) + (sections.timetable ? 1 : 0) + labelPagesCount;
  const html = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8" /><title>Bộ Hồ Sơ Nhập Học A4 — ${escapeHtml(student.fullName)}</title>${fontHeadLinks}<style>${labelCss}${KIT_BASE_CSS}</style></head><body>${pageHtmlParts.join('\n')}</body></html>`;
  return { html, totalPages, labelPagesCount, labelCardsCount, matchedSlotsCount: matchedSlots.length };
}

export function buildOnboardingZaloWelcomeText(params: {
  student: Student; timetableSlots: TimetableSlot[]; siteConfig?: SiteConfig | null; customWelcomeNote?: string;
}): string {
  const { student, timetableSlots, siteConfig, customWelcomeNote } = params;
  const hotline = siteConfig?.hotlineZalo || '0383.884.575';
  const firstSlot = filterStudentTimetableSlots(student, timetableSlots)[0];
  const dayLabel = DAYS_ORDER.find((d) => d.key === firstSlot?.day)?.label || firstSlot?.day || '';
  return [
    `🎉 [Trung Tâm Nhân Trí] Chào mừng em ${student.fullName} chính thức nhập học!`,
    `• Mã học sinh: ${student.code} · Lớp TT: ${student.centerClass} · Phòng ${cleanRoomLabel(student.room)}`,
    `• Giáo viên chủ nhiệm: ${student.homeroomTeacher || 'Cô Mẫn & Tổ GV'}`,
    firstSlot
      ? `• Ca học tiêu biểu trong tuần: ${dayLabel} (${firstSlot.timeRange}) — Môn ${firstSlot.subject}`
      : `• Thời khóa biểu chi tiết được đính kèm trong Bộ hồ sơ nhập học A4 gửi kèm.`,
    `• Cổng Phụ huynh / Học sinh (xem điểm danh, trả bài & tự in nhãn tập): https://daythemnhantri.com/`,
    `• Kho đề ôn bù & gỡ câu sai riêng 1 chạm: https://daythemnhantri.com/exam-hub?remedial=${encodeURIComponent(student.id)}`,
    customWelcomeNote?.trim() ? `• Ghi chú: ${customWelcomeNote.trim()}` : '',
    `Cần hỗ trợ thêm, Quý Phụ huynh nhắn trực tiếp Cô Mẫn (${hotline}). Trân trọng!`,
  ].filter(Boolean).join('\n');
}
