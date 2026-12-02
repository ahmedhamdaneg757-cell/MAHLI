import type {
  AppSettings,
  CategoryProfitMarginRule,
  ProfitMarginRounding,
} from '../types/sahl';

export const ROUNDING_LABELS: Record<ProfitMarginRounding, string> = {
  none: 'بدون تقريب',
  nearest_0_5: 'أقرب 0.5',
  nearest_1: 'أقرب 1 صحيح',
  nearest_5: 'أقرب 5',
};

export function applyMarginRounding(
  price: number,
  rounding: ProfitMarginRounding = 'none'
): number {
  if (!Number.isFinite(price) || price <= 0) return 0;
  switch (rounding) {
    case 'nearest_0_5':
      return Number((Math.round(price * 2) / 2).toFixed(2));
    case 'nearest_1':
      return Math.round(price);
    case 'nearest_5':
      return Math.round(price / 5) * 5;
    case 'none':
    default:
      return Number(price.toFixed(2));
  }
}

export interface ResolvedMarginPolicy {
  rule: CategoryProfitMarginRule;
  source: 'category' | 'default';
  label: string;
}

export function resolveCategoryMarginRule(
  settings: AppSettings | undefined,
  category: string,
  options?: { ignoreAutoToggle?: boolean }
): ResolvedMarginPolicy | null {
  if (!settings) return null;
  if (!options?.ignoreAutoToggle && settings.autoApplyCategoryMargin === false) {
    return null;
  }

  const trimmed = (category || '').trim();
  const map = settings.categoryProfitMargins || {};

  if (trimmed) {
    let matchedKey: string | undefined;
    if (Object.prototype.hasOwnProperty.call(map, trimmed)) {
      matchedKey = trimmed;
    } else {
      const normalized = trimmed.toLowerCase();
      matchedKey = Object.keys(map).find(
        (k) => k.trim().toLowerCase() === normalized
      );
    }

    if (matchedKey) {
      const catRule = map[matchedKey];
      if (!catRule || !catRule.enabled) {
        return null;
      }
      return {
        rule: catRule,
        source: 'category',
        label: matchedKey,
      };
    }
  }

  if (settings.defaultProfitMargin?.enabled) {
    return {
      rule: settings.defaultProfitMargin,
      source: 'default',
      label: 'السياسة الافتراضية',
    };
  }

  return null;
}

export function calculatePricesFromMargin(
  purchaseCost: number,
  rule: CategoryProfitMarginRule
): { salePrice: number; minPrice?: number } {
  const cost = Number(purchaseCost);
  if (!Number.isFinite(cost) || cost <= 0) {
    return { salePrice: 0 };
  }
  const rounding = rule.rounding || 'none';
  const marginPct = Math.max(0, Number(rule.marginPercent) || 0);
  const salePrice = applyMarginRounding(cost * (1 + marginPct / 100), rounding);

  const minPct = Number(rule.minMarginPercent);
  const minPrice =
    Number.isFinite(minPct) && minPct > 0
      ? applyMarginRounding(cost * (1 + minPct / 100), rounding)
      : undefined;

  return { salePrice, minPrice };
}
