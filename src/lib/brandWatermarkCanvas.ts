export interface BrandWatermarkOptions {
  /** Max output width in pixels (Phase 5 standard: 1200 -> 1200x675 16:9) */
  maxWidth?: number;
  /** Initial WebP quality 0..1 (default 0.82, auto-stepped down to meet targetMaxBytes) */
  quality?: number;
  /** Target max WebP payload in bytes (Phase 5 standard: 85 KB) */
  targetMaxBytes?: number;
  /** Draw ultra-subtle diagonal center watermark (opacity 0.08) */
  includeCenterWatermark?: boolean;
  /** Bake navy Safe Bottom Bar (#0F2942, 48px, opacity 0.90) directly into exported pixels */
  includeSafeBottomBar?: boolean;
  /** Top-left article code badge (e.g. A-01..F-10) */
  badgeCode?: string;
}

export interface ProcessedBrandImageResult {
  dataUrl: string;
  mimeType: 'image/webp' | 'image/jpeg';
  width: number;
  height: number;
  sizeBytes: number;
  finalQuality: number;
  overBudgetWarning: boolean;
}

export const PHASE5_DEFAULT_WIDTH = 1200;
export const PHASE5_DEFAULT_HEIGHT = 675;
export const PHASE5_TARGET_MAX_BYTES = 85 * 1024;
export const PHASE5_WARNING_BYTES = 110 * 1024;

function estimateBase64Bytes(dataUrl: string): number {
  const base64Part = dataUrl.split(',')[1] || '';
  return Math.round((base64Part.length * 3) / 4);
}

/**
 * Deterministically crops any image to crisp 16:9 (`1200×675` by default),
 * bakes the Phase 5 Nhân Trí watermark standard via HTML5 Canvas API:
 * - Safe bottom bar `#0F2942` (48px at 1200x675, opacity 0.90): `NHÂN TRÍ · daythemnhantri.com · 0383.88.45.75`
 * - Top-left article code badge (`A-01..F-10`)
 * - Subtle diagonal center watermark (`opacity 0.08`)
 * And adaptively steps WebP quality (`0.82 -> 0.72 -> 0.56`) until `sizeBytes <= 85 KB`.
 */
export async function processAndWatermarkBrandImage(
  file: File,
  options: BrandWatermarkOptions = {},
): Promise<ProcessedBrandImageResult> {
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('Tệp ảnh vượt quá 20 MB. Vui lòng chọn ảnh nhẹ hơn.');
  }

  const outW = Math.min(1600, Math.max(640, Math.round(options.maxWidth || PHASE5_DEFAULT_WIDTH)));
  const targetRatio = 16 / 9;
  const outH = Math.round(outW / targetRatio);
  const startQuality = Math.min(0.92, Math.max(0.55, options.quality ?? 0.82));
  const targetMaxBytes = Math.max(35 * 1024, Math.round(options.targetMaxBytes ?? PHASE5_TARGET_MAX_BYTES));
  const includeCenterWatermark = options.includeCenterWatermark !== false;
  const includeSafeBottomBar = options.includeSafeBottomBar !== false;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không thể đọc tệp ảnh. Vui lòng chọn JPG, PNG hoặc WebP.'));
      el.src = objectUrl;
    });

    const srcW = Math.max(1, img.naturalWidth || img.width);
    const srcH = Math.max(1, img.naturalHeight || img.height);
    const srcRatio = srcW / srcH;

    // Center-crop source rectangle to exact 16:9 without distortion
    let sx = 0;
    let sy = 0;
    let sw = srcW;
    let sh = srcH;
    if (srcRatio > targetRatio) {
      sw = Math.round(srcH * targetRatio);
      sx = Math.round((srcW - sw) / 2);
    } else if (srcRatio < targetRatio) {
      sh = Math.round(srcW / targetRatio);
      sy = Math.round((srcH - sh) / 2);
    }

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ HTML5 Canvas để đóng dấu thương hiệu.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

    // Subtle diagonal center anti-copy watermark (opacity 0.08 per Phase 5 standard)
    if (includeCenterWatermark) {
      ctx.save();
      ctx.translate(outW / 2, outH / 2);
      ctx.rotate((-16 * Math.PI) / 180);
      ctx.font = `800 ${Math.round(outW * 0.036)}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(15, 41, 66, 0.09)';
      ctx.fillText('NHÂN TRÍ · daythemnhantri.com', 2, 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillText('NHÂN TRÍ · daythemnhantri.com', 0, 0);
      ctx.restore();
    }

    // Top-left badge: NHÂN TRÍ · A-01..F-10
    if (options.badgeCode) {
      ctx.save();
      const badgeLabel = `NHÂN TRÍ · ${options.badgeCode.trim().toUpperCase()}`;
      const fontSize = Math.round(outW * 0.0155);
      ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
      const metrics = ctx.measureText(badgeLabel);
      const padX = Math.round(fontSize * 0.72);
      const padY = Math.round(fontSize * 0.44);
      const boxW = Math.round(metrics.width + padX * 2);
      const boxH = Math.round(fontSize + padY * 2);
      const margin = Math.round(outW * 0.02);
      const r = Math.round(fontSize * 0.35);

      ctx.beginPath();
      ctx.moveTo(margin + r, margin);
      ctx.lineTo(margin + boxW - r, margin);
      ctx.quadraticCurveTo(margin + boxW, margin, margin + boxW, margin + r);
      ctx.lineTo(margin + boxW, margin + boxH - r);
      ctx.quadraticCurveTo(margin + boxW, margin + boxH, margin + boxW - r, margin + boxH);
      ctx.lineTo(margin + r, margin + boxH);
      ctx.quadraticCurveTo(margin, margin + boxH, margin, margin + boxH - r);
      ctx.lineTo(margin, margin + r);
      ctx.quadraticCurveTo(margin, margin, margin + r, margin);
      ctx.closePath();

      ctx.fillStyle = 'rgba(15, 41, 66, 0.90)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#FEF3C7';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeLabel, margin + padX, margin + boxH / 2 + 1);
      ctx.restore();
    }

    // Safe Bottom Bar (#0F2942, 48px at 1200x675, opacity 0.90)
    const barHeight = includeSafeBottomBar ? Math.round((48 / PHASE5_DEFAULT_HEIGHT) * outH) : 0;
    if (includeSafeBottomBar && barHeight > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 41, 66, 0.90)';
      ctx.fillRect(0, outH - barHeight, outW, barHeight);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
      ctx.fillRect(0, outH - barHeight, outW, Math.max(1, Math.round(outH * 0.0025)));

      const padX = Math.round(outW * 0.026);
      const barY = outH - barHeight / 2 + 1;
      ctx.font = `800 ${Math.round(outW * 0.015)}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('NHÂN TRÍ · daythemnhantri.com · 0383.88.45.75', padX, barY);

      ctx.font = `700 ${Math.round(outW * 0.0125)}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#FDE68A';
      ctx.fillText('CS1: 35 Lý Thường Kiệt · CS2: 80B Lê Lợi, Long Xuyên', outW - padX, barY);
      ctx.restore();
    }

    // Adaptive WebP compression loop to stay <= 85 KB (quality 0.82 -> 0.56)
    const qualitySteps = [
      startQuality,
      Math.min(startQuality, 0.78),
      Math.min(startQuality, 0.75),
      Math.min(startQuality, 0.72),
      0.66,
      0.6,
      0.54,
    ].filter((q, idx, arr) => arr.indexOf(q) === idx);

    let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';
    let finalQuality = qualitySteps[0];
    let dataUrl = canvas.toDataURL('image/webp', finalQuality);
    if (!dataUrl.startsWith('data:image/webp')) {
      mimeType = 'image/jpeg';
      dataUrl = canvas.toDataURL('image/jpeg', finalQuality);
    }
    let sizeBytes = estimateBase64Bytes(dataUrl);

    for (let i = 1; i < qualitySteps.length && sizeBytes > targetMaxBytes; i += 1) {
      const q = qualitySteps[i];
      const nextUrl = canvas.toDataURL(mimeType, q);
      const nextBytes = estimateBase64Bytes(nextUrl);
      dataUrl = nextUrl;
      sizeBytes = nextBytes;
      finalQuality = q;
    }

    return {
      dataUrl,
      mimeType,
      width: outW,
      height: outH,
      sizeBytes,
      finalQuality,
      overBudgetWarning: sizeBytes > PHASE5_WARNING_BYTES,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
