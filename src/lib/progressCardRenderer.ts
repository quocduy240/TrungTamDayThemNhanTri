import { buildQrSvgDataUrl } from '../examStudio/utils/qrSvgGenerator';
import type { ProgressCardSummary, ProgressCardThemeId } from './progressCardFormatter';

export interface RenderedProgressCardResult { dataUrl: string; width: number; height: number; sizeBytes: number; }

interface ThemePalette {
  pageBg: string; headerStart: string; headerEnd: string; accent: string;
  badgeBg: string; badgeText: string; cardBorder: string; barTrack: string;
  barHigh: string; barMid: string; barLow: string;
  noteBg: string; noteBorder: string; footerBg: string; qrDark: string;
}

const THEME_PALETTES: Record<ProgressCardThemeId, ThemePalette> = {
  NHANTRI_NAVY: {
    pageBg: '#fffdf8', headerStart: '#0f172a', headerEnd: '#1e3a8a', accent: '#d97706',
    badgeBg: '#eff6ff', badgeText: '#1e3a8a', cardBorder: '#dbeafe', barTrack: '#e2e8f0',
    barHigh: '#1d4ed8', barMid: '#0284c7', barLow: '#d97706',
    noteBg: '#f8fafc', noteBorder: '#cbd5e1', footerBg: '#0f172a', qrDark: '#0f2d52',
  },
  CELEBRATION_GOLD: {
    pageBg: '#fffdf4', headerStart: '#78350f', headerEnd: '#b45309', accent: '#f59e0b',
    badgeBg: '#fef3c7', badgeText: '#92400e', cardBorder: '#fde68a', barTrack: '#fef3c7',
    barHigh: '#b45309', barMid: '#d97706', barLow: '#dc2626',
    noteBg: '#fffbeb', noteBorder: '#fcd34d', footerBg: '#451a03', qrDark: '#78350f',
  },
  EMERALD_GROWTH: {
    pageBg: '#f7fef9', headerStart: '#064e3b', headerEnd: '#047857', accent: '#10b981',
    badgeBg: '#ecfdf5', badgeText: '#065f46', cardBorder: '#a7f3d0', barTrack: '#d1fae5',
    barHigh: '#047857', barMid: '#0d9488', barLow: '#d97706',
    noteBg: '#ecfdf5', noteBorder: '#6ee7b7', footerBg: '#064e3b', qrDark: '#064e3b',
  },
  EXAM_SPRINT: {
    pageBg: '#fff9fa', headerStart: '#4c0519', headerEnd: '#9f1239', accent: '#f59e0b',
    badgeBg: '#fff1f2', badgeText: '#9f1239', cardBorder: '#fecdd3', barTrack: '#ffe4e6',
    barHigh: '#9f1239', barMid: '#1e3a8a', barLow: '#d97706',
    noteBg: '#fff1f2', noteBorder: '#fda4af', footerBg: '#1e1b4b', qrDark: '#4c0519',
  },
};

const W = 1080;
const H = 1350;
const PAD = 56;
const FONT = '"Plus Jakarta Sans", Inter, "Segoe UI", system-ui, sans-serif';

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const clean = String(src || '').trim();
    if (!clean) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = clean;
  });
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const cand = `${cur} ${words[i]}`;
    if (ctx.measureText(cand).width <= maxWidth) {
      cur = cand;
    } else {
      lines.push(cur);
      cur = words[i];
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        let trimmed = rest;
        while (trimmed.length > 4 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1).trimEnd();
        }
        lines.push(trimmed === rest ? rest : `${trimmed}…`);
        return lines;
      }
    }
  }
  if (lines.length < maxLines) lines.push(cur);
  return lines;
}

function getInitials(fullName: string): string {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'NT';
  return parts.length === 1
    ? parts[0].slice(0, 2).toUpperCase()
    : `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

function drawAvatar(
  ctx: CanvasRenderingContext2D,
  avatarImg: HTMLImageElement | null,
  fullName: string,
  cx: number,
  cy: number,
  r: number,
  pal: ThemePalette,
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
  ctx.fillStyle = pal.accent;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (avatarImg) {
    const sw = avatarImg.naturalWidth || avatarImg.width;
    const sh = avatarImg.naturalHeight || avatarImg.height;
    const side = Math.min(sw, sh);
    ctx.drawImage(avatarImg, (sw - side) / 2, (sh - side) / 2, side, side, cx - r, cy - r, r * 2, r * 2);
  } else {
    const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    grad.addColorStop(0, pal.headerStart);
    grad.addColorStop(1, pal.headerEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.font = `900 44px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getInitials(fullName), cx, cy + 2);
  }
  ctx.restore();
}

export async function renderProgressCardPng(options: {
  summary: ProgressCardSummary;
  themeId: ProgressCardThemeId;
  customNote?: string;
}): Promise<RenderedProgressCardResult> {
  const { summary, themeId } = options;
  const pal = THEME_PALETTES[themeId] || THEME_PALETTES.NHANTRI_NAVY;
  const noteText = (options.customNote !== undefined ? options.customNote : summary.autoComment).trim();

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ HTML5 Canvas.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const qrSvg = summary.digestUrl ? buildQrSvgDataUrl(summary.digestUrl, pal.qrDark, '#FFFFFF') : '';
  const remQrSvg = summary.remedialQrUrl ? buildQrSvgDataUrl(summary.remedialQrUrl, pal.qrDark, '#FFFFFF') : '';
  const [avatarImg, qrImg, remQrImg] = await Promise.all([
    summary.avatarUrl ? loadImageSafe(summary.avatarUrl) : Promise.resolve(null),
    qrSvg ? loadImageSafe(qrSvg) : Promise.resolve(null),
    remQrSvg ? loadImageSafe(remQrSvg) : Promise.resolve(null),
  ]);

  ctx.fillStyle = pal.pageBg;
  ctx.fillRect(0, 0, W, H);
  if (themeId === 'CELEBRATION_GOLD') {
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, W - 10, H - 10);
  }

  // TIER 1: Branded Header
  const hGrad = ctx.createLinearGradient(0, 0, W, 186);
  hGrad.addColorStop(0, pal.headerStart);
  hGrad.addColorStop(1, pal.headerEnd);
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, W, 186);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(0, 180, W, 6);

  drawRoundedRect(ctx, PAD, 34, 68, 68, 18);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  drawRoundedRect(ctx, PAD + 4, 38, 60, 60, 14);
  ctx.fillStyle = pal.headerEnd;
  ctx.fill();
  ctx.font = `900 28px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NT', PAD + 34, 69);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `800 26px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ', PAD + 86, 36);
  ctx.font = `600 18px ${FONT}`;
  ctx.fillStyle = '#fde68a';
  ctx.fillText('daythemnhantri.com · LONG XUYÊN, AN GIANG', PAD + 86, 72);

  const periodBanner = `BÁO CÁO HỌC TẬP · ${summary.periodLabel.toUpperCase()}`;
  ctx.font = `800 20px ${FONT}`;
  const pbW = Math.min(W - PAD * 2, ctx.measureText(periodBanner).width + 44);
  drawRoundedRect(ctx, PAD, 118, pbW, 44, 22);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(253,230,138,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(periodBanner, PAD + 22, 140);

  // TIER 2: Student Identity Card
  drawRoundedRect(ctx, PAD, 212, W - PAD * 2, 176, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  drawAvatar(ctx, avatarImg, summary.fullName, PAD + 84, 300, 54, pal);

  const infoX = PAD + 164;
  const infoMaxW = W - PAD - infoX - 24;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `900 ${summary.fullName.length > 22 ? 36 : 42}px ${FONT}`;
  ctx.fillStyle = '#0f172a';
  ctx.fillText(wrapTextLines(ctx, summary.fullName, infoMaxW, 1)[0] || summary.fullName, infoX, 236);

  const subMeta = [summary.schoolClass ? `Lớp ${summary.schoolClass}` : `Khối ${summary.grade}`, summary.school, summary.centerClass ? `Lớp TT: ${summary.centerClass}` : ''].filter(Boolean).join(' · ');
  ctx.font = `600 21px ${FONT}`;
  ctx.fillStyle = '#475569';
  ctx.fillText(wrapTextLines(ctx, subMeta, infoMaxW, 1)[0] || subMeta, infoX, 290);

  const badgeStr = `★ ${summary.badgeLabel.toUpperCase()}`;
  ctx.font = `800 18px ${FONT}`;
  const bW = Math.min(infoMaxW, ctx.measureText(badgeStr).width + 34);
  drawRoundedRect(ctx, infoX, 330, bW, 36, 18);
  ctx.fillStyle = pal.badgeBg;
  ctx.fill();
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = pal.badgeText;
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeStr, infoX + 17, 348);

  // TIER 3: 3 KPI Cards
  const kpiW = Math.floor((W - PAD * 2 - 40) / 3);
  const kpis = [
    {
      label: 'CHUYÊN CẦN',
      value: summary.attendance.total > 0 ? `${summary.attendance.ratePercent}%` : 'Đều đặn',
      sub: summary.attendance.total > 0 ? `${summary.attendance.present}/${summary.attendance.total} buổi${summary.attendance.absent > 0 ? ` · Vắng ${summary.attendance.absent}` : ''}` : 'Không ghi nhận vắng',
      color: pal.headerEnd,
    },
    {
      label: 'KIỂM & TRẢ BÀI',
      value: summary.recitation.total > 0 ? `${summary.recitation.goodCount}/${summary.recitation.total}` : 'Hoàn tất',
      sub: summary.recitation.total > 0 ? (summary.recitation.needRetryCount > 0 ? `Đạt tốt · Ôn lại ${summary.recitation.needRetryCount}` : '100% lượt đạt tốt') : 'Theo sát tiến độ lớp',
      color: '#047857',
    },
    {
      label: summary.avgScore10 !== null ? 'ĐIỂM TB GẦN NHẤT' : 'LUYỆN ĐỀ ONLINE',
      value: summary.avgScore10 !== null ? `${summary.avgScore10.toFixed(1)}/10` : `${summary.practice.attemptsCount} đề`,
      sub: summary.practice.attemptsCount > 0 ? `Luyện ${summary.practice.attemptsCount} đề · TB ${summary.practice.avgScore10.toFixed(1)}` : summary.subjectScores.length > 0 ? `${summary.subjectScores.length} môn đã cập nhật` : 'Đang cập nhật điểm',
      color: '#b45309',
    },
  ];
  kpis.forEach((k, idx) => {
    const x = PAD + idx * (kpiW + 20);
    drawRoundedRect(ctx, x, 412, kpiW, 152, 20);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = pal.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = k.color;
    drawRoundedRect(ctx, x + 22, 432, 44, 6, 3);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 17px ${FONT}`;
    ctx.fillStyle = '#64748b';
    ctx.fillText(k.label, x + 22, 450);
    ctx.font = `900 40px ${FONT}`;
    ctx.fillStyle = k.color;
    ctx.fillText(k.value, x + 22, 478);
    ctx.font = `600 17px ${FONT}`;
    ctx.fillStyle = '#475569';
    ctx.fillText(wrapTextLines(ctx, k.sub, kpiW - 44, 1)[0] || k.sub, x + 22, 528);
  });

  // TIER 4: Subject Mini Horizontal Bar Chart
  drawRoundedRect(ctx, PAD, 588, W - PAD * 2, 304, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `800 22px ${FONT}`;
  ctx.fillStyle = '#0f172a';
  ctx.fillText('KẾT QUẢ CÁC MÔN HỌC GẦN NHẤT', PAD + 28, 612);

  const scores = summary.subjectScores.slice(0, 5);
  if (!scores.length) {
    ctx.font = `600 21px ${FONT}`;
    ctx.fillStyle = '#64748b';
    ctx.fillText('Chưa có bài kiểm tra định kỳ trong kỳ này — giáo viên đang theo dõi qua các buổi trả bài.', PAD + 28, 706);
  } else {
    const rowStep = Math.min(48, Math.floor(218 / Math.max(1, scores.length)));
    const barX = PAD + 228;
    const barW = W - PAD * 2 - 366;
    scores.forEach((sc, idx) => {
      const y = 662 + idx * rowStep;
      const ratio = Math.max(0.05, Math.min(1, sc.maxScore > 0 ? sc.score / sc.maxScore : 0));
      const fill = ratio >= 0.8 ? pal.barHigh : ratio >= 0.65 ? pal.barMid : pal.barLow;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `700 21px ${FONT}`;
      ctx.fillStyle = '#1e293b';
      ctx.fillText(wrapTextLines(ctx, sc.subject, 186, 1)[0] || sc.subject, PAD + 28, y + 14);
      drawRoundedRect(ctx, barX, y + 3, barW, 22, 11);
      ctx.fillStyle = pal.barTrack;
      ctx.fill();
      drawRoundedRect(ctx, barX, y + 3, Math.max(24, Math.round(barW * ratio)), 22, 11);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.textAlign = 'right';
      ctx.font = `900 22px ${FONT}`;
      ctx.fillStyle = fill;
      ctx.fillText(`${sc.score}/${sc.maxScore}`, W - PAD - 28, y + 14);
    });
  }

  // TIER 5A: Teacher Comment Box
  drawRoundedRect(ctx, PAD, 914, W - PAD * 2, 216, 24);
  ctx.fillStyle = pal.noteBg;
  ctx.fill();
  ctx.strokeStyle = pal.noteBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `800 20px ${FONT}`;
  ctx.fillStyle = pal.headerEnd;
  ctx.fillText('NHẬN XÉT CỦA GIÁO VIÊN CHỦ NHIỆM', PAD + 28, 936);
  ctx.font = `600 23px ${FONT}`;
  ctx.fillStyle = '#1e293b';
  wrapTextLines(ctx, noteText || summary.autoComment, W - PAD * 2 - 56, 4).forEach((ln, idx) => {
    ctx.fillText(ln, PAD + 28, 974 + idx * 34);
  });

  // TIER 5B: Branded Footer + Vector QR (Sổ liên lạc + Gỡ câu sai 1 chạm)
  ctx.fillStyle = pal.footerBg;
  ctx.fillRect(0, 1154, W, H - 1154);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(0, 1154, W, 6);
  const qrBoxes = [
    qrImg ? { img: qrImg, label: 'SỔ LIÊN LẠC' } : null,
    remQrImg ? { img: remQrImg, label: 'GỠ CÂU SAI' } : null,
  ].filter(Boolean) as Array<{ img: HTMLImageElement; label: string }>;
  const qrSize = qrBoxes.length > 1 ? 112 : 140;
  const qrTotalW = qrBoxes.length > 0 ? qrBoxes.length * (qrSize + 16) + (qrBoxes.length - 1) * 14 : 0;
  const textMaxW = qrTotalW > 0 ? W - PAD * 2 - qrTotalW - 28 : W - PAD * 2;
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.font = `800 24px ${FONT}`; ctx.fillStyle = '#ffffff';
  ctx.fillText('TRUNG TÂM DẠY THÊM HỌC THÊM NHÂN TRÍ', PAD, 1184);
  ctx.font = `500 19px ${FONT}`; ctx.fillStyle = '#cbd5e1';
  ctx.fillText(wrapTextLines(ctx, summary.center.address, textMaxW, 1)[0] || summary.center.address, PAD, 1222);
  ctx.font = `700 22px ${FONT}`; ctx.fillStyle = '#fcd34d';
  ctx.fillText(`Hotline / Zalo Cô Mẫn: ${summary.center.hotline}`, PAD, 1258);
  ctx.font = `600 16px ${FONT}`; ctx.fillStyle = '#94a3b8';
  ctx.fillText(remQrImg ? 'Quét QR xem Sổ liên lạc hoặc mở đề ôn bù / gỡ câu sai 1 chạm' : 'Quét mã QR bên phải để xem Sổ liên lạc chi tiết điểm & lịch học', PAD, 1298);

  qrBoxes.forEach((box, idx) => {
    const startX = W - PAD - qrTotalW + idx * (qrSize + 30);
    drawRoundedRect(ctx, startX, 1172, qrSize + 16, qrSize + 36, 14);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.drawImage(box.img, startX + 8, 1178, qrSize, qrSize);
    ctx.font = `800 13px ${FONT}`; ctx.fillStyle = pal.qrDark; ctx.textAlign = 'center';
    ctx.fillText(box.label, startX + (qrSize + 16) / 2, 1178 + qrSize + 6);
  });

  const dataUrl = canvas.toDataURL('image/png');
  return { dataUrl, width: W, height: H, sizeBytes: Math.round(((dataUrl.split(',')[1] || '').length * 3) / 4) };
}

export async function dataUrlToPngBlob(dataUrl: string): Promise<Blob> { return (await fetch(dataUrl)).blob(); }
export function triggerProgressCardDownload(dataUrl: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = dataUrl; link.download = fileName;
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
}
