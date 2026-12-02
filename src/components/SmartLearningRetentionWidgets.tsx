import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  Flame,
  Lightbulb,
  RotateCcw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { AttendanceRecord, NationalExam, ScoreRecord, Student } from '../types';
import {
  buildMicroRemediationItems,
  computeStudentProgressStreak,
} from '../lib/smartAutomationEngine';

interface MicroRemediationChallengeProps {
  exam: NationalExam;
  answers: Record<number, number>;
}

export const MicroRemediationChallenge: React.FC<MicroRemediationChallengeProps> = ({
  exam,
  answers,
}) => {
  const missedItems = useMemo(() => buildMicroRemediationItems(exam, answers), [exam, answers]);
  const [started, setStarted] = useState(false);
  const [retryChoices, setRetryChoices] = useState<Record<string, number>>({});
  const [showHintMap, setShowHintMap] = useState<Record<string, boolean>>({});

  if (missedItems.length === 0) {
    return (
      <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3 text-xs text-emerald-900">
        <Award className="w-5 h-5 text-emerald-700 shrink-0" />
        <div>
          <p className="font-bold">Xuất sắc — Bạn làm đúng 100% số câu trong đề này!</p>
          <p className="text-emerald-800/90 mt-0.5">
            Bạn đã nắm vững toàn bộ dạng bài. Thử sức tiếp với đề nâng cao hơn trong Ngân hàng đề GDPT 2018 nhé.
          </p>
        </div>
      </div>
    );
  }

  const masteredCount = missedItems.filter(
    (item) => retryChoices[item.questionId] === item.correctIndex,
  ).length;
  const allMastered = masteredCount === missedItems.length;

  return (
    <div className="p-4 sm:p-5 bg-blue-50/60 border border-blue-200 rounded-xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-blue-900 shrink-0" />
            <span>Thử thách sửa sai 5 phút ({missedItems.length} câu cần làm chủ ngay)</span>
          </p>
          <p className="text-xs text-slate-600 mt-0.5">
            Hệ thống tự gom riêng những câu bạn vừa làm sai để luyện lại kèm gợi ý tư duy, giúp ghi nhớ chắc kiến thức ngay lập tức.
          </p>
        </div>
        {!started ? (
          <button
            type="button"
            onClick={() => setStarted(true)}
            className="min-h-[42px] px-4 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            Bắt đầu sửa sai 5 phút
          </button>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-mono-num font-bold text-blue-950">
              Đã làm chủ: {masteredCount}/{missedItems.length}
            </span>
            <button
              type="button"
              onClick={() => {
                setRetryChoices({});
                setShowHintMap({});
              }}
              className="min-h-[34px] px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Làm lại</span>
            </button>
          </div>
        )}
      </div>

      {started && (
        <div className="space-y-3">
          <div className="w-full h-2 bg-white border border-blue-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${Math.round((masteredCount / missedItems.length) * 100)}%` }}
            />
          </div>

          {allMastered && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                Chúc mừng! Bạn đã sửa đúng toàn bộ {missedItems.length}/{missedItems.length} câu và lấp đầy lỗ hổng kiến thức của đề này.
              </span>
            </div>
          )}

          {missedItems.map((item, idx) => {
            const picked = retryChoices[item.questionId];
            const isCorrect = picked === item.correctIndex;
            const hintOpen = Boolean(showHintMap[item.questionId]);
            return (
              <div
                key={item.questionId}
                className="p-3.5 sm:p-4 bg-white border border-slate-200 rounded-xl space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs sm:text-sm font-semibold text-slate-950">
                    Sửa lỗi {idx + 1} (Câu {item.originalIndex + 1}): {item.prompt}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setShowHintMap((prev) => ({
                        ...prev,
                        [item.questionId]: !prev[item.questionId],
                      }))
                    }
                    className="min-h-[32px] px-2.5 text-[11px] font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 rounded-md inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>{hintOpen ? 'Ẩn gợi ý' : 'Xem gợi ý'}</span>
                  </button>
                </div>

                {hintOpen && (
                  <p className="text-xs text-amber-900 bg-amber-50/70 border border-amber-200 rounded-lg px-3 py-2">
                    {item.hint}
                  </p>
                )}

                <div className="grid sm:grid-cols-2 gap-2">
                  {item.options.map((opt, optIdx) => {
                    const selected = picked === optIdx;
                    let cls = 'border-slate-200 hover:border-blue-400 bg-white text-slate-800';
                    if (selected && optIdx === item.correctIndex) {
                      cls = 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold';
                    } else if (selected && optIdx !== item.correctIndex) {
                      cls = 'border-red-500 bg-red-50 text-red-900';
                    }
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() =>
                          setRetryChoices((prev) => ({ ...prev, [item.questionId]: optIdx }))
                        }
                        className={`min-h-[42px] text-left px-3 py-2 text-xs border rounded-lg transition-colors cursor-pointer ${cls}`}
                      >
                        <span className="font-mono-num font-bold mr-1.5">
                          {String.fromCharCode(65 + optIdx)}.
                        </span>
                        {opt}
                      </button>
                    );
                  })}
                </div>

                {typeof picked === 'number' && (
                  <p
                    className={`text-xs rounded-lg px-3 py-2 ${
                      isCorrect
                        ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                        : 'bg-red-50 text-red-800 border border-red-200'
                    }`}
                  >
                    {isCorrect
                      ? `Chính xác! ${item.explanation}`
                      : 'Chưa chính xác — Hãy bật "Xem gợi ý" và thử chọn lại đáp án đúng nhé.'}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface StudentProgressStreakCardProps {
  student: Student;
  attendance: AttendanceRecord[];
  scores: ScoreRecord[];
  viewerMode: 'STUDENT' | 'PARENT';
}

export const StudentProgressStreakCard: React.FC<StudentProgressStreakCardProps> = ({
  student,
  attendance,
  scores,
  viewerMode,
}) => {
  const [copiedPraise, setCopiedPraise] = useState(false);
  const streak = useMemo(
    () => computeStudentProgressStreak(student, attendance, scores),
    [student, attendance, scores],
  );

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5 text-blue-900" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-900">
              {viewerMode === 'PARENT' ? 'Thành tích & Nhịp tiến bộ của con' : 'Chuỗi tiến bộ & Huy hiệu học tập'}
            </p>
            <h3 className="text-sm sm:text-base font-bold text-slate-950 mt-0.5">
              {streak.milestoneTitle}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">{streak.milestoneSubtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(streak.praiseDraft);
            setCopiedPraise(true);
            setTimeout(() => setCopiedPraise(false), 2200);
          }}
          className="min-h-[38px] px-3 text-xs font-semibold text-blue-950 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          {copiedPraise ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copiedPraise ? 'Đã chép lời khen' : 'Chia sẻ thành tích'}</span>
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2.5 text-xs">
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
          <div className="text-slate-500 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="truncate">Chuỗi chuyên cần</span>
          </div>
          <p className="font-mono-num text-lg font-bold text-slate-950 mt-1">
            {streak.attendanceStreak} buổi
          </p>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
          <div className="text-slate-500 truncate">Tỷ lệ đi học</div>
          <p className="font-mono-num text-lg font-bold text-emerald-700 mt-1">
            {streak.attendanceRate}%
          </p>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
          <div className="text-slate-500 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-blue-900 shrink-0" />
            <span className="truncate">Xu hướng điểm</span>
          </div>
          <p
            className={`font-mono-num text-lg font-bold mt-1 ${
              streak.scoreDelta === null
                ? 'text-slate-800'
                : streak.scoreDelta >= 0
                  ? 'text-emerald-700'
                  : 'text-amber-700'
            }`}
          >
            {streak.scoreDelta === null
              ? streak.latestAvg !== null
                ? `${streak.latestAvg.toFixed(1)}đ`
                : 'Đang cập nhật'
              : `${streak.scoreDelta >= 0 ? '+' : ''}${streak.scoreDelta.toFixed(1)}đ`}
          </p>
        </div>
      </div>
    </div>
  );
};
