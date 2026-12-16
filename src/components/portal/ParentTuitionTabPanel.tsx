import React, { useMemo, useState } from 'react';
import { Copy, CreditCard, Link2, Printer, Users } from 'lucide-react';
import type { AuthUser, FamilyProfile, SiteConfig, Student, TuitionRecord } from '../../types';
import { apiRequest, formatVnd } from '../../lib/api';
import { buildTuitionTransferMemo, buildVietQrUrl } from '../../lib/vietqr';
import { buildParentReferralUrl } from '../../lib/referralAttribution';

export interface FamilyBillingSummary {
  records: TuitionRecord[];
  totalAmount: number;
  totalPaid: number;
  totalRemaining: number;
  unpaidChildren: TuitionRecord[];
}

export interface ParentTuitionTabPanelProps {
  focusedStudent: Student;
  parentStudentsCount: number;
  focusedTuition: TuitionRecord[];
  parentFamily: FamilyProfile | null;
  familyBillingSummary: FamilyBillingSummary;
  currentUser: AuthUser;
  siteConfig: SiteConfig;
  onRefreshWorkspace?: () => Promise<void>;
  onOpenCms: (tab?: string) => void;
  onOpenPrintDoc: (doc: { title: string; fileName: string; html: string }) => void;
}

export const ParentTuitionTabPanel: React.FC<ParentTuitionTabPanelProps> = ({
  focusedStudent,
  parentStudentsCount,
  focusedTuition,
  parentFamily,
  familyBillingSummary,
  currentUser,
  siteConfig,
  onRefreshWorkspace,
  onOpenCms,
  onOpenPrintDoc,
}) => {
  const hasFamilyOption =
    familyBillingSummary.records.length > 0 &&
    (parentStudentsCount > 1 || Boolean(parentFamily));

  const [billingMode, setBillingMode] = useState<'SINGLE' | 'FAMILY'>('SINGLE');
  const [transferBusyId, setTransferBusyId] = useState<string | null>(null);
  const [transferNotice, setTransferNotice] = useState('');
  const [qrCopiedField, setQrCopiedField] = useState('');
  const [referralCopied, setReferralCopied] = useState<'LINK' | 'ZALO' | null>(null);
  const [parentFeedbackSent, setParentFeedbackSent] = useState('');
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [parentFeedbackForm, setParentFeedbackForm] = useState({
    authorName: '',
    phone: '',
    subject: '',
    message: '',
  });

  const activeBillingMode: 'SINGLE' | 'FAMILY' = hasFamilyOption ? billingMode : 'SINGLE';

  const familyMemo = useMemo(
    () =>
      buildTuitionTransferMemo(
        'GIADINH',
        parentFamily?.parentName || currentUser.name || 'PHUHUYNH',
      ),
    [parentFamily?.parentName, currentUser.name],
  );

  const referralInfo = useMemo(() => {
    const cleanCode = String(focusedStudent.code || 'PH')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 16);
    const displayRefCode = cleanCode.startsWith('REF-') ? cleanCode : `REF-${cleanCode || 'PH'}`;
    const refUrl = buildParentReferralUrl(focusedStudent.code);
    const shareText = `Mình đang cho bé học tại Trung Tâm Nhân Trí Long Xuyên (nhóm nhỏ 6–7 em, kèm trả bài sát sao). Mời gia đình bạn đăng ký học thử miễn phí qua link giới thiệu này để cùng nhận ưu đãi học phí nhé: ${refUrl}`;
    return { displayRefCode, refUrl, shareText };
  }, [focusedStudent.code]);

  async function handleReportTransfer(tuitionId: string) {
    setTransferBusyId(tuitionId);
    setTransferNotice('');
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/v1/tuition/${tuitionId}/confirm-transfer`,
        {
          method: 'POST',
          body: JSON.stringify({ paymentMethod: 'VIETQR' }),
        },
      );
      setTransferNotice(res.message);
      if (onRefreshWorkspace) await onRefreshWorkspace();
    } catch (err: unknown) {
      setTransferNotice(
        err instanceof Error ? err.message : 'Không thể gửi báo đã chuyển khoản ngay lúc này.',
      );
    } finally {
      setTransferBusyId(null);
    }
  }

  async function handleSendParentFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (!parentFeedbackForm.authorName || !parentFeedbackForm.message) return;
    setFeedbackBusy(true);
    try {
      await apiRequest('/api/v1/tickets', {
        method: 'POST',
        body: JSON.stringify({
          authorName: parentFeedbackForm.authorName,
          phone: parentFeedbackForm.phone,
          category: 'FEEDBACK',
          subject: parentFeedbackForm.subject || 'Góp ý / Trao đổi từ Cổng Phụ huynh',
          message: parentFeedbackForm.message,
        }),
      });
      setParentFeedbackSent('Đã gửi thông điệp tới Ban Học vụ Trung Tâm Nhân Trí.');
      setParentFeedbackForm({ authorName: '', phone: '', subject: '', message: '' });
    } catch {
      setParentFeedbackSent(
        'Không thể gửi ngay lúc này, vui lòng liên hệ trực tiếp Zalo trung tâm.',
      );
    } finally {
      setFeedbackBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-7 space-y-5">
        {siteConfig.enableOnlinePayment && (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-950 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-blue-900 shrink-0" />
                <span>Học phí &amp; Chuyển khoản VietQR</span>
              </h3>
              <button
                type="button"
                onClick={() => onOpenCms('tuition')}
                className="min-h-[44px] px-3 text-xs font-semibold text-blue-900 hover:bg-blue-50 rounded-lg cursor-pointer"
              >
                Chi tiết
              </button>
            </div>

            {hasFamilyOption && (
              <div
                role="tablist"
                aria-label="Chế độ thanh toán học phí"
                className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 border border-slate-200 rounded-xl"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeBillingMode === 'SINGLE'}
                  onClick={() => setBillingMode('SINGLE')}
                  className={`min-h-[44px] px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    activeBillingMode === 'SINGLE'
                      ? 'bg-blue-900 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white/70'
                  }`}
                >
                  Đóng riêng từng con
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeBillingMode === 'FAMILY'}
                  onClick={() => setBillingMode('FAMILY')}
                  className={`min-h-[44px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    activeBillingMode === 'FAMILY'
                      ? 'bg-blue-900 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white/70'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>Gộp gia đình ({parentStudentsCount})</span>
                </button>
              </div>
            )}

            {activeBillingMode === 'SINGLE' ? (
              <div className="space-y-3.5">
                {focusedTuition.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl">
                    Hiện chưa có phiếu học phí nào cho em {focusedStudent.fullName}.
                  </p>
                ) : (
                  focusedTuition.map((t) => {
                    const due = Math.max(0, t.totalAmount - t.paidAmount);
                    const memo = buildTuitionTransferMemo(t.centerClass, t.studentName);
                    const qrSrc =
                      due > 0
                        ? buildVietQrUrl({
                            bankName: siteConfig.bankName,
                            accountNo: siteConfig.bankAccount,
                            accountName: siteConfig.bankOwner,
                            amount: due,
                            memo,
                          })
                        : '';
                    return (
                      <div
                        key={t.id}
                        className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">
                            {t.studentName} · {t.monthLabel}
                          </span>
                          <span
                            className={`font-bold shrink-0 ${
                              t.status === 'PAID'
                                ? 'text-emerald-700'
                                : t.status === 'OVERDUE'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {t.status === 'PAID'
                              ? 'Đã hoàn tất'
                              : t.status === 'OVERDUE'
                                ? 'Quá hạn'
                                : 'Sắp đến hạn'}
                          </span>
                        </div>
                        <div className="flex justify-between font-mono-num text-sm font-extrabold text-slate-950">
                          <span>{due > 0 ? 'Còn cần đóng:' : 'Tổng học phí:'}</span>
                          <span>{formatVnd(due > 0 ? due : t.totalAmount)}</span>
                        </div>
                        {t.discountAmount > 0 && (
                          <p className="text-[11px] text-emerald-700 font-mono-num">
                            Đã ưu đãi{' '}
                            {[
                              t.siblingDiscountPercent
                                ? `-${t.siblingDiscountPercent}% nhiều con`
                                : null,
                              t.annualDiscountPercent
                                ? `-${t.annualDiscountPercent}% đóng 12 tháng`
                                : t.billingCycle === 'ANNUAL_12M'
                                  ? '-10% đóng 12 tháng'
                                  : null,
                            ]
                              .filter(Boolean)
                              .join(' + ')}
                            : -{formatVnd(t.discountAmount)} (trên học phí chính)
                          </p>
                        )}

                        {due > 0 && qrSrc && (
                          <div className="pt-3 border-t border-slate-200 space-y-3">
                            <div className="w-44 mx-auto bg-white p-1.5 rounded-xl border border-slate-200">
                              <img
                                src={qrSrc}
                                alt={`Mã VietQR đóng học phí ${t.studentName}`}
                                loading="lazy"
                                className="w-full h-auto rounded"
                              />
                            </div>
                            <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl pl-3 pr-1.5 py-1">
                              <span className="font-mono-num text-[11px] font-semibold text-blue-950 truncate">
                                {memo}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(memo);
                                  setQrCopiedField(t.id);
                                  setTimeout(() => setQrCopiedField(''), 2000);
                                }}
                                className="min-h-[44px] px-3 text-xs font-bold text-blue-900 hover:bg-blue-50 rounded-lg shrink-0 cursor-pointer"
                              >
                                {qrCopiedField === t.id ? 'Đã chép' : 'Chép ND'}
                              </button>
                            </div>
                            <button
                              type="button"
                              disabled={transferBusyId === t.id}
                              onClick={() => handleReportTransfer(t.id)}
                              className="w-full min-h-[44px] px-4 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-xl cursor-pointer"
                            >
                              {transferBusyId === t.id
                                ? 'Đang gửi thông báo...'
                                : 'Tôi đã chuyển khoản — Báo Ban Học vụ đối soát'}
                            </button>
                          </div>
                        )}

                        <div className="pt-1 flex justify-end">
                          <button
                            type="button"
                            onClick={async () => {
                              const { buildTuitionReceiptDocumentHtml } = await import(
                                '../../lib/brandedDocumentExporter'
                              );
                              onOpenPrintDoc({
                                title:
                                  t.status === 'PAID'
                                    ? `Biên nhận Học phí — ${t.studentName}`
                                    : `Phiếu Học phí — ${t.studentName}`,
                                fileName: `HocPhi_NhanTri_${t.id.slice(0, 8)}.html`,
                                html: buildTuitionReceiptDocumentHtml({
                                  record: t,
                                  siteConfig,
                                }),
                              });
                            }}
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 text-xs font-semibold text-blue-950 bg-white hover:bg-blue-50 border border-blue-200 rounded-xl cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>
                              {t.status === 'PAID'
                                ? 'In / Tải Biên nhận (Logo)'
                                : 'In / Tải Phiếu học phí (Logo)'}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                  <div>
                    <p className="text-xs font-semibold text-blue-900">
                      Tổng hợp Học phí Gia đình ({parentStudentsCount} học sinh)
                    </p>
                    <p className="text-sm font-extrabold text-slate-950 mt-0.5">
                      {parentFamily?.parentName || currentUser.name}
                    </p>
                    {parentFamily && parentFamily.siblingDiscountPercent > 0 && (
                      <p className="text-xs font-semibold text-emerald-700 mt-0.5">
                        Ưu đãi nhiều con -{parentFamily.siblingDiscountPercent}% trên học phí chính
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500">Tổng còn cần đóng cả gia đình</p>
                    <p
                      className={`font-mono-num text-lg font-extrabold ${
                        familyBillingSummary.totalRemaining > 0
                          ? 'text-red-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatVnd(familyBillingSummary.totalRemaining)}
                    </p>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-2.5">
                  {familyBillingSummary.records.map((rec) => {
                    const due = Math.max(0, rec.totalAmount - rec.paidAmount);
                    return (
                      <div
                        key={rec.id}
                        className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-950 truncate">
                            {rec.studentName}
                          </span>
                          <span
                            className={`font-semibold shrink-0 ${
                              due === 0 ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {due === 0 ? 'Đã đóng' : 'Chưa đóng'}
                          </span>
                        </div>
                        <p className="text-slate-500">
                          {rec.centerClass} · {rec.monthLabel}
                        </p>
                        <p className="font-mono-num font-bold text-slate-900">
                          {due > 0
                            ? `Còn: ${formatVnd(due)}`
                            : `Đã thu: ${formatVnd(rec.paidAmount)}`}
                        </p>
                        {rec.discountAmount > 0 && (
                          <p className="text-[11px] text-emerald-700 font-mono-num">
                            Đã giảm: -{formatVnd(rec.discountAmount)}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {familyBillingSummary.totalRemaining > 0 && (
                  <div className="flex flex-col sm:flex-row items-center gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                    <div className="w-44 bg-white p-1.5 rounded-xl border border-slate-200 shrink-0">
                      <img
                        src={buildVietQrUrl({
                          bankName: siteConfig.bankName,
                          accountNo: siteConfig.bankAccount,
                          accountName: siteConfig.bankOwner,
                          amount: familyBillingSummary.totalRemaining,
                          memo: familyMemo,
                        })}
                        alt="Mã VietQR thanh toán học phí gộp cả gia đình"
                        loading="lazy"
                        className="w-full h-auto rounded"
                      />
                    </div>
                    <div className="text-xs text-slate-700 space-y-2 flex-1 w-full">
                      <p className="font-bold text-slate-950">
                        Chuyển khoản 1 lần cho cả {familyBillingSummary.unpaidChildren.length} con
                      </p>
                      <p>
                        Số tiền:{' '}
                        <strong className="font-mono-num text-blue-950">
                          {formatVnd(familyBillingSummary.totalRemaining)}
                        </strong>
                      </p>
                      <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl pl-3 pr-1.5 py-1">
                        <span className="font-mono-num text-[11px] font-bold text-blue-950 truncate">
                          {familyMemo}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(familyMemo);
                            setQrCopiedField('FAMILY_MEMO');
                            setTimeout(() => setQrCopiedField(''), 2000);
                          }}
                          className="min-h-[44px] px-3 text-xs font-bold text-blue-900 hover:bg-blue-50 rounded-lg shrink-0 cursor-pointer"
                        >
                          {qrCopiedField === 'FAMILY_MEMO' ? 'Đã chép' : 'Chép ND'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {transferNotice && (
              <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                {transferNotice}
              </p>
            )}

            <div className="p-3.5 bg-blue-50/60 border border-blue-100 rounded-xl text-xs space-y-1 text-slate-700">
              <p className="font-bold text-blue-950">Thông tin chuyển khoản chính thức</p>
              <p>
                Ngân hàng: <span className="font-semibold">{siteConfig.bankName}</span>
              </p>
              <p>
                Số tài khoản:{' '}
                <span className="font-mono-num font-bold text-slate-950">
                  {siteConfig.bankAccount}
                </span>
              </p>
              <p>
                Chủ tài khoản: <span className="font-semibold">{siteConfig.bankOwner}</span>
              </p>
              <p>
                Ví MoMo / ZaloPay:{' '}
                <span className="font-mono-num font-semibold">{siteConfig.momoPhone}</span>
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-5 space-y-5">
        <div className="bg-blue-50/80 border border-blue-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900">
                Chương trình tri ân Phụ huynh Nhân Trí
              </p>
              <h3 className="text-sm font-extrabold text-slate-950 mt-0.5">
                Mời bạn học cùng — Nhận ưu đãi học phí
              </h3>
            </div>
            <span className="font-mono-num text-xs font-extrabold text-blue-950 bg-white border border-blue-200 rounded-lg px-2.5 py-1">
              {referralInfo.displayRefCode}
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Chia sẻ đường link giới thiệu riêng của gia đình em{' '}
            <strong>{focusedStudent.fullName}</strong>. Khi phụ huynh bạn bè đăng ký học thử qua
            link này, hệ thống tự động ghi nhận mã ưu đãi cho cả hai gia đình.
          </p>
          <div className="bg-white border border-blue-200 rounded-xl px-3 py-2.5 text-xs font-mono-num text-slate-800 break-all">
            {referralInfo.refUrl}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(referralInfo.refUrl);
                setReferralCopied('LINK');
                window.setTimeout(() => setReferralCopied(null), 2400);
              }}
              className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{referralCopied === 'LINK' ? 'Đã chép link mời!' : 'Chép link giới thiệu'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(referralInfo.shareText);
                setReferralCopied('ZALO');
                window.setTimeout(() => setReferralCopied(null), 2400);
              }}
              className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-white border border-blue-300 hover:bg-blue-100 text-blue-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{referralCopied === 'ZALO' ? 'Đã chép mẫu Zalo!' : 'Chép lời mời gửi Zalo'}</span>
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSendParentFeedback}
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3"
        >
          <h3 className="text-sm font-extrabold text-slate-950">
            Gửi góp ý / Xin phép nghỉ / Đổi ca học
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              required
              type="text"
              value={parentFeedbackForm.authorName}
              onChange={(e) =>
                setParentFeedbackForm({
                  ...parentFeedbackForm,
                  authorName: e.target.value,
                })
              }
              placeholder="Họ tên phụ huynh *"
              className="min-h-[44px] px-3 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
            />
            <input
              type="tel"
              value={parentFeedbackForm.phone}
              onChange={(e) =>
                setParentFeedbackForm({
                  ...parentFeedbackForm,
                  phone: e.target.value,
                })
              }
              placeholder="SĐT Zalo"
              className="min-h-[44px] px-3 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
            />
          </div>
          <input
            type="text"
            value={parentFeedbackForm.subject}
            onChange={(e) =>
              setParentFeedbackForm({
                ...parentFeedbackForm,
                subject: e.target.value,
              })
            }
            placeholder="Tiêu đề (VD: Xin học bù tối thứ 4)"
            className="w-full min-h-[44px] px-3 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
          />
          <textarea
            required
            rows={3}
            value={parentFeedbackForm.message}
            onChange={(e) =>
              setParentFeedbackForm({
                ...parentFeedbackForm,
                message: e.target.value,
              })
            }
            placeholder="Nội dung nhắn gửi tới thầy cô..."
            className="w-full p-3 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
          />
          {parentFeedbackSent && (
            <p className="text-xs text-emerald-700 font-medium">{parentFeedbackSent}</p>
          )}
          <button
            type="submit"
            disabled={feedbackBusy}
            className="w-full min-h-[44px] py-2 text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-xl cursor-pointer"
          >
            {feedbackBusy ? 'Đang gửi...' : 'Gửi tới Ban Học vụ'}
          </button>
        </form>
      </div>
    </div>
  );
};
