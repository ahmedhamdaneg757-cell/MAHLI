import React, { useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Power,
  Printer,
  Search,
  X,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { Account } from '../types/sahl';
import { exportTableToExcel, formatMoney } from '../utils/formatters';
import { AccountFormModal } from './AccountsScreen';
import { triggerReliablePrint } from '../utils/printHelper';

export type AnalysisMode = 'purchase' | 'sales';
export type AnalysisGroupBy =
  | 'warehouse'
  | 'account'
  | 'sales_rep'
  | 'item'
  | 'month'
  | 'day'
  | 'user'
  | 'category'
  | 'brand'
  | 'manufacturer';

type SortKey =
  | 'label'
  | 'invoicesCount'
  | 'mainQty'
  | 'mainTotal'
  | 'returnQty'
  | 'returnTotal'
  | 'netQty'
  | 'netTotal'
  | 'netCost'
  | 'netProfit'
  | 'profitToCostPct'
  | 'sharePct'
  | 'profitSharePct';

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatPeriodMonth(ym: string): string {
  const [y, m] = ym.split('-');
  const idx = Number(m) - 1;
  if (!y || Number.isNaN(idx) || idx < 0 || idx > 11) return ym;
  return `${ym} ${MONTH_SHORT[idx]}`;
}

export function ReportsHubView({ tabId }: { tabId: string }) {
  const { currentUser, closeTab, openTab, showToast } = useSahl();
  if (!currentUser) return null;
  const perms = currentUser.permissions;

  const cards = [
    {
      title: 'لوحة المكسب والخسارة (ملخص المحل)',
      desc: 'داش بورد بسيطة وواضحة لأصحاب المحلات توضح صافي المكسب أو الخسارة، المبيعات، التكلفة، المصاريف، الفلوس بالخزينة، الديون، وقيمة البضاعة الآن',
      onClick: () =>
        openTab('reports', 'لوحة المكسب والخسارة', { reportType: 'owner_dashboard' }, true),
    },
    {
      title: 'تقرير الحركة اليومية',
      desc: 'يعرض جميع الفواتير والسندات التى تم تسجيلها خلال يوم أو أى فترة',
      onClick: () => openTab('reports', 'تقرير الحركة اليومية', { reportType: 'daily' }, true),
    },
    {
      title: 'تقرير مفصل عن مدة',
      desc: 'تقرير شامل ومفصل لفترة محددة يشمل قائمة الدخل والأرباح، الفواتير، الأصناف، الحسابات، وحركة الخزينة والبنود',
      onClick: () => openTab('reports', 'تقرير مفصل عن مدة', { reportType: 'period_detailed' }, true),
    },
    {
      title: 'تقرير تحليل المبيعات',
      desc: 'يتيح لك هذا التقرير إمكانية تحليل المبيعات حسب المخزن أو العميل أو المندوب ... وأدوات متعددة أخرى لتحليل المبيعات والمرتجعات كمية وقيمة',
      onClick: () => {
        if (!perms.general.advancedReports) {
          showToast('ليس لديك صلاحية التقارير المتقدمة', 'error');
          return;
        }
        openTab('reports', 'تقرير تحليل المبيعات', { reportType: 'sales_analysis' }, true);
      },
    },
    {
      title: 'تقرير تحليل المشتريات',
      desc: 'يتيح لك هذا التقرير إمكانية تحليل المشتريات حسب المخزن أو العميل أو المندوب ... وأدوات متعددة أخرى لتحليل المشتريات والمرتجعات كمية وقيمة',
      onClick: () => {
        if (!perms.general.advancedReports) {
          showToast('ليس لديك صلاحية التقارير المتقدمة', 'error');
          return;
        }
        openTab('reports', 'تقرير تحليل المشتريات', { reportType: 'purchase_analysis' }, true);
      },
    },
    {
      title: 'تقرير حركة الأصناف خلال مدة',
      desc: 'يعرض كود الصنف واسمه وتصنيفه ورصيد أول المدة والوارد والمنصرف والمرتجعات والتسويات ورصيد وقيمة آخر المدة خلال أى فترة محددة',
      onClick: () =>
        openTab('reports', 'تقرير حركة الأصناف خلال مدة', { reportType: 'items_period_summary' }, true),
    },
    {
      title: 'تقرير جرد الأصناف والمخزون',
      desc: 'يعرض الكود، الصنف، المكان (المخزن)، الكمية الحالية، والقيمة الحالية لكل صنف مع فلتر للأصناف التي رصيدها صفر وإمكانية إدخال العد الفعلي وترحيل الفروقات',
      onClick: () =>
        openTab('reports', 'تقرير جرد الأصناف والمخزون', { reportType: 'inventory_count' }, true),
    },
    {
      title: 'تقرير الشركاء والأسهم وتوزيع الأرباح',
      desc: 'يعرض عدد أسهم كل شريك بسعر الدخول، نسبة الملكية، صافي أرباحه خلال المدة، نسبة العائد ROI، المسحوبات، والأرباح المتاحة للسحب مع رسوم بيانية توضيحية',
      onClick: () =>
        openTab('reports', 'تقرير الشركاء والأسهم والأرباح', { reportType: 'partners_report' }, true),
    },
    {
      title: 'تقرير حالة الشركاء الاستثمارية',
      desc: 'يعرض إجمالي قيمة رأس المال، إجمالي الأرباح الموزعة، ونسبة كل شريك حالياً إجمالياً أو لكل شريك على حدة مع مراعاة تواريخ الدخول والخروج من الشراكة',
      onClick: () =>
        openTab(
          'reports',
          'تقرير حالة الشركاء الاستثمارية',
          { reportType: 'partners_investment_status' },
          true
        ),
    },
    {
      title: 'تقرير الضرائب المستحقة (قانون الضرائب المصري)',
      desc: 'يحسب الضرائب المستحقة تلقائياً حسب طبيعة النشاط (ضريبة الدخل 91/2005 و7/2024، التيسيرات 6/2025 و152/2020، القيمة المضافة، ونموذج 41)',
      onClick: () =>
        openTab(
          'reports',
          'تقرير الضرائب المستحقة (القانون المصري)',
          { reportType: 'egypt_taxes' },
          true
        ),
    },
    {
      title: 'تقرير الآجل ومواعيد الاستحقاق التفصيلي',
      desc: 'يعرض جميع الأشخاص والحسابات ذوي الآجل، الفواتير والأقساط المستحقة، مواعيد الاستحقاق، المتأخرات، تحليل أعمار الديون، وسجل الحركات والسدادات',
      onClick: () =>
        openTab(
          'reports',
          'تقرير الآجل ومواعيد الاستحقاق',
          { reportType: 'credit_due_report' },
          true
        ),
    },
  ];

  return (
    <div className="flex-1 bg-white flex flex-col overflow-y-auto p-5 gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-[#8E2433]">تقارير</h1>
        <button
          type="button"
          onClick={() => closeTab(tabId)}
          className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer"
        >
          <Power className="w-4 h-4 text-rose-600" />
          <span>إغلاق</span>
        </button>
      </div>

      <div className="max-w-4xl w-full mr-auto space-y-4 pt-2 pb-6">
        {cards.map((c) => (
          <button
            key={c.title}
            type="button"
            onClick={c.onClick}
            className="w-full flex items-center gap-4 text-right p-2 hover:bg-slate-50 transition-colors cursor-pointer group"
          >
            <div className="w-20 h-20 bg-[#F5F5F5] border border-slate-300 flex items-center justify-center shrink-0 shadow-xs">
              <div className="w-12 h-12 bg-[#12A154] text-white flex items-center justify-center rounded-xs">
                <BarChart3 className="w-8 h-8" strokeWidth={2} />
              </div>
            </div>
            <div className="flex-1 space-y-1">
              <div className="text-xl font-bold text-[#00A2E8] group-hover:underline">{c.title}</div>
              <p className="text-xs text-slate-700 leading-relaxed">{c.desc}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

export function AnalysisReportView({
  tabId,
  mode,
}: {
  tabId: string;
  mode: AnalysisMode;
}) {
  const { db, currentUser, closeTab, saveAccount, showToast } = useSahl();

  const today = new Date().toISOString().slice(0, 10);
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const monthStart = `${today.slice(0, 8)}01`;

  const [groupBy, setGroupBy] = useState<AnalysisGroupBy>('warehouse');
  const [hasSearched, setHasSearched] = useState(false);
  const [detailMode, setDetailMode] = useState<'simple' | 'detailed'>(
    mode === 'sales' ? 'simple' : 'detailed'
  );
  const [periodPreset, setPeriodPreset] = useState<'today' | 'month' | 'year' | 'all' | 'custom'>('all');
  const [fromDate, setFromDate] = useState('2000-01-01');
  const [toDate, setToDate] = useState('2099-12-31');
  const [warehouseFilter, setWarehouseFilter] = useState('');
  const [userFilter, setUserFilter] = useState('');
  const [salesRepFilter, setSalesRepFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'cash' | 'credit'>('all');
  const [accountIdFilter, setAccountIdFilter] = useState('');
  const [accountQuery, setAccountQuery] = useState('');
  const [showAccountOverlay, setShowAccountOverlay] = useState(false);
  const [overlaySelectedAccountId, setOverlaySelectedAccountId] = useState('');
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [catFilter, setCatFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [manufacturerFilter, setManufacturerFilter] = useState('');
  const [selectedRowKey, setSelectedRowKey] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('netTotal');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const fromDateRef = useRef<HTMLInputElement>(null);
  const toDateRef = useRef<HTMLInputElement>(null);

  const applyPreset = (preset: 'today' | 'month' | 'year' | 'all' | 'custom') => {
    setPeriodPreset(preset);
    if (preset === 'today') {
      setFromDate(today);
      setToDate(today);
    } else if (preset === 'month') {
      setFromDate(monthStart);
      setToDate(today);
    } else if (preset === 'year') {
      setFromDate(yearStart);
      setToDate(today);
    } else if (preset === 'all') {
      setFromDate('2000-01-01');
      setToDate('2099-12-31');
    }
  };

  const uniqueBrands = useMemo(() => {
    if (!db) return [];
    return Array.from(new Set(db.items.map((i) => i.brand || '').filter(Boolean)));
  }, [db]);

  const uniqueManufacturers = useMemo(() => {
    if (!db) return [];
    return Array.from(new Set(db.items.map((i) => i.manufacturer || '').filter(Boolean)));
  }, [db]);

  const radioOptions: Array<{ id: AnalysisGroupBy; label: string }> =
    mode === 'purchase'
      ? [
          { id: 'warehouse', label: 'المخزن' },
          { id: 'account', label: 'المورد' },
          { id: 'item', label: 'الصنف' },
          { id: 'month', label: 'الشهور' },
          { id: 'day', label: 'الأيام' },
          { id: 'user', label: 'المستخدم' },
          { id: 'category', label: 'تصنيف الصنف' },
          { id: 'brand', label: 'الماركة' },
          { id: 'manufacturer', label: 'المصنع' },
        ]
      : [
          { id: 'warehouse', label: 'المخزن' },
          { id: 'account', label: 'العميل' },
          { id: 'item', label: 'الصنف' },
          { id: 'month', label: 'الشهور' },
          { id: 'day', label: 'الأيام' },
          { id: 'sales_rep', label: 'مندوب البيع' },
          { id: 'user', label: 'المستخدم' },
          { id: 'category', label: 'تصنيف الصنف' },
          { id: 'brand', label: 'الماركة' },
          { id: 'manufacturer', label: 'المصنع' },
        ];

  const groupedRows = useMemo(() => {
    if (!db || !hasSearched) return [];

    const mainType = mode === 'purchase' ? 'purchase' : 'sale';
    const returnType = mode === 'purchase' ? 'purchase_return' : 'sale_return';
    const itemsMap = new Map(db.items.map((i) => [i.id, i]));
    const accountsMap = new Map(db.accounts.map((a) => [a.id, a]));

    type Bucket = {
      key: string;
      code: string;
      label: string;
      extraCategory: string;
      invoiceIds: Set<string>;
      mainQty: number;
      mainTotal: number;
      returnQty: number;
      returnTotal: number;
      mainCost: number;
      returnCost: number;
    };

    const buckets = new Map<string, Bucket>();

    const ensureBucket = (key: string, label: string, code = '', extraCategory = ''): Bucket => {
      let b = buckets.get(key);
      if (!b) {
        b = {
          key,
          code,
          label,
          extraCategory,
          invoiceIds: new Set<string>(),
          mainQty: 0,
          mainTotal: 0,
          returnQty: 0,
          returnTotal: 0,
          mainCost: 0,
          returnCost: 0,
        };
        buckets.set(key, b);
      }
      return b;
    };

    for (const inv of db.invoices) {
      if (inv.type !== mainType && inv.type !== returnType) continue;
      if (inv.date < fromDate || inv.date > toDate) continue;
      if (warehouseFilter && inv.warehouseId !== warehouseFilter) continue;
      if (userFilter && inv.username !== userFilter) continue;
      if (mode === 'sales' && salesRepFilter && inv.salesRepId !== salesRepFilter) continue;
      if (paymentFilter !== 'all' && inv.paymentMethod !== paymentFilter) continue;
      if (accountIdFilter && inv.accountId !== accountIdFilter) continue;

      const isReturn = inv.type === returnType;

      for (const line of inv.lines) {
        const master = itemsMap.get(line.itemId);
        if (catFilter && (master?.category || '') !== catFilter) continue;
        if (brandFilter && (master?.brand || '') !== brandFilter) continue;
        if (manufacturerFilter && (master?.manufacturer || '') !== manufacturerFilter) continue;

        let bKey = '';
        let bLabel = '';
        let bCode = '';
        let bExtra = '';

        switch (groupBy) {
          case 'warehouse':
            bKey = inv.warehouseId || 'wh-none';
            bLabel = inv.warehouseName || 'غير محدد';
            break;
          case 'account': {
            const acc = inv.accountId ? accountsMap.get(inv.accountId) : undefined;
            bKey = inv.accountId || 'cash-account';
            bCode = acc ? String(acc.accountNumber) : '';
            bLabel = inv.accountName || (mode === 'purchase' ? 'مورد نقدى' : 'عميل نقدى');
            break;
          }
          case 'sales_rep': {
            const rep = inv.salesRepId ? accountsMap.get(inv.salesRepId) : undefined;
            bKey = inv.salesRepId || 'no-rep';
            bCode = rep ? String(rep.accountNumber) : '';
            bLabel = inv.salesRepName || 'بدون مندوب';
            break;
          }
          case 'item':
            bKey = line.itemId;
            bCode = String(line.itemCodeNumber || master?.codeNumber || '');
            bLabel = line.itemName;
            bExtra = master?.category || '';
            break;
          case 'month': {
            const ym = inv.date.slice(0, 7);
            bKey = ym;
            bLabel = formatPeriodMonth(ym);
            break;
          }
          case 'day':
            bKey = inv.date;
            bLabel = inv.date;
            break;
          case 'user':
            bKey = inv.username || 'unknown';
            bLabel = inv.username || 'غير محدد';
            break;
          case 'category':
            bKey = master?.category || 'none';
            bLabel = master?.category || 'بدون تصنيف';
            break;
          case 'brand':
            bKey = master?.brand || 'none';
            bLabel = master?.brand || 'بدون ماركة';
            break;
          case 'manufacturer':
            bKey = master?.manufacturer || 'none';
            bLabel = master?.manufacturer || 'بدون مصنع';
            break;
        }

        const bucket = ensureBucket(bKey, bLabel, bCode, bExtra);
        bucket.invoiceIds.add(inv.id);
        const baseQty = line.quantity * (line.unitRatio || 1);
        const lineCost = (line.costAtSale || master?.avgPurchasePrice || 0) * baseQty;

        if (isReturn) {
          bucket.returnQty += baseQty;
          bucket.returnTotal += line.total;
          bucket.returnCost += lineCost;
        } else {
          bucket.mainQty += baseQty;
          bucket.mainTotal += line.total;
          bucket.mainCost += lineCost;
        }
      }
    }

    const rawList = Array.from(buckets.values()).map((b) => {
      const netQty = b.mainQty - b.returnQty;
      const netTotal = b.mainTotal - b.returnTotal;
      const netCostPositive = b.mainCost - b.returnCost;
      const netProfit = netTotal - netCostPositive;
      const profitToCostPct = netCostPositive !== 0 ? (netProfit / netCostPositive) * 100 : 0;
      return {
        key: b.key,
        code: b.code,
        label: b.label,
        extraCategory: b.extraCategory,
        invoicesCount: b.invoiceIds.size,
        mainQty: b.mainQty,
        mainTotal: b.mainTotal,
        returnQty: -b.returnQty,
        returnTotal: -b.returnTotal,
        netQty,
        netTotal,
        netCost: -netCostPositive,
        netCostPositive,
        netProfit,
        profitToCostPct,
        sharePct: 0,
        profitSharePct: 0,
      };
    });

    const grandNet = rawList.reduce((s, r) => s + r.netTotal, 0);
    const grandProfit = rawList.reduce((s, r) => s + r.netProfit, 0);
    for (const r of rawList) {
      r.sharePct = grandNet !== 0 ? (r.netTotal / grandNet) * 100 : 0;
      r.profitSharePct = grandProfit !== 0 ? (r.netProfit / grandProfit) * 100 : 0;
    }

    rawList.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'label') cmp = a.label.localeCompare(b.label, 'ar');
      else cmp = Number(a[sortKey]) - Number(b[sortKey]);
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return rawList;
  }, [
    db,
    hasSearched,
    mode,
    fromDate,
    toDate,
    warehouseFilter,
    userFilter,
    salesRepFilter,
    paymentFilter,
    accountIdFilter,
    catFilter,
    brandFilter,
    manufacturerFilter,
    groupBy,
    sortKey,
    sortDir,
  ]);

  if (!db || !currentUser) return null;

  const perms = currentUser.permissions;
  const canShowProfit =
    mode === 'sales' &&
    perms.items.canViewPurchaseCost &&
    (perms.granular ? perms.granular.sales.showProfit : true);

  const isSimpleSales = mode === 'sales' && detailMode === 'simple';
  const totalNetQty = groupedRows.reduce((s, r) => s + r.netQty, 0);
  const totalNetAmount = groupedRows.reduce((s, r) => s + r.netTotal, 0);
  const totalNetCost = groupedRows.reduce((s, r) => s + r.netCost, 0);
  const totalNetProfit = groupedRows.reduce((s, r) => s + r.netProfit, 0);

  const salesReps = db.accounts.filter((a) => a.type === 'مندوب بيع');
  const selectedAccountObj = accountIdFilter
    ? db.accounts.find((a) => a.id === accountIdFilter) || null
    : null;

  const lookupAccounts = db.accounts.filter((a) => {
    if (!accountQuery.trim() || accountQuery.trim() === selectedAccountObj?.name) return true;
    const q = accountQuery.trim().toLowerCase();
    return (
      a.name.toLowerCase().includes(q) ||
      a.code.toLowerCase().includes(q) ||
      a.mobile.includes(q) ||
      String(a.accountNumber).includes(q)
    );
  });

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortDir === 'asc' ? (
      <ChevronUp className="w-3.5 h-3.5 inline-block mr-0.5 text-[#0284C7]" />
    ) : (
      <ChevronDown className="w-3.5 h-3.5 inline-block mr-0.5 text-[#0284C7]" />
    );
  };

  const mainQtyHeader = mode === 'purchase' ? 'كمية المشتريات' : 'كمية المبيعات';
  const mainTotalHeader = mode === 'purchase' ? 'إجمالى المشتريات' : 'إجمالى المبيعات';
  const titleText = mode === 'purchase' ? 'تقرير تحليل المشتريات' : 'تقرير تحليل المبيعات';

  const handleExportExcel = () => {
    const dimHeaders =
      groupBy === 'account'
        ? ['رقم الحساب', mode === 'purchase' ? 'المورد' : 'العميل']
        : groupBy === 'sales_rep'
          ? ['رقم الحساب', 'مندوب البيع']
          : groupBy === 'item'
            ? ['رقم الصنف', 'اسم الصنف', 'التصنيف']
            : groupBy === 'month' || groupBy === 'day'
              ? ['الفترة']
              : [radioOptions.find((o) => o.id === groupBy)?.label || 'البيان'];

    const metricHeaders = isSimpleSales
      ? [
          ...(groupBy !== 'item' ? ['فواتير'] : []),
          'صافى الكمية',
          'صافى الإجمالى',
          ...(canShowProfit
            ? [
                'صافى التكلفة',
                'صافى الربح',
                'نسبة الربح للتكلفة',
                'نسبة الإجمالى لإجمالى المبيعات',
                'نسبة الربح لإجمالى الربح',
              ]
            : ['نسبة الإجمالى لإجمالى المبيعات']),
        ]
      : [
          'فواتير',
          mainQtyHeader,
          mainTotalHeader,
          'كمية المرتجعات',
          'إجمالى المرتجعات',
          'صافى الكمية',
          'صافى الإجمالى',
          ...(canShowProfit
            ? ['صافى التكلفة', 'صافى الربح', 'نسبة الربح للتكلفة', 'نسبة الربح لإجمالى الربح']
            : []),
          mode === 'sales' ? 'نسبة الإجمالى لإجمالى المبيعات' : 'نسبة الإجمالى للكل',
        ];

    const headers = ['م', ...dimHeaders, ...metricHeaders];

    const rows = groupedRows.map((r, idx) => {
      const dims =
        groupBy === 'account' || groupBy === 'sales_rep'
          ? [r.code, r.label]
          : groupBy === 'item'
            ? [r.code, r.label, r.extraCategory]
            : [r.label];

      const metrics = isSimpleSales
        ? [
            ...(groupBy !== 'item' ? [r.invoicesCount] : []),
            r.netQty,
            r.netTotal,
            ...(canShowProfit
              ? [
                  r.netCost,
                  r.netProfit,
                  Number(r.profitToCostPct.toFixed(1)),
                  Number(r.sharePct.toFixed(1)),
                  Number(r.profitSharePct.toFixed(1)),
                ]
              : [Number(r.sharePct.toFixed(1))]),
          ]
        : [
            r.invoicesCount,
            r.mainQty,
            r.mainTotal,
            r.returnQty,
            r.returnTotal,
            r.netQty,
            r.netTotal,
            ...(canShowProfit
              ? [
                  r.netCost,
                  r.netProfit,
                  Number(r.profitToCostPct.toFixed(1)),
                  Number(r.profitSharePct.toFixed(1)),
                ]
              : []),
            Number(r.sharePct.toFixed(1)),
          ];

      return [idx + 1, ...dims, ...metrics];
    });

    exportTableToExcel(
      mode === 'purchase' ? 'تقرير-تحليل-المشتريات' : 'تقرير-تحليل-المبيعات',
      headers,
      rows
    );
  };

  const overlaySelectedAccount =
    db.accounts.find((a) => a.id === overlaySelectedAccountId) || lookupAccounts[0] || null;

  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden p-4 gap-2 relative">
      {/* Header + Yellow Guidance Banner */}
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-[#00A2E8] shrink-0">{titleText}</h1>

        {!hasSearched ? (
          <div className="flex-1 max-w-2xl mx-auto bg-[#FFF200] text-slate-900 py-2 px-6 text-center text-xs font-bold border border-amber-300 shadow-xs">
            حدد نوع التقرير ثم اضغط عرض التقرير .. لديك أدوات كثيرة للبحث
          </div>
        ) : (
          <div className="flex-1" />
        )}

        <button
          type="button"
          onClick={() => closeTab(tabId)}
          className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer shrink-0"
        >
          <Power className="w-4 h-4 text-rose-600" />
          <span>إغلاق</span>
        </button>
      </div>

      {/* Radio Selector Strip ("نوع التقرير") */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs border-b border-slate-200 pb-2">
        <span className="font-bold text-slate-800">نوع التقرير</span>
        {radioOptions.map((opt) => (
          <label key={opt.id} className="flex items-center gap-1.5 cursor-pointer font-semibold">
            <input
              type="radio"
              name={`analysis-group-${tabId}`}
              checked={groupBy === opt.id}
              onChange={() => {
                setGroupBy(opt.id);
                setSelectedRowKey('');
              }}
              className="accent-[#00A2E8]"
            />
            <span>{opt.label}</span>
          </label>
        ))}
      </div>

      {/* Filters Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 text-xs items-end">
        <div className="lg:col-span-8 space-y-1.5">
          {/* Row 1: From Date + To Date + Warehouse */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex items-center gap-1">
              <select
                value={periodPreset}
                onChange={(e) =>
                  applyPreset(e.target.value as 'today' | 'month' | 'year' | 'all' | 'custom')
                }
                className="border border-slate-400 px-1.5 py-1 bg-white w-24 font-semibold"
              >
                <option value="all">من التاريخ</option>
                <option value="today">اليوم</option>
                <option value="month">الشهر الحالى</option>
                <option value="year">العام الحالى</option>
                <option value="custom">مخصص</option>
              </select>
              <input
                ref={fromDateRef}
                type="date"
                value={periodPreset === 'all' ? '' : fromDate}
                onChange={(e) => {
                  setPeriodPreset('custom');
                  setFromDate(e.target.value || '2000-01-01');
                }}
                className="flex-1 min-w-0 border border-slate-400 px-1.5 py-1 bg-white font-mono-num"
              />
              <button
                type="button"
                onClick={() => fromDateRef.current?.showPicker?.()}
                className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-1.5 py-1 font-bold cursor-pointer"
              >
                ...
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <label className="font-bold text-slate-700 whitespace-nowrap">إلى التاريخ</label>
              <input
                ref={toDateRef}
                type="date"
                value={periodPreset === 'all' ? '' : toDate}
                onChange={(e) => {
                  setPeriodPreset('custom');
                  setToDate(e.target.value || '2099-12-31');
                }}
                className="flex-1 min-w-0 border border-slate-400 px-1.5 py-1 bg-white font-mono-num"
              />
              <button
                type="button"
                onClick={() => toDateRef.current?.showPicker?.()}
                className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-1.5 py-1 font-bold cursor-pointer"
              >
                ...
              </button>
            </div>

            <div className="flex items-center gap-1">
              <label className="font-bold text-slate-700 w-14 shrink-0">المخزن</label>
              <select
                value={warehouseFilter}
                onChange={(e) => setWarehouseFilter(e.target.value)}
                className="flex-1 min-w-0 border border-slate-400 px-1.5 py-1 bg-white"
              >
                <option value=""></option>
                {db.warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setWarehouseFilter('')}
                className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5 text-slate-600" />
              </button>
            </div>
          </div>

          {/* Row 2: Account + Invoice Payment Type + User */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex items-center gap-1">
              <label className="font-bold text-slate-700 w-14 shrink-0">الحساب</label>
              <input
                type="text"
                value={accountQuery}
                onChange={(e) => {
                  setAccountQuery(e.target.value);
                  if (!e.target.value) setAccountIdFilter('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setShowAccountOverlay(true);
                }}
                className="flex-1 min-w-0 border border-slate-400 px-1.5 py-1 bg-white"
              />
              <button
                type="button"
                onClick={() => setShowAccountOverlay((v) => !v)}
                className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-1.5 py-1 font-bold cursor-pointer"
              >
                ...
              </button>
              {selectedAccountObj ? (
                <button
                  type="button"
                  onClick={() => {
                    setAccountIdFilter('');
                    setAccountQuery('');
                  }}
                  title="مسح الحساب"
                  className="bg-slate-200 border border-slate-300 px-1.5 py-1 font-mono-num font-bold flex items-center gap-0.5 cursor-pointer"
                >
                  <span>{selectedAccountObj.accountNumber}</span>
                  <X className="w-3 h-3" />
                </button>
              ) : (
                <span className="bg-slate-200 border border-slate-300 w-6 h-6 inline-block shrink-0" />
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="font-bold text-slate-700 whitespace-nowrap">نوع الفاتورة</span>
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="radio"
                  name={`anal-pay-${tabId}`}
                  checked={paymentFilter === 'all'}
                  onChange={() => setPaymentFilter('all')}
                />
                <span>الكل</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="radio"
                  name={`anal-pay-${tabId}`}
                  checked={paymentFilter === 'cash'}
                  onChange={() => setPaymentFilter('cash')}
                />
                <span>نقدى</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="radio"
                  name={`anal-pay-${tabId}`}
                  checked={paymentFilter === 'credit'}
                  onChange={() => setPaymentFilter('credit')}
                />
                <span>آجل</span>
              </label>
            </div>

            <div className="flex items-center gap-1">
              <label className="font-bold text-slate-700 w-14 shrink-0">المستخدم</label>
              <select
                value={userFilter}
                onChange={(e) => setUserFilter(e.target.value)}
                className="flex-1 min-w-0 border border-slate-400 px-1.5 py-1 bg-white"
              >
                <option value=""></option>
                {db.users.map((u) => (
                  <option key={u.id} value={u.username}>
                    {u.username}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setUserFilter('')}
                className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5 text-slate-600" />
              </button>
            </div>
          </div>

          {/* Row 3: Optional Sales Rep (on Sales Analysis) + 3 Category Dropdowns */}
          <div className="flex flex-wrap items-center gap-2">
            {mode === 'sales' && (
              <div className="flex items-center gap-1 min-w-[190px]">
                <label className="font-bold text-slate-700 whitespace-nowrap">مندوب البيع</label>
                <select
                  value={salesRepFilter}
                  onChange={(e) => setSalesRepFilter(e.target.value)}
                  className="flex-1 min-w-0 border border-slate-400 px-1.5 py-1 bg-white"
                >
                  <option value=""></option>
                  {salesReps.map((rep) => (
                    <option key={rep.id} value={rep.id}>
                      {rep.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setSalesRepFilter('')}
                  className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5 text-slate-600" />
                </button>
              </div>
            )}

            <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2 items-center min-w-[260px]">
              <div className="flex items-center gap-1.5">
                <label className="font-bold text-slate-700 w-12 shrink-0">التصنيف</label>
                <select
                  value={catFilter}
                  onChange={(e) => setCatFilter(e.target.value)}
                  className="flex-1 border border-slate-400 px-1.5 py-1 bg-white"
                >
                  <option value=""></option>
                  {db.itemCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <select
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="border border-slate-400 px-1.5 py-1 bg-white"
              >
                <option value=""></option>
                {uniqueBrands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>

              <select
                value={manufacturerFilter}
                onChange={(e) => setManufacturerFilter(e.target.value)}
                className="border border-slate-400 px-1.5 py-1 bg-white"
              >
                <option value=""></option>
                {uniqueManufacturers.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Left Action Buttons: Dual Buttons for Sales ("عرض تقرير مبسط" + "عرض تقرير تفصيلى") or Single for Purchase */}
        <div className="lg:col-span-4 flex flex-wrap items-center justify-end gap-1.5">
          {mode === 'sales' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setHasSearched(true);
                  setDetailMode('simple');
                  setShowAccountOverlay(false);
                }}
                className={`border px-3 py-2.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  hasSearched && detailMode === 'simple'
                    ? 'bg-sky-50 border-[#00A2E8] text-slate-950'
                    : 'bg-[#F3F4F6] hover:bg-slate-200 border-slate-300'
                }`}
              >
                <Search className="w-4 h-4 text-slate-700" />
                <span>عرض تقرير مبسط</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setHasSearched(true);
                  setDetailMode('detailed');
                  setShowAccountOverlay(false);
                }}
                className={`border px-3 py-2.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  hasSearched && detailMode === 'detailed'
                    ? 'bg-sky-50 border-[#00A2E8] text-slate-950'
                    : 'bg-[#F3F4F6] hover:bg-slate-200 border-slate-300'
                }`}
              >
                <Search className="w-4 h-4 text-slate-700" />
                <span>عرض تقرير تفصيلى</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setHasSearched(true);
                setDetailMode('detailed');
                setShowAccountOverlay(false);
              }}
              className="flex-1 bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-4 py-2.5 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Search className="w-4 h-4 text-slate-700" />
              <span>عرض التقرير</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              showToast('جارى الطباعة', 'info');
              triggerReliablePrint({
                title: mode === 'purchase' ? 'تقرير تحليل المشتريات' : 'تقرير تحليل المبيعات',
                filename: `analysis-report-${new Date().toISOString().slice(0, 10)}.html`,
                showToast,
              });
            }}
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-3.5 py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-700" />
            <span>طباعة</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            title="تصدير لإكسل"
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-3 py-2.5 flex items-center justify-center cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
          </button>
        </div>
      </div>

      {/* Main Content Area: Grid + Account Lookup Overlay */}
      <div className="flex-1 relative overflow-hidden border border-slate-300 bg-white">
        <div className="h-full overflow-auto">
          {!hasSearched ? (
            <table className="w-full text-xs border-collapse whitespace-nowrap">
              <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                <tr>
                  <th className="p-2 border-l border-slate-200 text-center">رقم الصنف</th>
                  <th className="p-2 border-l border-slate-200 text-right">اسم الصنف</th>
                  <th className="p-2 border-l border-slate-200 text-center">التصنيف</th>
                  <th className="p-2 border-l border-slate-200 text-center">الماركة</th>
                  <th className="p-2 border-l border-slate-200 text-center">المصنع</th>
                  <th className="p-2 border-l border-slate-200 text-center">المخزن</th>
                  <th className="p-2 border-l border-slate-200 text-center">رقم الحساب</th>
                  <th className="p-2 border-l border-slate-200 text-right">الحساب</th>
                  {mode === 'sales' && (
                    <th className="p-2 border-l border-slate-200 text-center">المندوب</th>
                  )}
                  <th className="p-2 border-l border-slate-200 text-center">المستخدم</th>
                  <th className="p-2 text-center">الخزينة</th>
                </tr>
              </thead>
              <tbody />
            </table>
          ) : (
            <table className="w-full text-xs border-collapse whitespace-nowrap">
              <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                <tr>
                  <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                  {(groupBy === 'account' || groupBy === 'sales_rep') && (
                    <>
                      <th className="p-2 border-l border-slate-200 text-center w-20">رقم الحساب</th>
                      <th
                        onClick={() => handleSort('label')}
                        className="p-2 border-l border-slate-200 text-right min-w-[170px] cursor-pointer hover:bg-slate-100"
                      >
                        {renderSortIcon('label')}
                        <span>{groupBy === 'sales_rep' ? 'مندوب البيع' : 'الحساب'}</span>
                      </th>
                    </>
                  )}
                  {groupBy === 'item' && (
                    <>
                      <th className="p-2 border-l border-slate-200 text-center w-20">رقم الصنف</th>
                      <th
                        onClick={() => handleSort('label')}
                        className="p-2 border-l border-slate-200 text-right min-w-[190px] cursor-pointer hover:bg-slate-100"
                      >
                        {renderSortIcon('label')}
                        <span>اسم الصنف</span>
                      </th>
                      <th className="p-2 border-l border-slate-200 text-center">التصنيف</th>
                    </>
                  )}
                  {(groupBy === 'month' || groupBy === 'day') && (
                    <th
                      onClick={() => handleSort('label')}
                      className="p-2 border-l border-slate-200 text-center min-w-[130px] cursor-pointer hover:bg-slate-100"
                    >
                      {renderSortIcon('label')}
                      <span>الفترة</span>
                    </th>
                  )}
                  {groupBy !== 'account' &&
                    groupBy !== 'sales_rep' &&
                    groupBy !== 'item' &&
                    groupBy !== 'month' &&
                    groupBy !== 'day' && (
                      <th
                        onClick={() => handleSort('label')}
                        className="p-2 border-l border-slate-200 text-right min-w-[160px] cursor-pointer hover:bg-slate-100"
                      >
                        {renderSortIcon('label')}
                        <span>{radioOptions.find((o) => o.id === groupBy)?.label}</span>
                      </th>
                    )}

                  {(!isSimpleSales || groupBy !== 'item') && (
                    <th
                      onClick={() => handleSort('invoicesCount')}
                      className="p-2 border-l border-slate-200 text-center cursor-pointer hover:bg-slate-100"
                    >
                      {renderSortIcon('invoicesCount')}
                      <span>فواتير</span>
                    </th>
                  )}

                  {!isSimpleSales && (
                    <>
                      <th
                        onClick={() => handleSort('mainQty')}
                        className="p-2 border-l border-slate-200 text-center cursor-pointer hover:bg-slate-100"
                      >
                        {renderSortIcon('mainQty')}
                        <span>{mainQtyHeader}</span>
                      </th>
                      <th
                        onClick={() => handleSort('mainTotal')}
                        className="p-2 border-l border-slate-200 text-center cursor-pointer hover:bg-slate-100"
                      >
                        {renderSortIcon('mainTotal')}
                        <span>{mainTotalHeader}</span>
                      </th>
                      <th
                        onClick={() => handleSort('returnQty')}
                        className="p-2 border-l border-slate-200 text-center cursor-pointer hover:bg-slate-100"
                      >
                        {renderSortIcon('returnQty')}
                        <span>كمية المرتجعات</span>
                      </th>
                      <th
                        onClick={() => handleSort('returnTotal')}
                        className="p-2 border-l border-slate-200 text-center cursor-pointer hover:bg-slate-100"
                      >
                        {renderSortIcon('returnTotal')}
                        <span>إجمالى المرتجعات</span>
                      </th>
                    </>
                  )}

                  <th
                    onClick={() => handleSort('netQty')}
                    className="p-2 border-l border-slate-200 text-center cursor-pointer hover:bg-slate-100"
                  >
                    {renderSortIcon('netQty')}
                    <span>صافى الكمية</span>
                  </th>
                  <th
                    onClick={() => handleSort('netTotal')}
                    className="p-2 border-l border-slate-200 text-center cursor-pointer hover:bg-slate-100"
                  >
                    {renderSortIcon('netTotal')}
                    <span>صافى الإجمالى</span>
                  </th>

                  {canShowProfit && (
                    <>
                      <th
                        onClick={() => handleSort('netCost')}
                        className="p-2 border-l border-slate-200 text-center cursor-pointer hover:bg-slate-100"
                      >
                        {renderSortIcon('netCost')}
                        <span>صافى التكلفة</span>
                      </th>
                      <th
                        onClick={() => handleSort('netProfit')}
                        className="p-2 border-l border-slate-200 text-center cursor-pointer hover:bg-slate-100"
                      >
                        {renderSortIcon('netProfit')}
                        <span>صافى الربح</span>
                      </th>
                      <th
                        onClick={() => handleSort('profitToCostPct')}
                        className="p-2 border-l border-slate-200 text-center cursor-pointer hover:bg-slate-100"
                      >
                        {renderSortIcon('profitToCostPct')}
                        <span>نسبة الربح للتكلفة</span>
                      </th>
                    </>
                  )}

                  <th
                    onClick={() => handleSort('sharePct')}
                    className={`p-2 text-center cursor-pointer hover:bg-slate-100 ${
                      canShowProfit ? 'border-l border-slate-200' : ''
                    }`}
                  >
                    {renderSortIcon('sharePct')}
                    <span>
                      {mode === 'sales' ? 'نسبة الإجمالى لإجمالى المبيعات' : 'نسبة الإجمالى للكل'}
                    </span>
                  </th>

                  {canShowProfit && (
                    <th
                      onClick={() => handleSort('profitSharePct')}
                      className="p-2 text-center cursor-pointer hover:bg-slate-100"
                    >
                      {renderSortIcon('profitSharePct')}
                      <span>نسبة الربح لإجمالى الربح</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {groupedRows.length === 0 ? (
                  <tr>
                    <td colSpan={15} className="p-8 text-center text-slate-400">
                      لا توجد بيانات مطابقة في هذه الفترة
                    </td>
                  </tr>
                ) : (
                  groupedRows.map((row, idx) => {
                    const isSel = selectedRowKey === row.key || (!selectedRowKey && idx === 0);
                    return (
                      <tr
                        key={row.key}
                        onClick={() => setSelectedRowKey(row.key)}
                        className={`cursor-pointer border-b border-slate-200 ${
                          isSel
                            ? 'bg-[#1BB161] text-slate-950 font-semibold'
                            : idx % 2 === 0
                              ? 'bg-white hover:bg-emerald-50'
                              : 'bg-[#F7F7F7] hover:bg-emerald-50'
                        }`}
                      >
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {idx + 1}
                        </td>
                        {(groupBy === 'account' || groupBy === 'sales_rep') && (
                          <>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                              {row.code}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-right font-semibold">
                              {row.label}
                            </td>
                          </>
                        )}
                        {groupBy === 'item' && (
                          <>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                              {row.code}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-right font-semibold">
                              {row.label}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-center">
                              {row.extraCategory}
                            </td>
                          </>
                        )}
                        {groupBy !== 'account' &&
                          groupBy !== 'sales_rep' &&
                          groupBy !== 'item' && (
                            <td
                              className={`p-1.5 border-l border-slate-200 font-semibold ${
                                groupBy === 'month' || groupBy === 'day'
                                  ? 'text-center font-mono-num'
                                  : 'text-right'
                              }`}
                            >
                              {row.label}
                            </td>
                          )}

                        {(!isSimpleSales || groupBy !== 'item') && (
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {row.invoicesCount}
                          </td>
                        )}

                        {!isSimpleSales && (
                          <>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                              {formatMoney(row.mainQty)}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                              {formatMoney(row.mainTotal)}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                              {row.returnQty !== 0 ? formatMoney(row.returnQty) : '0'}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                              {row.returnTotal !== 0 ? formatMoney(row.returnTotal) : '0'}
                            </td>
                          </>
                        )}

                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold">
                          {formatMoney(row.netQty)}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold">
                          {formatMoney(row.netTotal)}
                        </td>

                        {canShowProfit && (
                          <>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                              {formatMoney(row.netCost)}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold">
                              {formatMoney(row.netProfit)}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                              {row.profitToCostPct.toFixed(1)}
                            </td>
                          </>
                        )}

                        <td
                          className={`p-1.5 text-center font-mono-num ${
                            canShowProfit ? 'border-l border-slate-200' : ''
                          }`}
                        >
                          {row.sharePct.toFixed(1)}
                        </td>

                        {canShowProfit && (
                          <td className="p-1.5 text-center font-mono-num">
                            {row.profitSharePct.toFixed(1)}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Full Accounts Lookup Overlay */}
        {showAccountOverlay && (
          <div className="absolute inset-0 z-30 bg-white border-4 border-[#12A154] flex flex-col shadow-2xl">
            <div className="flex-1 overflow-auto">
              <table className="w-full text-xs border-collapse whitespace-nowrap">
                <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold sticky top-0 z-10">
                  <tr>
                    <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                    <th className="p-2 border-l border-slate-200 text-right min-w-[170px]">اسم الحساب</th>
                    <th className="p-2 border-l border-slate-200 text-center">كود</th>
                    <th className="p-2 border-l border-slate-200 text-center">له</th>
                    <th className="p-2 border-l border-slate-200 text-center">عليه</th>
                    <th className="p-2 border-l border-slate-200 text-center">موبايل</th>
                    <th className="p-2 border-l border-slate-200 text-right">إيميل</th>
                    <th className="p-2 border-l border-slate-200 text-right">عنوان</th>
                    <th className="p-2 border-l border-slate-200 text-right">عنوان ٢</th>
                    <th className="p-2 text-right">معلومات</th>
                  </tr>
                </thead>
                <tbody>
                  {lookupAccounts.map((acc, idx) => {
                    const isSel = overlaySelectedAccount?.id === acc.id;
                    return (
                      <tr
                        key={acc.id}
                        onClick={() => setOverlaySelectedAccountId(acc.id)}
                        onDoubleClick={() => {
                          setAccountIdFilter(acc.id);
                          setAccountQuery(acc.name);
                          setShowAccountOverlay(false);
                        }}
                        className={`cursor-pointer border-b border-slate-200 ${
                          isSel
                            ? 'bg-[#1BB161] text-slate-950 font-semibold'
                            : idx % 2 === 0
                              ? 'bg-white hover:bg-emerald-50'
                              : 'bg-[#F7F7F7] hover:bg-emerald-50'
                        }`}
                      >
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {idx + 1}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-right font-semibold">
                          {acc.name}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {acc.code}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {formatMoney(acc.credit)}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {formatMoney(acc.debit)}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {acc.mobile}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-right">{acc.email}</td>
                        <td className="p-1.5 border-l border-slate-200 text-right">{acc.address}</td>
                        <td className="p-1.5 border-l border-slate-200 text-right">
                          {acc.address2 || ''}
                        </td>
                        <td className="p-1.5 text-right">{acc.notes}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="bg-slate-100 border-t border-slate-300 px-3 py-1.5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={!overlaySelectedAccount}
                onClick={() => overlaySelectedAccount && setEditingAccount(overlaySelectedAccount)}
                className="bg-white hover:bg-slate-50 disabled:opacity-40 border border-slate-300 px-5 py-1 text-xs font-bold cursor-pointer"
              >
                تعديل
              </button>
              <button
                type="button"
                onClick={() => setShowAccountOverlay(false)}
                className="bg-white hover:bg-slate-50 border border-slate-300 px-5 py-1 text-xs font-bold cursor-pointer"
              >
                إخفاء
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Summary Boxes */}
      <div className="flex flex-wrap items-center justify-start gap-4 text-xs pt-0.5">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-700">صافى الكمية</span>
          <span className="bg-[#EFEFEF] border border-slate-300 px-5 py-1.5 font-mono-num font-bold min-w-[105px] text-center">
            {hasSearched ? formatMoney(totalNetQty) : ''}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-700">صافى الإجمالى</span>
          <span className="bg-[#EFEFEF] border border-slate-300 px-5 py-1.5 font-mono-num font-bold min-w-[115px] text-center">
            {hasSearched ? formatMoney(totalNetAmount) : ''}
          </span>
        </div>
        {canShowProfit && (
          <>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-700">صافى التكلفة</span>
              <span className="bg-[#EFEFEF] border border-slate-300 px-5 py-1.5 font-mono-num font-bold min-w-[110px] text-center">
                {hasSearched ? formatMoney(totalNetCost) : ''}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-700">صافى الربح</span>
              <span className="bg-[#EFEFEF] border border-slate-300 px-5 py-1.5 font-mono-num font-bold min-w-[110px] text-center">
                {hasSearched ? formatMoney(totalNetProfit) : ''}
              </span>
            </div>
          </>
        )}
      </div>

      {/* Edit Account Modal triggered from Accounts Lookup Overlay */}
      {editingAccount && (
        <AccountFormModal
          account={editingAccount}
          onSave={async (acc, keepOpen) => {
            if (!acc.name.trim()) {
              showToast('يرجى إدخال اسم الحساب', 'error');
              return;
            }
            await saveAccount(acc);
            if (!keepOpen) setEditingAccount(null);
          }}
          onClose={() => setEditingAccount(null)}
        />
      )}
    </div>
  );
}
