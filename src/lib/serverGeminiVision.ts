// 100% Deterministic Document Validation & Extraction Types (Zero-LLM · Offline-Safe)
// Shared cleanly across Express Server and Cloudflare Worker without any AI SDK dependencies.
import type { VisionAnalysisMode } from '../types.ts';
import { parseDeterministicDocumentText } from './deterministicCore.ts';

const ALLOWED_VISION_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_BASE64_CHARS = 5_000_000; // ~3.7 MB decoded max per image
const MAX_IMAGES = 4;

export interface VisionImageInput {
  base64Data: string;
  mimeType: string;
}

export interface VisionScoreExtraction {
  score: number | null;
  maxScore: number;
  subject: string;
  examType: '15_PHUT' | '1_TIET' | 'GIUA_KY' | 'CUOI_KY' | 'KIEM_TRA_KHAC';
  examDate: string;
  studentNameHint: string;
  teacherComment: string;
  weakTopics: string[];
  confidence: number;
  verificationHint: string;
}

export interface VisionExamQuestionExtraction {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface VisionExamDigitizeExtraction {
  title: string;
  subject: string;
  grade: number;
  durationMinutes: number;
  questions: VisionExamQuestionExtraction[];
  confidence: number;
}

export interface VisionTimetableEntryExtraction {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  subject: string;
  kind: 'CLASS' | 'EXAM';
  examDate: string;
  room: string;
  note: string;
}

export interface VisionTimetableExtraction {
  schoolNameHint: string;
  entries: VisionTimetableEntryExtraction[];
  confidence: number;
}

export function extractBase64AndMime(dataUrlOrBase64: string, fallbackMime = 'image/jpeg'): VisionImageInput {
  const raw = String(dataUrlOrBase64 || '').trim();
  const dataUrlMatch = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
  const mimeType = (dataUrlMatch ? dataUrlMatch[1] : fallbackMime).toLowerCase();
  const base64Data = (dataUrlMatch ? dataUrlMatch[2] : raw).replace(/\s+/g, '');

  if (!ALLOWED_VISION_MIMES.has(mimeType)) {
    throw new Error('Định dạng ảnh không được hỗ trợ. Vui lòng dùng JPG, PNG hoặc WebP.');
  }
  if (!base64Data || base64Data.length < 32) {
    throw new Error('Dữ liệu ảnh trống hoặc không hợp lệ.');
  }
  if (base64Data.length > MAX_BASE64_CHARS) {
    throw new Error('Ảnh vượt quá dung lượng cho phép (tối đa 3.5 MB/ảnh sau nén).');
  }
  return {
    mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
    base64Data,
  };
}

/**
 * Deterministic replacement for legacy vision analysis callers.
 * Never invokes external LLMs or requires GEMINI_API_KEY.
 */
export async function analyzeDocumentWithGeminiVision(params: {
  apiKey?: string;
  mode: VisionAnalysisMode;
  images: VisionImageInput[];
  contextHint?: string;
  ocrText?: string;
}): Promise<{
  mode: VisionAnalysisMode;
  model: string;
  result: VisionScoreExtraction | VisionExamDigitizeExtraction | VisionTimetableExtraction;
}> {
  if (Array.isArray(params.images) && params.images.length > MAX_IMAGES) {
    throw new Error(`Chỉ hỗ trợ tối đa ${MAX_IMAGES} ảnh trong một lần quét.`);
  }
  const analyzed = parseDeterministicDocumentText(params.mode, String(params.ocrText || ''), {
    expectedStudentName: params.contextHint,
  });
  return {
    mode: params.mode,
    model: 'deterministic-rule-engine-v2',
    result: analyzed.result,
  };
}
