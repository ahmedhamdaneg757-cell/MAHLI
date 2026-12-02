import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Building2,
  Calculator,
  Check,
  Coins,
  FileEdit,
  PieChart,
  Plus,
  Power,
  Settings2,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { Partner, PartnerTransaction, PartnerTransactionType } from '../types/sahl';
import { formatDisplayDate, formatMoney } from '../utils/formatters';
import {
  computePartnersSummaryAtDate,
  getValuationBeforeTx,
  sortPartnerTransactions,
} from '../utils/partnersMath';

interface Props {
  tabId: string;
}

type PricingMode = 'book_auto' | 'asset_auto' | 'nominal' | 'custom';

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

export function PartnersScreen({ tabId }: Props) {
  const {
    db,
    closeTab,
    openTab,
    updateSettings,
    savePartner,
    deletePartner,
    savePartnerTransaction,
    deletePartnerTransaction,
    showToast,
  } = useSahl();

  const today = new Date().toISOString().slice(0, 10);

  const [activeViewTab, setActiveViewTab] = useState<'partners' | 'ledger'>('partners');
  const [ledgerPartnerFilter, setLedgerPartnerFilter] = useState('');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<'all' | PartnerTransactionType>('all');

  // Share nominal & valuation adjustment editors
  const [editingNominal, setEditingNominal] = useState(false);
  const [nominalInput, setNominalInput] = useState('');
  const [editingValuationAdj, setEditingValuationAdj] = useState(false);
  const [valuationAdjInput, setValuationAdjInput] = useState('');

  // Quick Founding Shares Bootstrap (when existing inventory/balances exist with 0 shares)
  const [founderName, setFounderName] = useState('المالك الأساسي');
  const [founderDate, setFounderDate] = useState(`${today.slice(0, 4)}-01-01`);
  const [bootstrappingFounder, setBootstrappingFounder] = useState(false);

  // Quick Calculator / Entry Simulator state
  const [calcTargetPartnerId, setCalcTargetPartnerId] = useState<string>('__new__');
  const [calcNewPartnerName, setCalcNewPartnerName] = useState('');
  const [calcNewPartnerPhone, setCalcNewPartnerPhone] = useState('');
  const [calcAmount, setCalcAmount] = useState<string>('50000');
  const [calcDate, setCalcDate] = useState<string>(today);
  const [calcPricingMode, setCalcPricingMode] = useState<PricingMode>('asset_auto');
  const [calcCustomSharePrice, setCalcCustomSharePrice] = useState<string>('');
  const [calcPostToSafe, setCalcPostToSafe] = useState(true);
  const [calcSafeId, setCalcSafeId] = useState('');
  const [calcNotes, setCalcNotes] = useState('');
  const [submittingCalc, setSubmittingCalc] = useState(false);

  // Add / Edit Partner Modal
  const [partnerModal, setPartnerModal] = useState<{ open: boolean; partner: Partner | null }>({
    open: false,
    partner: null,
  });
  const [pName, setPName] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pEmail, setPEmail] = useState('');
  const [pJoinDate, setPJoinDate] = useState(today);
  const [pExitDate, setPExitDate] = useState('');
  const [pNotes, setPNotes] = useState('');
  const [pInitialAmount, setPInitialAmount] = useState('');
  const [pPricingMode, setPPricingMode] = useState<PricingMode>('asset_auto');
  const [pCustomSharePrice, setPCustomSharePrice] = useState('');
  const [pPostToSafe, setPPostToSafe] = useState(true);
  const [pSafeId, setPSafeId] = useState('');
  const [pSubmitting, setPSubmitting] = useState(false);

  // Transaction Modal (deposit / profit_withdrawal / capital_withdrawal)
  const [txModal, setTxModal] = useState<{
    open: boolean;
    partner: Partner | null;
    type: PartnerTransactionType;
  }>({ open: false, partner: null, type: 'profit_withdrawal' });
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(today);
  const [txPricingMode, setTxPricingMode] = useState<PricingMode>('asset_auto');
  const [txCustomSharePrice, setTxCustomSharePrice] = useState('');
  const [txPostToSafe, setTxPostToSafe] = useState(true);
  const [txSafeId, setTxSafeId] = useState('');
  const [txNotes, setTxNotes] = useState('');
  const [txSubmitting, setTxSubmitting] = useState(false);

  // Confirm delete modals
  const [confirmDeletePartner, setConfirmDeletePartner] = useState<Partner | null>(null);
  const [confirmDeleteTx, setConfirmDeleteTx] = useState<PartnerTransaction | null>(null);

  const summary = useMemo(() => {
    if (!db) return null;
    return computePartnersSummaryAtDate(db, today);
  }, [db, today]);

  const calcValuation = useMemo(() => {
    if (!db) return null;
    return getValuationBeforeTx(db, calcDate || today);
  }, [db, calcDate, today]);

  const txValuation = useMemo(() => {
    if (!db) return null;
    return getValuationBeforeTx(db, txDate || today);
  }, [db, txDate, today]);

  const pValuation = useMemo(() => {
    if (!db) return null;
    return getValuationBeforeTx(db, pJoinDate || today);
  }, [db, pJoinDate, today]);

  if (!db || !summary || !calcValuation || !txValuation || !pValuation) return null;

  const partners = db.partners || [];
  const allTransactions = sortPartnerTransactions(db.partnerTransactions || []).reverse();
  const initialSharePrice = summary.initialSharePrice;
  const activeSafes = db.safes.filter((s) => s.isActive !== false);
  const defaultSafeId = calcSafeId || activeSafes[0]?.id || db.safes[0]?.id || '';
  const defaultTxSafeId = txSafeId || activeSafes[0]?.id || db.safes[0]?.id || '';
  const defaultPartnerSafeId = pSafeId || activeSafes[0]?.id || db.safes[0]?.id || '';

  // Compute live simulator share price
  const resolveSharePrice = (
    mode: PricingMode,
    val: typeof calcValuation,
    customStr: string
  ): number => {
    if (mode === 'nominal') return initialSharePrice;
    if (mode === 'custom') {
      const parsed = Number(customStr);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : val.assetSharePriceBefore;
    }
    if (mode === 'asset_auto') {
      return val.assetSharePriceBefore;
    }
    return val.sharePriceBefore;
  };

  const simSharePrice = resolveSharePrice(calcPricingMode, calcValuation, calcCustomSharePrice);
  const simAmountNum = Math.max(0, Number(calcAmount) || 0);
  const simSharesEarned = simSharePrice > 0 ? simAmountNum / simSharePrice : 0;
  const simBaseValuation =
    calcPricingMode === 'asset_auto'
      ? summary.assetValuation.netAssetValuation
      : calcValuation.equityBefore;

  const existingPartnerPrevShares =
    calcTargetPartnerId !== '__new__'
      ? summary.rows.find((r) => r.partner.id === calcTargetPartnerId)?.shares || 0
      : 0;
  const simNewTotalShares = calcValuation.totalSharesBefore + simSharesEarned;
  const simNewOwnershipPct =
    simNewTotalShares > 0
      ? ((existingPartnerPrevShares + simSharesEarned) / simNewTotalShares) * 100
      : 0;

  const pModalSharePrice = resolveSharePrice(pPricingMode, pValuation, pCustomSharePrice);
  const pModalAmountNum = Math.max(0, Number(pInitialAmount) || 0);
  const pModalSharesDelta = pModalSharePrice > 0 ? pModalAmountNum / pModalSharePrice : 0;
  const pModalNewOwnershipPct =
    pValuation.totalSharesBefore + pModalSharesDelta > 0
      ? (pModalSharesDelta / (pValuation.totalSharesBefore + pModalSharesDelta)) * 100
      : 0;

  const handleOpenPartnerModal = (partner: Partner | null) => {
    setPartnerModal({ open: true, partner });
    setPName(partner?.name || '');
    setPPhone(partner?.phone || '');
    setPEmail(partner?.email || '');
    setPJoinDate(partner?.joinDate || today);
    setPExitDate(partner?.exitDate || '');
    setPNotes(partner?.notes || '');
    setPInitialAmount('');
    setPPricingMode('asset_auto');
    setPCustomSharePrice('');
    setPPostToSafe(true);
    setPSafeId(activeSafes[0]?.id || db.safes[0]?.id || '');
  };

  const handleSavePartnerModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) {
      showToast('يرجى إدخال اسم الشريك', 'error');
      return;
    }
    setPSubmitting(true);
    try {
      const saved = await savePartner({
        id: partnerModal.partner?.id,
        name: pName.trim(),
        phone: pPhone.trim(),
        email: pEmail.trim(),
        joinDate: pJoinDate || today,
        exitDate: pExitDate.trim() || undefined,
        isActive: !pExitDate.trim(),
        notes: pNotes.trim(),
      });

      if (!partnerModal.partner && pModalAmountNum > 0) {
        const baseVal =
          pPricingMode === 'asset_auto'
            ? summary.assetValuation.netAssetValuation
            : pValuation.equityBefore;
        await savePartnerTransaction({
          partnerId: saved.id,
          type: 'capital_deposit',
          date: pJoinDate || today,
          amount: pModalAmountNum,
          equityBeforeTx: baseVal,
          totalSharesBeforeTx: pValuation.totalSharesBefore,
          sharePriceAtTx: pModalSharePrice,
          postToSafe: pPostToSafe,
          safeId: pPostToSafe ? defaultPartnerSafeId : undefined,
          notes:
            pNotes.trim() ||
            `إيداع رأس مال الدخول بسعر سهم ${formatMoney(pModalSharePrice)}`,
        });
      }

      setPartnerModal({ open: false, partner: null });
    } finally {
      setPSubmitting(false);
    }
  };

  const handleBootstrapFounderShares = async () => {
    const val = summary.assetValuation.netAssetValuation;
    if (val <= 0) {
      showToast('صافي التقييم النهائي يجب أن يكون أكبر من صفر لإصدار أسهم التأسيس', 'error');
      return;
    }
    const name = founderName.trim() || 'المالك الأساسي';
    setBootstrappingFounder(true);
    try {
      const created = await savePartner({
        name,
        phone: '',
        joinDate: founderDate || today,
        notes: 'تأسيس حصص المالك بناءً على التقييم النهائي الفعلي للمنشأة',
      });
      await savePartnerTransaction({
        partnerId: created.id,
        type: 'capital_deposit',
        date: founderDate || today,
        amount: val,
        equityBeforeTx: 0,
        totalSharesBeforeTx: 0,
        sharePriceAtTx: initialSharePrice,
        postToSafe: false,
        notes: `إصدار أسهم التأسيس من التقييم الفعلي (${formatMoney(val)}) بدون ترحيل للخزينة`,
      });
    } finally {
      setBootstrappingFounder(false);
    }
  };

  const handleCalcSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (simAmountNum <= 0) {
      showToast('يرجى إدخال مبلغ صحيح أكبر من صفر', 'error');
      return;
    }
    if (calcTargetPartnerId === '__new__' && !calcNewPartnerName.trim()) {
      showToast('يرجى كتابة اسم الشريك الجديد أو اختيار شريك حالي', 'error');
      return;
    }

    setSubmittingCalc(true);
    try {
      let partnerId = calcTargetPartnerId;
      if (calcTargetPartnerId === '__new__') {
        const created = await savePartner({
          name: calcNewPartnerName.trim(),
          phone: calcNewPartnerPhone.trim(),
          joinDate: calcDate || today,
        });
        partnerId = created.id;
      }

      await savePartnerTransaction({
        partnerId,
        type: 'capital_deposit',
        date: calcDate || today,
        amount: simAmountNum,
        equityBeforeTx: simBaseValuation,
        totalSharesBeforeTx: calcValuation.totalSharesBefore,
        sharePriceAtTx: simSharePrice,
        postToSafe: calcPostToSafe,
        safeId: calcPostToSafe ? defaultSafeId : undefined,
        notes: calcNotes.trim() || `دخول / مساهمة رأسمالية بسعر سهم ${formatMoney(simSharePrice)}`,
      });

      if (calcTargetPartnerId === '__new__') {
        setCalcNewPartnerName('');
        setCalcNewPartnerPhone('');
      }
      setCalcNotes('');
    } finally {
      setSubmittingCalc(false);
    }
  };

  const openTxModal = (partner: Partner, type: PartnerTransactionType) => {
    const snap = summary.rows.find((r) => r.partner.id === partner.id);
    setTxModal({ open: true, partner, type });
    setTxDate(today);
    setTxPricingMode('asset_auto');
    setTxCustomSharePrice('');
    setTxPostToSafe(true);
    setTxSafeId(activeSafes[0]?.id || db.safes[0]?.id || '');
    setTxNotes('');
    if (type === 'profit_withdrawal' && snap && snap.availableProfit > 0) {
      setTxAmount(String(Number(snap.availableProfit.toFixed(2))));
    } else {
      setTxAmount('');
    }
  };

  const txModalSharePrice = resolveSharePrice(txPricingMode, txValuation, txCustomSharePrice);
  const txModalAmountNum = Math.max(0, Number(txAmount) || 0);
  const txModalSharesDelta =
    txModal.type === 'profit_withdrawal' || txModalSharePrice <= 0
      ? 0
      : txModalAmountNum / txModalSharePrice;

  const handleTxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txModal.partner) return;
    if (txModalAmountNum <= 0) {
      showToast('يرجى إدخال مبلغ صحيح أكبر من صفر', 'error');
      return;
    }
    setTxSubmitting(true);
    try {
      await savePartnerTransaction({
        partnerId: txModal.partner.id,
        type: txModal.type,
        date: txDate || today,
        amount: txModalAmountNum,
        equityBeforeTx: txValuation.equityBefore,
        totalSharesBeforeTx: txValuation.totalSharesBefore,
        sharePriceAtTx: txModal.type === 'profit_withdrawal' ? 0 : txModalSharePrice,
        postToSafe: txPostToSafe,
        safeId: txPostToSafe ? defaultTxSafeId : undefined,
        notes: txNotes.trim(),
      });
      setTxModal({ open: false, partner: null, type: 'profit_withdrawal' });
    } finally {
      setTxSubmitting(false);
    }
  };

  const filteredLedger = allTransactions.filter((t) => {
    if (ledgerPartnerFilter && t.partnerId !== ledgerPartnerFilter) return false;
    if (ledgerTypeFilter !== 'all' && t.type !== ledgerTypeFilter) return false;
    return true;
  });

  const shareGrowthPct =
    initialSharePrice > 0
      ? ((summary.currentSharePrice - initialSharePrice) / initialSharePrice) * 100
      : 0;

  return (
    <div className="flex-1 bg-[#F3F4F6] flex flex-col overflow-hidden">
      {/* Header Bar */}
      <div className="bg-white border-b border-slate-300 px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#0B3C5D] text-white flex items-center justify-center shadow-xs">
            <PieChart className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#8E2433]">إدارة الشركاء والأسهم وتوزيع الأرباح</h1>
            <p className="text-xs text-slate-600">
              حساب عدد الأسهم تلقائياً وقت دخول كل شريك ومتابعة الأرباح والعوائد والمسحوبات
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Nominal Share Price Quick Setting */}
          {editingNominal ? (
            <div className="flex items-center gap-1 bg-slate-100 border border-slate-300 px-2 py-1 text-xs">
              <span className="font-bold text-slate-700">السهم التأسيسي:</span>
              <input
                type="number"
                min="1"
                step="any"
                value={nominalInput}
                onChange={(e) => setNominalInput(e.target.value)}
                className="w-20 border border-slate-400 bg-white px-1.5 py-0.5 text-center font-mono-num"
              />
              <button
                type="button"
                onClick={async () => {
                  const val = Number(nominalInput);
                  if (!Number.isFinite(val) || val <= 0) {
                    showToast('يرجى إدخال قيمة موجبة للسهم التأسيسي', 'error');
                    return;
                  }
                  await updateSettings({ initialSharePrice: val });
                  setEditingNominal(false);
                }}
                className="bg-[#12A154] text-white px-2 py-0.5 font-bold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setEditingNominal(false)}
                className="bg-white border border-slate-300 px-1.5 py-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setNominalInput(String(initialSharePrice));
                setEditingNominal(true);
              }}
              className="bg-white hover:bg-slate-50 border border-slate-300 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              title="تعديل القيمة الاسمية للسهم عند التأسيس"
            >
              <Settings2 className="w-4 h-4 text-slate-600" />
              <span>السهم التأسيسي: {formatMoney(initialSharePrice)}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => openTab('reports', 'تقرير الشركاء والأسهم والأرباح', { reportType: 'partners_report' }, true)}
            className="bg-[#0B3C5D] hover:bg-[#092f4a] text-white px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <BarChart3 className="w-4 h-4" />
            <span>تقرير الشركاء خلال مدة</span>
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
            className="bg-[#1B4332] hover:bg-[#143326] text-white px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <PieChart className="w-4 h-4" />
            <span>حالة الشركاء الاستثمارية</span>
          </button>

          <button
            type="button"
            onClick={() => openTab('partner_distributions', 'توزيعات الأرباح الدورية', undefined, true)}
            className="bg-[#B45309] hover:bg-[#92400E] text-white px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Coins className="w-4 h-4" />
            <span>توزيعات الأرباح الدورية</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenPartnerModal(null)}
            className="bg-[#12A154] hover:bg-[#0E8F4B] text-white px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <UserPlus className="w-4 h-4" />
            <span>إضافة شريك</span>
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

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Top KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiCard
            label="صافي رأس المال المستثمر"
            value={formatMoney(summary.totalNetCapital)}
            sub={`إجمالي إيداعات: ${formatMoney(summary.totalInvestedCapital)}`}
            accent="border-t-4 border-t-[#0B3C5D]"
          />
          <KpiCard
            label="إجمالي الأسهم القائمة"
            value={summary.totalShares.toLocaleString('en-US', { maximumFractionDigits: 2 })}
            sub={`عدد الشركاء: ${partners.length}`}
            accent="border-t-4 border-t-[#0284C7]"
          />
          <KpiCard
            label="سعر السهم التلقائي (التقييم النهائي)"
            value={formatMoney(summary.currentSharePrice)}
            sub={`الدفتري: ${formatMoney(summary.bookSharePrice)} | التأسيسي: ${formatMoney(initialSharePrice)} (${shareGrowthPct >= 0 ? '+' : ''}${shareGrowthPct.toFixed(1)}%)`}
            valueClass={shareGrowthPct >= 0 ? 'text-[#12A154]' : 'text-rose-600'}
            accent="border-t-4 border-t-[#12A154]"
          />
          <KpiCard
            label="صافي الأرباح التراكمية"
            value={formatMoney(summary.cumulativeProfit)}
            sub={`المصروف للشركاء: ${formatMoney(summary.totalProfitWithdrawn)}`}
            valueClass={summary.cumulativeProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'}
            accent="border-t-4 border-t-emerald-600"
          />
          <KpiCard
            label="الأرباح المتاحة للسحب"
            value={formatMoney(summary.totalAvailableProfit)}
            sub={`صافي قيمة المنشأة: ${formatMoney(summary.totalEquity)}`}
            accent="border-t-4 border-t-amber-500"
          />
          <KpiCard
            label="التقييم النهائي الفعلي للمنشأة"
            value={formatMoney(summary.assetValuation.netAssetValuation)}
            sub={`مخزون ${formatMoney(summary.assetValuation.inventoryValue)} + خزائن ${formatMoney(summary.assetValuation.safesTotal)} - التزامات ${formatMoney(summary.assetValuation.payablesTotal)}`}
            accent="border-t-4 border-t-purple-600"
          />
        </div>

        {/* Live Automatic Final Valuation Breakdown Panel */}
        <section className="bg-white border border-slate-300 shadow-xs">
          <div className="bg-[#1B4332] text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Building2 className="w-4 h-4 text-[#FAD961]" />
              <span>التقييم النهائي التلقائي لكل شيء موجود بالمنشأة واحتساب قيمة السهم</span>
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <span className="text-emerald-200">أساس تقييم البضاعة:</span>
              <select
                value={summary.assetValuation.inventoryBasis}
                onChange={(e) =>
                  updateSettings({
                    partnerInventoryValuationBasis: e.target.value as
                      | 'avg_cost'
                      | 'last_cost'
                      | 'sale_price',
                  })
                }
                className="bg-white text-slate-900 border border-slate-300 px-2 py-0.5 text-[11px] font-bold"
              >
                <option value="avg_cost">متوسط سعر الشراء (التكلفة)</option>
                <option value="last_cost">آخر سعر شراء</option>
                <option value="sale_price">سعر البيع</option>
              </select>
            </div>
          </div>

          <div className="p-4 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
              <div className="bg-emerald-50/60 border border-emerald-200 p-2.5">
                <div className="text-[11px] font-bold text-slate-600">(+) البضاعة بالمخازن</div>
                <div className="text-base font-extrabold font-mono-num text-emerald-800 mt-0.5">
                  {formatMoney(summary.assetValuation.inventoryValue)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {summary.assetValuation.inventoryItemsCount} صنف ({summary.assetValuation.inventoryTotalUnits.toLocaleString('en-US', { maximumFractionDigits: 1 })} وحدة)
                </div>
              </div>

              <div className="bg-sky-50/60 border border-sky-200 p-2.5">
                <div className="text-[11px] font-bold text-slate-600">(+) رصيد الخزائن والبنوك</div>
                <div className="text-base font-extrabold font-mono-num text-sky-900 mt-0.5">
                  {formatMoney(summary.assetValuation.safesTotal)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {db.safes.length} خزينة / حساب بنكي
                </div>
              </div>

              <div className="bg-teal-50/60 border border-teal-200 p-2.5">
                <div className="text-[11px] font-bold text-slate-600">(+) مستحقات لنا (العملاء)</div>
                <div className="text-base font-extrabold font-mono-num text-teal-800 mt-0.5">
                  {formatMoney(summary.assetValuation.receivablesTotal)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {summary.assetValuation.receivablesAccountsCount} حساب مدين
                </div>
              </div>

              <div className="bg-indigo-50/60 border border-indigo-200 p-2.5">
                <div className="text-[11px] font-bold text-slate-600">(+) أقساط متبقية للتحصيل</div>
                <div className="text-base font-extrabold font-mono-num text-indigo-800 mt-0.5">
                  {formatMoney(summary.assetValuation.installmentsReceivableTotal)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {(db.installments || []).length} عقد تقسيط
                </div>
              </div>

              <div className="bg-rose-50/70 border border-rose-200 p-2.5">
                <div className="text-[11px] font-bold text-rose-800">(-) ناس ليها فلوس (علينا)</div>
                <div className="text-base font-extrabold font-mono-num text-rose-700 mt-0.5">
                  - {formatMoney(summary.assetValuation.payablesTotal)}
                </div>
                <div className="text-[10px] text-rose-600 mt-0.5">
                  {summary.assetValuation.payablesAccountsCount} مورد / دائن
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-300 p-2.5">
                <div className="text-[11px] font-bold text-slate-600 flex items-center justify-between">
                  <span>(+/-) تسويات / أصول أخرى</span>
                  {!editingValuationAdj && (
                    <button
                      type="button"
                      onClick={() => {
                        setValuationAdjInput(String(summary.assetValuation.valuationAdjustment || 0));
                        setEditingValuationAdj(true);
                      }}
                      className="text-[#0284C7] hover:underline text-[10px] font-bold cursor-pointer"
                    >
                      تعديل
                    </button>
                  )}
                </div>
                {editingValuationAdj ? (
                  <div className="flex items-center gap-1 mt-1">
                    <input
                      type="number"
                      step="any"
                      dir="ltr"
                      value={valuationAdjInput}
                      onChange={(e) => setValuationAdjInput(e.target.value)}
                      className="w-full border border-slate-400 px-1.5 py-0.5 text-xs font-mono-num bg-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await updateSettings({
                          partnerValuationAdjustment: Number(valuationAdjInput) || 0,
                        });
                        setEditingValuationAdj(false);
                      }}
                      className="bg-[#12A154] text-white px-1.5 py-0.5 text-[10px] font-bold cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="text-base font-extrabold font-mono-num text-slate-800 mt-0.5">
                      {formatMoney(summary.assetValuation.valuationAdjustment)}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      تجهيزات / شهرة / مصروفات مستحقة
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Final Valuation Result Strip */}
            <div className="bg-[#F8FAFC] border border-slate-300 px-4 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex flex-wrap items-center gap-6">
                <div>
                  <span className="text-slate-600 font-semibold">(=) التقييم النهائي الصافي للمنشأة: </span>
                  <span className="text-base font-extrabold font-mono-num text-[#1B4332]">
                    {formatMoney(summary.assetValuation.netAssetValuation)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-600 font-semibold">÷ إجمالي الأسهم القائمة: </span>
                  <span className="font-mono-num font-bold text-[#0B3C5D]">
                    {summary.totalShares.toLocaleString('en-US', { maximumFractionDigits: 2 })} سهم
                  </span>
                </div>
              </div>
              <div className="bg-[#ECFDF5] border border-[#12A154] px-3.5 py-1.5 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#12A154]" />
                <span className="font-bold text-[#065F46]">سعر السهم التلقائي الآن:</span>
                <span className="text-base font-extrabold font-mono-num text-[#12A154]">
                  {formatMoney(summary.assetSharePrice)}
                </span>
              </div>
            </div>

            {/* Bootstrap Founding Shares Notice when store already has inventory/balances but 0 shares */}
            {summary.totalShares <= 0.00001 && summary.assetValuation.netAssetValuation > 0 && (
              <div className="bg-amber-50 border border-amber-300 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="font-bold text-amber-900">
                    تنبيه تأسيسي: المنشأة تحتوي بالفعل على بضاعة وأرصدة بقيمة صافية{' '}
                    <span className="font-mono-num">{formatMoney(summary.assetValuation.netAssetValuation)}</span>{' '}
                    ولم تُسجّل أسهم المالك/المؤسسين الحاليين بعد!
                  </div>
                  <div className="text-[11px] text-amber-800">
                    سجّل حصص المالك الحالي أولاً (ما يعادل{' '}
                    <strong className="font-mono-num">
                      {(summary.assetValuation.netAssetValuation / initialSharePrice).toLocaleString('en-US', {
                        maximumFractionDigits: 2,
                      })}{' '}
                      سهم
                    </strong>{' '}
                    بسعر {formatMoney(initialSharePrice)}) حتى يدخل أي شريك جديد بالسعر الفعلي العادل ولا يشارك في الأصول السابقة.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={founderName}
                    onChange={(e) => setFounderName(e.target.value)}
                    placeholder="اسم المالك الأساسي"
                    className="border border-amber-400 bg-white px-2.5 py-1 text-xs font-semibold w-36"
                  />
                  <input
                    type="date"
                    value={founderDate}
                    onChange={(e) => setFounderDate(e.target.value)}
                    className="border border-amber-400 bg-white px-2 py-1 text-xs font-mono-num"
                  />
                  <button
                    type="button"
                    disabled={bootstrappingFounder}
                    onClick={handleBootstrapFounderShares}
                    className="bg-amber-600 hover:bg-amber-700 text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {bootstrappingFounder ? 'جارٍ الاعتماد...' : 'اعتماد أسهم المالك بالتقييم الحالي'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Interactive Entry & Share Calculator */}
        <section className="bg-white border border-slate-300 shadow-xs">
          <div className="bg-[#0B3C5D] text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Calculator className="w-4 h-4 text-emerald-300" />
              <span>حاسبة دخول شريك جديد / زيادة رأس المال (المبلغ يعمل كام سهم وقت الدخول)</span>
            </div>
            <span className="text-[11px] text-sky-100">
              يظهر سعر السهم تلقائياً حسب التقييم النهائي لكل شيء موجود، ويُحاسب الشريك الجديد من بداية دخوله فقط
            </span>
          </div>

          <form onSubmit={handleCalcSubmit} className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Inputs side */}
            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">الشريك</label>
                <select
                  value={calcTargetPartnerId}
                  onChange={(e) => setCalcTargetPartnerId(e.target.value)}
                  className="w-full border border-slate-300 px-2.5 py-1.5 bg-white font-semibold"
                >
                  <option value="__new__">+ شريك جديد (إضافة فورية)</option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      #{p.codeNumber} - {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {calcTargetPartnerId === '__new__' && (
                <>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">اسم الشريك الجديد *</label>
                    <input
                      type="text"
                      value={calcNewPartnerName}
                      onChange={(e) => setCalcNewPartnerName(e.target.value)}
                      placeholder="مثال: م. محمد علي"
                      className="w-full border border-slate-300 px-2.5 py-1.5 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">رقم الهاتف</label>
                    <input
                      type="text"
                      value={calcNewPartnerPhone}
                      onChange={(e) => setCalcNewPartnerPhone(e.target.value)}
                      placeholder="010..."
                      className="w-full border border-slate-300 px-2.5 py-1.5 bg-white font-mono-num"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">مبلغ الدخول / المساهمة *</label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={calcAmount}
                  onChange={(e) => setCalcAmount(e.target.value)}
                  className="w-full border border-slate-400 px-2.5 py-1.5 bg-white font-mono-num font-bold text-emerald-800"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">تاريخ الدخول</label>
                <input
                  type="date"
                  value={calcDate}
                  onChange={(e) => setCalcDate(e.target.value)}
                  className="w-full border border-slate-300 px-2.5 py-1.5 bg-white font-mono-num"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">طريقة تسعير السهم وقت الدخول</label>
                <select
                  value={calcPricingMode}
                  onChange={(e) => setCalcPricingMode(e.target.value as PricingMode)}
                  className="w-full border border-slate-300 px-2 py-1.5 bg-white"
                >
                  <option value="asset_auto">التقييم النهائي التلقائي (بضاعة + خزائن + لنا - علينا)</option>
                  <option value="book_auto">التقييم الدفتري (رأس المال + الأرباح المسجلة)</option>
                  <option value="nominal">القيمة التأسيسية ({formatMoney(initialSharePrice)})</option>
                  <option value="custom">سعر سهم متفق عليه يدوياً</option>
                </select>
              </div>

              {calcPricingMode === 'custom' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">سعر السهم المتفق عليه</label>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={calcCustomSharePrice}
                    onChange={(e) => setCalcCustomSharePrice(e.target.value)}
                    placeholder={String(calcValuation.sharePriceBefore)}
                    className="w-full border border-amber-400 px-2.5 py-1.5 bg-amber-50 font-mono-num font-bold"
                  />
                </div>
              )}

              <div className="sm:col-span-2 flex flex-wrap items-center gap-3 pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={calcPostToSafe}
                    onChange={(e) => setCalcPostToSafe(e.target.checked)}
                    className="w-4 h-4 accent-[#12A154]"
                  />
                  <span>ترحيل المبلغ للخزينة تلقائياً</span>
                </label>
                {calcPostToSafe && (
                  <select
                    value={defaultSafeId}
                    onChange={(e) => setCalcSafeId(e.target.value)}
                    className="border border-slate-300 px-2.5 py-1 bg-white text-xs"
                  >
                    {db.safes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({formatMoney(s.balance)})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="sm:col-span-2 md:col-span-3">
                <input
                  type="text"
                  value={calcNotes}
                  onChange={(e) => setCalcNotes(e.target.value)}
                  placeholder="ملاحظات العملية (اختياري)..."
                  className="w-full border border-slate-300 px-2.5 py-1.5 bg-white text-xs"
                />
              </div>
            </div>

            {/* Live Calculation Preview Panel */}
            <div className="lg:col-span-4 bg-[#ECFDF5] border border-[#12A154] p-3.5 space-y-2.5 text-xs">
              <div className="font-bold text-[#065F46] border-b border-emerald-200 pb-1.5 flex items-center justify-between">
                <span>نتيجة الحساب الفوري وقت الدخول</span>
                <span className="font-mono-num text-[11px]">{formatDisplayDate(calcDate)}</span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="bg-white/80 p-2 border border-emerald-200">
                  <div className="text-slate-500">
                    {calcPricingMode === 'asset_auto'
                      ? 'التقييم النهائي الفعلي للمنشأة'
                      : 'التقييم الدفتري قبل الدخول'}
                  </div>
                  <div className="font-mono-num font-bold text-slate-900 text-sm">
                    {formatMoney(simBaseValuation)}
                  </div>
                </div>
                <div className="bg-white/80 p-2 border border-emerald-200">
                  <div className="text-slate-500">الأسهم القائمة قبله</div>
                  <div className="font-mono-num font-bold text-slate-900 text-sm">
                    {calcValuation.totalSharesBefore.toLocaleString('en-US', { maximumFractionDigits: 2 })} سهم
                  </div>
                </div>
              </div>

              <div className="bg-white p-2.5 border border-emerald-300 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-semibold">سعر السهم التلقائي وقت الدخول:</span>
                  <span className="font-mono-num font-bold text-slate-900">
                    {formatMoney(simSharePrice)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm border-t border-slate-100 pt-1.5">
                  <span className="font-bold text-[#065F46]">المبلغ يعمل كام سهم:</span>
                  <span className="font-mono-num font-extrabold text-[#12A154] text-base">
                    {simSharesEarned.toLocaleString('en-US', { maximumFractionDigits: 2 })} سهم
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 pt-1.5">
                  <span className="text-slate-600 font-semibold">نسبة الملكية بعد الدخول:</span>
                  <span className="font-mono-num font-bold text-[#0B3C5D]">
                    {simNewOwnershipPct.toFixed(2)}%
                  </span>
                </div>
              </div>

              <div className="text-[11px] text-[#065F46] bg-white/70 border border-emerald-200 px-2.5 py-1.5">
                يبدأ حساب أرباح هذا الشريك تلقائياً من تاريخ ولحظة دخوله فقط (<strong>{formatDisplayDate(calcDate)}</strong>) دون احتساب أي أرباح أو خسائر سابقة.
              </div>

              <button
                type="submit"
                disabled={submittingCalc || simAmountNum <= 0}
                className="w-full bg-[#12A154] hover:bg-[#0E8F4B] disabled:opacity-50 text-white py-2 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>{submittingCalc ? 'جارى الحفظ...' : 'اعتماد وإضافة الحصة / الأسهم'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Tabs Switch: Partners Overview vs Transactions Ledger */}
        <div className="bg-white border border-slate-300 shadow-xs">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-300 bg-slate-50 px-3 pt-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveViewTab('partners')}
                className={`px-4 py-2 text-xs font-bold border border-b-0 cursor-pointer flex items-center gap-1.5 ${
                  activeViewTab === 'partners'
                    ? 'bg-white text-[#0B3C5D] border-slate-300'
                    : 'bg-slate-200/70 text-slate-600 border-transparent hover:bg-slate-200'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>الشركاء وحصصهم الحالية ({summary.rows.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveViewTab('ledger')}
                className={`px-4 py-2 text-xs font-bold border border-b-0 cursor-pointer flex items-center gap-1.5 ${
                  activeViewTab === 'ledger'
                    ? 'bg-white text-[#0B3C5D] border-slate-300'
                    : 'bg-slate-200/70 text-slate-600 border-transparent hover:bg-slate-200'
                }`}
              >
                <Coins className="w-4 h-4" />
                <span>سجل حركات رأس المال والأرباح ({allTransactions.length})</span>
              </button>
            </div>

            {activeViewTab === 'ledger' && (
              <div className="flex items-center gap-2 pb-1.5 text-xs">
                <select
                  value={ledgerPartnerFilter}
                  onChange={(e) => setLedgerPartnerFilter(e.target.value)}
                  className="border border-slate-300 px-2 py-1 bg-white"
                >
                  <option value="">كل الشركاء</option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={ledgerTypeFilter}
                  onChange={(e) => setLedgerTypeFilter(e.target.value as 'all' | PartnerTransactionType)}
                  className="border border-slate-300 px-2 py-1 bg-white"
                >
                  <option value="all">كل الحركات</option>
                  <option value="capital_deposit">إيداع رأس مال / أسهم</option>
                  <option value="profit_withdrawal">سحب من الأرباح</option>
                  <option value="capital_withdrawal">تخارج / سحب أسهم</option>
                </select>
              </div>
            )}
          </div>

          {activeViewTab === 'partners' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[1100px]">
                <thead className="bg-[#F8FAFC] border-b border-slate-300 text-slate-800 font-bold">
                  <tr>
                    <th className="p-2.5 border-l border-slate-200 text-center w-14">م</th>
                    <th className="p-2.5 border-l border-slate-200 text-right min-w-[170px]">اسم الشريك</th>
                    <th className="p-2.5 border-l border-slate-200 text-center">تاريخ الانضمام</th>
                    <th className="p-2.5 border-l border-slate-200 text-center">صافي رأس المال</th>
                    <th className="p-2.5 border-l border-slate-200 text-center">عدد الأسهم</th>
                    <th className="p-2.5 border-l border-slate-200 text-center">متوسط سعر السهم</th>
                    <th className="p-2.5 border-l border-slate-200 text-center min-w-[130px]">نسبة الملكية %</th>
                    <th className="p-2.5 border-l border-slate-200 text-center">الأرباح المكتسبة</th>
                    <th className="p-2.5 border-l border-slate-200 text-center">العائد ROI %</th>
                    <th className="p-2.5 border-l border-slate-200 text-center">مسحوبات الأرباح</th>
                    <th className="p-2.5 border-l border-slate-200 text-center">صافي ربح متاح للسحب</th>
                    <th className="p-2.5 border-l border-slate-200 text-center">القيمة الحالية للحصة</th>
                    <th className="p-2.5 text-center min-w-[210px]">إجراءات سريعة</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.rows.length === 0 ? (
                    <tr>
                      <td colSpan={13} className="p-10 text-center text-slate-500 text-sm">
                        لا يوجد شركاء مسجلون بعد — استخدم حاسبة الدخول بالأعلى أو زر "إضافة شريك" للبدء.
                      </td>
                    </tr>
                  ) : (
                    summary.rows.map((row, idx) => {
                      const color = PARTNER_COLORS[idx % PARTNER_COLORS.length];
                      return (
                        <tr key={row.partner.id} className="border-b border-slate-200 hover:bg-emerald-50/40">
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {row.partner.codeNumber}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-right">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-2.5 h-2.5 rounded-xs shrink-0"
                                style={{ backgroundColor: color }}
                              />
                              <div>
                                <div className="font-bold text-slate-900">{row.partner.name}</div>
                                {row.partner.phone && (
                                  <div className="text-[11px] text-slate-500 font-mono-num">
                                    {row.partner.phone}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            <div>{formatDisplayDate(row.firstEntryDate)}</div>
                            {row.partner.exitDate ? (
                              <div className="text-[10px] text-rose-700 font-bold">
                                خروج: {formatDisplayDate(row.partner.exitDate)}
                              </div>
                            ) : (
                              <div className="text-[10px] text-slate-400">بدء المحاسبة</div>
                            )}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold">
                            {formatMoney(row.netCapital)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold text-[#0B3C5D]">
                            {row.shares.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatMoney(row.avgEntrySharePrice)}
                          </td>
                          <td className="p-2 border-l border-slate-200">
                            <div className="flex items-center gap-1.5">
                              <div className="flex-1 h-2 bg-slate-200 overflow-hidden">
                                <div
                                  className="h-full"
                                  style={{
                                    width: `${Math.min(100, Math.max(0, row.ownershipPercent))}%`,
                                    backgroundColor: color,
                                  }}
                                />
                              </div>
                              <span className="font-mono-num font-bold w-12 text-left">
                                {row.ownershipPercent.toFixed(2)}%
                              </span>
                            </div>
                          </td>
                          <td
                            className={`p-2 border-l border-slate-200 text-center font-mono-num font-bold ${
                              row.earnedProfitToDate >= 0 ? 'text-emerald-700' : 'text-rose-600'
                            }`}
                          >
                            {formatMoney(row.earnedProfitToDate)}
                          </td>
                          <td
                            className={`p-2 border-l border-slate-200 text-center font-mono-num font-bold ${
                              row.roiToDatePercent >= 0 ? 'text-emerald-700' : 'text-rose-600'
                            }`}
                          >
                            {row.roiToDatePercent.toFixed(2)}%
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num text-amber-700">
                            {formatMoney(row.profitWithdrawnToDate)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold text-[#0284C7]">
                            {formatMoney(row.availableProfit)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num font-extrabold text-slate-900">
                            {formatMoney(row.currentStakeValue)}
                          </td>
                          <td className="p-2 text-center">
                            <div className="flex items-center justify-center gap-1 flex-wrap">
                              <button
                                type="button"
                                onClick={() => openTxModal(row.partner, 'capital_deposit')}
                                title="زيادة حصة / إيداع رأس مال"
                                className="bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 px-2 py-1 text-[11px] font-bold flex items-center gap-0.5 cursor-pointer"
                              >
                                <ArrowDownLeft className="w-3 h-3" />
                                <span>إيداع</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openTxModal(row.partner, 'profit_withdrawal')}
                                title="صرف من الأرباح"
                                className="bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 px-2 py-1 text-[11px] font-bold flex items-center gap-0.5 cursor-pointer"
                              >
                                <ArrowUpRight className="w-3 h-3" />
                                <span>صرف أرباح</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openTxModal(row.partner, 'capital_withdrawal')}
                                title="تخارج / سحب أسهم"
                                className="bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 px-2 py-1 text-[11px] font-bold cursor-pointer"
                              >
                                تخارج
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openTab(
                                    'reports',
                                    'تقرير حالة الشركاء الاستثمارية',
                                    { reportType: 'partners_investment_status', partnerId: row.partner.id },
                                    true
                                  )
                                }
                                title="تقرير الحالة الاستثمارية لهذا الشريك"
                                className="bg-sky-50 hover:bg-sky-100 border border-sky-300 text-[#0B3C5D] p-1 cursor-pointer"
                              >
                                <BarChart3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenPartnerModal(row.partner)}
                                title="تعديل بيانات الشريك"
                                className="bg-white hover:bg-slate-100 border border-slate-300 p-1 cursor-pointer"
                              >
                                <FileEdit className="w-3.5 h-3.5 text-slate-600" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePartner(row.partner)}
                                title="حذف الشريك"
                                className="bg-white hover:bg-rose-50 border border-slate-300 p-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {summary.rows.length > 0 && (
                  <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-extrabold text-slate-900">
                    <tr>
                      <td colSpan={3} className="p-2.5 text-right border-l border-slate-200">
                        الإجمالي العام ({summary.rows.length} شريك)
                      </td>
                      <td className="p-2.5 text-center font-mono-num border-l border-slate-200">
                        {formatMoney(summary.totalNetCapital)}
                      </td>
                      <td className="p-2.5 text-center font-mono-num border-l border-slate-200">
                        {summary.totalShares.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                      </td>
                      <td className="p-2.5 text-center font-mono-num border-l border-slate-200">
                        {formatMoney(summary.currentSharePrice)}
                      </td>
                      <td className="p-2.5 text-center font-mono-num border-l border-slate-200">100.00%</td>
                      <td className="p-2.5 text-center font-mono-num text-emerald-700 border-l border-slate-200">
                        {formatMoney(summary.cumulativeProfit)}
                      </td>
                      <td className="p-2.5 text-center font-mono-num border-l border-slate-200">
                        {summary.totalNetCapital > 0
                          ? `${((summary.cumulativeProfit / summary.totalNetCapital) * 100).toFixed(2)}%`
                          : '0.00%'}
                      </td>
                      <td className="p-2.5 text-center font-mono-num text-amber-700 border-l border-slate-200">
                        {formatMoney(summary.totalProfitWithdrawn)}
                      </td>
                      <td className="p-2.5 text-center font-mono-num text-[#0284C7] border-l border-slate-200">
                        {formatMoney(summary.totalAvailableProfit)}
                      </td>
                      <td className="p-2.5 text-center font-mono-num border-l border-slate-200">
                        {formatMoney(summary.totalEquity)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[960px]">
                <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold">
                  <tr>
                    <th className="p-2.5 border-l border-slate-200 text-center w-16">رقم</th>
                    <th className="p-2.5 border-l border-slate-200 text-center">التاريخ</th>
                    <th className="p-2.5 border-l border-slate-200 text-right">الشريك</th>
                    <th className="p-2.5 border-l border-slate-200 text-center">نوع الحركة</th>
                    <th className="p-2.5 border-l border-slate-200 text-center">المبلغ</th>
                    <th className="p-2.5 border-l border-slate-200 text-center">سعر السهم وقتها</th>
                    <th className="p-2.5 border-l border-slate-200 text-center">تغير الأسهم</th>
                    <th className="p-2.5 border-l border-slate-200 text-center">الخزينة المرتبطة</th>
                    <th className="p-2.5 border-l border-slate-200 text-right">ملاحظات</th>
                    <th className="p-2.5 text-center w-16">حذف</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLedger.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="p-8 text-center text-slate-400">
                        لا توجد حركات مسجلة مطابقة للتصفية
                      </td>
                    </tr>
                  ) : (
                    filteredLedger.map((tx) => {
                      const typeLabel =
                        tx.type === 'capital_deposit'
                          ? 'إيداع رأس مال / شراء أسهم'
                          : tx.type === 'capital_withdrawal'
                            ? 'تخارج / استرداد أسهم'
                            : 'صرف من الأرباح';
                      const badgeCls =
                        tx.type === 'capital_deposit'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : tx.type === 'capital_withdrawal'
                            ? 'bg-rose-100 text-rose-800 border-rose-300'
                            : 'bg-amber-100 text-amber-800 border-amber-300';
                      return (
                        <tr key={tx.id} className="border-b border-slate-200 hover:bg-slate-50">
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            #{tx.transactionNumber}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatDisplayDate(tx.date)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-right font-bold">
                            {tx.partnerName}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center">
                            <span className={`px-2 py-0.5 text-[11px] font-bold border ${badgeCls}`}>
                              {typeLabel}
                            </span>
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold">
                            {formatMoney(tx.amount)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {tx.sharePriceAtTx > 0 ? formatMoney(tx.sharePriceAtTx) : '—'}
                          </td>
                          <td
                            className={`p-2 border-l border-slate-200 text-center font-mono-num font-bold ${
                              tx.sharesDelta > 0
                                ? 'text-emerald-700'
                                : tx.sharesDelta < 0
                                  ? 'text-rose-600'
                                  : 'text-slate-400'
                            }`}
                          >
                            {tx.sharesDelta > 0
                              ? `+${tx.sharesDelta.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
                              : tx.sharesDelta < 0
                                ? tx.sharesDelta.toLocaleString('en-US', { maximumFractionDigits: 2 })
                                : '0'}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center">
                            {tx.safeName || 'قيد دفتري فقط'}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-right text-slate-600">
                            {tx.notes || '—'}
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTx(tx)}
                              className="p-1 text-rose-600 hover:bg-rose-50 border border-slate-200 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Partner Modal */}
      {partnerModal.open && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleSavePartnerModal}
            className="bg-white w-full max-w-lg border border-slate-400 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
          >
            <div className="bg-[#0B3C5D] text-white px-4 py-2.5 flex items-center justify-between text-sm font-bold shrink-0">
              <span>{partnerModal.partner ? 'تعديل بيانات الشريك' : 'إضافة شريك جديد وإيداع رأس المال'}</span>
              <button
                type="button"
                onClick={() => setPartnerModal({ open: false, partner: null })}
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
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  className="w-full border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">رقم الهاتف</label>
                  <input
                    type="text"
                    value={pPhone}
                    onChange={(e) => setPPhone(e.target.value)}
                    className="w-full border border-slate-300 px-3 py-1.5 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">تاريخ الدخول للشراكة</label>
                  <input
                    type="date"
                    value={pJoinDate}
                    onChange={(e) => setPJoinDate(e.target.value)}
                    className="w-full border border-slate-300 px-3 py-1.5 font-mono-num"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">تاريخ الخروج (إن تخارج)</label>
                  <div className="flex items-center gap-1">
                    <input
                      type="date"
                      value={pExitDate}
                      onChange={(e) => setPExitDate(e.target.value)}
                      className="w-full border border-slate-300 px-3 py-1.5 font-mono-num"
                    />
                    {pExitDate && (
                      <button
                        type="button"
                        onClick={() => setPExitDate('')}
                        title="مسح تاريخ الخروج"
                        className="border border-slate-300 px-2 py-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block font-bold mb-1">البريد الإلكتروني</label>
                  <input
                    type="email"
                    value={pEmail}
                    onChange={(e) => setPEmail(e.target.value)}
                    className="w-full border border-slate-300 px-3 py-1.5"
                  />
                </div>
              </div>

              {/* Embedded Initial Capital & Shares Section for New Partner */}
              {!partnerModal.partner && (
                <div className="bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                    <span className="font-bold text-[#0B3C5D]">إيداع رأس مال / شراء أسهم وقت الدخول</span>
                    <span className="text-[11px] text-slate-500">يُحسب من تاريخ الدخول أعلاه</span>
                  </div>

                  <div>
                    <label className="block font-bold mb-1">مبلغ الدخول / رأس المال (اختياري)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={pInitialAmount}
                      onChange={(e) => setPInitialAmount(e.target.value)}
                      placeholder="اتركه فارغاً لإضافة الشريك فقط أو أدخل المبلغ لحساب الأسهم"
                      className="w-full border border-slate-400 px-3 py-1.5 bg-white font-mono-num font-bold text-emerald-800"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold mb-1">طريقة تسعير السهم</label>
                      <select
                        value={pPricingMode}
                        onChange={(e) => setPPricingMode(e.target.value as PricingMode)}
                        className="w-full border border-slate-300 px-2 py-1.5 bg-white"
                      >
                        <option value="asset_auto">التقييم النهائي التلقائي (بضاعة + خزائن + لنا - علينا)</option>
                        <option value="book_auto">التقييم الدفتري التلقائي</option>
                        <option value="nominal">القيمة التأسيسية ({formatMoney(initialSharePrice)})</option>
                        <option value="custom">سعر سهم يدوي</option>
                      </select>
                    </div>
                    {pPricingMode === 'custom' ? (
                      <div>
                        <label className="block font-bold mb-1">سعر السهم اليدوي</label>
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={pCustomSharePrice}
                          onChange={(e) => setPCustomSharePrice(e.target.value)}
                          placeholder={String(pValuation.assetSharePriceBefore)}
                          className="w-full border border-amber-400 px-2.5 py-1.5 font-mono-num bg-amber-50"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block font-bold mb-1">سعر السهم المحسوب</label>
                        <div className="border border-slate-200 bg-white px-2.5 py-1.5 font-mono-num font-bold">
                          {formatMoney(pModalSharePrice)}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-slate-200 font-bold">
                    <span>عدد الأسهم المقابلة للمبلغ:</span>
                    <span className="font-mono-num text-[#12A154]">
                      +{pModalSharesDelta.toLocaleString('en-US', { maximumFractionDigits: 2 })} سهم
                      {pModalAmountNum > 0 && ` (${pModalNewOwnershipPct.toFixed(2)}%)`}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={pPostToSafe}
                        onChange={(e) => setPPostToSafe(e.target.checked)}
                        className="w-4 h-4 accent-[#12A154]"
                      />
                      <span>إيداع المبلغ في الخزينة تلقائياً</span>
                    </label>
                    {pPostToSafe && (
                      <select
                        value={defaultPartnerSafeId}
                        onChange={(e) => setPSafeId(e.target.value)}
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
              )}

              <div>
                <label className="block font-bold mb-1">ملاحظات</label>
                <textarea
                  rows={2}
                  value={pNotes}
                  onChange={(e) => setPNotes(e.target.value)}
                  className="w-full border border-slate-300 px-3 py-1.5"
                />
              </div>
            </div>
            <div className="bg-slate-50 px-4 py-2.5 border-t border-slate-200 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPartnerModal({ open: false, partner: null })}
                className="bg-white border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={pSubmitting}
                className="bg-[#12A154] text-white px-5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {pSubmitting ? 'جارى الحفظ...' : 'حفظ'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Partner Transaction Modal */}
      {txModal.open && txModal.partner && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <form
            onSubmit={handleTxSubmit}
            className="bg-white w-full max-w-lg border border-slate-400 shadow-2xl overflow-hidden"
          >
            <div className="bg-[#0B3C5D] text-white px-4 py-2.5 flex items-center justify-between text-sm font-bold">
              <span>
                {txModal.type === 'capital_deposit'
                  ? `إيداع رأس مال / شراء أسهم - ${txModal.partner.name}`
                  : txModal.type === 'capital_withdrawal'
                    ? `تخارج / استرداد أسهم - ${txModal.partner.name}`
                    : `صرف أرباح للشريك - ${txModal.partner.name}`}
              </span>
              <button
                type="button"
                onClick={() => setTxModal({ open: false, partner: null, type: 'profit_withdrawal' })}
                className="cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold">المبلغ *</label>
                    {txModal.type === 'capital_withdrawal' && (() => {
                      const snap = summary.rows.find((r) => r.partner.id === txModal.partner?.id);
                      if (!snap || snap.shares <= 0.0001) return null;
                      const fullExitAmt = Number((snap.shares * txModalSharePrice).toFixed(2));
                      return (
                        <button
                          type="button"
                          onClick={() => setTxAmount(String(fullExitAmt))}
                          className="text-[10px] font-bold text-rose-700 hover:underline cursor-pointer"
                        >
                          تصفية وتخارج كامل (100%)
                        </button>
                      );
                    })()}
                  </div>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    autoFocus
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="w-full border border-slate-400 px-3 py-1.5 font-mono-num font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">التاريخ</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full border border-slate-300 px-3 py-1.5 font-mono-num"
                  />
                </div>
              </div>

              {txModal.type !== 'profit_withdrawal' && (
                <div className="bg-slate-50 border border-slate-200 p-3 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold mb-1">طريقة تسعير السهم</label>
                      <select
                        value={txPricingMode}
                        onChange={(e) => setTxPricingMode(e.target.value as PricingMode)}
                        className="w-full border border-slate-300 px-2 py-1.5 bg-white"
                      >
                        <option value="asset_auto">التقييم النهائي التلقائي (بضاعة + خزائن + لنا - علينا)</option>
                        <option value="book_auto">التقييم الدفتري التلقائي</option>
                        <option value="nominal">القيمة التأسيسية ({formatMoney(initialSharePrice)})</option>
                        <option value="custom">سعر سهم يدوي</option>
                      </select>
                    </div>
                    {txPricingMode === 'custom' ? (
                      <div>
                        <label className="block font-bold mb-1">سعر السهم اليدوي</label>
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={txCustomSharePrice}
                          onChange={(e) => setTxCustomSharePrice(e.target.value)}
                          placeholder={String(txValuation.assetSharePriceBefore)}
                          className="w-full border border-amber-400 px-2.5 py-1.5 font-mono-num bg-amber-50"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block font-bold mb-1">سعر السهم المحسوب</label>
                        <div className="border border-slate-200 bg-white px-2.5 py-1.5 font-mono-num font-bold">
                          {formatMoney(txModalSharePrice)}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200 font-bold">
                    <span>عدد الأسهم المقابلة للمبلغ:</span>
                    <span className="font-mono-num text-[#12A154]">
                      {txModal.type === 'capital_withdrawal' ? '-' : '+'}
                      {txModalSharesDelta.toLocaleString('en-US', { maximumFractionDigits: 2 })} سهم
                    </span>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={txPostToSafe}
                    onChange={(e) => setTxPostToSafe(e.target.checked)}
                    className="w-4 h-4 accent-[#12A154]"
                  />
                  <span>
                    {txModal.type === 'capital_deposit'
                      ? 'إيداع المبلغ في الخزينة تلقائياً'
                      : 'خصم المبلغ من الخزينة تلقائياً'}
                  </span>
                </label>
                {txPostToSafe && (
                  <select
                    value={defaultTxSafeId}
                    onChange={(e) => setTxSafeId(e.target.value)}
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

              <div>
                <label className="block font-bold mb-1">ملاحظات</label>
                <input
                  type="text"
                  value={txNotes}
                  onChange={(e) => setTxNotes(e.target.value)}
                  className="w-full border border-slate-300 px-3 py-1.5"
                />
              </div>
            </div>

            <div className="bg-slate-50 px-4 py-2.5 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTxModal({ open: false, partner: null, type: 'profit_withdrawal' })}
                className="bg-white border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={txSubmitting}
                className="bg-[#12A154] text-white px-5 py-1.5 text-xs font-bold cursor-pointer"
              >
                {txSubmitting ? 'جارى التنفيذ...' : 'تأكيد وحفظ'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Partner */}
      {confirmDeletePartner && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-sm border border-slate-400 shadow-2xl p-5 space-y-4">
            <h3 className="font-bold text-base text-rose-700">تأكيد حذف الشريك</h3>
            <p className="text-sm text-slate-700">
              هل تريد حذف الشريك <span className="font-bold">"{confirmDeletePartner.name}"</span>؟
              (يشترط عدم وجود حركات مسجلة له).
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeletePartner(null)}
                className="bg-slate-100 border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await deletePartner(confirmDeletePartner.id);
                  } finally {
                    setConfirmDeletePartner(null);
                  }
                }}
                className="bg-rose-600 text-white px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                حذف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Transaction */}
      {confirmDeleteTx && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-sm border border-slate-400 shadow-2xl p-5 space-y-4">
            <h3 className="font-bold text-base text-rose-700">تأكيد حذف الحركة</h3>
            <p className="text-sm text-slate-700">
              سيتم حذف الحركة #{confirmDeleteTx.transactionNumber} الخاصة بالشريك{' '}
              <span className="font-bold">{confirmDeleteTx.partnerName}</span> وعكس أثرها على الخزينة إن وجد.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteTx(null)}
                className="bg-slate-100 border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deletePartnerTransaction(confirmDeleteTx.id);
                  setConfirmDeleteTx(null);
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

function KpiCard({
  label,
  value,
  sub,
  accent,
  valueClass = 'text-slate-900',
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: string;
  valueClass?: string;
}) {
  return (
    <div className={`bg-white border border-slate-300 p-3 shadow-xs ${accent || ''}`}>
      <div className="text-[11px] font-bold text-slate-500 mb-1">{label}</div>
      <div className={`text-lg font-extrabold font-mono-num ${valueClass}`}>{value}</div>
      {sub && <div className="text-[11px] text-slate-500 mt-1 truncate">{sub}</div>}
    </div>
  );
}
