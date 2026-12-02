import React, { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Calculator,
  CalendarClock,
  Check,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Gem,
  HardDrive,
  Headphones,
  KeyRound,
  Laptop,
  Lock,
  Plus,
  Rocket,
  Server,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Tablet,
  Trash2,
  Unlock,
  Upload,
  Warehouse,
  X,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { AppLogoColorKey, AppLogoIconPreset } from '../types/sahl';
import { APP_LOGO_BG_MAP, SahlLogo } from './SahlLogo';
import {
  DEFAULT_SUPPORT_INFO,
  resolveAppBranding,
  resolveSupportInfo,
} from '../utils/appBranding';
import {
  DEFAULT_LOCK_MESSAGE,
  formatLicenseDateTime,
  formatRemainingDuration,
} from '../shared/licenseUtils';

export type OwnerLicenseTab = 'devices' | 'timing' | 'branding' | 'support';

interface Props {
  open: boolean;
  onClose: () => void;
  initialTab?: OwnerLicenseTab;
}

function toLocalDateInput(iso: string | null | undefined): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 30 * 86400_000);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toLocalTimeInput(iso: string | null | undefined): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 30 * 86400_000);
  if (Number.isNaN(d.getTime())) return '23:59';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function OwnerLicenseModal({ open, onClose, initialTab = 'devices' }: Props) {
  const {
    db,
    licenseStatus,
    currentDeviceInfo,
    serverHostLabel,
    verifyOwnerLicenseKey,
    updateOwnerLicense,
    generateDeviceActivationCode,
    revokeAuthorizedDevice,
    showToast,
  } = useSahl();

  const [verifiedKey, setVerifiedKey] = useState<string | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [authError, setAuthError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [activeTab, setActiveTab] = useState<OwnerLicenseTab>(initialTab);

  // Timing & Lock states
  const [enabled, setEnabled] = useState(false);
  const [forceLocked, setForceLocked] = useState(false);
  const [dateStr, setDateStr] = useState('');
  const [timeStr, setTimeStr] = useState('23:59');
  const [lockMessage, setLockMessage] = useState(DEFAULT_LOCK_MESSAGE);
  const [ownerPhone, setOwnerPhone] = useState('');
  const [showRemainingToUsers, setShowRemainingToUsers] = useState(true);
  const [newOwnerKey, setNewOwnerKey] = useState('');
  const [confirmNewKey, setConfirmNewKey] = useState('');

  // Device & Copy-Protection states
  const [deviceLockEnabled, setDeviceLockEnabled] = useState(false);
  const [hostBindingEnabled, setHostBindingEnabled] = useState(false);
  const [bindToCurrentHost, setBindToCurrentHost] = useState(false);
  const [approveCurrentDevice, setApproveCurrentDevice] = useState(true);
  const [currentDeviceLabel, setCurrentDeviceLabel] = useState('');
  const [maxDevices, setMaxDevices] = useState<number>(0);

  // App Branding states (Owner-only)
  const [appNameDraft, setAppNameDraft] = useState('');
  const [appShortNameDraft, setAppShortNameDraft] = useState('');
  const [appSubtitleDraft, setAppSubtitleDraft] = useState('');
  const [showLogoLabelDraft, setShowLogoLabelDraft] = useState(true);
  const [appLogoImageDraft, setAppLogoImageDraft] = useState('');
  const [appLogoIconDraft, setAppLogoIconDraft] = useState<AppLogoIconPreset>('default');
  const [appLogoBgColorDraft, setAppLogoBgColorDraft] = useState<AppLogoColorKey>('emerald');
  const [savingBranding, setSavingBranding] = useState(false);
  const logoFileInputRef = useRef<HTMLInputElement>(null);

  // Support Info states (Owner-only)
  const [supportWebsiteDraft, setSupportWebsiteDraft] = useState('');
  const [supportEmailDraft, setSupportEmailDraft] = useState('');
  const [supportPhoneDraft, setSupportPhoneDraft] = useState('');
  const [supportWhatsappDraft, setSupportWhatsappDraft] = useState('');
  const [savingSupport, setSavingSupport] = useState(false);

  // Remote code generator states
  const [remoteDeviceId, setRemoteDeviceId] = useState('');
  const [remoteDeviceLabel, setRemoteDeviceLabel] = useState('');
  const [generatedCode, setGeneratedCode] = useState('');
  const [generatingCode, setGeneratingCode] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [tickNow, setTickNow] = useState(() => Date.now());

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      setVerifiedKey(null);
      setKeyInput('');
      setShowKeyInput(false);
      setAuthError('');
      setNewOwnerKey('');
      setConfirmNewKey('');
      setSaveError('');
      setGeneratedCode('');
      setRemoteDeviceId('');
      setRemoteDeviceLabel('');
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    const s = db?.settings;
    const lic = s?.appLicense;
    setEnabled(Boolean(lic?.enabled));
    setForceLocked(Boolean(lic?.forceLocked));
    setDateStr(toLocalDateInput(lic?.expiresAt));
    setTimeStr(toLocalTimeInput(lic?.expiresAt));
    setLockMessage(lic?.lockMessage || DEFAULT_LOCK_MESSAGE);
    setOwnerPhone(lic?.ownerPhone || '');
    setShowRemainingToUsers(lic?.showRemainingToUsers !== false);
    setDeviceLockEnabled(Boolean(lic?.deviceLockEnabled));
    setHostBindingEnabled(Boolean(lic?.hostBindingEnabled));
    setBindToCurrentHost(false);
    setApproveCurrentDevice(true);
    setCurrentDeviceLabel(currentDeviceInfo.defaultLabel);
    setMaxDevices(Math.max(0, Number(lic?.maxDevices) || 0));
    setAppNameDraft(s?.appName || '');
    setAppShortNameDraft(s?.appShortName || '');
    setAppSubtitleDraft(s?.appSubtitle || '');
    setShowLogoLabelDraft(s?.showLogoLabel !== false);
    setAppLogoImageDraft(s?.appLogoImage || '');
    setAppLogoIconDraft(s?.appLogoIcon || 'default');
    setAppLogoBgColorDraft(s?.appLogoBgColor || 'emerald');
    const sup = resolveSupportInfo(s?.supportInfo);
    setSupportWebsiteDraft(sup.website);
    setSupportEmailDraft(sup.email);
    setSupportPhoneDraft(sup.phone);
    setSupportWhatsappDraft(sup.whatsapp);
    setActiveTab(initialTab);
  }, [open, db?.settings, currentDeviceInfo.defaultLabel, initialTab]);

  useEffect(() => {
    if (!open || !verifiedKey) return;
    const t = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [open, verifiedKey]);

  if (!open) return null;

  const authorizedDevices = db?.settings?.appLicense?.authorizedDevices || [];
  const isCurrentDeviceInList = authorizedDevices.some(
    (d) => d.deviceId === currentDeviceInfo.deviceId
  );

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim()) {
      setAuthError('يرجى إدخال كلمة سر مالك التطبيق');
      return;
    }
    setVerifying(true);
    setAuthError('');
    const res = await verifyOwnerLicenseKey(keyInput);
    setVerifying(false);
    if (!res.ok) {
      setAuthError(res.error || 'كلمة سر مالك التطبيق غير صحيحة');
      return;
    }
    setVerifiedKey(keyInput);
  };

  const applyQuickDuration = (minutesToAdd: number) => {
    const baseMs = Math.max(Date.now(), Date.parse(`${dateStr}T${timeStr}:00`) || Date.now());
    const anchor = licenseStatus.isLocked || !enabled ? Date.now() : baseMs;
    const target = new Date(anchor + minutesToAdd * 60_000);
    const iso = target.toISOString();
    setEnabled(true);
    setForceLocked(false);
    setDateStr(toLocalDateInput(iso));
    setTimeStr(toLocalTimeInput(iso));
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`تم نسخ ${label}`);
    } catch {
      showToast(`انسخ ${label}: ${text}`, 'info');
    }
  };

  const handleGenerateCode = async () => {
    if (!verifiedKey) return;
    if (!remoteDeviceId.trim()) {
      setSaveError('يرجى إدخال معرف الجهاز المطلوب توليد كود تفعيل له');
      return;
    }
    setSaveError('');
    setGeneratingCode(true);
    const res = await generateDeviceActivationCode({
      ownerKey: verifiedKey,
      targetDeviceId: remoteDeviceId.trim(),
      label: remoteDeviceLabel.trim() || undefined,
      preApprove: true,
    });
    setGeneratingCode(false);
    if (!res.ok) {
      setSaveError(res.error || 'تعذر توليد كود التفعيل');
      return;
    }
    setGeneratedCode(res.activationCode || '');
  };

  const handleRevokeDevice = async (targetDeviceId: string) => {
    if (!verifiedKey) return;
    setRevokingId(targetDeviceId);
    const res = await revokeAuthorizedDevice({
      ownerKey: verifiedKey,
      targetDeviceId,
    });
    setRevokingId(null);
    if (!res.ok) {
      setSaveError(res.error || 'تعذر إلغاء صلاحية الجهاز');
    }
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('يرجى اختيار ملف صورة صالح (PNG / JPG / SVG / WebP)', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) return;

      const img = new Image();
      img.onload = () => {
        const maxSize = 256;
        const scale = Math.min(1, maxSize / Math.max(img.width || maxSize, img.height || maxSize));
        const targetW = Math.max(32, Math.round((img.width || maxSize) * scale));
        const targetH = Math.max(32, Math.round((img.height || maxSize) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setAppLogoImageDraft(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL('image/png');
        setAppLogoImageDraft(compressed);
      };
      img.onerror = () => {
        showToast('تعذر قراءة الصورة المختارة', 'error');
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const buildBrandingPayload = () => ({
    appName: appNameDraft.trim(),
    appShortName: appShortNameDraft.trim(),
    appSubtitle: appSubtitleDraft.trim(),
    showLogoLabel: showLogoLabelDraft,
    appLogoImage: appLogoImageDraft,
    appLogoIcon: appLogoIconDraft,
    appLogoBgColor: appLogoBgColorDraft,
  });

  const handleSaveBrandingOnly = async (
    overrideBranding?: ReturnType<typeof buildBrandingPayload>
  ) => {
    if (!verifiedKey) return;
    setSaveError('');
    setSavingBranding(true);
    const res = await updateOwnerLicense(
      {
        ownerKey: verifiedKey,
        branding: overrideBranding || buildBrandingPayload(),
      },
      'تم حفظ اسم وهوية التطبيق بنجاح'
    );
    setSavingBranding(false);
    if (!res.ok) {
      setSaveError(res.error || 'تعذر حفظ اسم وهوية التطبيق');
    }
  };

  const handleResetBranding = async () => {
    setAppNameDraft('');
    setAppShortNameDraft('');
    setAppSubtitleDraft('');
    setShowLogoLabelDraft(true);
    setAppLogoImageDraft('');
    setAppLogoIconDraft('default');
    setAppLogoBgColorDraft('emerald');
    await handleSaveBrandingOnly({
      appName: '',
      appShortName: '',
      appSubtitle: '',
      showLogoLabel: true,
      appLogoImage: '',
      appLogoIcon: 'default',
      appLogoBgColor: 'emerald',
    });
  };

  const buildSupportPayload = () => ({
    website: supportWebsiteDraft.trim(),
    email: supportEmailDraft.trim(),
    phone: supportPhoneDraft.trim(),
    whatsapp: supportWhatsappDraft.trim(),
  });

  const handleSaveSupportOnly = async (
    overrideSupport?: ReturnType<typeof buildSupportPayload>
  ) => {
    if (!verifiedKey) return;
    setSaveError('');
    setSavingSupport(true);
    const res = await updateOwnerLicense(
      {
        ownerKey: verifiedKey,
        supportInfo: overrideSupport || buildSupportPayload(),
      },
      'تم حفظ بيانات الدعم الفنى بنجاح'
    );
    setSavingSupport(false);
    if (!res.ok) {
      setSaveError(res.error || 'تعذر حفظ بيانات الدعم الفنى');
    }
  };

  const handleResetSupport = async () => {
    setSupportWebsiteDraft(DEFAULT_SUPPORT_INFO.website);
    setSupportEmailDraft(DEFAULT_SUPPORT_INFO.email);
    setSupportPhoneDraft(DEFAULT_SUPPORT_INFO.phone);
    setSupportWhatsappDraft(DEFAULT_SUPPORT_INFO.whatsapp);
    await handleSaveSupportOnly({
      website: DEFAULT_SUPPORT_INFO.website,
      email: DEFAULT_SUPPORT_INFO.email,
      phone: DEFAULT_SUPPORT_INFO.phone,
      whatsapp: DEFAULT_SUPPORT_INFO.whatsapp,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifiedKey) return;
    setSaveError('');

    let expiresAtIso: string | null = null;
    if (enabled && !forceLocked) {
      if (!dateStr || !timeStr) {
        setSaveError('يرجى تحديد تاريخ ووقت انتهاء الصلاحية');
        return;
      }
      const localDate = new Date(`${dateStr}T${timeStr}:00`);
      if (Number.isNaN(localDate.getTime())) {
        setSaveError('تاريخ أو وقت الانتهاء غير صالح');
        return;
      }
      expiresAtIso = localDate.toISOString();
    } else if (enabled && dateStr && timeStr) {
      const localDate = new Date(`${dateStr}T${timeStr}:00`);
      if (!Number.isNaN(localDate.getTime())) {
        expiresAtIso = localDate.toISOString();
      }
    }

    if (newOwnerKey.trim()) {
      if (newOwnerKey.trim().length < 4) {
        setSaveError('يجب أن تكون كلمة سر المالك الجديدة 4 أحرف على الأقل');
        return;
      }
      if (newOwnerKey.trim() !== confirmNewKey.trim()) {
        setSaveError('تأكيد كلمة سر المالك الجديدة غير متطابق');
        return;
      }
    }

    setSaving(true);
    const res = await updateOwnerLicense({
      ownerKey: verifiedKey,
      enabled,
      expiresAt: expiresAtIso,
      forceLocked,
      lockMessage,
      ownerPhone,
      showRemainingToUsers,
      newOwnerKey: newOwnerKey.trim() || undefined,
      deviceLockEnabled,
      hostBindingEnabled,
      bindToCurrentHost: bindToCurrentHost || (hostBindingEnabled && !db?.settings?.appLicense?.boundHostHash),
      maxDevices,
      approveCurrentDevice: approveCurrentDevice || (deviceLockEnabled && !isCurrentDeviceInList),
      currentDeviceId: currentDeviceInfo.deviceId,
      currentDeviceLabel: currentDeviceLabel.trim() || currentDeviceInfo.defaultLabel,
      currentDevicePlatform: currentDeviceInfo.platform,
      branding: buildBrandingPayload(),
      supportInfo: buildSupportPayload(),
    });
    setSaving(false);

    if (!res.ok) {
      setSaveError(res.error || 'تعذر حفظ إعدادات الصلاحية');
      return;
    }

    onClose();
  };

  const previewTargetMs =
    enabled && dateStr && timeStr ? Date.parse(`${dateStr}T${timeStr}:00`) : NaN;
  const previewRemainingMs =
    Number.isFinite(previewTargetMs) ? Math.max(0, previewTargetMs - tickNow) : 0;

  return (
    <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center z-[90] p-4">
      <div className="bg-white w-full max-w-[680px] border border-slate-300 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-[#0F172A] text-white px-5 py-3.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" strokeWidth={2.5} />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base leading-tight">
                إدارة الصلاحية وحماية النسخ (صلاحية المالك فقط)
              </h3>
              <p className="text-[11px] text-slate-300">
                حماية الأجهزة + مدة الصلاحية + اسم وهوية التطبيق + بيانات الدعم الفنى
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white hover:bg-white/10 p-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1">
          {!verifiedKey ? (
            <form onSubmit={handleVerifySubmit} className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 p-4 flex items-start gap-3">
                <Lock className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
                <div className="text-xs text-slate-700 leading-relaxed space-y-1">
                  <div className="font-bold text-slate-900">التحقق من هوية صاحب التطبيق</div>
                  <p>
                    هذه الشاشة مخصصة لصاحب التطبيق فقط للتحكم في الأجهزة المصرح لها بتشغيل النسخة ومنع نسخها أو تشغيلها على أي كمبيوتر أو آيباد بدون إذن المالك.
                  </p>
                </div>
              </div>

              <div className="bg-emerald-50/60 border border-emerald-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-slate-600">معرف هذا الجهاز: </span>
                  <strong className="font-mono-num text-slate-900" dir="ltr">
                    {currentDeviceInfo.deviceId}
                  </strong>
                  <span className="text-slate-500 mr-2">({currentDeviceInfo.platform})</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyText(currentDeviceInfo.deviceId, 'معرف الجهاز')}
                  className="bg-white border border-slate-300 hover:bg-slate-100 px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>نسخ</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  كلمة سر المالك السرية
                </label>
                <div className="relative">
                  <input
                    type={showKeyInput ? 'text' : 'password'}
                    autoFocus
                    value={keyInput}
                    onChange={(e) => {
                      setKeyInput(e.target.value);
                      setAuthError('');
                    }}
                    placeholder="أدخل كلمة سر المالك..."
                    className="w-full border border-slate-300 focus:border-[#0F172A] px-3.5 py-2.5 pl-10 text-sm text-slate-900 focus:outline-none"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKeyInput((v) => !v)}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                  >
                    {showKeyInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {authError && (
                  <p className="mt-2 text-xs font-bold text-rose-600 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{authError}</span>
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={onClose}
                  className="bg-slate-100 hover:bg-slate-200 border border-slate-300 px-5 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={verifying}
                  className="bg-[#0F172A] hover:bg-slate-800 disabled:opacity-60 text-white px-6 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Unlock className="w-4 h-4 text-amber-400" />
                  <span>{verifying ? 'جاري التحقق...' : 'فتح لوحة المالك'}</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              {/* Sub-navigation Tabs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-slate-100 p-1 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setActiveTab('devices')}
                  className={`py-2 px-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    activeTab === 'devices'
                      ? 'bg-[#0F172A] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate">الأجهزة ({authorizedDevices.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('timing')}
                  className={`py-2 px-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    activeTab === 'timing'
                      ? 'bg-[#0F172A] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  <CalendarClock className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="truncate">مدة الصلاحية</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('branding')}
                  className={`py-2 px-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    activeTab === 'branding'
                      ? 'bg-[#0F172A] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
                  <span className="truncate">اسم التطبيق</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('support')}
                  className={`py-2 px-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    activeTab === 'support'
                      ? 'bg-[#0F172A] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  <Headphones className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span className="truncate">الدعم الفنى</span>
                </button>
              </div>

              {activeTab === 'devices' ? (
                <div className="space-y-4">
                  {/* Current PC / iPad Status & Approval */}
                  <div className="bg-slate-50 border border-slate-200 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                        {currentDeviceInfo.deviceId.startsWith('IPAD') ? (
                          <Tablet className="w-4 h-4 text-[#0284C7]" />
                        ) : (
                          <Laptop className="w-4 h-4 text-[#12A154]" />
                        )}
                        <span>الجهاز الحالي المفتوح منه الآن</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-bold border ${
                          isCurrentDeviceInList || !deviceLockEnabled
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : 'bg-rose-50 text-rose-700 border-rose-300'
                        }`}
                      >
                        {isCurrentDeviceInList
                          ? 'مُفعّل ومعتمد'
                          : deviceLockEnabled
                            ? 'غير مضاف لقائمة الأجهزة'
                            : 'مسموح (حماية الأجهزة متوقفة)'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          معرف الجهاز (Device ID)
                        </label>
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            readOnly
                            value={currentDeviceInfo.deviceId}
                            dir="ltr"
                            className="w-full bg-white border border-slate-300 px-2.5 py-1.5 text-xs font-mono-num font-bold text-slate-800"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyText(currentDeviceInfo.deviceId, 'معرف الجهاز')
                            }
                            className="bg-white hover:bg-slate-100 border border-slate-300 p-1.5 cursor-pointer"
                            title="نسخ المعرف"
                          >
                            <Copy className="w-3.5 h-3.5 text-slate-600" />
                          </button>
                        </div>
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          تسمية الجهاز (مثل: كمبيوتر الكاشير / آيباد المدير)
                        </label>
                        <input
                          type="text"
                          value={currentDeviceLabel}
                          onChange={(e) => setCurrentDeviceLabel(e.target.value)}
                          className="w-full bg-white border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                      <label className="sm:col-span-3 flex items-center gap-1.5 text-xs font-bold text-slate-800 pb-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={approveCurrentDevice}
                          onChange={(e) => setApproveCurrentDevice(e.target.checked)}
                          className="w-4 h-4 accent-[#12A154]"
                        />
                        <span>اعتماد هذا الجهاز</span>
                      </label>
                    </div>
                  </div>

                  {/* Copy Protection Toggles */}
                  <div className="space-y-2.5">
                    <label className="flex items-start justify-between gap-3 p-3 border border-emerald-300 bg-emerald-50/50 cursor-pointer">
                      <div className="space-y-0.5">
                        <div className="text-xs font-extrabold text-emerald-950 flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-[#12A154]" />
                          <span>حصر التشغيل على الأجهزة المصرح لها فقط (كمبيوتر وآيباد)</span>
                        </div>
                        <p className="text-[11px] text-emerald-800">
                          عند التفعيل، أي جهاز كمبيوتر أو آيباد جديد يفتح التطبيق أو يثبته سيُقفل فوراً ولا يعمل إلا بموافقة المالك أو كود تفعيل صادر منك.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={deviceLockEnabled}
                        onChange={(e) => setDeviceLockEnabled(e.target.checked)}
                        className="w-4 h-4 accent-[#12A154] mt-1 shrink-0"
                      />
                    </label>

                    <div className="p-3 border border-sky-200 bg-sky-50/50 space-y-2">
                      <label className="flex items-start justify-between gap-3 cursor-pointer">
                        <div className="space-y-0.5">
                          <div className="text-xs font-extrabold text-sky-950 flex items-center gap-1.5">
                            <HardDrive className="w-4 h-4 text-[#0284C7]" />
                            <span>ربط النسخة وقاعدة البيانات بجهاز السيرفر الحالي (منع النسخ)</span>
                          </div>
                          <p className="text-[11px] text-sky-800">
                            إذا نسخ أي شخص مجلد البرنامج أو قاعدة البيانات إلى جهاز كمبيوتر آخر، يتعرف النظام على تغير الجهاز ويوقف التشغيل تماماً لحين تدخل المالك.
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={hostBindingEnabled}
                          onChange={(e) => setHostBindingEnabled(e.target.checked)}
                          className="w-4 h-4 accent-[#0284C7] mt-1 shrink-0"
                        />
                      </label>
                      {hostBindingEnabled && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-sky-200/80 text-[11px]">
                          <div className="text-slate-700 flex items-center gap-1.5">
                            <Server className="w-3.5 h-3.5 text-sky-700" />
                            <span>
                              الجهاز المرتبط:{' '}
                              <strong className="font-mono-num" dir="ltr">
                                {db?.settings?.appLicense?.boundHostLabel || serverHostLabel || 'الجهاز الحالي'}
                              </strong>
                            </span>
                          </div>
                          <label className="flex items-center gap-1.5 font-bold text-sky-900 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={bindToCurrentHost}
                              onChange={(e) => setBindToCurrentHost(e.target.checked)}
                              className="w-3.5 h-3.5 accent-[#0284C7]"
                            />
                            <span>تحديث الربط على هذا السيرفر عند الحفظ</span>
                          </label>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Max Devices Limit */}
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 p-3">
                    <div className="text-xs">
                      <div className="font-bold text-slate-900">الحد الأقصى للأجهزة المسموح بتفعيلها</div>
                      <div className="text-[11px] text-slate-500">
                        حدد كم جهاز كمبيوتر أو آيباد يمكنهم تشغيل هذه النسخة (0 = مفتوح حسب موافقة المالك)
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[0, 1, 2, 3, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setMaxDevices(n)}
                          className={`px-2.5 py-1 text-xs font-bold border cursor-pointer ${
                            maxDevices === n
                              ? 'bg-[#0F172A] text-white border-slate-900'
                              : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-300'
                          }`}
                        >
                          {n === 0 ? 'مفتوح' : n}
                        </button>
                      ))}
                      <input
                        type="number"
                        min={0}
                        max={999}
                        value={maxDevices}
                        onChange={(e) => setMaxDevices(Math.max(0, Number(e.target.value) || 0))}
                        className="w-16 border border-slate-300 px-2 py-1 text-xs text-center font-mono-num"
                      />
                    </div>
                  </div>

                  {/* Remote Activation Code Generator */}
                  <div className="bg-amber-50/60 border border-amber-200 p-3.5 space-y-2.5">
                    <div className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-amber-700" />
                      <span>توليد كود تفعيل عن بُعد لجهاز كمبيوتر أو آيباد جديد</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={remoteDeviceId}
                        onChange={(e) => setRemoteDeviceId(e.target.value.toUpperCase())}
                        placeholder="معرف الجهاز (مثال: IPAD-4F2A-8C10-12B9)"
                        dir="ltr"
                        className="sm:col-span-5 bg-white border border-slate-300 px-2.5 py-1.5 text-xs font-mono-num"
                      />
                      <input
                        type="text"
                        value={remoteDeviceLabel}
                        onChange={(e) => setRemoteDeviceLabel(e.target.value)}
                        placeholder="اسم الجهاز (اختياري: آيباد المحاسب)"
                        className="sm:col-span-4 bg-white border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={generatingCode}
                        onClick={() => void handleGenerateCode()}
                        className="sm:col-span-3 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white px-3 py-1.5 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{generatingCode ? 'جاري التوليد...' : 'توليد واعتماد'}</span>
                      </button>
                    </div>
                    {generatedCode && (
                      <div className="bg-white border border-amber-300 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="text-slate-600">كود التفعيل الخاص بهذا الجهاز: </span>
                          <strong className="font-mono-num text-emerald-700 text-sm" dir="ltr">
                            {generatedCode}
                          </strong>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyText(generatedCode, 'كود التفعيل')}
                          className="bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900 px-3 py-1 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>نسخ الكود</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Authorized Devices Table */}
                  <div className="border border-slate-200 overflow-hidden">
                    <div className="bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800 flex items-center justify-between">
                      <span>الأجهزة المصرح لها بتشغيل التطبيق ({authorizedDevices.length})</span>
                      {maxDevices > 0 && (
                        <span className="font-mono-num text-[11px] text-slate-600">
                          الحد: {authorizedDevices.length} / {maxDevices}
                        </span>
                      )}
                    </div>
                    {authorizedDevices.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500">
                        لا توجد أجهزة مسجلة بعد. عند تفعيل الحماية سيتم اعتماد جهازك الحالي تلقائياً.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200 max-h-44 overflow-y-auto">
                        {authorizedDevices.map((dev) => {
                          const isThisDevice = dev.deviceId === currentDeviceInfo.deviceId;
                          return (
                            <div
                              key={dev.deviceId}
                              className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-white"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                  <span>{dev.label}</span>
                                  {isThisDevice && (
                                    <span className="bg-emerald-100 text-emerald-800 px-1.5 py-0.2 text-[10px] font-bold">
                                      جهازك الحالي
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                                  <span className="font-mono-num" dir="ltr">
                                    {dev.deviceId}
                                  </span>
                                  <span>· {dev.platform}</span>
                                  <span>· فُعّل: {formatLicenseDateTime(dev.approvedAt)}</span>
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={revokingId === dev.deviceId}
                                onClick={() => void handleRevokeDevice(dev.deviceId)}
                                className="text-rose-600 hover:bg-rose-50 border border-rose-200 px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>إلغاء</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ) : activeTab === 'timing' ? (
                <>
                  {/* Current status summary */}
                  <div
                    className={`p-3.5 border flex items-center justify-between gap-3 ${
                      forceLocked
                        ? 'bg-rose-50 border-rose-300 text-rose-900'
                        : !enabled
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : previewRemainingMs > 0
                            ? 'bg-sky-50 border-sky-300 text-sky-900'
                            : 'bg-rose-50 border-rose-300 text-rose-900'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {forceLocked || (enabled && previewRemainingMs <= 0) ? (
                        <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
                      ) : (
                        <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                      )}
                      <div className="text-xs">
                        <div className="font-bold">
                          {forceLocked
                            ? 'الحالة بعد الحفظ: مقفل يدوياً فوراً'
                            : !enabled
                              ? 'الحالة بعد الحفظ: مفتوح دائماً بدون انتهاء'
                              : previewRemainingMs > 0
                                ? `الحالة بعد الحفظ: مفعل حتى ${formatLicenseDateTime(new Date(previewTargetMs).toISOString())}`
                                : 'تنبيه: الموعد المحدد منتهي — سيظل التطبيق مقفلاً'}
                        </div>
                        {enabled && !forceLocked && previewRemainingMs > 0 && (
                          <div className="text-[11px] opacity-85 mt-0.5 font-mono-num">
                            المدة المتبقية: {formatRemainingDuration(previewRemainingMs)}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Mode Selector */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEnabled(true);
                        setForceLocked(false);
                      }}
                      className={`p-3 border text-right cursor-pointer transition-colors ${
                        enabled && !forceLocked
                          ? 'bg-emerald-50 border-[#12A154] text-emerald-950'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <CalendarClock className="w-4 h-4 text-[#12A154]" />
                        <span>تحديد مدة وتاريخ انتهاء</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        يتوقف التطبيق تلقائياً عند حلول الموعد
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEnabled(false);
                        setForceLocked(false);
                      }}
                      className={`p-3 border text-right cursor-pointer transition-colors ${
                        !enabled && !forceLocked
                          ? 'bg-sky-50 border-sky-600 text-sky-950'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <Unlock className="w-4 h-4 text-sky-600" />
                        <span>تشغيل مفتوح بدون انتهاء</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        يعمل التطبيق بشكل دائم دون تاريخ إغلاق
                      </div>
                    </button>
                  </div>

                  {/* Date/Time + Quick extend presets */}
                  {enabled && !forceLocked && (
                    <div className="bg-slate-50 border border-slate-200 p-3.5 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-800 mb-1">
                            تاريخ انتهاء الصلاحية
                          </label>
                          <input
                            type="date"
                            value={dateStr}
                            onChange={(e) => setDateStr(e.target.value)}
                            className="w-full border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono-num"
                            dir="ltr"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-800 mb-1">
                            وقت الانتهاء (بالدقيقة)
                          </label>
                          <input
                            type="time"
                            value={timeStr}
                            onChange={(e) => setTimeStr(e.target.value)}
                            className="w-full border border-slate-300 bg-white px-3 py-1.5 text-sm font-mono-num"
                            dir="ltr"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-bold text-slate-600 mb-1.5 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          <span>ضبط أو تمديد سريع:</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { label: '+5 دقائق', mins: 5 },
                            { label: '+1 ساعة', mins: 60 },
                            { label: '+24 ساعة', mins: 24 * 60 },
                            { label: '+7 أيام', mins: 7 * 24 * 60 },
                            { label: '+30 يوم', mins: 30 * 24 * 60 },
                            { label: '+3 شهور', mins: 90 * 24 * 60 },
                            { label: '+1 سنة', mins: 365 * 24 * 60 },
                          ].map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => applyQuickDuration(preset.mins)}
                              className="bg-white hover:bg-emerald-50 border border-slate-300 hover:border-[#12A154] px-2.5 py-1 text-[11px] font-bold text-slate-800 cursor-pointer"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Force lock option */}
                  <label className="flex items-center justify-between gap-3 p-3 border border-rose-200 bg-rose-50/50 cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-rose-900">قفل التطبيق فوراً (إيقاف يدوي)</div>
                      <div className="text-[11px] text-rose-700">
                        يمنع دخول أي مستخدم فوراً بغض النظر عن التاريخ حتى تعيد فتحه
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={forceLocked}
                      onChange={(e) => setForceLocked(e.target.checked)}
                      className="w-4 h-4 accent-rose-600 shrink-0"
                    />
                  </label>

                  {/* Lock Message & Contact & Visibility */}
                  <div className="space-y-3 border-t border-slate-200 pt-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">
                        الرسالة التي تظهر عند انتهاء الصلاحية
                      </label>
                      <input
                        type="text"
                        value={lockMessage}
                        onChange={(e) => setLockMessage(e.target.value)}
                        className="w-full border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          رقم تواصل المالك للتجديد (اختياري)
                        </label>
                        <input
                          type="text"
                          value={ownerPhone}
                          onChange={(e) => setOwnerPhone(e.target.value)}
                          placeholder="010xxxxxxxx"
                          className="w-full border border-slate-300 px-3 py-1.5 text-xs font-mono-num"
                          dir="ltr"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer pb-1.5">
                        <input
                          type="checkbox"
                          checked={showRemainingToUsers}
                          onChange={(e) => setShowRemainingToUsers(e.target.checked)}
                          className="w-4 h-4 accent-[#12A154]"
                        />
                        <span>إظهار موعد الانتهاء للمستخدمين</span>
                      </label>
                    </div>
                  </div>

                  {/* Change Owner Key */}
                  <div className="bg-slate-50 border border-slate-200 p-3 space-y-2">
                    <div className="text-xs font-bold text-slate-800">
                      تغيير كلمة سر المالك السرية (اختياري — اتركها فارغة للإبقاء على الحالية)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="password"
                        value={newOwnerKey}
                        onChange={(e) => setNewOwnerKey(e.target.value)}
                        placeholder="كلمة السر الجديدة (4 أحرف فأكثر)"
                        className="w-full border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        dir="ltr"
                      />
                      <input
                        type="password"
                        value={confirmNewKey}
                        onChange={(e) => setConfirmNewKey(e.target.value)}
                        placeholder="تأكيد كلمة السر الجديدة"
                        className="w-full border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        dir="ltr"
                      />
                    </div>
                  </div>
                </>
              ) : activeTab === 'branding' ? (
                <div className="bg-emerald-50/60 border border-emerald-200 rounded-lg p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <SahlLogo
                        size="compact"
                        label={
                          appShortNameDraft.trim() ||
                          appNameDraft.trim() ||
                          resolveAppBranding(db?.settings).appShortName
                        }
                        showLabel={showLogoLabelDraft}
                        imageSrc={appLogoImageDraft}
                        iconPreset={appLogoIconDraft}
                        colorKey={appLogoBgColorDraft}
                        className="shadow-sm shrink-0"
                      />
                      <div>
                        <h4 className="text-base sm:text-lg font-bold text-[#489578]">
                          اسم وأيقونة التطبيق (صاحب التطبيق)
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          تحكم في الاسم الظاهر والكلمة داخل اللوجو والأيقونة في كل الشاشات
                        </p>
                      </div>
                    </div>
                    {(appNameDraft ||
                      appShortNameDraft ||
                      appSubtitleDraft ||
                      !showLogoLabelDraft ||
                      appLogoImageDraft ||
                      appLogoIconDraft !== 'default' ||
                      appLogoBgColorDraft !== 'emerald') && (
                      <button
                        type="button"
                        disabled={savingBranding}
                        onClick={() => void handleResetBranding()}
                        className="text-xs font-semibold text-slate-600 hover:text-rose-600 underline cursor-pointer disabled:opacity-50"
                      >
                        استعادة الافتراضي
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">اسم التطبيق</label>
                      <input
                        type="text"
                        value={appNameDraft}
                        onChange={(e) => setAppNameDraft(e.target.value)}
                        placeholder="مثال: متجر النور لإدارة الأعمال"
                        className="w-full bg-white border border-slate-400 px-3 py-1.5 text-sm text-right focus:outline-none focus:border-[#12A154]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">الكلمة داخل اللوجو</label>
                      <input
                        type="text"
                        maxLength={14}
                        value={appShortNameDraft}
                        onChange={(e) => setAppShortNameDraft(e.target.value)}
                        placeholder="مثال: النور"
                        className="w-full bg-white border border-slate-400 px-3 py-1.5 text-sm text-right focus:outline-none focus:border-[#12A154]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">الوصف الفرعي للتطبيق</label>
                    <input
                      type="text"
                      value={appSubtitleDraft}
                      onChange={(e) => setAppSubtitleDraft(e.target.value)}
                      placeholder="برنامج متكامل لإدارة المخازن والمحلات والمبيعات والحسابات"
                      className="w-full bg-white border border-slate-400 px-3 py-1.5 text-sm text-right focus:outline-none focus:border-[#12A154]"
                    />
                  </div>

                  {/* Icon & Image Customization */}
                  <div className="bg-white border border-emerald-200/80 rounded-lg p-3 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">تغيير أيقونة / شعار التطبيق</span>
                      <div className="flex items-center gap-2">
                        <input
                          ref={logoFileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleLogoFileUpload}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => logoFileInputRef.current?.click()}
                          className="bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 px-3 py-1 text-xs font-bold flex items-center gap-1.5 rounded cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>رفع صورة شعار مخصصة</span>
                        </button>
                        {appLogoImageDraft && (
                          <button
                            type="button"
                            onClick={() => setAppLogoImageDraft('')}
                            className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-2.5 py-1 text-xs font-bold flex items-center gap-1 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف الصورة</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Preset Icons */}
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500 mb-1.5">أو اختر أيقونة جاهزة:</div>
                      <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                        {(
                          [
                            { id: 'default', label: 'افتراضي', icon: <Sparkles className="w-4 h-4" /> },
                            { id: 'store', label: 'متجر', icon: <Store className="w-4 h-4" /> },
                            { id: 'warehouse', label: 'مخزن', icon: <Warehouse className="w-4 h-4" /> },
                            { id: 'shopping', label: 'مبيعات', icon: <ShoppingBag className="w-4 h-4" /> },
                            { id: 'briefcase', label: 'أعمال', icon: <Briefcase className="w-4 h-4" /> },
                            { id: 'gem', label: 'فاخر', icon: <Gem className="w-4 h-4" /> },
                            { id: 'calculator', label: 'محاسبة', icon: <Calculator className="w-4 h-4" /> },
                            { id: 'rocket', label: 'حديث', icon: <Rocket className="w-4 h-4" /> },
                          ] as Array<{ id: AppLogoIconPreset; label: string; icon: React.ReactNode }>
                        ).map((preset) => {
                          const selected = !appLogoImageDraft && appLogoIconDraft === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                setAppLogoImageDraft('');
                                setAppLogoIconDraft(preset.id);
                              }}
                              className={`p-2 rounded border flex flex-col items-center justify-center gap-1 text-[10px] font-bold cursor-pointer transition-all ${
                                selected
                                  ? 'bg-emerald-50 border-[#12A154] text-[#0c6b39] ring-1 ring-[#12A154]'
                                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                              }`}
                            >
                              {preset.icon}
                              <span>{preset.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Icon Color Swatches & Wordmark Visibility */}
                    {!appLogoImageDraft && (
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-semibold text-slate-500">لون الأيقونة:</span>
                          {(Object.keys(APP_LOGO_BG_MAP) as AppLogoColorKey[]).map((key) => {
                            const info = APP_LOGO_BG_MAP[key];
                            const active = appLogoBgColorDraft === key;
                            return (
                              <button
                                key={key}
                                type="button"
                                title={info.label}
                                onClick={() => setAppLogoBgColorDraft(key)}
                                className={`w-6 h-6 rounded-md ${info.bg} border-2 cursor-pointer transition-transform hover:scale-105 ${
                                  active ? 'border-slate-900 ring-2 ring-slate-300' : 'border-white shadow-xs'
                                }`}
                              />
                            );
                          })}
                        </div>

                        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={showLogoLabelDraft}
                            onChange={(e) => setShowLogoLabelDraft(e.target.checked)}
                            className="w-4 h-4 accent-[#12A154]"
                          />
                          <span>إظهار الكلمة داخل اللوجو</span>
                        </label>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={savingBranding}
                      onClick={() => void handleSaveBrandingOnly()}
                      className="bg-[#12A154] hover:bg-[#0E8F4B] disabled:opacity-60 text-white px-5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Check className="w-4 h-4" />
                      <span>{savingBranding ? 'جاري الحفظ...' : 'حفظ الاسم والبيانات'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-300 rounded-lg p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded bg-[#0B3C5D] text-white flex items-center justify-center shrink-0">
                        <Headphones className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-base sm:text-lg font-bold text-[#489578]">بيانات الدعم الفنى</h4>
                        <p className="text-[11px] text-slate-500">
                          تظهر في نافذة «الدعم الفنى» بشاشة تسجيل الدخول وصفحة الدعم الفنى داخل البرنامج (لصاحب التطبيق فقط)
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={savingSupport}
                      onClick={() => void handleResetSupport()}
                      className="text-xs font-semibold text-slate-600 hover:text-rose-600 underline cursor-pointer disabled:opacity-50"
                    >
                      استعادة الافتراضي
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">الموقع الإلكترونى</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={supportWebsiteDraft}
                        onChange={(e) => setSupportWebsiteDraft(e.target.value)}
                        placeholder="اتركه فارغاً لإخفائه"
                        className="w-full bg-white border border-slate-400 px-3 py-1.5 text-sm text-left focus:outline-none focus:border-[#12A154]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">البريد الإلكترونى</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={supportEmailDraft}
                        onChange={(e) => setSupportEmailDraft(e.target.value)}
                        placeholder="اتركه فارغاً لإخفائه"
                        className="w-full bg-white border border-slate-400 px-3 py-1.5 text-sm text-left focus:outline-none focus:border-[#12A154]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">هاتف الدعم الفنى</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={supportPhoneDraft}
                        onChange={(e) => setSupportPhoneDraft(e.target.value)}
                        placeholder="مثال: 01000000000"
                        className="w-full bg-white border border-slate-400 px-3 py-1.5 text-sm text-left font-mono-num focus:outline-none focus:border-[#12A154]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">واتساب الدعم الفنى</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={supportWhatsappDraft}
                        onChange={(e) => setSupportWhatsappDraft(e.target.value)}
                        placeholder="اتركه فارغاً لإخفائه"
                        className="w-full bg-white border border-slate-400 px-3 py-1.5 text-sm text-left font-mono-num focus:outline-none focus:border-[#12A154]"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={savingSupport}
                      onClick={() => void handleSaveSupportOnly()}
                      className="bg-[#12A154] hover:bg-[#0E8F4B] disabled:opacity-60 text-white px-5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Check className="w-4 h-4" />
                      <span>{savingSupport ? 'جاري الحفظ...' : 'حفظ بيانات الدعم الفنى'}</span>
                    </button>
                  </div>
                </div>
              )}

              {saveError && (
                <div className="bg-rose-50 border border-rose-300 text-rose-700 px-3 py-2 text-xs font-bold flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{saveError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={onClose}
                  className="bg-slate-100 hover:bg-slate-200 border border-slate-300 px-5 py-2 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  إغلاق
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-[#12A154] hover:bg-[#0e8a47] disabled:opacity-60 text-white px-6 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" strokeWidth={3} />
                  <span>{saving ? 'جاري الحفظ...' : 'حفظ وتطبيق الحماية والصلاحية'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
