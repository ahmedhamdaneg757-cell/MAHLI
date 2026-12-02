import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Power,
  Printer,
  Search,
  X,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { AccountType, InvoiceType } from '../types/sahl';
import {
  formatDisplayDate,
  formatMoney,
  getInvoiceTypeLabel,
} from '../utils/formatters';
import { triggerReliablePrint } from '../utils/printHelper';
import { isPartnerTreasuryEntry } from '../utils/partnersMath';

interface Props {
  tabId: string;
}

type PeriodPreset = 'today' | 'week' | 'month' | 'prev_month' | 'year' | 'all' | 'custom';
type SubTabId = 'overview' | 'invoices' | 'items' | 'accounts' | 'treasury';

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function PeriodDetailedReportView({ tabId }: Props) {
  const { db, currentUser, closeTab, openTab, showToast } = useSahl();

  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 8)}01`;

  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('month');
  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(today);
  const [warehouseFilter, setWarehouseFilter] = useState('');
  const [safeFilter, setSafeFilter] = useState('');
  const [userFilter, setUserFilter] = useState('');

  const [activeSubTab, setActiveSubTab] = useState<SubTabId>('overview');
  const [invoiceTypeFilter, setInvoiceTypeFilter] = useState<'all' | InvoiceType>('all');
  const [docSearch, setDocSearch] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [itemCategoryFilter, setItemCategoryFilter] = useState('');
  const [accountTypeFilter, setAccountTypeFilter] = useState<'all' | AccountType>('all');
  const [accountSearch, setAccountSearch] = useState('');
  const [treasuryTypeFilter, setTreasuryTypeFilter] = useState<'all' | 'receipt' | 'payment' | 'transfer'>('all');
  const [, setRefreshNonce] = useState(0);

  const perms = currentUser?.permissions;
  const canSeeCost = Boolean(perms?.items.canViewPurchaseCost);

  const applyPreset = (preset: PeriodPreset) => {
    setPeriodPreset(preset);
    const now = new Date();
    if (preset === 'today') {
      setFromDate(today);
      setToDate(today);
    } else if (preset === 'week') {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      setFromDate(toIsoDate(start));
      setToDate(today);
    } else if (preset === 'month') {
      setFromDate(monthStart);
      setToDate(today);
    } else if (preset === 'prev_month') {
      const firstPrev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastPrev = new Date(now.getFullYear(), now.getMonth(), 0);
      setFromDate(toIsoDate(firstPrev));
      setToDate(toIsoDate(lastPrev));
    } else if (preset === 'year') {
      setFromDate(`${today.slice(0, 4)}-01-01`);
      setToDate(today);
    } else if (preset === 'all') {
      setFromDate('2000-01-01');
      setToDate('2099-12-31');
    }
  };

  const uniqueUsers = useMemo(() => {
    if (!db) return [];
    const set = new Set<string>();
    for (const u of db.users) if (u.username) set.add(u.username);
    for (const inv of db.invoices) if (inv.username) set.add(inv.username);
    for (const tr of db.treasuryTransactions) if (tr.username) set.add(tr.username);
    return Array.from(set);
  }, [db]);

  const filteredInvoices = useMemo(() => {
    if (!db) return [];
    return db.invoices
      .filter((inv) => {
        if (inv.date < fromDate || inv.date > toDate) return false;
        if (warehouseFilter && inv.warehouseId !== warehouseFilter && inv.toWarehouseId !== warehouseFilter) {
          return false;
        }
        if (safeFilter && inv.safeId !== safeFilter) return false;
        if (userFilter && inv.username !== userFilter) return false;
        return true;
      })
      .sort((a, b) => `${b.date}-${b.createdAt}`.localeCompare(`${a.date}-${a.createdAt}`));
  }, [db, fromDate, toDate, warehouseFilter, safeFilter, userFilter]);

  const filteredTreasury = useMemo(() => {
    if (!db) return [];
    return db.treasuryTransactions
      .filter((tr) => {
        if (tr.date < fromDate || tr.date > toDate) return false;
        if (safeFilter && tr.safeId !== safeFilter && tr.toSafeId !== safeFilter) return false;
        if (userFilter && tr.username !== userFilter) return false;
        return true;
      })
      .sort((a, b) => `${b.date}-${b.time}`.localeCompare(`${a.date}-${a.time}`));
  }, [db, fromDate, toDate, safeFilter, userFilter]);

  // Core period KPIs and P&L breakdown
  const summary = useMemo(() => {
    const sales = filteredInvoices.filter((i) => i.type === 'sale');
    const saleReturns = filteredInvoices.filter((i) => i.type === 'sale_return');
    const purchases = filteredInvoices.filter((i) => i.type === 'purchase');
    const purchaseReturns = filteredInvoices.filter((i) => i.type === 'purchase_return');
    const quotes = filteredInvoices.filter((i) => i.type === 'quote');

    const sumNet = (arr: typeof filteredInvoices) => arr.reduce((s, i) => s + i.netTotal, 0);
    const sumGross = (arr: typeof filteredInvoices) => arr.reduce((s, i) => s + i.subtotal, 0);
    const sumDisc = (arr: typeof filteredInvoices) =>
      arr.reduce((s, i) => s + i.discountAmount + i.lines.reduce((ls, l) => ls + l.discountAmount, 0), 0);
    const sumCost = (arr: typeof filteredInvoices) =>
      arr.reduce((s, i) => s + i.lines.reduce((ls, l) => ls + l.costAtSale * l.quantity, 0), 0);

    const grossSales = sumGross(sales);
    const netSalesRaw = sumNet(sales);
    const salesCash = sales.filter((i) => i.paymentMethod === 'cash').reduce((s, i) => s + i.netTotal, 0);
    const salesCredit = sales.filter((i) => i.paymentMethod === 'credit').reduce((s, i) => s + i.netTotal, 0);
    const salesDiscount = sumDisc(sales);

    const netSaleReturns = sumNet(saleReturns);
    const netSales = netSalesRaw - netSaleReturns;

    const salesCost = sumCost(sales) - sumCost(saleReturns);
    const grossProfit = netSales - salesCost;
    const profitMargin = netSales > 0 ? (grossProfit / netSales) * 100 : 0;

    const grossPurchases = sumGross(purchases);
    const netPurchasesRaw = sumNet(purchases);
    const purchasesCash = purchases.filter((i) => i.paymentMethod === 'cash').reduce((s, i) => s + i.netTotal, 0);
    const purchasesCredit = purchases.filter((i) => i.paymentMethod === 'credit').reduce((s, i) => s + i.netTotal, 0);
    const purchasesDiscount = sumDisc(purchases);
    const netPurchaseReturns = sumNet(purchaseReturns);
    const netPurchases = netPurchasesRaw - netPurchaseReturns;

    const receipts = filteredTreasury.filter((t) => t.type === 'receipt');
    const payments = filteredTreasury.filter((t) => t.type === 'payment');
    const transfers = filteredTreasury.filter((t) => t.type === 'transfer');

    const totalReceipts = receipts.reduce((s, t) => s + t.amount, 0);
    const totalPayments = payments.reduce((s, t) => s + t.amount, 0);

    // Separate operational expenses / non-supplier payments and other revenues for estimated net profit
    const expenseStandaloneTotal = payments
      .filter(
        (t) =>
          t.category &&
          t.category !== 'سداد مورد' &&
          t.category !== 'دفعة لمورد' &&
          !isPartnerTreasuryEntry(t.category, t.reference)
      )
      .reduce((s, t) => s + t.amount, 0);
    const otherRevenueTotal = receipts
      .filter(
        (t) =>
          t.category &&
          t.category !== 'تحصيل من عميل' &&
          t.category !== 'دفعة من عميل' &&
          !isPartnerTreasuryEntry(t.category, t.reference)
      )
      .reduce((s, t) => s + t.amount, 0);

    const netPeriodProfit = grossProfit + otherRevenueTotal - expenseStandaloneTotal;

    return {
      salesCount: sales.length,
      saleReturnsCount: saleReturns.length,
      purchasesCount: purchases.length,
      purchaseReturnsCount: purchaseReturns.length,
      quotesCount: quotes.length,
      grossSales,
      netSalesRaw,
      salesCash,
      salesCredit,
      salesDiscount,
      netSaleReturns,
      netSales,
      salesCost,
      grossProfit,
      profitMargin,
      grossPurchases,
      netPurchasesRaw,
      purchasesCash,
      purchasesCredit,
      purchasesDiscount,
      netPurchaseReturns,
      netPurchases,
      receiptsCount: receipts.length,
      paymentsCount: payments.length,
      transfersCount: transfers.length,
      totalReceipts,
      totalPayments,
      netTreasury: totalReceipts - totalPayments,
      expenseStandaloneTotal,
      otherRevenueTotal,
      netPeriodProfit,
    };
  }, [filteredInvoices, filteredTreasury]);

  // Safe movements during period
  const safeRows = useMemo(() => {
    if (!db) return [];
    const targetSafes = safeFilter ? db.safes.filter((s) => s.id === safeFilter) : db.safes;
    return targetSafes.map((safe) => {
      let cashIn = 0;
      let cashOut = 0;

      for (const inv of filteredInvoices) {
        if (inv.safeId !== safe.id || inv.paymentMethod !== 'cash') continue;
        if (inv.type === 'sale' || inv.type === 'purchase_return') {
          cashIn += inv.paidAmount || inv.netTotal;
        } else if (inv.type === 'purchase' || inv.type === 'sale_return') {
          cashOut += inv.paidAmount || inv.netTotal;
        }
      }

      for (const tr of filteredTreasury) {
        if (tr.type === 'receipt' && tr.safeId === safe.id) {
          cashIn += tr.amount;
        } else if (tr.type === 'payment' && tr.safeId === safe.id) {
          cashOut += tr.amount;
        } else if (tr.type === 'transfer') {
          if (tr.safeId === safe.id) cashOut += tr.amount;
          if (tr.toSafeId === safe.id) cashIn += tr.amount;
        }
      }

      return {
        id: safe.id,
        name: safe.name,
        cashIn,
        cashOut,
        netPeriod: cashIn - cashOut,
        currentBalance: safe.balance,
      };
    });
  }, [db, safeFilter, filteredInvoices, filteredTreasury]);

  // Day-by-day breakdown inside the selected period
  const dailyBreakdownRows = useMemo(() => {
    const map = new Map<
      string,
      {
        date: string;
        docsCount: number;
        netSale: number;
        profit: number;
        netPurchase: number;
        receipts: number;
        payments: number;
      }
    >();

    const ensure = (date: string) => {
      let row = map.get(date);
      if (!row) {
        row = { date, docsCount: 0, netSale: 0, profit: 0, netPurchase: 0, receipts: 0, payments: 0 };
        map.set(date, row);
      }
      return row;
    };

    for (const inv of filteredInvoices) {
      const r = ensure(inv.date);
      r.docsCount += 1;
      const cost = inv.lines.reduce((s, l) => s + l.costAtSale * l.quantity, 0);
      if (inv.type === 'sale') {
        r.netSale += inv.netTotal;
        r.profit += inv.netTotal - cost;
      } else if (inv.type === 'sale_return') {
        r.netSale -= inv.netTotal;
        r.profit -= inv.netTotal - cost;
      } else if (inv.type === 'purchase') {
        r.netPurchase += inv.netTotal;
      } else if (inv.type === 'purchase_return') {
        r.netPurchase -= inv.netTotal;
      }
    }

    for (const tr of filteredTreasury) {
      const r = ensure(tr.date);
      r.docsCount += 1;
      if (tr.type === 'receipt') r.receipts += tr.amount;
      if (tr.type === 'payment') r.payments += tr.amount;
    }

    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [filteredInvoices, filteredTreasury]);

  // Detailed items performance in period
  const itemRows = useMemo(() => {
    if (!db) return [];
    const map = new Map<
      string,
      {
        id: string;
        codeNumber: number;
        name: string;
        category: string;
        baseUnit: string;
        soldQty: number;
        returnSoldQty: number;
        netSoldValue: number;
        costTotal: number;
        boughtQty: number;
        netBoughtValue: number;
        currentStock: number;
      }
    >();

    for (const itm of db.items) {
      const stock = warehouseFilter
        ? itm.stockByWarehouse[warehouseFilter] ?? 0
        : Object.values(itm.stockByWarehouse).reduce((a, b) => a + b, 0);
      map.set(itm.id, {
        id: itm.id,
        codeNumber: itm.codeNumber,
        name: itm.name,
        category: itm.category || '-',
        baseUnit: itm.baseUnit,
        soldQty: 0,
        returnSoldQty: 0,
        netSoldValue: 0,
        costTotal: 0,
        boughtQty: 0,
        netBoughtValue: 0,
        currentStock: stock,
      });
    }

    for (const inv of filteredInvoices) {
      for (const l of inv.lines) {
        const entry = map.get(l.itemId);
        if (!entry) continue;
        const baseQty = l.quantity * (l.unitRatio || 1);
        if (inv.type === 'sale') {
          entry.soldQty += baseQty;
          entry.netSoldValue += l.total;
          entry.costTotal += l.costAtSale * l.quantity;
        } else if (inv.type === 'sale_return') {
          entry.returnSoldQty += baseQty;
          entry.netSoldValue -= l.total;
          entry.costTotal -= l.costAtSale * l.quantity;
        } else if (inv.type === 'purchase') {
          entry.boughtQty += baseQty;
          entry.netBoughtValue += l.total;
        } else if (inv.type === 'purchase_return') {
          entry.boughtQty -= baseQty;
          entry.netBoughtValue -= l.total;
        }
      }
    }

    const q = itemSearch.trim().toLowerCase();
    return Array.from(map.values())
      .filter((r) => {
        if (r.soldQty === 0 && r.returnSoldQty === 0 && r.boughtQty === 0) return false;
        if (itemCategoryFilter && r.category !== itemCategoryFilter) return false;
        if (q && !r.name.toLowerCase().includes(q) && !String(r.codeNumber).includes(q)) return false;
        return true;
      })
      .map((r) => {
        const netSoldQty = r.soldQty - r.returnSoldQty;
        const profit = r.netSoldValue - r.costTotal;
        const margin = r.netSoldValue > 0 ? (profit / r.netSoldValue) * 100 : 0;
        return { ...r, netSoldQty, profit, margin };
      })
      .sort((a, b) => b.netSoldValue - a.netSoldValue);
  }, [db, warehouseFilter, filteredInvoices, itemSearch, itemCategoryFilter]);

  // Accounts activity in period
  const accountRows = useMemo(() => {
    if (!db) return [];
    const map = new Map<
      string,
      {
        id: string;
        accountNumber: number | string;
        name: string;
        type: AccountType | 'نقدى';
        salesNet: number;
        purchasesNet: number;
        receipts: number;
        payments: number;
        docsCount: number;
        currentNetBalance: number;
      }
    >();

    for (const acc of db.accounts) {
      map.set(acc.id, {
        id: acc.id,
        accountNumber: acc.accountNumber,
        name: acc.name,
        type: acc.type,
        salesNet: 0,
        purchasesNet: 0,
        receipts: 0,
        payments: 0,
        docsCount: 0,
        currentNetBalance: acc.debit - acc.credit,
      });
    }

    for (const inv of filteredInvoices) {
      if (!inv.accountId) continue;
      const row = map.get(inv.accountId);
      if (!row) continue;
      row.docsCount += 1;
      if (inv.type === 'sale') row.salesNet += inv.netTotal;
      else if (inv.type === 'sale_return') row.salesNet -= inv.netTotal;
      else if (inv.type === 'purchase') row.purchasesNet += inv.netTotal;
      else if (inv.type === 'purchase_return') row.purchasesNet -= inv.netTotal;
    }

    for (const tr of filteredTreasury) {
      if (!tr.accountId) continue;
      const row = map.get(tr.accountId);
      if (!row) continue;
      row.docsCount += 1;
      if (tr.type === 'receipt') row.receipts += tr.amount;
      else if (tr.type === 'payment') row.payments += tr.amount;
    }

    const q = accountSearch.trim().toLowerCase();
    return Array.from(map.values())
      .filter((r) => {
        if (r.docsCount === 0) return false;
        if (accountTypeFilter !== 'all' && r.type !== accountTypeFilter) return false;
        if (q && !r.name.toLowerCase().includes(q) && !String(r.accountNumber).includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.salesNet + b.purchasesNet - (a.salesNet + a.purchasesNet));
  }, [db, filteredInvoices, filteredTreasury, accountTypeFilter, accountSearch]);

  // Treasury category grouping
  const categoryBreakdown = useMemo(() => {
    const expMap = new Map<string, { category: string; count: number; total: number }>();
    const revMap = new Map<string, { category: string; count: number; total: number }>();

    for (const tr of filteredTreasury) {
      const cat = tr.category || (tr.type === 'payment' ? 'مصروفات عامة' : 'إيرادات عامة');
      if (tr.type === 'payment') {
        const prev = expMap.get(cat) || { category: cat, count: 0, total: 0 };
        prev.count += 1;
        prev.total += tr.amount;
        expMap.set(cat, prev);
      } else if (tr.type === 'receipt') {
        const prev = revMap.get(cat) || { category: cat, count: 0, total: 0 };
        prev.count += 1;
        prev.total += tr.amount;
        revMap.set(cat, prev);
      }
    }

    return {
      expenses: Array.from(expMap.values()).sort((a, b) => b.total - a.total),
      receipts: Array.from(revMap.values()).sort((a, b) => b.total - a.total),
    };
  }, [filteredTreasury]);

  const visibleInvoices = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return filteredInvoices.filter((inv) => {
      if (invoiceTypeFilter !== 'all' && inv.type !== invoiceTypeFilter) return false;
      if (q) {
        const hay = `${inv.invoiceNumber} ${inv.accountName} ${inv.reference} ${inv.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [filteredInvoices, invoiceTypeFilter, docSearch]);

  const visibleTreasury = useMemo(() => {
    return filteredTreasury.filter((tr) => treasuryTypeFilter === 'all' || tr.type === treasuryTypeFilter);
  }, [filteredTreasury, treasuryTypeFilter]);

  if (!db || !perms) return null;

  const activeWarehouseLabel = warehouseFilter
    ? db.warehouses.find((w) => w.id === warehouseFilter)?.name || ''
    : 'جميع المخازن';
  const activeSafeLabel = safeFilter
    ? db.safes.find((s) => s.id === safeFilter)?.name || ''
    : 'جميع الخزائن';

  const exportPeriodExcel = () => {
    const invRowsHtml = filteredInvoices
      .map(
        (inv, idx) => `
        <tr>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${idx + 1}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${formatDisplayDate(inv.date)}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${getInvoiceTypeLabel(inv.type)}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${inv.invoiceNumber}</td>
          <td style="border:1px solid #999;padding:4px;">${inv.accountName || '-'}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${inv.paymentMethod === 'cash' ? 'نقدى' : 'آجل'}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${inv.subtotal.toFixed(2)}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${inv.discountAmount.toFixed(2)}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${inv.netTotal.toFixed(2)}</td>
        </tr>`
      )
      .join('');

    const itemsRowsHtml = itemRows
      .map(
        (r, idx) => `
        <tr>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${idx + 1}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${r.codeNumber}</td>
          <td style="border:1px solid #999;padding:4px;">${r.name}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${r.netSoldQty}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${r.netSoldValue.toFixed(2)}</td>
          ${canSeeCost ? `<td style="border:1px solid #999;padding:4px;text-align:center;">${r.costTotal.toFixed(2)}</td><td style="border:1px solid #999;padding:4px;text-align:center;">${r.profit.toFixed(2)}</td>` : ''}
          <td style="border:1px solid #999;padding:4px;text-align:center;">${r.boughtQty}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${r.netBoughtValue.toFixed(2)}</td>
        </tr>`
      )
      .join('');

    const html = `
      <html dir="rtl" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
        <head><meta charset="UTF-8" /></head>
        <body style="font-family:Tahoma,Arial,sans-serif;direction:rtl;">
          <table style="border-collapse:collapse;">
            <tr><td colspan="9" style="font-size:20px;font-weight:bold;">تقرير مفصل عن مدة - ${db.settings.projectName}</td></tr>
            <tr><td colspan="9">الفترة: من ${formatDisplayDate(fromDate)} إلى ${formatDisplayDate(toDate)} | المخزن: ${activeWarehouseLabel} | الخزينة: ${activeSafeLabel}</td></tr>
            <tr><td colspan="9" style="height:10px;"></td></tr>
            <tr style="background:#12A154;color:#fff;font-weight:bold;">
              <th colspan="2" style="border:1px solid #333;padding:5px;">البيان المالى</th>
              <th style="border:1px solid #333;padding:5px;">القيمة</th>
            </tr>
            <tr><td colspan="2" style="border:1px solid #999;padding:4px;">صافى المبيعات</td><td style="border:1px solid #999;padding:4px;">${summary.netSales.toFixed(2)}</td></tr>
            <tr><td colspan="2" style="border:1px solid #999;padding:4px;">صافى المشتريات</td><td style="border:1px solid #999;padding:4px;">${summary.netPurchases.toFixed(2)}</td></tr>
            ${canSeeCost ? `<tr><td colspan="2" style="border:1px solid #999;padding:4px;">تكلفة المبيعات</td><td style="border:1px solid #999;padding:4px;">${summary.salesCost.toFixed(2)}</td></tr><tr><td colspan="2" style="border:1px solid #999;padding:4px;">مجمل الربح</td><td style="border:1px solid #999;padding:4px;">${summary.grossProfit.toFixed(2)}</td></tr>` : ''}
            <tr><td colspan="2" style="border:1px solid #999;padding:4px;">إجمالى المقبوضات</td><td style="border:1px solid #999;padding:4px;">${summary.totalReceipts.toFixed(2)}</td></tr>
            <tr><td colspan="2" style="border:1px solid #999;padding:4px;">إجمالى المصروفات والسداد</td><td style="border:1px solid #999;padding:4px;">${summary.totalPayments.toFixed(2)}</td></tr>
            <tr><td colspan="9" style="height:14px;"></td></tr>
            <tr><td colspan="9" style="font-size:16px;font-weight:bold;">الفواتير والمستندات</td></tr>
            <tr style="background:#f3f4f6;font-weight:bold;">
              <th style="border:1px solid #333;padding:4px;">م</th>
              <th style="border:1px solid #333;padding:4px;">التاريخ</th>
              <th style="border:1px solid #333;padding:4px;">النوع</th>
              <th style="border:1px solid #333;padding:4px;">رقم</th>
              <th style="border:1px solid #333;padding:4px;">الحساب</th>
              <th style="border:1px solid #333;padding:4px;">السداد</th>
              <th style="border:1px solid #333;padding:4px;">الإجمالى</th>
              <th style="border:1px solid #333;padding:4px;">الخصم</th>
              <th style="border:1px solid #333;padding:4px;">الصافى</th>
            </tr>
            ${invRowsHtml}
            <tr><td colspan="9" style="height:14px;"></td></tr>
            <tr><td colspan="9" style="font-size:16px;font-weight:bold;">تفاصيل الأصناف خلال المدة</td></tr>
            <tr style="background:#f3f4f6;font-weight:bold;">
              <th style="border:1px solid #333;padding:4px;">م</th>
              <th style="border:1px solid #333;padding:4px;">رقم الصنف</th>
              <th style="border:1px solid #333;padding:4px;">اسم الصنف</th>
              <th style="border:1px solid #333;padding:4px;">صافى كمية البيع</th>
              <th style="border:1px solid #333;padding:4px;">صافى المبيعات</th>
              ${canSeeCost ? `<th style="border:1px solid #333;padding:4px;">التكلفة</th><th style="border:1px solid #333;padding:4px;">الربح</th>` : ''}
              <th style="border:1px solid #333;padding:4px;">كمية الشراء</th>
              <th style="border:1px solid #333;padding:4px;">صافى المشتريات</th>
            </tr>
            ${itemsRowsHtml}
          </table>
        </body>
      </html>`;

    const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `تقرير-مدة-مفصل-${fromDate}-to-${toDate}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('تم تصدير التقرير التفصيلى لإكسل');
  };

  const subTabs: Array<{ id: SubTabId; label: string; count?: number }> = [
    { id: 'overview', label: 'ملخص المدة وقائمة الدخل' },
    { id: 'invoices', label: 'الفواتير والمستندات', count: filteredInvoices.length },
    { id: 'items', label: 'تفاصيل الأصناف', count: itemRows.length },
    { id: 'accounts', label: 'العملاء والموردين', count: accountRows.length },
    { id: 'treasury', label: 'حركة الخزينة والبنود', count: filteredTreasury.length },
  ];

  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden p-4 gap-3">
      {/* Print-only Header */}
      <div className="hidden print:block border-b-2 border-slate-800 pb-2 mb-2">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">{db.settings.projectName}</h1>
            <div className="text-sm font-bold text-[#00A2E8]">تقرير مفصل عن مدة</div>
          </div>
          <div className="text-xs text-left font-mono-num">
            <div>
              الفترة: {formatDisplayDate(fromDate)} إلى {formatDisplayDate(toDate)}
            </div>
            <div>
              المخزن: {activeWarehouseLabel} | الخزينة: {activeSafeLabel}
            </div>
          </div>
        </div>
      </div>

      {/* Screen Header */}
      <div className="no-print flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#00A2E8]">تقرير مفصل عن مدة</h1>
          <span className="text-xs font-semibold text-slate-500 bg-slate-100 border border-slate-300 px-2.5 py-1 font-mono-num">
            {formatDisplayDate(fromDate)} — {formatDisplayDate(toDate)}
          </span>
        </div>
        <button
          type="button"
          onClick={() => closeTab(tabId)}
          className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer"
        >
          <Power className="w-4 h-4 text-rose-600" />
          <span>إغلاق</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="no-print bg-[#F8FAFC] border border-slate-300 p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end text-xs">
        <div className="lg:col-span-9 space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <label className="font-bold text-slate-700">الفترة</label>
              <select
                value={periodPreset}
                onChange={(e) => applyPreset(e.target.value as PeriodPreset)}
                className="border border-slate-400 px-2.5 py-1 bg-white font-semibold"
              >
                <option value="today">اليوم</option>
                <option value="week">آخر 7 أيام</option>
                <option value="month">الشهر الحالى</option>
                <option value="prev_month">الشهر السابق</option>
                <option value="year">السنة الحالية</option>
                <option value="all">كل الفترات</option>
                <option value="custom">مخصص</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <label className="font-bold text-slate-700">من</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setPeriodPreset('custom');
                  setFromDate(e.target.value);
                }}
                className="border border-slate-400 px-2 py-1 bg-white font-mono-num"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <label className="font-bold text-slate-700">إلى</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setPeriodPreset('custom');
                  setToDate(e.target.value);
                }}
                className="border border-slate-400 px-2 py-1 bg-white font-mono-num"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1">
              <label className="font-bold text-slate-700">المخزن</label>
              <select
                value={warehouseFilter}
                onChange={(e) => setWarehouseFilter(e.target.value)}
                className="border border-slate-400 px-2 py-1 bg-white min-w-[140px]"
              >
                <option value="">جميع المخازن</option>
                {db.warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
              {warehouseFilter && (
                <button
                  type="button"
                  onClick={() => setWarehouseFilter('')}
                  className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-1 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1">
              <label className="font-bold text-slate-700">الخزينة</label>
              <select
                value={safeFilter}
                onChange={(e) => setSafeFilter(e.target.value)}
                className="border border-slate-400 px-2 py-1 bg-white min-w-[140px]"
              >
                <option value="">جميع الخزائن</option>
                {db.safes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {safeFilter && (
                <button
                  type="button"
                  onClick={() => setSafeFilter('')}
                  className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-1 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1">
              <label className="font-bold text-slate-700">المستخدم</label>
              <select
                value={userFilter}
                onChange={(e) => setUserFilter(e.target.value)}
                className="border border-slate-400 px-2 py-1 bg-white min-w-[130px]"
              >
                <option value="">الكل</option>
                {uniqueUsers.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="lg:col-span-3 flex flex-wrap lg:justify-end gap-1.5">
          <button
            type="button"
            onClick={() => {
              setRefreshNonce((n) => n + 1);
              showToast('تم تحديث بيانات التقرير للمدة المحددة', 'info');
            }}
            className="bg-[#12A154] hover:bg-[#0e8846] text-white px-4 py-2 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>عرض التقرير</span>
          </button>
          <button
            type="button"
            onClick={() => {
              showToast('جارى الطباعة', 'info');
              triggerReliablePrint({
                title: 'تقرير مفصل عن مدة',
                filename: `period-detailed-${fromDate}-to-${toDate}.html`,
                showToast,
              });
            }}
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-3 py-2 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-700" />
            <span>طباعة</span>
          </button>
          <button
            type="button"
            onClick={exportPeriodExcel}
            title="تصدير لإكسل"
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-3 py-2 flex items-center gap-1 font-bold text-[#12A154] cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>إكسل</span>
          </button>
        </div>
      </div>

      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
        <div className="border border-emerald-200 bg-emerald-50/70 p-2.5">
          <div className="text-slate-600 font-bold">صافى المبيعات ({summary.salesCount})</div>
          <div className="text-lg font-extrabold font-mono-num text-[#12A154] mt-0.5">
            {formatMoney(summary.netSales)}
          </div>
          <div className="text-[11px] text-slate-600 font-mono-num mt-0.5">
            نقدى: {formatMoney(summary.salesCash)} | آجل: {formatMoney(summary.salesCredit)}
          </div>
        </div>

        <div className="border border-orange-200 bg-orange-50/70 p-2.5">
          <div className="text-slate-600 font-bold">صافى المشتريات ({summary.purchasesCount})</div>
          <div className="text-lg font-extrabold font-mono-num text-[#D94E28] mt-0.5">
            {formatMoney(summary.netPurchases)}
          </div>
          <div className="text-[11px] text-slate-600 font-mono-num mt-0.5">
            نقدى: {formatMoney(summary.purchasesCash)} | آجل: {formatMoney(summary.purchasesCredit)}
          </div>
        </div>

        <div className="border border-sky-200 bg-sky-50/70 p-2.5">
          <div className="text-slate-600 font-bold">مجمل ربح المبيعات</div>
          <div className="text-lg font-extrabold font-mono-num text-[#0284C7] mt-0.5">
            {canSeeCost ? formatMoney(summary.grossProfit) : '—'}
          </div>
          <div className="text-[11px] text-slate-600 font-mono-num mt-0.5">
            {canSeeCost
              ? `التكلفة: ${formatMoney(summary.salesCost)} (${summary.profitMargin.toFixed(1)}%)`
              : 'صلاحية التكلفة مغلقة'}
          </div>
        </div>

        <div className="border border-amber-200 bg-amber-50/70 p-2.5">
          <div className="text-slate-600 font-bold">مقبوضات الخزينة ({summary.receiptsCount})</div>
          <div className="text-lg font-extrabold font-mono-num text-amber-700 mt-0.5">
            {formatMoney(summary.totalReceipts)}
          </div>
          <div className="text-[11px] text-slate-600 font-mono-num mt-0.5">
            إيرادات أخرى: {formatMoney(summary.otherRevenueTotal)}
          </div>
        </div>

        <div className="border border-rose-200 bg-rose-50/70 p-2.5">
          <div className="text-slate-600 font-bold">مصروفات وسداد ({summary.paymentsCount})</div>
          <div className="text-lg font-extrabold font-mono-num text-rose-700 mt-0.5">
            {formatMoney(summary.totalPayments)}
          </div>
          <div className="text-[11px] text-slate-600 font-mono-num mt-0.5">
            مصروفات تشغيل: {formatMoney(summary.expenseStandaloneTotal)}
          </div>
        </div>

        <div className="border border-slate-300 bg-[#0B3C5D] text-white p-2.5">
          <div className="text-white/80 font-bold">صافى نتيجة المدة</div>
          <div className="text-lg font-extrabold font-mono-num mt-0.5">
            {canSeeCost ? formatMoney(summary.netPeriodProfit) : formatMoney(summary.netTreasury)}
          </div>
          <div className="text-[11px] text-white/75 font-mono-num mt-0.5">
            {canSeeCost
              ? `مرتجعات بيع: ${formatMoney(summary.netSaleReturns)}`
              : `صافى الخزينة: ${formatMoney(summary.netTreasury)}`}
          </div>
        </div>
      </div>

      {/* Sub-Tabs Strip */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="no-print flex flex-wrap items-end gap-1 border-b border-slate-300 px-1">
          {subTabs.map((t) => {
            const active = activeSubTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveSubTab(t.id)}
                className={`px-4 py-1.5 text-xs font-bold border border-b-0 rounded-t-md cursor-pointer flex items-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-white text-slate-900 border-slate-300 -mb-px pb-2 z-10'
                    : 'bg-[#E2E8F0] hover:bg-[#CBD5E1] text-slate-700 border-slate-300'
                }`}
              >
                <span>{t.label}</span>
                {typeof t.count === 'number' && (
                  <span className="bg-slate-600/15 px-1.5 py-0.2 text-[10px] font-mono-num rounded">
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex-1 border border-t-0 border-slate-300 bg-white overflow-auto p-3">
          {/* SUB-TAB 1: ملخص المدة وقائمة الدخل */}
          {activeSubTab === 'overview' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Income & Trading Summary */}
                <div className="lg:col-span-6 border border-slate-300">
                  <div className="bg-[#12A154] text-white px-3 py-1.5 text-sm font-bold">
                    ملخص المتاجرة والأرباح والخسائر للمدة
                  </div>
                  <table className="w-full text-xs border-collapse">
                    <tbody>
                      <tr className="border-b border-slate-200">
                        <td className="p-2 font-semibold text-slate-700">إجمالى المبيعات قبل الخصم ({summary.salesCount} فاتورة)</td>
                        <td className="p-2 text-left font-mono-num font-bold">{formatMoney(summary.grossSales)}</td>
                      </tr>
                      <tr className="border-b border-slate-200">
                        <td className="p-2 font-semibold text-slate-700">(-) خصومات المبيعات الممنوحة</td>
                        <td className="p-2 text-left font-mono-num text-rose-700">{formatMoney(summary.salesDiscount)}</td>
                      </tr>
                      <tr className="border-b border-slate-200">
                        <td className="p-2 font-semibold text-slate-700">(-) مرتجع المبيعات ({summary.saleReturnsCount} فاتورة)</td>
                        <td className="p-2 text-left font-mono-num text-rose-700">{formatMoney(summary.netSaleReturns)}</td>
                      </tr>
                      <tr className="border-b border-slate-300 bg-emerald-50 font-bold">
                        <td className="p-2 text-[#0B773D]">(=) صافى المبيعات المحققة</td>
                        <td className="p-2 text-left font-mono-num text-[#0B773D] text-sm">{formatMoney(summary.netSales)}</td>
                      </tr>
                      {canSeeCost && (
                        <>
                          <tr className="border-b border-slate-200">
                            <td className="p-2 font-semibold text-slate-700">(-) تكلفة البضاعة المباعة</td>
                            <td className="p-2 text-left font-mono-num">{formatMoney(summary.salesCost)}</td>
                          </tr>
                          <tr className="border-b border-slate-300 bg-sky-50 font-bold">
                            <td className="p-2 text-[#0284C7]">(=) مجمل ربح المبيعات ({summary.profitMargin.toFixed(1)}%)</td>
                            <td className="p-2 text-left font-mono-num text-[#0284C7] text-sm">
                              {formatMoney(summary.grossProfit)}
                            </td>
                          </tr>
                        </>
                      )}
                      <tr className="border-b border-slate-200">
                        <td className="p-2 font-semibold text-slate-700">(+) إيرادات سندات قبض أخرى</td>
                        <td className="p-2 text-left font-mono-num text-emerald-700">{formatMoney(summary.otherRevenueTotal)}</td>
                      </tr>
                      <tr className="border-b border-slate-200">
                        <td className="p-2 font-semibold text-slate-700">(-) مصروفات التشغيل والسندات</td>
                        <td className="p-2 text-left font-mono-num text-rose-700">{formatMoney(summary.expenseStandaloneTotal)}</td>
                      </tr>
                      {canSeeCost && (
                        <tr className="bg-[#0B3C5D] text-white font-bold">
                          <td className="p-2.5 text-sm">(=) صافى ربح المدة التقديرى</td>
                          <td className="p-2.5 text-left font-mono-num text-base">{formatMoney(summary.netPeriodProfit)}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Purchases & Safe Movements Summary */}
                <div className="lg:col-span-6 space-y-4">
                  <div className="border border-slate-300">
                    <div className="bg-[#E85222] text-white px-3 py-1.5 text-sm font-bold">
                      ملخص المشتريات والمستندات الأخرى
                    </div>
                    <table className="w-full text-xs border-collapse">
                      <tbody>
                        <tr className="border-b border-slate-200">
                          <td className="p-2 font-semibold">إجمالى فواتير الشراء ({summary.purchasesCount})</td>
                          <td className="p-2 text-left font-mono-num font-bold">{formatMoney(summary.netPurchasesRaw)}</td>
                        </tr>
                        <tr className="border-b border-slate-200">
                          <td className="p-2 font-semibold">(-) مرتجع الشراء ({summary.purchaseReturnsCount})</td>
                          <td className="p-2 text-left font-mono-num text-emerald-700">{formatMoney(summary.netPurchaseReturns)}</td>
                        </tr>
                        <tr className="border-b border-slate-200 bg-orange-50 font-bold">
                          <td className="p-2 text-[#D94E28]">(=) صافى المشتريات (خصم مكتسب: {formatMoney(summary.purchasesDiscount)})</td>
                          <td className="p-2 text-left font-mono-num text-[#D94E28]">{formatMoney(summary.netPurchases)}</td>
                        </tr>
                        <tr>
                          <td className="p-2 font-semibold">عروض الأسعار المسجلة خلال المدة</td>
                          <td className="p-2 text-left font-mono-num font-bold">{summary.quotesCount} عرض</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="border border-slate-300">
                    <div className="bg-[#0B3C5D] text-white px-3 py-1.5 text-sm font-bold">
                      حركة الخزائن خلال المدة
                    </div>
                    <table className="w-full text-xs border-collapse">
                      <thead className="bg-slate-100 border-b border-slate-300 text-slate-700">
                        <tr>
                          <th className="p-1.5 text-right border-l border-slate-200">الخزينة</th>
                          <th className="p-1.5 text-center border-l border-slate-200">وارد المدة</th>
                          <th className="p-1.5 text-center border-l border-slate-200">منصرف المدة</th>
                          <th className="p-1.5 text-center border-l border-slate-200">صافى المدة</th>
                          <th className="p-1.5 text-center">الرصيد الحالى</th>
                        </tr>
                      </thead>
                      <tbody>
                        {safeRows.map((s) => (
                          <tr key={s.id} className="border-b border-slate-200">
                            <td className="p-1.5 font-semibold border-l border-slate-200">{s.name}</td>
                            <td className="p-1.5 text-center font-mono-num text-emerald-700 border-l border-slate-200">
                              {formatMoney(s.cashIn)}
                            </td>
                            <td className="p-1.5 text-center font-mono-num text-rose-700 border-l border-slate-200">
                              {formatMoney(s.cashOut)}
                            </td>
                            <td className="p-1.5 text-center font-mono-num font-bold border-l border-slate-200">
                              {formatMoney(s.netPeriod)}
                            </td>
                            <td className="p-1.5 text-center font-mono-num font-bold text-[#0B3C5D]">
                              {formatMoney(s.currentBalance)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Day-by-Day Table inside the period */}
              <div className="border border-slate-300">
                <div className="bg-slate-800 text-white px-3 py-1.5 text-xs font-bold flex items-center justify-between">
                  <span>التوزيع اليومى التفصيلى داخل المدة</span>
                  <span className="font-mono-num">{dailyBreakdownRows.length} يوم نشط</span>
                </div>
                <div className="overflow-auto max-h-72">
                  <table className="w-full text-xs border-collapse whitespace-nowrap">
                    <thead className="bg-slate-100 border-b border-slate-300 font-bold sticky top-0">
                      <tr>
                        <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                        <th className="p-2 border-l border-slate-200 text-center">عدد الحركات</th>
                        <th className="p-2 border-l border-slate-200 text-center">صافى المبيعات</th>
                        {canSeeCost && <th className="p-2 border-l border-slate-200 text-center">ربح المبيعات</th>}
                        <th className="p-2 border-l border-slate-200 text-center">صافى المشتريات</th>
                        <th className="p-2 border-l border-slate-200 text-center">سندات قبض</th>
                        <th className="p-2 text-center">سندات صرف</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dailyBreakdownRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-6 text-center text-slate-400">
                            لا توجد حركات مسجلة فى هذه المدة
                          </td>
                        </tr>
                      ) : (
                        dailyBreakdownRows.map((d, idx) => (
                          <tr key={d.date} className={`border-b border-slate-200 ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold">
                              {formatDisplayDate(d.date)}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{d.docsCount}</td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold text-[#12A154]">
                              {formatMoney(d.netSale)}
                            </td>
                            {canSeeCost && (
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold text-[#0284C7]">
                                {formatMoney(d.profit)}
                              </td>
                            )}
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num text-[#D94E28]">
                              {formatMoney(d.netPurchase)}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num text-emerald-700">
                              {formatMoney(d.receipts)}
                            </td>
                            <td className="p-1.5 text-center font-mono-num text-rose-700">
                              {formatMoney(d.payments)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 2: الفواتير والمستندات */}
          {activeSubTab === 'invoices' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={invoiceTypeFilter}
                  onChange={(e) => setInvoiceTypeFilter(e.target.value as 'all' | InvoiceType)}
                  className="border border-slate-400 px-2.5 py-1 bg-white font-semibold"
                >
                  <option value="all">كل المستندات ({filteredInvoices.length})</option>
                  <option value="sale">بيع</option>
                  <option value="sale_return">مرتجع بيع</option>
                  <option value="purchase">شراء</option>
                  <option value="purchase_return">مرتجع شراء</option>
                  <option value="quote">عرض أسعار</option>
                  <option value="stock_count">جرد مخزن</option>
                  <option value="transfer">تحويل لمخزن</option>
                </select>
                <input
                  type="text"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder="بحث برقم الفاتورة أو الحساب أو المرجع..."
                  className="border border-slate-400 px-2.5 py-1 w-64 focus:outline-none focus:border-[#00A2E8]"
                />
                <span className="text-[11px] text-slate-500">انقر مرتين على أى فاتورة لفتحها</span>
              </div>

              <div className="border border-slate-300 overflow-auto max-h-[55vh]">
                <table className="w-full text-xs border-collapse whitespace-nowrap">
                  <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0">
                    <tr>
                      <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                      <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                      <th className="p-2 border-l border-slate-200 text-center">النوع</th>
                      <th className="p-2 border-l border-slate-200 text-center">رقم</th>
                      <th className="p-2 border-l border-slate-200 text-right">الحساب</th>
                      <th className="p-2 border-l border-slate-200 text-center">السداد</th>
                      <th className="p-2 border-l border-slate-200 text-center">المخزن</th>
                      <th className="p-2 border-l border-slate-200 text-center">الخزينة</th>
                      <th className="p-2 border-l border-slate-200 text-center">الإجمالى</th>
                      <th className="p-2 border-l border-slate-200 text-center">الخصم</th>
                      <th className="p-2 border-l border-slate-200 text-center">الصافى</th>
                      {canSeeCost && <th className="p-2 border-l border-slate-200 text-center">الربح</th>}
                      <th className="p-2 text-center">المستخدم</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleInvoices.length === 0 ? (
                      <tr>
                        <td colSpan={13} className="p-8 text-center text-slate-400">
                          لا توجد فواتير مطابقة
                        </td>
                      </tr>
                    ) : (
                      visibleInvoices.map((inv, idx) => {
                        const cost = inv.lines.reduce((s, l) => s + l.costAtSale * l.quantity, 0);
                        const profit = inv.type === 'sale' ? inv.netTotal - cost : inv.type === 'sale_return' ? -(inv.netTotal - cost) : 0;
                        return (
                          <tr
                            key={inv.id}
                            onDoubleClick={() =>
                              openTab(
                                'invoice',
                                `${getInvoiceTypeLabel(inv.type)} | ${inv.invoiceNumber}`,
                                { invoiceType: inv.type, invoiceId: inv.id },
                                false
                              )
                            }
                            className={`cursor-pointer border-b border-slate-200 hover:bg-emerald-50 ${
                              idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'
                            }`}
                          >
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                              {formatDisplayDate(inv.date)}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-bold">
                              {getInvoiceTypeLabel(inv.type)}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{inv.invoiceNumber}</td>
                            <td className="p-1.5 border-l border-slate-200 text-right">{inv.accountName || '-'}</td>
                            <td className="p-1.5 border-l border-slate-200 text-center">
                              {inv.type === 'quote' ? 'عرض' : inv.paymentMethod === 'cash' ? 'نقدى' : 'آجل'}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-center">{inv.warehouseName}</td>
                            <td className="p-1.5 border-l border-slate-200 text-center">{inv.safeName}</td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{formatMoney(inv.subtotal)}</td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{formatMoney(inv.discountAmount)}</td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold">
                              {formatMoney(inv.netTotal)}
                            </td>
                            {canSeeCost && (
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num text-[#0284C7] font-bold">
                                {inv.type === 'sale' || inv.type === 'sale_return' ? formatMoney(profit) : '-'}
                              </td>
                            )}
                            <td className="p-1.5 text-center">{inv.username}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUB-TAB 3: تفاصيل الأصناف */}
          {activeSubTab === 'items' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="text"
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  placeholder="بحث باسم الصنف أو رقمه..."
                  className="border border-slate-400 px-2.5 py-1 w-64 focus:outline-none focus:border-[#00A2E8]"
                />
                <select
                  value={itemCategoryFilter}
                  onChange={(e) => setItemCategoryFilter(e.target.value)}
                  className="border border-slate-400 px-2.5 py-1 bg-white"
                >
                  <option value="">كل التصنيفات</option>
                  {db.itemCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="border border-slate-300 overflow-auto max-h-[55vh]">
                <table className="w-full text-xs border-collapse whitespace-nowrap">
                  <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0">
                    <tr>
                      <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                      <th className="p-2 border-l border-slate-200 text-center">رقم الصنف</th>
                      <th className="p-2 border-l border-slate-200 text-right">اسم الصنف</th>
                      <th className="p-2 border-l border-slate-200 text-center">التصنيف</th>
                      <th className="p-2 border-l border-slate-200 text-center">الوحدة</th>
                      <th className="p-2 border-l border-slate-200 text-center">كمية البيع</th>
                      <th className="p-2 border-l border-slate-200 text-center">مرتجع</th>
                      <th className="p-2 border-l border-slate-200 text-center">صافى كمية البيع</th>
                      <th className="p-2 border-l border-slate-200 text-center">صافى المبيعات</th>
                      {canSeeCost && (
                        <>
                          <th className="p-2 border-l border-slate-200 text-center">التكلفة</th>
                          <th className="p-2 border-l border-slate-200 text-center">الربح</th>
                          <th className="p-2 border-l border-slate-200 text-center">الهامش %</th>
                        </>
                      )}
                      <th className="p-2 border-l border-slate-200 text-center">صافى كمية الشراء</th>
                      <th className="p-2 border-l border-slate-200 text-center">صافى المشتريات</th>
                      <th className="p-2 text-center">الرصيد الحالى</th>
                    </tr>
                  </thead>
                  <tbody>
                    {itemRows.length === 0 ? (
                      <tr>
                        <td colSpan={15} className="p-8 text-center text-slate-400">
                          لا توجد حركات أصناف فى هذه المدة
                        </td>
                      </tr>
                    ) : (
                      itemRows.map((r, idx) => (
                        <tr
                          key={r.id}
                          onDoubleClick={() =>
                            openTab(
                              'reports',
                              'تقرير حركة الصنف',
                              { reportType: 'item_movement', itemId: r.id },
                              true
                            )
                          }
                          title="انقر مرتين لفتح حركة الصنف"
                          className={`cursor-pointer border-b border-slate-200 hover:bg-emerald-50 ${
                            idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'
                          }`}
                        >
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{r.codeNumber}</td>
                          <td className="p-1.5 border-l border-slate-200 text-right font-semibold">{r.name}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center">{r.category}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center">{r.baseUnit}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{formatMoney(r.soldQty)}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num text-rose-600">
                            {formatMoney(r.returnSoldQty)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold">
                            {formatMoney(r.netSoldQty)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold text-[#12A154]">
                            {formatMoney(r.netSoldValue)}
                          </td>
                          {canSeeCost && (
                            <>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                                {formatMoney(r.costTotal)}
                              </td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold text-[#0284C7]">
                                {formatMoney(r.profit)}
                              </td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                                {r.margin.toFixed(1)}%
                              </td>
                            </>
                          )}
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{formatMoney(r.boughtQty)}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num text-[#D94E28]">
                            {formatMoney(r.netBoughtValue)}
                          </td>
                          <td className="p-1.5 text-center font-mono-num font-bold">{formatMoney(r.currentStock)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUB-TAB 4: العملاء والموردين */}
          {activeSubTab === 'accounts' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={accountTypeFilter}
                  onChange={(e) => setAccountTypeFilter(e.target.value as 'all' | AccountType)}
                  className="border border-slate-400 px-2.5 py-1 bg-white font-semibold"
                >
                  <option value="all">كل الحسابات</option>
                  <option value="عميل">عميل</option>
                  <option value="مورد">مورد</option>
                  <option value="مندوب بيع">مندوب بيع</option>
                  <option value="أخرى">أخرى</option>
                </select>
                <input
                  type="text"
                  value={accountSearch}
                  onChange={(e) => setAccountSearch(e.target.value)}
                  placeholder="بحث باسم الحساب أو رقمه..."
                  className="border border-slate-400 px-2.5 py-1 w-64 focus:outline-none focus:border-[#00A2E8]"
                />
                <span className="text-[11px] text-slate-500">انقر مرتين لفتح كشف الحساب</span>
              </div>

              <div className="border border-slate-300 overflow-auto max-h-[55vh]">
                <table className="w-full text-xs border-collapse whitespace-nowrap">
                  <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0">
                    <tr>
                      <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                      <th className="p-2 border-l border-slate-200 text-center">رقم الحساب</th>
                      <th className="p-2 border-l border-slate-200 text-right">اسم الحساب</th>
                      <th className="p-2 border-l border-slate-200 text-center">النوع</th>
                      <th className="p-2 border-l border-slate-200 text-center">عدد الحركات</th>
                      <th className="p-2 border-l border-slate-200 text-center">صافى المبيعات</th>
                      <th className="p-2 border-l border-slate-200 text-center">صافى المشتريات</th>
                      <th className="p-2 border-l border-slate-200 text-center">مقبوضات (سندات)</th>
                      <th className="p-2 border-l border-slate-200 text-center">مدفوعات (سندات)</th>
                      <th className="p-2 text-center">الرصيد الحالى</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accountRows.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="p-8 text-center text-slate-400">
                          لا توجد تعاملات لحسابات مسجلة فى هذه المدة
                        </td>
                      </tr>
                    ) : (
                      accountRows.map((a, idx) => (
                        <tr
                          key={a.id}
                          onDoubleClick={() =>
                            openTab(
                              'account_statement',
                              `كشف حساب | ${a.name}`,
                              { accountId: a.id, statementWithItems: false },
                              false
                            )
                          }
                          title="انقر مرتين لفتح كشف الحساب"
                          className={`cursor-pointer border-b border-slate-200 hover:bg-emerald-50 ${
                            idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'
                          }`}
                        >
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{a.accountNumber}</td>
                          <td className="p-1.5 border-l border-slate-200 text-right font-semibold">{a.name}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center">{a.type}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{a.docsCount}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num text-[#12A154] font-bold">
                            {formatMoney(a.salesNet)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num text-[#D94E28] font-bold">
                            {formatMoney(a.purchasesNet)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num text-emerald-700">
                            {formatMoney(a.receipts)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num text-rose-700">
                            {formatMoney(a.payments)}
                          </td>
                          <td className="p-1.5 text-center font-mono-num font-bold">
                            {a.currentNetBalance === 0
                              ? '0'
                              : a.currentNetBalance > 0
                                ? `عليه ${formatMoney(a.currentNetBalance)}`
                                : `له ${formatMoney(Math.abs(a.currentNetBalance))}`}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUB-TAB 5: حركة الخزينة والبنود */}
          {activeSubTab === 'treasury' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-slate-300">
                  <div className="bg-rose-700 text-white px-3 py-1.5 text-xs font-bold">
                    تحليل بنود المصروفات والمدفوعات خلال المدة
                  </div>
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-slate-100 border-b border-slate-300">
                      <tr>
                        <th className="p-1.5 text-right border-l border-slate-200">البند</th>
                        <th className="p-1.5 text-center border-l border-slate-200">العدد</th>
                        <th className="p-1.5 text-center">الإجمالى</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categoryBreakdown.expenses.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="p-4 text-center text-slate-400">
                            لا توجد مصروفات فى المدة
                          </td>
                        </tr>
                      ) : (
                        categoryBreakdown.expenses.map((e) => (
                          <tr key={e.category} className="border-b border-slate-200">
                            <td className="p-1.5 font-semibold border-l border-slate-200">{e.category}</td>
                            <td className="p-1.5 text-center font-mono-num border-l border-slate-200">{e.count}</td>
                            <td className="p-1.5 text-center font-mono-num font-bold text-rose-700">
                              {formatMoney(e.total)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="border border-slate-300">
                  <div className="bg-[#12A154] text-white px-3 py-1.5 text-xs font-bold">
                    تحليل بنود المقبوضات والإيرادات خلال المدة
                  </div>
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-slate-100 border-b border-slate-300">
                      <tr>
                        <th className="p-1.5 text-right border-l border-slate-200">البند</th>
                        <th className="p-1.5 text-center border-l border-slate-200">العدد</th>
                        <th className="p-1.5 text-center">الإجمالى</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categoryBreakdown.receipts.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="p-4 text-center text-slate-400">
                            لا توجد مقبوضات فى المدة
                          </td>
                        </tr>
                      ) : (
                        categoryBreakdown.receipts.map((r) => (
                          <tr key={r.category} className="border-b border-slate-200">
                            <td className="p-1.5 font-semibold border-l border-slate-200">{r.category}</td>
                            <td className="p-1.5 text-center font-mono-num border-l border-slate-200">{r.count}</td>
                            <td className="p-1.5 text-center font-mono-num font-bold text-emerald-700">
                              {formatMoney(r.total)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs">
                  <select
                    value={treasuryTypeFilter}
                    onChange={(e) =>
                      setTreasuryTypeFilter(e.target.value as 'all' | 'receipt' | 'payment' | 'transfer')
                    }
                    className="border border-slate-400 px-2.5 py-1 bg-white font-semibold"
                  >
                    <option value="all">كل السندات ({filteredTreasury.length})</option>
                    <option value="receipt">سندات قبض</option>
                    <option value="payment">سندات صرف</option>
                    <option value="transfer">تحويل بين خزائن</option>
                  </select>
                </div>

                <div className="border border-slate-300 overflow-auto max-h-[40vh]">
                  <table className="w-full text-xs border-collapse whitespace-nowrap">
                    <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold sticky top-0">
                      <tr>
                        <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                        <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                        <th className="p-2 border-l border-slate-200 text-center">النوع</th>
                        <th className="p-2 border-l border-slate-200 text-center">رقم الحركة</th>
                        <th className="p-2 border-l border-slate-200 text-center">الخزينة</th>
                        <th className="p-2 border-l border-slate-200 text-right">الحساب</th>
                        <th className="p-2 border-l border-slate-200 text-center">البند</th>
                        <th className="p-2 border-l border-slate-200 text-center">المبلغ</th>
                        <th className="p-2 border-l border-slate-200 text-right">ملاحظات</th>
                        <th className="p-2 text-center">المستخدم</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleTreasury.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="p-6 text-center text-slate-400">
                            لا توجد سندات خزينة فى هذه المدة
                          </td>
                        </tr>
                      ) : (
                        visibleTreasury.map((tr, idx) => (
                          <tr key={tr.id} className={`border-b border-slate-200 ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                              {formatDisplayDate(tr.date)}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-bold">
                              {tr.type === 'receipt' ? 'قبض' : tr.type === 'payment' ? 'صرف' : 'تحويل'}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{tr.movementNumber}</td>
                            <td className="p-1.5 border-l border-slate-200 text-center">
                              {tr.type === 'transfer' && tr.toSafeName ? `${tr.safeName} ← ${tr.toSafeName}` : tr.safeName}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-right">{tr.accountName || '-'}</td>
                            <td className="p-1.5 border-l border-slate-200 text-center">{tr.category || '-'}</td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold">
                              {formatMoney(tr.amount)}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-right">{tr.notes || ''}</td>
                            <td className="p-1.5 text-center">{tr.username}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
