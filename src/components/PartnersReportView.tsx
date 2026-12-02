import React, { useMemo, useState } from 'react';
import {
  CalendarRange,
  FileSpreadsheet,
  PieChart,
  Power,
  Printer,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import {
  exportTableToExcel,
  formatDisplayDate,
  formatMoney,
} from '../utils/formatters';
import { computePartnersPeriodReport } from '../utils/partnersMath';
import { triggerReliablePrint } from '../utils/printHelper';

interface Props {
  tabId: string;
}

type PeriodPreset = 'today' | 'week' | 'month' | 'prev_month' | 'year' | 'all' | 'custom';

const COLORS = [
  '#12A154',
  '#0284C7',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
  '#0D9488',
  '#EA580C',
  '#4F46E5',
];

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function PartnersReportView({ tabId }: Props) {
  const { db, closeTab, openTab, showToast } = useSahl();

  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 8)}01`;

  const [preset, setPreset] = useState<PeriodPreset>('month');
  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(today);
  const [method, setMethod] = useState<'time_weighted' | 'end_of_period'>('time_weighted');
  const [partnerFilter, setPartnerFilter] = useState('');

  const applyPreset = (p: PeriodPreset) => {
    setPreset(p);
    const now = new Date();
    if (p === 'today') {
      setFromDate(today);
      setToDate(today);
    } else if (p === 'week') {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      setFromDate(toIsoDate(start));
      setToDate(today);
    } else if (p === 'month') {
      setFromDate(monthStart);
      setToDate(today);
    } else if (p === 'prev_month') {
      const firstPrev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastPrev = new Date(now.getFullYear(), now.getMonth(), 0);
      setFromDate(toIsoDate(firstPrev));
      setToDate(toIsoDate(lastPrev));
    } else if (p === 'year') {
      setFromDate(`${today.slice(0, 4)}-01-01`);
      setToDate(today);
    } else if (p === 'all') {
      const txs = db?.partnerTransactions || [];
      const earliest = txs.length > 0 ? txs.reduce((m, t) => (t.date < m ? t.date : m), txs[0].date) : '2020-01-01';
      setFromDate(earliest);
      setToDate(today);
    }
  };

  const report = useMemo(() => {
    if (!db) return null;
    return computePartnersPeriodReport(db, fromDate, toDate, method);
  }, [db, fromDate, toDate, method]);

  if (!db || !report) return null;

  const partners = db.partners || [];
  const visibleRows = partnerFilter
    ? report.partnerRows.filter((r) => r.partner.id === partnerFilter)
    : report.partnerRows;

  // Prepare SVG Donut slices
  const donutRadius = 56;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let runningOffset = 0;
  const donutSlices = report.partnerRows
    .filter((r) => r.ownershipPercent > 0)
    .map((r, idx) => {
      const pct = Math.max(0, Math.min(100, r.ownershipPercent));
      const dashLength = (pct / 100) * donutCircumference;
      const slice = {
        partnerId: r.partner.id,
        name: r.partner.name,
        pct,
        shares: r.closingShares,
        color: COLORS[idx % COLORS.length],
        dashArray: `${dashLength} ${donutCircumference - dashLength}`,
        dashOffset: -runningOffset,
      };
      runningOffset += dashLength;
      return slice;
    });

  const maxAbsProfit = Math.max(
    1,
    ...report.partnerRows.map((r) => Math.abs(r.periodProfit))
  );

  const handleExportExcel = () => {
    exportTableToExcel(
      `تقرير-الشركاء-والأرباح-${fromDate}-إلى-${toDate}`,
      [
        'م',
        'اسم الشريك',
        'تاريخ الانضمام',
        'رأس المال أول المدة',
        'إضافات رأس المال',
        'رأس المال آخر المدة',
        'الأسهم أول المدة',
        'الأسهم المضافة',
        'الأسهم آخر المدة',
        'متوسط سعر السهم',
        'نسبة الملكية %',
        'ربح الشريك خلال المدة',
        'نسبة من أرباح الفترة %',
        'العائد على رأس المال ROI %',
        'مسحوبات الفترة',
        'الرصيد المتاح للسحب',
        'القيمة الحالية للحصة',
      ],
      visibleRows.map((r) => [
        r.partner.codeNumber,
        r.partner.name,
        formatDisplayDate(r.partner.joinDate),
        r.openingCapital,
        r.addedCapitalInPeriod,
        r.closingCapital,
        r.openingShares,
        r.addedSharesInPeriod,
        r.closingShares,
        r.avgEntrySharePrice,
        `${r.ownershipPercent.toFixed(2)}%`,
        r.periodProfit,
        `${r.profitSharePercent.toFixed(2)}%`,
        `${r.periodRoiPercent.toFixed(2)}%`,
        r.profitWithdrawnInPeriod,
        r.availableProfitBalance,
        r.currentStakeValue,
      ])
    );
  };

  return (
    <div className="flex-1 bg-[#F3F4F6] flex flex-col overflow-hidden">
      {/* Top Toolbar */}
      <div className="no-print bg-white border-b border-slate-300 px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#12A154] text-white flex items-center justify-center shadow-xs">
            <PieChart className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#8E2433]">تقرير الشركاء والأسهم وتوزيع الأرباح خلال مدة</h1>
            <p className="text-xs text-slate-600">
              تحليل حصة كل شريك، عدد الأسهم بسعر الدخول، صافي أرباح الفترة، ونسبة العائد
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openTab('partners', 'الشركاء والأسهم', undefined, true)}
            className="bg-[#0B3C5D] hover:bg-[#092f4a] text-white px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Users className="w-4 h-4" />
            <span>إدارة الشركاء وحاسبة الأسهم</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="bg-white hover:bg-slate-100 border border-slate-300 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
            <span>تصدير Excel</span>
          </button>

          <button
            type="button"
            onClick={() => {
              showToast('جارى الطباعة', 'info');
              triggerReliablePrint({
                title: `تقرير الشركاء والأسهم (${fromDate} - ${toDate})`,
                filename: `partners-report-${fromDate}-to-${toDate}.html`,
                showToast,
              });
            }}
            className="bg-white hover:bg-slate-100 border border-slate-300 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-700" />
            <span>طباعة التقرير</span>
          </button>

          <button
            type="button"
            onClick={() => closeTab(tabId)}
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-4 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Power className="w-4 h-4 text-rose-600" />
            <span>إغلاق</span>
          </button>
        </div>
      </div>

      {/* Filters Strip */}
      <div className="no-print bg-white border-b border-slate-300 px-5 py-2.5 flex flex-wrap items-end justify-between gap-3 text-xs shrink-0">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block font-bold text-slate-600 mb-1">الفترة السريعة</label>
            <div className="flex flex-wrap gap-1">
              {[
                { id: 'today' as const, label: 'اليوم' },
                { id: 'week' as const, label: '7 أيام' },
                { id: 'month' as const, label: 'هذا الشهر' },
                { id: 'prev_month' as const, label: 'الشهر السابق' },
                { id: 'year' as const, label: 'هذا العام' },
                { id: 'all' as const, label: 'منذ التأسيس' },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => applyPreset(btn.id)}
                  className={`px-2.5 py-1 border font-bold cursor-pointer ${
                    preset === btn.id
                      ? 'bg-[#0B3C5D] text-white border-[#0B3C5D]'
                      : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-600 mb-1">من تاريخ</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPreset('custom');
              }}
              className="border border-slate-300 px-2.5 py-1 bg-white font-mono-num"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-600 mb-1">إلى تاريخ</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPreset('custom');
              }}
              className="border border-slate-300 px-2.5 py-1 bg-white font-mono-num"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-600 mb-1">تصفية شريك</label>
            <select
              value={partnerFilter}
              onChange={(e) => setPartnerFilter(e.target.value)}
              className="border border-slate-300 px-2.5 py-1 bg-white min-w-[140px]"
            >
              <option value="">كل الشركاء</option>
              {partners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block font-bold text-slate-600 mb-1">منهجية توزيع أرباح الفترة</label>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as 'time_weighted' | 'end_of_period')}
            className="border border-slate-300 px-2.5 py-1 bg-white font-semibold"
          >
            <option value="time_weighted">التوزيع الزمني الدقيق (حسب تاريخ دخول كل شريك)</option>
            <option value="end_of_period">حسب نسبة الأسهم في نهاية المدة</option>
          </select>
        </div>
      </div>

      {/* Report Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Print Header */}
        <div className="bg-white border border-slate-300 p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              {db.settings.projectName} — كشف حصص الشركاء وتوزيع الأرباح
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-2">
              <CalendarRange className="w-3.5 h-3.5 text-[#0B3C5D]" />
              <span>
                الفترة من <strong className="font-mono-num">{formatDisplayDate(fromDate)}</strong> إلى{' '}
                <strong className="font-mono-num">{formatDisplayDate(toDate)}</strong>
              </span>
              <span>•</span>
              <span>
                {method === 'time_weighted'
                  ? 'توزيع زمني دقيق حسب تواريخ دخول المساهمات'
                  : 'توزيع حسب الأسهم النهائية'}
              </span>
            </p>
          </div>
          <div className="text-left text-xs text-slate-500">
            <div>تاريخ التقرير: {formatDisplayDate(today)}</div>
            <div>عدد الشركاء: {partners.length}</div>
          </div>
        </div>

        {/* Empty State if no partners */}
        {partners.length === 0 ? (
          <div className="bg-white border border-slate-300 p-10 text-center space-y-3">
            <PieChart className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-800">لا يوجد شركاء مسجلون لعرض التقرير</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              أضف الشركاء ومبالغ دخولهم من شاشة إدارة الشركاء والأسهم ليتم حساب عدد الأسهم لكل شريك وأرباحه خلال أي مدة تلقائياً.
            </p>
            <button
              type="button"
              onClick={() => openTab('partners', 'الشركاء والأسهم', undefined, true)}
              className="bg-[#12A154] hover:bg-[#0E8F4B] text-white px-5 py-2 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <Users className="w-4 h-4" />
              <span>فتح شاشة الشركاء والأسهم</span>
            </button>
          </div>
        ) : (
          <>
            {/* KPI + Income Statement Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* 4 KPI cards */}
              <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-2 gap-3">
                <div className="bg-white border border-slate-300 border-r-4 border-r-[#12A154] p-3.5">
                  <div className="text-xs font-bold text-slate-500">صافي ربح الفترة الموزع على الشركاء</div>
                  <div
                    className={`text-2xl font-extrabold font-mono-num mt-1 ${
                      report.allocatedPeriodProfit >= 0 ? 'text-[#12A154]' : 'text-rose-600'
                    }`}
                  >
                    {formatMoney(report.allocatedPeriodProfit)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    إجمالي ربح الفترة: {formatMoney(report.profitBreakdown.netProfit)}
                    {Math.abs(report.unallocatedPrePartnerProfit) > 0.01 &&
                      ` (قبل دخول الشركاء: ${formatMoney(report.unallocatedPrePartnerProfit)})`}
                  </div>
                </div>

                <div className="bg-white border border-slate-300 border-r-4 border-r-[#0B3C5D] p-3.5">
                  <div className="text-xs font-bold text-slate-500 flex items-center justify-between">
                    <span>قيمة السهم (التقييم النهائي الفعلي)</span>
                    <TrendingUp className="w-4 h-4 text-[#0B3C5D]" />
                  </div>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-extrabold font-mono-num text-[#0B3C5D]">
                      {formatMoney(report.assetSharePrice)}
                    </span>
                    <span
                      className={`text-xs font-bold font-mono-num px-1.5 py-0.5 ${
                        report.sharePriceChangePct >= 0
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {report.sharePriceChangePct >= 0 ? '+' : ''}
                      {report.sharePriceChangePct.toFixed(2)}%
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                    أول المدة: {formatMoney(report.startSharePrice)} | دفتري نهاية المدة: {formatMoney(report.endSharePrice)}
                  </div>
                </div>

                <div className="bg-white border border-slate-300 border-r-4 border-r-[#0284C7] p-3.5">
                  <div className="text-xs font-bold text-slate-500">إجمالي الأسهم القائمة</div>
                  <div className="text-2xl font-extrabold font-mono-num text-slate-900 mt-1">
                    {report.totalClosingShares.toLocaleString('en-US', { maximumFractionDigits: 2 })}{' '}
                    <span className="text-xs font-bold text-slate-500">سهم</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                    أول المدة: {report.totalOpeningShares.toLocaleString('en-US', { maximumFractionDigits: 2 })} | إضافات:{' '}
                    +{(report.totalClosingShares - report.totalOpeningShares).toLocaleString('en-US', {
                      maximumFractionDigits: 2,
                    })}
                  </div>
                </div>

                <div className="bg-white border border-slate-300 border-r-4 border-r-amber-500 p-3.5">
                  <div className="text-xs font-bold text-slate-500">صافي رأس المال وقيمة الشراكة</div>
                  <div className="text-2xl font-extrabold font-mono-num text-slate-900 mt-1">
                    {formatMoney(report.totalEquityEnd)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    رأس المال: {formatMoney(report.totalClosingCapital)} | متاح للسحب:{' '}
                    {formatMoney(report.totalAvailableProfit)}
                  </div>
                </div>
              </div>

              {/* Mini Income Statement for Period */}
              <div className="lg:col-span-5 bg-white border border-slate-300 p-3.5 text-xs flex flex-col justify-between">
                <div className="font-bold text-[#0B3C5D] border-b border-slate-200 pb-1.5 mb-2">
                  ملخص قائمة الدخل (مصدر أرباح الفترة)
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-600">صافي المبيعات (بعد المرتجعات)</span>
                    <span className="font-mono-num font-bold">{formatMoney(report.profitBreakdown.netSales)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">(-) تكلفة البضاعة المباعة</span>
                    <span className="font-mono-num text-rose-700">
                      {formatMoney(report.profitBreakdown.salesCost)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-100 pt-1 font-bold">
                    <span>(=) مجمل ربح المبيعات</span>
                    <span className="font-mono-num text-[#0B3C5D]">
                      {formatMoney(report.profitBreakdown.grossProfit)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">(+) إيرادات تشغيلية أخرى</span>
                    <span className="font-mono-num text-emerald-700">
                      {formatMoney(report.profitBreakdown.otherRevenues)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">(-) مصروفات تشغيلية</span>
                    <span className="font-mono-num text-rose-700">
                      {formatMoney(report.profitBreakdown.expenses)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t-2 border-slate-300 pt-1.5 text-sm font-extrabold">
                    <span>(=) صافي ربح الفترة</span>
                    <span
                      className={`font-mono-num ${
                        report.profitBreakdown.netProfit >= 0 ? 'text-[#12A154]' : 'text-rose-600'
                      }`}
                    >
                      {formatMoney(report.profitBreakdown.netProfit)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Final Asset Valuation Breakdown Strip */}
            <div className="bg-white border border-slate-300 p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 mb-2.5">
                <span className="font-bold text-[#1B4332]">
                  التقييم النهائي الفعلي لكل شيء موجود بالمنشأة (أساس تسعير السهم التلقائي الآن)
                </span>
                <span className="font-mono-num font-extrabold text-[#12A154]">
                  سعر السهم الآن: {formatMoney(report.assetSharePrice)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2 font-mono-num">
                <div className="bg-emerald-50/70 border border-emerald-200 p-2">
                  <div className="text-[10px] text-slate-600 font-sans">(+) البضاعة بالمخازن</div>
                  <div className="font-bold text-emerald-800">{formatMoney(report.assetValuation.inventoryValue)}</div>
                </div>
                <div className="bg-sky-50/70 border border-sky-200 p-2">
                  <div className="text-[10px] text-slate-600 font-sans">(+) الخزائن والبنوك</div>
                  <div className="font-bold text-sky-900">{formatMoney(report.assetValuation.safesTotal)}</div>
                </div>
                <div className="bg-teal-50/70 border border-teal-200 p-2">
                  <div className="text-[10px] text-slate-600 font-sans">(+) مستحقات لنا (عملاء)</div>
                  <div className="font-bold text-teal-800">{formatMoney(report.assetValuation.receivablesTotal)}</div>
                </div>
                <div className="bg-indigo-50/70 border border-indigo-200 p-2">
                  <div className="text-[10px] text-slate-600 font-sans">(+) أقساط متبقية</div>
                  <div className="font-bold text-indigo-800">{formatMoney(report.assetValuation.installmentsReceivableTotal)}</div>
                </div>
                <div className="bg-rose-50/70 border border-rose-200 p-2">
                  <div className="text-[10px] text-rose-700 font-sans">(-) ناس ليها فلوس</div>
                  <div className="font-bold text-rose-700">- {formatMoney(report.assetValuation.payablesTotal)}</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 p-2">
                  <div className="text-[10px] text-slate-600 font-sans">(+/-) تسويات أخرى</div>
                  <div className="font-bold text-slate-800">{formatMoney(report.assetValuation.valuationAdjustment)}</div>
                </div>
                <div className="bg-[#ECFDF5] border border-[#12A154] p-2">
                  <div className="text-[10px] text-[#065F46] font-bold font-sans">(=) الصافي النهائي</div>
                  <div className="font-extrabold text-[#12A154]">{formatMoney(report.assetValuation.netAssetValuation)}</div>
                </div>
              </div>
            </div>

            {/* Visual Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Ownership Donut Chart */}
              <div className="lg:col-span-5 bg-white border border-slate-300 p-4">
                <h3 className="text-xs font-bold text-[#0B3C5D] border-b border-slate-200 pb-2 mb-3">
                  هيكل الملكية وتوزيع الأسهم (%)
                </h3>
                <div className="flex flex-col sm:flex-row items-center gap-5">
                  <div className="relative w-40 h-40 shrink-0">
                    <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
                      <circle
                        cx="70"
                        cy="70"
                        r={donutRadius}
                        fill="transparent"
                        stroke="#E2E8F0"
                        strokeWidth="22"
                      />
                      {donutSlices.map((sl) => (
                        <circle
                          key={sl.partnerId}
                          cx="70"
                          cy="70"
                          r={donutRadius}
                          fill="transparent"
                          stroke={sl.color}
                          strokeWidth="22"
                          strokeDasharray={sl.dashArray}
                          strokeDashoffset={sl.dashOffset}
                        />
                      ))}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                      <span className="text-[10px] text-slate-500 font-bold">إجمالي الأسهم</span>
                      <span className="text-sm font-extrabold font-mono-num text-slate-900">
                        {report.totalClosingShares.toLocaleString('en-US', { maximumFractionDigits: 1 })}
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 w-full space-y-2 text-xs">
                    {donutSlices.length === 0 ? (
                      <div className="text-slate-400">لا توجد أسهم فعالة بنهاية المدة</div>
                    ) : (
                      donutSlices.map((sl) => (
                        <div key={sl.partnerId} className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-3 h-3 rounded-xs shrink-0"
                              style={{ backgroundColor: sl.color }}
                            />
                            <span className="font-bold text-slate-800 truncate">{sl.name}</span>
                          </div>
                          <div className="font-mono-num text-slate-700 shrink-0">
                            <strong>{sl.pct.toFixed(1)}%</strong>{' '}
                            <span className="text-[11px] text-slate-500">
                              ({sl.shares.toLocaleString('en-US', { maximumFractionDigits: 1 })} سهم)
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Profit & ROI Comparison Bars */}
              <div className="lg:col-span-7 bg-white border border-slate-300 p-4">
                <h3 className="text-xs font-bold text-[#0B3C5D] border-b border-slate-200 pb-2 mb-3">
                  مقارنة ربح كل شريك ونسبة العائد خلال المدة
                </h3>
                <div className="space-y-3 text-xs">
                  {visibleRows.map((r, idx) => {
                    const color = COLORS[idx % COLORS.length];
                    const widthPct = Math.min(100, (Math.abs(r.periodProfit) / maxAbsProfit) * 100);
                    return (
                      <div key={r.partner.id} className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: color }}
                            />
                            <span className="font-bold text-slate-900">{r.partner.name}</span>
                            <span className="text-[11px] text-slate-500 font-mono-num">
                              (حصة أرباح: {r.profitSharePercent.toFixed(1)}%)
                            </span>
                          </div>
                          <div className="flex items-center gap-3 font-mono-num">
                            <span
                              className={`font-extrabold ${
                                r.periodProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                              }`}
                            >
                              {formatMoney(r.periodProfit)}
                            </span>
                            <span className="bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-bold text-[#0B3C5D]">
                              ROI: {r.periodRoiPercent.toFixed(2)}%
                            </span>
                          </div>
                        </div>
                        <div className="h-2.5 bg-slate-100 border border-slate-200 overflow-hidden">
                          <div
                            className="h-full transition-all"
                            style={{
                              width: `${widthPct}%`,
                              backgroundColor: r.periodProfit >= 0 ? color : '#DC2626',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Detailed Partners Period Table */}
            <div className="bg-white border border-slate-300">
              <div className="bg-[#0B3C5D] text-white px-4 py-2 text-xs font-bold flex items-center justify-between">
                <span>كشف حصص وأرباح الشركاء التفصيلي خلال المدة</span>
                <span className="text-[11px] text-sky-100">
                  يشمل عدد الأسهم ونسبة الملكية وصافي ربح الفترة ونسبة العائد والأرباح المتاحة للسحب
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse min-w-[1250px]">
                  <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800">
                    <tr>
                      <th className="p-2 border-l border-slate-200 text-right">الشريك</th>
                      <th className="p-2 border-l border-slate-200 text-center">تاريخ الدخول</th>
                      <th className="p-2 border-l border-slate-200 text-center">رأس المال أول المدة</th>
                      <th className="p-2 border-l border-slate-200 text-center">إضافات المدة</th>
                      <th className="p-2 border-l border-slate-200 text-center">صافي رأس المال</th>
                      <th className="p-2 border-l border-slate-200 text-center">أسهم أول المدة</th>
                      <th className="p-2 border-l border-slate-200 text-center">أسهم مضافة</th>
                      <th className="p-2 border-l border-slate-200 text-center">إجمالي الأسهم</th>
                      <th className="p-2 border-l border-slate-200 text-center">متوسط سعر السهم</th>
                      <th className="p-2 border-l border-slate-200 text-center">نسبة الملكية %</th>
                      <th className="p-2 border-l border-slate-200 text-center bg-emerald-50 text-emerald-900">
                        ربح الشريك بالمدة
                      </th>
                      <th className="p-2 border-l border-slate-200 text-center">نسبة من الأرباح %</th>
                      <th className="p-2 border-l border-slate-200 text-center">عائد الاستثمار ROI %</th>
                      <th className="p-2 border-l border-slate-200 text-center">مسحوبات المدة</th>
                      <th className="p-2 border-l border-slate-200 text-center">متاح للسحب</th>
                      <th className="p-2 text-center">القيمة الحالية للحصة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((r, idx) => (
                      <tr
                        key={r.partner.id}
                        className={`border-b border-slate-200 ${
                          idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'
                        }`}
                      >
                        <td className="p-2 border-l border-slate-200 text-right font-bold text-slate-900">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-xs shrink-0"
                              style={{ backgroundColor: COLORS[idx % COLORS.length] }}
                            />
                            <span>{r.partner.name}</span>
                          </div>
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                          <div>{formatDisplayDate(r.entryDate)}</div>
                          <div className="text-[10px] mt-0.5 font-sans">
                            {r.joinedMidPeriod ? (
                              <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-1 py-0.5 font-bold">
                                محاسب من الدخول
                              </span>
                            ) : (
                              <span className="text-slate-400">كامل المدة</span>
                            )}
                          </div>
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                          {formatMoney(r.openingCapital)}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num text-emerald-700">
                          {r.addedCapitalInPeriod > 0 ? `+${formatMoney(r.addedCapitalInPeriod)}` : '0.00'}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold">
                          {formatMoney(r.closingCapital)}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                          {r.openingShares.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num text-emerald-700">
                          {r.addedSharesInPeriod > 0
                            ? `+${r.addedSharesInPeriod.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
                            : '0'}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold text-[#0B3C5D]">
                          {r.closingShares.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                          {formatMoney(r.avgEntrySharePrice)}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold">
                          {r.ownershipPercent.toFixed(2)}%
                        </td>
                        <td
                          className={`p-2 border-l border-slate-200 text-center font-mono-num font-extrabold bg-emerald-50/60 ${
                            r.periodProfit >= 0 ? 'text-[#12A154]' : 'text-rose-600'
                          }`}
                        >
                          {formatMoney(r.periodProfit)}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold">
                          {r.profitSharePercent.toFixed(2)}%
                        </td>
                        <td
                          className={`p-2 border-l border-slate-200 text-center font-mono-num font-bold ${
                            r.periodRoiPercent >= 0 ? 'text-[#0B3C5D]' : 'text-rose-600'
                          }`}
                        >
                          {r.periodRoiPercent.toFixed(2)}%
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num text-amber-700">
                          {formatMoney(r.profitWithdrawnInPeriod)}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold text-[#0284C7]">
                          {formatMoney(r.availableProfitBalance)}
                        </td>
                        <td className="p-2 text-center font-mono-num font-extrabold text-slate-900">
                          {formatMoney(r.currentStakeValue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  {visibleRows.length > 0 && (
                    <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-extrabold text-slate-900">
                      <tr>
                        <td colSpan={2} className="p-2 text-right border-l border-slate-200">
                          الإجمالي
                        </td>
                        <td className="p-2 text-center font-mono-num border-l border-slate-200">
                          {formatMoney(visibleRows.reduce((s, r) => s + r.openingCapital, 0))}
                        </td>
                        <td className="p-2 text-center font-mono-num text-emerald-700 border-l border-slate-200">
                          {formatMoney(visibleRows.reduce((s, r) => s + r.addedCapitalInPeriod, 0))}
                        </td>
                        <td className="p-2 text-center font-mono-num border-l border-slate-200">
                          {formatMoney(visibleRows.reduce((s, r) => s + r.closingCapital, 0))}
                        </td>
                        <td className="p-2 text-center font-mono-num border-l border-slate-200">
                          {visibleRows
                            .reduce((s, r) => s + r.openingShares, 0)
                            .toLocaleString('en-US', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="p-2 text-center font-mono-num text-emerald-700 border-l border-slate-200">
                          {visibleRows
                            .reduce((s, r) => s + r.addedSharesInPeriod, 0)
                            .toLocaleString('en-US', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="p-2 text-center font-mono-num border-l border-slate-200">
                          {visibleRows
                            .reduce((s, r) => s + r.closingShares, 0)
                            .toLocaleString('en-US', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="p-2 text-center font-mono-num border-l border-slate-200">
                          {formatMoney(report.endSharePrice)}
                        </td>
                        <td className="p-2 text-center font-mono-num border-l border-slate-200">
                          {visibleRows.reduce((s, r) => s + r.ownershipPercent, 0).toFixed(2)}%
                        </td>
                        <td className="p-2 text-center font-mono-num text-[#12A154] bg-emerald-100/70 border-l border-slate-200">
                          {formatMoney(visibleRows.reduce((s, r) => s + r.periodProfit, 0))}
                        </td>
                        <td className="p-2 text-center font-mono-num border-l border-slate-200">
                          {visibleRows.reduce((s, r) => s + r.profitSharePercent, 0).toFixed(2)}%
                        </td>
                        <td className="p-2 text-center font-mono-num border-l border-slate-200">
                          {(() => {
                            const cap = visibleRows.reduce((s, r) => s + r.closingCapital, 0);
                            const prf = visibleRows.reduce((s, r) => s + r.periodProfit, 0);
                            return cap > 0 ? `${((prf / cap) * 100).toFixed(2)}%` : '0.00%';
                          })()}
                        </td>
                        <td className="p-2 text-center font-mono-num text-amber-700 border-l border-slate-200">
                          {formatMoney(visibleRows.reduce((s, r) => s + r.profitWithdrawnInPeriod, 0))}
                        </td>
                        <td className="p-2 text-center font-mono-num text-[#0284C7] border-l border-slate-200">
                          {formatMoney(visibleRows.reduce((s, r) => s + r.availableProfitBalance, 0))}
                        </td>
                        <td className="p-2 text-center font-mono-num">
                          {formatMoney(visibleRows.reduce((s, r) => s + r.currentStakeValue, 0))}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            {/* Sub-Period Timeline Explanation + Entry Transactions */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Time-weighted Sub-periods */}
              <div className="lg:col-span-6 bg-white border border-slate-300">
                <div className="bg-slate-100 border-b border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-800">
                  التفصيل الزمني لاحتساب الأرباح خلال المدة (الشرائح الزمنية)
                </div>
                <div className="p-3 space-y-2.5 text-xs">
                  {report.subPeriods.length === 0 ? (
                    <div className="text-slate-400 text-center py-4">لا توجد شرائح زمنية في هذه المدة</div>
                  ) : (
                    report.subPeriods.map((sp, idx) => (
                      <div key={`${sp.fromDate}-${sp.toDate}-${sp.timeLabel || idx}`} className="border border-slate-200 p-2.5 bg-slate-50/70 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1">
                          <span className="font-bold text-[#0B3C5D]">
                            فترة #{idx + 1}:{' '}
                            <span className="font-mono-num">
                              {formatDisplayDate(sp.fromDate)} ← {formatDisplayDate(sp.toDate)}
                            </span>
                            {sp.timeLabel && (
                              <span className="mr-1.5 text-[10px] bg-sky-100 text-sky-900 px-1.5 py-0.5 font-mono-num">
                                {sp.timeLabel}
                              </span>
                            )}
                          </span>
                          <span className="font-mono-num text-[11px] text-slate-600">
                            الأسهم النشطة: <strong>{sp.totalShares.toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong> | ربح الشريحة:{' '}
                            <strong className={sp.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                              {formatMoney(sp.netProfit)}
                            </strong>
                          </span>
                        </div>
                        {sp.totalShares === 0 ? (
                          <div className="text-[11px] text-slate-500">
                            لم تكن هناك أسهم قائمة في هذه الفترة (أرباح سابقة لدخول الشركاء).
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {sp.partnerAllocations
                              .filter((a) => !partnerFilter || a.partnerId === partnerFilter)
                              .map((a) => (
                                <div
                                  key={a.partnerId}
                                  className="bg-white border border-slate-200 px-2 py-1 flex items-center justify-between text-[11px]"
                                >
                                  <span className="font-semibold text-slate-800">{a.partnerName}</span>
                                  <span className="font-mono-num">
                                    {a.ownershipPercent.toFixed(1)}% ←{' '}
                                    <strong className="text-emerald-700">{formatMoney(a.profitAllocated)}</strong>
                                  </span>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Capital & Entry Share Price Log inside the Period */}
              <div className="lg:col-span-6 bg-white border border-slate-300">
                <div className="bg-slate-100 border-b border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-800">
                  عمليات الدخول والمساهمات وتوزيعات الأرباح خلال المدة
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-[#F8FAFC] border-b border-slate-200 font-bold">
                      <tr>
                        <th className="p-2 text-center border-l border-slate-200">التاريخ</th>
                        <th className="p-2 text-right border-l border-slate-200">الشريك</th>
                        <th className="p-2 text-center border-l border-slate-200">العملية</th>
                        <th className="p-2 text-center border-l border-slate-200">المبلغ</th>
                        <th className="p-2 text-center border-l border-slate-200">سعر السهم وقتها</th>
                        <th className="p-2 text-center">الأسهم الناتجة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.transactionsInPeriod.filter(
                        (t) => !partnerFilter || t.partnerId === partnerFilter
                      ).length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-6 text-center text-slate-400">
                            لا توجد حركات رأس مال أو مسحوبات مسجلة خلال هذه الفترة
                          </td>
                        </tr>
                      ) : (
                        report.transactionsInPeriod
                          .filter((t) => !partnerFilter || t.partnerId === partnerFilter)
                          .map((t) => (
                            <tr key={t.id} className="border-b border-slate-200">
                              <td className="p-2 text-center font-mono-num border-l border-slate-200">
                                {formatDisplayDate(t.date)}
                              </td>
                              <td className="p-2 text-right font-bold border-l border-slate-200">
                                {t.partnerName}
                              </td>
                              <td className="p-2 text-center border-l border-slate-200">
                                {t.type === 'capital_deposit'
                                  ? 'دخول / زيادة حصة'
                                  : t.type === 'capital_withdrawal'
                                    ? 'تخارج'
                                    : 'صرف أرباح'}
                              </td>
                              <td className="p-2 text-center font-mono-num font-bold border-l border-slate-200">
                                {formatMoney(t.amount)}
                              </td>
                              <td className="p-2 text-center font-mono-num border-l border-slate-200">
                                {t.sharePriceAtTx > 0 ? formatMoney(t.sharePriceAtTx) : '—'}
                              </td>
                              <td
                                className={`p-2 text-center font-mono-num font-bold ${
                                  t.sharesDelta > 0
                                    ? 'text-emerald-700'
                                    : t.sharesDelta < 0
                                      ? 'text-rose-600'
                                      : 'text-slate-400'
                                }`}
                              >
                                {t.sharesDelta > 0
                                  ? `+${t.sharesDelta.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
                                  : t.sharesDelta < 0
                                    ? t.sharesDelta.toLocaleString('en-US', { maximumFractionDigits: 2 })
                                    : '0'}
                              </td>
                            </tr>
                          ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
