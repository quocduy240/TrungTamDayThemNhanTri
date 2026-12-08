export interface BrandWatermarkOptions {
  /** Max output width in pixels (default 1600 -> 1600x900 16:9) */
  maxWidth?: number;
  /** Output WebP quality 0..1 (default 0.85) */
  quality?: number;
  /** Draw ultra-subtle diagonal center watermark (opacity 0.12) */
  includeCenterWatermark?: boolean;
  /** Bake navy Safe Bottom Bar (#0F2942) directly into exported pixels */
  includeSafeBottomBar?: boolean;
  /** Optional top-left code label (e.g. A-01 or BỘ A) */
  badgeCode?: string;
}

export interface ProcessedBrandImageResult {
  dataUrl: string;
  mimeType: 'image/webp' | 'image/jpeg';
  width: number;
  height: number;
  sizeBytes: number;
}

/**
 * Deterministically resizes any image to crisp 16:9 (up to 1600x900),
 * bakes the NHÂN TRÍ · daythemnhantri.com brand watermark via HTML5 Canvas API,
 * and encodes to WebP (85% quality) ready for Cloudflare R2 upload.
 */
export async function processAndWatermarkBrandImage(
  file: File,
  options: BrandWatermarkOptions = {},
): Promise<ProcessedBrandImageResult> {
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('Tệp ảnh vượt quá 20 MB. Vui lòng chọn ảnh nhẹ hơn.');
  }

  const maxWidth = Math.min(1600, Math.max(640, Math.round(options.maxWidth || 1600)));
  const quality = Math.min(0.95, Math.max(0.5, options.quality ?? 0.85));
  const includeCenterWatermark = options.includeCenterWatermark !== false;
  const includeSafeBottomBar = Boolean(options.includeSafeBottomBar);

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không thể đọc tệp ảnh. Vui lòng chọn JPG, PNG hoặc WebP.'));
      el.src = objectUrl;
    });

    const targetRatio = 16 / 9;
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

    const outW = Math.min(maxWidth, Math.max(800, sw));
    const outH = Math.round(outW / targetRatio);

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ HTML5 Canvas để đóng logo chìm.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

    // Optional ultra-subtle diagonal center watermark (opacity 0.12)
    if (includeCenterWatermark) {
      ctx.save();
      ctx.translate(outW / 2, outH / 2);
      ctx.rotate((-16 * Math.PI) / 180);
      ctx.font = `800 ${Math.round(outW * 0.036)}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(15, 41, 66, 0.14)';
      ctx.fillText('NHÂN TRÍ · daythemnhantri.com', 2, 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillText('NHÂN TRÍ · daythemnhantri.com', 0, 0);
      ctx.restore();
    }

    // Optional baked Safe Bottom Bar (#0F2942)
    const barHeight = includeSafeBottomBar ? Math.round(outH * 0.072) : 0;
    if (includeSafeBottomBar && barHeight > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 41, 66, 0.94)';
      ctx.fillRect(0, outH - barHeight, outW, barHeight);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(0, outH - barHeight, outW, Math.max(1, Math.round(outH * 0.002)));
      ctx.font = `700 ${Math.round(outW * 0.0155)}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      const padX = Math.round(outW * 0.024);
      const barY = outH - barHeight / 2;
      ctx.fillText(
        'daythemnhantri.com  ·  CS1: 35 Lý Thường Kiệt  ·  CS2: 80B Lê Lợi, Long Xuyên  ·  Zalo Cô Mẫn: 0383.88.45.75',
        padX,
        barY,
      );
      ctx.restore();
    }

    // Always bake crisp bottom-right translucent brand stamp (`NHÂN TRÍ · daythemnhantri.com`)
    {
      ctx.save();
      const stampText = options.badgeCode
        ? `NHÂN TRÍ · ${options.badgeCode} · daythemnhantri.com`
        : 'NHÂN TRÍ · daythemnhantri.com';
      const fontSize = Math.round(outW * 0.017);
      ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
      const metrics = ctx.measureText(stampText);
      const padX = Math.round(fontSize * 0.7);
      const padY = Math.round(fontSize * 0.42);
      const boxW = Math.round(metrics.width + padX * 2);
      const boxH = Math.round(fontSize + padY * 2);
      const margin = Math.round(outW * 0.02);
      const x = outW - boxW - margin;
      const y = outH - barHeight - boxH - margin;
      const radius = Math.round(fontSize * 0.35);

      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + boxW - radius, y);
      ctx.quadraticCurveTo(x + boxW, y, x + boxW, y + radius);
      ctx.lineTo(x + boxW, y + boxH - radius);
      ctx.quadraticCurveTo(x + boxW, y + boxH, x + boxW - radius, y + boxH);
      ctx.lineTo(x + radius, y + boxH);
      ctx.quadraticCurveTo(x, y + boxH, x, y + boxH - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.closePath();

      ctx.fillStyle = 'rgba(15, 41, 66, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(stampText, x + padX, y + boxH / 2 + 1);
      ctx.restore();
    }

    // Export WebP 85% (fallback to JPEG 86% only if WebP encoding unsupported)
    let dataUrl = canvas.toDataURL('image/webp', quality);
    let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      mimeType = 'image/jpeg';
    }

    const base64Part = dataUrl.split(',')[1] || '';
    const sizeBytes = Math.round((base64Part.length * 3) / 4);

    return {
      dataUrl,
      mimeType,
      width: outW,
      height: outH,
      sizeBytes,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
