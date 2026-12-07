import React, { useState } from 'react';
import { ArrowLeft, KeyRound, LogIn, LogOut, ShieldCheck } from 'lucide-react';
import type { AuthUser, SiteConfig } from '../types';
import { BrandLogo } from './BrandLogo';

interface CmsAuthGuardViewProps {
  siteConfig: SiteConfig;
  currentUser: AuthUser | null;
  intendedTab: string;
  adminPasscodeConfigured: boolean;
  needsAdminClaimSetup: boolean;
  authBusy: boolean;
  authError: string;
  onSignInGmail: () => Promise<unknown>;
  onAdminPasscodeLogin: (passcode: string) => Promise<void>;
  onClaimFirstAdminPasscode: (passcode: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onReturnHome: () => void;
}

export const CmsAuthGuardView: React.FC<CmsAuthGuardViewProps> = ({
  siteConfig,
  currentUser,
  intendedTab,
  adminPasscodeConfigured,
  needsAdminClaimSetup,
  authBusy,
  authError,
  onSignInGmail,
  onAdminPasscodeLogin,
  onClaimFirstAdminPasscode,
  onLogout,
  onReturnHome,
}) => {
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(!adminPasscodeConfigured || needsAdminClaimSetup);

  const isNonStaffSignedIn =
    currentUser && !['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TEACHER'].includes(currentUser.role);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-lg shadow-slate-900/5 overflow-hidden">
        {/* Top Navy Header */}
        <div className="bg-[#0F2D52] px-6 py-6 text-white space-y-2">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" className="rounded-lg bg-white p-1 shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
                Cổng Quản trị Học vụ CMS
              </p>
              <h1 className="text-base font-extrabold truncate">{siteConfig.centerName}</h1>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Mandatory Auth Notice */}
          <div className="rounded-xl bg-blue-50/80 border border-blue-200 p-4 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700 leading-relaxed space-y-1">
              <p className="font-extrabold text-blue-950">
                Vui lòng đăng nhập tài khoản Ban Quản Trị hoặc Giáo viên được cấp quyền để truy cập CMS
              </p>
              <p className="text-slate-600">
                Sau khi xác thực, hệ thống sẽ mở thẳng phân hệ{' '}
                <strong className="font-mono-num text-blue-950">?view=cms&amp;tab={intendedTab}</strong>.
              </p>
            </div>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
              {authError}
            </div>
          )}

          {isNonStaffSignedIn ? (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                Bạn đang đăng nhập bằng tài khoản <strong>{currentUser.name}</strong> ({currentUser.role}), không thuộc quyền Ban Quản Trị hoặc Giáo viên.
              </div>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void onLogout()}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 text-sm font-bold text-white bg-rose-700 hover:bg-rose-800 rounded-xl cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Đăng xuất để đổi tài khoản Quản trị / Giáo viên</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Primary Google Sign-In */}
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void onSignInGmail()}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 text-sm font-bold text-white bg-[#0F2D52] hover:bg-blue-950 disabled:opacity-60 rounded-xl shadow-sm transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>
                  {authBusy ? 'Đang mở xác thực Google...' : 'Đăng nhập bằng Gmail Quản trị / Giáo viên'}
                </span>
              </button>

              {/* Admin Passcode Fallback / First-time Claim */}
              {showPasscode ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (passcode.trim().length < 6) return;
                    if (!adminPasscodeConfigured || needsAdminClaimSetup) {
                      void onClaimFirstAdminPasscode(passcode.trim());
                    } else {
                      void onAdminPasscodeLogin(passcode.trim());
                    }
                  }}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
                >
                  <label className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-blue-900" />
                    <span>
                      {!adminPasscodeConfigured || needsAdminClaimSetup
                        ? 'Thiết lập mật khẩu Quản trị viên lần đầu'
                        : 'Đăng nhập bằng Mật khẩu Quản trị viên dự phòng'}
                    </span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      placeholder="Nhập mật khẩu quản trị (≥ 6 ký tự)..."
                      className="flex-1 min-h-[42px] px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-900"
                    />
                    <button
                      type="submit"
                      disabled={authBusy || passcode.trim().length < 6}
                      className="min-h-[42px] px-4 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Vào CMS
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowPasscode(true)}
                  className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-blue-900 cursor-pointer"
                >
                  Sử dụng mật khẩu Quản trị viên dự phòng
                </button>
              )}
            </div>
          )}

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={onReturnHome}
              className="inline-flex items-center gap-1.5 font-bold text-slate-600 hover:text-slate-950 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại Trang chủ Nhân Trí</span>
            </button>
            <span className="font-mono-num text-slate-400">{siteConfig.hotlineZalo}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
