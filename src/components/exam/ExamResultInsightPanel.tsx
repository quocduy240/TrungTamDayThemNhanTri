import React, { useMemo } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  EyeOff,
  Loader2,
  Play,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import type {
  NhanTriCuratedExam,
  NhanTriSubmitExamResponse,
} from '../../services/nhantriExamApi';
import { formatTksSubjectLabel } from '../../services/tksExamNormalizer';

export type MasteryTier = 'mastered' | 'speed' | 'gap';

export interface TopicMasteryItem {
  topic: string;
  correctCount: number;
  totalCount: number;
  accuracyPercent: number;
  tier: MasteryTier;
}

export interface GuestRecommendationSpec {
  badge: string;
  headline: string;
  description: string;
  highlights: string[];
  accentClass: string;
}

export function computeTopicMasteryMap(
  exam: NhanTriCuratedExam,
  result: NhanTriSubmitExamResponse,
): TopicMasteryItem[] {
  const qTopicMap = new Map<string, string>();
  const register = (list: NhanTriCuratedExam['sections']['part1_mcq'], fallback: string) => {
    for (const q of list) {
      qTopicMap.set(q.id, String(q.topic || q.chapter || fallback).trim() || fallback);
    }
  };
  register(exam.sections.part1_mcq, 'Phần I: Trắc nghiệm');
  register(exam.sections.part2_true_false, 'Phần II: Đúng / Sai');
  register(exam.sections.part3_short_answer, 'Phần III: Trả lời ngắn');
  register(exam.sections.other, 'Tổng hợp');

  if (result.breakdown && result.breakdown.length > 0) {
    const agg = new Map<string, { earned: number; max: number; correct: number; total: number }>();
    for (const item of result.breakdown) {
      const topic = qTopicMap.get(item.questionId) || 'Tổng hợp';
      const cur = agg.get(topic) || { earned: 0, max: 0, correct: 0, total: 0 };
      cur.earned += Number(item.earnedPoints || 0);
      cur.max += Number(item.maxPoints || 0);
      cur.correct += item.isCorrect ? 1 : 0;
      cur.total += 1;
      agg.set(topic, cur);
    }
    return Array.from(agg.entries())
      .map(([topic, d]) => {
        const pct = d.max > 0 ? Math.round((d.earned / d.max) * 100) : Math.round((d.correct / Math.max(1, d.total)) * 100);
        const tier: MasteryTier = pct >= 80 ? 'mastered' : pct >= 50 ? 'speed' : 'gap';
        return { topic, correctCount: d.correct, totalCount: d.total, accuracyPercent: pct, tier };
      })
      .sort((a, b) => a.accuracyPercent - b.accuracyPercent || a.topic.localeCompare(b.topic, 'vi'));
  }

  return (result.weakTopics || []).map((wt) => ({
    topic: wt.topic,
    correctCount: 0,
    totalCount: Math.max(1, wt.wrongCount),
    accuracyPercent: 30,
    tier: 'gap' as MasteryTier,
  }));
}

export function resolveGuestConversionOffer(score: number): GuestRecommendationSpec {
  if (score < 5.5) {
    return {
      badge: 'Lộ trình Lấy lại gốc & Kèm sát SLA 48h',
      headline: 'Đề xuất: Lớp phụ đạo lấy lại gốc & Ca tối 17h30–19h00',
      description:
        'Kết quả hiện tại cho thấy em đang hổng một số chuyên đề nền tảng. Tại Nhân Trí, thầy cô sẽ gỡ từng nút thắt kiến thức ngay trong tuần kèm hệ thống Thước Đôi Nhân Trí đo tiến bộ sát sao.',
      highlights: [
        'Kèm nhóm nhỏ ca tối 17h30–19h00 tập trung đúng mảng yếu',
        'Hệ thống Thước Đôi Nhân Trí theo dõi điểm tiến bộ từng tuần',
        'Kiểm tra trả bài trực tiếp — không để dồn nợ kiến thức',
      ],
      accentClass: 'from-rose-50 via-amber-50/70 to-white border-rose-200',
    };
  }
  if (score < 8.0) {
    return {
      badge: 'Lộ trình Chuẩn hóa GDPT 2018 (Thông tư 29)',
      headline: 'Đề xuất: Lớp Văn hóa chuẩn GDPT 2018 & Rèn đề 3 phần',
      description:
        'Em đã có nền tảng khá tốt! Để bứt phá lên nhóm 8.5–9+, em cần rèn tốc độ xử lý phần Đúng/Sai và Trả lời ngắn chuẩn cấu trúc BGD 2025 cùng báo cáo tiến bộ Zalo mỗi tuần cho phụ huynh.',
      highlights: [
        'Rèn chiến thuật làm đề 3 phần (MCQ · Đúng/Sai · Trả lời ngắn)',
        'Báo cáo tiến bộ học tập Zalo hàng tuần gửi trực tiếp phụ huynh',
        'Sổ câu sai tự động (SRS) nhắc ôn lại đúng câu hay nhầm',
      ],
      accentClass: 'from-blue-50 via-indigo-50/60 to-white border-blue-200',
    };
  }
  return {
    badge: 'Lộ trình Nâng cao & STEM Độc bản Nhân Trí',
    headline: 'Đề xuất: Lớp nâng cao, Luyện thi chuyên sâu & Khóa STEM Độc bản',
    description:
      'Phong độ rất ấn tượng! Em sẵn sàng chinh phục bài toán vận dụng cao, mục tiêu điểm 9–10, thi chuyên / HSG hoặc mở rộng tư duy thực nghiệm qua các khóa STEM Độc bản tại Nhân Trí.',
    highlights: [
      'Bộ đề vận dụng cao & luyện thi chuyên sâu sát đề Sở GD An Giang',
      'Khóa STEM Độc bản rèn tư duy sáng tạo & giải quyết vấn đề',
      'Giáo viên chuyên môn cao kèm chiến thuật tối ưu thời gian phòng thi',
    ],
    accentClass: 'from-emerald-50 via-amber-50/60 to-white border-emerald-200',
  };
}

export function buildGuestRegistrationPrefillNote(
  exam: NhanTriCuratedExam,
  result: NhanTriSubmitExamResponse,
): string {
  const title = exam.customTitle || exam.title;
  const weakList =
    result.weakTopics && result.weakTopics.length > 0
      ? result.weakTopics.map((w) => w.topic).join(', ')
      : 'Củng cố tốc độ & vận dụng cao';
  return `[Thi thử online] Đề: ${title} | Điểm: ${result.autoScore.toFixed(2)}/10 | Cần củng cố: ${weakList}`;
}

interface ExamResultInsightPanelProps {
  exam: NhanTriCuratedExam;
  result: NhanTriSubmitExamResponse;
  isGuest: boolean;
  availableExams?: NhanTriCuratedExam[];
  generatingRemedial?: boolean;
  onGenerateRemedial?: (attemptId: string) => void;
  onSelectNextExam?: (nextExam: NhanTriCuratedExam) => void;
  onOpenRegistration?: (prefillNote: string) => void;
}

export const ExamResultInsightPanel: React.FC<ExamResultInsightPanelProps> = ({
  exam,
  result,
  isGuest,
  availableExams = [],
  generatingRemedial = false,
  onGenerateRemedial,
  onSelectNextExam,
  onOpenRegistration,
}) => {
  const masteryItems = useMemo(() => computeTopicMasteryMap(exam, result), [exam, result]);
  const guestOffer = useMemo(() => resolveGuestConversionOffer(result.autoScore), [result.autoScore]);

  const suggestedExams = useMemo(() => {
    const candidates = availableExams.filter((ex) => ex.id !== exam.id && ex.visibility === 'published');
    const sameSubject = candidates.filter((ex) => ex.subject === exam.subject);
    const sameGrade = sameSubject.filter((ex) => ex.grade === exam.grade);
    const pool = sameGrade.length >= 2 ? sameGrade : sameSubject.length > 0 ? sameSubject : candidates;

    const first = pool.find((ex) => ex.usageMode === 'practice') || pool[0];
    const second =
      result.autoScore >= 8.0
        ? pool.find((ex) => ex.id !== first?.id && (ex.usageMode === 'test' || ex.totalQuestions >= exam.totalQuestions)) ||
          pool.find((ex) => ex.id !== first?.id)
        : pool.find((ex) => ex.id !== first?.id);

    return [first, second].filter(Boolean).map((ex, idx) => ({
      exam: ex!,
      tag:
        idx === 0
          ? 'Đề củng cố đề xuất'
          : result.autoScore >= 8.0
            ? 'Đề nâng cao thử sức'
            : 'Đề luyện thêm cùng khối',
    }));
  }, [availableExams, exam, result.autoScore]);

  const prefillNote = useMemo(() => buildGuestRegistrationPrefillNote(exam, result), [exam, result]);

  return (
    <div className="space-y-4">
      {/* Score Header */}
      <div className="bg-blue-950 text-white rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-blue-200 font-semibold">
              Đã chấm điểm tức thì bằng hệ thống Nhân Trí (Zero-LLM)
            </p>
            <p className="text-3xl font-extrabold font-mono-num text-amber-300 mt-1">
              {result.autoScore.toFixed(2)} / 10 điểm
            </p>
            <p className="text-xs text-blue-100 mt-0.5">
              Đúng trọn vẹn {result.correctCount}/{result.totalGradable} câu (Điểm thô: {result.earnedRaw}/{result.maxRaw})
              {result.tabSwitchCount > 0 ? ` · Rời tab: ${result.tabSwitchCount} lần` : ''}.
            </p>
          </div>
          {!result.showAiSolution && (
            <div className="bg-white/10 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-amber-200 max-w-xs flex items-start gap-2">
              <EyeOff className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Đáp án và lời giải chi tiết đang được giáo viên tạm ẩn cho bài kiểm thử này.</span>
            </div>
          )}
        </div>
      </div>

      {/* Zone 1: 3-Tier Competency Map */}
      {masteryItems.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
              <Target className="w-4 h-4 text-blue-800" />
              <span>Bản đồ năng lực theo chuyên đề</span>
            </h4>
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900">Nắm vững ≥80%</span>
              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900">Rèn tốc độ 50–79%</span>
              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900">Lỗ hổng &lt;50%</span>
            </div>
          </div>
          <div className="space-y-2.5">
            {masteryItems.map((item) => {
              const style =
                item.tier === 'mastered'
                  ? { bar: 'bg-emerald-600', pill: 'bg-emerald-50 text-emerald-800 border-emerald-200', label: 'Nắm vững' }
                  : item.tier === 'speed'
                    ? { bar: 'bg-amber-500', pill: 'bg-amber-50 text-amber-900 border-amber-200', label: 'Cần rèn tốc độ' }
                    : { bar: 'bg-rose-600', pill: 'bg-rose-50 text-rose-900 border-rose-200', label: 'Lỗ hổng trọng tâm' };
              return (
                <div key={item.topic} className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900">{item.topic}</span>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${style.pill}`}>
                        {style.label}
                      </span>
                      <span className="font-mono-num font-extrabold text-slate-700">{item.accuracyPercent}%</span>
                    </div>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${style.bar}`}
                      style={{ width: `${Math.max(6, item.accuracyPercent)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Zone 2: Weak Topics + Next Recommended Practice */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="space-y-1">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-amber-600" />
              <span>Mảng kiến thức &amp; Đề nên luyện tiếp theo</span>
            </h4>
            {result.weakTopics && result.weakTopics.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {result.weakTopics.slice(0, 3).map((wt) => (
                  <span
                    key={wt.topic}
                    className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-xs font-bold text-rose-900"
                  >
                    {wt.topic} ({wt.wrongCount} lỗi · Mức: Cơ bản → Trung bình)
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-emerald-800 font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>Không phát hiện lỗ hổng lớn — sẵn sàng chuyển sang đề nâng tốc độ!</span>
              </p>
            )}
          </div>

          {!isGuest && result.mode === 'practice' && result.weakTopics.length > 0 && onGenerateRemedial && (
            <button
              type="button"
              disabled={generatingRemedial}
              onClick={() => onGenerateRemedial(result.attemptId)}
              className="min-h-[42px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
            >
              {generatingRemedial ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              <span>Luyện đề bù lỗ hổng 15 phút</span>
            </button>
          )}
        </div>

        {suggestedExams.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {suggestedExams.map(({ exam: nextEx, tag }) => (
              <div
                key={nextEx.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <span className="text-[10px] font-extrabold uppercase text-blue-800 flex items-center gap-1">
                    <BookOpen className="w-3 h-3" />
                    {tag}
                  </span>
                  <p className="text-xs font-extrabold text-slate-900 truncate">
                    {nextEx.customTitle || nextEx.title}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {formatTksSubjectLabel(nextEx.subject)} · Khối {nextEx.grade} · {nextEx.durationMinutes}p
                  </p>
                </div>
                {onSelectNextExam && (
                  <button
                    type="button"
                    onClick={() => onSelectNextExam(nextEx)}
                    className="min-h-[38px] px-3 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    <span>Làm ngay</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Zone 3: Guest Conversion Card */}
      {isGuest && (
        <div className={`rounded-2xl border-2 bg-gradient-to-br p-5 space-y-3.5 ${guestOffer.accentClass}`}>
          <div className="space-y-1">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>{guestOffer.badge}</span>
            </p>
            <h4 className="text-base font-extrabold text-slate-950">{guestOffer.headline}</h4>
            <p className="text-xs text-slate-700 leading-relaxed">{guestOffer.description}</p>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-800">
            {guestOffer.highlights.map((hl) => (
              <li key={hl} className="flex items-start gap-2">
                <Award className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span className="font-semibold">{hl}</span>
              </li>
            ))}
          </ul>
          {onOpenRegistration && (
            <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500">
                Hệ thống sẽ đính kèm sẵn điểm số &amp; chuyên đề cần củng cố để Cô Mẫn tư vấn chính xác.
              </p>
              <button
                type="button"
                onClick={() => onOpenRegistration(prefillNote)}
                className="min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <span>Giữ kết quả &amp; nhận lộ trình riêng</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
