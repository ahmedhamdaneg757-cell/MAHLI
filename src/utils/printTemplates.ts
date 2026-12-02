import type {
  AppSettings,
  BuiltInPrintTemplateId,
  CustomPrintTemplate,
  Invoice,
  InvoiceType,
  PrintDocType,
  TreasuryTransaction,
} from '../types/sahl';

export interface PrintDocTypeOption {
  id: PrintDocType;
  label: string;
  defaultTitle: string;
}

export const PRINT_DOC_TYPES: PrintDocTypeOption[] = [
  { id: 'sale', label: 'فاتورة المبيعات', defaultTitle: 'فاتورة' },
  { id: 'sale_return', label: 'فاتورة مرتجع المبيعات', defaultTitle: 'مرتجع مبيعات' },
  { id: 'quote', label: 'عرض أسعار', defaultTitle: 'عرض أسعار' },
  { id: 'purchase', label: 'فاتورة المشتريات', defaultTitle: 'فاتورة مشتريات' },
  { id: 'purchase_return', label: 'فاتورة مرتجع المشتريات', defaultTitle: 'مرتجع مشتريات' },
  { id: 'payment', label: 'سند صرف', defaultTitle: 'سند صرف' },
  { id: 'receipt', label: 'سند قبض', defaultTitle: 'سند قبض' },
  { id: 'stock_count', label: 'جرد بضاعة', defaultTitle: 'جرد بضاعة' },
  { id: 'transfer', label: 'تحويل بين الفروع', defaultTitle: 'تحويل لمخزن' },
  { id: 'stock_adjust', label: 'تسوية بضاعة', defaultTitle: 'تسوية بضاعة' },
];

export const BUILTIN_PRINT_TEMPLATES: BuiltInPrintTemplateId[] = [
  'Basic',
  'Small Receipt',
  'Template 01',
  'Template 02',
  'Template 03',
  'Template 04',
];

export const TEMPLATE_EXCEL_TAGS = [
  { tag: '<Data.id#>', label: 'رقم المستند' },
  { tag: '<Data.reference#>', label: 'المرجع' },
  { tag: '<Data.date1#>', label: 'التاريخ' },
  { tag: '<Account_title#>', label: 'اسم الحساب' },
  { tag: '<Items.title#>', label: 'اسم الصنف' },
  { tag: '<Items.qty#>', label: 'الكمية' },
  { tag: '<Items.price#>', label: 'السعر' },
  { tag: '<Items.total_price#>', label: 'إجمالى السطر' },
  { tag: '<Data.total_price#>', label: 'الإجمالى' },
  { tag: '<Data.discount#>', label: 'الخصم' },
  { tag: '<Data.net_price#>', label: 'الصافى' },
  { tag: '<AmountString#>', label: 'تفقيط المبلغ' },
];

export function invoiceTypeToPrintDocType(type: InvoiceType): PrintDocType {
  if (type === 'sale') return 'sale';
  if (type === 'sale_return') return 'sale_return';
  if (type === 'quote') return 'quote';
  if (type === 'purchase') return 'purchase';
  if (type === 'purchase_return') return 'purchase_return';
  if (type === 'stock_count') return 'stock_count';
  return 'transfer';
}

export function getPrintDocTypeLabel(docType: PrintDocType): string {
  return PRINT_DOC_TYPES.find((d) => d.id === docType)?.label || 'فاتورة المبيعات';
}

export function getDefaultDocTitle(docType: PrintDocType): string {
  return PRINT_DOC_TYPES.find((d) => d.id === docType)?.defaultTitle || 'فاتورة';
}

export function getBuiltInTemplateConfig(
  baseId: BuiltInPrintTemplateId,
  docType: PrintDocType
): CustomPrintTemplate {
  const title = getDefaultDocTitle(docType);
  const now = new Date().toISOString();

  switch (baseId) {
    case 'Small Receipt':
      return {
        id: baseId,
        name: baseId,
        docType,
        baseTemplateId: baseId,
        paperWidth: '80mm',
        accentColor: '#111827',
        headerGreeting: '',
        documentTitle: title,
        footerMessage: 'شكرا لزيارتكم',
        showLogoBadge: false,
        showContactLines: true,
        showAccountDetails: true,
        showSalesRep: true,
        showUsername: true,
        showBalanceSummary: true,
        showItemCode: false,
        showUnit: false,
        showDiscount: false,
        showSerials: true,
        showAmountInWords: false,
        customHeaderTags: '',
        customFooterTags: '',
        updatedAt: now,
      };
    case 'Template 01':
      return {
        id: baseId,
        name: baseId,
        docType,
        baseTemplateId: baseId,
        paperWidth: 'a4',
        accentColor: '#1E293B',
        headerGreeting: 'أهلاً بكم',
        documentTitle: title,
        footerMessage: 'شكرا لتعاملكم معنا',
        showLogoBadge: true,
        showContactLines: true,
        showAccountDetails: true,
        showSalesRep: true,
        showUsername: true,
        showBalanceSummary: true,
        showItemCode: true,
        showUnit: true,
        showDiscount: true,
        showSerials: true,
        showAmountInWords: true,
        customHeaderTags: '',
        customFooterTags: '',
        updatedAt: now,
      };
    case 'Template 02':
      return {
        id: baseId,
        name: baseId,
        docType,
        baseTemplateId: baseId,
        paperWidth: 'a4',
        accentColor: '#0284C7',
        headerGreeting: '',
        documentTitle: title,
        footerMessage: 'شكرا لزيارتكم',
        showLogoBadge: true,
        showContactLines: true,
        showAccountDetails: true,
        showSalesRep: true,
        showUsername: true,
        showBalanceSummary: true,
        showItemCode: true,
        showUnit: true,
        showDiscount: true,
        showSerials: true,
        showAmountInWords: false,
        customHeaderTags: '',
        customFooterTags: '',
        updatedAt: now,
      };
    case 'Template 03':
      return {
        id: baseId,
        name: baseId,
        docType,
        baseTemplateId: baseId,
        paperWidth: 'a5',
        accentColor: '#374151',
        headerGreeting: 'أهلا بكم',
        documentTitle: title,
        footerMessage: 'شكرا لزيارتكم',
        showLogoBadge: false,
        showContactLines: true,
        showAccountDetails: true,
        showSalesRep: true,
        showUsername: true,
        showBalanceSummary: true,
        showItemCode: false,
        showUnit: false,
        showDiscount: false,
        showSerials: true,
        showAmountInWords: false,
        customHeaderTags: '',
        customFooterTags: '',
        updatedAt: now,
      };
    case 'Template 04':
      return {
        id: baseId,
        name: baseId,
        docType,
        baseTemplateId: baseId,
        paperWidth: 'a4',
        accentColor: '#5BA15A',
        headerGreeting: '',
        documentTitle: title,
        footerMessage: 'شكرا لزيارتكم',
        showLogoBadge: true,
        showContactLines: true,
        showAccountDetails: true,
        showSalesRep: true,
        showUsername: true,
        showBalanceSummary: true,
        showItemCode: false,
        showUnit: false,
        showDiscount: false,
        showSerials: true,
        showAmountInWords: false,
        customHeaderTags: '',
        customFooterTags: '',
        updatedAt: now,
      };
    case 'Basic':
    default:
      return {
        id: 'Basic',
        name: 'Basic',
        docType,
        baseTemplateId: 'Basic',
        paperWidth: 'a4',
        accentColor: '#2D2D2D',
        headerGreeting: '',
        documentTitle: title,
        footerMessage: 'شكرا لزيارتكم',
        showLogoBadge: true,
        showContactLines: true,
        showAccountDetails: true,
        showSalesRep: true,
        showUsername: true,
        showBalanceSummary: true,
        showItemCode: true,
        showUnit: true,
        showDiscount: true,
        showSerials: true,
        showAmountInWords: false,
        customHeaderTags: '',
        customFooterTags: '',
        updatedAt: now,
      };
  }
}

export function resolvePrintTemplate(
  settings: AppSettings | undefined,
  docType: PrintDocType,
  overrideId?: string
): CustomPrintTemplate {
  const chosenId = overrideId || settings?.selectedPrintTemplates?.[docType] || 'Basic';
  const custom = (settings?.customPrintTemplates || []).find((t) => t.id === chosenId);
  if (custom) return custom;
  if ((BUILTIN_PRINT_TEMPLATES as string[]).includes(chosenId)) {
    return getBuiltInTemplateConfig(chosenId as BuiltInPrintTemplateId, docType);
  }
  return getBuiltInTemplateConfig('Basic', docType);
}

export function numberToArabicWords(num: number): string {
  const whole = Math.floor(Math.abs(num));
  if (whole === 0) return 'صفر فقط لا غير';

  const ones = [
    '',
    'واحد',
    'اثنان',
    'ثلاثة',
    'أربعة',
    'خمسة',
    'ستة',
    'سبعة',
    'ثمانية',
    'تسعة',
    'عشرة',
    'أحد عشر',
    'اثنا عشر',
    'ثلاثة عشر',
    'أربعة عشر',
    'خمسة عشر',
    'ستة عشر',
    'سبعة عشر',
    'ثمانية عشر',
    'تسعة عشر',
  ];
  const tens = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثلاثون', 'تسعون'];
  tens[8] = 'ثمانون';
  const hundreds = [
    '',
    'مائة',
    'مائتان',
    'ثلاثمائة',
    'أربعمائة',
    'خمسمائة',
    'ستمائة',
    'سبعمائة',
    'ثمانمائة',
    'تسعمائة',
  ];

  const under1000 = (n: number): string => {
    const parts: string[] = [];
    const h = Math.floor(n / 100);
    const rem = n % 100;
    if (h > 0) parts.push(hundreds[h]);
    if (rem > 0) {
      if (rem < 20) {
        parts.push(ones[rem]);
      } else {
        const u = rem % 10;
        const t = Math.floor(rem / 10);
        if (u > 0) parts.push(`${ones[u]} و${tens[t]}`);
        else parts.push(tens[t]);
      }
    }
    return parts.join(' و');
  };

  const millions = Math.floor(whole / 1_000_000);
  const thousands = Math.floor((whole % 1_000_000) / 1000);
  const rest = whole % 1000;

  const chunks: string[] = [];
  if (millions > 0) {
    if (millions === 1) chunks.push('مليون');
    else if (millions === 2) chunks.push('مليونان');
    else if (millions <= 10) chunks.push(`${under1000(millions)} ملايين`);
    else chunks.push(`${under1000(millions)} مليون`);
  }
  if (thousands > 0) {
    if (thousands === 1) chunks.push('ألف');
    else if (thousands === 2) chunks.push('ألفان');
    else if (thousands <= 10) chunks.push(`${under1000(thousands)} آلاف`);
    else chunks.push(`${under1000(thousands)} ألف`);
  }
  if (rest > 0) {
    chunks.push(under1000(rest));
  }

  return `${chunks.join(' و')} فقط لا غير`;
}

export function interpolateTemplateTags(
  raw: string,
  values: {
    id: string;
    reference: string;
    date: string;
    accountTitle: string;
    subtotal: string;
    discount: string;
    netTotal: string;
    amountWords: string;
  }
): string {
  if (!raw.trim()) return '';
  return raw
    .replace(/<Data\.id#>/g, values.id)
    .replace(/<Data\.reference#>/g, values.reference || '-')
    .replace(/<Data\.date1#>/g, values.date)
    .replace(/<Account_title#>/g, values.accountTitle || '-')
    .replace(/<Data\.total_price#>/g, values.subtotal)
    .replace(/<Data\.discount#>/g, values.discount)
    .replace(/<Data\.net_price#>/g, values.netTotal)
    .replace(/<AmountString#>/g, values.amountWords);
}

export function buildSamplePreviewData(docType: PrintDocType): {
  invoice?: Invoice;
  voucher?: { tx: TreasuryTransaction; afterBalance: number | null };
} {
  const today = new Date().toISOString().slice(0, 10);

  if (docType === 'receipt' || docType === 'payment') {
    const isReceipt = docType === 'receipt';
    return {
      voucher: {
        tx: {
          id: 'sample-tx',
          movementNumber: 2868,
          type: isReceipt ? 'receipt' : 'payment',
          amount: 1500,
          accountId: 'acc-1',
          accountName: isReceipt ? 'شركة النور للتجارة' : 'المورد العالمى',
          category: isReceipt ? 'تحصيل عميل' : 'سداد مورد',
          notes: 'دفعة تحت الحساب',
          safeId: 'safe-1',
          safeName: 'الخزينة العامة',
          reference: 'REF-104',
          date: today,
          time: '06:38:10 م',
          username: 'مدير النظام',
        },
        afterBalance: 4250,
      },
    };
  }

  const invType: InvoiceType =
    docType === 'stock_adjust' ? 'stock_count' : (docType as InvoiceType);

  return {
    invoice: {
      id: 'sample-inv',
      invoiceNumber: 346,
      type: invType,
      date: today,
      createdAt: new Date().toISOString(),
      accountId: 'acc-sample',
      accountName: 'شركة النور للتجارة',
      paymentMethod: 'credit',
      warehouseId: 'wh-1',
      warehouseName: 'المخزن الرئيسى',
      toWarehouseId: invType === 'transfer' ? 'wh-2' : undefined,
      toWarehouseName: invType === 'transfer' ? 'المعرض' : undefined,
      safeId: 'safe-1',
      safeName: 'الخزينة العامة',
      priceListIndex: 0,
      salesRepId: null,
      salesRepName: 'أحمد محمود',
      reference: 'PO-209',
      notes: '',
      lines: [
        {
          id: 'sl-1',
          itemId: 'i1',
          itemCodeNumber: 18,
          itemName: 'طابعة باركود حرارية Xprinter',
          unitName: 'قطعة',
          unitRatio: 1,
          availableQty: 14,
          quantity: 2,
          price: 1850,
          costAtSale: 1450,
          discountPercent: 0,
          discountAmount: 0,
          total: 3700,
          serials: ['XP-99012', 'XP-99013'],
          shipmentCode: '',
        },
        {
          id: 'sl-2',
          itemId: 'i2',
          itemCodeNumber: 16,
          itemName: 'سكانر باركود ليزر لاسلكى',
          unitName: 'قطعة',
          unitRatio: 1,
          availableQty: 25,
          quantity: 3,
          price: 920,
          costAtSale: 710,
          discountPercent: 0,
          discountAmount: 60,
          total: 2700,
          serials: [],
          shipmentCode: '',
        },
        {
          id: 'sl-3',
          itemId: 'i3',
          itemCodeNumber: 17,
          itemName: 'بكرة ورق كاشير 80 مم',
          unitName: 'كرتونة',
          unitRatio: 1,
          availableQty: 40,
          quantity: 5,
          price: 180,
          costAtSale: 140,
          discountPercent: 0,
          discountAmount: 0,
          total: 900,
          serials: [],
          shipmentCode: '',
        },
      ],
      subtotal: 7360,
      discountAmount: 200,
      discountPercent: 0,
      netTotal: 7100,
      paidAmount: 0,
      previousBalance: 4654.5,
      currentBalance: 11754.5,
      validUntil: invType === 'quote' ? today : undefined,
      username: 'مدير النظام',
    },
  };
}
