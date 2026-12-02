import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Headphones,
  KeyRound,
  Lock,
  LockOpen,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import { SahlLogo } from './SahlLogo';
import { OwnerLicenseModal } from './OwnerLicenseModal';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';
import { resolveSupportInfo } from './SupportAndTourModal';
import { formatLicenseDateTime, formatRemainingDuration } from '../shared/licenseUtils';
import { LOGIN_THEME_PALETTE, resolveAppBranding } from '../utils/appBranding';

export function LoginScreen() {
  const {
    db,
    licenseStatus,
    deviceStatus,
    currentDeviceInfo,
    login,
    refreshDb,
    activateCurrentDevice,
    showToast,
  } = useSahl();
  const [activationCodeInput, setActivationCodeInput] = useState('');
  const [activatingDevice, setActivatingDevice] = useState(false);
  const [activationError, setActivationError] = useState('');
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const activeUsers = db ? db.users.filter((u) => u.isActive !== false) : [];
  const selectedUser = activeUsers.find((u) => u.id === selectedUserId) || activeUsers[0] || null;

  useEffect(() => {
    refreshDb();
  }, [refreshDb]);

  useEffect(() => {
    if (activeUsers.length && (!selectedUserId || !activeUsers.some((u) => u.id === selectedUserId))) {
      setSelectedUserId(activeUsers[0].id);
    }
  }, [db, activeUsers, selectedUserId]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setUserDropdownOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const handleSelectUser = (userId: string) => {
    setSelectedUserId(userId);
    setPassword('');
    setUserDropdownOpen(false);
    const chosen = activeUsers.find((u) => u.id === userId);
    if (chosen?.password) {
      setTimeout(() => passwordInputRef.current?.focus(), 30);
    }
  };

  const handleLogin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selectedUserId) return;
    setSubmitting(true);
    await login(selectedUserId, password);
    setSubmitting(false);
  };

  if (!db) {
    return (
      <div className="min-h-screen sahl-start-bg-light flex items-center justify-center text-slate-700 text-lg font-bold">
        جاري تحميل البرنامج...
      </div>
    );
  }

  const { appName, appShortName, logoLabel, appSubtitle, logoColorKey } = resolveAppBranding(
    db.settings
  );
  const palette = LOGIN_THEME_PALETTE[logoColorKey] || LOGIN_THEME_PALETTE.emerald;

  return (
    <div className="min-h-screen sahl-start-bg-light flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[980px] bg-white rounded-3xl border border-slate-200/90 shadow-[0_24px_64px_rgba(15,23,42,0.11)] overflow-hidden">
        {/* Top Brand Hero Header */}
        <header
          className={`${palette.headerBg} text-white px-7 sm:px-11 py-7 sm:py-8 relative overflow-hidden`}
        >
          <div className="absolute -top-12 -left-12 w-48 h-48 rounded-full bg-white/10 pointer-events-none" />
          <div className="absolute -bottom-16 left-24 w-40 h-40 rounded-full bg-black/10 pointer-events-none" />

          <div className="relative flex items-center justify-start gap-5">
            <div className="flex items-center gap-5 sm:gap-6">
              <SahlLogo
                size="lg"
                label={logoLabel}
                className="sm:w-28 sm:h-28 rounded-2xl shadow-xl ring-2 ring-white/25 shrink-0"
              />
              <div className="text-right space-y-1.5">
                <p className="text-sm sm:text-base font-semibold text-white/85">
                  أهلاً وسهلاً بك في
                </p>
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                  {appName}
                </h1>
                <p className="text-sm sm:text-base text-white/90 font-medium leading-relaxed">
                  {appSubtitle}
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Login Form Body OR Device Copy-Protection Lock OR License Expired Lock */}
        {!deviceStatus.isAuthorized ? (
          <div className="bg-white px-7 sm:px-11 py-10 sm:py-12 text-center space-y-5">
            <div className="w-20 h-20 mx-auto rounded-2xl bg-amber-50 border-2 border-amber-300 flex items-center justify-center text-amber-700 shadow-xs">
              <Lock className="w-10 h-10" strokeWidth={2.2} />
            </div>

            <div className="max-w-lg mx-auto space-y-2">
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                {deviceStatus.reason === 'host_mismatch'
                  ? 'تم اكتشاف تشغيل النسخة على جهاز كمبيوتر غير مرخص'
                  : 'هذا الجهاز غير مفعل لتشغيل البرنامج'}
              </h2>
              <p className="text-sm font-semibold text-slate-600 leading-relaxed">
                {deviceStatus.message}
              </p>
            </div>

            <div className="max-w-md mx-auto bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 text-right">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 font-bold">معرف الجهاز (أرسله لصاحب التطبيق):</span>
                <span className="text-slate-500">{currentDeviceInfo.platform}</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={currentDeviceInfo.deviceId}
                  dir="ltr"
                  className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono-num font-extrabold text-slate-900 text-center"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(currentDeviceInfo.deviceId);
                      showToast('تم نسخ معرف الجهاز');
                    } catch {
                      showToast(`معرف الجهاز: ${currentDeviceInfo.deviceId}`, 'info');
                    }
                  }}
                  className="bg-white hover:bg-slate-100 border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>نسخ</span>
                </button>
              </div>

              {deviceStatus.reason !== 'host_mismatch' && (
                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <label className="block text-xs font-bold text-slate-800">
                    لديك كود تفعيل من صاحب التطبيق؟ أدخله هنا:
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={activationCodeInput}
                      onChange={(e) => {
                        setActivationCodeInput(e.target.value.toUpperCase());
                        setActivationError('');
                      }}
                      placeholder="ACT-XXXX-XXXX-XXXX"
                      dir="ltr"
                      className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono-num text-center"
                    />
                    <button
                      type="button"
                      disabled={activatingDevice || !activationCodeInput.trim()}
                      onClick={async () => {
                        setActivatingDevice(true);
                        setActivationError('');
                        const res = await activateCurrentDevice({
                          activationCode: activationCodeInput.trim(),
                        });
                        setActivatingDevice(false);
                        if (!res.ok) {
                          setActivationError(res.error || 'كود التفعيل غير صحيح');
                        } else {
                          setActivationCodeInput('');
                        }
                      }}
                      className="bg-[#12A154] hover:bg-[#0E8F4B] disabled:opacity-50 text-white rounded-lg px-4 py-2 text-xs font-bold cursor-pointer shrink-0"
                    >
                      {activatingDevice ? 'جاري التفعيل...' : 'تفعيل الجهاز'}
                    </button>
                  </div>
                  {activationError && (
                    <p className="text-xs font-bold text-rose-600">{activationError}</p>
                  )}
                </div>
              )}

              {licenseStatus.ownerPhone && (
                <div className="text-xs text-slate-600 pt-1">
                  رقم صاحب التطبيق للتفعيل:{' '}
                  <strong className="text-slate-900 font-mono-num" dir="ltr">
                    {licenseStatus.ownerPhone}
                  </strong>
                </div>
              )}
              <div className="text-[11px] text-emerald-700 font-bold">
                ملاحظة: جميع البيانات محفوظة ولن تتأثر؛ يفتح البرنامج مباشرة بعد التفعيل.
              </div>
            </div>

            <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setOwnerModalOpen(true)}
                className="inline-flex items-center gap-2 bg-[#0F172A] hover:bg-slate-800 text-white px-6 py-3 rounded-xl text-sm font-bold shadow-md cursor-pointer transition-colors"
              >
                <KeyRound className="w-4 h-4 text-amber-400" />
                <span>دخول صاحب التطبيق لتفعيل الجهاز</span>
              </button>
            </div>
          </div>
        ) : licenseStatus.isLocked ? (
          <div className="bg-white px-7 sm:px-11 py-10 sm:py-12 text-center space-y-6">
            <div className="w-20 h-20 mx-auto rounded-2xl bg-rose-50 border-2 border-rose-200 flex items-center justify-center text-rose-600 shadow-xs">
              <ShieldAlert className="w-11 h-11" strokeWidth={2} />
            </div>

            <div className="max-w-lg mx-auto space-y-2">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-rose-700">
                {licenseStatus.forceLocked
                  ? 'تم إيقاف التطبيق مؤقتاً من قِبل المالك'
                  : 'انتهت مدة صلاحية تشغيل التطبيق'}
              </h2>
              <p className="text-sm sm:text-base font-semibold text-slate-700 leading-relaxed">
                {licenseStatus.lockMessage}
              </p>
            </div>

            <div className="max-w-md mx-auto bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-1.5">
              {licenseStatus.expiresAt && (
                <div>
                  موعد انتهاء الصلاحية:{' '}
                  <strong className="text-slate-900 font-mono-num">
                    {formatLicenseDateTime(licenseStatus.expiresAt)}
                  </strong>
                </div>
              )}
              {licenseStatus.ownerPhone && (
                <div>
                  للتواصل وتجديد الصلاحية:{' '}
                  <strong className="text-slate-900 font-mono-num" dir="ltr">
                    {licenseStatus.ownerPhone}
                  </strong>
                </div>
              )}
              <div className="pt-1 text-emerald-700 font-bold">
                ملاحظة: جميع الفواتير والأصناف والحسابات محفوظة بالكامل ولن يُمسح أي شيء؛ يستأنف العمل عليها فور تجديد الصلاحية.
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setOwnerModalOpen(true)}
                className="inline-flex items-center gap-2 bg-[#0F172A] hover:bg-slate-800 text-white px-6 py-3 rounded-xl text-sm font-bold shadow-md cursor-pointer transition-colors"
              >
                <KeyRound className="w-4 h-4 text-amber-400" />
                <span>دخول صاحب التطبيق لتجديد الصلاحية</span>
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={handleLogin} className="bg-white px-7 sm:px-11 py-8 sm:py-10">
          {licenseStatus.enabled && licenseStatus.showRemainingToUsers && licenseStatus.expiresAt && (
            <div className="mb-6 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-amber-900">
              <div className="flex items-center gap-2 font-bold">
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  صلاحية تشغيل التطبيق سارية حتى:{' '}
                  <span className="font-mono-num">{formatLicenseDateTime(licenseStatus.expiresAt)}</span>
                </span>
              </div>
              <span className="font-mono-num font-bold text-amber-800">
                المتبقي: {formatRemainingDuration(licenseStatus.remainingMs)}
              </span>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 items-stretch">
            {/* Right Column: User Dropdown & Password */}
            <div className="md:col-span-7 flex flex-col justify-center gap-6">
              {/* User Selector Dropdown */}
              <div ref={dropdownRef} className="relative">
                <div className="flex items-center justify-between mb-2">
                  <label
                    htmlFor="login-user-dropdown"
                    className="text-sm sm:text-base font-bold text-slate-800"
                  >
                    اختر المستخدم
                  </label>
                  <span className="text-xs sm:text-sm font-medium text-slate-400 tabular-nums">
                    {activeUsers.length} مستخدم متاح
                  </span>
                </div>

                <button
                  id="login-user-dropdown"
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={userDropdownOpen}
                  onClick={() => setUserDropdownOpen((prev) => !prev)}
                  className={`w-full h-14 px-4 rounded-xl border bg-slate-50/70 hover:bg-white text-right transition-all flex items-center justify-between gap-3 cursor-pointer focus:outline-none focus:ring-2 ${
                    userDropdownOpen
                      ? `bg-white border-slate-400 ring-2 ring-slate-200`
                      : `border-slate-300 ${palette.focusRing}`
                  }`}
                >
                  {selectedUser ? (
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-full ${palette.avatarBg} text-white text-sm font-extrabold flex items-center justify-center shrink-0`}
                      >
                        {selectedUser.username.slice(0, 2)}
                      </span>
                      <div className="min-w-0 text-right">
                        <div className="text-base font-bold text-slate-900 truncate">
                          {selectedUser.username}
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-1.5">
                          <span>
                            {selectedUser.permissions.general.manageProgram ? 'مدير النظام' : 'مستخدم'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {selectedUser.password ? 'بكلمة سر' : 'بدون كلمة سر'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <span className="text-base text-slate-400">لا يوجد مستخدمون مفعلون</span>
                  )}

                  <ChevronDown
                    className={`w-5 h-5 text-slate-500 shrink-0 transition-transform duration-200 ${
                      userDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {userDropdownOpen && (
                  <ul
                    role="listbox"
                    aria-label="قائمة مستخدمي البرنامج"
                    className="absolute right-0 left-0 top-full mt-1.5 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-30 max-h-64 overflow-y-auto"
                  >
                    {activeUsers.length > 0 ? (
                      activeUsers.map((user) => {
                        const isSelected = user.id === selectedUser?.id;
                        const isAdmin = Boolean(user.permissions.general.manageProgram);
                        return (
                          <li key={user.id} role="option" aria-selected={isSelected}>
                            <button
                              type="button"
                              onClick={() => handleSelectUser(user.id)}
                              className={`w-full px-4 py-3 text-right flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                                isSelected
                                  ? `${palette.softBg} text-slate-900 font-bold`
                                  : 'text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-center gap-3.5 min-w-0">
                                <span
                                  className={`w-9 h-9 rounded-full text-sm font-extrabold flex items-center justify-center shrink-0 ${
                                    isSelected
                                      ? `${palette.avatarBg} text-white`
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {user.username.slice(0, 2)}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-base font-bold truncate">{user.username}</div>
                                  <div className="text-xs text-slate-500 flex items-center gap-1.5">
                                    <span>{isAdmin ? 'مدير النظام' : 'مستخدم'}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{user.password ? 'محمي بكلمة سر' : 'بدون كلمة سر'}</span>
                                  </div>
                                </div>
                              </div>

                              {isSelected && (
                                <Check className={`w-4 h-4 shrink-0 ${palette.iconText}`} />
                              )}
                            </button>
                          </li>
                        );
                      })
                    ) : (
                      <li className="px-4 py-3 text-center text-sm text-slate-500">
                        لا يوجد مستخدمون متاحون حالياً
                      </li>
                    )}
                  </ul>
                )}
              </div>

              {/* Password Field */}
              <div>
                <label
                  htmlFor="login-password-input"
                  className="block text-sm sm:text-base font-bold text-slate-800 mb-2"
                >
                  كلمة السر
                </label>
                <div className="relative">
                  <Lock className="w-5 h-5 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password-input"
                    ref={passwordInputRef}
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      selectedUser && !selectedUser.password
                        ? 'اضغط دخول مباشرة (بدون كلمة سر)'
                        : 'أدخل كلمة السر...'
                    }
                    className={`w-full h-14 pr-11 pl-11 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all ${palette.focusRing}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-2.5 flex items-center gap-1.5">
                  <ShieldCheck className={`w-4 h-4 shrink-0 ${palette.iconText}`} />
                  <span>
                    {selectedUser && !selectedUser.password
                      ? 'المستخدم المختار لا يتطلب كلمة سر — اضغط دخول النظام مباشرة.'
                      : 'أدخل كلمة السر الخاصة بالمستخدم (كاشير افتراضى: 123).'}
                  </span>
                </p>
              </div>
            </div>

            {/* Left Column: Primary Login Action */}
            <div className="md:col-span-5 flex items-stretch">
              <button
                type="submit"
                disabled={submitting || !selectedUser}
                className={`group w-full min-h-[208px] rounded-2xl ${palette.ctaBg} ${palette.ctaShadow} text-white p-7 hover:brightness-105 active:scale-[0.99] disabled:opacity-60 transition-all flex flex-col items-center justify-center gap-3.5 cursor-pointer relative overflow-hidden`}
              >
                <div className="absolute -bottom-8 -left-8 w-32 h-32 rounded-full bg-white/10 pointer-events-none" />
                <div className="w-20 h-20 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center group-hover:scale-105 transition-transform">
                  <LockOpen className="w-9 h-9 text-white" strokeWidth={2} />
                </div>
                <div className="text-center space-y-1.5">
                  <span className="block text-2xl font-extrabold tracking-wide whitespace-nowrap">
                    {submitting ? 'جاري الدخول...' : 'دخول النظام'}
                  </span>
                  <span className="block text-sm text-white/85 font-medium">
                    {selectedUser ? `الدخول بحساب: ${selectedUser.username}` : 'اختر مستخدماً أولاً'}
                  </span>
                </div>
              </button>
            </div>
          </div>
        </form>
        )}

        {/* Clean Balanced Utility Footer Bar */}
        <footer className="bg-slate-50/95 border-t border-slate-200/80 px-6 sm:px-11 py-4 sm:py-5 flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
          {!licenseStatus.isLocked && deviceStatus.isAuthorized && (
            <button
              type="button"
              onClick={() => setSupportModalOpen(true)}
              className="h-10 bg-white hover:bg-slate-100 text-slate-700 px-4 rounded-xl text-xs sm:text-sm font-bold border border-slate-200/90 shadow-2xs cursor-pointer flex items-center gap-2 transition-all hover:border-slate-300 whitespace-nowrap shrink-0"
            >
              <Headphones className={`w-4 h-4 ${palette.iconText}`} />
              <span>الدعم الفنى</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setOwnerModalOpen(true)}
            className="h-10 bg-white hover:bg-amber-50 text-slate-700 hover:text-amber-900 hover:border-amber-300/80 px-4 rounded-xl text-xs sm:text-sm font-bold border border-slate-200/90 shadow-2xs cursor-pointer flex items-center gap-2 transition-all whitespace-nowrap shrink-0"
          >
            <KeyRound className="w-4 h-4 text-amber-600" />
            <span>صلاحية التطبيق والحماية</span>
          </button>
          <PWAInstallButton variant="footer" />
          <OfflineIndicator />
        </footer>
      </div>

      <p className="mt-5 text-xs sm:text-sm text-slate-500 font-medium flex items-center gap-1.5">
        <UserCheck className="w-4 h-4 text-slate-400" />
        <span>يتم مزامنة قائمة المستخدمين وشعار التطبيق تلقائياً من إعدادات البرنامج</span>
      </p>

      {/* Technical Support Modal */}
      {supportModalOpen && (() => {
        const supportInfo = resolveSupportInfo(db.settings.supportInfo);
        const hasAnyContact = Boolean(
          supportInfo.website || supportInfo.email || supportInfo.phone || supportInfo.whatsapp
        );
        return (
          <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center z-50 p-4">
            <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
              <div className={`${palette.headerBg} text-white px-5 py-3.5 flex items-center justify-between`}>
                <h3 className="font-bold text-base">
                  الدعم الفنى — {appShortName}
                </h3>
                <button
                  type="button"
                  onClick={() => setSupportModalOpen(false)}
                  className="hover:bg-white/20 p-1 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 text-sm text-slate-700 space-y-2">
                <p className="font-bold text-slate-900 text-base">{appName}</p>
                {supportInfo.website && (
                  <p>
                    الموقع الإلكترونى:{' '}
                    <span dir="ltr" className="font-mono-num text-slate-900">
                      {supportInfo.website}
                    </span>
                  </p>
                )}
                {supportInfo.email && (
                  <p>
                    البريد الإلكترونى:{' '}
                    <span dir="ltr" className="font-mono-num text-slate-900">
                      {supportInfo.email}
                    </span>
                  </p>
                )}
                {supportInfo.phone && (
                  <p>
                    هاتف الدعم الفنى:{' '}
                    <span dir="ltr" className="font-mono-num text-slate-900">
                      {supportInfo.phone}
                    </span>
                  </p>
                )}
                {supportInfo.whatsapp && supportInfo.whatsapp !== supportInfo.phone && (
                  <p>
                    واتساب الدعم الفنى:{' '}
                    <span dir="ltr" className="font-mono-num text-slate-900">
                      {supportInfo.whatsapp}
                    </span>
                  </p>
                )}
                {!hasAnyContact && (
                  <p className="text-xs text-slate-500">
                    لم يتم تسجيل بيانات تواصل للدعم الفنى في الإعدادات.
                  </p>
                )}
              </div>
              <div className="bg-slate-50 border-t border-slate-200 px-5 py-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSupportModalOpen(false)}
                  className="bg-white border border-slate-300 rounded-xl px-4 py-1.5 text-sm font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      <OwnerLicenseModal open={ownerModalOpen} onClose={() => setOwnerModalOpen(false)} />
    </div>
  );
}
