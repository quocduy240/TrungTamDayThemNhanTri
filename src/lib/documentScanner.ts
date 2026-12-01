import type { ScoreExamType } from '../types';

export interface ScannedDocumentResult {
  dataUrl: string;
  mimeType: string;
  originalKB: number;
  compressedKB: number;
  width: number;
  height: number;
  isMonochrome: boolean;
  imageHash: string;
}

const ALLOWED_SCAN_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
const MAX_RAW_SCAN_BYTES = 20 * 1024 * 1024; // 20 MB

/**
 * Computes a short hex SHA-256 fingerprint of the compressed document payload
 * for server-side duplicate exam-paper upload detection.
 */
async function computePayloadHash(input: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoded = new TextEncoder().encode(input);
      const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(hashBuffer))
        .slice(0, 12)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below
  }
  let h = 2166136261;
  for (let i = 0; i < input.length; i += Math.max(1, Math.floor(input.length / 2048))) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Smartphone Document OCR Pre-Processor:
 * Converts photographed exam papers or score sheets into lightweight, high-contrast
 * black-and-white / monochrome grayscale JPEG images that keep handwritten scores,
 * red-ink teacher marks, and Vietnamese diacritics razor-sharp for Gemini Vision OCR
 * while shrinking multi-megabyte phone photos to ~50–120 KB.
 */
export async function scanExamDocumentPhoto(
  file: File,
  opts: {
    maxDim?: number;
    quality?: number;
    mode?: 'BW_OCR' | 'GRAYSCALE_OCR';
  } = {},
): Promise<ScannedDocumentResult> {
  const maxDim = opts.maxDim ?? 1550;
  const quality = opts.quality ?? 0.68;
  const mode = opts.mode ?? 'BW_OCR';

  const normalizedType = (file.type || '').toLowerCase();
  if (normalizedType && !ALLOWED_SCAN_TYPES.has(normalizedType)) {
    throw new Error('Chỉ hỗ trợ ảnh chụp JPG, PNG hoặc WebP.');
  }
  if (file.size > MAX_RAW_SCAN_BYTES) {
    throw new Error('Dung lượng ảnh gốc vượt quá 20 MB. Vui lòng chụp lại ở độ phân giải thường.');
  }

  const originalKB = Math.max(1, Math.round(file.size / 1024));
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không thể giải mã ảnh chụp bài kiểm tra.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ xử lý ảnh Canvas.');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;

    // Step 1: Compute paper luminance percentile (white-point & ink-point) to handle uneven smartphone shadows
    const histogram = new Uint32Array(256);
    for (let i = 0; i < data.length; i += 4) {
      // Weighted luminance emphasizing red/blue pen ink so teacher red-pen grades stay dark & crisp
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Boost ink contrast when red/blue channel deviates strongly from neutral gray
      const chromaBoost = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
      const rawLum = 0.25 * r + 0.58 * g + 0.17 * b - chromaBoost * 0.28;
      const lum = Math.max(0, Math.min(255, Math.round(rawLum)));
      histogram[lum]++;
    }

    const totalPixels = width * height;
    let cum = 0;
    let blackPoint = 20;
    let whitePoint = 235;
    for (let v = 0; v < 256; v++) {
      cum += histogram[v];
      if (cum <= totalPixels * 0.03) blackPoint = v;
      if (cum <= totalPixels * 0.84) whitePoint = v;
    }
    const span = Math.max(40, whitePoint - blackPoint);

    // Step 2: Contrast-stretched B&W / High-Contrast OCR Grayscale (preserves faint pencil & red ink without crushing diacritics)
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const chromaBoost = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
      const rawLum = 0.25 * r + 0.58 * g + 0.17 * b - chromaBoost * 0.28;
      let norm = ((rawLum - blackPoint) / span) * 255;

      if (mode === 'BW_OCR') {
        // Soft-knee binarization: pushes paper cleanly to 255 white and ink cleanly dark while preserving anti-aliased strokes
        if (norm > 205) {
          norm = 255;
        } else if (norm < 92) {
          norm = Math.max(0, norm * 0.55);
        } else {
          // Steep S-curve across midtones so handwriting and Vietnamese tone marks remain crisp
          const t = (norm - 92) / (205 - 92);
          norm = 50 + Math.pow(t, 1.35) * 205;
        }
      }

      const finalVal = Math.max(0, Math.min(255, Math.round(norm)));
      data[i] = finalVal;
      data[i + 1] = finalVal;
      data[i + 2] = finalVal;
      data[i + 3] = 255;
    }

    ctx.putImageData(imageData, 0, 0);

    // JPEG grayscale encodes super compactly and is universally accepted by Gemini Vision & R2/local storage
    const mimeType = 'image/jpeg';
    const dataUrl = canvas.toDataURL(mimeType, quality);
    const compressedKB = Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));
    const imageHash = await computePayloadHash(dataUrl);

    return {
      dataUrl,
      mimeType,
      originalKB,
      compressedKB,
      width,
      height,
      isMonochrome: true,
      imageHash,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function slugifyArchiveSegment(input: string): string {
  const cleaned = String(input || 'khac')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'khac';
}

export function buildClientArchiveFolderPreview(
  studentCode: string,
  studentName: string,
  subject: string,
  examType: ScoreExamType,
  dateStr?: string,
): string {
  const stFolder = `${slugifyArchiveSegment(studentCode)}_${slugifyArchiveSegment(studentName)}`;
  const subFolder = slugifyArchiveSegment(subject);
  const typeFolder = slugifyArchiveSegment(examType);
  const day = (dateStr || new Date().toISOString().slice(0, 10)).replace(/[^0-9-]/g, '').slice(0, 10);
  return `students/${stFolder}/${subFolder}/${typeFolder}/${day}_scan.jpg`;
}
