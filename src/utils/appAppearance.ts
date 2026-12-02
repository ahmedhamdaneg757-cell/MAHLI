import type { AppAppearanceSettings, AppFontFamilyKey, AppSettings } from '../types/sahl';

export const DEFAULT_APPEARANCE: AppAppearanceSettings = {
  appZoomPercent: 100,
  fontScalePercent: 100,
  fontFamily: 'cairo',
  fontBold: false,
  fontColor: '',
};

export const APP_FONT_OPTIONS: ReadonlyArray<{
  key: AppFontFamilyKey;
  label: string;
  subtitle: string;
  cssValue: string;
}> = [
  {
    key: 'cairo',
    label: 'Cairo (القاهرة)',
    subtitle: 'الخط الافتراضى المتوازن',
    cssValue: '"Cairo", "Segoe UI", Tahoma, sans-serif',
  },
  {
    key: 'tajawal',
    label: 'Tajawal (تجوال)',
    subtitle: 'عصرى وناعم للقراءة السريعة',
    cssValue: '"Tajawal", "Cairo", Tahoma, sans-serif',
  },
  {
    key: 'almarai',
    label: 'Almarai (المراعى)',
    subtitle: 'واضح وقوى للجداول والأرقام',
    cssValue: '"Almarai", "Cairo", Tahoma, sans-serif',
  },
  {
    key: 'ibm_plex',
    label: 'IBM Plex Arabic',
    subtitle: 'احترافى ومنظم للتقارير',
    cssValue: '"IBM Plex Sans Arabic", "Cairo", Tahoma, sans-serif',
  },
  {
    key: 'readex',
    label: 'Readex Pro (ريدكس)',
    subtitle: 'هندسى حديث',
    cssValue: '"Readex Pro", "Cairo", Tahoma, sans-serif',
  },
  {
    key: 'changa',
    label: 'Changa (تشانجا)',
    subtitle: 'عريض وبارز للشاشات الكبيرة',
    cssValue: '"Changa", "Cairo", Tahoma, sans-serif',
  },
  {
    key: 'tahoma',
    label: 'Tahoma (كلاسيك)',
    subtitle: 'خط برامج سطح المكتب التقليدى',
    cssValue: 'Tahoma, Arial, "Segoe UI", sans-serif',
  },
];

export const APP_FONT_COLOR_PRESETS: ReadonlyArray<{ label: string; value: string }> = [
  { label: 'الافتراضى', value: '' },
  { label: 'أسود صريح', value: '#000000' },
  { label: 'كحلى داكن', value: '#1E3A8A' },
  { label: 'أخضر داكن', value: '#065F46' },
  { label: 'عنابى داكن', value: '#7F1D1D' },
  { label: 'بنفسجى داكن', value: '#4C1D95' },
  { label: 'رمادى فحمى', value: '#334155' },
  { label: 'بنى داكن', value: '#78350F' },
];

const APPEARANCE_CACHE_KEY = 'sahl_appearance_cache_v1';

const TAILWIND_TEXT_TOKENS: ReadonlyArray<[string, number]> = [
  ['--text-xs', 0.75],
  ['--text-sm', 0.875],
  ['--text-base', 1],
  ['--text-lg', 1.125],
  ['--text-xl', 1.25],
  ['--text-2xl', 1.5],
  ['--text-3xl', 1.875],
  ['--text-4xl', 2.25],
];

export function clampZoomPercent(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 100;
  return Math.max(75, Math.min(140, Math.round(n)));
}

export function clampFontScalePercent(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 100;
  return Math.max(80, Math.min(140, Math.round(n)));
}

export function resolveAppearance(settings?: Partial<AppSettings> | null): AppAppearanceSettings {
  const raw = settings?.appearance;
  const fontKey = APP_FONT_OPTIONS.some((f) => f.key === raw?.fontFamily)
    ? (raw!.fontFamily as AppFontFamilyKey)
    : DEFAULT_APPEARANCE.fontFamily;
  const color = typeof raw?.fontColor === 'string' ? raw.fontColor.trim() : '';
  return {
    appZoomPercent: clampZoomPercent(raw?.appZoomPercent ?? DEFAULT_APPEARANCE.appZoomPercent),
    fontScalePercent: clampFontScalePercent(raw?.fontScalePercent ?? DEFAULT_APPEARANCE.fontScalePercent),
    fontFamily: fontKey,
    fontBold: Boolean(raw?.fontBold),
    fontColor: /^#[0-9a-fA-F]{6}$/.test(color) ? color : '',
  };
}

export function getFontCssValue(key: AppFontFamilyKey): string {
  return APP_FONT_OPTIONS.find((f) => f.key === key)?.cssValue || APP_FONT_OPTIONS[0].cssValue;
}

export function applyAppearanceToDocument(appearance: AppAppearanceSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const body = document.body;

  // 1. App Zoom
  const zoomRatio = clampZoomPercent(appearance.appZoomPercent) / 100;
  root.style.setProperty('--sahl-app-zoom', String(zoomRatio));

  // 2. Font Scale (scales all Tailwind text utilities + base body font size cleanly)
  const fontScale = clampFontScalePercent(appearance.fontScalePercent) / 100;
  for (const [token, baseRem] of TAILWIND_TEXT_TOKENS) {
    root.style.setProperty(token, `${(baseRem * fontScale).toFixed(4)}rem`);
  }
  if (body) {
    body.style.fontSize = `${(16 * fontScale).toFixed(2)}px`;
  }

  // 3. Font Family
  root.style.setProperty('--sahl-font-family', getFontCssValue(appearance.fontFamily));

  // 4. Bold toggle
  root.dataset.sahlBold = appearance.fontBold ? 'true' : 'false';

  // 5. Font Color
  if (appearance.fontColor) {
    root.style.setProperty('--sahl-font-color', appearance.fontColor);
    root.dataset.sahlCustomColor = 'true';
  } else {
    root.style.removeProperty('--sahl-font-color');
    root.dataset.sahlCustomColor = 'false';
  }

  try {
    localStorage.setItem(APPEARANCE_CACHE_KEY, JSON.stringify(appearance));
  } catch {
    // ignore storage errors
  }
}

export function applyCachedAppearance(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(APPEARANCE_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<AppAppearanceSettings>;
    applyAppearanceToDocument(
      resolveAppearance({ appearance: { ...DEFAULT_APPEARANCE, ...parsed } })
    );
  } catch {
    // ignore parse errors
  }
}
