import type {
  EgyptTaxProfile,
  EgyptianActivityType,
  EgyptianTaxRegime,
  SahlDatabase,
} from '../types/sahl';
import { isPartnerTreasuryEntry } from './partnersMath';

export interface ActivityDefinition {
  id: EgyptianActivityType;
  label: string;
  shortDesc: string;
  vatRate: number; // percentage e.g. 14, 5, 10, 0
  vatType: 'standard' | 'table' | 'exempt' | 'mixed';
  allowInputVatCredit: boolean;
  immediateVatRegistration: boolean;
  defaultTaxablePercent: number;
  defaultWhtRate: number; // percentage for supplier/expense WHT (>300 EGP)
  whtCategoryLabel: string;
  complianceNotes: string[];
}

export const ACTIVITY_DEFINITIONS: Record<EgyptianActivityType, ActivityDefinition> = {
  general_trade: {
    id: 'general_trade',
    label: 'تجارة عامة وتجزئة / جملة',
    shortDesc: 'بيع وشراء السلع الاستهلاكية والأجهزة والملابس والأدوات',
    vatRate: 14,
    vatType: 'standard',
    allowInputVatCredit: true,
    immediateVatRegistration: false,
    defaultTaxablePercent: 100,
    defaultWhtRate: 1,
    whtCategoryLabel: 'توريدات ومشتريات (1%)',
    complianceNotes: [
      'يخضع النشاط التجاري لضريبة القيمة المضافة بالسعر العام 14% مع خصم ضريبة المدخلات على المشتريات المسجلة.',
      'يلتزم بالتسجيل في ضريبة القيمة المضافة عند بلوغ إجمالي المبيعات 500,000 جم خلال 12 شهراً.',
      'مؤهل للاستفادة من نظام التيسيرات الضريبية بالقانون رقم 6 لسنة 2025 إذا لم يتجاوز حجم الأعمال 20 مليون جم سنوياً.',
    ],
  },
  food_essentials: {
    id: 'food_essentials',
    label: 'تجارة المواد الغذائية والسلع الأساسية',
    shortDesc: 'سوبر ماركت ومواد غذائية (خليط سلع أساسية معفاة وسلع مصنعة خاضعة)',
    vatRate: 14,
    vatType: 'mixed',
    allowInputVatCredit: true,
    immediateVatRegistration: false,
    defaultTaxablePercent: 35,
    defaultWhtRate: 1,
    whtCategoryLabel: 'توريدات غذائية ومشتريات (1%)',
    complianceNotes: [
      'السلع الغذائية الأساسية (مثل الأرز والمكرونة والدقيق والخبز واللحوم والألبان غير المحلاة) معفاة بموجب الجدول المرفق بقانون 67 لسنة 2016.',
      'المشروبات المصنعة والحلويات والمقرمشات والمنظفات تخضع لضريبة القيمة المضافة 14%؛ يمكنك ضبط نسبة المبيعات الخاضعة أدناه.',
      'تحسب المبيعات المعفاة والخاضعة معاً ضمن حد التسجيل البالغ 500,000 جم إذا وُجد جزء خاضع للضريبة.',
    ],
  },
  manufacturing: {
    id: 'manufacturing',
    label: 'نشاط صناعي وإنتاجي',
    shortDesc: 'تصنيع وتشغيل خامات ومستلزمات إنتاج',
    vatRate: 14,
    vatType: 'standard',
    allowInputVatCredit: true,
    immediateVatRegistration: false,
    defaultTaxablePercent: 100,
    defaultWhtRate: 1,
    whtCategoryLabel: 'توريدات خامات ومشتريات (1%)',
    complianceNotes: [
      'تُخصم ضريبة القيمة المضافة المسددة على الخامات ومستلزمات الإنتاج بالكامل من ضريبة المبيعات المحصلة.',
      'الآلات والمعدات المستخدمة في الإنتاج السلعي تخضع لفئة مخفضة (5%) وتُسترد أو تُخصم وفقاً للضوابط القانونية.',
      'يمكن الاستفادة من النظام المبسط بقانون 6 لسنة 2025 حتى 20 مليون جم مبيعات، مع الإعفاء من ضريبة توزيعات الأرباح.',
    ],
  },
  contracting: {
    id: 'contracting',
    label: 'مقاولات وتوريدات وتركيبات',
    shortDesc: 'أعمال التشييد والبناء والمقاولات العمومية والتخصصية',
    vatRate: 5,
    vatType: 'table',
    allowInputVatCredit: false,
    immediateVatRegistration: true,
    defaultTaxablePercent: 100,
    defaultWhtRate: 1,
    whtCategoryLabel: 'أعمال مقاولات وتوريدات (1%)',
    complianceNotes: [
      'تخضع أعمال المقاولات والتشييد والبناء لضريبة جدول قطعية بنسبة 5% من قيمة المستخلص/الفاتورة دون خصم مدخلات.',
      'الأنشطة الخاضعة لضريبة الجدول ملزمة بالتسجيل الضريبي من اليوم الأول دون اشتراط بلوغ حد الـ 500,000 جم.',
      'تخضع المدفوعات للمقاولين والموردين (أكثر من 300 جم) لخصم 1% تحت حساب الضريبة عبر نموذج 41 ربع سنوياً.',
    ],
  },
  services_consulting: {
    id: 'services_consulting',
    label: 'خدمات واستشارات وتوكيلات',
    shortDesc: 'شركات خدمات، صيانة، تسويق، مكاتب استشارية ومهنية',
    vatRate: 14,
    vatType: 'standard',
    allowInputVatCredit: true,
    immediateVatRegistration: false,
    defaultTaxablePercent: 100,
    defaultWhtRate: 3,
    whtCategoryLabel: 'خدمات (3%) / مهن حرة وسمسرة (5%)',
    complianceNotes: [
      'الخدمات العامة (الصيانة، التشغيل، التسويق) تخضع للسعر العام 14% مع حق خصم مدخلاتها.',
      'الخدمات المهنية والاستشارية تخضع لضريبة جدول 10% (بدون خصم مدخلات) مع إلزام التسجيل الفوري دون حد الـ 500 ألف جم.',
      'تُخصم نسبة 3% للخدمات أو 5% للاستشارات والوكالة والسمسرة تحت حساب الضريبة للمعاملات التي تتجاوز 300 جم.',
    ],
  },
  ecommerce_freelance: {
    id: 'ecommerce_freelance',
    label: 'تجارة إلكترونية / برمجيات وعمل حر',
    shortDesc: 'متاجر إلكترونية، تسويق رقمي، تطوير برمجيات، وبيع أونلاين',
    vatRate: 14,
    vatType: 'standard',
    allowInputVatCredit: true,
    immediateVatRegistration: false,
    defaultTaxablePercent: 100,
    defaultWhtRate: 3,
    whtCategoryLabel: 'خدمات رقمية (3%) / سلع (1%)',
    complianceNotes: [
      'تخضع المتاجر الإلكترونية والخدمات الرقمية المحلية للقيمة المضافة 14% عند تجاوز حد 500,000 جم سنوياً (أما التصدير للخارج فبسعر 0%).',
      'يشمل القانون رقم 6 لسنة 2025 أنشطة التجارة الإلكترونية وصناع المحتوى والعمل الحر بنسب ضريبة دخل مبسطة تبدأ من 0.4%.',
      'يتطلب النظام الالتزام بمنظومة الإيصال الإلكتروني أو الفاتورة الإلكترونية وتقديم الإقرارات في مواعيدها.',
    ],
  },
  import_export: {
    id: 'import_export',
    label: 'استيراد وتصدير وتوزيع',
    shortDesc: 'نشاط الاستيراد للتجارة أو التصدير للخارج أو الوكالة التجارية',
    vatRate: 14,
    vatType: 'standard',
    allowInputVatCredit: true,
    immediateVatRegistration: true,
    defaultTaxablePercent: 100,
    defaultWhtRate: 1,
    whtCategoryLabel: 'توريدات ومشتريات (1%)',
    complianceNotes: [
      'المستوردون والمصدرون ووكلاء التوزيع ملزمون بالتسجيل في ضريبة القيمة المضافة فوراً بدون حد أدنى (استثناء من حد الـ 500 ألف جم).',
      'تُخصم ضريبة القيمة المضافة المسددة بالموانئ الجمركية عند الإفراج من ضريبة المبيعات المحلية، بينما تخضع الصادرات لسعر 0%.',
      'تُحصّل مصلحة الجمارك دفعات تحت حساب ضريبة الأرباح التجارية عند الاستيراد تُخصم من ضريبة الدخل السنوية.',
    ],
  },
  medical_education: {
    id: 'medical_education',
    label: 'نشاط طبي / صيدليات / تعليمي',
    shortDesc: 'خدمات الرعاية الصحية والأدوية الأساسية والخدمات التعليمية',
    vatRate: 0,
    vatType: 'exempt',
    allowInputVatCredit: false,
    immediateVatRegistration: false,
    defaultTaxablePercent: 0,
    defaultWhtRate: 1,
    whtCategoryLabel: 'توريدات طبية (1%) / أتعاب مهنية (5%)',
    complianceNotes: [
      'الخدمات الطبية والتعليمية والأدوية المدرجة بجداول الإعفاء معفاة تماماً من ضريبة القيمة المضافة.',
      'في حال بيع سلع تجميل أو مستلزمات غير معفاة (مثل بعض منتجات الصيدليات)، يمكنك تحديد نسبتها في خانة المبيعات الخاضعة (14%).',
      'تخضع صافي الأرباح السنوية لضريبة الدخل (شرائح الأفراد أو 22.5% للشركات) أو النسبة المبسطة بقانون 6 لسنة 2025.',
    ],
  },
};

export const DEFAULT_TAX_PROFILE: EgyptTaxProfile = {
  activityType: 'general_trade',
  legalEntity: 'individual',
  taxRegime: 'law6_2025',
  vatRegistered: false,
  pricesIncludeVat: true,
  taxableSalesPercent: 100,
  serviceTableTaxMode: false,
  isWithholdingObligated: false,
};

export interface TaxBracketLine {
  label: string;
  from: number;
  to: number | null;
  rate: number;
  taxableSlice: number;
  taxAmount: number;
}

/**
 * Law 7 of 2024 (amending Income Tax Law 91/2005) for Natural Persons / Sole Proprietorships.
 * Handles standard progressive schedule AND high-income lower-bracket phase-outs (>600k, >700k, >800k, >900k, >1.2M).
 */
export function calculateIndividualIncomeTaxLaw7_2024(annualNetProfit: number): {
  tax: number;
  effectiveRate: number;
  brackets: TaxBracketLine[];
  phaseOutNote: string;
} {
  if (annualNetProfit <= 0) {
    return {
      tax: 0,
      effectiveRate: 0,
      brackets: [],
      phaseOutNote: 'لا توجد ضريبة مستحقة لأن صافي الربح السنوي لا يتجاوز الصفر.',
    };
  }

  let slices: Array<{ label: string; width: number; rate: number; from: number; to: number | null }> = [];
  let phaseOutNote = 'تُطبق الشريحة المعفاة (حتى 40,000 جم) كاملة وفقاً لقانون 7 لسنة 2024.';

  if (annualNetProfit <= 600_000) {
    slices = [
      { label: 'الشريحة الأولى (معفاة)', width: 40_000, rate: 0, from: 0, to: 40_000 },
      { label: 'الشريحة الثانية (10%)', width: 15_000, rate: 10, from: 40_000, to: 55_000 },
      { label: 'الشريحة الثالثة (15%)', width: 15_000, rate: 15, from: 55_000, to: 70_000 },
      { label: 'الشريحة الرابعة (20%)', width: 130_000, rate: 20, from: 70_000, to: 200_000 },
      { label: 'الشريحة الخامسة (22.5%)', width: 200_000, rate: 22.5, from: 200_000, to: 400_000 },
      { label: 'الشريحة السادسة (25%)', width: 200_000, rate: 25, from: 400_000, to: 600_000 },
    ];
  } else if (annualNetProfit <= 700_000) {
    phaseOutNote = 'تجاوز صافي الربح 600,000 جم: تُلغى الشريحة المعفاة وتبدأ المحاسبة من 10% وفقاً لقانون 7 لسنة 2024.';
    slices = [
      { label: 'الشريحة الأولى (10% حتى 55,000)', width: 55_000, rate: 10, from: 0, to: 55_000 },
      { label: 'الشريحة الثانية (15%)', width: 15_000, rate: 15, from: 55_000, to: 70_000 },
      { label: 'الشريحة الثالثة (20%)', width: 130_000, rate: 20, from: 70_000, to: 200_000 },
      { label: 'الشريحة الرابعة (22.5%)', width: 200_000, rate: 22.5, from: 200_000, to: 400_000 },
      { label: 'الشريحة الخامسة (25%)', width: 300_000, rate: 25, from: 400_000, to: 700_000 },
    ];
  } else if (annualNetProfit <= 800_000) {
    phaseOutNote = 'تجاوز صافي الربح 700,000 جم: تبدأ الشرائح من 15% حتى 70,000 جم وفقاً لقانون 7 لسنة 2024.';
    slices = [
      { label: 'الشريحة الأولى (15% حتى 70,000)', width: 70_000, rate: 15, from: 0, to: 70_000 },
      { label: 'الشريحة الثانية (20%)', width: 130_000, rate: 20, from: 70_000, to: 200_000 },
      { label: 'الشريحة الثالثة (22.5%)', width: 200_000, rate: 22.5, from: 200_000, to: 400_000 },
      { label: 'الشريحة الرابعة (25%)', width: 400_000, rate: 25, from: 400_000, to: 800_000 },
    ];
  } else if (annualNetProfit <= 900_000) {
    phaseOutNote = 'تجاوز صافي الربح 800,000 جم: تبدأ الشرائح من 20% حتى 200,000 جم وفقاً لقانون 7 لسنة 2024.';
    slices = [
      { label: 'الشريحة الأولى (20% حتى 200,000)', width: 200_000, rate: 20, from: 0, to: 200_000 },
      { label: 'الشريحة الثانية (22.5%)', width: 200_000, rate: 22.5, from: 200_000, to: 400_000 },
      { label: 'الشريحة الثالثة (25%)', width: 500_000, rate: 25, from: 400_000, to: 900_000 },
    ];
  } else if (annualNetProfit <= 1_200_000) {
    phaseOutNote = 'تجاوز صافي الربح 900,000 جم: تبدأ الشرائح من 22.5% حتى 400,000 جم ثم 25% وفقاً لقانون 7 لسنة 2024.';
    slices = [
      { label: 'الشريحة الأولى (22.5% حتى 400,000)', width: 400_000, rate: 22.5, from: 0, to: 400_000 },
      { label: 'الشريحة الثانية (25%)', width: 800_000, rate: 25, from: 400_000, to: 1_200_000 },
    ];
  } else {
    phaseOutNote = 'تجاوز صافي الربح 1,200,000 جم: تُطبق نسبة 25% حتى 1.2 مليون ثم 27.5% على ما يزيد عن ذلك.';
    slices = [
      { label: 'الشريحة الأولى (25% حتى 1,200,000)', width: 1_200_000, rate: 25, from: 0, to: 1_200_000 },
      { label: 'الشريحة الثانية (27.5% ما زاد عن 1.2 مليون)', width: Infinity, rate: 27.5, from: 1_200_000, to: null },
    ];
  }

  let remaining = annualNetProfit;
  let totalTax = 0;
  const brackets: TaxBracketLine[] = [];

  for (const s of slices) {
    if (remaining <= 0) break;
    const taxableSlice = Math.min(remaining, s.width);
    const taxAmount = (taxableSlice * s.rate) / 100;
    totalTax += taxAmount;
    brackets.push({
      label: s.label,
      from: s.from,
      to: s.to,
      rate: s.rate,
      taxableSlice,
      taxAmount,
    });
    remaining -= taxableSlice;
  }

  return {
    tax: Number(totalTax.toFixed(2)),
    effectiveRate: Number(((totalTax / annualNetProfit) * 100).toFixed(2)),
    brackets,
    phaseOutNote,
  };
}

/**
 * Law 6 of 2025: Simplified SME tax regime for turnover <= 20,000,000 EGP/year.
 */
export function calculateLaw6_2025Tax(annualTurnover: number): {
  eligible: boolean;
  rate: number;
  tax: number;
  tierLabel: string;
} {
  if (annualTurnover <= 0) {
    return { eligible: true, rate: 0.4, tax: 0, tierLabel: 'أقل من 500 ألف جم (0.4%)' };
  }
  if (annualTurnover < 500_000) {
    return {
      eligible: true,
      rate: 0.4,
      tax: Number((annualTurnover * 0.004).toFixed(2)),
      tierLabel: 'أقل من 500 ألف جم (0.4% من حجم الأعمال)',
    };
  }
  if (annualTurnover < 2_000_000) {
    return {
      eligible: true,
      rate: 0.5,
      tax: Number((annualTurnover * 0.005).toFixed(2)),
      tierLabel: 'من 500 ألف إلى أقل من 2 مليون جم (0.5%)',
    };
  }
  if (annualTurnover < 3_000_000) {
    return {
      eligible: true,
      rate: 0.75,
      tax: Number((annualTurnover * 0.0075).toFixed(2)),
      tierLabel: 'من 2 مليون إلى أقل من 3 ملايين جم (0.75%)',
    };
  }
  if (annualTurnover < 10_000_000) {
    return {
      eligible: true,
      rate: 1.0,
      tax: Number((annualTurnover * 0.01).toFixed(2)),
      tierLabel: 'من 3 ملايين إلى أقل من 10 ملايين جم (1%)',
    };
  }
  if (annualTurnover <= 20_000_000) {
    return {
      eligible: true,
      rate: 1.5,
      tax: Number((annualTurnover * 0.015).toFixed(2)),
      tierLabel: 'من 10 ملايين حتى 20 مليون جم (1.5%)',
    };
  }
  return {
    eligible: false,
    rate: 0,
    tax: 0,
    tierLabel: 'تجاوز حد الـ 20 مليون جم (غير مؤهل للقانون 6 لسنة 2025)',
  };
}

/**
 * Law 152 of 2020: SME Development Law simplified/flat tax up to 10,000,000 EGP/year.
 */
export function calculateLaw152_2020Tax(annualTurnover: number): {
  eligible: boolean;
  isFixedAmount: boolean;
  rateOrFixedLabel: string;
  tax: number;
} {
  if (annualTurnover <= 0) {
    return { eligible: true, isFixedAmount: true, rateOrFixedLabel: 'ضريبة قطعية 1,000 جم سنوياً', tax: 1000 };
  }
  if (annualTurnover < 250_000) {
    return { eligible: true, isFixedAmount: true, rateOrFixedLabel: 'أقل من 250 ألف (1,000 جم قطعية)', tax: 1000 };
  }
  if (annualTurnover < 500_000) {
    return { eligible: true, isFixedAmount: true, rateOrFixedLabel: '250 - 500 ألف (2,500 جم قطعية)', tax: 2500 };
  }
  if (annualTurnover < 1_000_000) {
    return { eligible: true, isFixedAmount: true, rateOrFixedLabel: '500 ألف - 1 مليون (5,000 جم قطعية)', tax: 5000 };
  }
  if (annualTurnover < 2_000_000) {
    return {
      eligible: true,
      isFixedAmount: false,
      rateOrFixedLabel: '1 - 2 مليون (0.5% نسبي)',
      tax: Number((annualTurnover * 0.005).toFixed(2)),
    };
  }
  if (annualTurnover < 3_000_000) {
    return {
      eligible: true,
      isFixedAmount: false,
      rateOrFixedLabel: '2 - 3 ملايين (0.75% نسبي)',
      tax: Number((annualTurnover * 0.0075).toFixed(2)),
    };
  }
  if (annualTurnover <= 10_000_000) {
    return {
      eligible: true,
      isFixedAmount: false,
      rateOrFixedLabel: '3 - 10 ملايين (1.0% نسبي)',
      tax: Number((annualTurnover * 0.01).toFixed(2)),
    };
  }
  return {
    eligible: false,
    isFixedAmount: false,
    rateOrFixedLabel: 'تجاوز حد 10 ملايين جم (غير مؤهل لقانون 152)',
    tax: 0,
  };
}

export function detectSuggestedActivity(db: SahlDatabase): {
  suggestedActivity: EgyptianActivityType;
  reason: string;
} {
  const activeItems = db.items;
  if (activeItems.length === 0) {
    return {
      suggestedActivity: 'general_trade',
      reason: 'لا توجد أصناف مسجلة بعد؛ تم افتراض نشاط التجارة العامة.',
    };
  }

  const serviceCount = activeItems.filter((i) => i.isService).length;
  const serviceRatio = serviceCount / activeItems.length;

  const categoriesText = activeItems
    .map((i) => `${i.category || ''} ${i.name || ''}`)
    .join(' ');

  if (/أرز|مكرونة|زيت|سكر|دقيق|ألبان|مواد غذائية|مشروبات|منظفات/i.test(categoriesText)) {
    return {
      suggestedActivity: 'food_essentials',
      reason: 'تم رصد أصناف مواد غذائية وسلع استهلاكية في قاعدة الأصناف (تتضمن سلعاً أساسية معفاة وسلعاً خاضعة).',
    };
  }
  if (/دواء|صيدلية|طبي|تحليل|أشعة|تعليم|دورة|كورس/i.test(categoriesText)) {
    return {
      suggestedActivity: 'medical_education',
      reason: 'تم رصد أصناف أو خدمات ذات طابع طبي أو تعليمي قد تستفيد من الإعفاءات القانونية.',
    };
  }
  if (/مقاول|أسمنت|حديد|تشطيب|تركيب|سباكة|كهرباء/i.test(categoriesText) && serviceRatio > 0.2) {
    return {
      suggestedActivity: 'contracting',
      reason: 'تم رصد بنود مقاولات أو توريد وتركيب (تخضع لضريبة جدول 5% عند مزاولة المقاولات).',
    };
  }
  if (serviceRatio >= 0.6) {
    return {
      suggestedActivity: 'services_consulting',
      reason: `معظم الأصناف المسجلة (${Math.round(serviceRatio * 100)}%) عبارة عن بنود خدمية.`,
    };
  }

  return {
    suggestedActivity: 'general_trade',
    reason: 'غالبية الأصناف المسجلة سلع تجارية خاضعة للسعر العام 14% عند التسجيل.',
  };
}

export interface EgyptTaxComputationResult {
  periodDays: number;
  annualizationFactor: number;
  trailing12MonthsSales: number;

  // Accounting period metrics
  grossSales: number;
  saleReturns: number;
  netSales: number;
  salesCost: number;
  grossProfit: number;
  netPurchases: number;
  operatingExpenses: number;
  otherRevenues: number;
  accountingNetProfit: number;

  // Annualized figures
  annualizedTurnover: number;
  annualizedNetProfit: number;

  // VAT section
  effectiveVatRate: number;
  vatMandatoryByLaw: boolean;
  vatObligationReason: string;
  taxableSalesBase: number;
  outputVat: number;
  deductibleInputVat: number;
  netVatPayable: number; // positive = due, negative = credit carryforward

  // Income Tax (selected regime)
  selectedAnnualIncomeTax: number;
  selectedPeriodIncomeTax: number;
  selectedIncomeTaxNote: string;
  individualBrackets: TaxBracketLine[];

  // Regime Comparisons (Annual)
  comparison: Array<{
    regime: EgyptianTaxRegime;
    title: string;
    eligible: boolean;
    annualTax: number;
    periodTax: number;
    effectiveOnSalesPct: number;
    note: string;
    isLowest: boolean;
  }>;

  // Withholding tax (Form 41)
  whtEligibleTransactionsCount: number;
  whtBaseAmount: number;
  whtRate: number;
  whtPayableAmount: number;

  // Total Taxes Due for the selected period
  totalBusinessTaxDuePeriod: number; // Income Tax (period) + positive Net VAT
  totalWithForm41Period: number;
}

export function computeEgyptTaxReport(params: {
  db: SahlDatabase;
  fromDate: string;
  toDate: string;
  profile: EgyptTaxProfile;
}): EgyptTaxComputationResult {
  const { db, fromDate, toDate, profile } = params;
  const activity = ACTIVITY_DEFINITIONS[profile.activityType] || ACTIVITY_DEFINITIONS.general_trade;

  // Calculate exact days in range (for annualization)
  const startMs = new Date(`${fromDate}T00:00:00`).getTime();
  const endMs = new Date(`${toDate}T00:00:00`).getTime();
  let periodDays =
    Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
      ? Math.floor((endMs - startMs) / 86_400_000) + 1
      : 365;
  if (periodDays > 1000) periodDays = 365; // 'all' preset guard
  const annualizationFactor = periodDays >= 360 && periodDays <= 370 ? 1 : 365 / Math.max(1, periodDays);

  // Trailing 12 months sales (for 500,000 EGP VAT threshold check)
  const refEnd = toDate > '2090-01-01' ? new Date().toISOString().slice(0, 10) : toDate;
  const refDateObj = new Date(`${refEnd}T00:00:00`);
  refDateObj.setFullYear(refDateObj.getFullYear() - 1);
  const trailingStart = refDateObj.toISOString().slice(0, 10);

  let trailing12MonthsSales = 0;
  for (const inv of db.invoices) {
    if (inv.date >= trailingStart && inv.date <= refEnd) {
      if (inv.type === 'sale') trailing12MonthsSales += inv.netTotal;
      else if (inv.type === 'sale_return') trailing12MonthsSales -= inv.netTotal;
    }
  }
  trailing12MonthsSales = Math.max(0, trailing12MonthsSales);

  // Period invoices
  const periodInvoices = db.invoices.filter((i) => i.date >= fromDate && i.date <= toDate);
  const sales = periodInvoices.filter((i) => i.type === 'sale');
  const saleReturns = periodInvoices.filter((i) => i.type === 'sale_return');
  const purchases = periodInvoices.filter((i) => i.type === 'purchase');
  const purchaseReturns = periodInvoices.filter((i) => i.type === 'purchase_return');

  const grossSales = sales.reduce((s, i) => s + i.netTotal, 0);
  const saleReturnsTotal = saleReturns.reduce((s, i) => s + i.netTotal, 0);
  const netSalesRaw = Math.max(0, grossSales - saleReturnsTotal);

  const sumCost = (arr: typeof periodInvoices) =>
    arr.reduce((s, i) => s + i.lines.reduce((ls, l) => ls + l.costAtSale * l.quantity, 0), 0);
  const salesCost = Math.max(0, sumCost(sales) - sumCost(saleReturns));

  const purchasesTotal = purchases.reduce((s, i) => s + i.netTotal, 0);
  const purchaseReturnsTotal = purchaseReturns.reduce((s, i) => s + i.netTotal, 0);
  const netPurchasesRaw = Math.max(0, purchasesTotal - purchaseReturnsTotal);

  // Operating expenses & other revenues (excluding customer/supplier settlements and partner capital/distributions)
  const periodTreasury = db.treasuryTransactions.filter((t) => t.date >= fromDate && t.date <= toDate);
  const operatingExpensesList = periodTreasury.filter(
    (t) =>
      t.type === 'payment' &&
      t.category &&
      t.category !== 'سداد مورد' &&
      t.category !== 'دفعة لمورد' &&
      !isPartnerTreasuryEntry(t.category, t.reference)
  );
  const operatingExpenses = operatingExpensesList.reduce((s, t) => s + t.amount, 0);

  const otherRevenues = periodTreasury
    .filter(
      (t) =>
        t.type === 'receipt' &&
        t.category &&
        t.category !== 'تحصيل من عميل' &&
        t.category !== 'دفعة من عميل' &&
        !isPartnerTreasuryEntry(t.category, t.reference)
    )
    .reduce((s, t) => s + t.amount, 0);

  // Determine Effective VAT Rate & Table Tax mode
  const isConsultingTableMode =
    profile.activityType === 'services_consulting' && profile.serviceTableTaxMode;
  const effectiveVatRate = isConsultingTableMode ? 10 : activity.vatRate;
  const allowInputCredit = isConsultingTableMode ? false : activity.allowInputVatCredit;
  const immediateMandatory = isConsultingTableMode ? true : activity.immediateVatRegistration;

  const taxableRatio =
    effectiveVatRate === 0
      ? 0
      : Math.max(0, Math.min(100, profile.taxableSalesPercent)) / 100;

  // VAT Threshold status
  const vatThreshold = 500_000;
  const vatMandatoryByLaw =
    effectiveVatRate > 0 &&
    taxableRatio > 0 &&
    (immediateMandatory || trailing12MonthsSales >= vatThreshold);

  let vatObligationReason = '';
  if (effectiveVatRate === 0 || taxableRatio === 0) {
    vatObligationReason = 'النشاط أو المبيعات المحددة معفاة من ضريبة القيمة المضافة وفقاً للجدول المرفق بالقانون.';
  } else if (immediateMandatory) {
    vatObligationReason =
      'تسجيل إلزامي من اليوم الأول (الأنشطة الخاضعة لضريبة الجدول أو الاستيراد والتصدير لا يُطبق عليها حد الـ 500 ألف جم).';
  } else if (trailing12MonthsSales >= vatThreshold) {
    vatObligationReason =
      `تجاوزت مبيعات آخر 12 شهراً حد التسجيل الإلزامي (${vatThreshold.toLocaleString('en-US')} جم) ويجب التسجيل وتقديم الإقرارات الشهرية.`;
  } else {
    vatObligationReason =
      `المبيعات خلال 12 شهراً أقل من حد التسجيل الإلزامي (${vatThreshold.toLocaleString('en-US')} جم)؛ التسجيل اختياري حالياً.`;
  }

  // VAT Calculations
  const vatActiveForCalc = profile.vatRegistered || vatMandatoryByLaw;
  const rawTaxableSales = netSalesRaw * taxableRatio;
  let taxableSalesBase = rawTaxableSales;
  let outputVat = 0;

  if (effectiveVatRate > 0 && vatActiveForCalc) {
    const rateDecimal = effectiveVatRate / 100;
    if (profile.pricesIncludeVat) {
      taxableSalesBase = rawTaxableSales / (1 + rateDecimal);
      outputVat = rawTaxableSales - taxableSalesBase;
    } else {
      taxableSalesBase = rawTaxableSales;
      outputVat = taxableSalesBase * rateDecimal;
    }
  }

  let deductibleInputVat = 0;
  if (effectiveVatRate > 0 && vatActiveForCalc && allowInputCredit) {
    const rateDecimal = effectiveVatRate / 100;
    const taxablePurchases = netPurchasesRaw * taxableRatio;
    deductibleInputVat = profile.pricesIncludeVat
      ? taxablePurchases - taxablePurchases / (1 + rateDecimal)
      : taxablePurchases * rateDecimal;
  }

  // If business is VAT-registered & prices include VAT, net accounting revenue excludes collected VAT
  const netSalesExVat =
    vatActiveForCalc && profile.pricesIncludeVat ? netSalesRaw - outputVat : netSalesRaw;
  const netPurchasesExVat =
    vatActiveForCalc && allowInputCredit && profile.pricesIncludeVat
      ? netPurchasesRaw - deductibleInputVat
      : netPurchasesRaw;

  const grossProfit = netSalesExVat - salesCost;
  const accountingNetProfit = grossProfit + otherRevenues - operatingExpenses;

  const netVatPayable = Number((outputVat - deductibleInputVat).toFixed(2));
  const vatDuePositive = profile.vatRegistered ? Math.max(0, netVatPayable) : 0;

  // Annualized figures for Income Tax regimes
  const annualizedTurnover = netSalesExVat * annualizationFactor;
  const annualizedNetProfit = accountingNetProfit * annualizationFactor;

  // 1) Standard Regime (Law 91/2005 & Law 7/2024 or 22.5% Corporate)
  const indCalc = calculateIndividualIncomeTaxLaw7_2024(annualizedNetProfit);
  const stdAnnualTax =
    profile.legalEntity === 'corporate'
      ? Math.max(0, Number((annualizedNetProfit * 0.225).toFixed(2)))
      : indCalc.tax;

  // 2) Law 6/2025 Simplified Regime
  const law6Calc = calculateLaw6_2025Tax(annualizedTurnover);

  // 3) Law 152/2020 SME Regime
  const law152Calc = calculateLaw152_2020Tax(annualizedTurnover);

  const comparisonRaw = [
    {
      regime: 'standard' as EgyptianTaxRegime,
      title:
        profile.legalEntity === 'corporate'
          ? 'النظام العادي (شركات 22.5%)'
          : 'النظام العادي (شرائح الأفراد - قانون 7 لسنة 2024)',
      eligible: true,
      annualTax: stdAnnualTax,
      periodTax: Number((stdAnnualTax / annualizationFactor).toFixed(2)),
      effectiveOnSalesPct:
        annualizedTurnover > 0 ? Number(((stdAnnualTax / annualizedTurnover) * 100).toFixed(2)) : 0,
      note:
        profile.legalEntity === 'corporate'
          ? '22.5% من صافي الربح الضريبي السنوي'
          : indCalc.phaseOutNote,
    },
    {
      regime: 'law6_2025' as EgyptianTaxRegime,
      title: 'النظام المبسط (قانون التيسيرات 6 لسنة 2025)',
      eligible: law6Calc.eligible,
      annualTax: law6Calc.tax,
      periodTax: Number((law6Calc.tax / annualizationFactor).toFixed(2)),
      effectiveOnSalesPct: law6Calc.eligible ? law6Calc.rate : 0,
      note: law6Calc.tierLabel,
    },
    {
      regime: 'law152_2020' as EgyptianTaxRegime,
      title: 'قانون تنمية المشروعات (152 لسنة 2020)',
      eligible: law152Calc.eligible,
      annualTax: law152Calc.tax,
      periodTax: Number((law152Calc.tax / annualizationFactor).toFixed(2)),
      effectiveOnSalesPct:
        law152Calc.eligible && annualizedTurnover > 0
          ? Number(((law152Calc.tax / annualizedTurnover) * 100).toFixed(2))
          : 0,
      note: law152Calc.rateOrFixedLabel,
    },
  ];

  const eligibleComparisons = comparisonRaw.filter((c) => c.eligible);
  const minTax =
    eligibleComparisons.length > 0
      ? Math.min(...eligibleComparisons.map((c) => c.annualTax))
      : stdAnnualTax;

  const comparison = comparisonRaw.map((c) => ({
    ...c,
    isLowest: c.eligible && c.annualTax === minTax,
  }));

  const selectedComparison =
    comparison.find((c) => c.regime === profile.taxRegime) || comparison[0];

  const selectedAnnualIncomeTax = selectedComparison.eligible
    ? selectedComparison.annualTax
    : stdAnnualTax;
  const selectedPeriodIncomeTax = selectedComparison.eligible
    ? selectedComparison.periodTax
    : Number((stdAnnualTax / annualizationFactor).toFixed(2));
  const selectedIncomeTaxNote = selectedComparison.eligible
    ? selectedComparison.note
    : `تم الاحتساب بالنظام العادي لأن حجم الأعمال تجاوز الحد الأقصى للنظام المختار.`;

  // Withholding Tax (Form 41) on purchases & expenses > 300 EGP
  // Note: Law 6 of 2025 exempts enrolled SMEs from withholding system; otherwise obligated entities withhold 1%/3%/5%
  const whtApplicablePurchases = purchases.filter((p) => p.netTotal > 300);
  const whtApplicableExpenses = operatingExpensesList.filter((e) => e.amount > 300);
  const whtBaseAmount =
    whtApplicablePurchases.reduce((s, p) => s + p.netTotal, 0) +
    whtApplicableExpenses.reduce((s, e) => s + e.amount, 0);
  const whtRate = activity.defaultWhtRate;
  const whtPayableAmount =
    profile.isWithholdingObligated && profile.taxRegime !== 'law6_2025'
      ? Number(((whtBaseAmount * whtRate) / 100).toFixed(2))
      : 0;

  const totalBusinessTaxDuePeriod = Number((selectedPeriodIncomeTax + vatDuePositive).toFixed(2));
  const totalWithForm41Period = Number((totalBusinessTaxDuePeriod + whtPayableAmount).toFixed(2));

  return {
    periodDays,
    annualizationFactor,
    trailing12MonthsSales: Number(trailing12MonthsSales.toFixed(2)),
    grossSales: Number(grossSales.toFixed(2)),
    saleReturns: Number(saleReturnsTotal.toFixed(2)),
    netSales: Number(netSalesExVat.toFixed(2)),
    salesCost: Number(salesCost.toFixed(2)),
    grossProfit: Number(grossProfit.toFixed(2)),
    netPurchases: Number(netPurchasesExVat.toFixed(2)),
    operatingExpenses: Number(operatingExpenses.toFixed(2)),
    otherRevenues: Number(otherRevenues.toFixed(2)),
    accountingNetProfit: Number(accountingNetProfit.toFixed(2)),
    annualizedTurnover: Number(annualizedTurnover.toFixed(2)),
    annualizedNetProfit: Number(annualizedNetProfit.toFixed(2)),
    effectiveVatRate,
    vatMandatoryByLaw,
    vatObligationReason,
    taxableSalesBase: Number(taxableSalesBase.toFixed(2)),
    outputVat: Number(outputVat.toFixed(2)),
    deductibleInputVat: Number(deductibleInputVat.toFixed(2)),
    netVatPayable,
    selectedAnnualIncomeTax,
    selectedPeriodIncomeTax,
    selectedIncomeTaxNote,
    individualBrackets: profile.legalEntity === 'individual' ? indCalc.brackets : [],
    comparison,
    whtEligibleTransactionsCount: whtApplicablePurchases.length + whtApplicableExpenses.length,
    whtBaseAmount: Number(whtBaseAmount.toFixed(2)),
    whtRate,
    whtPayableAmount,
    totalBusinessTaxDuePeriod,
    totalWithForm41Period,
  };
}
