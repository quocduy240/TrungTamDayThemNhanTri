import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  GraduationCap,
  Search,
  ShoppingBag,
  UserPlus,
  Users,
} from 'lucide-react';
import type { CoursePackage, ProspectRegistrationMeta } from '../types';
import {
  lookupPublicProspectStatus,
  registerPublicProspect,
  type PublicProspectStatusResponse,
} from '../lib/api';

interface ProspectRegistrationPanelProps {
  courses: CoursePackage[];
  onProceedToCoursePurchase: (prospect: ProspectRegistrationMeta) => void;
  onSwitchToLogin: () => void;
}

export const ProspectRegistrationPanel: React.FC<ProspectRegistrationPanelProps> = ({
  courses,
  onProceedToCoursePurchase,
  onSwitchToLogin,
}) => {
  const [subMode, setSubMode] = useState<'REGISTER' | 'STATUS'>('REGISTER');
  const [applicantRole, setApplicantRole] = useState<'PARENT' | 'STUDENT'>('PARENT');
  const [studentName, setStudentName] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [email, setEmail] = useState('');
  const [grade, setGrade] = useState<number>(6);
  const [school, setSchool] = useState('');
  const [courseId, setCourseId] = useState<string>('');
  const [note, setNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [createdProspect, setCreatedProspect] = useState<ProspectRegistrationMeta | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Status lookup state
  const [lookupCode, setLookupCode] = useState('');
  const [lookupPhoneLast4, setLookupPhoneLast4] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupResult, setLookupResult] = useState<PublicProspectStatusResponse['status'] | null>(
    null,
  );

  const recommendedCourseId = useMemo(() => {
    if (courseId) return courseId;
    const targetLevel = grade <= 5 ? 'CAP_1' : grade <= 9 ? 'CAP_2' : 'CAP_3';
    return courses.find((c) => c.level === targetLevel)?.id || courses[0]?.id || '';
  }, [courseId, courses, grade]);

  async function handleSubmitRegister(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (studentName.trim().length < 2) {
      setErrorMsg('Vui lòng nhập đầy đủ họ tên học sinh.');
      return;
    }
    if (parentPhone.replace(/\D/g, '').length < 8) {
      setErrorMsg('Vui lòng nhập số điện thoại / Zalo hợp lệ (tối thiểu 8 chữ số).');
      return;
    }
    setSubmitting(true);
    try {
      const res = await registerPublicProspect({
        applicantRole,
        studentName: studentName.trim(),
        parentName: parentName.trim() || undefined,
        parentPhone: parentPhone.trim(),
        email: email.trim() || undefined,
        grade,
        school: school.trim() || undefined,
        courseId: courseId || recommendedCourseId || undefined,
        note: note.trim() || undefined,
      });
      setCreatedProspect(res.prospect);
      setLookupCode(res.trackingCode);
      const last4 = res.prospect.parentPhone.replace(/\D/g, '').slice(-4);
      if (last4.length === 4) setLookupPhoneLast4(last4);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể gửi đăng ký. Vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLookupStatus(e: React.FormEvent) {
    e.preventDefault();
    setLookupError('');
    setLookupResult(null);
    const cleanCode = lookupCode.trim().toUpperCase();
    const cleanLast4 = lookupPhoneLast4.replace(/\D/g, '').slice(-4);
    if (!cleanCode || cleanLast4.length !== 4) {
      setLookupError('Vui lòng nhập Mã hồ sơ (DK-...) và đúng 4 số cuối điện thoại.');
      return;
    }
    setLookupBusy(true);
    try {
      const res = await lookupPublicProspectStatus(cleanCode, cleanLast4);
      setLookupResult(res.status);
    } catch (err: unknown) {
      setLookupError(
        err instanceof Error
          ? err.message
          : 'Không tìm thấy hồ sơ khớp Mã đăng ký và 4 số cuối SĐT.',
      );
    } finally {
      setLookupBusy(false);
    }
  }

  if (createdProspect && subMode === 'REGISTER') {
    return (
      <div className="space-y-4">
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-bold text-emerald-950">
                Đã tiếp nhận hồ sơ đăng ký mới
              </p>
              <p className="text-xs text-emerald-900 leading-relaxed">
                Thông tin của{' '}
                <strong>
                  {createdProspect.applicantRole === 'PARENT' ? 'Phụ huynh & em ' : 'Học sinh '}
                  {createdProspect.studentName}
                </strong>{' '}
                đã được lưu vào hệ thống. Bạn có thể chọn khóa học ngay bây giờ hoặc đợi Ban Quản trị phê duyệt để kích hoạt tài khoản chính thức.
              </p>
            </div>
          </div>

          <div className="bg-white border border-emerald-200 rounded-lg p-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium text-slate-500">Mã hồ sơ theo dõi</p>
              <p className="text-base font-extrabold font-mono-num tracking-wider text-slate-950">
                {createdProspect.trackingCode}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(createdProspect.trackingCode);
                setCopiedCode(true);
                setTimeout(() => setCopiedCode(false), 2000);
              }}
              className="min-h-[40px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              {copiedCode ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Đã chép</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Sao chép</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs text-slate-700 pt-1">
            <div>
              <span className="text-slate-500">Khối lớp:</span>{' '}
              <strong className="font-mono-num text-slate-900">Lớp {createdProspect.grade}</strong>
            </div>
            <div>
              <span className="text-slate-500">SĐT/Zalo:</span>{' '}
              <strong className="font-mono-num text-slate-900">{createdProspect.parentPhone}</strong>
            </div>
            {(createdProspect.email || createdProspect.studentEmail) && (
              <div className="col-span-2 truncate">
                <span className="text-slate-500">Gmail nhận quyền:</span>{' '}
                <strong className="text-slate-900">
                  {createdProspect.email || createdProspect.studentEmail}
                </strong>
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onProceedToCoursePurchase(createdProspect)}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer transition-colors"
        >
          <ShoppingBag className="w-4 h-4 shrink-0" />
          <span>Chọn &amp; Đăng ký mua khóa học ngay</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>

        <div className="flex items-center justify-between gap-2 pt-1 text-xs">
          <button
            type="button"
            onClick={() => setSubMode('STATUS')}
            className="min-h-[40px] font-semibold text-blue-900 hover:underline cursor-pointer"
          >
            Kiểm tra trạng thái phê duyệt
          </button>
          <button
            type="button"
            onClick={() => setCreatedProspect(null)}
            className="min-h-[40px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            Đăng ký thêm hồ sơ khác
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Sub-mode switcher: Register vs Track Status */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubMode('REGISTER')}
            className={`min-h-[36px] px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              subMode === 'REGISTER'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Tạo hồ sơ mới
          </button>
          <button
            type="button"
            onClick={() => setSubMode('STATUS')}
            className={`min-h-[36px] px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              subMode === 'STATUS'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Tra cứu trạng thái duyệt
          </button>
        </div>
      </div>

      {subMode === 'REGISTER' ? (
        <form onSubmit={handleSubmitRegister} className="space-y-3.5">
          {/* Role selector */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Bạn đăng ký với vai trò
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setApplicantRole('PARENT')}
                className={`min-h-[44px] px-3 py-2 rounded-lg border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                  applicantRole === 'PARENT'
                    ? 'border-blue-900 bg-blue-50 text-blue-950'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Users className="w-4 h-4 shrink-0 text-blue-900" />
                <div>
                  <p className="text-xs font-bold leading-tight">Phụ huynh mới</p>
                  <p className="text-[11px] text-slate-500">Đăng ký học cho con</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setApplicantRole('STUDENT')}
                className={`min-h-[44px] px-3 py-2 rounded-lg border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                  applicantRole === 'STUDENT'
                    ? 'border-blue-900 bg-blue-50 text-blue-950'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <GraduationCap className="w-4 h-4 shrink-0 text-blue-900" />
                <div>
                  <p className="text-xs font-bold leading-tight">Học sinh mới</p>
                  <p className="text-[11px] text-slate-500">Tự đăng ký ghi danh</p>
                </div>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Họ và tên Học sinh <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="VD: Nguyễn Minh Khôi"
                className="w-full min-h-[44px] px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Khối lớp <span className="text-red-600">*</span>
              </label>
              <select
                value={grade}
                onChange={(e) => setGrade(Number(e.target.value))}
                className="w-full min-h-[44px] px-2.5 text-sm font-mono-num bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((g) => (
                  <option key={g} value={g}>
                    Lớp {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Họ tên Phụ huynh {applicantRole === 'PARENT' && <span className="text-red-600">*</span>}
              </label>
              <input
                type="text"
                required={applicantRole === 'PARENT'}
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                placeholder="VD: Chị Lan / Anh Minh"
                className="w-full min-h-[44px] px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                SĐT / Zalo liên hệ <span className="text-red-600">*</span>
              </label>
              <input
                type="tel"
                required
                value={parentPhone}
                onChange={(e) => setParentPhone(e.target.value)}
                placeholder="09xx xxx xxx"
                className="w-full min-h-[44px] px-3 text-sm font-mono-num bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Gmail đăng nhập (khuyến khích)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tenban@gmail.com"
                className="w-full min-h-[44px] px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Trường đang học
              </label>
              <input
                type="text"
                value={school}
                onChange={(e) => setSchool(e.target.value)}
                placeholder="VD: THCS Lý Thường Kiệt"
                className="w-full min-h-[44px] px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              />
            </div>
          </div>

          {courses.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Khóa học quan tâm (dùng khi đăng ký mua khóa học)
              </label>
              <select
                value={courseId || recommendedCourseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="w-full min-h-[44px] px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Ghi chú nhu cầu (Bán trú, Đưa rước, Môn trọng tâm...)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Cần học thêm Toán + Tiếng Anh và ăn bán trú"
              className="w-full min-h-[44px] px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
            />
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Thông tin đăng ký được dùng để chọn mua khóa học nhanh và chuyển thành hồ sơ Học sinh / Phụ huynh chính thức ngay khi Ban Quản trị Trung tâm phê duyệt.
          </p>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer transition-colors"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>{submitting ? 'Đang gửi hồ sơ...' : 'Đăng ký hồ sơ mới'}</span>
          </button>
        </form>
      ) : (
        <div className="space-y-3.5">
          <form onSubmit={handleLookupStatus} className="space-y-3">
            <p className="text-xs text-slate-600 leading-relaxed">
              Nhập <strong>Mã hồ sơ (DK-...)</strong> và <strong>4 số cuối SĐT</strong> đã đăng ký để kiểm tra kết quả phê duyệt từ Trung tâm.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mã hồ sơ
                </label>
                <input
                  type="text"
                  value={lookupCode}
                  onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
                  placeholder="VD: DK-8A2F4C"
                  className="w-full min-h-[44px] px-3 text-sm font-mono-num uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  4 số cuối SĐT
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={lookupPhoneLast4}
                  onChange={(e) =>
                    setLookupPhoneLast4(e.target.value.replace(/\D/g, '').slice(0, 4))
                  }
                  placeholder="VD: 6444"
                  className="w-full min-h-[44px] px-3 text-sm font-mono-num bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                />
              </div>
            </div>

            {lookupError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                {lookupError}
              </div>
            )}

            <button
              type="submit"
              disabled={lookupBusy}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg cursor-pointer"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span>{lookupBusy ? 'Đang kiểm tra...' : 'Kiểm tra trạng thái'}</span>
            </button>
          </form>

          {lookupResult && (
            <div
              className={`p-4 rounded-xl border space-y-2.5 ${
                lookupResult.approvalStatus === 'APPROVED'
                  ? 'bg-emerald-50 border-emerald-200'
                  : 'bg-amber-50 border-amber-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {lookupResult.approvalStatus === 'APPROVED' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                )}
                <p
                  className={`text-xs font-bold ${
                    lookupResult.approvalStatus === 'APPROVED'
                      ? 'text-emerald-950'
                      : 'text-amber-950'
                  }`}
                >
                  {lookupResult.approvalStatus === 'APPROVED'
                    ? 'Đã phê duyệt thành hồ sơ chính thức'
                    : 'Đang chờ Ban Quản trị phê duyệt'}
                </p>
              </div>
              <div className="text-xs text-slate-700 space-y-1">
                <p>
                  Học sinh: <strong>{lookupResult.studentName}</strong> (Lớp {lookupResult.grade})
                </p>
                {lookupResult.convertedStudentCode && (
                  <p>
                    Mã học sinh chính thức:{' '}
                    <strong className="font-mono-num text-blue-950">
                      {lookupResult.convertedStudentCode}
                    </strong>
                    {lookupResult.convertedCenterClass
                      ? ` · ${lookupResult.convertedCenterClass}`
                      : ''}
                  </p>
                )}
                {lookupResult.provisionedEmail && (
                  <p>
                    Gmail đăng nhập: <strong>{lookupResult.provisionedEmail}</strong>
                  </p>
                )}
              </div>

              {lookupResult.approvalStatus === 'APPROVED' ? (
                <button
                  type="button"
                  onClick={onSwitchToLogin}
                  className="w-full min-h-[40px] px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  Chuyển sang Đăng nhập ngay
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onProceedToCoursePurchase({
                      trackingCode: lookupResult.trackingCode,
                      applicantRole: lookupResult.applicantRole,
                      studentName: lookupResult.studentName,
                      parentName: lookupResult.parentName,
                      parentPhone: '',
                      grade: lookupResult.grade,
                      school: lookupResult.school,
                      courseId: lookupResult.courseId,
                      courseTitle: lookupResult.courseTitle,
                      approvalStatus: lookupResult.approvalStatus,
                    })
                  }
                  className="w-full min-h-[40px] px-3 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  Chọn &amp; Đăng ký mua khóa học ngay
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
