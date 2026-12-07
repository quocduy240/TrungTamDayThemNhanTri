import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  CalendarCheck2,
  CheckCircle2,
  FileBarChart2,
  TrendingUp,
} from 'lucide-react';
import type { SeasonVisualTheme } from '../lib/seasonalThemeEngine';

interface ResultsAndAiReportPreviewProps {
  seasonTheme: SeasonVisualTheme;
  onJumpToTrialBooking: () => void;
}

interface ProgressCaseStudy {
  id: string;
  studentLabel: string;
  schoolLabel: string;
  beforeMetric: string;
  afterMetric: string;
  durationLabel: string;
  summary: string;
  methodHighlight: string;
}

interface SampleReportProfile {
  id: string;
  tabLabel: string;
  studentCode: string;
  studentLabel: string;
  schoolClass: string;
  attendanceSummary: string;
  makeupNote: string;
  reviewStatus: string;
  reviewTeacher: string;
  reviewComment: string;
  latestExamTitle: string;
  latestScore: string;
  strengths: string[];
  mistakesToFix: string[];
  nextSessionPlan: string;
}

const PROGRESS_CASE_STUDIES: ProgressCaseStudy[] = [
  {
    id: 'case-thcs-toan',
    studentLabel: 'Học sinh N.M.K · Lớp 8',
    schoolLabel: 'THCS Nguyễn Trãi, TP. Long Xuyên',
    beforeMetric: '5.5',
    afterMetric: '8.2',
    durationLabel: 'Sau 8 tuần kèm 1-1',
    summary:
      'Mất gốc Hình học phẳng & hằng đẳng thức đầu năm. Sau khi phân vào nhóm nhỏ 6 em cùng lớp trường và trả bài 15 phút mỗi buổi, điểm Giữa kỳ II tăng rõ rệt.',
    methodHighlight: 'Soạn bài trước giờ học + Trả bài công thức hằng ngày',
  },
  {
    id: 'case-lop9-tuyensinh10',
    studentLabel: 'Học sinh T.T.H · Lớp 9',
    schoolLabel: 'THCS Lý Thường Kiệt, TP. Long Xuyên',
    beforeMetric: '6.75',
    afterMetric: '8.75',
    durationLabel: 'Ôn thi Lớp 10 (1 học kỳ)',
    summary:
      'Hay mất điểm trình bày câu Hình đường tròn và hệ phương trình. Giáo viên chuyên môn chấm chi tiết từng lỗi sai trên bài kiểm tra giấy và gửi phụ huynh đối chiếu.',
    methodHighlight: 'Luyện đề chuẩn Sở GD&ĐT An Giang + Rà lỗi trình bày',
  },
  {
    id: 'case-tieuhoc-tugiac',
    studentLabel: 'Học sinh L.P.A · Lớp 4',
    schoolLabel: 'Tiểu học Nguyễn Du, TP. Long Xuyên',
    beforeMetric: 'Chưa tập trung',
    afterMetric: '100% bài tại lớp',
    durationLabel: 'Sau 6 tuần bán trú & kèm bài',
    summary:
      'Trước đây bé làm bài tập tối tới 21h vẫn chưa xong. Tại Nhân Trí, cô Tiểu học rèn chữ, hướng dẫn hoàn thành toàn bộ bài vở ngay ca chiều trước khi gia đình đón về.',
    methodHighlight: 'Rèn chữ cẩn thận · Hoàn thành bài tập ngay tại lớp',
  },
];

const SAMPLE_REPORT_PROFILES: SampleReportProfile[] = [
  {
    id: 'rep-thcs',
    tabLabel: 'Mẫu THCS (Lớp 8)',
    studentCode: 'NT-8A1-12',
    studentLabel: 'Học sinh N.M.K (Ẩn danh)',
    schoolClass: 'Lớp 8 · THCS Nguyễn Trãi · Nhóm 6 HS',
    attendanceSummary: 'Có mặt 4/4 buổi tuần này · Đúng giờ 100%',
    makeupNote: 'Thứ 4 trùng Thể dục chiều → Đã tự động chuyển sang ca tối 17h30–19h00.',
    reviewStatus: 'Đã thuộc bài & hoàn thành 100% bài tập Toán – Anh',
    reviewTeacher: 'Tổ GV Quản nhiệm (Cô Thảo)',
    reviewComment:
      'Em chủ động làm hết phiếu bài tập Đa thức, không còn nhầm dấu khi nhân phá ngoặc.',
    latestExamTitle: 'Kiểm tra 15 phút Toán 8 · Chương Hằng đẳng thức',
    latestScore: '8.5 / 10',
    strengths: [
      'Nắm chắc 7 hằng đẳng thức đáng nhớ và áp dụng tính nhanh chính xác',
      'Trình bày lời giải gọn gàng, rõ từng bước biến đổi',
    ],
    mistakesToFix: [
      'Câu 3b: Quên đặt điều kiện xác định trước khi rút gọn phân thức (-0.75đ)',
      'Câu 4: Nhầm hệ số âm khi phân tích đa thức thành nhân tử (-0.75đ)',
    ],
    nextSessionPlan:
      'Buổi tới GV Quản nhiệm kèm 15 phút dạng rút gọn phân thức có điều kiện trước giờ học bài mới.',
  },
  {
    id: 'rep-ts10',
    tabLabel: 'Mẫu Ôn thi Lớp 10',
    studentCode: 'NT-9A2-05',
    studentLabel: 'Học sinh T.T.H (Ẩn danh)',
    schoolClass: 'Lớp 9 · THCS Lý Thường Kiệt · Nhóm Luyện thi 10',
    attendanceSummary: 'Có mặt 5/5 buổi · 1 buổi tăng cường Hình học tối',
    makeupNote: 'Không vắng buổi nào trong 4 tuần liên tiếp.',
    reviewStatus: 'Thuộc hệ thức Vi-ét & hoàn thành trọn vẹn đề thi thử số 06',
    reviewTeacher: 'GV Bộ môn Toán (Cô Mẫn)',
    reviewComment:
      'Tốc độ xử lý câu Đại số rất tốt; cần chú ý chứng minh tứ giác nội tiếp đủ 2 ý góc.',
    latestExamTitle: 'Đề thi thử Tuyển sinh 10 An Giang · Đề số 06',
    latestScore: '8.75 / 10',
    strengths: [
      'Đạt điểm tuyệt đối câu Giải hệ phương trình & Bài toán thực tế lập phương trình',
      'Giải chính xác câu Parabol cắt đường thẳng bằng định lý Vi-ét',
    ],
    mistakesToFix: [
      'Câu Hình c: Thiếu bước giải thích hai góc nội tiếp cùng chắn một cung (-0.75đ)',
      'Câu rút gọn căn thức: Kết luận tập nghiệm chưa loại giá trị biên (-0.5đ)',
    ],
    nextSessionPlan:
      'Luyện thêm 3 bài hình tổng hợp tứ giác nội tiếp trong ca trả bài thứ 6.',
  },
  {
    id: 'rep-cap1',
    tabLabel: 'Mẫu Tiểu học (Lớp 4)',
    studentCode: 'NT-4A-03',
    studentLabel: 'Học sinh L.P.A (Ẩn danh)',
    schoolClass: 'Lớp 4 · Tiểu học Nguyễn Du · Bán trú & Kèm bài',
    attendanceSummary: 'Có mặt 5/5 ngày · Bán trú cơm nước đầy đủ',
    makeupNote: 'Đã ăn trưa, nghỉ trưa đúng giờ và hoàn thành toàn bộ vở bài tập.',
    reviewStatus: 'Hoàn thành Vở bài tập Toán & Tập làm văn ngay tại lớp',
    reviewTeacher: 'GV Tiểu học (Cô Tâm)',
    reviewComment:
      'Chữ viết tuần này đều nét hơn rõ rệt, phép chia hai chữ số tính nhẩm nhanh và không sai số dư.',
    latestExamTitle: 'Phiếu ôn tập cuối tuần · Toán & Chính tả Lớp 4',
    latestScore: '9.0 / 10',
    strengths: [
      'Viết đúng chính tả 100%, giữ vở sạch chữ đẹp',
      'Giải đúng cả 2 bài toán có lời văn tìm hai số khi biết tổng và hiệu',
    ],
    mistakesToFix: [
      'Đổi đơn vị đo diện tích (m² sang cm²) còn nhầm thiếu 1 chữ số 0 (-1.0đ)',
    ],
    nextSessionPlan:
      'Thứ 2 cô cho bé ôn lại bảng đơn vị đo diện tích bằng bài tập trực quan 10 phút đầu giờ.',
  },
];

export const ResultsAndAiReportPreview: React.FC<ResultsAndAiReportPreviewProps> = ({
  seasonTheme,
  onJumpToTrialBooking,
}) => {
  const [selectedProfileId, setSelectedProfileId] = useState<string>(SAMPLE_REPORT_PROFILES[0].id);
  const activeProfile =
    SAMPLE_REPORT_PROFILES.find((p) => p.id === selectedProfileId) || SAMPLE_REPORT_PROFILES[0];

  return (
    <section
      id="ket-qua-hoc-ba"
      className="bg-slate-50/90 border-y border-slate-200/80 py-16 sm:py-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
        {/* Section Heading */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p
              className="text-xs font-extrabold uppercase tracking-wide"
              style={{ color: seasonTheme.accentPrimaryHex }}
            >
              Kết quả thực tế · Minh bạch từng buổi học
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 mt-1">
              Tiến bộ rõ rệt &amp; Mẫu Học bạ Online Nhân Trí
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Phụ huynh không còn lo lắng “con đi học thêm có hiểu bài không”. Mọi buổi điểm danh, ca trả bài 1-1 và lỗi sai trong bài kiểm tra đều được tổng hợp rõ ràng ngay trên điện thoại.
            </p>
          </div>
          <button
            type="button"
            onClick={onJumpToTrialBooking}
            className={`inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold rounded-xl shadow-sm transition-all cursor-pointer whitespace-nowrap self-start md:self-auto ${seasonTheme.buttonPrimaryClass}`}
          >
            <span>Đăng ký kiểm tra đầu vào miễn phí</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Anonymized Local Case Studies */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {PROGRESS_CASE_STUDIES.map((cs) => (
            <article
              key={cs.id}
              className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between space-y-4 hover:border-slate-300 hover:shadow-md transition-all"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <p className="text-sm font-extrabold text-slate-950">{cs.studentLabel}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{cs.schoolLabel}</p>
                  </div>
                  <TrendingUp className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                </div>

                {/* Before -> After Metric Strip */}
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-slate-500">Trước khi vào lớp</p>
                    <p className="font-mono-num text-sm font-bold text-slate-600 mt-0.5">
                      {cs.beforeMetric}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  <div className="text-right">
                    <p className="text-[11px] font-semibold text-emerald-700">{cs.durationLabel}</p>
                    <p className="font-mono-num text-lg font-extrabold text-emerald-700 mt-0.5">
                      {cs.afterMetric}
                    </p>
                  </div>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed">{cs.summary}</p>
              </div>

              <p className="pt-3 border-t border-slate-100 text-xs font-semibold text-blue-950">
                Phương pháp: {cs.methodHighlight}
              </p>
            </article>
          ))}
        </div>

        {/* Interactive Sample Online Report Card (No Login Required) */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          <div className="px-5 sm:px-7 py-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-50/70">
            <div>
              <div className="flex items-center gap-2 text-xs font-extrabold text-blue-900 uppercase tracking-wide">
                <FileBarChart2 className="w-4 h-4 shrink-0" />
                <span>Xem trước Học bạ Online Phụ huynh (Không cần đăng nhập)</span>
              </div>
              <h3 className="text-lg sm:text-xl font-extrabold text-slate-950 mt-1">
                Báo cáo Chuyên cần · Trả bài 1-1 · Phân tích lỗi bài kiểm tra
              </h3>
            </div>

            <div
              role="tablist"
              aria-label="Chọn mẫu Học bạ Online theo cấp học"
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl self-start lg:self-auto"
            >
              {SAMPLE_REPORT_PROFILES.map((profile) => {
                const isActive = profile.id === activeProfile.id;
                return (
                  <button
                    key={profile.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setSelectedProfileId(profile.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                    style={
                      isActive ? { backgroundColor: seasonTheme.accentPrimaryHex } : undefined
                    }
                  >
                    {profile.tabLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-5 sm:p-7 space-y-6">
            {/* Student Header Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <p className="text-base font-extrabold text-slate-950">
                  {activeProfile.studentLabel}{' '}
                  <span className="font-mono-num text-xs font-bold text-slate-500">
                    ({activeProfile.studentCode})
                  </span>
                </p>
                <p className="text-xs text-slate-600 mt-0.5">{activeProfile.schoolClass}</p>
              </div>
              <span className="text-xs font-semibold text-emerald-700">
                Đồng bộ tự động về Cổng Phụ huynh &amp; Zalo
              </span>
            </div>

            {/* 3 Core Report Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Card 1: Attendance & PE Makeup */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-2.5 bg-slate-50/50">
                <div className="flex items-center gap-2 text-xs font-bold text-blue-950">
                  <CalendarCheck2 className="w-4 h-4 text-blue-900 shrink-0" />
                  <span>1. Chuyên cần &amp; Bù Thể dục</span>
                </div>
                <p className="text-sm font-bold text-slate-900">{activeProfile.attendanceSummary}</p>
                <p className="text-xs text-slate-600 leading-relaxed">{activeProfile.makeupNote}</p>
              </div>

              {/* Card 2: Daily 1-1 Review Session */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-2.5 bg-slate-50/50">
                <div className="flex items-center gap-2 text-xs font-bold text-blue-950">
                  <BookOpenCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>2. Ca Trả bài &amp; Soạn bài 1-1</span>
                </div>
                <p className="text-sm font-bold text-emerald-800">{activeProfile.reviewStatus}</p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  <strong>{activeProfile.reviewTeacher}:</strong> “{activeProfile.reviewComment}”
                </p>
              </div>

              {/* Card 3: Latest Test Score Breakdown */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-2.5 bg-slate-50/50">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-blue-950">
                  <span>3. Bài kiểm tra gần nhất</span>
                  <span className="font-mono-num text-base font-extrabold text-blue-950">
                    {activeProfile.latestScore}
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-800">
                  {activeProfile.latestExamTitle}
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  <strong>Kế hoạch buổi sau:</strong> {activeProfile.nextSessionPlan}
                </p>
              </div>
            </div>

            {/* Strengths vs Mistakes Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 space-y-2">
                <p className="text-xs font-extrabold text-emerald-900 uppercase tracking-wide">
                  Điểm mạnh ghi nhận
                </p>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {activeProfile.strengths.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-4 space-y-2">
                <p className="text-xs font-extrabold text-amber-900 uppercase tracking-wide">
                  Lỗi sai cụ thể cần khắc phục ngay
                </p>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {activeProfile.mistakesToFix.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="font-mono-num font-bold text-amber-800 shrink-0">
                        {idx + 1}.
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
