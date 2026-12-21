import QRCode from 'qrcode';

export type PortfolioShareRatio = '1:1' | '9:16';

export interface PortfolioShareCardInput {
  studentCode: string;
  displayName: string;
  centerClass: string;
  grade: number;
  school: string;
  latestAverageScore: number | null;
  attendanceRatePct: number;
  stemCount: number;
  awardsCount: number;
  highlightProjectTitle?: string;
  highlightAwardTitle?: string;
}

export function buildPortfolioReferralUrl(studentCode: string): string {
  const cleanCode = String(studentCode || 'NT')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  const refCode = cleanCode.startsWith('NT-') ? cleanCode : `NT-${cleanCode}`;
  return `https://daythemnhantri.com/ho-so/${encodeURIComponent(cleanCode)}?ref=${encodeURIComponent(refCode)}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export async function renderPortfolioShareCardPng(
  input: PortfolioShareCardInput,
  ratio: PortfolioShareRatio,
): Promise<string> {
  const width = 1080;
  const height = ratio === '9:16' ? 1920 : 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ HTML5 Canvas.');

  const isTall = ratio === '9:16';

  // Background gradient in Nhân Trí Navy #0F2942
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#0F2942');
  grad.addColorStop(0.65, '#163A5F');
  grad.addColorStop(1, '#0A1E33');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative border frame
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 36, 36, width - 72, height - 72, 36);
  ctx.stroke();

  // Header brand badge
  ctx.fillStyle = '#F59E0B';
  ctx.font = '800 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('TRUNG TÂM DẠY THÊM NHÂN TRÍ · LONG XUYÊN', 76, isTall ? 128 : 104);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 44px system-ui, -apple-system, sans-serif';
  ctx.fillText('HỒ SƠ NĂNG LỰC SỐ & STEM', 76, isTall ? 190 : 162);

  // Main white profile card
  const cardTop = isTall ? 245 : 202;
  const cardHeight = isTall ? 1160 : 540;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, 64, cardTop, width - 128, cardHeight, 32);
  ctx.fill();

  // Student identity
  ctx.fillStyle = '#0F2942';
  ctx.font = '800 50px system-ui, -apple-system, sans-serif';
  ctx.fillText(input.displayName, 108, cardTop + 86);

  ctx.fillStyle = '#475569';
  ctx.font = '700 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Mã HS: ${input.studentCode}  ·  ${input.centerClass || `Khối ${input.grade}`}  ·  ${input.school}`,
    108,
    cardTop + 132,
  );

  // 4 KPI Boxes
  const kpis = [
    {
      label: 'ĐIỂM TT22 TB',
      value: input.latestAverageScore !== null ? `${input.latestAverageScore}/10` : 'Đang cập nhật',
      bg: '#EFF6FF',
      fg: '#0F2942',
    },
    {
      label: 'CHUYÊN CẦN',
      value: `${input.attendanceRatePct}%`,
      bg: '#ECFDF5',
      fg: '#065F46',
    },
    {
      label: 'DỰ ÁN STEM',
      value: `${input.stemCount} sản phẩm`,
      bg: '#FFFBEB',
      fg: '#92400E',
    },
    {
      label: 'HUY HIỆU',
      value: `${input.awardsCount} danh hiệu`,
      bg: '#F5F3FF',
      fg: '#5B21B6',
    },
  ];

  const kpiTop = cardTop + 172;
  const boxW = isTall ? 420 : 206;
  const boxH = isTall ? 170 : 132;
  kpis.forEach((k, idx) => {
    const col = isTall ? idx % 2 : idx;
    const row = isTall ? Math.floor(idx / 2) : 0;
    const bx = 108 + col * (boxW + 24);
    const by = kpiTop + row * (boxH + 24);
    ctx.fillStyle = k.bg;
    drawRoundedRect(ctx, bx, by, boxW, boxH, 20);
    ctx.fill();
    ctx.fillStyle = '#64748B';
    ctx.font = '800 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(k.label, bx + 22, by + 42);
    ctx.fillStyle = k.fg;
    ctx.font = isTall ? '800 42px system-ui, -apple-system, sans-serif' : '800 32px system-ui, -apple-system, sans-serif';
    ctx.fillText(k.value, bx + 22, by + (isTall ? 114 : 96));
  });

  // Highlight block
  const highlightTop = isTall ? kpiTop + 408 : kpiTop + 164;
  ctx.fillStyle = '#F8FAFC';
  drawRoundedRect(ctx, 108, highlightTop, width - 216, isTall ? 460 : 168, 22);
  ctx.fill();

  ctx.fillStyle = '#0F2942';
  ctx.font = '800 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('DẤU ẤN NỔI BẬT TRONG KỲ', 138, highlightTop + 46);

  const lines = wrapLines(
    ctx,
    [
      input.highlightProjectTitle ? `Dự án STEM: ${input.highlightProjectTitle}.` : '',
      input.highlightAwardTitle ? `Khen thưởng: ${input.highlightAwardTitle}.` : '',
      'Học sinh rèn luyện theo mô hình sĩ số vàng 6–7 em, minh bạch điểm số Thông tư 22 & lịch học Thông tư 29.',
    ]
      .filter(Boolean)
      .join(' '),
    width - 280,
    isTall ? 6 : 3,
  );
  ctx.fillStyle = '#334155';
  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  lines.forEach((ln, i) => {
    ctx.fillText(ln, 138, highlightTop + 92 + i * 38);
  });

  // Footer QR verification strip
  const footerTop = cardTop + cardHeight + (isTall ? 64 : 36);
  const referralUrl = buildPortfolioReferralUrl(input.studentCode);
  const qrDataUrl = await QRCode.toDataURL(referralUrl, {
    width: isTall ? 280 : 220,
    margin: 1,
    color: { dark: '#0F2942', light: '#FFFFFF' },
  });
  const qrImg = await loadImage(qrDataUrl);

  const qrSize = isTall ? 270 : 210;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, 68, footerTop, qrSize + 24, qrSize + 24, 24);
  ctx.fill();
  ctx.drawImage(qrImg, 80, footerTop + 12, qrSize, qrSize);

  const textX = 68 + qrSize + 56;
  ctx.fillStyle = '#FCD34D';
  ctx.font = '800 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('QUÉT QR XÁC THỰC HỒ SƠ & NHẬN ƯU ĐÃI HỌC THỬ', textX, footerTop + 56);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(`daythemnhantri.com/ho-so/${input.studentCode}`, textX, footerTop + 106);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Mã giới thiệu phụ huynh: NT-${input.studentCode.replace(/^NT-/i, '')}`, textX, footerTop + 150);
  ctx.fillText('Tư vấn xếp lịch Cô Mẫn (Zalo): 0383.88.45.75', textX, footerTop + 190);

  return canvas.toDataURL('image/png');
}
