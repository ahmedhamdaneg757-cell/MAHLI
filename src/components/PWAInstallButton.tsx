import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  FolderArchive,
  HardDriveDownload,
  Laptop,
  Loader2,
  MonitorDown,
  PackageCheck,
  Share,
  ShieldCheck,
  Tablet,
  WifiOff,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useSahl } from '../context/SahlContext';
import { getDeviceHeaders } from '../utils/deviceIdentity';
import { SahlLogo } from './SahlLogo';
import {
  getInstallerFilenames,
  renderBrandingLogoPngBase64,
  resolveAppBranding,
} from '../utils/appBranding';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'footer' | 'card';
  className?: string;
}

interface DesktopInfoResponse {
  ok: boolean;
  appVersion?: string;
  windowsInstallerReady?: boolean;
  exeInstallerAvailable?: boolean;
  isEphemeralHost?: boolean;
}

function detectRunningDesktopRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as Window & { sahlDesktop?: { isDesktopApp?: boolean } };
  if (win.sahlDesktop?.isDesktopApp) return true;
  const isLocalHost =
    window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isLocalHost && isStandalone && window.location.port !== '3000';
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <span
      title="أنت تعمل الآن بدون اتصال — ستعمل الواجهة محلياً لحين عودة الاتصال بالسيرفر"
      className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 text-[11px] font-bold shrink-0"
    >
      <WifiOff className="w-3 h-3 text-amber-700" />
      <span>وضع أوفلاين</span>
    </span>
  );
}

export function DesktopInstallerModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { db, showToast } = useSahl();
  const { isInstalled, canPromptNative, isIOS, isMacSafari, isInIframe, triggerInstall } =
    usePWAInstall();

  const [includeCurrentData, setIncludeCurrentData] = useState(true);
  const [downloading, setDownloading] = useState<'exe' | 'zip' | null>(null);
  const [downloadedFilename, setDownloadedFilename] = useState('');
  const [downloadError, setDownloadError] = useState('');
  const [desktopInfo, setDesktopInfo] = useState<DesktopInfoResponse | null>(null);

  useEffect(() => {
    if (!open) return;
    setDownloadError('');
    fetch('/api/desktop/info', { headers: getDeviceHeaders() })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: DesktopInfoResponse | null) => {
        if (data) setDesktopInfo(data);
      })
      .catch(() => {
        setDesktopInfo(null);
      });
  }, [open]);

  if (!open) return null;

  const exeAvailable = desktopInfo?.exeInstallerAvailable !== false;
  const branding = resolveAppBranding(db?.settings);
  const { exeFilename, zipFilename } = getInstallerFilenames(db?.settings);

  const handleDownloadWindowsPackage = async (format: 'exe' | 'zip') => {
    setDownloading(format);
    setDownloadError('');
    setDownloadedFilename('');
    try {
      const logoPngBase64 = await renderBrandingLogoPngBase64(db?.settings);
      const s = db?.settings;
      const brandingSnapshot = s
        ? {
            appName: s.appName,
            appShortName: s.appShortName,
            appSubtitle: s.appSubtitle,
            showLogoLabel: s.showLogoLabel,
            appLogoImage: s.appLogoImage,
            appLogoIcon: s.appLogoIcon,
            appLogoBgColor: s.appLogoBgColor,
          }
        : undefined;

      const res = await fetch('/api/desktop/download-windows', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getDeviceHeaders(),
        },
        body: JSON.stringify({
          includeCurrentData,
          format,
          dbSnapshot: includeCurrentData ? db : undefined,
          brandingSnapshot,
          logoPngBase64,
        }),
      });

      if (!res.ok) {
        let msg = 'تعذر تجهيز ملف التثبيت حالياً.';
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson?.error) msg = errJson.error;
        } catch {
          // Keep default message
        }
        throw new Error(msg);
      }

      const customHeaderName = res.headers.get('X-Installer-Filename');
      const disposition = res.headers.get('Content-Disposition') || '';
      const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
      const nameMatch = disposition.match(/filename="([^"]+)"/i);
      let filename = format === 'exe' ? exeFilename : zipFilename;
      if (customHeaderName) {
        try {
          filename = decodeURIComponent(customHeaderName);
        } catch {
          // Keep default
        }
      } else if (utf8Match?.[1]) {
        try {
          filename = decodeURIComponent(utf8Match[1]);
        } catch {
          // Keep default
        }
      } else if (nameMatch?.[1]) {
        filename = nameMatch[1];
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setDownloadedFilename(filename);
      showToast(`تم بدء تحميل ${filename} بنجاح`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'حدث خطأ أثناء تحميل نسخة الكمبيوتر';
      setDownloadError(msg);
      showToast(msg, 'error');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center z-[95] p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-2xl rounded-2xl border border-slate-300 shadow-2xl overflow-hidden text-right my-auto">
        <div className="bg-[#0B3C5D] text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <SahlLogo size="sm" className="w-9 h-9 rounded-lg shadow-sm shrink-0" />
            <div>
              <h3 className="font-extrabold text-sm sm:text-base">
                تحميل وتثبيت نسخة {branding.appShortName} للكمبيوتر
              </h3>
              <p className="text-[11px] text-sky-100/85">
                برنامج مستقل باسم {branding.appName} يعمل محلياً بأيقونة على سطح المكتب وقائمة ابدأ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white p-1 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed max-h-[82vh] overflow-y-auto">
          {/* Primary Section: Real Windows Desktop Download & Installer */}
          <div className="bg-gradient-to-br from-emerald-50 to-white border-2 border-emerald-300 rounded-xl p-4 space-y-3.5 shadow-2xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm sm:text-base font-extrabold text-slate-900">
                  <Laptop className="w-5 h-5 text-[#12A154] shrink-0" />
                  <span>نسخة ويندوز الكاملة للتثبيت على الكمبيوتر (Windows 10 / 11)</span>
                </div>
                <p className="text-xs text-slate-600">
                  تنزل كحزمة تثبيت فعلية تحتوي على البرنامج والخادم المحلي وقاعدة البيانات، وتثبت نفسها كأي برنامج عادي في ويندوز وتعمل بدون إنترنت.
                </p>
              </div>
              <span className="bg-[#12A154] text-white text-[10px] font-bold px-2.5 py-1 rounded-md shrink-0">
                الإصدار {desktopInfo?.appVersion || '1.1.0'}
              </span>
            </div>

            {db && (
              <label className="flex items-center gap-2 bg-white border border-emerald-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCurrentData}
                  onChange={(e) => setIncludeCurrentData(e.target.checked)}
                  className="w-4 h-4 accent-[#12A154]"
                />
                <Database className="w-4 h-4 text-[#12A154] shrink-0" />
                <span>
                  تضمين بياناتي الحالية (الأصناف، الفواتير، الحسابات، الخزينة، الإعدادات والشعار) داخل النسخة المحملة
                </span>
              </label>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={downloading !== null || desktopInfo?.windowsInstallerReady === false}
                onClick={() => void handleDownloadWindowsPackage(exeAvailable ? 'exe' : 'zip')}
                className="flex-1 min-w-[230px] bg-[#12A154] hover:bg-[#0E8F4B] disabled:opacity-50 text-white px-5 py-3 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-md transition-colors"
              >
                {downloading === 'exe' || (downloading === 'zip' && !exeAvailable) ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري تجهيز ملف التثبيت للكمبيوتر...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>
                      {exeAvailable
                        ? `تحميل برنامج التثبيت للكمبيوتر (${exeFilename})`
                        : 'تحميل نسخة الكمبيوتر الآن (Windows .ZIP)'}
                    </span>
                  </>
                )}
              </button>

              {exeAvailable && (
                <button
                  type="button"
                  disabled={downloading !== null || desktopInfo?.windowsInstallerReady === false}
                  onClick={() => void handleDownloadWindowsPackage('zip')}
                  title="تنزيل الحزمة المضغوطة كبديل"
                  className="bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-700 border border-slate-300 px-3.5 py-3 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <FolderArchive className="w-4 h-4 text-slate-500" />
                  <span>{downloading === 'zip' ? 'جاري التحميل...' : 'نسخة ZIP'}</span>
                </button>
              )}
            </div>

            {downloadError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg px-3 py-2 text-xs font-bold">
                {downloadError}
              </div>
            )}

            {downloadedFilename && (
              <div className="bg-emerald-100/80 border border-emerald-300 text-emerald-950 rounded-lg px-3.5 py-2.5 text-xs space-y-1">
                <div className="font-extrabold flex items-center gap-1.5">
                  <PackageCheck className="w-4 h-4 text-[#12A154]" />
                  <span>تم تحميل الملف: {downloadedFilename}</span>
                </div>
                <p>
                  {downloadedFilename.endsWith('.exe')
                    ? 'افتح الملف الآن واضغط (التالي ← تثبيت ← إنهاء) لتثبيت البرنامج على جهازك فوراً!'
                    : 'فك الضغط ثم اضغط مرتين على Install-Sahl-Windows.bat لتثبيت البرنامج.'}
                </p>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2 text-xs">
              <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <PackageCheck className="w-4 h-4 text-[#0284C7]" />
                <span>طريقة التثبيت بعد التحميل:</span>
              </div>
              {exeAvailable ? (
                <ol className="space-y-1.5 text-slate-700">
                  <li>
                    <strong>1.</strong> بعد تنزيل ملف{' '}
                    <code className="bg-slate-100 border border-slate-300 px-1.5 py-0.5 rounded font-mono-num text-slate-900 font-bold" dir="ltr">
                      {exeFilename}
                    </code>{' '}
                    (بشعار {branding.appShortName})، اضغط عليه مرتين لفتحه.
                  </li>
                  <li>
                    <strong>2.</strong> اتبع معالج التثبيت العربي (<strong>التالي &larr; تثبيت &larr; إنهاء</strong>).
                  </li>
                  <li>
                    <strong>3.</strong> ستظهر أيقونة البرنامج على <strong>سطح المكتب</strong> و<strong>قائمة ابدأ</strong> وفي <strong>البرامج المثبتة في ويندوز</strong> ويعمل محلياً بدون إنترنت.
                  </li>
                </ol>
              ) : (
                <ol className="space-y-1.5 text-slate-700">
                  <li>
                    <strong>1.</strong> اضغط كليك يمين على الملف المحمّل واختر <strong>فك الضغط (Extract All)</strong>.
                  </li>
                  <li>
                    <strong>2.</strong> اضغط مرتين على ملف{' '}
                    <code className="bg-slate-100 border border-slate-300 px-1.5 py-0.5 rounded font-mono-num text-slate-900 font-bold" dir="ltr">
                      Install-Sahl-Windows.bat
                    </code>
                  </li>
                  <li>
                    <strong>3.</strong> سيتم التثبيت وإنشاء أيقونة على سطح المكتب وقائمة ابدأ تلقائياً.
                  </li>
                </ol>
              )}
              <div className="pt-1 border-t border-slate-100 text-[11px] text-slate-500">
                ملاحظة: إذا ظهر تحذير من المتصفح أو Windows SmartScreen عند تشغيل ملف التثبيت لأول مرة، اختر <strong>Keep / الاحتفاظ بالملف</strong> أو <strong>More info &larr; Run anyway</strong>.
              </div>
            </div>
          </div>

          {/* Secondary Section: Browser App / iPad / Mac quick install */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold text-slate-900 flex items-center gap-2 text-xs sm:text-sm">
                <Tablet className="w-4 h-4 text-[#0284C7]" />
                <span>أو التثبيت السريع كتطبيق متصفح (آيباد / Mac / Chrome / Edge)</span>
              </div>
              {canPromptNative && !isInstalled && (
                <button
                  type="button"
                  onClick={() => void triggerInstall()}
                  className="bg-[#0284C7] hover:bg-[#0369A1] text-white px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <MonitorDown className="w-3.5 h-3.5" />
                  <span>تثبيت فوري عبر المتصفح</span>
                </button>
              )}
            </div>

            {isInIframe && (
              <div className="bg-sky-50 border border-sky-200 rounded-lg p-2.5 text-sky-950 text-xs flex items-start gap-2">
                <ExternalLink className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <span>
                  للتثبيت السريع عبر المتصفح، افتح رابط التطبيق في نافذة متصفح مستقلة (أو استخدم التحميل الكامل بالأعلى للتثبيت مباشرة على الكمبيوتر).
                </span>
              </div>
            )}

            {isIOS ? (
              <ol className="space-y-1 text-xs text-slate-700">
                <li>
                  <strong>1.</strong> افتح التطبيق في متصفح <strong>Safari</strong> واضغط على أيقونة{' '}
                  <strong className="inline-flex items-center gap-0.5 text-sky-700">
                    المشاركة <Share className="w-3.5 h-3.5 inline" />
                  </strong>
                  .
                </li>
                <li>
                  <strong>2.</strong> اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong> ثم <strong>إضافة</strong>.
                </li>
              </ol>
            ) : isMacSafari ? (
              <p className="text-xs text-slate-700">
                في متصفح Safari على Mac: من شريط القوائم بالأعلى اختر{' '}
                <strong>File &larr; Add to Dock</strong> ليتم تثبيت البرنامج في شريط التطبيقات.
              </p>
            ) : (
              <p className="text-xs text-slate-600">
                في Chrome أو Edge على الكمبيوتر أو Mac، يمكنك أيضاً الضغط على أيقونة التثبيت في شريط العنوان بالأعلى لتثبيته كاختصار تطبيق سحابي.
              </p>
            )}
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2 text-xs text-amber-950">
            <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              <strong>حماية ضد النسخ:</strong> إذا كان صاحب التطبيق قد فعّل قفل الأجهزة، سيطلب البرنامج كود التفعيل عند تشغيله لأول مرة على الكمبيوتر الجديد، ويمكنك تفعيله من لوحة <strong>صلاحية التطبيق والحماية</strong>.
            </span>
          </div>
        </div>

        <div className="bg-slate-50 border-t border-slate-200 px-5 py-3 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="bg-[#0F172A] hover:bg-slate-800 text-white px-5 py-2 rounded-xl text-xs font-bold cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}

export function PWAInstallButton({ variant = 'footer', className = '' }: PWAInstallButtonProps) {
  const { isInstalled, canPromptNative, triggerInstall } = usePWAInstall();
  const [desktopModalOpen, setDesktopModalOpen] = useState(false);
  const isRunningDesktopApp = detectRunningDesktopRuntime();

  const handleOpenInstaller = async () => {
    if (variant === 'compact' || variant === 'footer' || variant === 'card') {
      setDesktopModalOpen(true);
      return;
    }
    await triggerInstall();
  };

  if (isRunningDesktopApp && variant !== 'card') {
    return null;
  }

  return (
    <>
      {variant === 'card' ? (
        <div
          className={`bg-emerald-50/70 border border-emerald-200 p-4 flex flex-wrap items-center justify-between gap-3 ${className}`}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <HardDriveDownload className="w-4 h-4 text-[#12A154]" />
              <span>تحميل وتثبيت نسخة الكمبيوتر الفعلية (Windows / Mac / iPad)</span>
              {(isRunningDesktopApp || isInstalled) && (
                <span className="inline-flex items-center gap-1 bg-[#12A154] text-white text-[10px] px-2 py-0.5 font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{isRunningDesktopApp ? 'نسخة كمبيوتر محلية' : 'مثبت كتطبيق'}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600">
              حمّل حزمة التثبيت الكاملة لتثبيت البرنامج على جهازك بأيقونة على سطح المكتب وقاعدة بيانات محلية تعمل بدون إنترنت.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canPromptNative && !isInstalled && (
              <button
                type="button"
                onClick={() => void triggerInstall()}
                className="bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 px-3 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <MonitorDown className="w-4 h-4 text-[#0284C7]" />
                <span>تثبيت عبر المتصفح</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleOpenInstaller()}
              className="bg-[#12A154] hover:bg-[#0E8F4B] text-white px-4 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <Download className="w-4 h-4" />
              <span>تحميل نسخة الكمبيوتر</span>
            </button>
          </div>
        </div>
      ) : variant === 'compact' ? (
        <button
          type="button"
          onClick={() => void handleOpenInstaller()}
          title="تحميل وتثبيت نسخة الكمبيوتر الفعلية"
          className={`text-emerald-700 hover:bg-emerald-50 border border-emerald-200 bg-emerald-50/50 px-2 py-0.5 flex items-center gap-1 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${className}`}
        >
          <HardDriveDownload className="w-3.5 h-3.5" />
          <span className="hidden md:inline">تحميل للكمبيوتر</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleOpenInstaller()}
          className={`h-10 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 px-4 rounded-xl text-xs sm:text-sm font-bold border border-emerald-300/80 shadow-2xs cursor-pointer flex items-center gap-2 transition-all whitespace-nowrap shrink-0 ${className}`}
        >
          <HardDriveDownload className="w-4 h-4 text-[#12A154]" />
          <span>تحميل نسخة الكمبيوتر</span>
        </button>
      )}

      <DesktopInstallerModal
        open={desktopModalOpen}
        onClose={() => setDesktopModalOpen(false)}
      />
    </>
  );
}
