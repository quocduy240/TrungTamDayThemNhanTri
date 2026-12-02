// Server-side Multimodal Gemini Vision Intake Service (Express + Cloudflare Worker compatible)
// Uses @google/genai with gemini-4-hydrogen and strict structured JSON schemas.
import { GoogleGenAI, Type } from '@google/genai';
import type { VisionAnalysisMode } from '../types.ts';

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

export async function analyzeDocumentWithGeminiVision(params: {
  apiKey?: string;
  mode: VisionAnalysisMode;
  images: VisionImageInput[];
  contextHint?: string;
}): Promise<{
  mode: VisionAnalysisMode;
  model: string;
  result: VisionScoreExtraction | VisionExamDigitizeExtraction | VisionTimetableExtraction;
}> {
  const apiKey = String(params.apiKey || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'Máy chủ chưa có GEMINI_API_KEY để chạy phân tích ảnh AI. Vui lòng kiểm tra cấu hình khóa bí mật trên máy chủ hoặc nhập thông tin đối chiếu thủ công.',
    );
  }
  if (!Array.isArray(params.images) || params.images.length === 0) {
    throw new Error('Vui lòng cung cấp ít nhất 1 ảnh để phân tích.');
  }
  if (params.images.length > MAX_IMAGES) {
    throw new Error(`Chỉ hỗ trợ tối đa ${MAX_IMAGES} ảnh trong một lần quét.`);
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const model = 'gemini-4-hydrogen';
  const imageParts = params.images.map((img) => ({
    inlineData: {
      mimeType: img.mimeType,
      data: img.base64Data,
    },
  }));

  if (params.mode === 'SCORE_PAPER') {
    const prompt = [
      'Bạn là chuyên gia số hóa bài kiểm tra học sinh Việt Nam (chương trình GDPT 2018).',
      'Hãy đọc thật kỹ ảnh chụp bài kiểm tra / phiếu điểm (chú ý nét mực đỏ của giáo viên, số điểm lẻ như 8.25, 8.5, 9.75, tên môn, lời phê, các câu bị gạch sai).',
      params.contextHint ? `Ngữ cảnh lớp/môn gợi ý: ${params.contextHint}` : '',
      'Trả về JSON đúng theo schema. Nếu không thấy rõ điểm số hãy để score = -1 và ghi rõ lý do vào verificationHint. Không bịa thông tin không có trong ảnh.',
    ]
      .filter(Boolean)
      .join('\n');

    const response = await ai.models.generateContent({
      model,
      contents: { parts: [...imageParts, { text: prompt }] },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score: { type: Type.NUMBER, description: 'Điểm số đọc được trên thang 10 (hoặc -1 nếu không đọc được).' },
            maxScore: { type: Type.NUMBER, description: 'Thang điểm tối đa, mặc định 10.' },
            subject: { type: Type.STRING, description: 'Tên môn học bằng tiếng Việt (vd: Toán, Ngữ Văn, Tiếng Anh, KHTN).' },
            examType: {
              type: Type.STRING,
              description: 'Một trong các giá trị: 15_PHUT, 1_TIET, GIUA_KY, CUOI_KY, KIEM_TRA_KHAC',
            },
            examDate: { type: Type.STRING, description: 'Ngày kiểm tra dạng YYYY-MM-DD nếu có, ngược lại chuỗi rỗng.' },
            studentNameHint: { type: Type.STRING, description: 'Họ tên học sinh ghi trên giấy nếu thấy.' },
            teacherComment: { type: Type.STRING, description: 'Lời phê hoặc nhận xét viết tay của giáo viên.' },
            weakTopics: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Danh sách 1-4 chủ điểm kiến thức bị trừ điểm hoặc cần ôn lại.',
            },
            confidence: { type: Type.NUMBER, description: 'Độ tự tin từ 0 đến 100.' },
            verificationHint: { type: Type.STRING, description: 'Ghi chú ngắn gọn vùng vị trí điểm số trên ảnh để người dùng soi lại.' },
          },
          required: ['score', 'subject', 'examType', 'teacherComment', 'weakTopics', 'confidence', 'verificationHint'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<VisionScoreExtraction>;
    const validTypes = new Set(['15_PHUT', '1_TIET', 'GIUA_KY', 'CUOI_KY', 'KIEM_TRA_KHAC']);
    const rawScore = typeof parsed.score === 'number' && parsed.score >= 0 && parsed.score <= 10 ? parsed.score : null;
    const result: VisionScoreExtraction = {
      score: rawScore,
      maxScore: typeof parsed.maxScore === 'number' && parsed.maxScore > 0 ? parsed.maxScore : 10,
      subject: String(parsed.subject || 'Toán').trim(),
      examType: validTypes.has(String(parsed.examType))
        ? (parsed.examType as VisionScoreExtraction['examType'])
        : '15_PHUT',
      examDate: String(parsed.examDate || '').slice(0, 10),
      studentNameHint: String(parsed.studentNameHint || '').trim(),
      teacherComment: String(parsed.teacherComment || '').trim(),
      weakTopics: Array.isArray(parsed.weakTopics) ? parsed.weakTopics.map((x) => String(x)).slice(0, 5) : [],
      confidence: Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 75))),
      verificationHint: String(parsed.verificationHint || 'Kiểm tra lại điểm số trên góc bài kiểm tra.').trim(),
    };
    return { mode: params.mode, model, result };
  }

  if (params.mode === 'EXAM_DIGITIZE') {
    const prompt = [
      'Bạn là giáo viên chuyên số hóa đề thi giấy Việt Nam chuẩn GDPT 2018 thành đề trắc nghiệm tương tác.',
      'Hãy đọc tất cả các trang ảnh đề thi được cung cấp, bóc tách tối đa 20 câu hỏi trắc nghiệm rõ ràng nhất (hoặc chuyển câu tự luận ngắn thành câu trắc nghiệm 4 phương án A/B/C/D hợp lý để học sinh tự luyện).',
      'Với mỗi câu hỏi, xác định chính xác đáp án đúng (correctIndex từ 0 đến 3) và viết giải thích ngắn gọn, dễ hiểu cho học sinh.',
      params.contextHint ? `Ngữ cảnh môn/khối: ${params.contextHint}` : '',
      'Trả về JSON đúng theo schema.',
    ]
      .filter(Boolean)
      .join('\n');

    const response = await ai.models.generateContent({
      model,
      contents: { parts: [...imageParts, { text: prompt }] },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: 'Tiêu đề đề thi rõ ràng, chuẩn tiếng Việt.' },
            subject: { type: Type.STRING, description: 'Môn học.' },
            grade: { type: Type.INTEGER, description: 'Khối lớp từ 1 đến 12.' },
            durationMinutes: { type: Type.INTEGER, description: 'Thời lượng làm bài (phút), vd 15, 45, 60.' },
            confidence: { type: Type.NUMBER, description: 'Độ rõ nét và tự tin bóc tách (0-100).' },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  prompt: { type: Type.STRING, description: 'Nội dung câu hỏi đầy đủ.' },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: 'Đúng 4 phương án trả lời không kèm chữ A. B. C. D. thừa.',
                  },
                  correctIndex: { type: Type.INTEGER, description: 'Chỉ số đáp án đúng: 0, 1, 2 hoặc 3.' },
                  explanation: { type: Type.STRING, description: 'Gợi ý cách giải ngắn gọn để dùng cho thử thách sửa sai 5 phút.' },
                },
                required: ['prompt', 'options', 'correctIndex', 'explanation'],
              },
            },
          },
          required: ['title', 'subject', 'grade', 'durationMinutes', 'questions', 'confidence'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<VisionExamDigitizeExtraction>;
    const cleanQuestions: VisionExamQuestionExtraction[] = Array.isArray(parsed.questions)
      ? parsed.questions
          .slice(0, 25)
          .map((q) => {
            const opts = Array.isArray(q.options) ? q.options.map((o) => String(o || '').trim()).filter(Boolean) : [];
            while (opts.length < 4) opts.push(`Phương án ${opts.length + 1}`);
            const ci = Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex <= 3 ? q.correctIndex : 0;
            return {
              prompt: String(q.prompt || '').trim(),
              options: opts.slice(0, 4),
              correctIndex: ci,
              explanation: String(q.explanation || 'Xem lại công thức trọng tâm và đối chiếu lại đề bài.').trim(),
            };
          })
          .filter((q) => q.prompt.length > 0)
      : [];

    const result: VisionExamDigitizeExtraction = {
      title: String(parsed.title || 'Đề kiểm tra số hóa từ ảnh chụp').trim(),
      subject: String(parsed.subject || 'Toán').trim(),
      grade: Math.max(1, Math.min(12, Math.round(Number(parsed.grade) || 9))),
      durationMinutes: Math.max(10, Math.min(180, Math.round(Number(parsed.durationMinutes) || 45))),
      questions: cleanQuestions,
      confidence: Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 82))),
    };
    return { mode: params.mode, model, result };
  }

  // Mode 3: SCHOOL_TIMETABLE
  const prompt = [
    'Bạn là trợ lý trích xuất Thời khóa biểu học chính khóa và Lịch thi ở trường của học sinh Việt Nam từ ảnh chụp bảng/giấy hoặc ảnh chụp màn hình Zalo.',
    'Quy ước dayOfWeek: Thứ 2 = 2, Thứ 3 = 3, Thứ 4 = 4, Thứ 5 = 5, Thứ 6 = 6, Thứ 7 = 7, Chủ nhật = 8.',
    'Hãy trích xuất các tiết học quan trọng (hoặc khung giờ sáng/chiều) và ĐẶC BIỆT ưu tiên mọi dòng lịch kiểm tra/lịch thi (kind = "EXAM", kèm examDate dạng YYYY-MM-DD nếu ảnh có ghi ngày).',
    'Nếu ảnh chỉ ghi tiết học (Tiết 1..5 buổi sáng hoặc buổi chiều) mà không ghi giờ cụ thể, quy đổi chuẩn trường Việt Nam: Sáng 07:15-11:30, Chiều 13:15-17:00.',
    params.contextHint ? `Ngữ cảnh học sinh: ${params.contextHint}` : '',
    'Trả về JSON đúng theo schema.',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model,
    contents: { parts: [...imageParts, { text: prompt }] },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          schoolNameHint: { type: Type.STRING, description: 'Tên trường hoặc lớp chính khóa nếu có trên ảnh.' },
          confidence: { type: Type.NUMBER, description: 'Độ tự tin trích xuất (0-100).' },
          entries: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                dayOfWeek: { type: Type.INTEGER, description: '2 đến 8 (Thứ 2 .. Chủ nhật).' },
                startTime: { type: Type.STRING, description: 'Giờ bắt đầu HH:mm.' },
                endTime: { type: Type.STRING, description: 'Giờ kết thúc HH:mm.' },
                subject: { type: Type.STRING, description: 'Tên môn học hoặc môn thi.' },
                kind: { type: Type.STRING, description: 'CLASS hoặc EXAM.' },
                examDate: { type: Type.STRING, description: 'YYYY-MM-DD nếu là lịch thi, ngược lại rỗng.' },
                room: { type: Type.STRING, description: 'Phòng học/phòng thi nếu có.' },
                note: { type: Type.STRING, description: 'Ghi chú ngắn (vd: Tiết 1-2, Thi giữa kỳ 1).' },
              },
              required: ['dayOfWeek', 'startTime', 'endTime', 'subject', 'kind'],
            },
          },
        },
        required: ['schoolNameHint', 'entries', 'confidence'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<VisionTimetableExtraction>;
  const entries: VisionTimetableEntryExtraction[] = Array.isArray(parsed.entries)
    ? parsed.entries.slice(0, 40).map((e) => ({
        dayOfWeek: Math.max(2, Math.min(8, Math.round(Number(e.dayOfWeek) || 2))),
        startTime: String(e.startTime || '07:15').slice(0, 5),
        endTime: String(e.endTime || '08:45').slice(0, 5),
        subject: String(e.subject || 'Môn học').trim(),
        kind: e.kind === 'EXAM' ? 'EXAM' : 'CLASS',
        examDate: String(e.examDate || '').slice(0, 10),
        room: String(e.room || '').trim(),
        note: String(e.note || '').trim(),
      }))
    : [];

  return {
    mode: params.mode,
    model,
    result: {
      schoolNameHint: String(parsed.schoolNameHint || '').trim(),
      entries,
      confidence: Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 80))),
    },
  };
}
