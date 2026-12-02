import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  FileSpreadsheet,
  PieChart,
  Power,
  Printer,
  TrendingUp,
  User,
  Users,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import {
  exportTableToExcel,
  formatDisplayDate,
  formatMoney,
} from '../utils/formatters';
import {
  computePartnersInvestmentStatusReport,
  type PartnerInvestmentStatusRow,
} from '../utils/partnersMath';
import { triggerReliablePrint } from '../utils/printHelper';

interface Props {
  tabId: string;
  initialPartnerId?: string;
}

type ViewMode = 'aggregate' | 'individual';
type StatusFilter = 'all' | 'active' | 'exited';
type DatePreset = 'today' | 'prev_month_end' | 'prev_year_end' | 'custom';

const PARTNER_COLORS = [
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

function statusLabelText(status: PartnerInvestmentStatusRow['status']): string {
  if (status === 'active') return 'نشط بالشراكة';
  if (status === 'exited') return 'متخارج';
  return 'لم يدخل بعد';
}

function statusTextColor(status: PartnerInvestmentStatusRow['status']): string {
  if (status === 'active') return 'text-[#12A154]';
  if (status === 'exited') return 'text-rose-700';
  return 'text-amber-700';
}

export function PartnersInvestmentStatusReportView({ tabId, initialPartnerId }: Props) {
  const { db, closeTab, openTab, showToast } = useSahl();
  const today = new Date().toISOString().slice(0, 10);

  const [viewMode, setViewMode] = useState<ViewMode>(initialPartnerId ? 'individual' : 'aggregate');
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>(initialPartnerId || '');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [datePreset, setDatePreset] = useState<DatePreset>('today');
  const [asOfDate, setAsOfDate] = useState<string>(today);

  useEffect(() => {
    if (initialPartnerId) {
      setSelectedPartnerId(initialPartnerId);
      setViewMode('individual');
    }
  }, [initialPartnerId]);

  const report = useMemo(() => {
    if (!db) return null;
    return computePartnersInvestmentStatusReport(db, asOfDate || today);
  }, [db, asOfDate, today]);

  if (!db || !report) return null;

  const partners = db.partners || [];
  const effectiveSelectedPartnerId =
    selectedPartnerId && report.partnerRows.some((r) => r.partner.id === selectedPartnerId)
      ? selectedPartnerId
      : report.partnerRows[0]?.partner.id || '';

  const selectedPartnerRow =
    report.partnerRows.find((r) => r.partner.id === effectiveSelectedPartnerId) || null;

  const filteredAggregateRows = report.partnerRows.filter((r) => {
    if (statusFilter === 'active') return r.status === 'active';
    if (statusFilter === 'exited') return r.status === 'exited';
    return true;
  });

  const applyDatePreset = (preset: DatePreset) => {
    setDatePreset(preset);
    const now = new Date();
    if (preset === 'today') {
      setAsOfDate(today);
    } else if (preset === 'prev_month_end') {
      const d = new Date(now.getFullYear(), now.getMonth(), 0);
      setAsOfDate(toIsoDate(d));
    } else if (preset === 'prev_year_end') {
      const d = new Date(now.getFullYear() - 1, 11, 31);
      setAsOfDate(toIsoDate(d));
    }
  };

  // Ownership Donut slices (strictly active current ownership %)
  const donutRadius = 56;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let runningOffset = 0;
  const donutSlices = report.partnerRows
    .filter((r) => r.status === 'active' && r.currentOwnershipPercent > 0)
    .map((r, idx) => {
      const pct = Math.max(0, Math.min(100, r.currentOwnershipPercent));
      const dashLength = (pct / 100) * donutCircumference;
      const slice = {
        partnerId: r.partner.id,
        name: r.partner.name,
        pct,
        shares: r.currentShares,
        stakeValue: r.currentInvestmentValue,
        color: PARTNER_COLORS[idx % PARTNER_COLORS.length],
        dashArray: `${dashLength} ${donutCircumference - dashLength}`,
        dashOffset: -runningOffset,
      };
      runningOffset += dashLength;
      return slice;
    });

  const handleOpenIndividual = (partnerId: string) => {
    setSelectedPartnerId(partnerId);
    setViewMode('individual');
  };

  const handleExportExcel = () => {
    if (viewMode === 'individual' && selectedPartnerRow) {
      exportTableToExcel(
        `حالة-الشريك-الاستثمارية-${selectedPartnerRow.partner.name}-${asOfDate}`,
        [
          'رقم الحركة',
          'التاريخ',
          'نوع الحركة',
          'المبلغ',
          'سعر السهم وقتها',
          'تغير الأسهم',
          'الخزينة',
          'ملاحظات',
        ],
        selectedPartnerRow.transactions.map((tx) => [
          tx.transactionNumber,
          formatDisplayDate(tx.date),
          tx.type === 'capital_deposit'
            ? 'إيداع رأس مال'
            : tx.type === 'capital_withdrawal'
              ? 'تخارج / سحب رأس مال'
              : 'توزيع / سحب أرباح',
          tx.amount,
          tx.sharePriceAtTx > 0 ? tx.sharePriceAtTx : 0,
          tx.sharesDelta,
          tx.safeName || 'قيد دفتري',
          tx.notes || '',
        ])
      );
      return;
    }

    exportTableToExcel(
      `تقرير-حالة-الشركاء-الاستثمارية-${asOfDate}`,
      [
        'م',
        'اسم الشريك',
        'الحالة',
        'تاريخ الدخول',
        'تاريخ الخروج',
        'مدة الشراكة (يوم)',
        'إجمالي رأس المال المودع',
        'مسحوبات رأس المال (التخارج)',
        'صافي رأس المال الحالي',
        'الأسهم الحالية',
        'نسبة الشريك حالياً %',
        'الأرباح المكتسبة',
        'الأرباح الموزعة',
        'الأرباح المتبقية',
        'القيمة الاستثمارية الحالية',
        'العائد %',
      ],
      filteredAggregateRows.map((r) => [
        r.partner.codeNumber,
        r.partner.name,
        statusLabelText(r.status),
        formatDisplayDate(r.entryDate),
        r.exitDate ? formatDisplayDate(r.exitDate) : 'مستمر',
        r.activeDays,
        r.investedCapital,
        r.capitalWithdrawn,
        r.netCapital,
        r.currentShares,
        `${r.currentOwnershipPercent.toFixed(2)}%`,
        r.earnedProfit,
        r.distributedProfit,
        r.remainingProfit,
        r.currentInvestmentValue,
        `${r.roiPercent.toFixed(2)}%`,
      ])
    );
  };

  return (
    <div className="flex-1 bg-[#F3F4F6] flex flex-col overflow-hidden">
      {/* Top Toolbar */}
      <div className="no-print bg-white border-b border-slate-300 px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#0B3C5D] text-white flex items-center justify-center">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#8E2433]">تقرير حالة الشركاء الاستثمارية</h1>
            <p className="text-xs text-slate-600">
              إجمالي رأس المال · الأرباح الموزعة · نسبة كل شريك حالياً مع مراعاة تواريخ الدخول والخروج
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openTab('partners', 'الشركاء والأسهم', undefined, true)}
            className="bg-[#0B3C5D] hover:bg-[#092f4a] text-white px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4" />
            <span>إدارة الشركاء والأسهم</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="bg-white hover:bg-slate-100 border border-slate-300 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
            <span>تصدير Excel</span>
          </button>

          <button
            type="button"
            onClick={() => {
              showToast('جارى الطباعة', 'info');
              triggerReliablePrint({
                title:
                  viewMode === 'individual' && selectedPartnerRow
                    ? `حالة الشريك الاستثمارية - ${selectedPartnerRow.partner.name} (${asOfDate})`
                    : `تقرير حالة الشركاء الاستثمارية (${asOfDate})`,
                filename: `partners-investment-status-${asOfDate}.html`,
                showToast,
              });
            }}
            className="bg-white hover:bg-slate-100 border border-slate-300 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4 text-slate-700" />
            <span>طباعة التقرير</span>
          </button>

          <button
            type="button"
            onClick={() => closeTab(tabId)}
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-4 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Power className="w-4 h-4 text-rose-600" />
            <span>إغلاق</span>
          </button>
        </div>
      </div>

      {/* Mode Switch & Filters Bar */}
      <div className="no-print bg-white border-b border-slate-300 px-5 py-2.5 flex flex-wrap items-end justify-between gap-4 text-xs shrink-0">
        <div className="flex flex-wrap items-end gap-4">
          {/* Segmented Display Mode Switch */}
          <div>
            <label className="block font-bold text-slate-600 mb-1">نطاق عرض التقرير</label>
            <div className="inline-flex items-center bg-slate-100 border border-slate-300 p-0.5 gap-0.5">
              <button
                type="button"
                onClick={() => setViewMode('aggregate')}
                className={`px-3 py-1.5 font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'aggregate'
                    ? 'bg-[#0B3C5D] text-white'
                    : 'text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>إجمالي (جميع الشركاء)</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('individual')}
                className={`px-3 py-1.5 font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'individual'
                    ? 'bg-[#0B3C5D] text-white'
                    : 'text-slate-700 hover:bg-slate-200'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>لكل شريك على حدة</span>
              </button>
            </div>
          </div>

          {/* Partner Selector when Individual OR Status Filter when Aggregate */}
          {viewMode === 'individual' ? (
            <div>
              <label className="block font-bold text-slate-600 mb-1">اختر الشريك</label>
              <select
                value={effectiveSelectedPartnerId}
                onChange={(e) => setSelectedPartnerId(e.target.value)}
                className="border border-slate-300 px-3 py-1.5 bg-white font-bold min-w-[210px]"
              >
                {report.partnerRows.map((r) => (
                  <option key={r.partner.id} value={r.partner.id}>
                    #{r.partner.codeNumber} - {r.partner.name} ({statusLabelText(r.status)})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block font-bold text-slate-600 mb-1">حالة الشراكة</label>
              <div className="inline-flex items-center bg-slate-100 border border-slate-300 p-0.5 gap-0.5">
                {[
                  { id: 'all' as const, label: `الكل (${report.partnerRows.length})` },
                  { id: 'active' as const, label: `النشطون (${report.activePartnersCount})` },
                  { id: 'exited' as const, label: `المتخارجون (${report.exitedPartnersCount})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-2.5 py-1.5 font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                      statusFilter === tab.id
                        ? 'bg-white text-slate-900 border border-slate-300'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* As-Of Valuation Date Controls */}
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block font-bold text-slate-600 mb-1">تاريخ التقييم السريع</label>
            <div className="flex items-center gap-1">
              {[
                { id: 'today' as const, label: 'حتى اليوم' },
                { id: 'prev_month_end' as const, label: 'نهاية الشهر السابق' },
                { id: 'prev_year_end' as const, label: 'نهاية العام السابق' },
              ].map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => applyDatePreset(b.id)}
                  className={`px-2.5 py-1.5 border font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                    datePreset === b.id
                      ? 'bg-[#12A154] text-white border-[#12A154]'
                      : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-600 mb-1">حالة الشركاء حتى تاريخ</label>
            <input
              type="date"
              value={asOfDate}
              onChange={(e) => {
                setDatePreset('custom');
                setAsOfDate(e.target.value || today);
              }}
              className="border border-slate-300 px-2.5 py-1.5 bg-white font-mono-num"
            />
          </div>
        </div>
      </div>

      {/* Main Scrollable Report Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Report Title Banner */}
        <div className="bg-white border border-slate-300 p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              {db.settings.projectName} —{' '}
              {viewMode === 'individual' && selectedPartnerRow
                ? `بطاقة الحالة الاستثمارية للشريك: ${selectedPartnerRow.partner.name}`
                : 'تقرير حالة الشركاء الاستثمارية الإجمالي'}
            </h2>
            <div className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-[#0B3C5D]" />
              <span>
                بيانات الحالة كما هي في تاريخ{' '}
                <strong className="font-mono-num text-slate-900">
                  {formatDisplayDate(report.asOfDate)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>محاسبة زمنية دقيقة تراعي تواريخ الدخول والخروج الفعلية</span>
            </div>
          </div>

          <div className="text-left text-xs text-slate-600 font-mono-num">
            <div>سعر السهم الحالي: <strong className="text-[#12A154]">{formatMoney(report.currentSharePrice)}</strong></div>
            <div>الشركاء النشطون: <strong>{report.activePartnersCount}</strong> / الإجمالي: <strong>{partners.length}</strong></div>
          </div>
        </div>

        {/* Empty State */}
        {partners.length === 0 ? (
          <div className="bg-white border border-slate-300 p-10 text-center space-y-3">
            <PieChart className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-800">لا يوجد شركاء مسجلون لعرض التقرير</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              قم بإضافة الشركاء ومساهماتهم الرأسمالية وتواريخ دخولهم من شاشة إدارة الشركاء ليظهر تقرير الحالة الاستثمارية تلقائياً.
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
        ) : viewMode === 'aggregate' ? (
          <>
            {/* AGGREGATE MODE: 5 Core KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="bg-white border border-slate-300 p-3.5">
                <div className="text-xs font-bold text-slate-500">إجمالي قيمة رأس المال (العامل حالياً)</div>
                <div className="text-2xl font-extrabold font-mono-num text-[#0B3C5D] mt-1">
                  {formatMoney(report.totalActiveCapital)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                  إجمالي المودع: {formatMoney(report.totalInvestedCapital)} · مسحوبات التخارج:{' '}
                  {formatMoney(report.totalCapitalWithdrawn)}
                </div>
              </div>

              <div className="bg-white border border-slate-300 p-3.5">
                <div className="text-xs font-bold text-slate-500">إجمالي الأرباح الموزعة</div>
                <div className="text-2xl font-extrabold font-mono-num text-amber-700 mt-1">
                  {formatMoney(report.totalDistributedProfit)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                  من إجمالي أرباح مكتسبة: {formatMoney(report.totalEarnedProfit)}
                </div>
              </div>

              <div className="bg-white border border-slate-300 p-3.5">
                <div className="text-xs font-bold text-slate-500">أرباح متبقية غير موزعة</div>
                <div
                  className={`text-2xl font-extrabold font-mono-num mt-1 ${
                    report.totalUndistributedProfit >= 0 ? 'text-[#0284C7]' : 'text-rose-600'
                  }`}
                >
                  {formatMoney(report.totalUndistributedProfit)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                  نسبة التوزيع:{' '}
                  {report.totalEarnedProfit > 0
                    ? `${((report.totalDistributedProfit / report.totalEarnedProfit) * 100).toFixed(1)}%`
                    : '0.0%'}
                </div>
              </div>

              <div className="bg-white border border-slate-300 p-3.5">
                <div className="text-xs font-bold text-slate-500">القيمة الاستثمارية الحالية للمنشأة</div>
                <div className="text-2xl font-extrabold font-mono-num text-[#12A154] mt-1">
                  {formatMoney(report.totalCurrentEquityValue)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                  الأسهم النشطة: {report.totalActiveShares.toLocaleString('en-US', { maximumFractionDigits: 2 })} سهم · سعر السهم: {formatMoney(report.currentSharePrice)}
                </div>
              </div>

              <div className="bg-white border border-slate-300 p-3.5">
                <div className="text-xs font-bold text-slate-500">ملخص الشركاء والعائد</div>
                <div className="text-2xl font-extrabold font-mono-num text-slate-900 mt-1">
                  {report.activePartnersCount} <span className="text-xs font-bold text-slate-500">شريك نشط</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                  متخارج: {report.exitedPartnersCount} · عائد تراكمي: {report.overallRoiPercent.toFixed(2)}%
                </div>
              </div>
            </div>

            {/* Ownership % Donut + Capital vs Distributed Profit Bars */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 bg-white border border-slate-300 p-4">
                <div className="text-xs font-bold text-[#0B3C5D] border-b border-slate-200 pb-2 mb-3 flex items-center justify-between">
                  <span>توزيع نسبة كل شريك حالياً (%)</span>
                  <span className="text-[11px] text-slate-500 font-normal">على الأسهم النشطة فقط</span>
                </div>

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
                      <span className="text-[10px] text-slate-500 font-bold">الحصص النشطة</span>
                      <span className="text-sm font-extrabold font-mono-num text-slate-900">
                        {report.activePartnersCount} شركاء
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 w-full space-y-2 text-xs">
                    {donutSlices.length === 0 ? (
                      <div className="text-slate-400">لا توجد حصص نشطة في هذا التاريخ</div>
                    ) : (
                      donutSlices.map((sl) => (
                        <button
                          key={sl.partnerId}
                          type="button"
                          onClick={() => handleOpenIndividual(sl.partnerId)}
                          className="w-full flex items-center justify-between gap-2 hover:bg-slate-50 px-1.5 py-1 text-right cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-3 h-3 shrink-0"
                              style={{ backgroundColor: sl.color }}
                            />
                            <span className="font-bold text-slate-800 truncate">{sl.name}</span>
                          </div>
                          <div className="font-mono-num text-slate-700 shrink-0">
                            <strong className="text-[#0B3C5D]">{sl.pct.toFixed(2)}%</strong>{' '}
                            <span className="text-[11px] text-slate-500">
                              ({formatMoney(sl.stakeValue)})
                            </span>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 bg-white border border-slate-300 p-4">
                <div className="text-xs font-bold text-[#0B3C5D] border-b border-slate-200 pb-2 mb-3 flex items-center justify-between">
                  <span>الأرباح المكتسبة مقابل الأرباح الموزعة ورأس المال لكل شريك</span>
                  <span className="text-[11px] text-slate-500 font-normal">اضغط على اسم الشريك لعرض كشفه المنفرد</span>
                </div>

                <div className="space-y-3 text-xs">
                  {filteredAggregateRows.map((r, idx) => {
                    const color = PARTNER_COLORS[idx % PARTNER_COLORS.length];
                    const distRatio =
                      r.earnedProfit > 0
                        ? Math.min(100, Math.max(0, (r.distributedProfit / r.earnedProfit) * 100))
                        : 0;
                    return (
                      <div key={r.partner.id} className="space-y-1 border-b border-slate-100 pb-2 last:border-b-0 last:pb-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 shrink-0" style={{ backgroundColor: color }} />
                            <button
                              type="button"
                              onClick={() => handleOpenIndividual(r.partner.id)}
                              className="font-bold text-slate-900 hover:text-[#0B3C5D] hover:underline cursor-pointer"
                            >
                              {r.partner.name}
                            </button>
                            <span className={`text-[11px] font-bold ${statusTextColor(r.status)}`}>
                              · {statusLabelText(r.status)}
                            </span>
                            <span className="text-[11px] text-slate-500 font-mono-num">
                              · دخول: {formatDisplayDate(r.entryDate)}
                              {r.exitDate ? ` · خروج: ${formatDisplayDate(r.exitDate)}` : ''}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 font-mono-num text-[11px]">
                            <span className="text-slate-600">
                              مكتسب: <strong className="text-emerald-700">{formatMoney(r.earnedProfit)}</strong>
                            </span>
                            <span className="text-slate-600">
                              موزع: <strong className="text-amber-700">{formatMoney(r.distributedProfit)}</strong>
                            </span>
                            <span className="text-[#0B3C5D] font-bold">
                              نسبة حالياً: {r.currentOwnershipPercent.toFixed(2)}%
                            </span>
                          </div>
                        </div>
                        <div className="h-2 bg-slate-100 border border-slate-200 overflow-hidden">
                          <div
                            className="h-full"
                            style={{
                              width: `${distRatio}%`,
                              backgroundColor: r.status === 'exited' ? '#64748B' : color,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Aggregate Partners Investment Status Table */}
            <div className="bg-white border border-slate-300">
              <div className="bg-[#0B3C5D] text-white px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2">
                <span>جدول حالة الشركاء الاستثمارية التفصيلي</span>
                <span className="text-[11px] text-sky-100 font-normal">
                  يُحسب العائد والأرباح لكل شريك بدقة بين تاريخ دخوله وتاريخ خروجه الفعلي
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse min-w-[1340px]">
                  <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800">
                    <tr>
                      <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                      <th className="p-2 border-l border-slate-200 text-right min-w-[150px]">الشريك</th>
                      <th className="p-2 border-l border-slate-200 text-center">الحالة</th>
                      <th className="p-2 border-l border-slate-200 text-center">تاريخ الدخول</th>
                      <th className="p-2 border-l border-slate-200 text-center">تاريخ الخروج</th>
                      <th className="p-2 border-l border-slate-200 text-center">مدة الشراكة</th>
                      <th className="p-2 border-l border-slate-200 text-center">رأس المال المودع</th>
                      <th className="p-2 border-l border-slate-200 text-center">مسحوبات التخارج</th>
                      <th className="p-2 border-l border-slate-200 text-center">صافي رأس المال</th>
                      <th className="p-2 border-l border-slate-200 text-center">الأسهم الحالية</th>
                      <th className="p-2 border-l border-slate-200 text-center min-w-[125px]">نسبة الشريك حالياً %</th>
                      <th className="p-2 border-l border-slate-200 text-center bg-emerald-50 text-emerald-900">
                        الأرباح المكتسبة
                      </th>
                      <th className="p-2 border-l border-slate-200 text-center bg-amber-50 text-amber-900">
                        الأرباح الموزعة
                      </th>
                      <th className="p-2 border-l border-slate-200 text-center">الأرباح المتبقية</th>
                      <th className="p-2 border-l border-slate-200 text-center">القيمة الحالية للحصة</th>
                      <th className="p-2 border-l border-slate-200 text-center">العائد ROI %</th>
                      <th className="p-2 text-center no-print">تفصيل</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAggregateRows.length === 0 ? (
                      <tr>
                        <td colSpan={17} className="p-8 text-center text-slate-400">
                          لا يوجد شركاء مطابقون لحالة التصفية المختارة
                        </td>
                      </tr>
                    ) : (
                      filteredAggregateRows.map((r, idx) => {
                        const color = PARTNER_COLORS[idx % PARTNER_COLORS.length];
                        return (
                          <tr
                            key={r.partner.id}
                            className={`border-b border-slate-200 hover:bg-slate-50 ${
                              r.status === 'exited' ? 'bg-slate-50/70 text-slate-600' : 'bg-white'
                            }`}
                          >
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                              {r.partner.codeNumber}
                            </td>
                            <td className="p-2 border-l border-slate-200 text-right font-bold text-slate-900">
                              <button
                                type="button"
                                onClick={() => handleOpenIndividual(r.partner.id)}
                                className="flex items-center gap-1.5 hover:text-[#0B3C5D] hover:underline cursor-pointer text-right"
                              >
                                <span
                                  className="w-2 h-2 shrink-0"
                                  style={{ backgroundColor: r.status === 'exited' ? '#94A3B8' : color }}
                                />
                                <span>{r.partner.name}</span>
                              </button>
                            </td>
                            <td className={`p-2 border-l border-slate-200 text-center font-bold ${statusTextColor(r.status)}`}>
                              {statusLabelText(r.status)}
                            </td>
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                              {formatDisplayDate(r.entryDate)}
                            </td>
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                              {r.exitDate ? (
                                <span className="text-rose-700 font-bold">{formatDisplayDate(r.exitDate)}</span>
                              ) : (
                                <span className="text-slate-400 font-sans">مستمر</span>
                              )}
                            </td>
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                              {r.activeDays} يوم
                            </td>
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                              {formatMoney(r.investedCapital)}
                            </td>
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num text-rose-700">
                              {r.capitalWithdrawn > 0 ? formatMoney(r.capitalWithdrawn) : '0.00'}
                            </td>
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold text-slate-900">
                              {formatMoney(r.netCapital)}
                            </td>
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold text-[#0B3C5D]">
                              {r.currentShares.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                            </td>
                            <td className="p-2 border-l border-slate-200">
                              <div className="flex items-center gap-1.5">
                                <div className="flex-1 h-2 bg-slate-200 overflow-hidden">
                                  <div
                                    className="h-full"
                                    style={{
                                      width: `${Math.min(100, Math.max(0, r.currentOwnershipPercent))}%`,
                                      backgroundColor: color,
                                    }}
                                  />
                                </div>
                                <span className="font-mono-num font-bold w-12 text-left">
                                  {r.currentOwnershipPercent.toFixed(2)}%
                                </span>
                              </div>
                            </td>
                            <td
                              className={`p-2 border-l border-slate-200 text-center font-mono-num font-bold bg-emerald-50/50 ${
                                r.earnedProfit >= 0 ? 'text-[#12A154]' : 'text-rose-600'
                              }`}
                            >
                              {formatMoney(r.earnedProfit)}
                            </td>
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold bg-amber-50/50 text-amber-800">
                              {formatMoney(r.distributedProfit)}
                            </td>
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold text-[#0284C7]">
                              {formatMoney(r.remainingProfit)}
                            </td>
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num font-extrabold text-slate-900">
                              {formatMoney(r.currentInvestmentValue)}
                            </td>
                            <td
                              className={`p-2 border-l border-slate-200 text-center font-mono-num font-bold ${
                                r.roiPercent >= 0 ? 'text-[#0B3C5D]' : 'text-rose-600'
                              }`}
                            >
                              {r.roiPercent.toFixed(2)}%
                            </td>
                            <td className="p-2 text-center no-print">
                              <button
                                type="button"
                                onClick={() => handleOpenIndividual(r.partner.id)}
                                className="bg-white hover:bg-slate-100 border border-slate-300 px-2.5 py-1 text-[11px] font-bold text-[#0B3C5D] cursor-pointer whitespace-nowrap"
                              >
                                عرض منفرد
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {filteredAggregateRows.length > 0 && (
                    <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-extrabold text-slate-900">
                      <tr>
                        <td colSpan={6} className="p-2 text-right border-l border-slate-200">
                          الإجمالي ({filteredAggregateRows.length} شريك)
                        </td>
                        <td className="p-2 text-center font-mono-num border-l border-slate-200">
                          {formatMoney(filteredAggregateRows.reduce((s, r) => s + r.investedCapital, 0))}
                        </td>
                        <td className="p-2 text-center font-mono-num text-rose-700 border-l border-slate-200">
                          {formatMoney(filteredAggregateRows.reduce((s, r) => s + r.capitalWithdrawn, 0))}
                        </td>
                        <td className="p-2 text-center font-mono-num border-l border-slate-200">
                          {formatMoney(filteredAggregateRows.reduce((s, r) => s + r.netCapital, 0))}
                        </td>
                        <td className="p-2 text-center font-mono-num border-l border-slate-200">
                          {filteredAggregateRows
                            .reduce((s, r) => s + r.currentShares, 0)
                            .toLocaleString('en-US', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="p-2 text-center font-mono-num border-l border-slate-200">
                          {filteredAggregateRows
                            .reduce((s, r) => s + r.currentOwnershipPercent, 0)
                            .toFixed(2)}
                          %
                        </td>
                        <td className="p-2 text-center font-mono-num text-[#12A154] bg-emerald-100/60 border-l border-slate-200">
                          {formatMoney(filteredAggregateRows.reduce((s, r) => s + r.earnedProfit, 0))}
                        </td>
                        <td className="p-2 text-center font-mono-num text-amber-800 bg-amber-100/60 border-l border-slate-200">
                          {formatMoney(filteredAggregateRows.reduce((s, r) => s + r.distributedProfit, 0))}
                        </td>
                        <td className="p-2 text-center font-mono-num text-[#0284C7] border-l border-slate-200">
                          {formatMoney(filteredAggregateRows.reduce((s, r) => s + r.remainingProfit, 0))}
                        </td>
                        <td className="p-2 text-center font-mono-num border-l border-slate-200">
                          {formatMoney(filteredAggregateRows.reduce((s, r) => s + r.currentInvestmentValue, 0))}
                        </td>
                        <td className="p-2 text-center font-mono-num border-l border-slate-200">
                          {(() => {
                            const inv = filteredAggregateRows.reduce((s, r) => s + r.investedCapital, 0);
                            const prf = filteredAggregateRows.reduce((s, r) => s + r.earnedProfit, 0);
                            return inv > 0 ? `${((prf / inv) * 100).toFixed(2)}%` : '0.00%';
                          })()}
                        </td>
                        <td className="no-print" />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </>
        ) : (
          /* INDIVIDUAL PARTNER DOSSIER MODE */
          selectedPartnerRow && (
            <>
              <div className="bg-white border border-slate-300 p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-extrabold text-slate-900">
                      #{selectedPartnerRow.partner.codeNumber} · {selectedPartnerRow.partner.name}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">|</span>
                    <span className={`font-bold ${statusTextColor(selectedPartnerRow.status)}`}>
                      {statusLabelText(selectedPartnerRow.status)}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2 font-mono-num">
                    <span>
                      تاريخ الدخول: <strong className="text-slate-900">{formatDisplayDate(selectedPartnerRow.entryDate)}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      تاريخ الخروج:{' '}
                      <strong className={selectedPartnerRow.exitDate ? 'text-rose-700' : 'text-slate-900'}>
                        {selectedPartnerRow.exitDate
                          ? formatDisplayDate(selectedPartnerRow.exitDate)
                          : 'مستمر بالشراكة'}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      مدة الشراكة المحاسبية: <strong className="text-slate-900">{selectedPartnerRow.activeDays} يوم</strong>
                    </span>
                    {selectedPartnerRow.partner.phone && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>هاتف: {selectedPartnerRow.partner.phone}</span>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setViewMode('aggregate')}
                  className="no-print bg-slate-100 hover:bg-slate-200 border border-slate-300 px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>العودة للتقرير الإجمالي</span>
                </button>
              </div>

              {/* Individual Partner KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-300 p-3.5">
                  <div className="text-xs font-bold text-slate-500">رأس المال الحالي بالشراكة</div>
                  <div className="text-2xl font-extrabold font-mono-num text-[#0B3C5D] mt-1">
                    {formatMoney(selectedPartnerRow.netCapital)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                    مودع: {formatMoney(selectedPartnerRow.investedCapital)} · مسحوب تخارج:{' '}
                    {formatMoney(selectedPartnerRow.capitalWithdrawn)}
                  </div>
                </div>

                <div className="bg-white border border-slate-300 p-3.5">
                  <div className="text-xs font-bold text-slate-500">نسبة الشريك حالياً والأسهم</div>
                  <div className="text-2xl font-extrabold font-mono-num text-[#12A154] mt-1">
                    {selectedPartnerRow.currentOwnershipPercent.toFixed(2)}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                    الأسهم النشطة: {selectedPartnerRow.currentShares.toLocaleString('en-US', { maximumFractionDigits: 2 })} · أعلى رصيد: {selectedPartnerRow.peakShares.toLocaleString('en-US', { maximumFractionDigits: 2 })} سهم
                  </div>
                </div>

                <div className="bg-white border border-slate-300 p-3.5">
                  <div className="text-xs font-bold text-slate-500">الأرباح الموزعة للشريك</div>
                  <div className="text-2xl font-extrabold font-mono-num text-amber-700 mt-1">
                    {formatMoney(selectedPartnerRow.distributedProfit)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                    مكتسبة: {formatMoney(selectedPartnerRow.earnedProfit)} · متبقي للسحب:{' '}
                    {formatMoney(selectedPartnerRow.remainingProfit)}
                  </div>
                </div>

                <div className="bg-white border border-slate-300 p-3.5">
                  <div className="text-xs font-bold text-slate-500">
                    {selectedPartnerRow.status === 'exited'
                      ? 'صافي الربح/الخسارة المحقق عند التخارج'
                      : 'القيمة الاستثمارية الحالية والعائد'}
                  </div>
                  <div className="text-2xl font-extrabold font-mono-num text-slate-900 mt-1">
                    {selectedPartnerRow.status === 'exited'
                      ? formatMoney(selectedPartnerRow.netGainLoss)
                      : formatMoney(selectedPartnerRow.currentInvestmentValue)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                    العائد على الاستثمار ROI: {selectedPartnerRow.roiPercent.toFixed(2)}%
                  </div>
                </div>
              </div>

              {/* Two Tables: Partner Capital/Profit Movements + Active Profit Slices */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Partner Movements Ledger */}
                <div className="lg:col-span-6 bg-white border border-slate-300">
                  <div className="bg-[#0B3C5D] text-white px-4 py-2 text-xs font-bold flex items-center justify-between">
                    <span>حركات رأس المال والأرباح الموزعة للشريك</span>
                    <span className="font-mono-num text-[11px] text-sky-100">
                      {selectedPartnerRow.transactions.length} حركة
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold">
                        <tr>
                          <th className="p-2 border-l border-slate-200 text-center">رقم</th>
                          <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                          <th className="p-2 border-l border-slate-200 text-center">نوع الحركة</th>
                          <th className="p-2 border-l border-slate-200 text-center">المبلغ</th>
                          <th className="p-2 border-l border-slate-200 text-center">تغير الأسهم</th>
                          <th className="p-2 text-right">البيان</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedPartnerRow.transactions.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="p-6 text-center text-slate-400">
                              لا توجد حركات مسجلة لهذا الشريك حتى {formatDisplayDate(report.asOfDate)}
                            </td>
                          </tr>
                        ) : (
                          selectedPartnerRow.transactions.map((tx) => {
                            const typeLabel =
                              tx.type === 'capital_deposit'
                                ? 'إيداع رأس مال'
                                : tx.type === 'capital_withdrawal'
                                  ? 'تخارج / سحب رأس مال'
                                  : 'توزيع / سحب أرباح';
                            const cls =
                              tx.type === 'capital_deposit'
                                ? 'text-emerald-700'
                                : tx.type === 'capital_withdrawal'
                                  ? 'text-rose-700'
                                  : 'text-amber-700';
                            return (
                              <tr key={tx.id} className="border-b border-slate-200 hover:bg-slate-50">
                                <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                                  #{tx.transactionNumber}
                                </td>
                                <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                                  {formatDisplayDate(tx.date)}
                                </td>
                                <td className={`p-2 border-l border-slate-200 text-center font-bold ${cls}`}>
                                  {typeLabel}
                                </td>
                                <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold">
                                  {formatMoney(tx.amount)}
                                </td>
                                <td className={`p-2 border-l border-slate-200 text-center font-mono-num font-bold ${cls}`}>
                                  {tx.sharesDelta > 0
                                    ? `+${tx.sharesDelta.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
                                    : tx.sharesDelta < 0
                                      ? tx.sharesDelta.toLocaleString('en-US', { maximumFractionDigits: 2 })
                                      : '0'}
                                </td>
                                <td className="p-2 text-right text-slate-600">
                                  {tx.notes || tx.safeName || '—'}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Partner Profit Slices strictly within [entryDate, exitDate] */}
                <div className="lg:col-span-6 bg-white border border-slate-300">
                  <div className="bg-[#1B4332] text-white px-4 py-2 text-xs font-bold flex items-center justify-between">
                    <span>تفصيل احتساب الأرباح خلال فترة الشراكة الفعلية</span>
                    <span className="font-mono-num text-[11px] text-emerald-200">
                      الإجمالي: {formatMoney(selectedPartnerRow.earnedProfit)}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold">
                        <tr>
                          <th className="p-2 border-l border-slate-200 text-right">الفترة الزمنية</th>
                          <th className="p-2 border-l border-slate-200 text-center">أسهم الشريك</th>
                          <th className="p-2 border-l border-slate-200 text-center">نسبة الملكية</th>
                          <th className="p-2 border-l border-slate-200 text-center">ربح الشريحة</th>
                          <th className="p-2 text-center">نصيب الشريك</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedPartnerRow.profitSlices.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="p-6 text-center text-slate-400">
                              لا توجد شرائح ربحية محتسبة لهذا الشريك ضمن فترة شراكته
                            </td>
                          </tr>
                        ) : (
                          selectedPartnerRow.profitSlices.map((sl, i) => (
                            <tr key={`${sl.fromDate}-${sl.toDate}-${i}`} className="border-b border-slate-200 hover:bg-slate-50">
                              <td className="p-2 border-l border-slate-200 text-right font-mono-num">
                                <div>
                                  {formatDisplayDate(sl.fromDate)} ← {formatDisplayDate(sl.toDate)}
                                </div>
                                {sl.timeLabel && (
                                  <div className="text-[10px] text-[#0284C7]">{sl.timeLabel}</div>
                                )}
                              </td>
                              <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                                {sl.shares.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                              </td>
                              <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold">
                                {sl.ownershipPercent.toFixed(2)}%
                              </td>
                              <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                                {formatMoney(sl.sliceTotalProfit)}
                              </td>
                              <td
                                className={`p-2 text-center font-mono-num font-extrabold ${
                                  sl.partnerProfit >= 0 ? 'text-[#12A154]' : 'text-rose-600'
                                }`}
                              >
                                {formatMoney(sl.partnerProfit)}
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
          )
        )}
      </div>
    </div>
  );
}
