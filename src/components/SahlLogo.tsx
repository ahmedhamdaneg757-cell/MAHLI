import React from 'react';
import {
  Briefcase,
  Calculator,
  Gem,
  Rocket,
  ShoppingBag,
  Store,
  Warehouse,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { AppLogoColorKey, AppLogoIconPreset } from '../types/sahl';
import { resolveAppBranding } from '../utils/appBranding';

export const APP_LOGO_BG_MAP: Record<AppLogoColorKey, { bg: string; hex: string; label: string }> = {
  emerald: { bg: 'bg-[#0E8F4B]', hex: '#0E8F4B', label: 'أخضر' },
  blue: { bg: 'bg-[#0284C7]', hex: '#0284C7', label: 'أزرق' },
  slate: { bg: 'bg-[#1E293B]', hex: '#1E293B', label: 'رمادي داكن' },
  rose: { bg: 'bg-[#BE123C]', hex: '#BE123C', label: 'عنابي' },
  amber: { bg: 'bg-[#D97706]', hex: '#D97706', label: 'ذهبي' },
  purple: { bg: 'bg-[#7C3AED]', hex: '#7C3AED', label: 'بنفسجي' },
  teal: { bg: 'bg-[#0D9488]', hex: '#0D9488', label: 'تركواز' },
  orange: { bg: 'bg-[#EA580C]', hex: '#EA580C', label: 'برتقالي' },
};

interface SahlLogoProps {
  size?: 'sm' | 'compact' | 'md' | 'sidebar' | 'lg';
  className?: string;
  label?: string;
  showLabel?: boolean;
  imageSrc?: string;
  iconPreset?: AppLogoIconPreset;
  colorKey?: AppLogoColorKey;
}

export function SahlLogo({
  size = 'md',
  className = '',
  label,
  showLabel,
  imageSrc,
  iconPreset,
  colorKey,
}: SahlLogoProps) {
  const { db } = useSahl();
  const branding = resolveAppBranding(db?.settings);

  const effectiveLabel = label !== undefined ? label : branding.logoLabel;
  const effectiveShowLabel = showLabel ?? (db?.settings.showLogoLabel !== false);
  const effectiveImage = imageSrc !== undefined ? imageSrc : db?.settings.appLogoImage;
  const effectiveIcon: AppLogoIconPreset = iconPreset ?? db?.settings.appLogoIcon ?? 'default';
  const effectiveColorKey: AppLogoColorKey = colorKey ?? branding.logoColorKey;
  const colorMeta = APP_LOGO_BG_MAP[effectiveColorKey] || APP_LOGO_BG_MAP.emerald;

  const dims =
    size === 'sm'
      ? 'w-8 h-8 rounded'
      : size === 'compact'
        ? 'w-14 h-14 rounded-xl'
        : size === 'sidebar'
          ? 'w-full h-24 rounded-md'
          : size === 'lg'
            ? 'w-24 h-24 rounded-lg'
            : 'w-20 h-20 rounded-md';

  const textSize =
    size === 'sm'
      ? 'text-[10px]'
      : size === 'compact'
        ? 'text-xs'
        : size === 'sidebar'
          ? 'text-base'
          : size === 'lg'
            ? 'text-xl'
            : 'text-lg';

  const lucideClass =
    size === 'sm'
      ? 'w-4 h-4'
      : size === 'compact'
        ? 'w-7 h-7'
        : size === 'sidebar'
          ? 'w-11 h-11'
          : size === 'lg'
            ? 'w-12 h-12'
            : 'w-10 h-10';

  if (effectiveImage) {
    return (
      <div
        className={`bg-white border border-slate-200 flex items-center justify-center shadow-inner select-none relative overflow-hidden ${dims} ${className}`}
      >
        <img
          src={effectiveImage}
          alt={effectiveLabel}
          className={size === 'sm' ? 'w-full h-full object-cover' : 'w-full h-full object-contain p-1'}
        />
      </div>
    );
  }

  const renderPresetIcon = () => {
    switch (effectiveIcon) {
      case 'store':
        return <Store className={lucideClass} strokeWidth={2} />;
      case 'warehouse':
        return <Warehouse className={lucideClass} strokeWidth={2} />;
      case 'shopping':
        return <ShoppingBag className={lucideClass} strokeWidth={2} />;
      case 'briefcase':
        return <Briefcase className={lucideClass} strokeWidth={2} />;
      case 'gem':
        return <Gem className={lucideClass} strokeWidth={2} />;
      case 'calculator':
        return <Calculator className={lucideClass} strokeWidth={2} />;
      case 'rocket':
        return <Rocket className={lucideClass} strokeWidth={2} />;
      case 'default':
      default:
        return (
          <svg
            viewBox="0 0 64 52"
            className={
              size === 'sm'
                ? 'w-5 h-4'
                : size === 'compact'
                  ? 'w-9 h-7'
                  : size === 'sidebar' || size === 'lg'
                    ? 'w-14 h-12'
                    : 'w-12 h-10'
            }
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M12 6H20L24 38L52 33"
              stroke="white"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="24" cy="43" r="5" fill="white" />
            <circle cx="24" cy="43" r="2" fill={colorMeta.hex} />
            <g transform="rotate(-8 34 24)">
              <rect x="26" y="13" width="11" height="11" rx="1" fill="white" />
              <path d="M29 18.5H34M31.5 16V21" stroke={colorMeta.hex} strokeWidth="1.8" strokeLinecap="round" />

              <rect x="38" y="13" width="11" height="11" rx="1" fill="white" />
              <path d="M41 18.5H46" stroke={colorMeta.hex} strokeWidth="1.8" strokeLinecap="round" />

              <rect x="26" y="25" width="11" height="11" rx="1" fill="white" />
              <path d="M29 30.5H34" stroke={colorMeta.hex} strokeWidth="1.8" strokeLinecap="round" />
              <circle cx="31.5" cy="27.8" r="0.9" fill={colorMeta.hex} />
              <circle cx="31.5" cy="33.2" r="0.9" fill={colorMeta.hex} />

              <rect x="38" y="25" width="11" height="11" rx="1" fill="white" />
              <path d="M41.3 28.3L45.7 32.7M45.7 28.3L41.3 32.7" stroke={colorMeta.hex} strokeWidth="1.8" strokeLinecap="round" />
            </g>
          </svg>
        );
    }
  };

  return (
    <div
      className={`${colorMeta.bg} text-white flex flex-col items-center justify-center shadow-inner select-none relative overflow-hidden ${dims} ${className}`}
    >
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-black/10 pointer-events-none" />
      {renderPresetIcon()}
      {size !== 'sm' && effectiveShowLabel && effectiveLabel && (
        <span className={`font-bold leading-none mt-0.5 tracking-wide truncate max-w-full px-1 ${textSize}`}>
          {effectiveLabel}
        </span>
      )}
    </div>
  );
}
