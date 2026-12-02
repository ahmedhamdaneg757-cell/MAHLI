import type { AppLogoColorKey, AppSettings, SupportSettings } from '../types/sahl';

export interface ResolvedAppBranding {
  appName: string;
  appShortName: string;
  logoLabel: string;
  appSubtitle: string;
  logoColorKey: AppLogoColorKey;
}

export function resolveAppBranding(settings?: Partial<AppSettings> | null): ResolvedAppBranding {
  const rawName = settings?.appName?.trim() || '';
  const rawShort = settings?.appShortName?.trim() || '';
  const logoLabel = rawShort || rawName || 'محلى';
  const appShortName = rawShort || rawName || 'محلى';
  const appName = rawName || rawShort || 'محلى لإدارة الأعمال';
  const appSubtitle =
    settings?.appSubtitle?.trim() || 'برنامج متكامل لإدارة المخازن والمحلات والمبيعات والحسابات';
  const logoColorKey: AppLogoColorKey = settings?.appLogoBgColor || 'emerald';

  return {
    appName,
    appShortName,
    logoLabel,
    appSubtitle,
    logoColorKey,
  };
}

export const LOGIN_THEME_PALETTE: Record<
  AppLogoColorKey,
  {
    headerBg: string;
    ctaBg: string;
    ctaShadow: string;
    focusRing: string;
    iconText: string;
    softBg: string;
    softBorder: string;
    avatarBg: string;
  }
> = {
  emerald: {
    headerBg: 'bg-gradient-to-l from-[#0b7e41] via-[#12A154] to-[#0f914b]',
    ctaBg: 'bg-gradient-to-br from-[#13ad5b] to-[#0a7c3f]',
    ctaShadow: 'shadow-[0_14px_30px_rgba(16,161,84,0.28)]',
    focusRing: 'focus:border-[#12A154] focus:ring-[#12A154]/20',
    iconText: 'text-[#0E8F4B]',
    softBg: 'bg-emerald-50',
    softBorder: 'border-emerald-200',
    avatarBg: 'bg-[#0E8F4B]',
  },
  blue: {
    headerBg: 'bg-gradient-to-l from-[#0369a1] via-[#0284C7] to-[#0ea5e9]',
    ctaBg: 'bg-gradient-to-br from-[#0ea5e9] to-[#0369a1]',
    ctaShadow: 'shadow-[0_14px_30px_rgba(2,132,199,0.28)]',
    focusRing: 'focus:border-[#0284C7] focus:ring-[#0284C7]/20',
    iconText: 'text-[#0284C7]',
    softBg: 'bg-sky-50',
    softBorder: 'border-sky-200',
    avatarBg: 'bg-[#0284C7]',
  },
  slate: {
    headerBg: 'bg-gradient-to-l from-[#0f172a] via-[#1E293B] to-[#334155]',
    ctaBg: 'bg-gradient-to-br from-[#334155] to-[#0f172a]',
    ctaShadow: 'shadow-[0_14px_30px_rgba(30,41,59,0.28)]',
    focusRing: 'focus:border-[#1E293B] focus:ring-[#1E293B]/20',
    iconText: 'text-[#1E293B]',
    softBg: 'bg-slate-100',
    softBorder: 'border-slate-300',
    avatarBg: 'bg-[#1E293B]',
  },
  rose: {
    headerBg: 'bg-gradient-to-l from-[#9f1239] via-[#BE123C] to-[#e11d48]',
    ctaBg: 'bg-gradient-to-br from-[#e11d48] to-[#9f1239]',
    ctaShadow: 'shadow-[0_14px_30px_rgba(190,18,60,0.28)]',
    focusRing: 'focus:border-[#BE123C] focus:ring-[#BE123C]/20',
    iconText: 'text-[#BE123C]',
    softBg: 'bg-rose-50',
    softBorder: 'border-rose-200',
    avatarBg: 'bg-[#BE123C]',
  },
  amber: {
    headerBg: 'bg-gradient-to-l from-[#b45309] via-[#D97706] to-[#f59e0b]',
    ctaBg: 'bg-gradient-to-br from-[#f59e0b] to-[#b45309]',
    ctaShadow: 'shadow-[0_14px_30px_rgba(217,119,6,0.28)]',
    focusRing: 'focus:border-[#D97706] focus:ring-[#D97706]/20',
    iconText: 'text-[#D97706]',
    softBg: 'bg-amber-50',
    softBorder: 'border-amber-200',
    avatarBg: 'bg-[#D97706]',
  },
  purple: {
    headerBg: 'bg-gradient-to-l from-[#5b21b6] via-[#7C3AED] to-[#9333ea]',
    ctaBg: 'bg-gradient-to-br from-[#9333ea] to-[#5b21b6]',
    ctaShadow: 'shadow-[0_14px_30px_rgba(124,58,237,0.28)]',
    focusRing: 'focus:border-[#7C3AED] focus:ring-[#7C3AED]/20',
    iconText: 'text-[#7C3AED]',
    softBg: 'bg-purple-50',
    softBorder: 'border-purple-200',
    avatarBg: 'bg-[#7C3AED]',
  },
  teal: {
    headerBg: 'bg-gradient-to-l from-[#115e59] via-[#0D9488] to-[#14b8a6]',
    ctaBg: 'bg-gradient-to-br from-[#14b8a6] to-[#115e59]',
    ctaShadow: 'shadow-[0_14px_30px_rgba(13,148,136,0.28)]',
    focusRing: 'focus:border-[#0D9488] focus:ring-[#0D9488]/20',
    iconText: 'text-[#0D9488]',
    softBg: 'bg-teal-50',
    softBorder: 'border-teal-200',
    avatarBg: 'bg-[#0D9488]',
  },
  orange: {
    headerBg: 'bg-gradient-to-l from-[#c2410c] via-[#EA580C] to-[#f97316]',
    ctaBg: 'bg-gradient-to-br from-[#f97316] to-[#c2410c]',
    ctaShadow: 'shadow-[0_14px_30px_rgba(234,88,12,0.28)]',
    focusRing: 'focus:border-[#EA580C] focus:ring-[#EA580C]/20',
    iconText: 'text-[#EA580C]',
    softBg: 'bg-orange-50',
    softBorder: 'border-orange-200',
    avatarBg: 'bg-[#EA580C]',
  },
};

export const APP_LOGO_HEX_MAP: Record<AppLogoColorKey, string> = {
  emerald: '#0E8F4B',
  blue: '#0284C7',
  slate: '#1E293B',
  rose: '#BE123C',
  amber: '#D97706',
  purple: '#7C3AED',
  teal: '#0D9488',
  orange: '#EA580C',
};

export function sanitizeInstallerFileBase(name?: string | null): string {
  const cleaned = String(name || 'محلى')
    .replace(/[<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'محلى';
}

export function getInstallerFilenames(settings?: Partial<AppSettings> | null) {
  const branding = resolveAppBranding(settings);
  const base = sanitizeInstallerFileBase(branding.appShortName || branding.appName);
  const asciiSafe = base
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
    .replace(/\s+/g, '-');
  const asciiBase = asciiSafe || 'Sahl';

  return {
    base,
    asciiBase,
    exeFilename: `${base}-Setup.exe`,
    asciiExeFilename: `${asciiBase}-Setup.exe`,
    zipFilename: `${base}-Desktop-Windows-Installer.zip`,
    asciiZipFilename: `${asciiBase}-Desktop-Windows-Installer.zip`,
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getPresetIconMarkup(iconPreset: string, colorHex: string): string {
  switch (iconPreset) {
    case 'store':
      return `<g transform="translate(68 38) scale(5)" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/>
        <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
        <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/>
        <path d="M2 7h20"/>
        <path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>
      </g>`;
    case 'warehouse':
      return `<g transform="translate(68 38) scale(5)" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/>
        <path d="M6 18h12"/>
        <path d="M6 14h12"/>
        <rect width="12" height="12" x="6" y="10"/>
      </g>`;
    case 'shopping':
      return `<g transform="translate(68 38) scale(5)" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/>
        <path d="M3 6h18"/>
        <path d="M16 10a4 4 0 0 1-8 0"/>
      </g>`;
    case 'briefcase':
      return `<g transform="translate(68 38) scale(5)" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
        <rect width="20" height="14" x="2" y="6" rx="2"/>
      </g>`;
    case 'gem':
      return `<g transform="translate(68 38) scale(5)" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M6 3h12l4 6-10 13L2 9Z"/>
        <path d="M11 3 8 9l4 13 4-13-3-6"/>
        <path d="M2 9h20"/>
      </g>`;
    case 'calculator':
      return `<g transform="translate(68 38) scale(5)" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <rect width="16" height="20" x="4" y="2" rx="2"/>
        <line x1="8" x2="16" y1="6" y2="6"/>
        <line x1="16" x2="16" y1="14" y2="18"/>
        <path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/>
        <path d="M12 14h.01"/><path d="M8 14h.01"/>
        <path d="M12 18h.01"/><path d="M8 18h.01"/>
      </g>`;
    case 'rocket':
      return `<g transform="translate(68 38) scale(5)" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/>
        <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/>
        <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/>
        <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>
      </g>`;
    case 'default':
    default:
      return `<g transform="translate(46 28) scale(2.55)">
        <path d="M12 6H20L24 38L52 33" stroke="white" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <circle cx="24" cy="43" r="5" fill="white"/>
        <circle cx="24" cy="43" r="2" fill="${colorHex}"/>
        <g transform="rotate(-8 34 24)">
          <rect x="26" y="13" width="11" height="11" rx="1" fill="white"/>
          <path d="M29 18.5H34M31.5 16V21" stroke="${colorHex}" stroke-width="1.8" stroke-linecap="round"/>
          <rect x="38" y="13" width="11" height="11" rx="1" fill="white"/>
          <path d="M41 18.5H46" stroke="${colorHex}" stroke-width="1.8" stroke-linecap="round"/>
          <rect x="26" y="25" width="11" height="11" rx="1" fill="white"/>
          <path d="M29 30.5H34" stroke="${colorHex}" stroke-width="1.8" stroke-linecap="round"/>
          <circle cx="31.5" cy="27.8" r="0.9" fill="${colorHex}"/>
          <circle cx="31.5" cy="33.2" r="0.9" fill="${colorHex}"/>
          <rect x="38" y="25" width="11" height="11" rx="1" fill="white"/>
          <path d="M41.3 28.3L45.7 32.7M45.7 28.3L41.3 32.7" stroke="${colorHex}" stroke-width="1.8" stroke-linecap="round"/>
        </g>
      </g>`;
  }
}

export function buildPresetLogoSvg(
  settings?: Partial<AppSettings> | null,
  options?: { includeText?: boolean }
): string {
  const branding = resolveAppBranding(settings);
  const colorHex = APP_LOGO_HEX_MAP[branding.logoColorKey] || APP_LOGO_HEX_MAP.emerald;
  const iconPreset = settings?.appLogoIcon || 'default';
  const showLabel = options?.includeText !== false && settings?.showLogoLabel !== false;
  const labelText = escapeXml(branding.logoLabel.slice(0, 14));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <rect x="8" y="8" width="240" height="240" rx="44" fill="${colorHex}"/>
  <path d="M8 170 H248 V204 A44 44 0 0 1 204 248 H52 A44 44 0 0 1 8 204 Z" fill="rgba(0,0,0,0.12)"/>
  ${getPresetIconMarkup(iconPreset, colorHex)}
  ${
    showLabel && labelText
      ? `<text x="128" y="218" text-anchor="middle" fill="white" font-family="Cairo, Tahoma, Arial, sans-serif" font-size="34" font-weight="700">${labelText}</text>`
      : ''
  }
</svg>`;
}

export async function renderBrandingLogoPngBase64(
  settings?: Partial<AppSettings> | null
): Promise<string | undefined> {
  if (typeof document === 'undefined') return undefined;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  const customImage = settings?.appLogoImage || '';
  if (customImage) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = customImage;
      });
      ctx.clearRect(0, 0, 256, 256);
      // Draw rounded white badge behind custom logo so transparency looks crisp on Windows desktop
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(8, 8, 240, 240, 44);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(12, 12, 232, 232, 40);
      ctx.clip();
      const pad = 16;
      const avail = 256 - pad * 2;
      const scale = Math.min(avail / (img.width || avail), avail / (img.height || avail));
      const drawW = (img.width || avail) * scale;
      const drawH = (img.height || avail) * scale;
      ctx.drawImage(img, (256 - drawW) / 2, (256 - drawH) / 2, drawW, drawH);
      ctx.restore();
      const dataUrl = canvas.toDataURL('image/png');
      return dataUrl.split(',')[1];
    } catch {
      // Fallback to preset rendering below
    }
  }

  try {
    const branding = resolveAppBranding(settings);
    const svg = buildPresetLogoSvg(settings, { includeText: false });
    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = url;
      });
      ctx.clearRect(0, 0, 256, 256);
      ctx.drawImage(img, 0, 0, 256, 256);
    } finally {
      URL.revokeObjectURL(url);
    }

    if (settings?.showLogoLabel !== false && branding.logoLabel) {
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 34px "Cairo", "Segoe UI", Tahoma, Arial, sans-serif';
      ctx.fillText(branding.logoLabel.slice(0, 14), 128, 210, 210);
    }

    const dataUrl = canvas.toDataURL('image/png');
    return dataUrl.split(',')[1];
  } catch {
    return undefined;
  }
}

export const DEFAULT_SUPPORT_INFO: SupportSettings = {
  bannerText:
    'إذا واجهتك أى مشكلة اضغط "تشغيل برنامج الدعم الفنى عبر الإنترنت" ، ثم قم بالاتصال بنا لمساعدتك',
  steps: [
    'تأكد من اتصال الانترنت أولا .. بدون انترنت لا يعمل الدعم الفنى',
    'اضغط زر تشغيل برنامج الدعم الفنى',
    'اختر Yes أو موافق',
    'انتظر قليلا حتى يتصل البرنامج',
    'ارسل لنا رقم الهوية وكلمة السر الذان يظهران أمامك',
  ],
  remoteButtonText: 'تشغيل برنامج الدعم الفنى',
  teamViewerId: '535 436 524',
  teamViewerPassword: '2583',
  website: 'www.getSAHL.com',
  email: 'contact@getSAHL.com',
  phone: '+2 0100 2021 384',
  whatsapp: '+2 0100 2021 384',
  viber: '+2 0100 2021 384',
  chatStatusText: 'Online',
  chatGreeting: 'أهلاً بك في خدمة العملاء، كيف يمكننا مساعدتك اليوم؟',
  chatAutoReply: 'تم استلام رسالتك وسيقوم أحد ممثلى الدعم الفنى بالرد عليك فوراً.',
};

export function resolveSupportInfo(raw?: Partial<SupportSettings> | null): SupportSettings {
  if (!raw) {
    return { ...DEFAULT_SUPPORT_INFO, steps: [...DEFAULT_SUPPORT_INFO.steps] };
  }
  return {
    bannerText: raw.bannerText ?? DEFAULT_SUPPORT_INFO.bannerText,
    steps: raw.steps && raw.steps.length > 0 ? raw.steps : [...DEFAULT_SUPPORT_INFO.steps],
    remoteButtonText: raw.remoteButtonText ?? DEFAULT_SUPPORT_INFO.remoteButtonText,
    teamViewerId: raw.teamViewerId ?? DEFAULT_SUPPORT_INFO.teamViewerId,
    teamViewerPassword: raw.teamViewerPassword ?? DEFAULT_SUPPORT_INFO.teamViewerPassword,
    website: raw.website ?? DEFAULT_SUPPORT_INFO.website,
    email: raw.email ?? DEFAULT_SUPPORT_INFO.email,
    phone: raw.phone ?? DEFAULT_SUPPORT_INFO.phone,
    whatsapp: raw.whatsapp ?? DEFAULT_SUPPORT_INFO.whatsapp,
    viber: raw.viber ?? DEFAULT_SUPPORT_INFO.viber,
    chatStatusText: raw.chatStatusText ?? DEFAULT_SUPPORT_INFO.chatStatusText,
    chatGreeting: raw.chatGreeting ?? DEFAULT_SUPPORT_INFO.chatGreeting,
    chatAutoReply: raw.chatAutoReply ?? DEFAULT_SUPPORT_INFO.chatAutoReply,
  };
}
