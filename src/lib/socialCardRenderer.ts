import type { SocialImageRatio } from './socialPostFormatter';

export interface SocialCardRenderOptions {
  ratio: SocialImageRatio;
  backgroundImageUrl?: string;
  badgeText: string;
  headline: string;
  subtitle?: string;
  personaLabel: string;
  accentColor?: string;
  qrTargetUrl?: string;
  showQr?: boolean;
  footerAddress?: string;
  footerHotline?: string;
}

export interface RenderedSocialCardResult {
  dataUrl: string;
  width: number;
  height: number;
  mimeType: 'image/png' | 'image/webp';
  sizeBytes: number;
}

export const SOCIAL_CARD_DIMENSIONS: Record<SocialImageRatio, { width: number; height: number; label: string }> = {
  '1:1': { width: 1080, height: 1080, label: 'Vuông 1:1 (1080×1080 · FB Feed & Zalo)' },
  '4:5': { width: 1080, height: 1350, label: 'Dọc 4:5 (1080×1350 · FB Mobile lớn nhất)' },
  '16:9': { width: 1200, height: 630, label: 'Ngang 16:9 (1200×630 · Link Card & Zalo OA)' },
};

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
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

function drawCoverImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement, dx: number, dy: number, dw: number, dh: number) {
  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);
  const srcRatio = srcW / srcH;
  const dstRatio = dw / dh;
  let sx = 0, sy = 0, sw = srcW, sh = srcH;
  if (srcRatio > dstRatio) {
    sw = srcH * dstRatio;
    sx = (srcW - sw) / 2;
  } else {
    sh = srcW / dstRatio;
    sy = (srcH - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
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
  if (lines.length < maxLines) lines.push(current);
  return lines;
}

async function generateQrImage(url: string, sizePx: number): Promise<HTMLImageElement | null> {
  const clean = String(url || '').trim();
  if (!clean) return null;
  try {
    const QRCode = await import('qrcode');
    const qrDataUrl = await QRCode.toDataURL(clean, { width: sizePx, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } });
    return await loadHtmlImage(qrDataUrl);
  } catch {
    return null;
  }
}

function drawBrandLogoBadge(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1, accentHex = '#1e3a8a') {
  ctx.save();
  const box = Math.round(54 * scale);
  drawRoundedRect(ctx, x, y, box, box, Math.round(14 * scale));
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  drawRoundedRect(ctx, x + 3, y + 3, box - 6, box - 6, Math.round(11 * scale));
  ctx.fillStyle = accentHex;
  ctx.fill();
  ctx.font = `900 ${Math.round(24 * scale)}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NT', x + box / 2, y + box / 2 + 1);
  ctx.textAlign = 'left';
  ctx.font = `800 ${Math.round(19 * scale)}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('TRUNG TÂM NHÂN TRÍ', x + box + Math.round(14 * scale), y + Math.round(19 * scale));
  ctx.font = `600 ${Math.round(13.5 * scale)}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
  ctx.fillStyle = '#fcd34d';
  ctx.fillText('daythemnhantri.com · LONG XUYÊN', x + box + Math.round(14 * scale), y + Math.round(41 * scale));
  ctx.restore();
}

export async function renderBrandedSocialCard(
  options: SocialCardRenderOptions,
  format: 'image/png' | 'image/webp' = 'image/png',
): Promise<RenderedSocialCardResult> {
  const { width, height } = SOCIAL_CARD_DIMENSIONS[options.ratio];
  const accent = /^#[0-9a-fA-F]{6}$/.test(options.accentColor || '')
    ? (options.accentColor as string)
    : '#1e3a8a';
  const showQr = options.showQr !== false && Boolean(options.qrTargetUrl);
  const addressText =
    options.footerAddress || 'CS1: 35 Lý Thường Kiệt · CS2: 80B Lê Lợi, P. Mỹ Bình, Long Xuyên';
  const hotlineText = options.footerHotline || 'Hotline / Zalo Cô Mẫn: 0383.884.575';

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ HTML5 Canvas.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const [bgImg, qrImg] = await Promise.all([
    loadHtmlImage(options.backgroundImageUrl || '/assets/activities/classroom_review.jpg'),
    showQr ? generateQrImage(options.qrTargetUrl || 'https://daythemnhantri.com', 220) : Promise.resolve(null),
  ]);

  if (options.ratio === '16:9') {
    // Horizontal 2-column split (1200x630): Left branded navy panel, Right classroom photo
    const grad = ctx.createLinearGradient(0, 0, width * 0.65, height);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, accent);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const photoX = Math.round(width * 0.56);
    const photoW = width - photoX;
    if (bgImg) {
      drawCoverImage(ctx, bgImg, photoX, 0, photoW, height);
      const edgeGrad = ctx.createLinearGradient(photoX, 0, photoX + 110, 0);
      edgeGrad.addColorStop(0, accent);
      edgeGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = edgeGrad;
      ctx.fillRect(photoX, 0, 110, height);
    }

    const padX = 52;
    drawBrandLogoBadge(ctx, padX, 40, 0.92, accent);

    // Badge
    const badgeTxt = (options.badgeText || 'NHÂN TRÍ LONG XUYÊN').toUpperCase().slice(0, 38);
    ctx.font = '800 16px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
    const badgeW = Math.min(540, ctx.measureText(badgeTxt).width + 34);
    drawRoundedRect(ctx, padX, 124, badgeW, 38, 19);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(252, 211, 77, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeTxt, padX + 17, 143);

    // Headline
    ctx.font = '800 40px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'top';
    const headlineLines = wrapTextLines(ctx, options.headline, 600, 3);
    headlineLines.forEach((ln, i) => {
      ctx.fillText(ln, padX, 184 + i * 50);
    });

    // Subtitle
    const subTop = 184 + headlineLines.length * 50 + 14;
    if (options.subtitle) {
      ctx.font = '500 20px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
      const subLines = wrapTextLines(ctx, options.subtitle, 590, 2);
      subLines.forEach((ln, i) => ctx.fillText(ln, padX, subTop + i * 28));
    }

    // Footer bar across bottom
    const footerH = 112;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.fillRect(0, height - footerH, width, footerH);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.75)';
    ctx.fillRect(0, height - footerH, width, 3);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '700 20px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(options.personaLabel || 'Trung Tâm Nhân Trí Long Xuyên', padX, height - footerH + 18);

    ctx.font = '500 16px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(addressText, padX, height - footerH + 49);

    ctx.font = '700 17px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
    ctx.fillStyle = '#fcd34d';
    ctx.fillText(hotlineText, padX, height - footerH + 76);

    if (qrImg) {
      const qrSize = 90;
      const qrX = width - padX - qrSize;
      const qrY = height - footerH + 11;
      drawRoundedRect(ctx, qrX - 6, qrY - 6, qrSize + 12, qrSize + 12, 12);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
    }
  } else {
    // 1:1 (1080x1080) or 4:5 (1080x1350) editorial poster
    if (bgImg) {
      drawCoverImage(ctx, bgImg, 0, 0, width, height);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, width, height);
    }

    // Rich vertical gradient overlay for ultra-crisp legibility
    const scrim = ctx.createLinearGradient(0, 0, 0, height);
    scrim.addColorStop(0, 'rgba(15, 23, 42, 0.78)');
    scrim.addColorStop(0.32, 'rgba(15, 23, 42, 0.25)');
    scrim.addColorStop(0.58, 'rgba(15, 23, 42, 0.82)');
    scrim.addColorStop(1, 'rgba(15, 23, 42, 0.98)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, height);

    const padX = 64;
    drawBrandLogoBadge(ctx, padX, 52, 1.05, accent);

    // Subtle accent top-right pill
    const badgeTxt = (options.badgeText || 'NHÂN TRÍ LONG XUYÊN').toUpperCase().slice(0, 32);
    ctx.font = '800 20px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
    const badgeW = Math.min(width - padX * 2, ctx.measureText(badgeTxt).width + 44);
    const contentStartY = options.ratio === '4:5' ? 660 : 490;

    drawRoundedRect(ctx, padX, contentStartY, badgeW, 48, 24);
    ctx.fillStyle = '#f59e0b';
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeTxt, padX + 22, contentStartY + 24);

    // Headline
    const headlineSize = options.ratio === '4:5' ? 56 : 50;
    const headlineLineH = options.ratio === '4:5' ? 70 : 62;
    ctx.font = `800 ${headlineSize}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'top';
    const headlineLines = wrapTextLines(ctx, options.headline, width - padX * 2, 3);
    const headlineY = contentStartY + 68;
    headlineLines.forEach((ln, i) => {
      ctx.fillText(ln, padX, headlineY + i * headlineLineH);
    });

    // Subtitle
    const subY = headlineY + headlineLines.length * headlineLineH + 20;
    if (options.subtitle) {
      ctx.font = '500 26px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.94)';
      const subLines = wrapTextLines(ctx, options.subtitle, width - padX * 2, 3);
      subLines.forEach((ln, i) => {
        ctx.fillText(ln, padX, subY + i * 36);
      });
    }

    // Bottom Brand Strip + QR Code
    const footerH = 176;
    const footerY = height - footerH;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, footerY, width, footerH);

    const accentBar = ctx.createLinearGradient(0, footerY, width, footerY);
    accentBar.addColorStop(0, '#f59e0b');
    accentBar.addColorStop(0.5, accent);
    accentBar.addColorStop(1, '#38bdf8');
    ctx.fillStyle = accentBar;
    ctx.fillRect(0, footerY, width, 6);

    const textMaxW = qrImg ? width - padX * 2 - 160 : width - padX * 2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    ctx.font = '800 26px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    const personaLine = wrapTextLines(
      ctx,
      options.personaLabel || 'Trung Tâm Nhân Trí Long Xuyên',
      textMaxW,
      1,
    )[0];
    ctx.fillText(personaLine || 'Trung Tâm Nhân Trí Long Xuyên', padX, footerY + 26);

    ctx.font = '500 20px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    const addrLine = wrapTextLines(ctx, addressText, textMaxW, 1)[0];
    ctx.fillText(addrLine || addressText, padX, footerY + 68);

    ctx.font = '700 22px "Plus Jakarta Sans", Inter, system-ui, sans-serif';
    ctx.fillStyle = '#fcd34d';
    ctx.fillText(hotlineText, padX, footerY + 106);

    if (qrImg) {
      const qrSize = 124;
      const qrX = width - padX - qrSize;
      const qrY = footerY + 26;
      drawRoundedRect(ctx, qrX - 8, qrY - 8, qrSize + 16, qrSize + 16, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
    }
  }

  let dataUrl = canvas.toDataURL(format, format === 'image/webp' ? 0.9 : undefined);
  let resolvedMime: 'image/png' | 'image/webp' = format;
  if (format === 'image/webp' && !dataUrl.startsWith('data:image/webp')) {
    dataUrl = canvas.toDataURL('image/png');
    resolvedMime = 'image/png';
  }
  const base64Body = dataUrl.split(',')[1] || '';
  const sizeBytes = Math.round((base64Body.length * 3) / 4);

  return {
    dataUrl,
    width,
    height,
    mimeType: resolvedMime,
    sizeBytes,
  };
}

export function triggerSocialCardDownload(dataUrl: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
