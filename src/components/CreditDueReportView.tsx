import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  Check,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  HandCoins,
  Power,
  Printer,
  Search,
  Users,
  X,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import {
  exportTableToExcel,
  formatDisplayDate,
  formatMoneyFixed,
} from '../utils/formatters';
import { triggerReliablePrint } from '../utils/printHelper';
import {
  AgingBucketSummary,
  CreditAccountSummary,
  DueObligationItem,
  DueStatus,
  ObligationSource,
  computeCreditReport,
  getDueStatusLabel,
} from '../utils/creditReportUtils';

interface Props {
  tabId: string;
}

type CreditViewTab = 'accounts' | 'schedule' | 'aging' | 'movements';
type DirectionFilter = 'all' | 'receivable' | 'payable';
type StatusFilter = 'all' | DueStatus;
type SourceFilter = 'all' | ObligationSource;

function getDueStatusClass(status: DueStatus): string {
  switch (status) {
    case 'overdue':
      return 'text-rose-700 font-bold';
    case 'due_today':
      return 'text-amber-700 font-bold';
    case 'due_soon':
      return 'text-sky-700 font-semibold';
    case 'upcoming':
      return 'text-emerald-700 font-semibold';
    case 'no_due_date':
      return 'text-slate-500';
  }
}

export function CreditDueReportView({ tabId }: Props) {
  const {
    db,
    currentUser,
    closeTab,
    openTab,
    updateInvoiceDueDate,
    showToast,
  } = useSahl();

  const today = new Date().toISOString().slice(0, 10);

  const [activeSubTab, setActiveSubTab] = useState<CreditViewTab>('accounts');
  const [asOfDate, setAsOfDate] = useState(today);
  const [dueSoonDays, setDueSoonDays] = useState<number>(7);
  const [searchQuery, setSearchQuery] = useState('');
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('all');
  const [accountTypeFilter, setAccountTypeFilter] = useState<string>('all');
  const [onlyOverdueAccounts, setOnlyOverdueAccounts] = useState(false);
  const [includeBalancedAccounts, setIncludeBalancedAccounts] = useState(false);

  // Schedule filters
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');

  // Movements filters
  const [mvFromDate, setMvFromDate] = useState('2000-01-01');
  const [mvToDate, setMvToDate] = useState('2099-12-31');
  const [mvAccountId, setMvAccountId] = useState('');

  // Selected person drawer & aging drill-down
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [selectedBucketKey, setSelectedBucketKey] = useState<AgingBucketSummary['key'] | null>(null);

  // Inline due date editing on invoices
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [editingDueDateValue, setEditingDueDateValue] = useState<string>('');
  const [savingDueDate, setSavingDueDate] = useState(false);

  const report = useMemo(() => {
    if (!db) return null;
    return computeCreditReport(db, { asOfDate, dueSoonDays });
  }, [db, asOfDate, dueSoonDays]);

  const filteredAccounts = useMemo(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    return report.accounts.filter((item) => {
      const hasOpen = item.totalReceivable > 0.005 || item.regularPayable > 0.005;
      if (!includeBalancedAccounts && !hasOpen) return false;
      if (directionFilter === 'receivable' && item.totalReceivable <= 0.005) return false;
      if (directionFilter === 'payable' && item.regularPayable <= 0.005) return false;
      if (accountTypeFilter !== 'all' && item.account.type !== accountTypeFilter) return false;
      if (onlyOverdueAccounts && item.overdueAmount <= 0.005) return false;
      if (q) {
        const hit =
          item.account.name.toLowerCase().includes(q) ||
          item.account.code.toLowerCase().includes(q) ||
          item.account.mobile.toLowerCase().includes(q) ||
          String(item.account.accountNumber).includes(q) ||
          (item.account.category || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [
    report,
    searchQuery,
    directionFilter,
    accountTypeFilter,
    onlyOverdueAccounts,
    includeBalancedAccounts,
  ]);

  const filteredObligations = useMemo(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    return report.obligations.filter((ob) => {
      if (directionFilter !== 'all' && ob.direction !== directionFilter) return false;
      if (statusFilter !== 'all' && ob.dueStatus !== statusFilter) return false;
      if (sourceFilter !== 'all' && ob.source !== sourceFilter) return false;
      if (q) {
        const hit =
          ob.accountName.toLowerCase().includes(q) ||
          ob.accountMobile.toLowerCase().includes(q) ||
          ob.sourceLabel.toLowerCase().includes(q) ||
          ob.notes.toLowerCase().includes(q) ||
          String(ob.accountNumber).includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [report, searchQuery, directionFilter, statusFilter, sourceFilter]);

  const filteredMovements = useMemo(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    return report.movements.filter((mv) => {
      if (mv.date < mvFromDate || mv.date > mvToDate) return false;
      if (directionFilter !== 'all' && mv.direction !== directionFilter) return false;
      if (mvAccountId && mv.accountId !== mvAccountId) return false;
      if (q) {
        const hit =
          mv.accountName.toLowerCase().includes(q) ||
          mv.kindLabel.toLowerCase().includes(q) ||
          mv.reference.toLowerCase().includes(q) ||
          mv.notes.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [report, searchQuery, directionFilter, mvFromDate, mvToDate, mvAccountId]);

  const selectedAccountSummary: CreditAccountSummary | null = useMemo(() => {
    if (!report || !selectedAccountId) return null;
    return report.accounts.find((a) => a.account.id === selectedAccountId) || null;
  }, [report, selectedAccountId]);

  const bucketObligations = useMemo(() => {
    if (!report || !selectedBucketKey) return [];
    return report.obligations.filter((ob) => {
      if (ob.daysDiff === null) return selectedBucketKey === 'no_due_date';
      if (ob.daysDiff < -90) return selectedBucketKey === 'overdue_90_plus';
      if (ob.daysDiff <= -61) return selectedBucketKey === 'overdue_61_90';
      if (ob.daysDiff <= -31) return selectedBucketKey === 'overdue_31_60';
      if (ob.daysDiff < 0) return selectedBucketKey === 'overdue_1_30';
      if (ob.daysDiff === 0) return selectedBucketKey === 'due_today';
      if (ob.daysDiff <= 7) return selectedBucketKey === 'upcoming_1_7';
      if (ob.daysDiff <= 30) return selectedBucketKey === 'upcoming_8_30';
      return selectedBucketKey === 'upcoming_31_plus';
    });
  }, [report, selectedBucketKey]);

  if (!db || !currentUser || !report) return null;

  const perms = currentUser.permissions;
  const canEditDueDate =
    perms.invoices.canSell || perms.invoices.canBuy || perms.general.manageProgram;

  const handleOpenVoucherForObligation = (
    accountId: string,
    direction: 'receivable' | 'payable',
    amount: number
  ) => {
    if (direction === 'receivable') {
      if (!perms.treasury.canReceive) {
        showToast('ليس لديك صلاحية تسجيل سند قبض', 'error');
        return;
      }
      openTab('treasury_voucher', 'قبض | تحصيل آجل', {
        voucherType: 'receipt',
        prefillAccountId: accountId,
        prefillAmount: Number(amount.toFixed(2)),
      });
    } else {
      if (!perms.treasury.canPay) {
        showToast('ليس لديك صلاحية تسجيل سند صرف', 'error');
        return;
      }
      openTab('treasury_voucher', 'صرف | سداد آجل', {
        voucherType: 'payment',
        prefillAccountId: accountId,
        prefillAmount: Number(amount.toFixed(2)),
      });
    }
  };

  const handleOpenStatement = (accountId: string, accountName: string) => {
    if (!perms.accounts.canViewStatement) {
      showToast('ليس لديك صلاحية عرض كشف الحساب', 'error');
      return;
    }
    openTab('account_statement', `كشف حساب: ${accountName}`, { accountId });
  };

  const handleOpenObligationSource = (ob: DueObligationItem) => {
    if (ob.source === 'invoice' && ob.invoiceId && ob.invoiceType) {
      openTab('invoice', `فاتورة #${ob.invoiceNumber}`, {
        invoiceType: ob.invoiceType,
        invoiceId: ob.invoiceId,
      });
    } else if (ob.source === 'installment') {
      openTab('installments', 'تقسيط', undefined, true);
    } else {
      handleOpenStatement(ob.accountId, ob.accountName);
    }
  };

  const handleStartEditDueDate = (ob: DueObligationItem) => {
    if (!ob.invoiceId) return;
    setEditingInvoiceId(ob.invoiceId);
    setEditingDueDateValue(ob.dueDate || asOfDate);
  };

  const handleSaveDueDate = async () => {
    if (!editingInvoiceId) return;
    setSavingDueDate(true);
    try {
      await updateInvoiceDueDate(editingInvoiceId, editingDueDateValue.trim());
      setEditingInvoiceId(null);
    } finally {
      setSavingDueDate(false);
    }
  };

  const handleExportExcel = () => {
    if (activeSubTab === 'accounts') {
      const headers = [
        'م',
        'رقم الحساب',
        'اسم الحساب',
        'طبيعة الحساب',
        'الهاتف',
        'عليه (فواتير وأرصدة)',
        'أقساط متبقية',
        'إجمالي المستحق عليه',
        'له (مستحق له)',
        'المبلغ المتأخر',
        'أقرب موعد استحقاق',
        'أقصى أيام تأخير',
      ];
      const rows = filteredAccounts.map((a, idx) => [
        idx + 1,
        a.account.accountNumber,
        a.account.name,
        a.account.type,
        a.account.mobile || '-',
        a.regularReceivable,
        a.installmentsRemaining,
        a.totalReceivable,
        a.regularPayable,
        a.overdueAmount,
        a.nextDueDate ? formatDisplayDate(a.nextDueDate) : '-',
        a.oldestOverdueDays,
      ]);
      exportTableToExcel(`تقرير_الأشخاص_الآجل_${asOfDate}`, headers, rows);
      return;
    }

    if (activeSubTab === 'schedule') {
      const headers = [
        'م',
        'المستند / المصدر',
        'الشخص / الحساب',
        'النوع',
        'تاريخ المستند',
        'موعد الاستحقاق',
        'الحالة',
        'المبلغ الأصلي',
        'المسدد',
        'المتبقي',
        'ملاحظات',
      ];
      const rows = filteredObligations.map((ob, idx) => [
        idx + 1,
        ob.sourceLabel,
        ob.accountName,
        ob.direction === 'receivable' ? 'مستحق لنا (عليه)' : 'مستحق علينا (له)',
        formatDisplayDate(ob.documentDate),
        ob.dueDate ? formatDisplayDate(ob.dueDate) : 'غير محدد',
        getDueStatusLabel(ob.dueStatus, ob.daysDiff),
        ob.originalAmount,
        ob.paidAmount,
        ob.remainingAmount,
        ob.notes || '-',
      ]);
      exportTableToExcel(`مواعيد_استحقاق_الآجل_${asOfDate}`, headers, rows);
      return;
    }

    if (activeSubTab === 'aging') {
      const headers = [
        'فئة العمر',
        'عدد بنود التحصيل',
        'مستحق لنا (عليه)',
        'عدد بنود السداد',
        'مستحق علينا (له)',
      ];
      const rows = report.agingBuckets.map((b) => [
        b.label,
        b.receivableCount,
        b.receivableAmount,
        b.payableCount,
        b.payableAmount,
      ]);
      exportTableToExcel(`تحليل_أعمار_الديون_${asOfDate}`, headers, rows);
      return;
    }

    const headers = [
      'التاريخ',
      'الحركة',
      'المرجع',
      'الشخص / الحساب',
      'الجهة / الخزينة',
      'موعد الاستحقاق',
      'مدين / إضافة آجل',
      'دائن / تحصيل وسداد',
      'ملاحظات',
    ];
    const rows = filteredMovements.map((m) => [
      formatDisplayDate(m.date),
      m.kindLabel,
      m.reference,
      m.accountName,
      m.safeOrWarehouse,
      m.dueDate ? formatDisplayDate(m.dueDate) : '-',
      m.debitImpact,
      m.creditImpact,
      m.notes || '-',
    ]);
    exportTableToExcel(`سجل_حركات_الآجل_${asOfDate}`, headers, rows);
  };

  const accountTypes = Array.from(new Set(db.accounts.map((a) => a.type)));
  const maxAgingAmount = Math.max(
    1,
    ...report.agingBuckets.map((b) => Math.max(b.receivableAmount, b.payableAmount))
  );

  const filteredScheduleReceivableSum = filteredObligations
    .filter((o) => o.direction === 'receivable')
    .reduce((s, o) => s + o.remainingAmount, 0);
  const filteredSchedulePayableSum = filteredObligations
    .filter((o) => o.direction === 'payable')
    .reduce((s, o) => s + o.remainingAmount, 0);

  return (
    <div className="flex-1 bg-[#F8FAFC] flex flex-col overflow-hidden">
      {/* Top Action Header */}
      <div className="no-print bg-white border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#12A154] shrink-0">
            <CalendarClock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
              تقرير الآجل ومواعيد الاستحقاق التفصيلي
            </h1>
            <p className="text-xs text-slate-500 truncate">
              جميع الأشخاص ذوي الأرصدة الآجلة، مواعيد الاستحقاق، الأقساط، تحليل أعمار الديون، وحركات السداد
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs">
            <span className="font-bold text-slate-600 whitespace-nowrap">بتاريخ:</span>
            <input
              type="date"
              value={asOfDate}
              onChange={(e) => setAsOfDate(e.target.value || today)}
              className="bg-transparent font-mono-num font-bold text-slate-800 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs">
            <span className="font-bold text-slate-600 whitespace-nowrap">استحقاق قريب:</span>
            <select
              value={dueSoonDays}
              onChange={(e) => setDueSoonDays(Number(e.target.value))}
              className="bg-transparent font-bold text-slate-800 focus:outline-none cursor-pointer"
            >
              <option value={3}>3 أيام</option>
              <option value={7}>7 أيام</option>
              <option value={14}>14 يوم</option>
              <option value={30}>30 يوم</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>تصدير Excel</span>
          </button>

          <button
            type="button"
            onClick={() =>
              triggerReliablePrint({
                title: 'تقرير الآجل ومواعيد الاستحقاق',
                filename: `credit-due-report-${asOfDate}.html`,
                showToast,
              })
            }
            className="bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-lg px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة</span>
          </button>

          <button
            type="button"
            onClick={() => closeTab(tabId)}
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 rounded-lg px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Power className="w-3.5 h-3.5 text-rose-600" />
            <span>إغلاق</span>
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {/* Print Header */}
        <div className="hidden print:block border-b-2 border-slate-800 pb-2 mb-3 text-right">
          <div className="text-lg font-extrabold text-slate-900">
            {db.settings.projectName} — تقرير الآجل ومواعيد الاستحقاق التفصيلي
          </div>
          <div className="text-xs text-slate-600 font-mono-num">
            تاريخ التقييم: {formatDisplayDate(asOfDate)}
          </div>
        </div>

        {/* 4 Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
              <span>إجمالي المستحق لنا (عليه)</span>
              <ArrowDownLeft className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 font-mono-num tabular-nums mt-1">
              {formatMoneyFixed(report.totals.totalReceivable)}
            </div>
            <div className="text-[11px] text-slate-600 font-mono-num mt-1">
              {report.totals.accountsWithReceivable} شخص · فواتير وأرصدة:{' '}
              {formatMoneyFixed(report.totals.totalRegularReceivable)} · أقساط:{' '}
              {formatMoneyFixed(report.totals.totalInstallmentsRemaining)}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
              <span>متأخر السداد ويستحق الآن</span>
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            </div>
            <div className="text-2xl font-extrabold text-rose-700 font-mono-num tabular-nums mt-1">
              {formatMoneyFixed(
                report.totals.overdueReceivable + report.totals.dueTodayReceivable
              )}
            </div>
            <div className="text-[11px] text-slate-600 font-mono-num mt-1">
              متأخر: {formatMoneyFixed(report.totals.overdueReceivable)} · اليوم:{' '}
              {formatMoneyFixed(report.totals.dueTodayReceivable)} · قريب:{' '}
              {formatMoneyFixed(report.totals.dueSoonReceivable)}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
              <span>إجمالي المستحق علينا للغير (له)</span>
              <ArrowUpRight className="w-4 h-4 text-amber-600 shrink-0" />
            </div>
            <div className="text-2xl font-extrabold text-amber-800 font-mono-num tabular-nums mt-1">
              {formatMoneyFixed(report.totals.totalPayable)}
            </div>
            <div className="text-[11px] text-slate-600 font-mono-num mt-1">
              {report.totals.accountsWithPayable} مورد / حساب · متأخر علينا:{' '}
              {formatMoneyFixed(report.totals.overduePayable)}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
              <span>صافي مركز الآجل</span>
              <Users className="w-4 h-4 text-sky-600 shrink-0" />
            </div>
            <div
              className={`text-2xl font-extrabold font-mono-num tabular-nums mt-1 ${
                report.totals.netCreditPosition >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {formatMoneyFixed(Math.abs(report.totals.netCreditPosition))}
              <span className="text-xs font-bold mr-1.5">
                ({report.totals.netCreditPosition >= 0 ? 'صافي لنا' : 'صافي علينا'})
              </span>
            </div>
            <div className="text-[11px] text-slate-600 font-mono-num mt-1">
              مستحقات بدون موعد محدد: {formatMoneyFixed(report.totals.noDueDateReceivable)}
            </div>
          </div>
        </div>

        {/* Sub-Tabs Navigation + Search/Filter Strip */}
        <div className="no-print bg-white border border-slate-200 rounded-xl p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    id: 'accounts',
                    label: `الأشخاص ذوي الآجل (${filteredAccounts.length})`,
                  },
                  {
                    id: 'schedule',
                    label: `جدول مواعيد الاستحقاق التفصيلي (${filteredObligations.length})`,
                  },
                  {
                    id: 'aging',
                    label: 'تحليل أعمار الديون',
                  },
                  {
                    id: 'movements',
                    label: `سجل حركات وسدادات الآجل (${filteredMovements.length})`,
                  },
                ] as Array<{ id: CreditViewTab; label: string }>
              ).map((t) => {
                const active = activeSubTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveSubTab(t.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#0B3C5D] text-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث باسم الشخص، الكود، الهاتف، الفاتورة..."
                className="w-full border border-slate-300 rounded-lg pr-8 pl-7 py-1.5 text-xs bg-white focus:outline-none focus:border-emerald-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Contextual Filters Row */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-slate-600">الاتجاه:</span>
              <select
                value={directionFilter}
                onChange={(e) => setDirectionFilter(e.target.value as DirectionFilter)}
                className="border border-slate-300 rounded-lg px-2.5 py-1 bg-white font-semibold"
              >
                <option value="all">الكل (لنا وعلينا)</option>
                <option value="receivable">مستحق لنا (عليه)</option>
                <option value="payable">مستحق علينا للغير (له)</option>
              </select>
            </div>

            {activeSubTab === 'accounts' && (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-600">نوع الحساب:</span>
                  <select
                    value={accountTypeFilter}
                    onChange={(e) => setAccountTypeFilter(e.target.value)}
                    className="border border-slate-300 rounded-lg px-2.5 py-1 bg-white font-semibold"
                  >
                    <option value="all">الكل</option>
                    {accountTypes.map((tp) => (
                      <option key={tp} value={tp}>
                        {tp}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200">
                  <input
                    type="checkbox"
                    checked={onlyOverdueAccounts}
                    onChange={(e) => setOnlyOverdueAccounts(e.target.checked)}
                    className="accent-rose-600"
                  />
                  <span>المتأخرين عن السداد فقط</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200">
                  <input
                    type="checkbox"
                    checked={includeBalancedAccounts}
                    onChange={(e) => setIncludeBalancedAccounts(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  <span>إظهار المسددين بالكامل (رصيد 0)</span>
                </label>
              </>
            )}

            {activeSubTab === 'schedule' && (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-600">حالة الاستحقاق:</span>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                    className="border border-slate-300 rounded-lg px-2.5 py-1 bg-white font-semibold"
                  >
                    <option value="all">كل الحالات</option>
                    <option value="overdue">متأخر</option>
                    <option value="due_today">يستحق اليوم</option>
                    <option value="due_soon">خلال {dueSoonDays} أيام</option>
                    <option value="upcoming">قادم</option>
                    <option value="no_due_date">بدون موعد محدد</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-600">المصدر:</span>
                  <select
                    value={sourceFilter}
                    onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
                    className="border border-slate-300 rounded-lg px-2.5 py-1 bg-white font-semibold"
                  >
                    <option value="all">الكل</option>
                    <option value="invoice">فواتير آجلة</option>
                    <option value="installment">أقساط</option>
                    <option value="opening">أرصدة افتتاحية</option>
                    <option value="adjustment">تسويات أخرى</option>
                  </select>
                </div>
              </>
            )}

            {activeSubTab === 'movements' && (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-600">من:</span>
                  <input
                    type="date"
                    value={mvFromDate}
                    onChange={(e) => setMvFromDate(e.target.value || '2000-01-01')}
                    className="border border-slate-300 rounded-lg px-2 py-1 bg-white font-mono-num"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-600">إلى:</span>
                  <input
                    type="date"
                    value={mvToDate}
                    onChange={(e) => setMvToDate(e.target.value || '2099-12-31')}
                    className="border border-slate-300 rounded-lg px-2 py-1 bg-white font-mono-num"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-600">الحساب:</span>
                  <select
                    value={mvAccountId}
                    onChange={(e) => setMvAccountId(e.target.value)}
                    className="border border-slate-300 rounded-lg px-2.5 py-1 bg-white font-semibold"
                  >
                    <option value="">جميع الحسابات</option>
                    {db.accounts
                      .filter((a) => a.type !== 'مندوب بيع')
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                </div>
              </>
            )}
          </div>
        </div>

        {/* ==================== TAB 1: ACCOUNTS SUMMARY ==================== */}
        {activeSubTab === 'accounts' && (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse whitespace-nowrap">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                    <tr>
                      <th className="p-2.5 text-center w-10">م</th>
                      <th className="p-2.5 text-center">رقم الحساب</th>
                      <th className="p-2.5 text-right">اسم الشخص / الحساب</th>
                      <th className="p-2.5 text-center">الطبيعة</th>
                      <th className="p-2.5 text-center">الهاتف</th>
                      <th className="p-2.5 text-center">فواتير وأرصدة (عليه)</th>
                      <th className="p-2.5 text-center">أقساط متبقية</th>
                      <th className="p-2.5 text-center">إجمالي عليه</th>
                      <th className="p-2.5 text-center">مستحق له (علينا)</th>
                      <th className="p-2.5 text-center">المتأخر</th>
                      <th className="p-2.5 text-center">أقرب استحقاق</th>
                      <th className="no-print p-2.5 text-center">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredAccounts.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="p-8 text-center text-slate-500 font-semibold">
                          لا توجد حسابات مطابقة لمعايير البحث الحالية.
                        </td>
                      </tr>
                    ) : (
                      filteredAccounts.map((row, idx) => {
                        const isSelected = selectedAccountId === row.account.id;
                        const nextCls = row.nextDueDate
                          ? classifyHint(row.nextDueDate, asOfDate, dueSoonDays)
                          : null;
                        return (
                          <tr
                            key={row.account.id}
                            onClick={() =>
                              setSelectedAccountId((prev) =>
                                prev === row.account.id ? null : row.account.id
                              )
                            }
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-sky-50' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="p-2.5 text-center font-mono-num text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="p-2.5 text-center font-mono-num font-bold text-slate-700">
                              {row.account.accountNumber}
                            </td>
                            <td className="p-2.5 text-right">
                              <div className="font-bold text-slate-900">{row.account.name}</div>
                              {row.account.category && (
                                <div className="text-[11px] text-slate-500">
                                  {row.account.category}
                                </div>
                              )}
                            </td>
                            <td className="p-2.5 text-center text-slate-700 font-semibold">
                              {row.account.type}
                            </td>
                            <td className="p-2.5 text-center font-mono-num text-slate-600">
                              {row.account.mobile || '-'}
                            </td>
                            <td className="p-2.5 text-center font-mono-num tabular-nums">
                              {row.regularReceivable > 0
                                ? formatMoneyFixed(row.regularReceivable)
                                : '-'}
                            </td>
                            <td className="p-2.5 text-center font-mono-num tabular-nums">
                              {row.installmentsRemaining > 0
                                ? formatMoneyFixed(row.installmentsRemaining)
                                : '-'}
                            </td>
                            <td className="p-2.5 text-center font-mono-num tabular-nums font-extrabold text-emerald-700">
                              {row.totalReceivable > 0
                                ? formatMoneyFixed(row.totalReceivable)
                                : '-'}
                            </td>
                            <td className="p-2.5 text-center font-mono-num tabular-nums font-extrabold text-amber-700">
                              {row.regularPayable > 0
                                ? formatMoneyFixed(row.regularPayable)
                                : '-'}
                            </td>
                            <td className="p-2.5 text-center font-mono-num tabular-nums font-bold">
                              {row.overdueAmount > 0 ? (
                                <span className="text-rose-700">
                                  {formatMoneyFixed(row.overdueAmount)}
                                  {row.oldestOverdueDays > 0 && (
                                    <span className="text-[10px] mr-1">
                                      ({row.oldestOverdueDays}ي)
                                    </span>
                                  )}
                                </span>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                            <td className="p-2.5 text-center font-mono-num">
                              {row.nextDueDate ? (
                                <span className={nextCls || 'text-slate-700'}>
                                  {formatDisplayDate(row.nextDueDate)}
                                </span>
                              ) : (
                                <span className="text-slate-400">غير محدد</span>
                              )}
                            </td>
                            <td
                              className="no-print p-2 text-center"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setSelectedAccountId(row.account.id)}
                                  className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold cursor-pointer"
                                >
                                  تفاصيل
                                </button>
                                {row.totalReceivable > 0 && (
                                  <button
                                    type="button"
                                    disabled={!perms.treasury.canReceive}
                                    onClick={() =>
                                      handleOpenVoucherForObligation(
                                        row.account.id,
                                        'receivable',
                                        row.regularReceivable > 0
                                          ? row.regularReceivable
                                          : row.totalReceivable
                                      )
                                    }
                                    className="px-2 py-1 rounded bg-[#12A154] hover:bg-[#0E8F4B] disabled:opacity-40 text-white font-bold cursor-pointer flex items-center gap-1"
                                  >
                                    <HandCoins className="w-3 h-3" />
                                    <span>قبض</span>
                                  </button>
                                )}
                                {row.regularPayable > 0 && (
                                  <button
                                    type="button"
                                    disabled={!perms.treasury.canPay}
                                    onClick={() =>
                                      handleOpenVoucherForObligation(
                                        row.account.id,
                                        'payable',
                                        row.regularPayable
                                      )
                                    }
                                    className="px-2 py-1 rounded bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white font-bold cursor-pointer flex items-center gap-1"
                                  >
                                    <HandCoins className="w-3 h-3" />
                                    <span>سداد</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={!perms.accounts.canViewStatement}
                                  onClick={() =>
                                    handleOpenStatement(row.account.id, row.account.name)
                                  }
                                  title="كشف حساب"
                                  className="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 text-sky-700 cursor-pointer"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {filteredAccounts.length > 0 && (
                    <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-extrabold text-slate-900">
                      <tr>
                        <td colSpan={5} className="p-2.5 text-right">
                          الإجمالي ({filteredAccounts.length} حساب)
                        </td>
                        <td className="p-2.5 text-center font-mono-num tabular-nums">
                          {formatMoneyFixed(
                            filteredAccounts.reduce((s, r) => s + r.regularReceivable, 0)
                          )}
                        </td>
                        <td className="p-2.5 text-center font-mono-num tabular-nums">
                          {formatMoneyFixed(
                            filteredAccounts.reduce((s, r) => s + r.installmentsRemaining, 0)
                          )}
                        </td>
                        <td className="p-2.5 text-center font-mono-num tabular-nums text-emerald-700">
                          {formatMoneyFixed(
                            filteredAccounts.reduce((s, r) => s + r.totalReceivable, 0)
                          )}
                        </td>
                        <td className="p-2.5 text-center font-mono-num tabular-nums text-amber-800">
                          {formatMoneyFixed(
                            filteredAccounts.reduce((s, r) => s + r.regularPayable, 0)
                          )}
                        </td>
                        <td className="p-2.5 text-center font-mono-num tabular-nums text-rose-700">
                          {formatMoneyFixed(
                            filteredAccounts.reduce((s, r) => s + r.overdueAmount, 0)
                          )}
                        </td>
                        <td colSpan={2} />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            {/* Selected Person Detailed Panel */}
            {selectedAccountSummary && (
              <div className="bg-white border border-slate-300 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-extrabold text-slate-900">
                        تفاصيل الآجل ومواعيد الاستحقاق: {selectedAccountSummary.account.name}
                      </h2>
                      <span className="text-xs font-semibold text-slate-500">
                        ({selectedAccountSummary.account.type} · كود #
                        {selectedAccountSummary.account.accountNumber})
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 mt-1 flex flex-wrap gap-x-4 gap-y-1">
                      <span>الهاتف: {selectedAccountSummary.account.mobile || '-'}</span>
                      <span>العنوان: {selectedAccountSummary.account.address || '-'}</span>
                      <span>
                        إجمالي المحصّل منه:{' '}
                        <strong className="font-mono-num text-emerald-700">
                          {formatMoneyFixed(selectedAccountSummary.totalCollected)}
                        </strong>
                      </span>
                      <span>
                        إجمالي المنصرف له:{' '}
                        <strong className="font-mono-num text-amber-700">
                          {formatMoneyFixed(selectedAccountSummary.totalPaidOut)}
                        </strong>
                      </span>
                      {selectedAccountSummary.lastPaymentDate && (
                        <span>
                          آخر سداد:{' '}
                          <strong className="font-mono-num">
                            {formatDisplayDate(selectedAccountSummary.lastPaymentDate)}
                          </strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="no-print flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!perms.accounts.canViewStatement}
                      onClick={() =>
                        handleOpenStatement(
                          selectedAccountSummary.account.id,
                          selectedAccountSummary.account.name
                        )
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-sky-700" />
                      <span>كشف الحساب</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedAccountId(null)}
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-500 cursor-pointer"
                      title="إغلاق التفاصيل"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {selectedAccountSummary.obligations.length === 0 ? (
                  <div className="text-xs text-slate-500 py-4 text-center">
                    لا توجد فواتير أو أقساط مفتوحة حالياً لهذا الحساب.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs border-collapse whitespace-nowrap">
                      <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-700">
                        <tr>
                          <th className="p-2 text-right">المصدر / المستند</th>
                          <th className="p-2 text-center">الاتجاه</th>
                          <th className="p-2 text-center">تاريخ المستند</th>
                          <th className="p-2 text-center">موعد الاستحقاق</th>
                          <th className="p-2 text-center">الحالة</th>
                          <th className="p-2 text-center">قيمة المستند</th>
                          <th className="p-2 text-center">المسدد</th>
                          <th className="p-2 text-center">المتبقي</th>
                          <th className="no-print p-2 text-center">إجراء</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedAccountSummary.obligations.map((ob) => (
                          <ObligationRow
                            key={ob.id}
                            ob={ob}
                            canEditDueDate={canEditDueDate}
                            editingInvoiceId={editingInvoiceId}
                            editingDueDateValue={editingDueDateValue}
                            savingDueDate={savingDueDate}
                            onStartEditDueDate={handleStartEditDueDate}
                            onChangeEditingDueDate={setEditingDueDateValue}
                            onSaveDueDate={handleSaveDueDate}
                            onCancelEditDueDate={() => setEditingInvoiceId(null)}
                            onOpenSource={handleOpenObligationSource}
                            onOpenVoucher={(item) =>
                              handleOpenVoucherForObligation(
                                item.accountId,
                                item.direction,
                                item.remainingAmount
                              )
                            }
                            hideAccountColumn
                          />
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 2: DETAILED DUE SCHEDULE ==================== */}
        {activeSubTab === 'schedule' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse whitespace-nowrap">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                  <tr>
                    <th className="p-2.5 text-center w-10">م</th>
                    <th className="p-2.5 text-right">المستند / المصدر</th>
                    <th className="p-2.5 text-right">الشخص / الحساب</th>
                    <th className="p-2.5 text-center">النوع</th>
                    <th className="p-2.5 text-center">تاريخ المستند</th>
                    <th className="p-2.5 text-center">موعد الاستحقاق</th>
                    <th className="p-2.5 text-center">الحالة</th>
                    <th className="p-2.5 text-center">المبلغ الأصلي</th>
                    <th className="p-2.5 text-center">المسدد</th>
                    <th className="p-2.5 text-center">المتبقي</th>
                    <th className="no-print p-2.5 text-center">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredObligations.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="p-8 text-center text-slate-500 font-semibold">
                        لا توجد بنود استحقاق مفتوحة مطابقة للتصفية المحددة.
                      </td>
                    </tr>
                  ) : (
                    filteredObligations.map((ob, idx) => (
                      <ObligationRow
                        key={ob.id}
                        index={idx + 1}
                        ob={ob}
                        canEditDueDate={canEditDueDate}
                        editingInvoiceId={editingInvoiceId}
                        editingDueDateValue={editingDueDateValue}
                        savingDueDate={savingDueDate}
                        onStartEditDueDate={handleStartEditDueDate}
                        onChangeEditingDueDate={setEditingDueDateValue}
                        onSaveDueDate={handleSaveDueDate}
                        onCancelEditDueDate={() => setEditingInvoiceId(null)}
                        onOpenSource={handleOpenObligationSource}
                        onSelectAccount={(accId) => {
                          setSelectedAccountId(accId);
                          setActiveSubTab('accounts');
                        }}
                        onOpenVoucher={(item) =>
                          handleOpenVoucherForObligation(
                            item.accountId,
                            item.direction,
                            item.remainingAmount
                          )
                        }
                      />
                    ))
                  )}
                </tbody>
                {filteredObligations.length > 0 && (
                  <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-extrabold text-slate-900">
                    <tr>
                      <td colSpan={9} className="p-2.5 text-right">
                        إجمالي المتبقي ({filteredObligations.length} بند) — مستحق لنا:{' '}
                        <span className="font-mono-num text-emerald-700">
                          {formatMoneyFixed(filteredScheduleReceivableSum)}
                        </span>{' '}
                        · مستحق علينا:{' '}
                        <span className="font-mono-num text-amber-800">
                          {formatMoneyFixed(filteredSchedulePayableSum)}
                        </span>
                      </td>
                      <td className="p-2.5 text-center font-mono-num tabular-nums">
                        {formatMoneyFixed(
                          filteredScheduleReceivableSum + filteredSchedulePayableSum
                        )}
                      </td>
                      <td className="no-print" />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        )}

        {/* ==================== TAB 3: AGING ANALYSIS ==================== */}
        {activeSubTab === 'aging' && (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse whitespace-nowrap">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                    <tr>
                      <th className="p-2.5 text-right">الفئة الزمنية للاستحقاق</th>
                      <th className="p-2.5 text-center">بنود التحصيل</th>
                      <th className="p-2.5 text-center">مستحق لنا (عليه)</th>
                      <th className="p-2.5 text-center w-56">التمثيل النسبي</th>
                      <th className="p-2.5 text-center">بنود السداد</th>
                      <th className="p-2.5 text-center">مستحق علينا (له)</th>
                      <th className="no-print p-2.5 text-center">عرض</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.agingBuckets.map((b) => {
                      const isOverdue = b.key.startsWith('overdue_');
                      const isToday = b.key === 'due_today';
                      const widthPct = Math.round((b.receivableAmount / maxAgingAmount) * 100);
                      const isSelected = selectedBucketKey === b.key;
                      return (
                        <tr
                          key={b.key}
                          onClick={() =>
                            setSelectedBucketKey((prev) => (prev === b.key ? null : b.key))
                          }
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-sky-50' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td
                            className={`p-2.5 text-right font-bold ${
                              isOverdue
                                ? 'text-rose-700'
                                : isToday
                                  ? 'text-amber-700'
                                  : 'text-slate-800'
                            }`}
                          >
                            {b.label}
                          </td>
                          <td className="p-2.5 text-center font-mono-num text-slate-600">
                            {b.receivableCount}
                          </td>
                          <td className="p-2.5 text-center font-mono-num tabular-nums font-extrabold text-emerald-700">
                            {formatMoneyFixed(b.receivableAmount)}
                          </td>
                          <td className="p-2.5">
                            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  isOverdue
                                    ? 'bg-rose-500'
                                    : isToday
                                      ? 'bg-amber-500'
                                      : 'bg-emerald-500'
                                }`}
                                style={{ width: `${widthPct}%` }}
                              />
                            </div>
                          </td>
                          <td className="p-2.5 text-center font-mono-num text-slate-600">
                            {b.payableCount}
                          </td>
                          <td className="p-2.5 text-center font-mono-num tabular-nums font-bold text-amber-800">
                            {formatMoneyFixed(b.payableAmount)}
                          </td>
                          <td className="no-print p-2.5 text-center">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedBucketKey((prev) => (prev === b.key ? null : b.key));
                              }}
                              className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 font-bold text-slate-700 cursor-pointer"
                            >
                              {isSelected ? 'إخفاء' : 'البنود'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-extrabold text-slate-900">
                    <tr>
                      <td className="p-2.5 text-right">الإجمالي العام</td>
                      <td className="p-2.5 text-center font-mono-num">
                        {report.agingBuckets.reduce((s, b) => s + b.receivableCount, 0)}
                      </td>
                      <td className="p-2.5 text-center font-mono-num tabular-nums text-emerald-700">
                        {formatMoneyFixed(report.totals.totalReceivable)}
                      </td>
                      <td />
                      <td className="p-2.5 text-center font-mono-num">
                        {report.agingBuckets.reduce((s, b) => s + b.payableCount, 0)}
                      </td>
                      <td className="p-2.5 text-center font-mono-num tabular-nums text-amber-800">
                        {formatMoneyFixed(report.totals.totalPayable)}
                      </td>
                      <td className="no-print" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {selectedBucketKey && (
              <div className="bg-white border border-slate-300 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    تفاصيل بنود الفئة:{' '}
                    {report.agingBuckets.find((b) => b.key === selectedBucketKey)?.label} (
                    {bucketObligations.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSelectedBucketKey(null)}
                    className="p-1 rounded border border-slate-200 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-4 h-4 text-slate-500" />
                  </button>
                </div>

                {bucketObligations.length === 0 ? (
                  <div className="text-xs text-slate-500 text-center py-4">
                    لا توجد بنود مفتوحة في هذه الفئة الزمنية.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs border-collapse whitespace-nowrap">
                      <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-700">
                        <tr>
                          <th className="p-2 text-center w-10">م</th>
                          <th className="p-2 text-right">المستند / المصدر</th>
                          <th className="p-2 text-right">الشخص / الحساب</th>
                          <th className="p-2 text-center">النوع</th>
                          <th className="p-2 text-center">تاريخ المستند</th>
                          <th className="p-2 text-center">موعد الاستحقاق</th>
                          <th className="p-2 text-center">الحالة</th>
                          <th className="p-2 text-center">المبلغ الأصلي</th>
                          <th className="p-2 text-center">المسدد</th>
                          <th className="p-2 text-center">المتبقي</th>
                          <th className="no-print p-2 text-center">إجراء</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {bucketObligations.map((ob, idx) => (
                          <ObligationRow
                            key={ob.id}
                            index={idx + 1}
                            ob={ob}
                            canEditDueDate={canEditDueDate}
                            editingInvoiceId={editingInvoiceId}
                            editingDueDateValue={editingDueDateValue}
                            savingDueDate={savingDueDate}
                            onStartEditDueDate={handleStartEditDueDate}
                            onChangeEditingDueDate={setEditingDueDateValue}
                            onSaveDueDate={handleSaveDueDate}
                            onCancelEditDueDate={() => setEditingInvoiceId(null)}
                            onOpenSource={handleOpenObligationSource}
                            onSelectAccount={(accId) => {
                              setSelectedAccountId(accId);
                              setActiveSubTab('accounts');
                            }}
                            onOpenVoucher={(item) =>
                              handleOpenVoucherForObligation(
                                item.accountId,
                                item.direction,
                                item.remainingAmount
                              )
                            }
                          />
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 4: MOVEMENTS REGISTER ==================== */}
        {activeSubTab === 'movements' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse whitespace-nowrap">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                  <tr>
                    <th className="p-2.5 text-center">التاريخ</th>
                    <th className="p-2.5 text-right">نوع الحركة</th>
                    <th className="p-2.5 text-center">المرجع</th>
                    <th className="p-2.5 text-right">الشخص / الحساب</th>
                    <th className="p-2.5 text-center">الجهة / الخزينة</th>
                    <th className="p-2.5 text-center">موعد الاستحقاق</th>
                    <th className="p-2.5 text-center">إضافة / مدين</th>
                    <th className="p-2.5 text-center">سداد / دائن</th>
                    <th className="p-2.5 text-right">ملاحظات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredMovements.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-slate-500 font-semibold">
                        لا توجد حركات أو سدادات آجل خلال الفترة المحددة.
                      </td>
                    </tr>
                  ) : (
                    filteredMovements.map((mv) => (
                      <tr key={mv.id} className="hover:bg-slate-50">
                        <td className="p-2.5 text-center font-mono-num text-slate-600">
                          {formatDisplayDate(mv.date)}
                        </td>
                        <td className="p-2.5 text-right font-bold text-slate-800">
                          {mv.kindLabel}
                        </td>
                        <td className="p-2.5 text-center font-mono-num">
                          {mv.invoiceId && mv.invoiceType ? (
                            <button
                              type="button"
                              onClick={() =>
                                openTab('invoice', `فاتورة ${mv.reference}`, {
                                  invoiceType: mv.invoiceType,
                                  invoiceId: mv.invoiceId,
                                })
                              }
                              className="text-sky-700 hover:underline font-bold cursor-pointer"
                            >
                              {mv.reference}
                            </button>
                          ) : mv.voucherId && mv.voucherType ? (
                            <button
                              type="button"
                              onClick={() =>
                                openTab(
                                  'treasury_voucher',
                                  `${mv.voucherType === 'receipt' ? 'قبض' : 'صرف'} ${mv.reference}`,
                                  {
                                    voucherType: mv.voucherType,
                                    voucherId: mv.voucherId,
                                  }
                                )
                              }
                              className="text-sky-700 hover:underline font-bold cursor-pointer"
                            >
                              {mv.reference}
                            </button>
                          ) : (
                            <span>{mv.reference}</span>
                          )}
                        </td>
                        <td className="p-2.5 text-right font-semibold text-slate-900">
                          {mv.accountName}
                          <span className="text-[11px] text-slate-500 mr-1.5">
                            ({mv.accountType})
                          </span>
                        </td>
                        <td className="p-2.5 text-center text-slate-600">
                          {mv.safeOrWarehouse}
                        </td>
                        <td className="p-2.5 text-center font-mono-num text-slate-600">
                          {mv.dueDate ? formatDisplayDate(mv.dueDate) : '-'}
                        </td>
                        <td className="p-2.5 text-center font-mono-num tabular-nums font-bold text-emerald-700">
                          {mv.debitImpact > 0 ? formatMoneyFixed(mv.debitImpact) : '-'}
                        </td>
                        <td className="p-2.5 text-center font-mono-num tabular-nums font-bold text-amber-700">
                          {mv.creditImpact > 0 ? formatMoneyFixed(mv.creditImpact) : '-'}
                        </td>
                        <td className="p-2.5 text-right text-slate-600 max-w-xs truncate">
                          {mv.notes || '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function classifyHint(dueDate: string, asOfDate: string, dueSoonDays: number): string {
  const dueMs = Date.parse(`${dueDate}T00:00:00Z`);
  const asOfMs = Date.parse(`${asOfDate}T00:00:00Z`);
  if (Number.isNaN(dueMs) || Number.isNaN(asOfMs)) return 'text-slate-700';
  const diff = Math.round((dueMs - asOfMs) / 86_400_000);
  if (diff < 0) return 'text-rose-700 font-bold';
  if (diff === 0) return 'text-amber-700 font-bold';
  if (diff <= dueSoonDays) return 'text-sky-700 font-bold';
  return 'text-emerald-700 font-semibold';
}

function ObligationRow({
  index,
  ob,
  canEditDueDate,
  editingInvoiceId,
  editingDueDateValue,
  savingDueDate,
  onStartEditDueDate,
  onChangeEditingDueDate,
  onSaveDueDate,
  onCancelEditDueDate,
  onOpenSource,
  onSelectAccount,
  onOpenVoucher,
  hideAccountColumn = false,
}: {
  index?: number;
  ob: DueObligationItem;
  canEditDueDate: boolean;
  editingInvoiceId: string | null;
  editingDueDateValue: string;
  savingDueDate: boolean;
  onStartEditDueDate: (ob: DueObligationItem) => void;
  onChangeEditingDueDate: (val: string) => void;
  onSaveDueDate: () => void;
  onCancelEditDueDate: () => void;
  onOpenSource: (ob: DueObligationItem) => void;
  onSelectAccount?: (accountId: string) => void;
  onOpenVoucher: (ob: DueObligationItem) => void;
  hideAccountColumn?: boolean;
}) {
  const isEditing = Boolean(ob.invoiceId && editingInvoiceId === ob.invoiceId);

  return (
    <tr className="hover:bg-slate-50">
      {index !== undefined && (
        <td className="p-2.5 text-center font-mono-num text-slate-500">{index}</td>
      )}
      <td className="p-2.5 text-right">
        <button
          type="button"
          onClick={() => onOpenSource(ob)}
          className="font-bold text-sky-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <span>{ob.sourceLabel}</span>
          <ExternalLink className="w-3 h-3 opacity-70" />
        </button>
        {ob.notes && (
          <div className="text-[11px] text-slate-500 max-w-xs truncate">{ob.notes}</div>
        )}
      </td>

      {!hideAccountColumn && (
        <td className="p-2.5 text-right">
          {onSelectAccount ? (
            <button
              type="button"
              onClick={() => onSelectAccount(ob.accountId)}
              className="font-bold text-slate-900 hover:text-sky-700 hover:underline cursor-pointer text-right"
            >
              {ob.accountName}
            </button>
          ) : (
            <span className="font-bold text-slate-900">{ob.accountName}</span>
          )}
          <div className="text-[11px] text-slate-500">
            {ob.accountType}
            {ob.accountMobile ? ` · ${ob.accountMobile}` : ''}
          </div>
        </td>
      )}

      <td className="p-2.5 text-center font-semibold">
        {ob.direction === 'receivable' ? (
          <span className="text-emerald-700">لنا (عليه)</span>
        ) : (
          <span className="text-amber-700">علينا (له)</span>
        )}
      </td>

      <td className="p-2.5 text-center font-mono-num text-slate-600">
        {formatDisplayDate(ob.documentDate)}
      </td>

      <td className="p-2.5 text-center font-mono-num">
        {isEditing ? (
          <div className="no-print inline-flex items-center gap-1">
            <input
              type="date"
              value={editingDueDateValue}
              onChange={(e) => onChangeEditingDueDate(e.target.value)}
              className="border border-slate-300 rounded px-1.5 py-0.5 text-xs font-mono-num bg-white"
            />
            <button
              type="button"
              disabled={savingDueDate}
              onClick={onSaveDueDate}
              title="حفظ الموعد"
              className="p-1 rounded bg-[#12A154] text-white hover:bg-[#0E8F4B] cursor-pointer"
            >
              <Check className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={onCancelEditDueDate}
              title="إلغاء"
              className="p-1 rounded bg-slate-200 text-slate-700 hover:bg-slate-300 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5">
            <span>{ob.dueDate ? formatDisplayDate(ob.dueDate) : 'غير محدد'}</span>
            {ob.source === 'invoice' && ob.invoiceId && canEditDueDate && (
              <button
                type="button"
                onClick={() => onStartEditDueDate(ob)}
                title="تحديد / تعديل موعد الاستحقاق"
                className="no-print text-slate-400 hover:text-sky-700 p-0.5 cursor-pointer"
              >
                <Edit3 className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </td>

      <td className={`p-2.5 text-center ${getDueStatusClass(ob.dueStatus)}`}>
        {getDueStatusLabel(ob.dueStatus, ob.daysDiff)}
      </td>

      <td className="p-2.5 text-center font-mono-num tabular-nums text-slate-700">
        {formatMoneyFixed(ob.originalAmount)}
      </td>
      <td className="p-2.5 text-center font-mono-num tabular-nums text-slate-600">
        {ob.paidAmount > 0 ? formatMoneyFixed(ob.paidAmount) : '-'}
      </td>
      <td className="p-2.5 text-center font-mono-num tabular-nums font-extrabold text-slate-900">
        {formatMoneyFixed(ob.remainingAmount)}
      </td>

      <td className="no-print p-2 text-center">
        {ob.source === 'installment' ? (
          <button
            type="button"
            onClick={() => onOpenSource(ob)}
            className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-700 text-white font-bold cursor-pointer whitespace-nowrap"
          >
            تحصيل قسط
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenVoucher(ob)}
            className={`px-2.5 py-1 rounded text-white font-bold cursor-pointer whitespace-nowrap ${
              ob.direction === 'receivable'
                ? 'bg-[#12A154] hover:bg-[#0E8F4B]'
                : 'bg-amber-600 hover:bg-amber-700'
            }`}
          >
            {ob.direction === 'receivable' ? 'تحصيل (قبض)' : 'سداد (صرف)'}
          </button>
        )}
      </td>
    </tr>
  );
}
