import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  Coins,
  FileSpreadsheet,
  PieChart,
  Plus,
  Power,
  Printer,
  Scale,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { PartnerTransaction } from '../types/sahl';
import {
  exportTableToExcel,
  formatDisplayDate,
  formatMoney,
} from '../utils/formatters';
import {
  computePartnersInvestmentStatusReport,
  getValuationBeforeTx,
} from '../utils/partnersMath';
import { triggerReliablePrint } from '../utils/printHelper';

type PricingMode = 'asset_auto' | 'book_auto' | 'nominal' | 'custom';

interface Props {
  tabId: string;
}

type DistributionBasis = 'by_ownership' | 'by_available' | 'equal' | 'manual';

interface TimelineEntry {
  key: string;
  batchId?: string;
  isBatch: boolean;
  date: string;
  createdAt: string;
  title: string;
  safeName: string;
  notes: string;
  totalPaid: number;
  totalExpected: number;
  items: PartnerTransaction[];
}

export function PartnerDistributionsScreen({ tabId }: Props) {
  const {
    db,
    closeTab,
    openTab,
    savePartner,
    savePartnerTransaction,
    savePartnerDistributionBatch,
    deletePartnerDistributionBatch,
    deletePartnerTransaction,
    showToast,
  } = useSahl();

  const today = new Date().toISOString().slice(0, 10);

  // New Distribution Batch Form State
  const [distDate, setDistDate] = useState(today);
  const [batchTitle, setBatchTitle] = useState(`توزيع أرباح دوري - ${today.slice(0, 7)}`);
  const [totalDistAmount, setTotalDistAmount] = useState<string>('10000');
  const [basis, setBasis] = useState<DistributionBasis>('by_ownership');
  const [manualAmounts, setManualAmounts] = useState<Record<string, string>>({});
  const [postToSafe, setPostToSafe] = useState(true);
  const [safeId, setSafeId] = useState('');
  const [distNotes, setDistNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Quick Add Partner Modal State
  const [addPartnerOpen, setAddPartnerOpen] = useState(false);
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newPartnerPhone, setNewPartnerPhone] = useState('');
  const [newPartnerJoinDate, setNewPartnerJoinDate] = useState(today);
  const [newPartnerAmount, setNewPartnerAmount] = useState('');
  const [newPartnerPricingMode, setNewPartnerPricingMode] = useState<PricingMode>('asset_auto');
  const [newPartnerCustomPrice, setNewPartnerCustomPrice] = useState('');
  const [newPartnerPostToSafe, setNewPartnerPostToSafe] = useState(true);
  const [newPartnerSafeId, setNewPartnerSafeId] = useState('');
  const [newPartnerNotes, setNewPartnerNotes] = useState('');
  const [addingPartner, setAddingPartner] = useState(false);

  // UI & Filter State
  const [timelinePartnerFilter, setTimelinePartnerFilter] = useState('');
  const [timelineFrom, setTimelineFrom] = useState('');
  const [timelineTo, setTimelineTo] = useState('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<TimelineEntry | null>(null);

  const statusAtDistDate = useMemo(() => {
    if (!db) return null;
    return computePartnersInvestmentStatusReport(db, distDate || today);
  }, [db, distDate, today]);

  const statusToday = useMemo(() => {
    if (!db) return null;
    return computePartnersInvestmentStatusReport(db, today);
  }, [db, today]);

  const newPartnerValuation = useMemo(() => {
    if (!db) return null;
    return getValuationBeforeTx(db, newPartnerJoinDate || today);
  }, [db, newPartnerJoinDate, today]);

  if (!db || !statusAtDistDate || !statusToday || !newPartnerValuation) return null;

  const activeSafes = db.safes.filter((s) => s.isActive !== false);
  const defaultSafeId = safeId || activeSafes[0]?.id || db.safes[0]?.id || '';
  const activePartnersAtDate = statusAtDistDate.partnerRows.filter(
    (r) => r.status === 'active' && r.currentShares > 0.00001
  );

  const totalDistPoolNum = Math.max(0, Number(totalDistAmount) || 0);
  const totalAvailableAtDate = activePartnersAtDate.reduce(
    (s, r) => s + Math.max(0, r.remainingProfit),
    0
  );

  // Compute expected and actual payout rows for the distribution form
  const formRows = activePartnersAtDate.map((row) => {
    const expectedByOwnership = Number(
      ((row.currentOwnershipPercent / 100) * totalDistPoolNum).toFixed(2)
    );

    let autoAmount = expectedByOwnership;
    if (basis === 'by_available') {
      autoAmount =
        totalAvailableAtDate > 0.01
          ? Number(
              ((Math.max(0, row.remainingProfit) / totalAvailableAtDate) * totalDistPoolNum).toFixed(2)
            )
          : expectedByOwnership;
    } else if (basis === 'equal') {
      autoAmount =
        activePartnersAtDate.length > 0
          ? Number((totalDistPoolNum / activePartnersAtDate.length).toFixed(2))
          : 0;
    }

    const paidAmount =
      basis === 'manual'
        ? Math.max(0, Number(manualAmounts[row.partner.id] ?? autoAmount) || 0)
        : autoAmount;

    const variance = Number((paidAmount - expectedByOwnership).toFixed(2));
    const remainingAfter = Number((row.remainingProfit - paidAmount).toFixed(2));

    return {
      row,
      expectedByOwnership,
      paidAmount,
      variance,
      remainingAfter,
    };
  });

  const formTotalPaid = formRows.reduce((s, r) => s + r.paidAmount, 0);
  const formTotalExpected = formRows.reduce((s, r) => s + r.expectedByOwnership, 0);

  // Update manualAmounts cleanly when switching to manual or editing one cell
  const handleManualAmountChange = (partnerId: string, val: string) => {
    if (basis !== 'manual') {
      const seed: Record<string, string> = {};
      for (const fr of formRows) {
        seed[fr.row.partner.id] =
          fr.row.partner.id === partnerId ? val : String(fr.paidAmount);
      }
      setBasis('manual');
      setManualAmounts(seed);
    } else {
      setManualAmounts((prev) => ({ ...prev, [partnerId]: val }));
    }
  };

  const defaultNewPartnerSafeId =
    newPartnerSafeId || activeSafes[0]?.id || db.safes[0]?.id || '';
  const initialSharePrice = newPartnerValuation.initialSharePrice;

  const resolvedNewPartnerSharePrice = (() => {
    if (newPartnerPricingMode === 'nominal') return initialSharePrice;
    if (newPartnerPricingMode === 'custom') {
      const parsed = Number(newPartnerCustomPrice);
      return Number.isFinite(parsed) && parsed > 0
        ? parsed
        : newPartnerValuation.assetSharePriceBefore;
    }
    if (newPartnerPricingMode === 'book_auto') return newPartnerValuation.sharePriceBefore;
    return newPartnerValuation.assetSharePriceBefore;
  })();

  const newPartnerAmountNum = Math.max(0, Number(newPartnerAmount) || 0);
  const newPartnerSharesDelta =
    resolvedNewPartnerSharePrice > 0 ? newPartnerAmountNum / resolvedNewPartnerSharePrice : 0;
  const newPartnerOwnershipPct =
    newPartnerValuation.totalSharesBefore + newPartnerSharesDelta > 0
      ? (newPartnerSharesDelta /
          (newPartnerValuation.totalSharesBefore + newPartnerSharesDelta)) *
        100
      : 0;

  const openAddPartnerModal = () => {
    setNewPartnerName('');
    setNewPartnerPhone('');
    setNewPartnerJoinDate(distDate || today);
    setNewPartnerAmount('');
    setNewPartnerPricingMode('asset_auto');
    setNewPartnerCustomPrice('');
    setNewPartnerPostToSafe(true);
    setNewPartnerSafeId(activeSafes[0]?.id || db.safes[0]?.id || '');
    setNewPartnerNotes('');
    setAddPartnerOpen(true);
  };

  const handleQuickAddPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPartnerName.trim()) {
      showToast('يرجى إدخال اسم الشريك', 'error');
      return;
    }
    if (newPartnerAmountNum <= 0) {
      showToast('يرجى إدخال مبلغ مساهمة / رأس مال أكبر من صفر لإصدار أسهم الشريك', 'error');
      return;
    }
    setAddingPartner(true);
    try {
      const saved = await savePartner({
        name: newPartnerName.trim(),
        phone: newPartnerPhone.trim(),
        joinDate: newPartnerJoinDate || today,
        isActive: true,
        notes: newPartnerNotes.trim(),
      });
      const baseVal =
        newPartnerPricingMode === 'asset_auto'
          ? newPartnerValuation.assetValuation.netAssetValuation
          : newPartnerValuation.equityBefore;
      await savePartnerTransaction({
        partnerId: saved.id,
        type: 'capital_deposit',
        date: newPartnerJoinDate || today,
        amount: newPartnerAmountNum,
        equityBeforeTx: baseVal,
        totalSharesBeforeTx: newPartnerValuation.totalSharesBefore,
        sharePriceAtTx: resolvedNewPartnerSharePrice,
        postToSafe: newPartnerPostToSafe,
        safeId: newPartnerPostToSafe ? defaultNewPartnerSafeId : undefined,
        notes:
          newPartnerNotes.trim() ||
          `إيداع رأس مال الدخول بسعر سهم ${formatMoney(resolvedNewPartnerSharePrice)}`,
      });
      setAddPartnerOpen(false);
    } finally {
      setAddingPartner(false);
    }
  };

  const handleSaveDistribution = async (e: React.FormEvent) => {
    e.preventDefault();
    const payableItems = formRows
      .filter((r) => r.paidAmount > 0)
      .map((r) => ({
        partnerId: r.row.partner.id,
        amount: r.paidAmount,
        expectedSharePercent: r.row.currentOwnershipPercent,
        expectedAmount:
          basis === 'manual'
            ? Number(((r.row.currentOwnershipPercent / 100) * formTotalPaid).toFixed(2))
            : r.expectedByOwnership,
      }));

    if (payableItems.length === 0) {
      showToast('يرجى تحديد مبلغ توزيع أكبر من صفر لشريك واحد على الأقل', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await savePartnerDistributionBatch({
        date: distDate || today,
        batchTitle: batchTitle.trim() || `توزيع أرباح ${distDate}`,
        postToSafe,
        safeId: postToSafe ? defaultSafeId : undefined,
        notes: distNotes.trim(),
        items: payableItems,
      });
      setManualAmounts({});
      setDistNotes('');
    } finally {
      setSubmitting(false);
    }
  };

  // Build Timeline of ALL Profit Distributions (batched + standalone profit_withdrawal)
  const timelineEntries: TimelineEntry[] = useMemo(() => {
    const profitTxs = (db.partnerTransactions || []).filter((t) => t.type === 'profit_withdrawal');
    const grouped = new Map<string, TimelineEntry>();

    for (const tx of profitTxs) {
      if (timelinePartnerFilter && tx.partnerId !== timelinePartnerFilter) continue;
      if (timelineFrom && tx.date < timelineFrom) continue;
      if (timelineTo && tx.date > timelineTo) continue;

      const key = tx.batchId ? `batch-${tx.batchId}` : `single-${tx.id}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.items.push(tx);
        existing.totalPaid = Number((existing.totalPaid + tx.amount).toFixed(2));
        existing.totalExpected = Number(
          (existing.totalExpected + (tx.expectedAmount ?? tx.amount)).toFixed(2)
        );
      } else {
        grouped.set(key, {
          key,
          batchId: tx.batchId,
          isBatch: Boolean(tx.batchId),
          date: tx.date,
          createdAt: tx.createdAt || '',
          title: tx.batchTitle || tx.notes || `صرف أرباح - ${tx.partnerName}`,
          safeName: tx.safeName || 'قيد دفتري',
          notes: tx.notes || '',
          totalPaid: tx.amount,
          totalExpected: tx.expectedAmount ?? tx.amount,
          items: [tx],
        });
      }
    }

    const arr = Array.from(grouped.values());
    arr.sort((a, b) => {
      const cmp = a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);
      return sortOrder === 'desc' ? -cmp : cmp;
    });
    return arr;
  }, [db.partnerTransactions, timelinePartnerFilter, timelineFrom, timelineTo, sortOrder]);

  // Cumulative Comparison Matrix across all distributions
  const totalDistributedAllPartners = statusToday.totalDistributedProfit;
  const cumulativeComparisonRows = statusToday.partnerRows.map((r) => {
    const actualDistPct =
      totalDistributedAllPartners > 0.01
        ? (r.distributedProfit / totalDistributedAllPartners) * 100
        : 0;
    const expectedShareOfAllDist =
      (r.currentOwnershipPercent / 100) * totalDistributedAllPartners;
    const cumulativeVariance = r.distributedProfit - expectedShareOfAllDist;
    return {
      row: r,
      actualDistPct,
      expectedShareOfAllDist,
      cumulativeVariance,
    };
  });

  const handleExportTimelineExcel = () => {
    const rows: Array<Array<string | number>> = [];
    for (const entry of timelineEntries) {
      for (const item of entry.items) {
        const expAmt = item.expectedAmount ?? item.amount;
        rows.push([
          formatDisplayDate(entry.date),
          entry.title,
          item.partnerName,
          item.expectedSharePercent !== undefined ? `${item.expectedSharePercent.toFixed(2)}%` : '—',
          expAmt,
          item.amount,
          Number((item.amount - expAmt).toFixed(2)),
          item.safeName || 'قيد دفتري',
          item.notes || '',
        ]);
      }
    }
    exportTableToExcel(
      `الجدول-الزمني-لتوزيعات-الأرباح-${today}`,
      [
        'التاريخ',
        'بيان التوزيعة',
        'الشريك',
        'نسبة الشريك وقتها %',
        'المستحق حسب النسبة',
        'المبلغ المدفوع فعلياً',
        'الفرق عن النسبة',
        'الخزينة',
        'ملاحظات',
      ],
      rows
    );
  };

  return (
    <div className="flex-1 bg-[#F3F4F6] flex flex-col overflow-hidden">
      {/* Header Toolbar */}
      <div className="no-print bg-white border-b border-slate-300 px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#12A154] text-white flex items-center justify-center">
            <Coins className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#8E2433]">إدارة توزيعات الأرباح الدورية للشركاء</h1>
            <p className="text-xs text-slate-600">
              تسجيل دفعات الأرباح الموزعة · مقارنة المدفوع بنسبة كل شريك · الجدول الزمني للتوزيعات
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAddPartnerModal}
            className="bg-[#12A154] hover:bg-[#0E8F4B] text-white px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
          >
            <UserPlus className="w-4 h-4" />
            <span>إضافة شريك</span>
          </button>

          <button
            type="button"
            onClick={() => openTab('partners', 'الشركاء والأسهم', undefined, true)}
            className="bg-white hover:bg-slate-50 border border-slate-300 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4 text-[#0B3C5D]" />
            <span>الشركاء والأسهم</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openTab(
                'reports',
                'تقرير حالة الشركاء الاستثمارية',
                { reportType: 'partners_investment_status' },
                true
              )
            }
            className="bg-white hover:bg-slate-50 border border-slate-300 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <PieChart className="w-4 h-4 text-[#12A154]" />
            <span>حالة الشركاء الاستثمارية</span>
          </button>

          <button
            type="button"
            onClick={handleExportTimelineExcel}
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
                title: `توزيعات الأرباح الدورية للشركاء - ${today}`,
                filename: `partner-distributions-${today}.html`,
                showToast,
              });
            }}
            className="bg-white hover:bg-slate-100 border border-slate-300 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4 text-slate-700" />
            <span>طباعة</span>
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

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Top 4 KPI Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-300 p-3.5">
            <div className="text-xs font-bold text-slate-500">إجمالي الأرباح المكتسبة للشركاء</div>
            <div
              className={`text-2xl font-extrabold font-mono-num mt-1 ${
                statusToday.totalEarnedProfit >= 0 ? 'text-[#12A154]' : 'text-rose-600'
              }`}
            >
              {formatMoney(statusToday.totalEarnedProfit)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              رأس المال العامل: <span className="font-mono-num font-bold">{formatMoney(statusToday.totalActiveCapital)}</span>
            </div>
          </div>

          <div className="bg-white border border-slate-300 p-3.5">
            <div className="text-xs font-bold text-slate-500">إجمالي الأرباح الموزعة (المدفوعة)</div>
            <div className="text-2xl font-extrabold font-mono-num text-amber-700 mt-1">
              {formatMoney(statusToday.totalDistributedProfit)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
              نسبة الموزع من المكتسب:{' '}
              {statusToday.totalEarnedProfit > 0
                ? `${((statusToday.totalDistributedProfit / statusToday.totalEarnedProfit) * 100).toFixed(1)}%`
                : '0.0%'}
            </div>
          </div>

          <div className="bg-white border border-slate-300 p-3.5">
            <div className="text-xs font-bold text-slate-500">الأرباح المتاحة للتوزيع الآن</div>
            <div className="text-2xl font-extrabold font-mono-num text-[#0284C7] mt-1">
              {formatMoney(statusToday.totalUndistributedProfit)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              الشركاء النشطون: <span className="font-mono-num font-bold">{statusToday.activePartnersCount}</span>
            </div>
          </div>

          <div className="bg-white border border-slate-300 p-3.5">
            <div className="text-xs font-bold text-slate-500">دفعات التوزيع بالجدول الزمني</div>
            <div className="text-2xl font-extrabold font-mono-num text-slate-900 mt-1">
              {timelineEntries.length} <span className="text-xs font-bold text-slate-500">دفعة</span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
              آخر توزيعة: {timelineEntries[0] ? formatDisplayDate(timelineEntries[0].date) : 'لا يوجد بعد'}
            </div>
          </div>
        </div>

        {/* Section 1: Record New Periodic Distribution Form */}
        <section className="no-print bg-white border border-slate-300">
          <div className="bg-[#0B3C5D] text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <div className="flex items-center gap-2">
              <Plus className="w-4 h-4 text-emerald-300" />
              <span>تسجيل دفعة توزيع أرباح دورية جديدة ومقارنتها بنسبة كل شريك</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[11px] text-sky-100 font-normal">
                يُحسب الاستحقاق والنسبة تلقائياً في تاريخ التوزيعة المحدد
              </span>
              <button
                type="button"
                onClick={openAddPartnerModal}
                className="bg-[#12A154] hover:bg-[#0E8F4B] text-white px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>إضافة شريك جديد</span>
              </button>
            </div>
          </div>

          {activePartnersAtDate.length === 0 ? (
            <div className="p-8 text-center space-y-3 text-xs">
              <p className="font-bold text-slate-700">
                لا يوجد شركاء مسجلون بأسهم قائمة في تاريخ {formatDisplayDate(distDate)} لتسجيل توزيعة لهم.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={openAddPartnerModal}
                  className="bg-[#12A154] hover:bg-[#0E8F4B] text-white px-4 py-2 font-bold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>إضافة شريك ورأس مال الآن</span>
                </button>
                <button
                  type="button"
                  onClick={() => openTab('partners', 'الشركاء والأسهم', undefined, true)}
                  className="bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 px-4 py-2 font-bold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Users className="w-4 h-4 text-[#0B3C5D]" />
                  <span>إدارة الشركاء والأسهم</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveDistribution} className="p-4 space-y-4 text-xs">
              {/* Top Input Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">تاريخ التوزيعة *</label>
                  <input
                    type="date"
                    value={distDate}
                    onChange={(e) => setDistDate(e.target.value || today)}
                    className="w-full border border-slate-300 px-2.5 py-1.5 bg-white font-mono-num"
                  />
                </div>

                <div className="lg:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">بيان / اسم الدورة التوزيعية *</label>
                  <input
                    type="text"
                    value={batchTitle}
                    onChange={(e) => setBatchTitle(e.target.value)}
                    placeholder="مثال: توزيع أرباح الربع الأول 2026"
                    className="w-full border border-slate-300 px-2.5 py-1.5 bg-white font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">إجمالي مبلغ التوزيعة *</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={totalDistAmount}
                    onChange={(e) => {
                      setTotalDistAmount(e.target.value);
                      if (basis === 'manual') setBasis('by_ownership');
                    }}
                    className="w-full border border-slate-400 px-2.5 py-1.5 bg-white font-mono-num font-bold text-[#12A154]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">أساس التوزيع</label>
                  <select
                    value={basis}
                    onChange={(e) => setBasis(e.target.value as DistributionBasis)}
                    className="w-full border border-slate-300 px-2 py-1.5 bg-white font-semibold"
                  >
                    <option value="by_ownership">حسب نسبة الملكية الحالية (%)</option>
                    <option value="by_available">حسب الأرباح المتاحة المستحقة</option>
                    <option value="equal">توزيع متساوٍ بين الشركاء</option>
                    <option value="manual">إدخال مبالغ يدوية ومقارنتها بالنسب</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">تعبئة سريعة للمبلغ</label>
                  <div className="flex flex-wrap gap-1">
                    {totalAvailableAtDate > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setTotalDistAmount(String(Number(totalAvailableAtDate.toFixed(2))));
                          if (basis === 'manual') setBasis('by_ownership');
                        }}
                        className="bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 px-2 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        كامل المتاح
                      </button>
                    )}
                    {[10000, 25000, 50000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setTotalDistAmount(String(amt));
                          if (basis === 'manual') setBasis('by_ownership');
                        }}
                        className="bg-slate-50 hover:bg-slate-100 border border-slate-300 px-2 py-1 text-[11px] font-mono-num font-bold cursor-pointer"
                      >
                        {(amt / 1000).toFixed(0)}k
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Per-partner Live Breakdown & Comparison Table */}
              <div className="border border-slate-300 overflow-x-auto">
                <table className="w-full text-xs border-collapse min-w-[980px]">
                  <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800">
                    <tr>
                      <th className="p-2 border-l border-slate-200 text-right">الشريك</th>
                      <th className="p-2 border-l border-slate-200 text-center">تاريخ الدخول</th>
                      <th className="p-2 border-l border-slate-200 text-center">نسبة الملكية %</th>
                      <th className="p-2 border-l border-slate-200 text-center">الربح المتاح للسحب</th>
                      <th className="p-2 border-l border-slate-200 text-center bg-sky-50 text-[#0B3C5D]">
                        المستحق حسب النسبة
                      </th>
                      <th className="p-2 border-l border-slate-200 text-center bg-emerald-50 text-emerald-900 w-44">
                        المبلغ المدفوع فعلياً *
                      </th>
                      <th className="p-2 border-l border-slate-200 text-center">الفرق عن النسبة</th>
                      <th className="p-2 text-center">المتبقي بعد التوزيعة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {formRows.map((fr) => {
                      const diffLabel =
                        Math.abs(fr.variance) < 0.5
                          ? 'متطابق مع النسبة'
                          : fr.variance > 0
                            ? `زيادة عن النسبة (+${formatMoney(fr.variance)})`
                            : `أقل من النسبة (${formatMoney(fr.variance)})`;
                      const diffCls =
                        Math.abs(fr.variance) < 0.5
                          ? 'text-[#12A154]'
                          : fr.variance > 0
                            ? 'text-amber-700'
                            : 'text-rose-700';

                      return (
                        <tr key={fr.row.partner.id} className="border-b border-slate-200 hover:bg-slate-50">
                          <td className="p-2 border-l border-slate-200 text-right font-bold text-slate-900">
                            {fr.row.partner.name}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num text-slate-600">
                            {formatDisplayDate(fr.row.entryDate)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold text-[#0B3C5D]">
                            {fr.row.currentOwnershipPercent.toFixed(2)}%
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatMoney(fr.row.remainingProfit)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold bg-sky-50/50 text-[#0B3C5D]">
                            {formatMoney(fr.expectedByOwnership)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center bg-emerald-50/40">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={
                                basis === 'manual'
                                  ? manualAmounts[fr.row.partner.id] ?? String(fr.paidAmount)
                                  : String(fr.paidAmount)
                              }
                              onChange={(e) =>
                                handleManualAmountChange(fr.row.partner.id, e.target.value)
                              }
                              className="w-full border border-slate-400 px-2 py-1 text-center font-mono-num font-bold bg-white text-emerald-900"
                            />
                          </td>
                          <td className={`p-2 border-l border-slate-200 text-center font-mono-num font-bold ${diffCls}`}>
                            {diffLabel}
                          </td>
                          <td
                            className={`p-2 text-center font-mono-num font-bold ${
                              fr.remainingAfter >= 0 ? 'text-slate-700' : 'text-rose-600'
                            }`}
                          >
                            {formatMoney(fr.remainingAfter)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-extrabold text-slate-900">
                    <tr>
                      <td colSpan={2} className="p-2 text-right border-l border-slate-200">
                        الإجمالي
                      </td>
                      <td className="p-2 text-center font-mono-num border-l border-slate-200">
                        {formRows
                          .reduce((s, r) => s + r.row.currentOwnershipPercent, 0)
                          .toFixed(2)}
                        %
                      </td>
                      <td className="p-2 text-center font-mono-num border-l border-slate-200">
                        {formatMoney(formRows.reduce((s, r) => s + r.row.remainingProfit, 0))}
                      </td>
                      <td className="p-2 text-center font-mono-num text-[#0B3C5D] border-l border-slate-200">
                        {formatMoney(formTotalExpected)}
                      </td>
                      <td className="p-2 text-center font-mono-num text-[#12A154] bg-emerald-100/70 border-l border-slate-200">
                        {formatMoney(formTotalPaid)}
                      </td>
                      <td className="p-2 text-center font-mono-num border-l border-slate-200">
                        {formatMoney(formTotalPaid - formTotalExpected)}
                      </td>
                      <td className="p-2 text-center font-mono-num">
                        {formatMoney(formRows.reduce((s, r) => s + r.remainingAfter, 0))}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Safe & Notes + Submit */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
                  <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={postToSafe}
                      onChange={(e) => setPostToSafe(e.target.checked)}
                      className="w-4 h-4 accent-[#12A154]"
                    />
                    <span>صرف المبالغ من الخزينة تلقائياً</span>
                  </label>
                  {postToSafe && (
                    <select
                      value={defaultSafeId}
                      onChange={(e) => setSafeId(e.target.value)}
                      className="border border-slate-300 px-2.5 py-1.5 bg-white"
                    >
                      {db.safes.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({formatMoney(s.balance)})
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    value={distNotes}
                    onChange={(e) => setDistNotes(e.target.value)}
                    placeholder="ملاحظات إضافية على التوزيعة (اختياري)..."
                    className="flex-1 min-w-[200px] border border-slate-300 px-2.5 py-1.5 bg-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || formTotalPaid <= 0}
                  className="bg-[#12A154] hover:bg-[#0E8F4B] disabled:opacity-50 text-white px-5 py-2 font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'جارى التسجيل...'
                      : `اعتماد وتسجيل التوزيعة (${formatMoney(formTotalPaid)})`}
                  </span>
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Section 2: Cumulative Distributions vs Ownership Share Comparison */}
        {statusToday.partnerRows.length > 0 && (
          <section className="bg-white border border-slate-300">
            <div className="bg-[#1B4332] text-white px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#FAD961]" />
                <span>مقارنة إجمالي الأرباح الموزعة مع نسبة كل شريك الحالية</span>
              </div>
              <span className="text-[11px] text-emerald-200 font-mono-num">
                إجمالي الموزع حتى الآن: {formatMoney(totalDistributedAllPartners)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[960px]">
                <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800">
                  <tr>
                    <th className="p-2 border-l border-slate-200 text-right">الشريك</th>
                    <th className="p-2 border-l border-slate-200 text-center">تاريخ الدخول / الخروج</th>
                    <th className="p-2 border-l border-slate-200 text-center">نسبة الشريك الحالية %</th>
                    <th className="p-2 border-l border-slate-200 text-center">نسبته الفعلية من التوزيعات %</th>
                    <th className="p-2 border-l border-slate-200 text-center">الحصة النظرية من الموزع</th>
                    <th className="p-2 border-l border-slate-200 text-center bg-amber-50 text-amber-900">
                      إجمالي المدفوع له فعلياً
                    </th>
                    <th className="p-2 border-l border-slate-200 text-center">فرق التوزيع التراكمي</th>
                    <th className="p-2 text-center">المتبقي له من الأرباح</th>
                  </tr>
                </thead>
                <tbody>
                  {cumulativeComparisonRows.map(({ row, actualDistPct, expectedShareOfAllDist, cumulativeVariance }) => {
                    const varianceStatus =
                      totalDistributedAllPartners <= 0.01
                        ? 'لم تُوزع أرباح بعد'
                        : Math.abs(cumulativeVariance) < 1
                          ? 'متطابق مع النسبة'
                          : cumulativeVariance > 0
                            ? `أخذ زيادة (+${formatMoney(cumulativeVariance)})`
                            : `أقل من النسبة (${formatMoney(cumulativeVariance)})`;
                    const varianceColor =
                      totalDistributedAllPartners <= 0.01
                        ? 'text-slate-400'
                        : Math.abs(cumulativeVariance) < 1
                          ? 'text-[#12A154]'
                          : cumulativeVariance > 0
                            ? 'text-amber-700'
                            : 'text-[#0284C7]';

                    return (
                      <tr key={row.partner.id} className="border-b border-slate-200 hover:bg-slate-50">
                        <td className="p-2 border-l border-slate-200 text-right font-bold text-slate-900">
                          {row.partner.name}
                          {row.status === 'exited' && (
                            <span className="mr-1.5 text-[11px] text-rose-700 font-normal">(متخارج)</span>
                          )}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num text-slate-600">
                          {formatDisplayDate(row.entryDate)}
                          {row.exitDate ? ` ← ${formatDisplayDate(row.exitDate)}` : ' ← مستمر'}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold text-[#0B3C5D]">
                          {row.currentOwnershipPercent.toFixed(2)}%
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold">
                          {actualDistPct.toFixed(2)}%
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                          {formatMoney(expectedShareOfAllDist)}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num font-extrabold bg-amber-50/50 text-amber-800">
                          {formatMoney(row.distributedProfit)}
                        </td>
                        <td className={`p-2 border-l border-slate-200 text-center font-mono-num font-bold ${varianceColor}`}>
                          {varianceStatus}
                        </td>
                        <td className="p-2 text-center font-mono-num font-bold text-[#12A154]">
                          {formatMoney(row.remainingProfit)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Section 3: Chronological Distribution Timeline */}
        <section className="bg-white border border-slate-300">
          <div className="bg-[#F8FAFC] border-b border-slate-300 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-[#0B3C5D]">
              <CalendarClock className="w-4 h-4" />
              <span>الجدول الزمني لتوزيعات الأرباح ({timelineEntries.length} توزيعة)</span>
            </div>

            <div className="no-print flex flex-wrap items-center gap-2">
              <select
                value={timelinePartnerFilter}
                onChange={(e) => setTimelinePartnerFilter(e.target.value)}
                className="border border-slate-300 px-2 py-1 bg-white"
              >
                <option value="">كل الشركاء</option>
                {(db.partners || []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={timelineFrom}
                onChange={(e) => setTimelineFrom(e.target.value)}
                className="border border-slate-300 px-2 py-1 bg-white font-mono-num"
                title="من تاريخ"
              />
              <input
                type="date"
                value={timelineTo}
                onChange={(e) => setTimelineTo(e.target.value)}
                className="border border-slate-300 px-2 py-1 bg-white font-mono-num"
                title="إلى تاريخ"
              />
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as 'desc' | 'asc')}
                className="border border-slate-300 px-2 py-1 bg-white font-semibold"
              >
                <option value="desc">الأحدث أولاً</option>
                <option value="asc">الأقدم أولاً</option>
              </select>
            </div>
          </div>

          <div className="p-4">
            {timelineEntries.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400 space-y-1">
                <CalendarClock className="w-10 h-10 text-slate-300 mx-auto" />
                <div className="font-bold text-slate-600">لا توجد توزيعات أرباح مسجلة في الجدول الزمني بعد</div>
                <div>أضف الشركاء ثم استخدم نموذج «تسجيل دفعة توزيع أرباح دورية» بالأعلى لتسجيل أول توزيعة.</div>
              </div>
            ) : (
              <div className="space-y-3">
                {timelineEntries.map((entry, idx) => (
                  <div key={entry.key} className="border border-slate-300 bg-white">
                    {/* Timeline Entry Header */}
                    <div className="bg-slate-50 border-b border-slate-200 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num font-extrabold text-[#0B3C5D]">
                          #{timelineEntries.length - idx}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="font-mono-num font-bold text-slate-900">
                          {formatDisplayDate(entry.date)}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="font-bold text-slate-900">{entry.title}</span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="text-slate-600">الخزينة: {entry.safeName}</span>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="font-mono-num font-extrabold text-[#12A154]">
                          إجمالي المدفوع: {formatMoney(entry.totalPaid)}
                        </div>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteEntry(entry)}
                          title="حذف وعكس أثر التوزيعة"
                          className="no-print bg-white hover:bg-rose-50 border border-slate-300 text-rose-600 px-2 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </div>

                    {/* Per-Partner Breakdown inside this Timeline Entry */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead className="bg-white border-b border-slate-200 text-slate-600 font-bold">
                          <tr>
                            <th className="p-2 border-l border-slate-200 text-right">الشريك</th>
                            <th className="p-2 border-l border-slate-200 text-center">نسبة الشريك وقتها %</th>
                            <th className="p-2 border-l border-slate-200 text-center">المستحق حسب النسبة</th>
                            <th className="p-2 border-l border-slate-200 text-center">المبلغ المدفوع فعلياً</th>
                            <th className="p-2 border-l border-slate-200 text-center">الفرق عن النسبة</th>
                            <th className="p-2 text-right">ملاحظات</th>
                          </tr>
                        </thead>
                        <tbody>
                          {entry.items.map((item) => {
                            const expAmt = item.expectedAmount ?? item.amount;
                            const diff = Number((item.amount - expAmt).toFixed(2));
                            return (
                              <tr key={item.id} className="border-b border-slate-100 last:border-b-0">
                                <td className="p-2 border-l border-slate-200 text-right font-bold text-slate-900">
                                  {item.partnerName}
                                </td>
                                <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                                  {item.expectedSharePercent !== undefined
                                    ? `${item.expectedSharePercent.toFixed(2)}%`
                                    : '—'}
                                </td>
                                <td className="p-2 border-l border-slate-200 text-center font-mono-num text-slate-700">
                                  {formatMoney(expAmt)}
                                </td>
                                <td className="p-2 border-l border-slate-200 text-center font-mono-num font-extrabold text-[#12A154]">
                                  {formatMoney(item.amount)}
                                </td>
                                <td
                                  className={`p-2 border-l border-slate-200 text-center font-mono-num font-bold ${
                                    Math.abs(diff) < 0.5
                                      ? 'text-slate-500'
                                      : diff > 0
                                        ? 'text-amber-700'
                                        : 'text-rose-700'
                                  }`}
                                >
                                  {Math.abs(diff) < 0.5
                                    ? 'متطابق'
                                    : diff > 0
                                      ? `+${formatMoney(diff)}`
                                      : formatMoney(diff)}
                                </td>
                                <td className="p-2 text-right text-slate-600">{item.notes || '—'}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Quick Add Partner Modal */}
      {addPartnerOpen && (
        <div className="no-print fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleQuickAddPartner}
            className="bg-white w-full max-w-lg border border-slate-400 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
          >
            <div className="bg-[#0B3C5D] text-white px-4 py-2.5 flex items-center justify-between text-sm font-bold shrink-0">
              <span>إضافة شريك جديد وإيداع رأس المال</span>
              <button
                type="button"
                onClick={() => setAddPartnerOpen(false)}
                className="cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs overflow-y-auto">
              <div>
                <label className="block font-bold mb-1">اسم الشريك *</label>
                <input
                  type="text"
                  autoFocus
                  value={newPartnerName}
                  onChange={(e) => setNewPartnerName(e.target.value)}
                  className="w-full border border-slate-300 px-3 py-1.5"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">رقم الهاتف</label>
                  <input
                    type="text"
                    value={newPartnerPhone}
                    onChange={(e) => setNewPartnerPhone(e.target.value)}
                    className="w-full border border-slate-300 px-3 py-1.5 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">تاريخ الدخول للشراكة</label>
                  <input
                    type="date"
                    value={newPartnerJoinDate}
                    onChange={(e) => setNewPartnerJoinDate(e.target.value || today)}
                    className="w-full border border-slate-300 px-3 py-1.5 font-mono-num"
                  />
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                  <span className="font-bold text-[#0B3C5D]">مبلغ الدخول / رأس المال</span>
                  <span className="text-[11px] text-slate-500">تُحسب الأسهم ونسبة الملكية تلقائياً</span>
                </div>

                <div>
                  <label className="block font-bold mb-1">مبلغ المساهمة *</label>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={newPartnerAmount}
                    onChange={(e) => setNewPartnerAmount(e.target.value)}
                    className="w-full border border-slate-400 px-3 py-1.5 bg-white font-mono-num font-bold text-emerald-800"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold mb-1">طريقة تسعير السهم</label>
                    <select
                      value={newPartnerPricingMode}
                      onChange={(e) => setNewPartnerPricingMode(e.target.value as PricingMode)}
                      className="w-full border border-slate-300 px-2 py-1.5 bg-white"
                    >
                      <option value="asset_auto">التقييم النهائي التلقائي (بضاعة + خزائن + لنا - علينا)</option>
                      <option value="book_auto">التقييم الدفتري التلقائي</option>
                      <option value="nominal">القيمة التأسيسية ({formatMoney(initialSharePrice)})</option>
                      <option value="custom">سعر سهم يدوي</option>
                    </select>
                  </div>
                  {newPartnerPricingMode === 'custom' ? (
                    <div>
                      <label className="block font-bold mb-1">سعر السهم اليدوي</label>
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        value={newPartnerCustomPrice}
                        onChange={(e) => setNewPartnerCustomPrice(e.target.value)}
                        placeholder={String(newPartnerValuation.assetSharePriceBefore)}
                        className="w-full border border-amber-400 px-2.5 py-1.5 font-mono-num bg-amber-50"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block font-bold mb-1">سعر السهم المحسوب</label>
                      <div className="border border-slate-200 bg-white px-2.5 py-1.5 font-mono-num font-bold">
                        {formatMoney(resolvedNewPartnerSharePrice)}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-200 font-bold">
                  <span>عدد الأسهم المقابلة للمبلغ:</span>
                  <span className="font-mono-num text-[#12A154]">
                    +{newPartnerSharesDelta.toLocaleString('en-US', { maximumFractionDigits: 2 })} سهم
                    {newPartnerAmountNum > 0 && ` (${newPartnerOwnershipPct.toFixed(2)}%)`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                    <input
                      type="checkbox"
                      checked={newPartnerPostToSafe}
                      onChange={(e) => setNewPartnerPostToSafe(e.target.checked)}
                      className="w-4 h-4 accent-[#12A154]"
                    />
                    <span>إيداع المبلغ في الخزينة تلقائياً</span>
                  </label>
                  {newPartnerPostToSafe && (
                    <select
                      value={defaultNewPartnerSafeId}
                      onChange={(e) => setNewPartnerSafeId(e.target.value)}
                      className="border border-slate-300 px-2.5 py-1 bg-white"
                    >
                      {db.safes.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({formatMoney(s.balance)})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">ملاحظات</label>
                <input
                  type="text"
                  value={newPartnerNotes}
                  onChange={(e) => setNewPartnerNotes(e.target.value)}
                  className="w-full border border-slate-300 px-3 py-1.5"
                />
              </div>
            </div>

            <div className="bg-slate-50 px-4 py-2.5 border-t border-slate-200 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAddPartnerOpen(false)}
                className="bg-white border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={addingPartner}
                className="bg-[#12A154] hover:bg-[#0E8F4B] text-white px-5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {addingPartner ? 'جارى الحفظ...' : 'إضافة الشريك'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Distribution Entry */}
      {confirmDeleteEntry && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-sm border border-slate-400 shadow-2xl p-5 space-y-4">
            <h3 className="font-bold text-base text-rose-700">تأكيد حذف دفعة التوزيع</h3>
            <p className="text-sm text-slate-700">
              هل تريد حذف توزيعة <span className="font-bold">"{confirmDeleteEntry.title}"</span> بتاريخ{' '}
              <span className="font-mono-num font-bold">{formatDisplayDate(confirmDeleteEntry.date)}</span> بمبلغ{' '}
              <span className="font-mono-num font-bold">{formatMoney(confirmDeleteEntry.totalPaid)}</span> وعكس أثرها على الخزينة؟
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteEntry(null)}
                className="bg-slate-100 border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (confirmDeleteEntry.batchId) {
                    await deletePartnerDistributionBatch(confirmDeleteEntry.batchId);
                  } else if (confirmDeleteEntry.items[0]) {
                    await deletePartnerTransaction(confirmDeleteEntry.items[0].id);
                  }
                  setConfirmDeleteEntry(null);
                }}
                className="bg-rose-600 text-white px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                حذف وعكس الأثر
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
