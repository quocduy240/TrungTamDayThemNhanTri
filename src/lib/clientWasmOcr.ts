// ============================================================================
// CLIENT-SIDE WASM OCR ENGINE (ZERO-LLM · ZERO SERVER COST · LAZY-LOADED)
// Runs locally in the user's browser via Tesseract.js WASM with HTML5 Canvas
// preprocessing (Resize 1800px -> Grayscale -> Otsu adaptive thresholding)
// chained directly into the deterministic TT22 gradebook parser.
// ============================================================================
import {
  parseTt22GradebookOcrText,
  type Tt22DeterministicParseOutput,
} from './tt22OcrDeterministicParser.ts';

export interface WasmOcrProgress {
  status: string;
  progress: number; // 0..100
}

export interface WasmOcrResult {
  text: string;
  confidence: number; // 0..1
  durationMs: number;
  engine: 'CLIENT_WASM_OCR';
}

export interface WasmGradebookScanResult {
  ocr: WasmOcrResult;
  parsed: Tt22DeterministicParseOutput | null;
}

/**
 * Computes Otsu's optimal global threshold (0..255) from a 256-bin grayscale histogram
 * to cleanly separate printed/screen text from light table backgrounds.
 */
function computeOtsuThreshold(histogram: Uint32Array, totalPixels: number): number {
  if (totalPixels <= 0) return 155;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * histogram[i];

  let sumB = 0;
  let wB = 0;
  let maxVariance = -1;
  let threshold = 155;

  for (let t = 0; t < 256; t++) {
    wB += histogram[t];
    if (wB === 0) continue;
    const wF = totalPixels - wB;
    if (wF === 0) break;

    sumB += t * histogram[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const diff = mB - mF;
    const variance = wB * wF * diff * diff;
    if (variance > maxVariance) {
      maxVariance = variance;
      threshold = t;
    }
  }
  return Math.max(95, Math.min(215, threshold));
}

/**
 * Enhances mobile screenshot & photo readability for OCR:
 * 1) Resize up to 1800px width (upscaling small mobile crops slightly for crisp digits)
 * 2) Grayscale luminance extraction (preserving red <5.0 scores via red-aware weighting)
 * 3) Otsu adaptive contrast boost & soft binarization without destroying anti-aliased digits
 */
async function preprocessImageForOcr(dataUrl: string): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxWidth = 1800;
        const naturalMax = Math.max(img.width, img.height, 1);
        const scale =
          img.width > maxWidth
            ? maxWidth / img.width
            : naturalMax < 900
              ? Math.min(1.6, 1200 / naturalMax)
              : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);

        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        const pixelCount = w * h;
        const gray = new Uint8Array(pixelCount);
        const hist = new Uint32Array(256);

        for (let p = 0, i = 0; p < pixelCount; p++, i += 4) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          // Red-text boost: red scores (<5.0 on vnEdu) have high R, low G/B — darken them so Otsu keeps them sharp!
          const isRedScoreInk = r > 150 && r - g > 55 && r - b > 55;
          const lum = isRedScoreInk
            ? Math.round(Math.min(g, b) * 0.65)
            : Math.round(0.299 * r + 0.587 * g + 0.114 * b);
          const clamped = Math.max(0, Math.min(255, lum));
          gray[p] = clamped;
          hist[clamped] += 1;
        }

        const otsu = computeOtsuThreshold(hist, pixelCount);
        for (let p = 0, i = 0; p < pixelCount; p++, i += 4) {
          const v = gray[p];
          // Soft Otsu thresholding keeps clean black text on pure white background
          const enhanced =
            v < otsu - 24
              ? 0
              : v > otsu + 20
                ? 255
                : Math.max(0, Math.min(255, Math.round((v - otsu) * 3.2 + 128)));
          d[i] = enhanced;
          d[i + 1] = enhanced;
          d[i + 2] = enhanced;
          d[i + 3] = 255;
        }

        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function translateTesseractStatus(raw: string): string {
  const s = String(raw || '').toLowerCase();
  if (s.includes('loading tesseract')) return 'Đang nạp bộ quét OCR WASM...';
  if (s.includes('initializing tesseract')) return 'Đang khởi tạo lõi nhận dạng chữ...';
  if (s.includes('loading language')) return 'Đang tải từ điển Tiếng Việt...';
  if (s.includes('initializing api')) return 'Đang chuẩn bị vùng quét...';
  if (s.includes('recognizing text')) return 'Đang đọc chữ và số trên ảnh...';
  return 'Đang xử lý ảnh...';
}

/**
 * Runs deterministic client-side WASM OCR on an uploaded image Data URL.
 * Dynamically imports `tesseract.js` so initial page bundle stays tiny.
 */
export async function runClientWasmOcr(
  imageDataUrl: string,
  onProgress?: (info: WasmOcrProgress) => void,
): Promise<WasmOcrResult> {
  const started = Date.now();
  onProgress?.({ status: 'Đang tối ưu độ nét & lọc ngưỡng Otsu...', progress: 6 });
  const preparedDataUrl = await preprocessImageForOcr(imageDataUrl);

  onProgress?.({ status: 'Đang nạp bộ quét OCR WASM...', progress: 14 });
  const tesseract = await import('tesseract.js');
  const createWorker = tesseract.createWorker;

  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  try {
    try {
      worker = await createWorker('vie+eng', 1, {
        logger: (m: { status?: string; progress?: number }) => {
          const pct = Math.min(96, Math.max(16, Math.round((Number(m.progress) || 0) * 100)));
          onProgress?.({ status: translateTesseractStatus(m.status || ''), progress: pct });
        },
      });
    } catch {
      worker = await createWorker('eng', 1, {
        logger: (m: { status?: string; progress?: number }) => {
          const pct = Math.min(96, Math.max(16, Math.round((Number(m.progress) || 0) * 100)));
          onProgress?.({ status: translateTesseractStatus(m.status || ''), progress: pct });
        },
      });
    }

    const result = await worker.recognize(preparedDataUrl);
    const text = String(result?.data?.text || '').trim();
    const rawConf = Number(result?.data?.confidence || 0);
    const confidence = Math.max(0, Math.min(1, Number((rawConf / 100).toFixed(2))));

    onProgress?.({ status: 'Hoàn tất đọc ảnh trên trình duyệt!', progress: 100 });
    return {
      text,
      confidence,
      durationMs: Math.max(1, Date.now() - started),
      engine: 'CLIENT_WASM_OCR',
    };
  } finally {
    if (worker) {
      await worker.terminate().catch(() => null);
    }
  }
}

/**
 * End-to-end Zero-LLM gradebook scanner:
 * HTML5 Canvas preprocessing -> Client WASM OCR -> Deterministic TT22 table parser.
 */
export async function scanTt22GradebookWithWasmOcr(
  imageDataUrl: string,
  onProgress?: (info: WasmOcrProgress) => void,
): Promise<WasmGradebookScanResult> {
  const ocr = await runClientWasmOcr(imageDataUrl, onProgress);
  const parsed = parseTt22GradebookOcrText(ocr.text, {
    baseOcrConfidence: ocr.confidence,
  });
  return { ocr, parsed };
}

/**
 * Extracts tabular CSV text from an uploaded `.xlsx` / `.xls` / `.csv` File directly in browser
 * (100% deterministic, zero server round-trip needed for spreadsheet parsing).
 */
export async function readSpreadsheetFileToCsvText(file: File): Promise<string> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.txt') || lower.endsWith('.tsv')) {
    return await file.text();
  }
  const buffer = await file.arrayBuffer();
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) throw new Error('Tệp Excel không có trang tính hợp lệ.');
  const sheet = workbook.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_csv(sheet);
}
