// ============================================================================
// CLIENT-SIDE WASM OCR ENGINE (ZERO-LLM · ZERO SERVER COST · LAZY-LOADED)
// Runs locally in the user's browser via Tesseract.js WASM with high-contrast
// grayscale preprocessing to maximize Vietnamese text/digit accuracy.
// ============================================================================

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

/**
 * Enhances photo readability for OCR (grayscale + contrast boost) without altering
 * the original file uploaded as R2 proof.
 */
async function preprocessImageForOcr(dataUrl: string): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1600;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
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
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        // High-contrast luminance conversion improves Vietnamese diacritic & digit recognition
        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const contrasted = Math.max(0, Math.min(255, (lum - 128) * 1.38 + 128));
          d[i] = contrasted;
          d[i + 1] = contrasted;
          d[i + 2] = contrasted;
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
  onProgress?.({ status: 'Đang chuẩn hóa độ tương phản ảnh...', progress: 5 });
  const preparedDataUrl = await preprocessImageForOcr(imageDataUrl);

  onProgress?.({ status: 'Đang nạp bộ quét OCR WASM...', progress: 12 });
  const tesseract = await import('tesseract.js');
  const createWorker = tesseract.createWorker;

  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  try {
    // Load Vietnamese + English trained data cleanly in browser WASM
    try {
      worker = await createWorker('vie+eng', 1, {
        logger: (m: { status?: string; progress?: number }) => {
          const pct = Math.min(98, Math.max(15, Math.round((Number(m.progress) || 0) * 100)));
          onProgress?.({ status: translateTesseractStatus(m.status || ''), progress: pct });
        },
      });
    } catch {
      // Fallback to English numeric/latin model if Vietnamese pack fetch is offline
      worker = await createWorker('eng', 1, {
        logger: (m: { status?: string; progress?: number }) => {
          const pct = Math.min(98, Math.max(15, Math.round((Number(m.progress) || 0) * 100)));
          onProgress?.({ status: translateTesseractStatus(m.status || ''), progress: pct });
        },
      });
    }

    const result = await worker.recognize(preparedDataUrl);
    const text = String(result?.data?.text || '').trim();
    const rawConf = Number(result?.data?.confidence || 0);
    const confidence = Math.max(0, Math.min(1, Number((rawConf / 100).toFixed(2))));

    onProgress?.({ status: 'Hoàn tất đọc ảnh!', progress: 100 });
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
