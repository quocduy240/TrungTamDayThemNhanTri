export interface OptimizedImageResult {
  dataUrl: string;
  mimeType: string;
  originalKB: number;
  compressedKB: number;
  originalWidth: number;
  originalHeight: number;
  width: number;
  height: number;
  savedPercent: number;
  qualityUsed: number;
}

export type ImageAspectCropMode = 'ORIGINAL' | '16:9' | '4:3' | '1:1';

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
]);
const MAX_RAW_BYTES = 18 * 1024 * 1024; // 18 MB

function supportsWebpEncode(): boolean {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    return canvas.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
}

function estimateDataUrlBytes(dataUrl: string): number {
  const base64Part = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  return Math.ceil((base64Part.length * 3) / 4);
}

/**
 * 100% Pure-Code Progressive Multi-Step Canvas Downscaler.
 * Halves dimensions in stages before final draw to preserve crisp text, faces,
 * and classroom details without aliasing blur — zero external libraries.
 */
function progressiveDrawToCanvas(
  source: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  targetWidth: number,
  targetHeight: number,
): HTMLCanvasElement {
  let curW = Math.max(1, Math.round(sw));
  let curH = Math.max(1, Math.round(sh));

  let curCanvas = document.createElement('canvas');
  curCanvas.width = curW;
  curCanvas.height = curH;
  const firstCtx = curCanvas.getContext('2d');
  if (!firstCtx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý ảnh Canvas 2D.');
  }
  firstCtx.fillStyle = '#ffffff';
  firstCtx.fillRect(0, 0, curW, curH);
  firstCtx.imageSmoothingEnabled = true;
  firstCtx.imageSmoothingQuality = 'high';
  firstCtx.drawImage(source, sx, sy, sw, sh, 0, 0, curW, curH);

  // Step down by 50% per pass whenever source is more than 2x larger than target
  while (curW * 0.5 > targetWidth && curH * 0.5 > targetHeight) {
    const nextW = Math.max(targetWidth, Math.round(curW * 0.5));
    const nextH = Math.max(targetHeight, Math.round(curH * 0.5));
    const stepCanvas = document.createElement('canvas');
    stepCanvas.width = nextW;
    stepCanvas.height = nextH;
    const stepCtx = stepCanvas.getContext('2d');
    if (!stepCtx) break;
    stepCtx.imageSmoothingEnabled = true;
    stepCtx.imageSmoothingQuality = 'high';
    stepCtx.drawImage(curCanvas, 0, 0, curW, curH, 0, 0, nextW, nextH);
    curCanvas = stepCanvas;
    curW = nextW;
    curH = nextH;
  }

  if (curW === targetWidth && curH === targetHeight) {
    return curCanvas;
  }

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = targetWidth;
  finalCanvas.height = targetHeight;
  const finalCtx = finalCanvas.getContext('2d');
  if (!finalCtx) {
    throw new Error('Trình duyệt không hỗ trợ nén ảnh Canvas.');
  }
  finalCtx.fillStyle = '#ffffff';
  finalCtx.fillRect(0, 0, targetWidth, targetHeight);
  finalCtx.imageSmoothingEnabled = true;
  finalCtx.imageSmoothingQuality = 'high';
  finalCtx.drawImage(curCanvas, 0, 0, curW, curH, 0, 0, targetWidth, targetHeight);
  return finalCanvas;
}

function computeCropRect(
  naturalWidth: number,
  naturalHeight: number,
  cropMode: ImageAspectCropMode,
): { sx: number; sy: number; sw: number; sh: number } {
  if (cropMode === 'ORIGINAL') {
    return { sx: 0, sy: 0, sw: naturalWidth, sh: naturalHeight };
  }
  const targetRatio =
    cropMode === '16:9' ? 16 / 9 : cropMode === '4:3' ? 4 / 3 : 1;
  const srcRatio = naturalWidth / Math.max(1, naturalHeight);
  if (Math.abs(srcRatio - targetRatio) < 0.01) {
    return { sx: 0, sy: 0, sw: naturalWidth, sh: naturalHeight };
  }
  if (srcRatio > targetRatio) {
    // Source is wider than target -> center-crop horizontally
    const sw = Math.round(naturalHeight * targetRatio);
    const sx = Math.round((naturalWidth - sw) / 2);
    return { sx, sy: 0, sw, sh: naturalHeight };
  }
  // Source is taller than target -> center-crop vertically (slightly upper-biased for portraits/classrooms)
  const sh = Math.round(naturalWidth / targetRatio);
  const sy = Math.round((naturalHeight - sh) * 0.35);
  return { sx: 0, sy, sw: naturalWidth, sh };
}

/**
 * 100% Pure-Code Image Optimizer:
 * - Multi-step anti-aliased Canvas downscaling
 * - Optional smart aspect-ratio center-crop (16:9 / 4:3 / 1:1 / Original)
 * - Adaptive quality search to stay under `maxKB` while maximizing sharpness
 * - Automatic WebP encoding with JPEG fallback
 */
export async function optimizeActivityImageFile(
  file: File,
  opts: {
    maxWidth?: number;
    maxHeight?: number;
    quality?: number;
    minQuality?: number;
    maxKB?: number;
    cropMode?: ImageAspectCropMode;
  } = {},
): Promise<OptimizedImageResult> {
  const maxWidth = opts.maxWidth ?? 1280;
  const maxHeight = opts.maxHeight ?? 960;
  const initialQuality = Math.min(0.95, Math.max(0.4, opts.quality ?? 0.84));
  const minQuality = Math.min(initialQuality, Math.max(0.45, opts.minQuality ?? 0.58));
  const maxKB = opts.maxKB ?? 260;
  const cropMode = opts.cropMode ?? '16:9';

  const normalizedType = (file.type || '').toLowerCase();
  if (normalizedType && !ALLOWED_IMAGE_TYPES.has(normalizedType)) {
    throw new Error('Chỉ hỗ trợ ảnh định dạng JPG, PNG, WebP hoặc AVIF.');
  }
  if (file.size > MAX_RAW_BYTES) {
    throw new Error('Dung lượng ảnh gốc vượt quá 18 MB. Vui lòng chọn ảnh nhỏ hơn.');
  }

  const originalKB = Math.max(1, Math.round(file.size / 1024));
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không thể đọc tệp ảnh tải lên.'));
      el.src = objectUrl;
    });

    const originalWidth = Math.max(1, img.naturalWidth || 1);
    const originalHeight = Math.max(1, img.naturalHeight || 1);
    const { sx, sy, sw, sh } = computeCropRect(originalWidth, originalHeight, cropMode);

    const scale = Math.min(1, maxWidth / Math.max(1, sw), maxHeight / Math.max(1, sh));
    const width = Math.max(1, Math.round(sw * scale));
    const height = Math.max(1, Math.round(sh * scale));

    const canvas = progressiveDrawToCanvas(img, sx, sy, sw, sh, width, height);
    const outMime = supportsWebpEncode() ? 'image/webp' : 'image/jpeg';

    let qualityUsed = initialQuality;
    let dataUrl = canvas.toDataURL(outMime, qualityUsed);
    let compressedKB = Math.max(1, Math.round(estimateDataUrlBytes(dataUrl) / 1024));

    // Adaptive quality step-down loop until within target maxKB budget
    while (compressedKB > maxKB && qualityUsed > minQuality + 0.01) {
      qualityUsed = Math.max(minQuality, Number((qualityUsed - 0.07).toFixed(2)));
      dataUrl = canvas.toDataURL(outMime, qualityUsed);
      compressedKB = Math.max(1, Math.round(estimateDataUrlBytes(dataUrl) / 1024));
    }

    const savedPercent =
      originalKB > 0 ? Math.max(0, Math.round(((originalKB - compressedKB) / originalKB) * 100)) : 0;

    return {
      dataUrl,
      mimeType: outMime,
      originalKB,
      compressedKB,
      originalWidth,
      originalHeight,
      width,
      height,
      savedPercent,
      qualityUsed,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Backward-compatible wrapper used by Student Avatar, Vision OCR & existing modules.
 */
export async function compressImageFile(
  file: File,
  opts: { maxDim?: number; quality?: number; maxKB?: number } = {},
): Promise<OptimizedImageResult> {
  const maxDim = opts.maxDim ?? 1400;
  return optimizeActivityImageFile(file, {
    maxWidth: maxDim,
    maxHeight: maxDim,
    quality: opts.quality ?? 0.82,
    maxKB: opts.maxKB ?? 650,
    cropMode: 'ORIGINAL',
  });
}
