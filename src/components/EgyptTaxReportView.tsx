import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calculator,
  CheckCircle2,
  FileSpreadsheet,
  Info,
  Power,
  Printer,
  Scale,
  Sparkles,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type {
  EgyptTaxProfile,
  EgyptianActivityType,
  EgyptianLegalEntity,
  EgyptianTaxRegime,
} from '../types/sahl';
import {
  exportTableToExcel,
  formatDisplayDate,
  formatMoney,
} from '../utils/formatters';
import { triggerReliablePrint } from '../utils/printHelper';
import {
  ACTIVITY_DEFINITIONS,
  DEFAULT_TAX_PROFILE,
  computeEgyptTaxReport,
  detectSuggestedActivity,
} from '../utils/egyptianTaxEngine';

interface Props {
  tabId: string;
}

type TaxPeriodPreset = 'year' | 'quarter' | 'month' | 'last12' | 'all' | 'custom';

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function EgyptTaxReportView({ tabId }: Props) {
  const { db, closeTab, updateSettings } = useSahl();

  const today = new Date().toISOString().slice(0, 10);
  const yearStart = `${today.slice(0, 4)}-01-01`;

  const [periodPreset, setPeriodPreset] = useState<TaxPeriodPreset>('year');
  const [fromDate, setFromDate] = useState(yearStart);
  const [toDate, setToDate] = useState(today);

  const profile: EgyptTaxProfile = useMemo(() => {
    return {
      ...DEFAULT_TAX_PROFILE,
      ...(db?.settings.taxProfile || {}),
    };
  }, [db?.settings.taxProfile]);

  const updateProfile = (partial: Partial<EgyptTaxProfile>) => {
    const next: EgyptTaxProfile = { ...profile, ...partial };
    updateSettings({ taxProfile: next });
  };

  const handleActivityChange = (activityType: EgyptianActivityType) => {
    const def = ACTIVITY_DEFINITIONS[activityType];
    updateProfile({
      activityType,
      taxableSalesPercent: def.defaultTaxablePercent,
      serviceTableTaxMode: false,
      vatRegistered: def.immediateVatRegistration ? true : profile.vatRegistered,
    });
  };

  const applyPreset = (preset: TaxPeriodPreset) => {
    setPeriodPreset(preset);
    const now = new Date();
    if (preset === 'year') {
      setFromDate(`${today.slice(0, 4)}-01-01`);
      setToDate(today);
    } else if (preset === 'quarter') {
      const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
      const qStart = new Date(now.getFullYear(), qStartMonth, 1);
      setFromDate(toIsoDate(qStart));
      setToDate(today);
    } else if (preset === 'month') {
      setFromDate(`${today.slice(0, 8)}01`);
      setToDate(today);
    } else if (preset === 'last12') {
      const start = new Date(now);
      start.setFullYear(now.getFullYear() - 1);
      start.setDate(start.getDate() + 1);
      setFromDate(toIsoDate(start));
      setToDate(today);
    } else if (preset === 'all') {
      setFromDate('2000-01-01');
      setToDate('2099-12-31');
    }
  };

  const activityHint = useMemo(() => {
    if (!db) return null;
    return detectSuggestedActivity(db);
  }, [db]);

  const result = useMemo(() => {
    if (!db) return null;
    return computeEgyptTaxReport({ db, fromDate, toDate, profile });
  }, [db, fromDate, toDate, profile]);

  if (!db || !result) return null;

  const activeDef = ACTIVITY_DEFINITIONS[profile.activityType];

  const handleExportExcel = () => {
    const headers = ['البند الضريبي / المحاسبي', 'القيمة (ج.م)', 'ملاحظات'];
    const rows: Array<Array<string | number>> = [
      ['طبيعة النشاط', activeDef.label, activeDef.shortDesc],
      ['الكيان القانوني', profile.legalEntity === 'corporate' ? 'شركة أموال (22.5%)' : 'منشأة فردية / شخص طبيعي', ''],
      ['النظام الضريبي المختار', profile.taxRegime === 'law6_2025' ? 'القانون 6 لسنة 2025' : profile.taxRegime === 'law152_2020' ? 'القانون 152 لسنة 2020' : 'النظام العادي 91/2005', result.selectedIncomeTaxNote],
      ['إجمالي المبيعات (شامل الفواتير)', result.grossSales, ''],
      ['مرتجع المبيعات', result.saleReturns, ''],
      ['صافي المبيعات (الوعاء)', result.netSales, ''],
      ['تكلفة المبيعات', result.salesCost, ''],
      ['مجمل الربح', result.grossProfit, ''],
      ['المصروفات التشغيلية', result.operatingExpenses, ''],
      ['الإيرادات الأخرى', result.otherRevenues, ''],
      ['صافي الربح المحاسبي / الضريبي', result.accountingNetProfit, `المعادل السنوي: ${formatMoney(result.annualizedNetProfit)}`],
      ['ضريبة الدخل المستحقة (عن الفترة)', result.selectedPeriodIncomeTax, `المعادل السنوي: ${formatMoney(result.selectedAnnualIncomeTax)}`],
      ['ضريبة مبيعات المخرجات (VAT)', result.outputVat, `النسبة: ${result.effectiveVatRate}%`],
      ['ضريبة مدخلات المشتريات القابلة للخصم', result.deductibleInputVat, ''],
      ['صافي ضريبة القيمة المضافة', result.netVatPayable, result.vatObligationReason],
      ['الخصم تحت حساب الضريبة (نموذج 41)', result.whtPayableAmount, `النسبة: ${result.whtRate}%`],
      ['إجمالي الضرائب المستحقة للفترة', result.totalBusinessTaxDuePeriod, `شامل نموذج 41: ${formatMoney(result.totalWithForm41Period)}`],
    ];
    exportTableToExcel(`تقرير_الضرائب_المصرية_${fromDate}_${toDate}`, headers, rows);
  };

  return (
    <div className="flex-1 bg-[#F8FAFC] flex flex-col overflow-hidden">
      {/* Top Action Header */}
      <div className="no-print bg-white border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#12A154]">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
              تقرير الضرائب المستحقة طبقاً لقانون الضرائب المصري
            </h1>
            <p className="text-xs text-slate-500">
              تقدير ضريبة الدخل (91/2005 و7/2024)، التيسيرات الضريبية (6/2025 و152/2020)، القيمة المضافة (67/2016)، ونموذج 41 حسب طبيعة النشاط
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>تصدير Excel</span>
          </button>
          <button
            type="button"
            onClick={() => triggerReliablePrint({ title: 'تقرير الضرائب المستحقة - القانون المصري' })}
            className="bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-lg px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة التقرير</span>
          </button>
          <button
            type="button"
            onClick={() => closeTab(tabId)}
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 rounded-lg px-4 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Power className="w-3.5 h-3.5 text-rose-600" />
            <span>إغلاق</span>
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
        <div className="max-w-[1320px] mx-auto space-y-5">
          {/* Print Header */}
          <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4 text-center">
            <h2 className="text-xl font-bold">{db.settings.projectName}</h2>
            <p className="text-sm font-semibold mt-1">
              تقرير تقدير الضرائب المستحقة طبقاً لقانون الضرائب المصري ({formatDisplayDate(fromDate)} — {formatDisplayDate(toDate)})
            </p>
            <p className="text-xs text-slate-600 mt-0.5">طبيعة النشاط: {activeDef.label}</p>
          </div>

          {/* 1. PERIOD & TAX PROFILE CONFIGURATION CARD */}
          <section className="no-print bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-4">
            {/* Period Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'year', label: 'السنة الحالية' },
                    { id: 'quarter', label: 'الربع الحالي' },
                    { id: 'month', label: 'الشهر الحالي' },
                    { id: 'last12', label: 'آخر 12 شهراً' },
                    { id: 'all', label: 'كامل المدة' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      periodPreset === p.id
                        ? 'bg-[#0B3C5D] text-white border-[#0B3C5D]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="font-bold text-slate-600">من:</label>
                <input
                  type="date"
                  value={fromDate === '2000-01-01' ? '' : fromDate}
                  onChange={(e) => {
                    setPeriodPreset('custom');
                    if (e.target.value) setFromDate(e.target.value);
                  }}
                  className="border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-mono-num"
                />
                <label className="font-bold text-slate-600">إلى:</label>
                <input
                  type="date"
                  value={toDate === '2099-12-31' ? today : toDate}
                  onChange={(e) => {
                    setPeriodPreset('custom');
                    if (e.target.value) setToDate(e.target.value);
                  }}
                  className="border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-mono-num"
                />
              </div>
            </div>

            {/* Smart Activity Detection Banner */}
            {activityHint && activityHint.suggestedActivity !== profile.activityType && (
              <div className="bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-sky-900">
                  <Sparkles className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>
                    <strong>اقتراح ذكي حسب أصنافك:</strong> {activityHint.reason} (النشاط المقترح:{' '}
                    <strong>{ACTIVITY_DEFINITIONS[activityHint.suggestedActivity].label}</strong>)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleActivityChange(activityHint.suggestedActivity)}
                  className="bg-sky-600 hover:bg-sky-700 text-white rounded-lg px-3 py-1 text-xs font-bold cursor-pointer shrink-0"
                >
                  تطبيق النشاط المقترح
                </button>
              </div>
            )}

            {/* Activity, Entity, Regime Selectors */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  طبيعة النشاط الفعلي
                </label>
                <select
                  value={profile.activityType}
                  onChange={(e) => handleActivityChange(e.target.value as EgyptianActivityType)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 bg-white focus:outline-none focus:border-emerald-500"
                >
                  {Object.values(ACTIVITY_DEFINITIONS).map((def) => (
                    <option key={def.id} value={def.id}>
                      {def.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">{activeDef.shortDesc}</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  الكيان القانوني للمنشأة
                </label>
                <select
                  value={profile.legalEntity}
                  onChange={(e) =>
                    updateProfile({ legalEntity: e.target.value as EgyptianLegalEntity })
                  }
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 bg-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="individual">منشأة فردية / شخص طبيعي (شرائح تصاعدية)</option>
                  <option value="corporate">شركة أموال / شخص اعتباري (22.5% ثابتة)</option>
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  يحدد طريقة احتساب ضريبة الدخل في النظام العادي (قانون 7/2024 أو 22.5%).
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  النظام الضريبي المطبق (ضريبة الدخل)
                </label>
                <select
                  value={profile.taxRegime}
                  onChange={(e) => updateProfile({ taxRegime: e.target.value as EgyptianTaxRegime })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 bg-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="law6_2025">النظام المبسط — قانون التيسيرات 6 لسنة 2025 (حتى 20 مليون)</option>
                  <option value="standard">النظام العادي — صافي الربح (قانون 91/2005 و7/2024)</option>
                  <option value="law152_2020">قانون تنمية المشروعات 152 لسنة 2020 (حتى 10 ملايين)</option>
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  يمكنك مقارنة الأنظمة الثلاثة في الجدول أدناه لاختيار الأقل عبئاً قانونياً.
                </p>
              </div>
            </div>

            {/* VAT & Withholding Fine-Tuning Row */}
            <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-3 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs">
              <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profile.vatRegistered}
                  onChange={(e) => updateProfile({ vatRegistered: e.target.checked })}
                  className="w-4 h-4 accent-[#12A154]"
                />
                <span>مسجل في ضريبة القيمة المضافة</span>
              </label>

              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profile.pricesIncludeVat}
                  onChange={(e) => updateProfile({ pricesIncludeVat: e.target.checked })}
                  className="w-4 h-4 accent-[#12A154]"
                />
                <span>أسعار الفواتير شاملة الضريبة</span>
              </label>

              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profile.isWithholdingObligated}
                  onChange={(e) => updateProfile({ isWithholdingObligated: e.target.checked })}
                  className="w-4 h-4 accent-[#12A154]"
                />
                <span>تطبيق خصم تحت حساب الضريبة (نموذج 41)</span>
              </label>

              {profile.activityType === 'services_consulting' && (
                <label className="flex items-center gap-2 font-bold text-indigo-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={profile.serviceTableTaxMode}
                    onChange={(e) => updateProfile({ serviceTableTaxMode: e.target.checked })}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span>خدمات مهنية واستشارية (ضريبة جدول 10% بدلاً من 14%)</span>
                </label>
              )}

              {(activeDef.vatType === 'mixed' || activeDef.vatType === 'exempt') && (
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-700">نسبة المبيعات الخاضعة للقيمة المضافة:</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={profile.taxableSalesPercent}
                    onChange={(e) =>
                      updateProfile({
                        taxableSalesPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-16 border border-slate-300 rounded-lg px-2 py-1 text-center font-mono-num bg-white"
                    dir="ltr"
                  />
                  <span className="font-bold text-slate-600">%</span>
                </div>
              )}
            </div>
          </section>

          {/* VAT Registration Warning Banner (if mandatory by law but checkbox unchecked) */}
          {result.vatMandatoryByLaw && !profile.vatRegistered && (
            <div className="bg-amber-50 border border-amber-300 rounded-2xl px-4 py-3 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="flex-1 text-xs text-amber-950 leading-relaxed">
                <strong className="block text-sm mb-0.5">تنبيه التسجيل الإلزامي في ضريبة القيمة المضافة</strong>
                <span>{result.vatObligationReason}</span>
              </div>
              <button
                type="button"
                onClick={() => updateProfile({ vatRegistered: true })}
                className="no-print bg-amber-600 hover:bg-amber-700 text-white rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer shrink-0"
              >
                تفعيل احتساب القيمة المضافة
              </button>
            </div>
          )}

          {/* 2. TOP KPI SUMMARY CARDS */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <KpiCard
              title="إجمالي الضرائب المستحقة (للفترة)"
              amount={result.totalBusinessTaxDuePeriod}
              accent="border-emerald-300 bg-emerald-50/70"
              amountColor="text-[#0c6b39]"
              subtext={
                result.annualizationFactor !== 1
                  ? `ضريبة الدخل محسوبة بنسبة الفترة (${result.periodDays} يوم)`
                  : 'ضريبة الدخل + صافي القيمة المضافة'
              }
            />
            <KpiCard
              title="ضريبة الدخل المستحقة (للفترة)"
              amount={result.selectedPeriodIncomeTax}
              accent="border-sky-300 bg-sky-50/70"
              amountColor="text-sky-900"
              subtext={`المعادل السنوي: ${formatMoney(result.selectedAnnualIncomeTax)} ج.م`}
            />
            <KpiCard
              title="صافي ضريبة القيمة المضافة"
              amount={profile.vatRegistered ? result.netVatPayable : 0}
              accent={
                profile.vatRegistered && result.netVatPayable < 0
                  ? 'border-teal-300 bg-teal-50/70'
                  : 'border-amber-300 bg-amber-50/70'
              }
              amountColor={
                profile.vatRegistered && result.netVatPayable < 0 ? 'text-teal-800' : 'text-amber-900'
              }
              subtext={
                !profile.vatRegistered
                  ? result.effectiveVatRate === 0
                    ? 'نشاط معفى'
                    : `غير مفعّل (المبيعات آخر 12 شهراً: ${formatMoney(result.trailing12MonthsSales)} جم)`
                  : result.netVatPayable < 0
                    ? 'رصيد دائن (فائض ضريبي مرحل للفترات التالية)'
                    : `سعر الضريبة: ${result.effectiveVatRate}%`
              }
            />
            <KpiCard
              title="الخصم تحت حساب الضريبة (نموذج 41)"
              amount={result.whtPayableAmount}
              accent="border-purple-300 bg-purple-50/70"
              amountColor="text-purple-900"
              subtext={
                profile.taxRegime === 'law6_2025'
                  ? 'معفى من نظام الخصم بموجب قانون 6 لسنة 2025'
                  : profile.isWithholdingObligated
                    ? `${result.whtEligibleTransactionsCount} معاملة > 300 جم بنسبة ${result.whtRate}%`
                    : 'غير مطبّق (تُورّد للمصلحة ربع سنوياً عند الإلزام)'
              }
            />
          </section>

          {/* 3. ACCOUNTING P&L BASE + VAT BREAKDOWN */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Income Statement / Tax Base */}
            <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-[#12A154]" />
                  <h2 className="text-sm font-extrabold text-slate-900">
                    قائمة الدخل ووعاء الضريبة من واقع فواتير الفترة
                  </h2>
                </div>
                <span className="text-[11px] font-bold text-slate-500 font-mono-num">
                  {result.periodDays} يوم
                </span>
              </div>

              <div className="divide-y divide-slate-100 text-xs">
                <MetricRow label="إجمالي فواتير المبيعات" value={result.grossSales} />
                <MetricRow label="(-) مرتجعات المبيعات" value={-result.saleReturns} isNegative />
                <MetricRow
                  label="صافي المبيعات الخاضعة للاحتساب (بعد استبعاد القيمة المضافة)"
                  value={result.netSales}
                  bold
                />
                <MetricRow label="(-) تكلفة البضاعة المباعة" value={-result.salesCost} isNegative />
                <MetricRow label="مجمل الربح التجاري" value={result.grossProfit} bold />
                <MetricRow label="(+) إيرادات أخرى (من الخزينة)" value={result.otherRevenues} />
                <MetricRow label="(-) المصروفات التشغيلية المعتمدة" value={-result.operatingExpenses} isNegative />
                <MetricRow
                  label="صافي الربح المحاسبي / الوعاء الضريبي للفترة"
                  value={result.accountingNetProfit}
                  highlight
                />
                {result.annualizationFactor !== 1 && (
                  <>
                    <MetricRow
                      label="حجم الأعمال السنوي المقدر (Turnover Annualized)"
                      value={result.annualizedTurnover}
                      muted
                    />
                    <MetricRow
                      label="صافي الربح السنوي المقدر"
                      value={result.annualizedNetProfit}
                      muted
                    />
                  </>
                )}
              </div>
            </section>

            {/* VAT Calculation Breakdown */}
            <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col justify-between">
              <div>
                <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-amber-600" />
                    <h2 className="text-sm font-extrabold text-slate-900">
                      حساب ضريبة القيمة المضافة (قانون 67 لسنة 2016)
                    </h2>
                  </div>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono-num">
                    {result.effectiveVatRate}% {activeDef.vatType === 'table' || (profile.activityType === 'services_consulting' && profile.serviceTableTaxMode) ? 'ضريبة جدول' : 'فئة عامة'}
                  </span>
                </div>

                <div className="divide-y divide-slate-100 text-xs">
                  <MetricRow label="مبيعات آخر 12 شهراً (لقياس حد التسجيل 500,000 جم)" value={result.trailing12MonthsSales} />
                  <MetricRow label="وعاء المبيعات الخاضعة للقيمة المضافة" value={result.taxableSalesBase} />
                  <MetricRow label={`(+) ضريبة المبيعات المحصلة (${result.effectiveVatRate}%)`} value={result.outputVat} />
                  <MetricRow
                    label="(-) ضريبة المشتريات القابلة للخصم (المدخلات)"
                    value={-result.deductibleInputVat}
                    isNegative
                  />
                  <MetricRow
                    label={
                      result.netVatPayable >= 0
                        ? 'صافي ضريبة القيمة المضافة المستحقة للتوريد'
                        : 'رصيد دائن (فائض ضريبي مرحل)'
                    }
                    value={result.netVatPayable}
                    highlight
                  />
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-700 flex items-start gap-2">
                <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <span>{result.vatObligationReason}</span>
              </div>
            </section>
          </div>

          {/* 4. REGIME COMPARISON ADVISOR (Standard vs Law 6/2025 vs Law 152/2020) */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#0B3C5D]" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  مقارنة الأنظمة الضريبية المتاحة قانونياً لنشاطك (أيهما أقل تكلفة؟)
                </h2>
              </div>
              <span className="text-[11px] text-slate-500">
                بناءً على حجم الأعمال السنوي المقدر ({formatMoney(result.annualizedTurnover)} جم) وصافي الربح ({formatMoney(result.annualizedNetProfit)} جم)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-100/80 text-slate-700 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3">النظام الضريبي</th>
                    <th className="p-3">الأهلية</th>
                    <th className="p-3">العبء السنوي المقدر</th>
                    <th className="p-3">نصيب الفترة</th>
                    <th className="p-3">النسبة من المبيعات</th>
                    <th className="p-3">التفصيل القانوني</th>
                    <th className="p-3 no-print text-center">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {result.comparison.map((row) => {
                    const isSelected = row.regime === profile.taxRegime;
                    return (
                      <tr
                        key={row.regime}
                        className={
                          isSelected
                            ? 'bg-emerald-50/60 font-semibold'
                            : row.isLowest
                              ? 'bg-sky-50/40'
                              : ''
                        }
                      >
                        <td className="p-3 font-bold text-slate-900">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{row.title}</span>
                            {row.isLowest && (
                              <span className="bg-emerald-600 text-white text-[10px] px-2 py-0.5 rounded-md">
                                الأوفر قانونياً
                              </span>
                            )}
                            {isSelected && (
                              <span className="bg-slate-800 text-white text-[10px] px-2 py-0.5 rounded-md">
                                مطبّق حالياً
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3">
                          {row.eligible ? (
                            <span className="text-emerald-700 font-bold flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              مؤهل
                            </span>
                          ) : (
                            <span className="text-rose-600 font-bold">غير مؤهل</span>
                          )}
                        </td>
                        <td className="p-3 font-mono-num font-bold text-slate-900">
                          {row.eligible ? `${formatMoney(row.annualTax)} ج.م` : '—'}
                        </td>
                        <td className="p-3 font-mono-num text-slate-800">
                          {row.eligible ? `${formatMoney(row.periodTax)} ج.م` : '—'}
                        </td>
                        <td className="p-3 font-mono-num text-slate-700">
                          {row.eligible ? `${row.effectiveOnSalesPct}%` : '—'}
                        </td>
                        <td className="p-3 text-slate-600">{row.note}</td>
                        <td className="p-3 no-print text-center">
                          {row.eligible && !isSelected && (
                            <button
                              type="button"
                              onClick={() => updateProfile({ taxRegime: row.regime })}
                              className="bg-white hover:bg-emerald-600 hover:text-white border border-slate-300 text-slate-800 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              اعتماد
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* 5. PROGRESSIVE BRACKETS TABLE (When Individual Law 7/2024 is relevant) */}
          {profile.legalEntity === 'individual' && result.individualBrackets.length > 0 && (
            <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-slate-900">
                  تفصيل شرائح ضريبة الدخل للأفراد (تعديلات قانون 7 لسنة 2024 على الوعاء السنوي المقدر)
                </h2>
                <span className="text-[11px] font-semibold text-slate-600">
                  {result.individualBrackets.length > 0
                    ? `إجمالي ضريبة الشرائح السنوية: ${formatMoney(
                        result.individualBrackets.reduce((s, b) => s + b.taxAmount, 0)
                      )} ج.م`
                    : ''}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className="bg-slate-100/80 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-2.5">الشريحة</th>
                      <th className="p-2.5">النسبة</th>
                      <th className="p-2.5">الجزء الخاضع من صافي الربح</th>
                      <th className="p-2.5">الضريبة المستحقة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.individualBrackets.map((b) => (
                      <tr key={b.label}>
                        <td className="p-2.5 font-semibold text-slate-800">{b.label}</td>
                        <td className="p-2.5 font-mono-num font-bold text-sky-800">{b.rate}%</td>
                        <td className="p-2.5 font-mono-num">{formatMoney(b.taxableSlice)} ج.م</td>
                        <td className="p-2.5 font-mono-num font-bold text-emerald-800">
                          {formatMoney(b.taxAmount)} ج.م
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 6. ACTIVITY-SPECIFIC COMPLIANCE NOTES & DEADLINES */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-3">
            <h2 className="text-sm font-extrabold text-slate-900">
              أحكام ومواعيد الالتزام الضريبي الخاصة بنشاط «{activeDef.label}»
            </h2>
            <ul className="space-y-1.5 text-xs text-slate-700 list-disc pr-5">
              {activeDef.complianceNotes.map((note, idx) => (
                <li key={idx} className="leading-relaxed">
                  {note}
                </li>
              ))}
              <li className="leading-relaxed">
                <strong>المواعيد القانونية:</strong> إقرار ضريبة القيمة المضافة يُقدم شهرياً (خلال الشهر التالي)، ونموذج 41 (الخصم والتحصيل) ربع سنوياً (نهاية يناير وأبريل ويوليو وأكتوبر)، وإقرار ضريبة الدخل السنوي حتى 31 مارس للأفراد و30 أبريل للشركات.
              </li>
            </ul>
            <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
              تنبيه مهني: هذه الأرقام تقدير محاسبي آلي مستند إلى القواعد العامة لقوانين الضرائب المصرية (91 لسنة 2005، 67 لسنة 2016، 152 لسنة 2020، 7 لسنة 2024، 6 لسنة 2025) والبيانات المسجلة في البرنامج، ويُراجع النهائي مع المحاسب القانوني قبل تقديم الإقرار الرسمي على منظومة الضرائب الإلكترونية.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  title,
  amount,
  accent,
  amountColor,
  subtext,
}: {
  title: string;
  amount: number;
  accent: string;
  amountColor: string;
  subtext: string;
}) {
  return (
    <div className={`rounded-2xl border p-4 shadow-2xs flex flex-col justify-between gap-2 ${accent}`}>
      <div className="text-xs font-bold text-slate-700">{title}</div>
      <div className={`text-2xl font-extrabold font-mono-num ${amountColor}`}>
        {formatMoney(Math.abs(amount))} <span className="text-xs font-bold">ج.م</span>
        {amount < 0 && <span className="text-xs font-bold mr-1">(دائن)</span>}
      </div>
      <div className="text-[11px] text-slate-600 leading-snug">{subtext}</div>
    </div>
  );
}

function MetricRow({
  label,
  value,
  bold,
  highlight,
  isNegative,
  muted,
}: {
  label: string;
  value: number;
  bold?: boolean;
  highlight?: boolean;
  isNegative?: boolean;
  muted?: boolean;
}) {
  return (
    <div
      className={`px-4 py-2.5 flex items-center justify-between gap-3 ${
        highlight
          ? 'bg-emerald-50/80 font-extrabold text-emerald-950'
          : muted
            ? 'bg-slate-50/70 text-slate-600'
            : bold
              ? 'font-bold text-slate-900 bg-slate-50/40'
              : 'text-slate-700'
      }`}
    >
      <span>{label}</span>
      <span
        className={`font-mono-num shrink-0 ${
          isNegative && value < 0 ? 'text-rose-700' : highlight ? 'text-[#0c6b39]' : ''
        }`}
      >
        {formatMoney(value)} ج.م
      </span>
    </div>
  );
}
