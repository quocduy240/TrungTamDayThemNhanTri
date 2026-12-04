import React, { useState } from 'react';
import {
  ArrowRight,
  DoorOpen,
  GraduationCap,
  KeyRound,
  LogIn,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import type { AuthPolicy, SiteConfig, UserRole } from '../types';
import {
  SEASON_THEMES,
  type SeasonKey,
  type SeasonVisualTheme,
} from '../lib/seasonalThemeEngine';
import {
  PortalSeasonalBackdropMotif,
  PortalSeasonalTopBar,
  PortalVisualPhotoStage,
  type PortalStageSlide,
} from './PortalModeVisualEnhancements';

export interface StudentCandidate {
  id: string;
  code: string;
  fullName: string;
  centerClass: string;
  grade: number;
  school: string;
}

export interface StudentLoginResult {
  requiresChildSelection?: boolean;
  candidates?: StudentCandidate[];
}

const PARENT_STAGE_SLIDES: PortalStageSlide[] = [
  {
    id: 'parent-slide-1',
    eyebrow: 'Học bạ Online Chuẩn GDPT 2018',
    title: 'Theo sát điểm số & nhận xét từng buổi của con',
    caption:
      'Cập nhật minh bạch điểm thường xuyên, giữa kỳ, cuối kỳ kèm ảnh bài kiểm tra và nhận xét tận tâm từ giáo viên đứng lớp.',
    imageUrl: '/assets/activities/parent_connection.jpg',
  },
  {
    id: 'parent-slide-2',
    eyebrow: 'Học phí VietQR · Minh bạch từng khoản',
    title: 'Quét mã thanh toán nhanh, ưu đãi gia đình tự động',
    caption:
      'Tổng hợp học phí gộp nhiều con trong 1 lần chuyển khoản, xuất biên nhận có logo Trung tâm Nhân Trí ngay trên điện thoại.',
    imageUrl: '/assets/activities/award_ceremony.jpg',
  },
  {
    id: 'parent-slide-3',
    eyebrow: 'Tổ Giáo viên Trả kiểm bài Nhân Trí',
    title: 'Kèm sát nhóm 6–7 em — Cha mẹ hoàn toàn an tâm',
    caption:
      'Đồng bộ Thời khóa biểu Google Calendar, tự động báo trùng lịch Thể dục và cập nhật nhật ký chuyên cần mỗi ngày.',
    imageUrl: '/assets/activities/primary_tutoring.jpg',
  },
];

const CLASSROOM_STAGE_SLIDES: PortalStageSlide[] = [
  {
    id: 'classroom-slide-1',
    eyebrow: 'Cổng Vào Lớp Nhân Trí · Đồng bộ 3 ca',
    title: 'Tra phòng học, thầy cô & lịch trả bài chỉ trong 3 giây',
    caption:
      'Lịch học Sáng · Chiều · Tối cập nhật tức thì, tự động bố trí ca tối 17h30–19h00 khi trùng giờ Thể dục tại trường.',
    imageUrl: '/assets/activities/classroom_review.jpg',
  },
  {
    id: 'classroom-slide-2',
    eyebrow: 'Thư viện Đề chuẩn Quốc gia GDPT 2018',
    title: 'Luyện đề trực tiếp — Chấm điểm & giải thích ngay',
    caption:
      'Hệ thống câu hỏi bám sát chương trình Tiểu học – THCS – Tuyển sinh 10 An Giang, lưu điểm tự động vào Học bạ Online.',
    imageUrl: '/assets/activities/exam_prep.jpg',
  },
  {
    id: 'classroom-slide-3',
    eyebrow: 'Học tập tích cực · Sáng tạo mỗi ngày',
    title: 'Không gian tương tác giữa Thầy Cô & Học sinh',
    caption:
      'Điểm danh nhanh, chia sẻ tài liệu Google Drive và lan tỏa những khoảnh khắc tiến bộ đáng tự hào của từng nhóm lớp.',
    imageUrl: '/assets/activities/science_workshop.jpg',
  },
];

interface ParentAuthGateProps {
  policy: AuthPolicy;
  siteConfig: SiteConfig;
  authBusy: boolean;
  seasonTheme?: SeasonVisualTheme;
  onParentPhoneLogin: (phone: string, secret: string) => Promise<void>;
  onSignInGmail: (
    intent?: 'PARENT' | 'STUDENT' | 'TEACHER' | 'AUTO',
    studentId?: string,
  ) => Promise<StudentLoginResult | void>;
  onOpenRoleModal: () => void;
  onQuickPreviewRole?: (role: UserRole) => Promise<void>;
}

export const ParentAuthGate: React.FC<ParentAuthGateProps> = ({
  policy,
  siteConfig,
  authBusy,
  seasonTheme = SEASON_THEMES.AUTUMN,
  onParentPhoneLogin,
  onSignInGmail,
  onOpenRoleModal,
  onQuickPreviewRole,
}) => {
  const defaultTab = policy.allowParentPhoneLogin ? 'PHONE' : 'GMAIL';
  const [tab, setTab] = useState<'PHONE' | 'GMAIL'>(defaultTab);
  const [phone, setPhone] = useState('');
  const [secret, setSecret] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handlePhoneSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    try {
      await onParentPhoneLogin(phone, secret);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Xác thực Phụ huynh chưa thành công.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGmailClick() {
    setErrorMsg('');
    try {
      await onSignInGmail('PARENT');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Đăng nhập Gmail chưa thành công.';
      if (!msg.includes('popup-closed-by-user')) setErrorMsg(msg);
    }
  }

  return (
    <div
      id="parent-auth-gate"
      className={`rounded-2xl overflow-hidden border ${seasonTheme.heroFrameBorderClass} bg-white shadow-xl shadow-slate-900/10`}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left Auth Form Stage */}
        <div className="lg:col-span-7 p-5 sm:p-8 lg:p-9 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
              <div className="space-y-1 min-w-0">
                <p
                  className="text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5"
                  style={{ color: seasonTheme.accentPrimaryHex }}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Xác thực Cổng Phụ huynh · Bảo mật riêng tư</span>
                </p>
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-950 leading-snug">
                  Đăng nhập theo SĐT hoặc Gmail đã đăng ký
                </h2>
              </div>

              <div className="inline-flex p-1 bg-slate-100 border border-slate-200/80 rounded-xl shrink-0 self-start">
                {policy.allowParentPhoneLogin && (
                  <button
                    type="button"
                    onClick={() => {
                      setTab('PHONE');
                      setErrorMsg('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                      tab === 'PHONE'
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>SĐT Phụ huynh</span>
                  </button>
                )}
                {policy.allowParentGmailLogin && (
                  <button
                    type="button"
                    onClick={() => {
                      setTab('GMAIL');
                      setErrorMsg('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                      tab === 'GMAIL'
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Gmail Phụ huynh</span>
                  </button>
                )}
              </div>
            </div>

            {errorMsg && (
              <div className="mt-4 p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs font-medium text-red-800">
                {errorMsg}
              </div>
            )}

            {tab === 'PHONE' && policy.allowParentPhoneLogin ? (
              <form onSubmit={handlePhoneSubmit} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Số điện thoại Phụ huynh (Zalo) *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="VD: 0918204412"
                      className="w-full min-h-[44px] px-3.5 text-sm font-mono-num border border-slate-300 rounded-xl bg-slate-50/40 focus:bg-white focus:outline-none focus:border-blue-900 transition-colors"
                    />
                  </div>

                  {policy.requireParentPinOrCode && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Mã PIN gia đình hoặc Mã số học sinh con *
                      </label>
                      <input
                        type="text"
                        required
                        value={secret}
                        onChange={(e) => setSecret(e.target.value)}
                        placeholder="VD: 123456 hoặc NT-6A1-01"
                        className="w-full min-h-[44px] px-3.5 text-sm font-mono-num border border-slate-300 rounded-xl bg-slate-50/40 focus:bg-white focus:outline-none focus:border-blue-900 transition-colors"
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={submitting || authBusy}
                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 min-h-[44px] text-sm font-bold rounded-xl shadow-md disabled:opacity-60 transition-all cursor-pointer whitespace-nowrap ${seasonTheme.buttonPrimaryClass}`}
                  >
                    <UserCheck className="w-4 h-4 shrink-0" />
                    <span>{submitting ? 'Đang xác thực...' : 'Xác thực & Xem Học bạ con'}</span>
                  </button>

                  {policy.allowDemoPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setPhone('0918204412');
                        setSecret('123456');
                      }}
                      className="text-xs font-bold hover:underline cursor-pointer"
                      style={{ color: seasonTheme.accentPrimaryHex }}
                    >
                      Điền mẫu thử (0918204412 · PIN 123456)
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <div className="mt-5 space-y-4">
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Sử dụng tài khoản Google (Gmail) đã cung cấp cho Trung tâm Nhân Trí khi nhập học. Hệ thống tự động liên kết toàn bộ hồ sơ các con trong cùng gia đình để Phụ huynh theo dõi điểm số, chuyên cần và học phí VietQR.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleGmailClick}
                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 min-h-[44px] text-sm font-bold rounded-xl shadow-md disabled:opacity-60 transition-all cursor-pointer whitespace-nowrap ${seasonTheme.buttonPrimaryClass}`}
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>
                      {authBusy ? 'Đang mở xác thực Google...' : 'Đăng nhập bằng Gmail Phụ huynh'}
                    </span>
                  </button>
                  {policy.allowDemoPreview && onQuickPreviewRole && (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => onQuickPreviewRole('PARENT')}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                      <span>Xem mẫu Học bạ Phụ huynh</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Chưa có Mã PIN hoặc cần gắn SĐT/Gmail? Nhắn Zalo{' '}
              <strong className="font-mono-num text-slate-800">{siteConfig.hotlineZalo}</strong>.
            </span>
            {policy.allowDemoPreview && (
              <button
                type="button"
                onClick={onOpenRoleModal}
                className="font-bold hover:underline cursor-pointer"
                style={{ color: seasonTheme.accentPrimaryHex }}
              >
                Chọn vai trò khác
              </button>
            )}
          </div>
        </div>

        {/* Right Animated Editorial Photo Stage */}
        <div className="lg:col-span-5">
          <PortalVisualPhotoStage
            slides={PARENT_STAGE_SLIDES}
            seasonTheme={seasonTheme}
            minHeightClass="min-h-[250px] sm:min-h-[300px] lg:min-h-full"
          />
        </div>
      </div>
    </div>
  );
};

interface ClassroomAuthGateProps {
  policy: AuthPolicy;
  siteConfig: SiteConfig;
  authBusy: boolean;
  seasonTheme?: SeasonVisualTheme;
  activeSeason?: SeasonKey;
  allowVisitorPreview?: boolean;
  onPreviewSeason?: (season: SeasonKey) => void;
  zaloUrl?: string;
  onStudentLogin: (payload: {
    method: 'STUDENT_CODE' | 'PARENT_PHONE';
    studentCode?: string;
    phoneLast4?: string;
    phone?: string;
    secret?: string;
    studentId?: string;
  }) => Promise<StudentLoginResult>;
  onSignInGmail: (
    intent?: 'PARENT' | 'STUDENT' | 'TEACHER' | 'AUTO',
    studentId?: string,
  ) => Promise<StudentLoginResult | void>;
  onQuickPreviewRole?: (role: UserRole) => Promise<void>;
  onOpenQuickLookup?: () => void;
}

export const ClassroomAuthGate: React.FC<ClassroomAuthGateProps> = ({
  policy,
  siteConfig,
  authBusy,
  seasonTheme = SEASON_THEMES.AUTUMN,
  activeSeason = 'AUTUMN',
  allowVisitorPreview = false,
  onPreviewSeason,
  zaloUrl,
  onStudentLogin,
  onSignInGmail,
  onQuickPreviewRole,
  onOpenQuickLookup,
}) => {
  const [audience, setAudience] = useState<'STUDENT' | 'TEACHER'>('STUDENT');
  const [studentMethod, setStudentMethod] = useState<'STUDENT_CODE' | 'PARENT_PHONE' | 'GMAIL'>(
    'STUDENT_CODE',
  );

  const [studentCode, setStudentCode] = useState('');
  const [phoneLast4, setPhoneLast4] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentSecret, setParentSecret] = useState('');

  const [candidates, setCandidates] = useState<StudentCandidate[]>([]);
  const [candidateSource, setCandidateSource] = useState<'PARENT_PHONE' | 'GMAIL' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleStudentCodeSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    try {
      await onStudentLogin({
        method: 'STUDENT_CODE',
        studentCode,
        phoneLast4: policy.requirePhoneLast4ForStudentCode ? phoneLast4 : undefined,
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xác thực Mã số học sinh.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStudentPhoneSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await onStudentLogin({
        method: 'PARENT_PHONE',
        phone: parentPhone,
        secret: parentSecret,
      });
      if (res.requiresChildSelection && res.candidates && res.candidates.length > 0) {
        setCandidates(res.candidates);
        setCandidateSource('PARENT_PHONE');
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xác thực SĐT Phụ huynh.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePickSibling(studentId: string) {
    setSubmitting(true);
    setErrorMsg('');
    try {
      if (candidateSource === 'PARENT_PHONE') {
        await onStudentLogin({
          method: 'PARENT_PHONE',
          phone: parentPhone,
          secret: parentSecret,
          studentId,
        });
      } else if (candidateSource === 'GMAIL') {
        await onSignInGmail('STUDENT', studentId);
      }
      setCandidates([]);
      setCandidateSource(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể vào lớp cho học sinh đã chọn.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStudentGmailClick() {
    setErrorMsg('');
    try {
      const res = await onSignInGmail('STUDENT');
      if (res && res.requiresChildSelection && res.candidates && res.candidates.length > 0) {
        setCandidates(res.candidates);
        setCandidateSource('GMAIL');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Đăng nhập Gmail vào lớp chưa thành công.';
      if (!msg.includes('popup-closed-by-user')) setErrorMsg(msg);
    }
  }

  async function handleTeacherGmailClick() {
    setErrorMsg('');
    try {
      await onSignInGmail('TEACHER');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Đăng nhập Gmail Giáo viên chưa thành công.';
      if (!msg.includes('popup-closed-by-user')) setErrorMsg(msg);
    }
  }

  return (
    <section
      className={`${seasonTheme.surfaceTintClass} border-b ${seasonTheme.cardBorderClass} relative overflow-hidden`}
    >
      <PortalSeasonalBackdropMotif theme={seasonTheme} />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-10 sm:pt-7 sm:pb-12 relative z-10 space-y-5">
        {onPreviewSeason && (
          <PortalSeasonalTopBar
            seasonTheme={seasonTheme}
            activeSeason={activeSeason}
            allowVisitorPreview={allowVisitorPreview}
            onPreviewSeason={onPreviewSeason}
            shareTitle={`${siteConfig.centerName} — Cổng Vào Lớp`}
            shareText="Tra Thời khóa biểu, Vào lớp nhanh 3 giây và luyện đề chuẩn GDPT 2018 tại Trung Tâm Nhân Trí."
            zaloUrl={zaloUrl}
          />
        )}

        {/* Editorial 2-Column Classroom Auth Stage */}
        <div
          className={`rounded-2xl overflow-hidden border ${seasonTheme.heroFrameBorderClass} bg-white shadow-xl shadow-slate-900/10`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Left Auth Controls */}
            <div className="lg:col-span-7 p-5 sm:p-8 lg:p-9 flex flex-col justify-between space-y-6">
              <div className="space-y-5">
                {/* Gate Header + Audience Switch */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
                  <div className="space-y-1 min-w-0">
                    <p
                      className="text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5"
                      style={{ color: seasonTheme.accentPrimaryHex }}
                    >
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>Cổng Vào Lớp · Học sinh &amp; Giáo viên</span>
                    </p>
                    <h1 className="text-xl sm:text-2xl lg:text-[26px] font-extrabold tracking-tight text-slate-950 leading-tight">
                      Vào Thời khóa biểu, Phòng học &amp; Kho đề GDPT 2018
                    </h1>
                  </div>

                  <div className="inline-flex p-1 bg-slate-100 border border-slate-200/80 rounded-xl shrink-0 self-start">
                    <button
                      type="button"
                      onClick={() => {
                        setAudience('STUDENT');
                        setErrorMsg('');
                        setCandidates([]);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                        audience === 'STUDENT'
                          ? 'text-white shadow-xs'
                          : 'text-slate-700 hover:text-slate-950'
                      }`}
                      style={
                        audience === 'STUDENT'
                          ? { backgroundColor: seasonTheme.accentPrimaryHex }
                          : undefined
                      }
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>Học sinh</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAudience('TEACHER');
                        setErrorMsg('');
                        setCandidates([]);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                        audience === 'TEACHER'
                          ? 'text-white shadow-xs'
                          : 'text-slate-700 hover:text-slate-950'
                      }`}
                      style={
                        audience === 'TEACHER'
                          ? { backgroundColor: seasonTheme.accentPrimaryHex }
                          : undefined
                      }
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Giáo viên / QL</span>
                    </button>
                  </div>
                </div>

                {onOpenQuickLookup && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-amber-50/90 border border-amber-200/90">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-800 flex items-center justify-center shrink-0">
                        <DoorOpen className="w-4 h-4" />
                      </div>
                      <div className="text-xs min-w-0">
                        <p className="font-extrabold text-slate-950">
                          Sắp tới giờ học — Cần biết ngay Phòng học &amp; Thầy Cô?
                        </p>
                        <p className="text-slate-600 mt-0.5 leading-relaxed">
                          Nhập nhanh Mã số học sinh để xem ca học, số phòng và giáo viên phụ trách trong 3 giây.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenQuickLookup}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-500 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                    >
                      <DoorOpen className="w-3.5 h-3.5" />
                      <span>Vào lớp nhanh (3 giây)</span>
                    </button>
                  </div>
                )}

                {errorMsg && (
                  <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs font-medium text-red-800 leading-relaxed">
                    {errorMsg}
                  </div>
                )}

                {/* Sibling Selection Step when Parent Phone / Parent Gmail has multiple children */}
                {candidates.length > 0 ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-extrabold text-slate-950">
                          Tìm thấy {candidates.length} học sinh cùng gia đình — Em chọn tên của mình:
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Hệ thống tự động lọc Thời khóa biểu và kho đề GDPT 2018 theo đúng lớp của em.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCandidates([]);
                          setCandidateSource(null);
                        }}
                        className="text-xs font-bold text-slate-600 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                      >
                        Quay lại
                      </button>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      {candidates.map((cand) => (
                        <button
                          key={cand.id}
                          type="button"
                          disabled={submitting}
                          onClick={() => handlePickSibling(cand.id)}
                          className="text-left p-4 border border-slate-200 hover:border-blue-900 hover:bg-blue-50/40 rounded-xl transition-all flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p
                              className="text-xs font-mono-num font-bold"
                              style={{ color: seasonTheme.accentPrimaryHex }}
                            >
                              {cand.code} · {cand.centerClass}
                            </p>
                            <p className="text-sm font-extrabold text-slate-950 mt-0.5 truncate">
                              {cand.fullName}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5 truncate">
                              Khối {cand.grade} · {cand.school}
                            </p>
                          </div>
                          <ArrowRight className="w-4 h-4 text-slate-500 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : audience === 'STUDENT' ? (
                  <div className="space-y-5">
                    {/* Student Method Tabs */}
                    <div className="flex flex-wrap gap-2">
                      {policy.allowStudentCodeLogin && (
                        <button
                          type="button"
                          onClick={() => {
                            setStudentMethod('STUDENT_CODE');
                            setErrorMsg('');
                          }}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer whitespace-nowrap ${
                            studentMethod === 'STUDENT_CODE'
                              ? `${seasonTheme.accentSoftBgClass} ${seasonTheme.accentTextClass} ${seasonTheme.accentBorderClass}`
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Mã số học sinh</span>
                        </button>
                      )}
                      {policy.allowStudentParentPhoneLogin && (
                        <button
                          type="button"
                          onClick={() => {
                            setStudentMethod('PARENT_PHONE');
                            setErrorMsg('');
                          }}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer whitespace-nowrap ${
                            studentMethod === 'PARENT_PHONE'
                              ? `${seasonTheme.accentSoftBgClass} ${seasonTheme.accentTextClass} ${seasonTheme.accentBorderClass}`
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>SĐT Phụ huynh</span>
                        </button>
                      )}
                      {(policy.allowStudentParentGmailLogin || policy.allowStudentPersonalGmail) && (
                        <button
                          type="button"
                          onClick={() => {
                            setStudentMethod('GMAIL');
                            setErrorMsg('');
                          }}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer whitespace-nowrap ${
                            studentMethod === 'GMAIL'
                              ? `${seasonTheme.accentSoftBgClass} ${seasonTheme.accentTextClass} ${seasonTheme.accentBorderClass}`
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>Gmail (Phụ huynh / Cá nhân)</span>
                        </button>
                      )}
                    </div>

                    {/* Method 1: Student Code */}
                    {studentMethod === 'STUDENT_CODE' && policy.allowStudentCodeLogin && (
                      <form onSubmit={handleStudentCodeSubmit} className="space-y-4">
                        <div
                          className={`grid gap-4 ${
                            policy.requirePhoneLast4ForStudentCode
                              ? 'sm:grid-cols-2'
                              : 'sm:grid-cols-1 max-w-md'
                          }`}
                        >
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1.5">
                              Mã số học sinh hoặc Mã liên kết nhanh *
                            </label>
                            <input
                              type="text"
                              required
                              value={studentCode}
                              onChange={(e) => setStudentCode(e.target.value.toUpperCase())}
                              placeholder="VD: NT-6A1-01 hoặc NT6A1H"
                              className="w-full min-h-[44px] px-3.5 text-sm font-mono-num uppercase border border-slate-300 rounded-xl bg-slate-50/40 focus:bg-white focus:outline-none focus:border-blue-900 transition-colors"
                            />
                          </div>
                          {policy.requirePhoneLast4ForStudentCode && (
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                                4 số cuối SĐT Phụ huynh *
                              </label>
                              <input
                                type="text"
                                required
                                maxLength={4}
                                value={phoneLast4}
                                onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, ''))}
                                placeholder="VD: 4412"
                                className="w-full min-h-[44px] px-3.5 text-sm font-mono-num border border-slate-300 rounded-xl bg-slate-50/40 focus:bg-white focus:outline-none focus:border-blue-900 transition-colors"
                              />
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <button
                            type="submit"
                            disabled={submitting}
                            className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 min-h-[44px] text-sm font-bold rounded-xl shadow-md disabled:opacity-60 transition-all cursor-pointer whitespace-nowrap ${seasonTheme.buttonPrimaryClass}`}
                          >
                            <GraduationCap className="w-4 h-4 shrink-0" />
                            <span>{submitting ? 'Đang kiểm tra...' : 'Xác nhận & Vào lớp'}</span>
                          </button>
                          {policy.allowDemoPreview && (
                            <button
                              type="button"
                              onClick={() => {
                                setStudentCode('NT-6A1-01');
                                setPhoneLast4('4412');
                              }}
                              className="text-xs font-bold hover:underline cursor-pointer"
                              style={{ color: seasonTheme.accentPrimaryHex }}
                            >
                              Điền mẫu thử: NT-6A1-01 (Nguyễn Phúc Hòa · 6A1)
                            </button>
                          )}
                        </div>
                      </form>
                    )}

                    {/* Method 2: Parent Phone */}
                    {studentMethod === 'PARENT_PHONE' && policy.allowStudentParentPhoneLogin && (
                      <form onSubmit={handleStudentPhoneSubmit} className="space-y-4">
                        <div className="grid sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1.5">
                              Số điện thoại Phụ huynh đã đăng ký *
                            </label>
                            <input
                              type="tel"
                              required
                              value={parentPhone}
                              onChange={(e) => setParentPhone(e.target.value)}
                              placeholder="VD: 0918204412"
                              className="w-full min-h-[44px] px-3.5 text-sm font-mono-num border border-slate-300 rounded-xl bg-slate-50/40 focus:bg-white focus:outline-none focus:border-blue-900 transition-colors"
                            />
                          </div>
                          {policy.requireParentPinOrCode && (
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                                Mã PIN gia đình hoặc Mã HS *
                              </label>
                              <input
                                type="text"
                                required
                                value={parentSecret}
                                onChange={(e) => setParentSecret(e.target.value)}
                                placeholder="VD: 123456"
                                className="w-full min-h-[44px] px-3.5 text-sm font-mono-num border border-slate-300 rounded-xl bg-slate-50/40 focus:bg-white focus:outline-none focus:border-blue-900 transition-colors"
                              />
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <button
                            type="submit"
                            disabled={submitting}
                            className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 min-h-[44px] text-sm font-bold rounded-xl shadow-md disabled:opacity-60 transition-all cursor-pointer whitespace-nowrap ${seasonTheme.buttonPrimaryClass}`}
                          >
                            <Phone className="w-4 h-4 shrink-0" />
                            <span>{submitting ? 'Đang kiểm tra...' : 'Tìm hồ sơ & Vào lớp'}</span>
                          </button>
                          {policy.allowDemoPreview && (
                            <button
                              type="button"
                              onClick={() => {
                                setParentPhone('0918204412');
                                setParentSecret('123456');
                              }}
                              className="text-xs font-bold hover:underline cursor-pointer"
                              style={{ color: seasonTheme.accentPrimaryHex }}
                            >
                              Điền mẫu thử 2 anh em (0918204412 · PIN 123456)
                            </button>
                          )}
                        </div>
                      </form>
                    )}

                    {/* Method 3: Gmail */}
                    {studentMethod === 'GMAIL' && (
                      <div className="space-y-4">
                        <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-xl text-xs text-slate-700 space-y-1.5 leading-relaxed">
                          <p className="font-extrabold text-slate-900">
                            Quy định sử dụng Gmail vào lớp tại Nhân Trí:
                          </p>
                          <p>
                            • <strong>Gmail Phụ huynh:</strong> Áp dụng cho mọi khối lớp (nếu gia đình có nhiều con, hệ thống hiện danh sách để chọn tên).
                          </p>
                          <p>
                            • <strong>Gmail cá nhân Học sinh:</strong>{' '}
                            {policy.allowStudentPersonalGmail
                              ? `Áp dụng cho học sinh từ Lớp ${policy.minGradeForPersonalGmail} trở lên (đã gắn Gmail trong hồ sơ) hoặc khi trung tâm kích hoạt.`
                              : 'Hiện trung tâm chỉ mở đăng nhập bằng Mã số học sinh hoặc Gmail Phụ huynh.'}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={handleStudentGmailClick}
                            className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 min-h-[44px] text-sm font-bold rounded-xl shadow-md disabled:opacity-60 transition-all cursor-pointer whitespace-nowrap ${seasonTheme.buttonPrimaryClass}`}
                          >
                            <LogIn className="w-4 h-4 shrink-0" />
                            <span>
                              {authBusy ? 'Đang kết nối Google...' : 'Đăng nhập Gmail để vào lớp'}
                            </span>
                          </button>
                          {policy.allowDemoPreview && onQuickPreviewRole && (
                            <button
                              type="button"
                              disabled={authBusy}
                              onClick={() => onQuickPreviewRole('STUDENT')}
                              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer whitespace-nowrap"
                            >
                              <span>Xem thử vai trò Học sinh</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Teacher / Staff Sign-In Tab */
                  <div className="space-y-4">
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      Giáo viên đứng lớp, Tổ Trả kiểm bài và Ban Quản trị sử dụng tài khoản Google đã được Trung tâm cấp quyền để mở Thời khóa biểu đứng lớp, điểm danh, nhập điểm và quản lý học vụ.
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={handleTeacherGmailClick}
                        className={`inline-flex items-center justify-center gap-2 px-5 min-h-[44px] w-full sm:w-auto text-sm font-bold rounded-xl shadow-md disabled:opacity-60 transition-all cursor-pointer whitespace-nowrap ${seasonTheme.buttonPrimaryClass}`}
                      >
                        <LogIn className="w-4 h-4 shrink-0" />
                        <span>
                          {authBusy
                            ? 'Đang mở xác thực Google...'
                            : 'Đăng nhập tài khoản Giáo viên / Quản trị'}
                        </span>
                      </button>
                      {policy.allowDemoPreview && onQuickPreviewRole && (
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={() => onQuickPreviewRole('TEACHER')}
                          className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] w-full sm:w-auto text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer whitespace-nowrap"
                        >
                          <span>Xem thử vai trò Giáo viên</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Cần cấp lại Mã HS hoặc Mã PIN? Liên hệ Zalo{' '}
                  <strong className="font-mono-num text-slate-800">{siteConfig.hotlineZalo}</strong>.
                </span>
                <span className="font-mono-num text-slate-400">
                  Ngưỡng Gmail cá nhân HS: Lớp {policy.minGradeForPersonalGmail}+
                </span>
              </div>
            </div>

            {/* Right Animated Classroom Visual Stage */}
            <div className="lg:col-span-5">
              <PortalVisualPhotoStage
                slides={CLASSROOM_STAGE_SLIDES}
                seasonTheme={seasonTheme}
                minHeightClass="min-h-[260px] sm:min-h-[320px] lg:min-h-full"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
