import type { NationalExam } from '../types';
import {
  DIAGNOSTIC_SUBJECTS,
  getDiagnosticQuestions,
  type DiagnosticQuestion,
  type DiagnosticSubjectKey,
} from './diagnosticQuizBank';

export interface PracticeTopicPack {
  slug: string;
  title: string;
  subtitle: string;
  grade: number;
  subjectKey: DiagnosticSubjectKey;
  subjectLabel: string;
  durationSeconds: number;
  questions: DiagnosticQuestion[];
}

export const PRACTICE_GRADES = [6, 7, 8, 9, 10, 11, 12] as const;

const TOPIC_TITLES: Record<
  DiagnosticSubjectKey,
  Record<'THCS_6_7' | 'THCS_8_9' | 'THPT_10_12', string>
> = {
  TOAN: {
    THCS_6_7: 'Số nguyên, Phân số & Tỉ lệ thức (Chuyên đề Long Xuyên)',
    THCS_8_9: 'Biến đổi Đại số & Ôn thi vào 10 An Giang',
    THPT_10_12: 'Hàm số, Phương trình & Tư duy GDPT 2018',
  },
  NGU_VAN: {
    THCS_6_7: 'Đọc hiểu ngữ liệu mới & Biện pháp tu từ',
    THCS_8_9: 'Nghị luận Xã hội & Đọc hiểu tuyển sinh lớp 10',
    THPT_10_12: 'Đọc hiểu & Nghị luận chuẩn cấu trúc TN THPT',
  },
  TIENG_ANH: {
    THCS_6_7: 'Ngữ pháp cốt lõi & Từ vựng Global Success 6–7',
    THCS_8_9: 'Cấu trúc trọng tâm & Luyện đề vào 10 An Giang',
    THPT_10_12: 'Ngữ pháp nâng cao & Đọc điền chuẩn GDPT 2018',
  },
  KHTN: {
    THCS_6_7: 'Khoa học Tự nhiên: Tốc độ, Ánh sáng & Phản ứng cơ bản',
    THCS_8_9: 'KHTN Lý–Hóa trọng tâm thi Giữa kỳ / Học kỳ THCS',
    THPT_10_12: 'Vật lý & Hóa học chuyên sâu THPT (Trắc nghiệm nhanh)',
  },
};

function getBandKey(grade: number): 'THCS_6_7' | 'THCS_8_9' | 'THPT_10_12' {
  if (grade <= 7) return 'THCS_6_7';
  if (grade <= 9) return 'THCS_8_9';
  return 'THPT_10_12';
}

export function formatPracticeTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function buildPracticeTopicPacks(
  grade: number,
  liveExams: NationalExam[] = [],
): PracticeTopicPack[] {
  const band = getBandKey(grade);
  const bankPacks: PracticeTopicPack[] = DIAGNOSTIC_SUBJECTS.map((sub) => {
    const qs = getDiagnosticQuestions(grade, sub.key);
    return {
      slug: `${sub.key.toLowerCase()}-lop-${grade}`,
      title: TOPIC_TITLES[sub.key][band],
      subtitle: `Khối ${grade} · ${sub.shortLabel} · ${qs.length} câu cốt lõi · 10 phút`,
      grade,
      subjectKey: sub.key,
      subjectLabel: sub.shortLabel,
      durationSeconds: 600,
      questions: qs,
    };
  });

  const examPacks: PracticeTopicPack[] = liveExams
    .filter(
      (ex) => ex.grade === grade && Array.isArray(ex.questions) && ex.questions.length > 0,
    )
    .slice(0, 4)
    .map((ex) => {
      const subjectLower = (ex.subject || '').toLowerCase();
      const subjectKey: DiagnosticSubjectKey = subjectLower.includes('anh')
        ? 'TIENG_ANH'
        : subjectLower.includes('văn') || subjectLower.includes('van')
          ? 'NGU_VAN'
          : subjectLower.includes('lý') ||
              subjectLower.includes('hóa') ||
              subjectLower.includes('khtn')
            ? 'KHTN'
            : 'TOAN';
      const qs: DiagnosticQuestion[] = ex.questions.slice(0, 10).map((q, idx) => ({
        id: q.id || `${ex.id}_q${idx}`,
        axis: idx % 3 === 0 ? 'FOUNDATION' : idx % 3 === 1 ? 'APPLICATION' : 'PRESENTATION',
        prompt: q.prompt,
        options: [
          q.options[0] || 'A',
          q.options[1] || 'B',
          q.options[2] || 'C',
          q.options[3] || 'D',
        ],
        correctIndex: Math.min(3, Math.max(0, q.correctIndex)) as 0 | 1 | 2 | 3,
        explanation:
          q.explanation || 'Đối chiếu lại phương pháp giải chuẩn GDPT 2018 của đề trường.',
      }));
      return {
        slug: `de-${ex.id}`,
        title: ex.title,
        subtitle: `Đề thư viện · Khối ${ex.grade} · ${ex.subject} · ${qs.length} câu · 10 phút`,
        grade: ex.grade,
        subjectKey,
        subjectLabel: ex.subject,
        durationSeconds: 600,
        questions: qs,
      };
    });

  return [...bankPacks, ...examPacks];
}
