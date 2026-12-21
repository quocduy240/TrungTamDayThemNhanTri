import type {
  DayOfWeek,
  SchoolScheduleItem,
  SessionPeriod,
  ShiftCode,
  SiteConfig,
  Student,
  Teacher,
  TimetableSlot,
} from '../types';
import { DEFAULT_SITE_CONFIG } from './siteConfigStore';
import {
  buildNtHeaderLogoHtml,
  buildNtWatermarkLayerHtml,
  buildNtWatermarkPrintCss,
  resolveBrandLogoUrl,
  resolveContactLinks,
} from './brandWatermark';
import {
  SCHOOL_DAYS,
  SCHOOL_PERIOD_ROWS,
  dayNumberToCode,
  inferSessionAndPeriod,
} from './schoolTimetableUtils';

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const CENTER_DAYS: Array<{ key: DayOfWeek; label: string }> = [
  { key: 'T2', label: 'Thứ 2' },
  { key: 'T3', label: 'Thứ 3' },
  { key: 'T4', label: 'Thứ 4' },
  { key: 'T5', label: 'Thứ 5' },
  { key: 'T6', label: 'Thứ 6' },
  { key: 'T7', label: 'Thứ 7' },
];

const CENTER_ROWS: Array<{
  period: SessionPeriod;
  shift: ShiftCode;
  label: string;
  time: string;
}> = [
  { period: 'SANG', shift: 'CA_1', label: 'Sáng · Ca 1', time: '07:30 - 09:30' },
  { period: 'SANG', shift: 'CA_2', label: 'Sáng · Ca 2', time: '09:30 - 11:30' },
  { period: 'CHIEU', shift: 'CA_1', label: 'Chiều · Ca 1', time: '14:00 - 15:30' },
  { period: 'CHIEU', shift: 'CA_2', label: 'Chiều · Ca 2', time: '15:30 - 17:00' },
  { period: 'TOI', shift: 'CA_1', label: 'Tối · Ca 1', time: '17:30 - 19:00' },
  { period: 'TOI', shift: 'CA_2', label: 'Tối · Ca 2', time: '19:00 - 20:30' },
];

export type TimetableExportScope = 'CENTER' | 'SCHOOL' | 'BOTH';

export interface PersonalTimetableExportInput {
  ownerTitle: string;
  ownerSubtitle?: string;
  roleLabel: string;
  student?: Student;
  teacher?: Teacher;
  centerSlots: TimetableSlot[];
  schoolItems?: SchoolScheduleItem[];
  scope?: TimetableExportScope;
  siteConfig?: Partial<SiteConfig>;
}

function buildCenterMatrixHtml(slots: TimetableSlot[]): string {
  const rowsHtml = CENTER_ROWS.map((r) => {
    const cells = CENTER_DAYS.map((d) => {
      const matched = slots.filter(
        (sl) => sl.day === d.key && sl.period === r.period && sl.shift === r.shift,
      );
      if (matched.length === 0) {
        return `<td style="border:1px solid #cbd5e1;padding:6px;text-align:center;color:#94a3b8;">—</td>`;
      }
      const content = matched
        .map((sl) => {
          const bg =
            sl.slotType === 'TRA_BAI' || sl.slotType === 'PHU_DAO'
              ? '#f0fdfa'
              : sl.slotType === 'BU_THE_DUC'
                ? '#fffbeb'
                : '#eff6ff';
          const border =
            sl.slotType === 'TRA_BAI' || sl.slotType === 'PHU_DAO'
              ? '#0f766e'
              : sl.slotType === 'BU_THE_DUC'
                ? '#d97706'
                : '#1e3a8a';
          return `<div style="background:${bg};border:1px solid ${border};border-radius:4px;padding:4px 6px;margin-bottom:4px;font-size:11px;line-height:1.35;">
            <strong style="color:#0f172a;">${escapeHtml(sl.subject)}${sl.groupLabel ? ` (${escapeHtml(sl.groupLabel)})` : ''}</strong><br/>
            <span style="color:#1e3a8a;">${escapeHtml(sl.centerClass)} · P.${escapeHtml(sl.room)}</span><br/>
            <span style="color:#475569;">${escapeHtml(sl.teacherName)}</span>
          </div>`;
        })
        .join('');
      return `<td style="border:1px solid #cbd5e1;padding:5px;vertical-align:top;">${content}</td>`;
    }).join('');
    return `<tr>
      <td style="border:1px solid #cbd5e1;padding:6px;background:#f8fafc;width:105px;vertical-align:top;">
        <strong style="font-size:11px;color:#1e3a8a;">${escapeHtml(r.label)}</strong><br/>
        <span style="font-size:10px;color:#64748b;">${escapeHtml(r.time)}</span>
      </td>
      ${cells}
    </tr>`;
  }).join('');

  return `
    <h2 style="font-size:14px;color:#1e3a8a;margin:14px 0 6px 0;border-bottom:2px solid #1e3a8a;padding-bottom:4px;">
      THỜI KHÓA BIỂU TẠI TRUNG TÂM NHÂN TRÍ (${slots.length} ca/tuần)
    </h2>
    <table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:14px;">
      <thead>
        <tr style="background:#1e3a8a;color:#ffffff;">
          <th style="border:1px solid #1e3a8a;padding:7px;font-size:11px;text-align:left;width:105px;">Buổi · Ca học</th>
          ${CENTER_DAYS.map((d) => `<th style="border:1px solid #1e3a8a;padding:7px;font-size:11px;text-align:center;">${d.label}</th>`).join('')}
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;
}

function buildSchoolMatrixHtml(items: SchoolScheduleItem[]): string {
  const byCell = new Map<string, SchoolScheduleItem[]>();
  for (const it of items) {
    const inferred = inferSessionAndPeriod(it);
    const key = `${it.dayOfWeek}_${inferred.session}_${inferred.lessonPeriod}`;
    const list = byCell.get(key) || [];
    list.push(it);
    byCell.set(key, list);
  }

  const rowsHtml = SCHOOL_PERIOD_ROWS.map((row) => {
    const cells = SCHOOL_DAYS.map((d) => {
      const matched = byCell.get(`${d.dayOfWeek}_${row.session}_${row.lessonPeriod}`) || [];
      if (matched.length === 0) {
        return `<td style="border:1px solid #cbd5e1;padding:5px;text-align:center;color:#94a3b8;">—</td>`;
      }
      const html = matched
        .map((m) => {
          const hasConflict = Boolean(m.conflictNote);
          return `<div style="background:${hasConflict ? '#fffbeb' : '#f0fdfa'};border:1px solid ${hasConflict ? '#d97706' : '#0f766e'};border-radius:4px;padding:4px 6px;font-size:11px;line-height:1.3;">
            <strong style="color:${hasConflict ? '#92400e' : '#065f46'};">${escapeHtml(m.subject)}</strong>
            ${m.note ? `<div style="color:#475569;font-size:10px;">${escapeHtml(m.note)}</div>` : ''}
            ${hasConflict ? `<div style="color:#b45309;font-size:10px;font-weight:bold;">⚠ ${escapeHtml(m.conflictNote)}</div>` : ''}
          </div>`;
        })
        .join('');
      return `<td style="border:1px solid #cbd5e1;padding:4px;vertical-align:top;">${html}</td>`;
    }).join('');

    const sessionLabel = row.session === 'SANG' ? 'Sáng' : 'Chiều';
    return `<tr>
      <td style="border:1px solid #cbd5e1;padding:5px;background:#f0fdfa;width:105px;vertical-align:top;">
        <strong style="font-size:11px;color:#0f766e;">${sessionLabel} · ${row.label}</strong><br/>
        <span style="font-size:10px;color:#475569;">${row.startTime} - ${row.endTime}</span>
      </td>
      ${cells}
    </tr>`;
  }).join('');

  return `
    <h2 style="font-size:14px;color:#0f766e;margin:16px 0 6px 0;border-bottom:2px solid #0f766e;padding-bottom:4px;">
      THỜI KHÓA BIỂU CHÍNH KHÓA TẠI TRƯỜNG (${items.length} tiết/tuần)
    </h2>
    <table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:14px;">
      <thead>
        <tr style="background:#0f766e;color:#ffffff;">
          <th style="border:1px solid #0f766e;padding:7px;font-size:11px;text-align:left;width:105px;">Buổi · Tiết</th>
          ${SCHOOL_DAYS.map((d) => `<th style="border:1px solid #0f766e;padding:7px;font-size:11px;text-align:center;">${d.label}</th>`).join('')}
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;
}

export function buildPersonalTimetableExportHtml(
  input: PersonalTimetableExportInput,
  forWord = false,
): string {
  const cfg = { ...DEFAULT_SITE_CONFIG, ...(input.siteConfig || {}) };
  const scope: TimetableExportScope = input.scope || (input.schoolItems?.length ? 'BOTH' : 'CENTER');
  const includeCenter = scope === 'CENTER' || scope === 'BOTH';
  const includeSchool = (scope === 'SCHOOL' || scope === 'BOTH') && (input.schoolItems?.length || 0) > 0;
  const nowStr = new Date().toLocaleDateString('vi-VN');

  const metaPairs: Array<[string, string]> = [];
  if (input.student) {
    metaPairs.push(['Họ tên học sinh', `${input.student.fullName} (${input.student.code})`]);
    metaPairs.push(['Lớp tại trường', `${input.student.schoolClass || 'Chưa cập nhật'} · ${input.student.school || ''}`]);
    metaPairs.push(['Lớp tại trung tâm', `${input.student.centerClass} · Phòng mặc định ${input.student.room}`]);
    metaPairs.push(['Ngày xuất lịch', nowStr]);
  } else if (input.teacher) {
    metaPairs.push(['Giáo viên', `${input.teacher.name} (${input.teacher.shortName})`]);
    metaPairs.push([
      'Nhóm chuyên môn',
      input.teacher.teacherGroup === 'TUTOR_REVIEW' ? 'Giáo viên Kiểm trả bài / Phụ đạo' : 'Giáo viên Bộ môn',
    ]);
    metaPairs.push(['Môn giảng dạy', (input.teacher.subjects || []).join(', ') || 'Tổng hợp']);
    metaPairs.push(['Ngày xuất lịch', nowStr]);
  } else {
    metaPairs.push(['Đối tượng', input.ownerTitle]);
    metaPairs.push(['Vai trò', input.roleLabel]);
    metaPairs.push(['Ngày xuất lịch', nowStr]);
  }

  const metaHtml = `<table style="width:100%;border-collapse:collapse;margin-bottom:12px;background:#f8fafc;border:1px solid #e2e8f0;">
    <tbody>
      ${metaPairs
        .map(
          ([k, v]) => `<tr>
          <td style="padding:5px 10px;font-size:11px;color:#475569;width:160px;border-bottom:1px solid #e2e8f0;">${escapeHtml(k)}</td>
          <td style="padding:5px 10px;font-size:11px;color:#0f172a;font-weight:bold;border-bottom:1px solid #e2e8f0;">${escapeHtml(v)}</td>
        </tr>`,
        )
        .join('')}
    </tbody>
  </table>`;

  const wordNs = forWord
    ? `xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"`
    : '';
  const logoUrl = resolveBrandLogoUrl();
  const contact = resolveContactLinks(cfg);

  return `<!DOCTYPE html>
<html lang="vi" ${wordNs}>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(input.ownerTitle)} — ${escapeHtml(cfg.centerName)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 0; padding: 16px; background: #ffffff; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    .nt-doc-body { position: relative; z-index: 1; }
    .header { display: flex; justify-content: space-between; align-items: center; gap: 12px; border-bottom: 2px solid #1e3a8a; padding-bottom: 10px; margin-bottom: 12px; }
    .header-left { display: flex; align-items: center; gap: 10px; }
    .footer { margin-top: 14px; padding-top: 8px; border-top: 1px solid #cbd5e1; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
    ${forWord ? '' : buildNtWatermarkPrintCss({ opacity: 0.06, logoSizePx: 300 })}
  </style>
</head>
<body>
  ${forWord ? '' : buildNtWatermarkLayerHtml(logoUrl, `NHÂN TRÍ · ${String(cfg.domain || 'DAYTHEMNHANTRI.COM').toUpperCase()}`)}
  <div class="nt-doc-body">
    <div class="header">
      <div class="header-left">
        ${buildNtHeaderLogoHtml(logoUrl, 48)}
        <div>
          <div style="font-size:13px;font-weight:800;color:#1e3a8a;text-transform:uppercase;">${escapeHtml(cfg.centerName)}</div>
          <div style="font-size:10px;color:#475569;margin-top:2px;">${escapeHtml(cfg.campus1)} · Zalo/Hotline: ${escapeHtml(contact.hotlineZalo)}</div>
        </div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:15px;font-weight:800;color:#0f172a;">${escapeHtml(input.ownerTitle)}</div>
        <div style="font-size:11px;color:#475569;margin-top:2px;">${escapeHtml(input.ownerSubtitle || input.roleLabel)}</div>
      </div>
    </div>
    ${metaHtml}
    ${includeCenter ? buildCenterMatrixHtml(input.centerSlots) : ''}
    ${includeSchool ? buildSchoolMatrixHtml(input.schoolItems || []) : ''}
    <div class="footer">
      <span>Hệ thống Quản lý Học vụ ${escapeHtml(cfg.shortName)} · ${escapeHtml(cfg.domain)} · Zalo: ${escapeHtml(contact.hotlineZalo)}</span>
      <span>Xuất ngày ${escapeHtml(nowStr)}</span>
    </div>
  </div>
</body>
</html>`;
}

export function downloadTimetableWordDoc(input: PersonalTimetableExportInput, fileBaseName: string): void {
  const html = buildPersonalTimetableExportHtml(input, true);
  const blob = new Blob(['\uFEFF', html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileBaseName.endsWith('.doc') ? fileBaseName : `${fileBaseName}.doc`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function buildPersonalScheduleZaloText(input: PersonalTimetableExportInput): string {
  const lines: string[] = [];
  lines.push(`📅 ${input.ownerTitle.toUpperCase()}`);
  if (input.student) {
    lines.push(`• Học sinh: ${input.student.fullName} (${input.student.code})`);
    if (input.student.schoolClass || input.student.school) {
      lines.push(`• Lớp tại trường: ${input.student.schoolClass || '—'} · ${input.student.school || ''}`.trim());
    }
    lines.push(`• Lớp tại trung tâm: ${input.student.centerClass}`);
  } else if (input.teacher) {
    lines.push(
      `• Giáo viên: ${input.teacher.name} (${input.teacher.teacherGroup === 'TUTOR_REVIEW' ? 'GV Kiểm trả bài' : 'GV Bộ môn'})`,
    );
  }
  lines.push('');

  if (input.centerSlots.length > 0) {
    lines.push(`🏫 LỊCH TẠI TRUNG TÂM NHÂN TRÍ (${input.centerSlots.length} ca):`);
    for (const d of CENTER_DAYS) {
      const daySlots = input.centerSlots.filter((s) => s.day === d.key);
      if (daySlots.length === 0) continue;
      lines.push(`▸ ${d.label}:`);
      for (const s of daySlots) {
        const typeTag = s.slotType === 'TRA_BAI' ? ' [Trả bài]' : s.slotType === 'PHU_DAO' ? ' [Phụ đạo]' : '';
        lines.push(`   - ${s.timeRange}: ${s.subject}${typeTag} · ${s.centerClass} · P.${s.room} (${s.teacherName})`);
      }
    }
    lines.push('');
  }

  const schoolItems = input.schoolItems || [];
  if (schoolItems.length > 0) {
    lines.push(`🎒 TKB CHÍNH KHÓA TẠI TRƯỜNG (${schoolItems.length} tiết):`);
    for (const d of SCHOOL_DAYS) {
      const dayItems = schoolItems.filter((it) => it.dayOfWeek === d.dayOfWeek);
      if (dayItems.length === 0) continue;
      const morning = dayItems
        .filter((it) => inferSessionAndPeriod(it).session === 'SANG')
        .sort((a, b) => inferSessionAndPeriod(a).lessonPeriod - inferSessionAndPeriod(b).lessonPeriod)
        .map((it) => `T${inferSessionAndPeriod(it).lessonPeriod}:${it.subject}${it.conflictNote ? '(⚠Trùng)' : ''}`);
      const afternoon = dayItems
        .filter((it) => inferSessionAndPeriod(it).session === 'CHIEU')
        .sort((a, b) => inferSessionAndPeriod(a).lessonPeriod - inferSessionAndPeriod(b).lessonPeriod)
        .map((it) => `T${inferSessionAndPeriod(it).lessonPeriod}:${it.subject}${it.conflictNote ? '(⚠Trùng)' : ''}`);
      const parts: string[] = [];
      if (morning.length) parts.push(`Sáng [${morning.join(', ')}]`);
      if (afternoon.length) parts.push(`Chiều [${afternoon.join(', ')}]`);
      lines.push(`▸ ${d.label}: ${parts.join(' | ')}`);
    }
    lines.push('');
  }

  const contact = resolveContactLinks(input.siteConfig);
  lines.push(`— Trung Tâm Dạy Thêm Nhân Trí · daythemnhantri.com · Zalo: ${contact.hotlineZalo}`);
  return lines.join('\n');
}

/**
 * Privacy-safe read-only shared schedule snapshot.
 * Deliberately excludes phones, emails, PINs, tuition, and internal notes.
 */
export interface SharedTimetableSnapshot {
  v: 1;
  title: string;
  subtitle: string;
  roleLabel: string;
  schoolClass?: string;
  centerClass?: string;
  schoolName?: string;
  generatedAt: string;
  centerSlots: Array<{
    day: DayOfWeek;
    period: SessionPeriod;
    shift: ShiftCode;
    timeRange: string;
    subject: string;
    centerClass: string;
    room: string;
    teacherName: string;
    slotType: TimetableSlot['slotType'];
    groupLabel?: string;
  }>;
  schoolItems: Array<{
    dayOfWeek: number;
    session: 'SANG' | 'CHIEU';
    lessonPeriod: 1 | 2 | 3 | 4 | 5;
    startTime: string;
    endTime: string;
    subject: string;
    conflictNote?: string;
  }>;
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function buildSharedTimetableUrl(input: PersonalTimetableExportInput): string {
  const snapshot: SharedTimetableSnapshot = {
    v: 1,
    title: input.ownerTitle.slice(0, 120),
    subtitle: (input.ownerSubtitle || '').slice(0, 120),
    roleLabel: input.roleLabel.slice(0, 60),
    schoolClass: input.student?.schoolClass?.slice(0, 32),
    centerClass: input.student?.centerClass?.slice(0, 48),
    schoolName: input.student?.school?.slice(0, 80),
    generatedAt: new Date().toLocaleDateString('vi-VN'),
    centerSlots: input.centerSlots.slice(0, 48).map((s) => ({
      day: s.day,
      period: s.period,
      shift: s.shift,
      timeRange: s.timeRange,
      subject: s.subject,
      centerClass: s.centerClass,
      room: s.room,
      teacherName: s.teacherName,
      slotType: s.slotType,
      groupLabel: s.groupLabel,
    })),
    schoolItems: (input.schoolItems || []).slice(0, 60).map((it) => {
      const inferred = inferSessionAndPeriod(it);
      return {
        dayOfWeek: it.dayOfWeek,
        session: inferred.session,
        lessonPeriod: inferred.lessonPeriod,
        startTime: it.startTime,
        endTime: it.endTime,
        subject: it.subject,
        conflictNote: it.conflictNote,
      };
    }),
  };

  const encoded = toBase64Url(JSON.stringify(snapshot));
  if (typeof window === 'undefined') return `?shared_tkb=${encoded}`;
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = `shared_tkb=${encoded}`;
  return url.toString();
}

export function parseSharedTimetableFromLocation(): SharedTimetableSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const hash = window.location.hash || '';
    const params = new URLSearchParams(window.location.search);
    let raw = params.get('shared_tkb') || '';
    if (!raw && hash.includes('shared_tkb=')) {
      raw = hash.split('shared_tkb=')[1]?.split('&')[0] || '';
    }
    if (!raw || raw.length > 24000) return null;
    const parsed = JSON.parse(fromBase64Url(raw)) as SharedTimetableSnapshot;
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.centerSlots)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function triggerNativeScheduleShare(params: {
  title: string;
  text: string;
  url: string;
}): Promise<'SHARED' | 'COPIED'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: params.title,
        text: params.text,
        url: params.url,
      });
      return 'SHARED';
    } catch {
      // Fallback to clipboard copy if user dismissed or unsupported in iframe
    }
  }
  await navigator.clipboard?.writeText(`${params.text}\n\n🔗 Xem lịch trực tuyến: ${params.url}`);
  return 'COPIED';
}

export function getDayLabelFromNumber(dayOfWeek: number): string {
  const code = dayNumberToCode(dayOfWeek);
  return CENTER_DAYS.find((d) => d.key === code)?.label || `Thứ ${dayOfWeek}`;
}
