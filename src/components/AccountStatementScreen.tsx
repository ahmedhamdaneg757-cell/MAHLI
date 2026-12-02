import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  FileEdit,
  FileSpreadsheet,
  Power,
  Printer,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { Account, InvoiceType } from '../types/sahl';
import {
  formatDisplayDate,
  formatMoney,
  formatMoneyFixed,
  getInvoiceTypeLabel,
} from '../utils/formatters';
import { triggerReliablePrint } from '../utils/printHelper';

interface Props {
  tabId: string;
  initialAccountId: string;
  withItems: boolean;
}

function toHijriDisplay(isoDate: string): string {
  if (!isoDate) return '';
  try {
    const dt = new Date(`${isoDate}T12:00:00`);
    if (Number.isNaN(dt.getTime())) return '';
    return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(dt);
  } catch {
    return '';
  }
}

function getTimeFromIso(createdAt?: string): string {
  if (!createdAt) return '';
  const dt = new Date(createdAt);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function getStatementActionLabel(type: InvoiceType, paymentMethod: 'cash' | 'credit'): string {
  const base = getInvoiceTypeLabel(type);
  return `${base} ${paymentMethod === 'credit' ? 'آجل' : 'نقدى'}`;
}

export function AccountStatementScreen({ tabId, initialAccountId, withItems }: Props) {
  const { db, currentUser, closeTab, openTab, updateTabTitle, deleteInvoice, showToast } = useSahl();

  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 8)}01`;

  const [accountId, setAccountId] = useState<string>(initialAccountId);
  const [accountQuery, setAccountQuery] = useState<string>('');
  const [showAccountLookup, setShowAccountLookup] = useState<boolean>(false);

  const [periodPreset, setPeriodPreset] = useState<'today' | 'month' | 'all' | 'custom'>(
    withItems ? 'all' : 'month'
  );
  const [fromDate, setFromDate] = useState<string>(withItems ? '2000-01-01' : monthStart);
  const [toDate, setToDate] = useState<string>(withItems ? '2099-12-31' : today);
  const [selectedRowKey, setSelectedRowKey] = useState<string | null>(null);
  const [confirmDeleteInv, setConfirmDeleteInv] = useState<{ id: string; num: number | string } | null>(null);
  const [, setRefreshNonce] = useState(0);

  const selectedAccount = useMemo<Account | null>(() => {
    if (!db) return null;
    return db.accounts.find((a) => a.id === accountId) || db.accounts[0] || null;
  }, [db, accountId]);

  useEffect(() => {
    if (selectedAccount) {
      setAccountQuery(selectedAccount.name);
      updateTabTitle(
        tabId,
        `${withItems ? 'كشف حساب بالأصناف' : 'كشف حساب'} | ${selectedAccount.name}`,
        { accountId: selectedAccount.id, statementWithItems: withItems }
      );
    }
  }, [selectedAccount?.id, selectedAccount?.name, withItems]);

  // Coral delete confirmation keyboard shortcuts (1, 2, 3, Escape)
  useEffect(() => {
    if (!confirmDeleteInv) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '1' || e.key === 'Enter') {
        e.preventDefault();
        deleteInvoice(confirmDeleteInv.id);
        setConfirmDeleteInv(null);
        setSelectedRowKey(null);
      } else if (e.key === '2' || e.key === '3' || e.key === 'Escape') {
        e.preventDefault();
        setConfirmDeleteInv(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDeleteInv, deleteInvoice]);

  const applyPreset = (preset: 'today' | 'month' | 'all' | 'custom') => {
    setPeriodPreset(preset);
    if (preset === 'today') {
      setFromDate(today);
      setToDate(today);
    } else if (preset === 'month') {
      setFromDate(monthStart);
      setToDate(today);
    } else if (preset === 'all') {
      setFromDate('2000-01-01');
      setToDate('2099-12-31');
    }
  };

  const perms = currentUser?.permissions;
  const canViewCost = perms?.items.canViewPurchaseCost ?? true;

  // Statement Mode A: Financial Ledger (`كشف حساب`)
  const ledgerData = useMemo(() => {
    if (!db || !selectedAccount || withItems) {
      return {
        rows: [] as Array<{
          key: string;
          isOpening?: boolean;
          date: string;
          time: string;
          actionLabel: string;
          credit: number;
          debit: number;
          balance: number;
          docNumber: number | string;
          reference: string;
          notes: string;
          invoiceId?: string;
          invoiceType?: InvoiceType;
        }>,
        totalCredit: 0,
        totalDebit: 0,
        endingBalance: 0,
      };
    }

    type RawMove = {
      key: string;
      sortKey: string;
      date: string;
      time: string;
      actionLabel: string;
      credit: number;
      debit: number;
      docNumber: number | string;
      reference: string;
      notes: string;
      invoiceId?: string;
      invoiceType?: InvoiceType;
    };

    const allMoves: RawMove[] = [];

    for (const inv of db.invoices) {
      if (inv.accountId !== selectedAccount.id || inv.type === 'quote' || inv.type === 'transfer' || inv.type === 'stock_count') continue;
      const isDebitIncrease = inv.type === 'sale' || inv.type === 'purchase_return';
      const partialCashShortfall =
        inv.type === 'sale' &&
        inv.paymentMethod === 'cash' &&
        inv.tenderedAmount !== undefined &&
        inv.tenderedAmount < inv.netTotal
          ? Number((inv.netTotal - Math.max(0, inv.tenderedAmount)).toFixed(2))
          : 0;
      const debitAmt =
        inv.paymentMethod === 'credit' && isDebitIncrease
          ? inv.netTotal
          : partialCashShortfall;
      const creditAmt = inv.paymentMethod === 'credit' && !isDebitIncrease ? inv.netTotal : 0;

      allMoves.push({
        key: `inv-${inv.id}`,
        sortKey: `${inv.date}-${inv.createdAt || ''}-1-${String(inv.invoiceNumber).padStart(6, '0')}`,
        date: inv.date,
        time: getTimeFromIso(inv.createdAt),
        actionLabel:
          partialCashShortfall > 0
            ? 'بيع نقدى (متبقى)'
            : getStatementActionLabel(inv.type, inv.paymentMethod),
        credit: creditAmt,
        debit: debitAmt,
        docNumber: inv.invoiceNumber,
        reference: inv.reference || '',
        notes: inv.notes || '',
        invoiceId: inv.id,
        invoiceType: inv.type,
      });
    }

    for (const tr of db.treasuryTransactions) {
      if (tr.accountId !== selectedAccount.id) continue;
      allMoves.push({
        key: `tr-${tr.id}`,
        sortKey: `${tr.date}-${tr.time || ''}-2-${String(tr.movementNumber).padStart(6, '0')}`,
        date: tr.date,
        time: tr.time || '',
        actionLabel: tr.type === 'receipt' ? 'قبض' : 'صرف',
        credit: tr.type === 'receipt' ? tr.amount : 0,
        debit: tr.type === 'payment' ? tr.amount : 0,
        docNumber: tr.movementNumber,
        reference: tr.reference || '',
        notes: tr.notes || '',
      });
    }

    allMoves.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

    // Exact current net balance on account (positive = عليه / debit, negative = له / credit)
    const currentActualNet = selectedAccount.debit - selectedAccount.credit;
    let netFromStart = 0;
    for (const m of allMoves) {
      if (m.date >= fromDate) {
        netFromStart += m.debit - m.credit;
      }
    }
    const priorBalance = Number((currentActualNet - netFromStart).toFixed(2));

    const inPeriod = allMoves.filter((m) => m.date >= fromDate && m.date <= toDate);

    const rows: Array<{
      key: string;
      isOpening?: boolean;
      date: string;
      time: string;
      actionLabel: string;
      credit: number;
      debit: number;
      balance: number;
      docNumber: number | string;
      reference: string;
      notes: string;
      invoiceId?: string;
      invoiceType?: InvoiceType;
    }> = [];

    if (priorBalance !== 0 || inPeriod.length === 0) {
      rows.push({
        key: 'opening-balance',
        isOpening: true,
        date: '',
        time: '',
        actionLabel: periodPreset === 'all' ? 'رصيد افتتاحى' : 'رصيد سابق',
        credit: priorBalance < 0 ? Math.abs(priorBalance) : 0,
        debit: priorBalance > 0 ? priorBalance : 0,
        balance: priorBalance,
        docNumber: '',
        reference: '',
        notes: '',
      });
    }

    let running = priorBalance;
    for (const m of inPeriod) {
      running = Number((running + m.debit - m.credit).toFixed(2));
      rows.push({
        key: m.key,
        date: m.date,
        time: m.time,
        actionLabel: m.actionLabel,
        credit: m.credit,
        debit: m.debit,
        balance: running,
        docNumber: m.docNumber,
        reference: m.reference,
        notes: m.notes,
        invoiceId: m.invoiceId,
        invoiceType: m.invoiceType,
      });
    }

    const totalCredit = rows.reduce((s, r) => s + r.credit, 0);
    const totalDebit = rows.reduce((s, r) => s + r.debit, 0);

    return { rows, totalCredit, totalDebit, endingBalance: running };
  }, [db, selectedAccount, withItems, fromDate, toDate, periodPreset]);

  // Statement Mode B: Account Statement with Items (`كشف حساب بالأصناف`)
  const itemRows = useMemo(() => {
    if (!db || !selectedAccount || !withItems) return [];

    const flat: Array<{
      key: string;
      invoiceId: string;
      invoiceType: InvoiceType;
      actionLabel: string;
      date: string;
      hijriDate: string;
      time: string;
      itemName: string;
      unitName: string;
      inQty: number;
      outQty: number;
      purchasePrice: number;
      purchaseTotal: number;
      purchaseNet: number;
      salePrice: number;
      saleTotal: number;
      discountAmount: number;
      saleNet: number;
      invoiceNumber: number;
      reference: string;
      notes: string;
      sortKey: string;
    }> = [];

    for (const inv of db.invoices) {
      if (inv.accountId !== selectedAccount.id || inv.type === 'quote' || inv.type === 'transfer' || inv.type === 'stock_count') continue;
      if (inv.date < fromDate || inv.date > toDate) continue;

      const isIn = inv.type === 'purchase' || inv.type === 'sale_return';
      const isPurchaseDoc = inv.type === 'purchase' || inv.type === 'purchase_return';
      const timeStr = getTimeFromIso(inv.createdAt);
      const hijri = toHijriDisplay(inv.date);

      for (const l of inv.lines) {
        const purPrice = isPurchaseDoc ? l.price : l.costAtSale;
        const purTotal = Number((purPrice * l.quantity).toFixed(2));
        const purNet = isPurchaseDoc ? l.total : purTotal;
        const sPrice = !isPurchaseDoc ? l.price : 0;
        const sGross = !isPurchaseDoc ? Number((l.price * l.quantity).toFixed(2)) : 0;
        const sNet = !isPurchaseDoc ? l.total : 0;

        flat.push({
          key: `${inv.id}-${l.id}`,
          invoiceId: inv.id,
          invoiceType: inv.type,
          actionLabel: getInvoiceTypeLabel(inv.type),
          date: inv.date,
          hijriDate: hijri,
          time: timeStr,
          itemName: l.itemName,
          unitName: l.unitName,
          inQty: isIn ? l.quantity : 0,
          outQty: !isIn ? l.quantity : 0,
          purchasePrice: purPrice,
          purchaseTotal: purTotal,
          purchaseNet: purNet,
          salePrice: sPrice,
          saleTotal: sGross,
          discountAmount: l.discountAmount,
          saleNet: sNet,
          invoiceNumber: inv.invoiceNumber,
          reference: inv.reference || '',
          notes: inv.notes || '',
          sortKey: `${inv.date}-${inv.createdAt || ''}-${String(inv.invoiceNumber).padStart(6, '0')}`,
        });
      }
    }

    flat.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    return flat;
  }, [db, selectedAccount, withItems, fromDate, toDate]);

  if (!db || !perms || !selectedAccount) return null;

  const lookupAccounts = db.accounts.filter((a) => {
    if (!accountQuery.trim() || accountQuery.trim() === selectedAccount.name) return true;
    const q = accountQuery.trim().toLowerCase();
    return (
      a.name.toLowerCase().includes(q) ||
      a.code.toLowerCase().includes(q) ||
      String(a.accountNumber).includes(q) ||
      a.mobile.includes(q)
    );
  });

  const selectedInvoiceRef = (() => {
    if (!selectedRowKey) return null;
    if (!withItems) {
      const r = ledgerData.rows.find((x) => x.key === selectedRowKey);
      return r?.invoiceId && r.invoiceType
        ? { id: r.invoiceId, type: r.invoiceType, num: r.docNumber }
        : null;
    }
    const r = itemRows.find((x) => x.key === selectedRowKey);
    return r ? { id: r.invoiceId, type: r.invoiceType, num: r.invoiceNumber } : null;
  })();

  const handleOpenInvoice = (invId?: string, invType?: InvoiceType, docNum?: number | string) => {
    if (!invId || !invType) return;
    openTab('invoice', `${getInvoiceTypeLabel(invType)} | ${docNum || ''}`, {
      invoiceType: invType,
      invoiceId: invId,
    });
  };

  // Export Statement matching Screenshot 10_64f5d14d.jpg
  const exportStatementToExcel = () => {
    if (!withItems) {
      const rowsHtml = ledgerData.rows
        .map(
          (r, i) => `
          <tr>
            <td style="border:1px solid #999;padding:4px;text-align:center;">${i + 1}</td>
            <td style="border:1px solid #999;padding:4px;font-weight:bold;">${r.actionLabel}</td>
            <td style="border:1px solid #999;padding:4px;text-align:center;">${r.docNumber}</td>
            <td style="border:1px solid #999;padding:4px;text-align:center;">${r.reference}</td>
            <td style="border:1px solid #999;padding:4px;text-align:center;">${r.date ? formatDisplayDate(r.date) : ''}</td>
            <td style="border:1px solid #999;padding:4px;text-align:center;">${r.time}</td>
            <td style="border:1px solid #999;padding:4px;text-align:center;">${r.credit > 0 ? formatMoneyFixed(r.credit) : '-'}</td>
            <td style="border:1px solid #999;padding:4px;text-align:center;">${r.debit > 0 ? formatMoneyFixed(r.debit) : '-'}</td>
            <td style="border:1px solid #999;padding:4px;text-align:center;font-weight:bold;">${formatMoneyFixed(r.balance)}</td>
            <td style="border:1px solid #999;padding:4px;">${r.notes}</td>
          </tr>`
        )
        .join('');

      const html = `
        <html dir="rtl" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
          <head><meta charset="UTF-8" /></head>
          <body style="font-family:Tahoma,Arial,sans-serif;direction:rtl;">
            <table style="border-collapse:collapse;">
              <tr><td colspan="10" style="font-size:24px;font-weight:bold;text-align:right;padding-bottom:6px;">كشف حساب</td></tr>
              <tr>
                <td style="font-weight:bold;padding:4px;">الحساب</td>
                <td colspan="9" style="font-weight:bold;padding:4px;">${selectedAccount.name}</td>
              </tr>
              <tr><td colspan="10" style="height:8px;"></td></tr>
              <tr style="background:#f3f4f6;font-weight:bold;">
                <th style="border:1px solid #333;padding:5px;">م</th>
                <th style="border:1px solid #333;padding:5px;">الحركة</th>
                <th style="border:1px solid #333;padding:5px;">رقم الحركة</th>
                <th style="border:1px solid #333;padding:5px;">المرجع</th>
                <th style="border:1px solid #333;padding:5px;">التاريخ</th>
                <th style="border:1px solid #333;padding:5px;">الوقت</th>
                <th style="border:1px solid #333;padding:5px;">له</th>
                <th style="border:1px solid #333;padding:5px;">عليه</th>
                <th style="border:1px solid #333;padding:5px;">الرصيد</th>
                <th style="border:1px solid #333;padding:5px;">ملاحظات</th>
              </tr>
              ${rowsHtml}
            </table>
          </body>
        </html>`;

      const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `كشف-حساب-${selectedAccount.name}.xls`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return;
    }

    const rowsHtml = itemRows
      .map(
        (r, i) => `
        <tr>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${i + 1}</td>
          <td style="border:1px solid #999;padding:4px;font-weight:bold;">${r.actionLabel}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${formatDisplayDate(r.date)}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${r.time}</td>
          <td style="border:1px solid #999;padding:4px;">${r.itemName}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${r.unitName}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${r.inQty}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${r.outQty}</td>
          ${canViewCost ? `<td style="border:1px solid #999;padding:4px;text-align:center;">${formatMoney(r.purchasePrice)}</td>` : ''}
          ${canViewCost ? `<td style="border:1px solid #999;padding:4px;text-align:center;">${formatMoney(r.purchaseTotal)}</td>` : ''}
          ${canViewCost ? `<td style="border:1px solid #999;padding:4px;text-align:center;">${formatMoney(r.purchaseNet)}</td>` : ''}
          <td style="border:1px solid #999;padding:4px;text-align:center;">${formatMoney(r.salePrice)}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${formatMoney(r.saleNet)}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${r.invoiceNumber}</td>
          <td style="border:1px solid #999;padding:4px;">${r.notes}</td>
        </tr>`
      )
      .join('');

    const html = `
      <html dir="rtl" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
        <head><meta charset="UTF-8" /></head>
        <body style="font-family:Tahoma,Arial,sans-serif;direction:rtl;">
          <table style="border-collapse:collapse;">
            <tr><td colspan="12" style="font-size:22px;font-weight:bold;">كشف حساب بالأصناف — ${selectedAccount.name}</td></tr>
            <tr><td colspan="12" style="height:8px;"></td></tr>
            <tr style="background:#f3f4f6;font-weight:bold;">
              <th style="border:1px solid #333;padding:5px;">م</th>
              <th style="border:1px solid #333;padding:5px;">الحركة</th>
              <th style="border:1px solid #333;padding:5px;">التاريخ</th>
              <th style="border:1px solid #333;padding:5px;">الوقت</th>
              <th style="border:1px solid #333;padding:5px;">الصنف</th>
              <th style="border:1px solid #333;padding:5px;">الوحدة</th>
              <th style="border:1px solid #333;padding:5px;">كمية وارد</th>
              <th style="border:1px solid #333;padding:5px;">كمية صادر</th>
              ${canViewCost ? '<th style="border:1px solid #333;padding:5px;">سعر الشراء</th><th style="border:1px solid #333;padding:5px;">إجمالى الشراء</th><th style="border:1px solid #333;padding:5px;">صافى الشراء</th>' : ''}
              <th style="border:1px solid #333;padding:5px;">سعر البيع</th>
              <th style="border:1px solid #333;padding:5px;">إجمالى البيع</th>
              <th style="border:1px solid #333;padding:5px;">رقم الفاتورة</th>
              <th style="border:1px solid #333;padding:5px;">ملاحظات</th>
            </tr>
            ${rowsHtml}
          </table>
        </body>
      </html>`;

    const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `كشف-حساب-بالأصناف-${selectedAccount.name}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden p-4 gap-3">
      {/* Header row matching Screenshot 9_1cae71f4.jpg & 11_dc2fd781.jpg */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-4">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#00A2E8]">
            {withItems ? 'كشف حساب بالأصناف' : 'كشف حساب'}
          </h1>
          <span className="text-2xl sm:text-3xl font-bold text-[#8CC63F]">{selectedAccount.name}</span>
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

      {/* Filters Area matching Screenshot 9_1cae71f4.jpg & 11_dc2fd781.jpg */}
      <div className="space-y-2 text-xs relative">
        {/* Account Picker Row */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="font-bold text-slate-700 w-14">الحساب</label>
          <div className="relative w-64">
            <input
              type="text"
              value={accountQuery}
              onFocus={(e) => {
                e.currentTarget.select();
                setShowAccountLookup(true);
              }}
              onChange={(e) => {
                setAccountQuery(e.target.value);
                setShowAccountLookup(true);
              }}
              className="w-full border border-[#3B82F6] px-2.5 py-1 bg-white font-semibold focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowAccountLookup((v) => !v)}
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-3 py-1 font-bold cursor-pointer"
          >
            ...
          </button>
          <span className="bg-slate-200 border border-slate-300 px-2.5 py-1 font-mono-num font-bold text-slate-700">
            {selectedAccount.accountNumber}
          </span>
        </div>

        {/* Inline Green Account Lookup */}
        {showAccountLookup && (
          <div className="absolute right-14 top-8 z-40 w-full max-w-xl border-4 border-[#12A154] bg-white shadow-2xl">
            <div className="max-h-56 overflow-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-100 border-b border-slate-300 font-bold sticky top-0">
                  <tr>
                    <th className="p-2 text-center w-14">رقم</th>
                    <th className="p-2 text-right">اسم الحساب</th>
                    <th className="p-2 text-center">الطبيعة</th>
                    <th className="p-2 text-center">له</th>
                    <th className="p-2 text-center">عليه</th>
                  </tr>
                </thead>
                <tbody>
                  {lookupAccounts.map((acc) => {
                    const active = acc.id === selectedAccount.id;
                    return (
                      <tr
                        key={acc.id}
                        onClick={() => {
                          setAccountId(acc.id);
                          setAccountQuery(acc.name);
                          setShowAccountLookup(false);
                          setSelectedRowKey(null);
                        }}
                        className={`cursor-pointer border-b border-slate-200 ${
                          active ? 'bg-[#12A154] text-white font-semibold' : 'hover:bg-emerald-50'
                        }`}
                      >
                        <td className="p-1.5 text-center font-mono-num">{acc.accountNumber}</td>
                        <td className="p-1.5 text-right font-semibold">{acc.name}</td>
                        <td className="p-1.5 text-center">{acc.type}</td>
                        <td className="p-1.5 text-center font-mono-num">{formatMoney(acc.credit)}</td>
                        <td className="p-1.5 text-center font-mono-num">{formatMoney(acc.debit)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="bg-slate-100 px-3 py-1.5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowAccountLookup(false)}
                className="bg-white border border-slate-300 px-4 py-1 text-xs font-bold cursor-pointer"
              >
                إخفاء
              </button>
            </div>
          </div>
        )}

        {/* Period & Dates Row */}
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={periodPreset}
            onChange={(e) => applyPreset(e.target.value as 'today' | 'month' | 'all' | 'custom')}
            className="border border-slate-400 px-2.5 py-1 bg-white w-36 font-semibold"
          >
            <option value="today">اليوم</option>
            <option value="month">الشهر الحالى</option>
            <option value="all">منذ البداية للآن</option>
            <option value="custom">مخصص</option>
          </select>

          <input
            type="date"
            value={periodPreset === 'all' ? '' : fromDate}
            onChange={(e) => {
              setPeriodPreset('custom');
              setFromDate(e.target.value || '2000-01-01');
            }}
            className="border border-slate-400 px-2 py-1 bg-white font-mono-num w-36"
          />

          <label className="font-bold text-slate-700">إلى التاريخ</label>
          <input
            type="date"
            value={periodPreset === 'all' ? '' : toDate}
            onChange={(e) => {
              setPeriodPreset('custom');
              setToDate(e.target.value || '2099-12-31');
            }}
            className="border border-slate-400 px-2 py-1 bg-white font-mono-num w-36"
          />

          <button
            type="button"
            onClick={() => setRefreshNonce((n) => n + 1)}
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-8 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <Search className="w-4 h-4 text-slate-700" />
            <span>عرض التقرير</span>
          </button>
        </div>
      </div>

      {/* Main Content: Table (Right) + Left Sidebar Actions */}
      <div className="flex-1 flex flex-col lg:flex-row gap-3 overflow-hidden">
        {/* Main Statement Grid */}
        <div className="flex-1 overflow-auto border border-slate-300 bg-white">
          {!withItems ? (
            <table className="w-full text-xs border-collapse whitespace-nowrap">
              <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                <tr>
                  <th className="p-2 border-l border-slate-200 text-center w-10"></th>
                  <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                  <th className="p-2 border-l border-slate-200 text-right">الحركة</th>
                  <th className="p-2 border-l border-slate-200 text-center">له</th>
                  <th className="p-2 border-l border-slate-200 text-center">عليه</th>
                  <th className="p-2 border-l border-slate-200 text-center">الرصيد</th>
                  <th className="p-2 border-l border-slate-200 text-center">رقم الحركة</th>
                  <th className="p-2 border-l border-slate-200 text-center">المرجع</th>
                  <th className="p-2 border-l border-slate-200 text-center">الوقت</th>
                  <th className="p-2 text-right min-w-[160px]">ملاحظات</th>
                </tr>
              </thead>
              <tbody>
                {ledgerData.rows.map((r, idx) => {
                  const isSelected = selectedRowKey === r.key || (!selectedRowKey && idx === 0);
                  return (
                    <tr
                      key={r.key}
                      onClick={() => setSelectedRowKey(r.key)}
                      onDoubleClick={() => handleOpenInvoice(r.invoiceId, r.invoiceType, r.docNumber)}
                      className={`border-b border-slate-200 cursor-pointer ${
                        isSelected
                          ? 'bg-[#1BB161] text-slate-950 font-semibold'
                          : idx % 2 === 0
                            ? 'bg-white hover:bg-emerald-50'
                            : 'bg-[#F7F7F7] hover:bg-emerald-50'
                      }`}
                    >
                      <td className="p-2 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                      <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                        {r.date ? formatDisplayDate(r.date) : ''}
                      </td>
                      <td className="p-2 border-l border-slate-200 text-right font-semibold">{r.actionLabel}</td>
                      <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                        {formatMoney(r.credit)}
                      </td>
                      <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                        {formatMoney(r.debit)}
                      </td>
                      <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold">
                        {formatMoney(r.balance)}
                      </td>
                      <td className="p-2 border-l border-slate-200 text-center font-mono-num">{r.docNumber}</td>
                      <td className="p-2 border-l border-slate-200 text-center font-mono-num">{r.reference}</td>
                      <td className="p-2 border-l border-slate-200 text-center font-mono-num">{r.time}</td>
                      <td className="p-2 text-right">{r.notes}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-xs border-collapse whitespace-nowrap">
              <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                <tr>
                  <th className="p-2 border-l border-slate-200 text-center w-10"></th>
                  <th className="p-2 border-l border-slate-200 text-center">الحركة</th>
                  <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                  <th className="p-2 border-l border-slate-200 text-center">الموافق</th>
                  <th className="p-2 border-l border-slate-200 text-center">الوقت</th>
                  <th className="p-2 border-l border-slate-200 text-right min-w-[160px]">الصنف</th>
                  <th className="p-2 border-l border-slate-200 text-center">الوحدة</th>
                  <th className="p-2 border-l border-slate-200 text-center">كمية وارد</th>
                  <th className="p-2 border-l border-slate-200 text-center">كمية صادر</th>
                  {canViewCost && (
                    <>
                      <th className="p-2 border-l border-slate-200 text-center">سعر الشراء</th>
                      <th className="p-2 border-l border-slate-200 text-center">إجمالى الشراء</th>
                      <th className="p-2 border-l border-slate-200 text-center">صافى الشراء</th>
                    </>
                  )}
                  <th className="p-2 border-l border-slate-200 text-center">سعر البيع</th>
                  <th className="p-2 border-l border-slate-200 text-center">إجمالى البيع</th>
                  <th className="p-2 border-l border-slate-200 text-center">الخصم</th>
                  <th className="p-2 border-l border-slate-200 text-center">صافى البيع</th>
                  <th className="p-2 border-l border-slate-200 text-center">رقم الفاتورة</th>
                  <th className="p-2 border-l border-slate-200 text-center">المرجع</th>
                  <th className="p-2 text-right">ملاحظات</th>
                </tr>
              </thead>
              <tbody>
                {itemRows.length === 0 ? (
                  <tr>
                    <td colSpan={canViewCost ? 19 : 16} className="p-8 text-center text-slate-400">
                      لا توجد أصناف مسجلة لهذا الحساب خلال الفترة المحددة
                    </td>
                  </tr>
                ) : (
                  itemRows.map((r, idx) => {
                    const isSelected = selectedRowKey === r.key || (!selectedRowKey && idx === 0);
                    return (
                      <tr
                        key={r.key}
                        onClick={() => setSelectedRowKey(r.key)}
                        onDoubleClick={() => handleOpenInvoice(r.invoiceId, r.invoiceType, r.invoiceNumber)}
                        className={`border-b border-slate-200 cursor-pointer ${
                          isSelected
                            ? 'bg-[#1BB161] text-slate-950 font-semibold'
                            : idx % 2 === 0
                              ? 'bg-white hover:bg-emerald-50'
                              : 'bg-[#F7F7F7] hover:bg-emerald-50'
                        }`}
                      >
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                        <td className="p-2 border-l border-slate-200 text-center font-semibold">{r.actionLabel}</td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                          {formatDisplayDate(r.date)}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">{r.hijriDate}</td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">{r.time}</td>
                        <td className="p-2 border-l border-slate-200 text-right font-semibold">{r.itemName}</td>
                        <td className="p-2 border-l border-slate-200 text-center">{r.unitName}</td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">{r.inQty}</td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">{r.outQty}</td>
                        {canViewCost && (
                          <>
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                              {formatMoney(r.purchasePrice)}
                            </td>
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                              {formatMoney(r.purchaseTotal)}
                            </td>
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                              {formatMoney(r.purchaseNet)}
                            </td>
                          </>
                        )}
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                          {formatMoney(r.salePrice)}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                          {formatMoney(r.saleTotal)}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                          {formatMoney(r.discountAmount)}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold">
                          {formatMoney(r.saleNet)}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                          {r.invoiceNumber}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">{r.reference}</td>
                        <td className="p-2 text-right">{r.notes}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Left Sidebar Actions matching Screenshots 9_1cae71f4.jpg & 11_dc2fd781.jpg */}
        <aside className="w-full lg:w-[205px] shrink-0 space-y-2">
          <div className="grid grid-cols-12 gap-1.5">
            <button
              type="button"
              onClick={exportStatementToExcel}
              title="تصدير لإكسل"
              className="col-span-4 bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-3 flex items-center justify-center cursor-pointer"
            >
              <FileSpreadsheet className="w-5 h-5 text-[#12A154]" />
            </button>
            <button
              type="button"
              onClick={() => {
                showToast('جارى الطباعة', 'info');
                triggerReliablePrint({
                  title: selectedAccount ? `كشف حساب - ${selectedAccount.name}` : 'كشف حساب',
                  filename: `account-statement-${new Date().toISOString().slice(0, 10)}.html`,
                  showToast,
                });
              }}
              className="col-span-8 bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-3 px-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-slate-700" />
              <span>طباعة</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!selectedInvoiceRef}
              onClick={() =>
                selectedInvoiceRef &&
                handleOpenInvoice(selectedInvoiceRef.id, selectedInvoiceRef.type, selectedInvoiceRef.num)
              }
              className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-4 px-2 flex flex-col items-center gap-1.5 text-xs font-bold cursor-pointer"
            >
              <FileEdit className="w-5 h-5 text-amber-500" />
              <span>تعديل الفاتورة</span>
            </button>
            <button
              type="button"
              disabled={!selectedInvoiceRef || !perms.invoices.canDeleteInvoice}
              onClick={() =>
                selectedInvoiceRef &&
                setConfirmDeleteInv({ id: selectedInvoiceRef.id, num: selectedInvoiceRef.num })
              }
              className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-4 px-2 flex flex-col items-center gap-1.5 text-xs font-bold cursor-pointer"
            >
              <X className="w-5 h-5 text-rose-600" strokeWidth={3} />
              <span>حذف الفاتورة</span>
            </button>
          </div>

          <div className="bg-[#F8FAFC] border border-slate-300 p-3 space-y-1.5 text-xs">
            <div className="font-bold text-slate-600">الرصيد الحالى</div>
            <div className="font-mono-num text-sm font-bold text-slate-900">
              {selectedAccount.debit > 0
                ? `${formatMoney(selectedAccount.debit)} عليه`
                : selectedAccount.credit > 0
                  ? `${formatMoney(selectedAccount.credit)} له`
                  : '0'}
            </div>
          </div>
        </aside>
      </div>

      {/* Coral Confirm Delete Invoice Modal matching Screenshot 5_faccea67.jpg */}
      {confirmDeleteInv && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4">
          <div className="w-full max-w-[540px] border border-slate-600 shadow-2xl overflow-hidden bg-white">
            <div className="bg-white px-3 py-1 text-xs font-semibold text-slate-800 border-b border-slate-300">
              هل أنت متأكد ؟
            </div>
            <div className="bg-[#F26C57] text-white px-8 py-10 text-center space-y-8">
              <div className="text-3xl font-bold">هل أنت متأكد ؟</div>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      deleteInvoice(confirmDeleteInv.id);
                      setConfirmDeleteInv(null);
                      setSelectedRowKey(null);
                    }}
                    className="w-full bg-[#F3F4F6] hover:bg-white text-slate-900 py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow"
                  >
                    <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
                    <span>نعم</span>
                  </button>
                  <div className="text-xs font-bold font-mono-num">1</div>
                </div>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteInv(null)}
                    className="w-full bg-[#F3F4F6] hover:bg-white text-slate-900 py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow"
                  >
                    <X className="w-4 h-4 text-rose-600" strokeWidth={3} />
                    <span>لا</span>
                  </button>
                  <div className="text-xs font-bold font-mono-num">2</div>
                </div>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteInv(null)}
                    className="w-full bg-[#F3F4F6] hover:bg-white text-slate-900 py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow"
                  >
                    <RotateCcw className="w-4 h-4 text-[#E85222]" />
                    <span>تراجع</span>
                  </button>
                  <div className="text-xs font-bold font-mono-num">3</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
