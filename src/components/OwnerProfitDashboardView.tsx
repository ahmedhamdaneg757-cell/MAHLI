import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Coins,
  FileSpreadsheet,
  FolderOpen,
  Package,
  PieChart,
  Power,
  Printer,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import {
  exportTableToExcel,
  formatDisplayDate,
  formatMoney,
  formatMoneyFixed,
  getInvoiceTypeLabel,
} from '../utils/formatters';
import { triggerReliablePrint } from '../utils/printHelper';
import { isPartnerTreasuryEntry } from '../utils/partnersMath';
import { getReorderAlerts } from '../utils/reorderAlerts';
import type { Invoice, TreasuryTransaction } from '../types/sahl';

interface Props {
  tabId: string;
}

type PeriodPreset = 'today' | 'week' | 'month' | 'prev_month' | 'year' | 'all' | 'custom';

const EXCLUDED_RECEIPT_CATEGORIES = new Set([
  'تحصيل من عميل',
  'دفعة من عميل',
  'سداد عملاء',
  'سداد أقساط',
  'إيداع رأس مال شريك',
  'رأس مال شريك',
  'زيادة رأس مال',
]);

const EXCLUDED_PAYMENT_CATEGORIES = new Set([
  'سداد مورد',
  'دفعة لمورد',
  'توزيع أرباح / مسحوبات شريك',
  'مسحوبات شريك',
  'تخارج شريك',
]);

const PRESET_LABELS: Array<{ id: PeriodPreset; label: string }> = [
  { id: 'today', label: 'اليوم' },
  { id: 'week', label: 'آخر 7 أيام' },
  { id: 'month', label: 'هذا الشهر' },
  { id: 'prev_month', label: 'الشهر السابق' },
  { id: 'year', label: 'هذه السنة' },
  { id: 'all', label: 'منذ البداية' },
  { id: 'custom', label: 'فترة مخصصة' },
];

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

function toIsoLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function diffDaysInclusive(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 1;
  const ms1 = Date.UTC(y1, m1 - 1, d1);
  const ms2 = Date.UTC(y2, m2 - 1, d2);
  return Math.max(1, Math.floor((ms2 - ms1) / 86400000) + 1);
}

function isExpensePayment(tr: TreasuryTransaction): boolean {
  if (tr.type !== 'payment') return false;
  if (isPartnerTreasuryEntry(tr.category, tr.reference)) return false;
  if (tr.category && EXCLUDED_PAYMENT_CATEGORIES.has(tr.category)) return false;
  return Boolean(tr.category) || !tr.accountId;
}

function isOtherRevenueReceipt(tr: TreasuryTransaction): boolean {
  if (tr.type !== 'receipt') return false;
  if (isPartnerTreasuryEntry(tr.category, tr.reference)) return false;
  if (tr.category && EXCLUDED_RECEIPT_CATEGORIES.has(tr.category)) return false;
  return Boolean(tr.category);
}

function formatShortChartDate(iso: string, monthly: boolean): string {
  if (monthly) {
    const [y, m] = iso.split('-');
    const idx = Number(m) - 1;
    const monthName = ARABIC_MONTHS[idx] || m;
    return `${monthName} ${y.slice(2)}`;
  }
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}`;
}

interface PeriodMetrics {
  salesCount: number;
  saleReturnsCount: number;
  purchasesCount: number;
  grossSales: number;
  salesDiscount: number;
  saleReturnsTotal: number;
  netSales: number;
  salesCash: number;
  salesCredit: number;
  salesCost: number;
  grossProfit: number;
  grossMarginPct: number;
  netPurchases: number;
  otherRevenue: number;
  otherRevenueCount: number;
  expenses: number;
  expensesCount: number;
  supplierPayments: number;
  customerCollections: number;
  netProfit: number;
  netMarginPct: number;
}

function computePeriodMetrics(
  invoices: Invoice[],
  treasury: TreasuryTransaction[],
  fromDate: string,
  toDate: string,
  warehouseFilter: string
): PeriodMetrics {
  let salesCount = 0;
  let saleReturnsCount = 0;
  let purchasesCount = 0;
  let grossSales = 0;
  let salesDiscount = 0;
  let netSalesRaw = 0;
  let saleReturnsTotal = 0;
  let salesCash = 0;
  let salesCredit = 0;
  let salesCost = 0;
  let netPurchasesRaw = 0;
  let netPurchaseReturns = 0;

  for (const inv of invoices) {
    if (inv.date < fromDate || inv.date > toDate) continue;
    if (
      warehouseFilter &&
      inv.warehouseId !== warehouseFilter &&
      inv.toWarehouseId !== warehouseFilter
    ) {
      continue;
    }

    if (inv.type === 'sale') {
      salesCount += 1;
      grossSales += inv.subtotal || 0;
      salesDiscount +=
        (inv.discountAmount || 0) +
        inv.lines.reduce((s, l) => s + (l.discountAmount || 0), 0);
      netSalesRaw += inv.netTotal || 0;
      if (inv.paymentMethod === 'cash') salesCash += inv.netTotal || 0;
      else salesCredit += inv.netTotal || 0;
      for (const l of inv.lines) {
        salesCost += (l.costAtSale || 0) * (l.quantity || 0);
      }
    } else if (inv.type === 'sale_return') {
      saleReturnsCount += 1;
      saleReturnsTotal += inv.netTotal || 0;
      for (const l of inv.lines) {
        salesCost -= (l.costAtSale || 0) * (l.quantity || 0);
      }
    } else if (inv.type === 'purchase') {
      purchasesCount += 1;
      netPurchasesRaw += inv.netTotal || 0;
    } else if (inv.type === 'purchase_return') {
      netPurchaseReturns += inv.netTotal || 0;
    }
  }

  const netSales = netSalesRaw - saleReturnsTotal;
  const grossProfit = netSales - salesCost;
  const grossMarginPct = netSales > 0 ? (grossProfit / netSales) * 100 : 0;
  const netPurchases = netPurchasesRaw - netPurchaseReturns;

  let otherRevenue = 0;
  let otherRevenueCount = 0;
  let expenses = 0;
  let expensesCount = 0;
  let supplierPayments = 0;
  let customerCollections = 0;

  // Treasury movements aren't warehouse-scoped unless warehouse filter is blank
  for (const tr of treasury) {
    if (tr.date < fromDate || tr.date > toDate) continue;
    if (isExpensePayment(tr)) {
      expenses += tr.amount || 0;
      expensesCount += 1;
    } else if (isOtherRevenueReceipt(tr)) {
      otherRevenue += tr.amount || 0;
      otherRevenueCount += 1;
    } else if (
      tr.type === 'payment' &&
      (tr.category === 'سداد مورد' || tr.category === 'دفعة لمورد')
    ) {
      supplierPayments += tr.amount || 0;
    } else if (
      tr.type === 'receipt' &&
      (tr.category === 'تحصيل من عميل' ||
        tr.category === 'دفعة من عميل' ||
        tr.category === 'سداد عملاء' ||
        tr.category === 'سداد أقساط')
    ) {
      customerCollections += tr.amount || 0;
    }
  }

  const netProfit = grossProfit + otherRevenue - expenses;
  const netMarginPct = netSales > 0 ? (netProfit / netSales) * 100 : 0;

  return {
    salesCount,
    saleReturnsCount,
    purchasesCount,
    grossSales,
    salesDiscount,
    saleReturnsTotal,
    netSales,
    salesCash,
    salesCredit,
    salesCost,
    grossProfit,
    grossMarginPct,
    netPurchases,
    otherRevenue,
    otherRevenueCount,
    expenses,
    expensesCount,
    supplierPayments,
    customerCollections,
    netProfit,
    netMarginPct,
  };
}

export function OwnerProfitDashboardView({ tabId }: Props) {
  const { db, currentUser, closeTab, openTab, showToast } = useSahl();

  const today = useMemo(() => toIsoLocal(new Date()), []);
  const monthStart = `${today.slice(0, 8)}01`;

  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('month');
  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(today);
  const [warehouseFilter, setWarehouseFilter] = useState('');
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);

  const perms = currentUser?.permissions;
  const canSeeProfit = Boolean(
    perms?.items.canViewPurchaseCost && (perms?.granular ? perms.granular.sales.showProfit : true)
  );
  const canViewAccounts = Boolean(perms?.accounts.canView);
  const canViewTreasury = Boolean(perms?.treasury.canViewLedger);

  const applyPreset = (preset: PeriodPreset) => {
    setPeriodPreset(preset);
    const now = new Date();
    if (preset === 'today') {
      setFromDate(today);
      setToDate(today);
    } else if (preset === 'week') {
      setFromDate(addDaysIso(today, -6));
      setToDate(today);
    } else if (preset === 'month') {
      setFromDate(monthStart);
      setToDate(today);
    } else if (preset === 'prev_month') {
      const firstPrev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastPrev = new Date(now.getFullYear(), now.getMonth(), 0);
      setFromDate(toIsoLocal(firstPrev));
      setToDate(toIsoLocal(lastPrev));
    } else if (preset === 'year') {
      setFromDate(`${today.slice(0, 4)}-01-01`);
      setToDate(today);
    } else if (preset === 'all') {
      // Derive earliest recorded date from db for clean display and chart bucketing
      const allDates: string[] = [];
      for (const inv of db?.invoices || []) if (inv.date) allDates.push(inv.date);
      for (const tr of db?.treasuryTransactions || []) if (tr.date) allDates.push(tr.date);
      allDates.sort();
      setFromDate(allDates[0] || monthStart);
      setToDate(today);
    }
  };

  // Current period P&L metrics + comparison vs previous equal period
  const { currentMetrics, prevMetrics, prevLabel } = useMemo(() => {
    if (!db) {
      const empty = computePeriodMetrics([], [], fromDate, toDate, warehouseFilter);
      return { currentMetrics: empty, prevMetrics: null, prevLabel: '' };
    }
    const curr = computePeriodMetrics(
      db.invoices,
      db.treasuryTransactions,
      fromDate,
      toDate,
      warehouseFilter
    );

    if (periodPreset === 'all') {
      return { currentMetrics: curr, prevMetrics: null, prevLabel: '' };
    }

    const spanDays = diffDaysInclusive(fromDate, toDate);
    let pFrom = addDaysIso(fromDate, -spanDays);
    let pTo = addDaysIso(fromDate, -1);
    let label = 'الفترة السابقة';

    if (periodPreset === 'today') {
      label = 'أمس';
    } else if (periodPreset === 'week') {
      label = 'الـ 7 أيام السابقة';
    } else if (periodPreset === 'month') {
      const [y, m] = fromDate.split('-').map(Number);
      const prevStart = new Date(y, m - 2, 1);
      const prevEnd = new Date(y, m - 1, 0);
      pFrom = toIsoLocal(prevStart);
      pTo = toIsoLocal(prevEnd);
      label = 'الشهر السابق';
    } else if (periodPreset === 'prev_month') {
      const [y, m] = fromDate.split('-').map(Number);
      const prevStart = new Date(y, m - 2, 1);
      const prevEnd = new Date(y, m - 1, 0);
      pFrom = toIsoLocal(prevStart);
      pTo = toIsoLocal(prevEnd);
      label = 'الشهر الأسبق';
    } else if (periodPreset === 'year') {
      const prevYear = Number(fromDate.slice(0, 4)) - 1;
      pFrom = `${prevYear}-01-01`;
      pTo = `${prevYear}-12-31`;
      label = `سنة ${prevYear}`;
    }

    const prev = computePeriodMetrics(
      db.invoices,
      db.treasuryTransactions,
      pFrom,
      pTo,
      warehouseFilter
    );
    return { currentMetrics: curr, prevMetrics: prev, prevLabel: label };
  }, [db, fromDate, toDate, warehouseFilter, periodPreset]);

  // Chart buckets (Daily if <= 35 days, Monthly if > 35 days)
  const chartSeries = useMemo(() => {
    if (!db) return { monthly: false, buckets: [] as Array<{ key: string; label: string; sales: number; costAndExp: number; netProfit: number }> };
    const totalDays = diffDaysInclusive(fromDate, toDate);
    const monthly = totalDays > 35;

    const map = new Map<
      string,
      { sales: number; cost: number; expenses: number; otherRev: number }
    >();

    const ensureBucket = (key: string) => {
      let b = map.get(key);
      if (!b) {
        b = { sales: 0, cost: 0, expenses: 0, otherRev: 0 };
        map.set(key, b);
      }
      return b;
    };

    // Pre-populate continuous daily buckets for <= 16 days so the chart reads nicely even on quiet days
    if (!monthly && totalDays <= 16) {
      for (let i = 0; i < totalDays; i += 1) {
        ensureBucket(addDaysIso(fromDate, i));
      }
    }

    for (const inv of db.invoices) {
      if (inv.date < fromDate || inv.date > toDate) continue;
      if (
        warehouseFilter &&
        inv.warehouseId !== warehouseFilter &&
        inv.toWarehouseId !== warehouseFilter
      ) {
        continue;
      }
      if (inv.type !== 'sale' && inv.type !== 'sale_return') continue;
      const key = monthly ? inv.date.slice(0, 7) : inv.date;
      const b = ensureBucket(key);
      const sign = inv.type === 'sale' ? 1 : -1;
      b.sales += sign * (inv.netTotal || 0);
      for (const l of inv.lines) {
        b.cost += sign * (l.costAtSale || 0) * (l.quantity || 0);
      }
    }

    for (const tr of db.treasuryTransactions) {
      if (tr.date < fromDate || tr.date > toDate) continue;
      const key = monthly ? tr.date.slice(0, 7) : tr.date;
      if (isExpensePayment(tr)) {
        const b = ensureBucket(key);
        b.expenses += tr.amount || 0;
      } else if (isOtherRevenueReceipt(tr)) {
        const b = ensureBucket(key);
        b.otherRev += tr.amount || 0;
      }
    }

    let sortedKeys = Array.from(map.keys()).sort();
    if (sortedKeys.length > 18) {
      sortedKeys = sortedKeys.slice(sortedKeys.length - 18);
    }

    const buckets = sortedKeys.map((key) => {
      const b = map.get(key)!;
      const netProfit = b.sales - b.cost + b.otherRev - b.expenses;
      return {
        key,
        label: formatShortChartDate(key, monthly),
        sales: Number(b.sales.toFixed(2)),
        costAndExp: Number((b.cost + b.expenses).toFixed(2)),
        netProfit: Number(netProfit.toFixed(2)),
      };
    });

    return { monthly, buckets };
  }, [db, fromDate, toDate, warehouseFilter]);

  // Expense categories breakdown
  const expenseCategories = useMemo(() => {
    if (!db) return [];
    const byCat = new Map<string, { amount: number; count: number }>();
    for (const tr of db.treasuryTransactions) {
      if (tr.date < fromDate || tr.date > toDate) continue;
      if (!isExpensePayment(tr)) continue;
      const cat = (tr.category || '').trim() || 'مصروفات عامة';
      const prev = byCat.get(cat) || { amount: 0, count: 0 };
      prev.amount += tr.amount || 0;
      prev.count += 1;
      byCat.set(cat, prev);
    }
    return Array.from(byCat.entries())
      .map(([category, info]) => ({ category, ...info }))
      .sort((a, b) => b.amount - a.amount);
  }, [db, fromDate, toDate]);

  // Top profitable items in period
  const topItems = useMemo(() => {
    if (!db) return [];
    const map = new Map<
      string,
      {
        itemId: string;
        itemName: string;
        codeNumber: number;
        qtySold: number;
        netSales: number;
        cost: number;
        profit: number;
      }
    >();

    for (const inv of db.invoices) {
      if (inv.date < fromDate || inv.date > toDate) continue;
      if (
        warehouseFilter &&
        inv.warehouseId !== warehouseFilter &&
        inv.toWarehouseId !== warehouseFilter
      ) {
        continue;
      }
      if (inv.type !== 'sale' && inv.type !== 'sale_return') continue;
      const sign = inv.type === 'sale' ? 1 : -1;
      for (const l of inv.lines) {
        const cur = map.get(l.itemId) || {
          itemId: l.itemId,
          itemName: l.itemName,
          codeNumber: l.itemCodeNumber,
          qtySold: 0,
          netSales: 0,
          cost: 0,
          profit: 0,
        };
        const baseQty = (l.quantity || 0) * (l.unitRatio || 1);
        const lineCost = (l.costAtSale || 0) * (l.quantity || 0);
        cur.qtySold += sign * baseQty;
        cur.netSales += sign * (l.total || 0);
        cur.cost += sign * lineCost;
        cur.profit = cur.netSales - cur.cost;
        map.set(l.itemId, cur);
      }
    }

    return Array.from(map.values())
      .filter((r) => r.netSales > 0 || r.qtySold > 0)
      .sort((a, b) => b.profit - a.profit)
      .slice(0, 6);
  }, [db, fromDate, toDate, warehouseFilter]);

  // Live current shop financial position (safes, receivables, payables, stock, overdue)
  const livePosition = useMemo(() => {
    if (!db) {
      return {
        safesTotal: 0,
        safesList: [] as Array<{ id: string; name: string; balance: number }>,
        receivablesTotal: 0,
        receivablesCount: 0,
        installmentsTotal: 0,
        installmentsCount: 0,
        payablesTotal: 0,
        payablesCount: 0,
        inventoryCostValue: 0,
        inventorySaleValue: 0,
        inventoryItemsCount: 0,
        netBusinessWorth: 0,
        reorderAlertsCount: 0,
        criticalOutCount: 0,
        overdueCount: 0,
        overdueAmount: 0,
        recentActivities: [] as Array<{
          key: string;
          date: string;
          title: string;
          sub: string;
          amount: number;
          tone: 'positive' | 'negative' | 'neutral';
          onOpen: () => void;
        }>,
      };
    }

    const safesList = db.safes.map((s) => ({
      id: s.id,
      name: s.name,
      balance: Number((s.balance || 0).toFixed(2)),
    }));
    const safesTotal = safesList.reduce((s, sf) => s + sf.balance, 0);

    let receivablesTotal = 0;
    let receivablesCount = 0;
    let payablesTotal = 0;
    let payablesCount = 0;
    for (const acc of db.accounts) {
      const bal = (acc.debit || 0) - (acc.credit || 0);
      if (bal > 0.005) {
        receivablesTotal += bal;
        receivablesCount += 1;
      } else if (bal < -0.005) {
        payablesTotal += Math.abs(bal);
        payablesCount += 1;
      }
    }

    const activeInstallments = (db.installments || []).filter(
      (c) =>
        (c.remainingPrincipal || 0) > 0.005 ||
        (c.installments || []).some((entry) => entry.status !== 'paid')
    );
    const installmentsTotal = activeInstallments.reduce(
      (s, c) => s + Math.max(0, c.remainingPrincipal || 0),
      0
    );

    let inventoryCostValue = 0;
    let inventorySaleValue = 0;
    let inventoryItemsCount = 0;
    for (const itm of db.items) {
      if (itm.isService) continue;
      const qty = warehouseFilter
        ? itm.stockByWarehouse?.[warehouseFilter] || 0
        : Object.values(itm.stockByWarehouse || {}).reduce((s, q) => s + q, 0);
      const posQty = Math.max(0, qty);
      if (posQty > 0) inventoryItemsCount += 1;
      const costUnit = itm.avgPurchasePrice || itm.lastPurchasePrice || 0;
      inventoryCostValue += posQty * costUnit;
      inventorySaleValue += posQty * (itm.salePrice || 0);
    }

    const netBusinessWorth =
      safesTotal +
      receivablesTotal +
      installmentsTotal +
      inventoryCostValue -
      payablesTotal;

    const alerts = getReorderAlerts(db, currentUser);
    const criticalOutCount = alerts.filter((a) => a.severity === 'critical').length;

    // Overdue credit invoices + installments
    let overdueCount = 0;
    let overdueAmount = 0;
    for (const inv of db.invoices) {
      if (
        inv.type === 'sale' &&
        inv.paymentMethod === 'credit' &&
        inv.dueDate &&
        inv.dueDate < today
      ) {
        const unpaid = Math.max(0, (inv.netTotal || 0) - (inv.paidAmount || 0));
        if (unpaid > 0.01) {
          overdueCount += 1;
          overdueAmount += unpaid;
        }
      }
    }
    for (const c of activeInstallments) {
      for (const sc of c.installments || []) {
        if (sc.status !== 'paid' && sc.dueDate < today) {
          const rem = Math.max(0, sc.amount - (sc.paidAmount || 0));
          if (rem > 0.01) {
            overdueCount += 1;
            overdueAmount += rem;
          }
        }
      }
    }

    // Recent 6 operations (invoices + treasury)
    const invoiceActivities = db.invoices
      .filter((inv) => inv.type !== 'quote' && inv.type !== 'stock_count')
      .map((inv) => ({
        key: `inv-${inv.id}`,
        sortKey: `${inv.date}-${inv.createdAt || ''}`,
        date: inv.date,
        title: `${getInvoiceTypeLabel(inv.type)} #${inv.invoiceNumber}`,
        sub: inv.accountName || (inv.paymentMethod === 'cash' ? 'عميل نقدي' : 'آجل'),
        amount: inv.netTotal || 0,
        tone: (
          inv.type === 'sale' || inv.type === 'purchase_return'
            ? 'positive'
            : inv.type === 'purchase' || inv.type === 'sale_return'
              ? 'negative'
              : 'neutral'
        ) as 'positive' | 'negative' | 'neutral',
        onOpen: () =>
          openTab('invoice', `${getInvoiceTypeLabel(inv.type)} | ${inv.invoiceNumber}`, {
            invoiceType: inv.type,
            invoiceId: inv.id,
          }),
      }));

    const treasuryActivities = db.treasuryTransactions
      .filter((tr) => tr.type === 'payment' || tr.type === 'receipt')
      .map((tr) => ({
        key: `tr-${tr.id}`,
        sortKey: `${tr.date}-${tr.createdAt || tr.time || ''}`,
        date: tr.date,
        title: `${tr.type === 'receipt' ? 'قبض' : 'صرف'} #${tr.movementNumber}`,
        sub: tr.category || tr.accountName || tr.notes || 'حركة خزينة',
        amount: tr.amount || 0,
        tone: (tr.type === 'receipt' ? 'positive' : 'negative') as
          | 'positive'
          | 'negative'
          | 'neutral',
        onOpen: () =>
          openTab('treasury_voucher', `${tr.type === 'receipt' ? 'قبض' : 'صرف'} | ${tr.movementNumber}`, {
            voucherType: tr.type as 'receipt' | 'payment',
            voucherId: tr.id,
          }),
      }));

    const recentActivities = [...invoiceActivities, ...treasuryActivities]
      .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
      .slice(0, 6);

    return {
      safesTotal,
      safesList,
      receivablesTotal,
      receivablesCount,
      installmentsTotal,
      installmentsCount: activeInstallments.length,
      payablesTotal,
      payablesCount,
      inventoryCostValue,
      inventorySaleValue,
      inventoryItemsCount,
      netBusinessWorth,
      reorderAlertsCount: alerts.length,
      criticalOutCount,
      overdueCount,
      overdueAmount,
      recentActivities,
    };
  }, [db, currentUser, warehouseFilter, today, openTab]);

  if (!db || !currentUser) return null;

  const activeWarehouseName = warehouseFilter
    ? db.warehouses.find((w) => w.id === warehouseFilter)?.name || ''
    : 'جميع المخازن';

  if (!canSeeProfit) {
    return (
      <div className="flex-1 bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-extrabold text-slate-900">
              لوحة المكسب والخسارة تتطلب صلاحية
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              حسابك الحالي لا يملك صلاحية الاطلاع على أسعار الشراء وصافي الأرباح. يرجى التواصل مع مدير النظام أو فتح تقرير الحركة اليومية.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => openTab('reports', 'تقرير الحركة اليومية', { reportType: 'daily' }, true)}
              className="bg-[#0B3C5D] hover:bg-[#092f4a] text-white rounded-lg px-4 py-2 text-xs font-bold cursor-pointer"
            >
              فتح الحركة اليومية
            </button>
            <button
              type="button"
              onClick={() => closeTab(tabId)}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg px-4 py-2 text-xs font-bold cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isProfit = currentMetrics.netProfit > 0.005;
  const isLoss = currentMetrics.netProfit < -0.005;

  const profitDelta = prevMetrics ? currentMetrics.netProfit - prevMetrics.netProfit : null;

  const handleExportExcel = () => {
    const rows: Array<Array<string | number>> = [
      ['ملخص المكسب والخسارة', `${formatDisplayDate(fromDate)} إلى ${formatDisplayDate(toDate)}`],
      ['المخزن', activeWarehouseName],
      ['', ''],
      ['البند', 'المبلغ'],
      ['إجمالي فواتير البيع', currentMetrics.grossSales.toFixed(2)],
      ['خصومات ومرتجعات البيع', (-1 * (currentMetrics.salesDiscount + currentMetrics.saleReturnsTotal)).toFixed(2)],
      ['صافي المبيعات', currentMetrics.netSales.toFixed(2)],
      ['تكلفة البضاعة المباعة', (-1 * currentMetrics.salesCost).toFixed(2)],
      ['مكسب البضاعة (قبل المصاريف)', currentMetrics.grossProfit.toFixed(2)],
      ['إيرادات أخرى', currentMetrics.otherRevenue.toFixed(2)],
      ['المصروفات التشغيلية', (-1 * currentMetrics.expenses).toFixed(2)],
      ['صافي المكسب / الخسارة النهائي', currentMetrics.netProfit.toFixed(2)],
      ['', ''],
      ['الوضع الحالي للمحل الآن', 'المبلغ'],
      ['الفلوس في الخزائن', livePosition.safesTotal.toFixed(2)],
      ['فلوس لينا عند العملاء', livePosition.receivablesTotal.toFixed(2)],
      ['أقساط متبقية للتحصيل', livePosition.installmentsTotal.toFixed(2)],
      ['قيمة البضاعة بالمخزن (بسعر الشراء)', livePosition.inventoryCostValue.toFixed(2)],
      ['فلوس علينا للموردين', livePosition.payablesTotal.toFixed(2)],
      ['صافي قيمة المحل الحالية', livePosition.netBusinessWorth.toFixed(2)],
    ];
    exportTableToExcel(`profit-loss-dashboard-${fromDate}-to-${toDate}`, ['البيان', 'القيمة'], rows);
  };

  // Chart scaling
  const chartMaxVal = Math.max(
    1,
    ...chartSeries.buckets.flatMap((b) => [b.sales, b.costAndExp, Math.abs(b.netProfit)])
  );

  return (
    <div className="flex-1 bg-[#F8FAFC] overflow-y-auto print:bg-white">
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-4 space-y-4">
        {/* TOP HEADER + PERIOD FILTERS */}
        <header className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 space-y-3 print:border-slate-300">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-[#12A154]" />
                <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
                  لوحة المكسب والخسارة — ملخص المحل
                </h1>
              </div>
              <p className="text-xs text-slate-500 font-medium">
                نظرة بسيطة ومباشرة على أرباح المحل ومبيعاته ومصروفاته والسيولة المتاحة الآن (
                <span className="font-mono-num text-slate-700 font-bold">
                  {formatDisplayDate(fromDate)}
                </span>{' '}
                إلى{' '}
                <span className="font-mono-num text-slate-700 font-bold">
                  {formatDisplayDate(toDate)}
                </span>{' '}
                • {activeWarehouseName})
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={handleExportExcel}
                className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
                <span>تصدير Excel</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerReliablePrint({
                    title: 'لوحة المكسب والخسارة — ملخص المحل',
                    showToast,
                  })
                }
                className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-sky-600" />
                <span>طباعة</span>
              </button>
              <button
                type="button"
                onClick={() => closeTab(tabId)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Power className="w-3.5 h-3.5 text-rose-600" />
                <span>إغلاق</span>
              </button>
            </div>
          </div>

          {/* Segmented Period Selector + Date Pickers + Warehouse Filter */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100 print:hidden">
            <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200/80">
              {PRESET_LABELS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    periodPreset === p.id
                      ? 'bg-[#0B3C5D] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5 text-slate-600 font-bold">
                <span>من</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setPeriodPreset('custom');
                  }}
                  className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-mono-num text-slate-800 focus:outline-none focus:border-sky-500"
                />
              </label>
              <label className="flex items-center gap-1.5 text-slate-600 font-bold">
                <span>إلى</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    setPeriodPreset('custom');
                  }}
                  className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-mono-num text-slate-800 focus:outline-none focus:border-sky-500"
                />
              </label>
              <select
                value={warehouseFilter}
                onChange={(e) => setWarehouseFilter(e.target.value)}
                aria-label="اختيار المخزن"
                className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800 focus:outline-none focus:border-sky-500"
              >
                <option value="">كل المخازن</option>
                {db.warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>

        {/* HERO VERDICT SECTION: CLEAR PROFIT / LOSS RESULT + PLAIN EQUATION */}
        <section
          className={`rounded-xl border px-5 py-4 ${
            isProfit
              ? 'bg-emerald-50/75 border-emerald-200'
              : isLoss
                ? 'bg-rose-50/80 border-rose-200'
                : 'bg-white border-slate-200'
          }`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            {/* Net Result Verdict */}
            <div className="lg:col-span-5 space-y-1.5">
              <div className="flex items-center gap-2">
                {isProfit ? (
                  <TrendingUp className="w-5 h-5 text-emerald-700 shrink-0" />
                ) : isLoss ? (
                  <TrendingDown className="w-5 h-5 text-rose-700 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-slate-600 shrink-0" />
                )}
                <span
                  className={`text-sm font-extrabold ${
                    isProfit ? 'text-emerald-800' : isLoss ? 'text-rose-800' : 'text-slate-700'
                  }`}
                >
                  {isProfit
                    ? 'صافي المكسب خلال الفترة (المحل كسبان)'
                    : isLoss
                      ? 'صافي الخسارة خلال الفترة (المصاريف أعلى من مكسب البضاعة)'
                      : 'نقطة تعادل (لا يوجد مكسب أو خسارة)'}
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-3">
                <span
                  className={`text-3xl sm:text-4xl font-extrabold font-mono-num tabular-nums ${
                    isProfit ? 'text-emerald-700' : isLoss ? 'text-rose-700' : 'text-slate-800'
                  }`}
                  dir="ltr"
                >
                  {isProfit ? '+' : isLoss ? '-' : ''}
                  {formatMoneyFixed(Math.abs(currentMetrics.netProfit))}
                </span>
                <span className="text-sm font-bold text-slate-600">ج.م</span>
                {currentMetrics.netSales > 0 && (
                  <span
                    className={`text-xs font-extrabold font-mono-num tabular-nums ${
                      isProfit ? 'text-emerald-700' : isLoss ? 'text-rose-700' : 'text-slate-600'
                    }`}
                  >
                    (صافي الربح {currentMetrics.netMarginPct.toFixed(1)}% من المبيعات)
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-700 leading-relaxed">
                {currentMetrics.netSales > 0
                  ? isProfit
                    ? `من كل 100 ج.م مبيعات في هذه الفترة، صافي ربحك النهائي بعد التكلفة والمصاريف هو ${Math.max(0, currentMetrics.netMarginPct).toFixed(1)} ج.م.`
                    : isLoss
                      ? `مكسب البضاعة لم يغطِّ المصروفات التشغيلية بالكامل في هذه الفترة بفارق ${formatMoneyFixed(Math.abs(currentMetrics.netProfit))} ج.م.`
                      : 'مبيعاتك وتكلفتك ومصروفاتك متساوية تماماً خلال هذه الفترة.'
                  : 'لا توجد مبيعات مسجلة في هذه الفترة حتى الآن.'}
                {prevMetrics && profitDelta !== null && (
                  <span className="block mt-1 font-bold text-slate-600 font-mono-num tabular-nums">
                    {profitDelta >= 0 ? '▲' : '▼'} مقارنة بـ{prevLabel}:{' '}
                    <span className={profitDelta >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                      {profitDelta >= 0 ? '+' : '-'}
                      {formatMoneyFixed(Math.abs(profitDelta))} ج.م
                    </span>
                  </span>
                )}
              </p>
            </div>

            {/* 4-Step Visual Formula Strip */}
            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-white/95 border border-slate-200/90 rounded-lg p-3">
                <div className="text-[11px] font-bold text-slate-500">1. صافي المبيعات</div>
                <div className="text-base font-extrabold text-slate-900 font-mono-num tabular-nums mt-1">
                  {formatMoney(currentMetrics.netSales)}
                </div>
                <div className="text-[11px] text-slate-500 font-mono-num tabular-nums mt-0.5">
                  {currentMetrics.salesCount} فاتورة بيع
                </div>
              </div>

              <div className="bg-white/95 border border-slate-200/90 rounded-lg p-3">
                <div className="text-[11px] font-bold text-slate-500">2. − تكلفة البضاعة</div>
                <div className="text-base font-extrabold text-slate-800 font-mono-num tabular-nums mt-1">
                  {formatMoney(currentMetrics.salesCost)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">بسعر شراء الأصناف</div>
              </div>

              <div className="bg-white/95 border border-slate-200/90 rounded-lg p-3">
                <div className="text-[11px] font-bold text-slate-500">3. = مكسب البضاعة</div>
                <div
                  className={`text-base font-extrabold font-mono-num tabular-nums mt-1 ${
                    currentMetrics.grossProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {formatMoney(currentMetrics.grossProfit)}
                </div>
                <div className="text-[11px] text-slate-500 font-mono-num tabular-nums mt-0.5">
                  قبل المصاريف ({currentMetrics.grossMarginPct.toFixed(1)}%)
                </div>
              </div>

              <div className="bg-white/95 border border-slate-200/90 rounded-lg p-3">
                <div className="text-[11px] font-bold text-slate-500">4. − المصاريف + أخرى</div>
                <div className="text-base font-extrabold text-rose-700 font-mono-num tabular-nums mt-1">
                  {formatMoney(currentMetrics.expenses)}
                </div>
                <div className="text-[11px] text-slate-500 font-mono-num tabular-nums mt-0.5">
                  {currentMetrics.otherRevenue > 0
                    ? `إيراد إضافي +${formatMoney(currentMetrics.otherRevenue)}`
                    : `${currentMetrics.expensesCount} سند مصروف`}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4 CORE KPI CARDS */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <KpiSummaryCard
            title="صافي المبيعات (بعد المرتجع)"
            value={formatMoneyFixed(currentMetrics.netSales)}
            unit="ج.م"
            icon={<TrendingUp className="w-4 h-4 text-emerald-700" />}
            subLine1={`نقدي: ${formatMoney(currentMetrics.salesCash)} • آجل: ${formatMoney(currentMetrics.salesCredit)}`}
            subLine2={
              currentMetrics.saleReturnsTotal > 0
                ? `مرتجعات مخصومة: ${formatMoney(currentMetrics.saleReturnsTotal)} (${currentMetrics.saleReturnsCount})`
                : `إجمالي الفواتير: ${currentMetrics.salesCount} فاتورة`
            }
          />

          <KpiSummaryCard
            title="مكسب البضاعة (الهامش التجاري)"
            value={formatMoneyFixed(currentMetrics.grossProfit)}
            unit="ج.م"
            valueColor={currentMetrics.grossProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}
            icon={<Coins className="w-4 h-4 text-sky-700" />}
            subLine1={`نسبة المكسب من المبيعات: ${currentMetrics.grossMarginPct.toFixed(1)}%`}
            subLine2={`تكلفة البضاعة المباعة: ${formatMoney(currentMetrics.salesCost)}`}
          />

          <KpiSummaryCard
            title="المصروفات التشغيلية"
            value={formatMoneyFixed(currentMetrics.expenses)}
            unit="ج.م"
            valueColor={currentMetrics.expenses > 0 ? 'text-rose-700' : 'text-slate-900'}
            icon={<ArrowUpRight className="w-4 h-4 text-rose-700" />}
            subLine1={`عدد حركات الصرف: ${currentMetrics.expensesCount} سند`}
            subLine2="لا يشمل سداد ديون الموردين أو الشركاء"
          />

          <KpiSummaryCard
            title="المشتريات خلال الفترة"
            value={formatMoneyFixed(currentMetrics.netPurchases)}
            unit="ج.م"
            icon={<ArrowDownLeft className="w-4 h-4 text-amber-700" />}
            subLine1={`فواتير الشراء: ${currentMetrics.purchasesCount} فاتورة`}
            subLine2={`مسدد للموردين نقداً: ${formatMoney(currentMetrics.supplierPayments)}`}
          />
        </section>

        {/* CHART + STEP-BY-STEP P&L EQUATION */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Chart Card */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  {chartSeries.monthly
                    ? 'حركة المبيعات والتكاليف شهرياً'
                    : 'حركة المبيعات والتكاليف يومياً'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  مقارنة واضحة بين إجمالي المبيعات (الأخضر) وإجمالي التكلفة والمصاريف (البرتقالي)
                </p>
              </div>
              <div className="flex items-center gap-4 text-[11px] font-bold text-slate-600">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#12A154] inline-block" />
                  المبيعات
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                  التكلفة + المصاريف
                </span>
              </div>
            </div>

            {chartSeries.buckets.length === 0 ? (
              <div className="flex-1 min-h-[210px] flex items-center justify-center text-xs text-slate-500 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
                لا توجد بيانات مبيعات أو مصروفات في هذه الفترة لعرض الرسم البياني
              </div>
            ) : (
              <div className="relative">
                {/* Hover detail strip */}
                <div className="min-h-[28px] mb-2 px-3 py-1 rounded-lg bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                  {hoveredBarIdx !== null && chartSeries.buckets[hoveredBarIdx] ? (
                    <>
                      <span className="font-extrabold text-slate-800">
                        {chartSeries.buckets[hoveredBarIdx].label}
                      </span>
                      <div className="flex flex-wrap items-center gap-3 font-mono-num tabular-nums font-bold">
                        <span className="text-emerald-700">
                          مبيعات: {formatMoney(chartSeries.buckets[hoveredBarIdx].sales)}
                        </span>
                        <span className="text-amber-700">
                          تكلفة ومصاريف: {formatMoney(chartSeries.buckets[hoveredBarIdx].costAndExp)}
                        </span>
                        <span
                          className={
                            chartSeries.buckets[hoveredBarIdx].netProfit >= 0
                              ? 'text-sky-700'
                              : 'text-rose-700'
                          }
                        >
                          الصافي:{' '}
                          {chartSeries.buckets[hoveredBarIdx].netProfit >= 0 ? '+' : ''}
                          {formatMoney(chartSeries.buckets[hoveredBarIdx].netProfit)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <span className="text-[11px] text-slate-500">
                      مرر المؤشر على أي عمود لمعرفة مبيعات ومكسب هذا {chartSeries.monthly ? 'الشهر' : 'اليوم'} بالتفصيل
                    </span>
                  )}
                </div>

                <svg
                  viewBox="0 0 640 220"
                  className="w-full h-[215px] overflow-visible"
                  role="img"
                  aria-label="رسم بياني للمبيعات والتكاليف"
                >
                  {/* Horizontal Grid Lines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                    const y = 180 - ratio * 150;
                    const gridVal = chartMaxVal * ratio;
                    return (
                      <g key={idx}>
                        <line
                          x1="44"
                          y1={y}
                          x2="630"
                          y2={y}
                          stroke={ratio === 0 ? '#cbd5e1' : '#e2e8f0'}
                          strokeWidth={ratio === 0 ? 1.5 : 1}
                          strokeDasharray={ratio === 0 ? undefined : '3 3'}
                        />
                        <text
                          x="40"
                          y={y + 4}
                          textAnchor="end"
                          fontSize="10"
                          fill="#64748b"
                          className="font-mono-num"
                        >
                          {gridVal >= 1000 ? `${(gridVal / 1000).toFixed(1)}k` : Math.round(gridVal)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Bars */}
                  {chartSeries.buckets.map((bucket, idx) => {
                    const slotWidth = (630 - 52) / chartSeries.buckets.length;
                    const barW = Math.min(18, Math.max(5, slotWidth * 0.34));
                    const centerX = 52 + idx * slotWidth + slotWidth / 2;
                    const salesH = Math.max(0, (Math.max(0, bucket.sales) / chartMaxVal) * 150);
                    const costH = Math.max(0, (Math.max(0, bucket.costAndExp) / chartMaxVal) * 150);
                    const isHovered = hoveredBarIdx === idx;

                    return (
                      <g
                        key={bucket.key}
                        onMouseEnter={() => setHoveredBarIdx(idx)}
                        onMouseLeave={() => setHoveredBarIdx(null)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={centerX - slotWidth / 2}
                          y={16}
                          width={slotWidth}
                          height={185}
                          fill={isHovered ? '#f1f5f9' : 'transparent'}
                          rx="4"
                        />
                        {/* Sales Bar */}
                        <rect
                          x={centerX - barW - 1}
                          y={180 - salesH}
                          width={barW}
                          height={Math.max(salesH, bucket.sales > 0 ? 2 : 0)}
                          rx="2"
                          fill={isHovered ? '#0E8F4B' : '#12A154'}
                        />
                        {/* Cost + Expenses Bar */}
                        <rect
                          x={centerX + 1}
                          y={180 - costH}
                          width={barW}
                          height={Math.max(costH, bucket.costAndExp > 0 ? 2 : 0)}
                          rx="2"
                          fill={isHovered ? '#d97706' : '#f59e0b'}
                        />
                        {/* X-axis label */}
                        {(chartSeries.buckets.length <= 12 || idx % 2 === 0 || isHovered) && (
                          <text
                            x={centerX}
                            y={198}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontWeight={isHovered ? '700' : '500'}
                            fill={isHovered ? '#0f172a' : '#64748b'}
                          >
                            {bucket.label}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>

          {/* Step-by-step Plain Equation Table */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                كيف اتحسب المكسب أو الخسارة؟
              </h2>
              <p className="text-[11px] text-slate-500 mb-3">
                حسبه واضحة خطوة بخطوة لكل جنيه دخل وخرج في هذه الفترة
              </p>

              <table className="w-full text-xs">
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-2 font-bold text-slate-700">
                      (+) إجمالي فواتير البيع ({currentMetrics.salesCount} فاتورة)
                    </td>
                    <td className="py-2 text-left font-extrabold font-mono-num tabular-nums text-slate-900">
                      {formatMoneyFixed(currentMetrics.grossSales)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 text-slate-600">
                      (−) خصومات ومرتجعات البيع ({currentMetrics.saleReturnsCount} مرتجع)
                    </td>
                    <td className="py-2 text-left font-bold font-mono-num tabular-nums text-rose-600">
                      {currentMetrics.salesDiscount + currentMetrics.saleReturnsTotal > 0
                        ? `-${formatMoneyFixed(currentMetrics.salesDiscount + currentMetrics.saleReturnsTotal)}`
                        : '0.00'}
                    </td>
                  </tr>
                  <tr className="bg-slate-50/80">
                    <td className="py-2 px-2 font-extrabold text-slate-900">(=) صافي المبيعات</td>
                    <td className="py-2 px-2 text-left font-extrabold font-mono-num tabular-nums text-slate-900">
                      {formatMoneyFixed(currentMetrics.netSales)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 text-slate-600">(−) تكلفة البضاعة المباعة (بسعر الشراء)</td>
                    <td className="py-2 text-left font-bold font-mono-num tabular-nums text-amber-700">
                      {currentMetrics.salesCost > 0
                        ? `-${formatMoneyFixed(currentMetrics.salesCost)}`
                        : '0.00'}
                    </td>
                  </tr>
                  <tr className="bg-emerald-50/40">
                    <td className="py-2 px-2 font-extrabold text-emerald-900">
                      (=) مكسب البضاعة الإجمالي
                    </td>
                    <td
                      className={`py-2 px-2 text-left font-extrabold font-mono-num tabular-nums ${
                        currentMetrics.grossProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatMoneyFixed(currentMetrics.grossProfit)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 text-slate-600">
                      (+) إيرادات أخرى ({currentMetrics.otherRevenueCount} سند)
                    </td>
                    <td className="py-2 text-left font-bold font-mono-num tabular-nums text-emerald-700">
                      +{formatMoneyFixed(currentMetrics.otherRevenue)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 text-slate-600">
                      (−) المصروفات التشغيلية ({currentMetrics.expensesCount} سند)
                    </td>
                    <td className="py-2 text-left font-bold font-mono-num tabular-nums text-rose-700">
                      {currentMetrics.expenses > 0
                        ? `-${formatMoneyFixed(currentMetrics.expenses)}`
                        : '0.00'}
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr
                    className={`border-t-2 ${
                      isProfit
                        ? 'border-emerald-300 bg-emerald-50/80'
                        : isLoss
                          ? 'border-rose-300 bg-rose-50/80'
                          : 'border-slate-300 bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-2 font-extrabold text-sm text-slate-900">
                      (=) {isLoss ? 'صافي الخسارة النهائي' : 'صافي المكسب النهائي'}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-left font-extrabold text-sm font-mono-num tabular-nums ${
                        isProfit ? 'text-emerald-700' : isLoss ? 'text-rose-700' : 'text-slate-900'
                      }`}
                      dir="ltr"
                    >
                      {isProfit ? '+' : isLoss ? '-' : ''}
                      {formatMoneyFixed(Math.abs(currentMetrics.netProfit))} ج.م
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="pt-3 mt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>تحصيل نقدي من العملاء: {formatMoney(currentMetrics.customerCollections)} ج.م</span>
              <button
                type="button"
                onClick={() =>
                  openTab('reports', 'تقرير مفصل عن مدة', { reportType: 'period_detailed' }, true)
                }
                className="font-extrabold text-[#0B3C5D] hover:underline cursor-pointer print:hidden"
              >
                عرض التقرير المفصل بالكامل ←
              </button>
            </div>
          </div>
        </section>

        {/* LIVE FINANCIAL POSITION: CASH, RECEIVABLES, PAYABLES, INVENTORY */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                وضع المحل الآن (الفلوس والبضاعة والديون الحالية)
              </h2>
              <p className="text-[11px] text-slate-500">
                هذه الأرقام تعكس الرصيد الفعلي الموجود بالمحل والسوق الآن لحظة بلحظة
              </p>
            </div>
            <div className="text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 font-mono-num tabular-nums">
              صافي قيمة المحل الحالية (سيولة + بضاعة + لينا − علينا):{' '}
              <span className="text-[#0B3C5D] font-extrabold">
                {formatMoneyFixed(livePosition.netBusinessWorth)} ج.م
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Cash in Safes */}
            <div className="bg-slate-50/60 border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-700">الفلوس في الخزائن الآن</span>
                <Wallet className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-xl font-extrabold text-slate-900 font-mono-num tabular-nums">
                {formatMoneyFixed(livePosition.safesTotal)}{' '}
                <span className="text-xs font-bold text-slate-500">ج.م</span>
              </div>
              <div className="text-[11px] text-slate-600 space-y-0.5">
                {livePosition.safesList.slice(0, 2).map((sf) => (
                  <div key={sf.id} className="flex justify-between font-mono-num tabular-nums">
                    <span className="truncate">{sf.name}</span>
                    <span className="font-bold">{formatMoney(sf.balance)}</span>
                  </div>
                ))}
              </div>
              {canViewTreasury && (
                <button
                  type="button"
                  onClick={() => openTab('treasury_ledger', 'الخزينة', undefined, true)}
                  className="text-[11px] font-extrabold text-[#0B3C5D] hover:underline text-right cursor-pointer pt-1 print:hidden"
                >
                  فتح الخزينة ←
                </button>
              )}
            </div>

            {/* Receivables + Installments */}
            <div className="bg-slate-50/60 border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-700">فلوس لينا بره (عند العملاء)</span>
                <Users className="w-4 h-4 text-sky-600" />
              </div>
              <div className="text-xl font-extrabold text-sky-700 font-mono-num tabular-nums">
                {formatMoneyFixed(livePosition.receivablesTotal + livePosition.installmentsTotal)}{' '}
                <span className="text-xs font-bold text-slate-500">ج.م</span>
              </div>
              <div className="text-[11px] text-slate-600 space-y-0.5 font-mono-num tabular-nums">
                <div className="flex justify-between">
                  <span>حسابات العملاء ({livePosition.receivablesCount})</span>
                  <span className="font-bold">{formatMoney(livePosition.receivablesTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>أقساط متبقية ({livePosition.installmentsCount})</span>
                  <span className="font-bold">{formatMoney(livePosition.installmentsTotal)}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  openTab('reports', 'تقرير الآجل ومواعيد الاستحقاق', { reportType: 'credit_due_report' }, true)
                }
                className="text-[11px] font-extrabold text-[#0B3C5D] hover:underline text-right cursor-pointer pt-1 print:hidden"
              >
                متابعة المديونيات والأقساط ←
              </button>
            </div>

            {/* Payables to Suppliers */}
            <div className="bg-slate-50/60 border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-700">فلوس علينا للموردين</span>
                <FolderOpen className="w-4 h-4 text-rose-600" />
              </div>
              <div className="text-xl font-extrabold text-rose-700 font-mono-num tabular-nums">
                {formatMoneyFixed(livePosition.payablesTotal)}{' '}
                <span className="text-xs font-bold text-slate-500">ج.م</span>
              </div>
              <div className="text-[11px] text-slate-600 font-mono-num tabular-nums">
                <div>إجمالي مستحق لـ {livePosition.payablesCount} مورد/حساب دائن</div>
                <div>
                  صافي (لينا − علينا):{' '}
                  <strong
                    className={
                      livePosition.receivablesTotal +
                        livePosition.installmentsTotal -
                        livePosition.payablesTotal >=
                      0
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                    }
                  >
                    {formatMoney(
                      livePosition.receivablesTotal +
                        livePosition.installmentsTotal -
                        livePosition.payablesTotal
                    )}
                  </strong>
                </div>
              </div>
              {canViewAccounts && (
                <button
                  type="button"
                  onClick={() => openTab('accounts', 'الحسابات', undefined, true)}
                  className="text-[11px] font-extrabold text-[#0B3C5D] hover:underline text-right cursor-pointer pt-1 print:hidden"
                >
                  كشف الحسابات والموردين ←
                </button>
              )}
            </div>

            {/* Inventory Value */}
            <div className="bg-slate-50/60 border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-700">قيمة البضاعة بالمخزن الآن</span>
                <Package className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-xl font-extrabold text-emerald-700 font-mono-num tabular-nums">
                {formatMoneyFixed(livePosition.inventoryCostValue)}{' '}
                <span className="text-xs font-bold text-slate-500">ج.م</span>
              </div>
              <div className="text-[11px] text-slate-600 font-mono-num tabular-nums space-y-0.5">
                <div className="flex justify-between">
                  <span>بسعر البيع المتوقع</span>
                  <span className="font-bold">{formatMoney(livePosition.inventorySaleValue)}</span>
                </div>
                <div className="flex justify-between">
                  <span>أصناف متوفرة ({livePosition.inventoryItemsCount})</span>
                  <span
                    className={
                      livePosition.reorderAlertsCount > 0 ? 'font-bold text-amber-700' : 'font-bold'
                    }
                  >
                    نواقص: {livePosition.reorderAlertsCount}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  openTab('reports', 'تقرير جرد الأصناف والمخزون', { reportType: 'inventory_count' }, true)
                }
                className="text-[11px] font-extrabold text-[#0B3C5D] hover:underline text-right cursor-pointer pt-1 print:hidden"
              >
                عرض جرد وقيمة المخزون ←
              </button>
            </div>
          </div>
        </section>

        {/* PRACTICAL BREAKDOWNS: TOP PROFITABLE ITEMS + EXPENSE CATEGORIES + ALERTS/RECENT */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Top Profitable Items (5/12) */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">أكثر الأصناف ربحاً في الفترة</h2>
                  <p className="text-[11px] text-slate-500">الأصناف التي حققت أعلى مكسب صافي للمحل</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openTab('reports', 'تقرير تحليل المبيعات', { reportType: 'sales_analysis' }, true)
                  }
                  className="text-[11px] font-extrabold text-[#0B3C5D] hover:underline cursor-pointer print:hidden"
                >
                  تحليل المبيعات ←
                </button>
              </div>

              {topItems.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
                  لا توجد مبيعات أصناف خلال هذه الفترة
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 text-right font-bold">الصنف</th>
                        <th className="py-2 text-center font-bold">الكمية</th>
                        <th className="py-2 text-left font-bold">المبيعات</th>
                        <th className="py-2 text-left font-bold">المكسب</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {topItems.map((it) => (
                        <tr
                          key={it.itemId}
                          onClick={() =>
                            openTab(
                              'reports',
                              `حركة الصنف | ${it.itemName}`,
                              { reportType: 'item_movement', itemId: it.itemId },
                              true
                            )
                          }
                          className="hover:bg-slate-50 cursor-pointer"
                        >
                          <td className="py-2 font-bold text-slate-800 max-w-[160px] truncate">
                            {it.itemName}
                          </td>
                          <td className="py-2 text-center font-mono-num tabular-nums text-slate-600">
                            {formatMoney(it.qtySold)}
                          </td>
                          <td className="py-2 text-left font-mono-num tabular-nums text-slate-700">
                            {formatMoney(it.netSales)}
                          </td>
                          <td
                            className={`py-2 text-left font-extrabold font-mono-num tabular-nums ${
                              it.profit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {it.profit >= 0 ? '+' : ''}
                            {formatMoney(it.profit)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Expenses by Category (4/12) */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">المصروفات رايحة فين؟</h2>
                  <p className="text-[11px] text-slate-500">تفصيل مصروفات التشغيل حسب البند</p>
                </div>
                {canViewTreasury && (
                  <button
                    type="button"
                    onClick={() =>
                      openTab('treasury_analysis', 'تحليل المصروفات', { analysisMode: 'expenses' }, true)
                    }
                    className="text-[11px] font-extrabold text-[#0B3C5D] hover:underline cursor-pointer print:hidden"
                  >
                    كل المصروفات ←
                  </button>
                )}
              </div>

              {expenseCategories.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
                  لا توجد مصروفات مسجلة في هذه الفترة
                </div>
              ) : (
                <div className="space-y-3">
                  {expenseCategories.slice(0, 6).map((cat) => {
                    const pct =
                      currentMetrics.expenses > 0
                        ? Math.min(100, (cat.amount / currentMetrics.expenses) * 100)
                        : 0;
                    return (
                      <div key={cat.category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-800 truncate">{cat.category}</span>
                          <span className="font-extrabold font-mono-num tabular-nums text-rose-700 shrink-0">
                            {formatMoneyFixed(cat.amount)}{' '}
                            <span className="text-[10px] text-slate-500 font-normal">
                              ({pct.toFixed(0)}%)
                            </span>
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-rose-500 rounded-full"
                            style={{ width: `${Math.max(3, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold">
              <span className="text-slate-600">إجمالي المصروفات</span>
              <span className="text-rose-700 font-mono-num tabular-nums">
                {formatMoneyFixed(currentMetrics.expenses)} ج.م
              </span>
            </div>
          </div>

          {/* Alerts & Recent Activity (3/12) */}
          <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <h2 className="text-sm font-extrabold text-slate-900">متابعات مهمة الآن</h2>

              {/* Reorder Alerts Summary */}
              <button
                type="button"
                onClick={() => openTab('items', 'البضاعة', { onlyLowStockToken: Date.now() }, true)}
                className={`w-full text-right rounded-lg border p-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  livePosition.reorderAlertsCount > 0
                    ? 'bg-amber-50/80 border-amber-200 hover:bg-amber-100/70'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 ${
                      livePosition.reorderAlertsCount > 0 ? 'text-amber-600' : 'text-emerald-600'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900 truncate">
                      نواقص المخزن
                    </div>
                    <div className="text-[11px] text-slate-600 font-mono-num tabular-nums">
                      {livePosition.reorderAlertsCount > 0
                        ? `${livePosition.reorderAlertsCount} صنف (${livePosition.criticalOutCount} نفذ تماماً)`
                        : 'كل الأصناف متوفرة بشكل جيد'}
                    </div>
                  </div>
                </div>
              </button>

              {/* Overdue Receivables Summary */}
              <button
                type="button"
                onClick={() =>
                  openTab(
                    'reports',
                    'تقرير الآجل ومواعيد الاستحقاق',
                    { reportType: 'credit_due_report' },
                    true
                  )
                }
                className={`w-full text-right rounded-lg border p-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  livePosition.overdueCount > 0
                    ? 'bg-rose-50/80 border-rose-200 hover:bg-rose-100/70'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CalendarClock
                    className={`w-4 h-4 shrink-0 ${
                      livePosition.overdueCount > 0 ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900 truncate">
                      مواعيد تحصيل متأخرة
                    </div>
                    <div className="text-[11px] text-slate-600 font-mono-num tabular-nums">
                      {livePosition.overdueCount > 0
                        ? `${livePosition.overdueCount} متأخر بقيمة ${formatMoney(livePosition.overdueAmount)} ج.م`
                        : 'لا توجد مستحقات متأخرة'}
                    </div>
                  </div>
                </div>
              </button>
            </div>

            {/* Latest 5 Operations */}
            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <div className="text-xs font-extrabold text-slate-700">أحدث الحركات</div>
              {livePosition.recentActivities.length === 0 ? (
                <div className="text-[11px] text-slate-500 py-2">لا توجد حركات مسجلة</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {livePosition.recentActivities.slice(0, 4).map((act) => (
                    <button
                      key={act.key}
                      type="button"
                      onClick={act.onOpen}
                      className="w-full py-1.5 flex items-center justify-between gap-2 text-right hover:bg-slate-50 rounded px-1 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-slate-800 truncate">
                          {act.title}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {act.sub} • {formatDisplayDate(act.date)}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-extrabold font-mono-num tabular-nums shrink-0 ${
                          act.tone === 'positive'
                            ? 'text-emerald-700'
                            : act.tone === 'negative'
                              ? 'text-rose-700'
                              : 'text-slate-700'
                        }`}
                      >
                        {formatMoney(act.amount)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* QUICK NAVIGATION FOOTER TO OTHER REPORTS */}
        <section className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <span className="text-xs font-extrabold text-slate-700">تقارير تفصيلية سريعة:</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openTab('reports', 'تقرير الحركة اليومية', { reportType: 'daily' }, true)}
              className="bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              الحركة اليومية
            </button>
            <button
              type="button"
              onClick={() =>
                openTab('reports', 'تقرير مفصل عن مدة', { reportType: 'period_detailed' }, true)
              }
              className="bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              تقرير مفصل عن مدة
            </button>
            <button
              type="button"
              onClick={() =>
                openTab('reports', 'تقرير الشركاء والأسهم والأرباح', { reportType: 'partners_report' }, true)
              }
              className="bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 rounded-lg px-3 py-1.5 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <PieChart className="w-3.5 h-3.5 text-teal-600" />
              <span>أرباح الشركاء</span>
            </button>
            <button
              type="button"
              onClick={() =>
                openTab(
                  'reports',
                  'تقرير الآجل ومواعيد الاستحقاق',
                  { reportType: 'credit_due_report' },
                  true
                )
              }
              className="bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              الآجل والاستحقاق
            </button>
            <button
              type="button"
              onClick={() =>
                openTab('reports', 'تقرير الضرائب المستحقة (القانون المصري)', { reportType: 'egypt_taxes' }, true)
              }
              className="bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              تقرير الضرائب
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

function KpiSummaryCard({
  title,
  value,
  unit,
  icon,
  valueColor = 'text-slate-900',
  subLine1,
  subLine2,
}: {
  title: string;
  value: string;
  unit: string;
  icon: React.ReactNode;
  valueColor?: string;
  subLine1: string;
  subLine2: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-slate-600">{title}</span>
        <span className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center shrink-0">
          {icon}
        </span>
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className={`text-2xl font-extrabold font-mono-num tabular-nums ${valueColor}`}>
          {value}
        </span>
        <span className="text-xs font-bold text-slate-500">{unit}</span>
      </div>
      <div className="space-y-0.5 text-[11px] text-slate-600 pt-1.5 border-t border-slate-100 font-mono-num tabular-nums">
        <div className="truncate">{subLine1}</div>
        <div className="text-slate-500 truncate">{subLine2}</div>
      </div>
    </div>
  );
}
