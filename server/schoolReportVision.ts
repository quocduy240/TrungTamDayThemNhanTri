import {
  normalizeQualitativeMark,
  normalizeSubjectCode,
  parseVnScore,
  SCHOOL_SUBJECT_CATALOG,
  type ExtractedSchoolReportPayload,
} from '../src/lib/schoolGradebookEngine.ts';
import { parseGeminiJsonSafely, validateAiMediaPayload } from './gemini.ts';

const SCHOOL_REPORT_SYSTEM_INSTRUCTION = `Bạn là chuyên gia trích xuất dữ liệu Học bạ / Bảng điểm học sinh Việt Nam chuẩn Thông tư 22/2021/TT-BGDĐT từ ảnh chụp màn hình ứng dụng điểm trường (vnEdu, SMAS, eNetViet, LMS trường học).
Hãy đọc chính xác tên học sinh, lớp trường, học kỳ và từng môn học theo 2 bảng:
1. Bảng 1 (numeric_subjects — 8 môn điểm số):
   TOAN (Toán học), VAN (Ngữ văn), ANH (Ngoại ngữ / Tiếng Anh), KHTN (Khoa học tự nhiên), SU_DIA (Lịch sử và Địa lí), TIN (Tin học), CONG_NGHE (Công nghệ), GDCD (GDCD).
   - Mọi điểm dùng số thập phân dấu chấm (0.0 đến 10.0), chuyển dấu phẩy thành dấu chấm.
   - ĐGTX là mảng điểm thường xuyên từ trái sang phải.
   - GK là điểm Giữa kỳ (null nếu trống).
   - CK là điểm Cuối kỳ (null nếu trống).
   - TBM là Trung bình môn nếu có trên ảnh (null nếu trống).
2. Bảng 2 (qualitative_subjects — 4 môn đánh giá bằng nhận xét):
   GDTC (Giáo dục thể chất), NGHE_THUAT (Nghệ thuật), DIA_PHUONG (Nội dung giáo dục của địa phương), TRAI_NGHIEM (Hoạt động trải nghiệm, hướng nghiệp).
   - Chỉ trả về "Đ" hoặc "CĐ" (hoặc null nếu ô trống).
3. Không bịa thêm điểm số nếu ô trống hoặc ảnh bị mờ; đặt confidence_overall thấp (< 0.80) nếu ảnh mờ, cắt xén hoặc khó đọc số.`;

function buildSchoolReportResponseSchema() {
  return {
    type: 'OBJECT',
    properties: {
      detected_student_name: {
        type: 'STRING',
        description: 'Họ và tên học sinh đọc được trên ảnh (hoặc chuỗi rỗng nếu không thấy).',
      },
      detected_class: {
        type: 'STRING',
        description: 'Lớp học tại trường, ví dụ 6A10, 9A5 (hoặc chuỗi rỗng).',
      },
      detected_semester: {
        type: 'STRING',
        description: 'HK1 hoặc HK2.',
      },
      confidence_overall: {
        type: 'NUMBER',
        description: 'Độ tin cậy tổng thể từ 0.0 đến 1.0 khi đọc ảnh.',
      },
      numeric_subjects: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            subject_code: { type: 'STRING' },
            dgtx: { type: 'ARRAY', items: { type: 'NUMBER' } },
            gk: { type: 'NUMBER', nullable: true },
            ck: { type: 'NUMBER', nullable: true },
            tbm: { type: 'NUMBER', nullable: true },
            confidence: { type: 'NUMBER' },
          },
          required: ['subject_code', 'dgtx'],
        },
      },
      qualitative_subjects: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            subject_code: { type: 'STRING' },
            dgtx: { type: 'ARRAY', items: { type: 'STRING' } },
            gk: { type: 'STRING', nullable: true },
            ck: { type: 'STRING', nullable: true },
            tbm: { type: 'STRING', nullable: true },
          },
          required: ['subject_code', 'dgtx'],
        },
      },
    },
    required: ['confidence_overall', 'numeric_subjects', 'qualitative_subjects'],
  };
}

export interface VisionExtractResult {
  ok: true;
  extracted: ExtractedSchoolReportPayload;
  provider: 'GEMINI_VISION' | 'STRUCTURED_TEXT';
}

export interface VisionExtractFailure {
  ok: false;
  reason: 'VISION_UNAVAILABLE' | 'INVALID_IMAGE' | 'UPSTREAM_ERROR';
  error: string;
}

/**
 * Parses explicitly pasted/OCR gradebook text lines deterministically (optional offline mode).
 * Example line: "Toán học | 8 6 7.5 | 6.0 | 8.5" or "Ngoại ngữ: 5,0 4,5 | GK 4.5"
 */
export function parseSchoolReportTextDeterministic(rawText: string): ExtractedSchoolReportPayload | null {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 2);
  if (lines.length === 0) return null;

  let detectedName = '';
  let detectedClass = '';
  let detectedSemester: 'HK1' | 'HK2' = 'HK1';
  const numericSubjects: ExtractedSchoolReportPayload['numeric_subjects'] = [];
  const qualitativeSubjects: ExtractedSchoolReportPayload['qualitative_subjects'] = [];

  for (const line of lines) {
    const nameMatch = line.match(/(?:họ\s*(?:và\s*)?tên|học\s*sinh)\s*[:\-]\s*(.+)/i);
    if (nameMatch && !detectedName) {
      detectedName = nameMatch[1].trim();
      continue;
    }
    const clsMatch = line.match(/lớp\s*[:\-]?\s*(\d{1,2}[a-zA-Z]\d*)/i);
    if (clsMatch && !detectedClass) {
      detectedClass = clsMatch[1].toUpperCase();
    }
    if (/học\s*kỳ\s*2|\bhk\s*2\b|\bhk\s*ii\b/i.test(line)) {
      detectedSemester = 'HK2';
    }

    const parts = line.includes('|')
      ? line.split('|').map((p) => p.trim())
      : line.includes('\t')
        ? line.split('\t').map((p) => p.trim())
        : line.split(':').map((p) => p.trim());

    if (parts.length < 2) continue;
    const code = normalizeSubjectCode(parts[0]);
    if (!code) continue;
    const spec = SCHOOL_SUBJECT_CATALOG.find((s) => s.code === code);
    if (!spec) continue;

    if (spec.evalType === 'QUALITATIVE') {
      const dgtxTokens = (parts[1] || '')
        .split(/[\s,;]+/)
        .map(normalizeQualitativeMark)
        .filter((m): m is 'Đ' | 'CĐ' => m !== null);
      const gk = normalizeQualitativeMark(parts[2] ?? null);
      const ck = normalizeQualitativeMark(parts[3] ?? null);
      const tbm = normalizeQualitativeMark(parts[4] ?? null);
      if (dgtxTokens.length > 0 || gk || ck) {
        qualitativeSubjects.push({ subject_code: code, dgtx: dgtxTokens, gk, ck, tbm });
      }
    } else {
      const dgtxNums = (parts[1] || '')
        .split(/[\s;]+/)
        .map(parseVnScore)
        .filter((n): n is number => n !== null);
      const gk = parseVnScore(parts[2] ?? null);
      const ck = parseVnScore(parts[3] ?? null);
      const tbm = parseVnScore(parts[4] ?? null);
      if (dgtxNums.length > 0 || gk !== null || ck !== null) {
        numericSubjects.push({
          subject_code: code,
          dgtx: dgtxNums,
          gk,
          ck,
          tbm,
          confidence: 0.96,
        });
      }
    }
  }

  if (numericSubjects.length === 0 && qualitativeSubjects.length === 0) return null;
  return {
    detected_student_name: detectedName || null,
    detected_class: detectedClass || null,
    detected_semester: detectedSemester,
    confidence_overall: 0.95,
    numeric_subjects: numericSubjects,
    qualitative_subjects: qualitativeSubjects,
  };
}

/**
 * Extracts Circular 22 school gradebook JSON from an uploaded smartphone screenshot
 * using lightweight native fetch() against Gemini Vision REST API (zero heavy SDK in Cloudflare Worker).
 */
export async function extractSchoolReportWithGeminiVision(params: {
  imageBase64?: string;
  mimeType?: string;
  ocrText?: string;
  apiKey?: string;
}): Promise<VisionExtractResult | VisionExtractFailure> {
  // Optional explicit text extraction path (e.g., structured copy-paste or automated tests)
  if (params.ocrText && params.ocrText.trim().length > 0) {
    const parsedText = parseSchoolReportTextDeterministic(params.ocrText);
    if (parsedText) {
      return {
        ok: true,
        extracted: parsedText,
        provider: 'STRUCTURED_TEXT',
      };
    }
  }

  if (!params.imageBase64) {
    return {
      ok: false,
      reason: 'INVALID_IMAGE',
      error: 'Vui lòng chọn ảnh chụp bảng điểm từ ứng dụng trường học.',
    };
  }

  let validated: { data: string; mimeType: string };
  try {
    validated = validateAiMediaPayload(params.imageBase64, params.mimeType || 'image/jpeg');
  } catch (err) {
    return {
      ok: false,
      reason: 'INVALID_IMAGE',
      error: err instanceof Error ? err.message : 'Định dạng ảnh bảng điểm không hợp lệ.',
    };
  }

  const resolvedApiKey = String(params.apiKey || '').trim();
  if (!resolvedApiKey) {
    return {
      ok: false,
      reason: 'VISION_UNAVAILABLE',
      error:
        'Chưa cấu hình khóa Gemini Vision trên máy chủ (Settings > Secrets). Ảnh bảng điểm đã được lưu vào hàng đợi chờ Giáo viên đối soát thủ công.',
    };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20_000);
    let apiRes: Response;
    try {
      apiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=${encodeURIComponent(resolvedApiKey)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: SCHOOL_REPORT_SYSTEM_INSTRUCTION }],
            },
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    inlineData: {
                      mimeType: validated.mimeType,
                      data: validated.data,
                    },
                  },
                  {
                    text: 'Trích xuất toàn bộ bảng điểm học sinh từ ảnh chụp app kết quả học tập này thành JSON đúng schema (8 môn điểm số + 4 môn Đ/CĐ).',
                  },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              responseSchema: buildSchoolReportResponseSchema(),
            },
          }),
          signal: controller.signal,
        },
      );
    } finally {
      clearTimeout(timeoutId);
    }

    if (!apiRes.ok) {
      return {
        ok: false,
        reason: 'UPSTREAM_ERROR',
        error: `Dịch vụ đọc ảnh trả về mã lỗi HTTP ${apiRes.status}. Ảnh đã được lưu an toàn để Giáo viên đối soát.`,
      };
    }

    const payload = (await apiRes.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = (payload?.candidates?.[0]?.content?.parts?.[0]?.text ?? '').trim();
    const parsed = parseGeminiJsonSafely<ExtractedSchoolReportPayload | null>(rawText, null);
    if (!parsed || typeof parsed !== 'object') {
      return {
        ok: false,
        reason: 'UPSTREAM_ERROR',
        error:
          'Không đọc được cấu trúc bảng điểm từ ảnh. Ảnh đã được đưa vào hàng đợi để Giáo viên đối soát trực tiếp.',
      };
    }

    return {
      ok: true,
      extracted: {
        detected_student_name: parsed.detected_student_name ?? null,
        detected_class: parsed.detected_class ?? null,
        detected_semester: parsed.detected_semester ?? null,
        confidence_overall:
          typeof parsed.confidence_overall === 'number' && Number.isFinite(parsed.confidence_overall)
            ? Math.max(0, Math.min(1, parsed.confidence_overall))
            : 0.75,
        numeric_subjects: Array.isArray(parsed.numeric_subjects) ? parsed.numeric_subjects : [],
        qualitative_subjects: Array.isArray(parsed.qualitative_subjects)
          ? parsed.qualitative_subjects
          : [],
      },
      provider: 'GEMINI_VISION',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Lỗi kết nối dịch vụ Gemini Vision.';
    return {
      ok: false,
      reason: 'UPSTREAM_ERROR',
      error: `Chưa thể tự động đọc ảnh bảng điểm (${msg.slice(0, 140)}). Ảnh đã được lưu an toàn để Giáo viên đối soát.`,
    };
  }
}
