import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  FileEdit,
  FileSpreadsheet,
  FileText,
  Plus,
  Power,
  Printer,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { InvoiceType } from '../types/sahl';
import { formatDisplayDate, formatMoney, getInvoiceTypeLabel } from '../utils/formatters';
import { getAllowedSafeIds } from '../utils/sahlHelpers';
import { triggerReliablePrint } from '../utils/printHelper';

interface Props {
  tabId: string;
}

interface TreasuryLedgerRow {
  key: string;
  isOpening?: boolean;
  actionLabel: string;
  docNumber: number | string;
  reference: string;
  date: string;
  time: string;
  inAmount: number;
  outAmount: number;
  balance: number;
  accountName: string;
  category: string;
  notes: string;
  sortKey: string;
  invoiceId?: string;
  invoiceType?: InvoiceType;
  txId?: string;
  txType?: 'receipt' | 'payment' | 'transfer';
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

export function TreasuryLedgerScreen({ tabId }: Props) {
  const {
    db,
    currentUser,
    closeTab,
    openTab,
    saveTreasuryTx,
    deleteInvoice,
    deleteTreasuryTx,
    showToast,
  } = useSahl();

  const perms = currentUser?.permissions;
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 8)}01`;

  const allowedSafeIds = useMemo(
    () => (db ? getAllowedSafeIds(db, currentUser) : []),
    [db, currentUser]
  );
  const allowedSafes = useMemo(
    () => (db ? db.safes.filter((s) => allowedSafeIds.includes(s.id)) : []),
    [db, allowedSafeIds]
  );

  const scopedSafeId =
    allowedSafeIds.length === 1 ? allowedSafeIds[0] : allowedSafes[0]?.id || db?.safes[0]?.id || '';

  const [safeFilter, setSafeFilter] = useState<string>(scopedSafeId);
  const [periodPreset, setPeriodPreset] = useState<'today' | 'month' | 'all' | 'custom'>('today');
  const [fromDate, setFromDate] = useState<string>(today);
  const [toDate, setToDate] = useState<string>(today);
  const [docNumberFilter, setDocNumberFilter] = useState<string>('');
  const [descFilter, setDescFilter] = useState<string>('');
  const [selectedRowKey, setSelectedRowKey] = useState<string | null>(null);
  const [, setRefreshNonce] = useState(0);

  // Transfer Modal State
  const [transferModal, setTransferModal] = useState(false);
  const [fromSafeId, setFromSafeId] = useState<string>(allowedSafes[0]?.id || db?.safes[0]?.id || '');
  const [toSafeId, setToSafeId] = useState<string>(
    db?.safes.find((s) => s.id !== (allowedSafes[0]?.id || db?.safes[0]?.id))?.id || db?.safes[0]?.id || ''
  );
  const [transferAmount, setTransferAmount] = useState<string>('');
  const [transferNotes, setTransferNotes] = useState<string>('تحويل نقدية بين الخزائن');

  // Coral Delete Confirm State
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'invoice' | 'tx';
    id: string;
    num: number | string;
  } | null>(null);

  useEffect(() => {
    if (!confirmDelete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '1' || e.key === 'Enter') {
        e.preventDefault();
        if (confirmDelete.kind === 'invoice') deleteInvoice(confirmDelete.id);
        else deleteTreasuryTx(confirmDelete.id);
        setConfirmDelete(null);
        setSelectedRowKey(null);
      } else if (e.key === '2' || e.key === '3' || e.key === 'Escape') {
        e.preventDefault();
        setConfirmDelete(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDelete, deleteInvoice, deleteTreasuryTx]);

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

  const ledgerData = useMemo(() => {
    if (!db) {
      return {
        rows: [] as TreasuryLedgerRow[],
        periodNet: 0,
        totalSafeBalance: 0,
      };
    }

    const allowedSet = new Set(allowedSafeIds);
    const totalSafeBalance = safeFilter
      ? db.safes.find((s) => s.id === safeFilter)?.balance ?? 0
      : allowedSafes.reduce((s, sf) => s + sf.balance, 0);

    type RawMove = Omit<TreasuryLedgerRow, 'balance'>;
    const allMoves: RawMove[] = [];

    // 1. Cash invoices affecting the safe(s)
    for (const inv of db.invoices) {
      if (inv.type === 'quote' || inv.type === 'transfer' || inv.type === 'stock_count' || inv.paymentMethod !== 'cash') continue;
      if (safeFilter ? inv.safeId !== safeFilter : !allowedSet.has(inv.safeId)) continue;
      const isIn = inv.type === 'sale' || inv.type === 'purchase_return';
      const comm = inv.type === 'sale' ? inv.safeCommission || 0 : 0;
      const baseNotes = inv.notes || '';
      const fullNotes =
        comm > 0
          ? `${baseNotes ? `${baseNotes} — ` : ''}عمولة سداد: ${formatMoney(comm)}`
          : baseNotes;
      allMoves.push({
        key: `inv-${inv.id}`,
        actionLabel: getInvoiceTypeLabel(inv.type),
        docNumber: inv.invoiceNumber,
        reference: inv.reference || '',
        date: inv.date,
        time: getTimeFromIso(inv.createdAt),
        inAmount: isIn ? Number((inv.netTotal - comm).toFixed(2)) : 0,
        outAmount: !isIn ? inv.netTotal : 0,
        accountName: inv.accountName || '',
        category: '',
        notes: fullNotes,
        sortKey: `${inv.date}-${inv.createdAt || ''}-1-${String(inv.invoiceNumber).padStart(6, '0')}`,
        invoiceId: inv.id,
        invoiceType: inv.type,
      });
    }

    // 2. Treasury transactions (قبض / صرف / تحويل)
    for (const tr of db.treasuryTransactions) {
      if (tr.type === 'transfer') {
        if (!safeFilter) {
          // Showing all safes together: show outgoing & incoming pair or net 0 transfer entry
          allMoves.push({
            key: `tr-out-${tr.id}`,
            actionLabel: 'صرف',
            docNumber: tr.movementNumber,
            reference: tr.reference || '',
            date: tr.date,
            time: tr.time || '',
            inAmount: 0,
            outAmount: tr.amount,
            accountName: tr.toSafeName ? `تحويل إلى ${tr.toSafeName}` : tr.safeName,
            category: tr.category || '',
            notes: tr.notes || '',
            sortKey: `${tr.date}-${tr.time || ''}-2-${String(tr.movementNumber).padStart(6, '0')}-1`,
            txId: tr.id,
            txType: 'transfer',
          });
          allMoves.push({
            key: `tr-in-${tr.id}`,
            actionLabel: 'قبض',
            docNumber: tr.movementNumber,
            reference: tr.reference || '',
            date: tr.date,
            time: tr.time || '',
            inAmount: tr.amount,
            outAmount: 0,
            accountName: `تحويل من ${tr.safeName}`,
            category: tr.category || '',
            notes: tr.notes || '',
            sortKey: `${tr.date}-${tr.time || ''}-2-${String(tr.movementNumber).padStart(6, '0')}-2`,
            txId: tr.id,
            txType: 'transfer',
          });
        } else {
          if (tr.safeId === safeFilter) {
            allMoves.push({
              key: `tr-out-${tr.id}`,
              actionLabel: 'صرف',
              docNumber: tr.movementNumber,
              reference: tr.reference || '',
              date: tr.date,
              time: tr.time || '',
              inAmount: 0,
              outAmount: tr.amount,
              accountName: tr.toSafeName || '',
              category: tr.category || '',
              notes: tr.notes || `تحويل إلى ${tr.toSafeName || ''}`,
              sortKey: `${tr.date}-${tr.time || ''}-2-${String(tr.movementNumber).padStart(6, '0')}-1`,
              txId: tr.id,
              txType: 'transfer',
            });
          }
          if (tr.toSafeId === safeFilter) {
            allMoves.push({
              key: `tr-in-${tr.id}`,
              actionLabel: 'قبض',
              docNumber: tr.movementNumber,
              reference: tr.reference || '',
              date: tr.date,
              time: tr.time || '',
              inAmount: tr.amount,
              outAmount: 0,
              accountName: tr.safeName,
              category: tr.category || '',
              notes: tr.notes || `تحويل من ${tr.safeName}`,
              sortKey: `${tr.date}-${tr.time || ''}-2-${String(tr.movementNumber).padStart(6, '0')}-2`,
              txId: tr.id,
              txType: 'transfer',
            });
          }
        }
      } else {
        if (safeFilter ? tr.safeId !== safeFilter : !allowedSet.has(tr.safeId)) continue;
        const comm = tr.type === 'receipt' ? tr.safeCommission || 0 : 0;
        const baseNotes = tr.notes || '';
        const fullNotes =
          comm > 0
            ? `${baseNotes ? `${baseNotes} — ` : ''}عمولة سداد: ${formatMoney(comm)}`
            : baseNotes;
        allMoves.push({
          key: `tr-${tr.id}`,
          actionLabel: tr.type === 'receipt' ? 'قبض' : 'صرف',
          docNumber: tr.movementNumber,
          reference: tr.reference || '',
          date: tr.date,
          time: tr.time || '',
          inAmount: tr.type === 'receipt' ? Number((tr.amount - comm).toFixed(2)) : 0,
          outAmount: tr.type === 'payment' ? tr.amount : 0,
          accountName: tr.accountName || '',
          category: tr.category || '',
          notes: fullNotes,
          sortKey: `${tr.date}-${tr.time || ''}-2-${String(tr.movementNumber).padStart(6, '0')}`,
          txId: tr.id,
          txType: tr.type,
        });
      }
    }

    allMoves.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

    // Prior balance right before fromDate
    let netFromStart = 0;
    for (const m of allMoves) {
      if (m.date >= fromDate) {
        netFromStart += m.inAmount - m.outAmount;
      }
    }
    const priorBalance = Number((totalSafeBalance - netFromStart).toFixed(2));

    const inPeriod = allMoves.filter((m) => m.date >= fromDate && m.date <= toDate);

    const rows: TreasuryLedgerRow[] = [];
    const hasSearchFilter = Boolean(docNumberFilter.trim() || descFilter.trim());

    if (!hasSearchFilter) {
      rows.push({
        key: 'prior-balance',
        isOpening: true,
        actionLabel: 'رصيد سابق',
        docNumber: '',
        reference: '',
        date: periodPreset === 'all' ? '' : fromDate,
        time: '',
        inAmount: priorBalance >= 0 ? priorBalance : 0,
        outAmount: priorBalance < 0 ? Math.abs(priorBalance) : 0,
        balance: priorBalance,
        accountName: '',
        category: '',
        notes: '',
        sortKey: '',
      });
    }

    let running = priorBalance;
    let periodNet = 0;
    for (const m of inPeriod) {
      running = Number((running + m.inAmount - m.outAmount).toFixed(2));
      if (docNumberFilter.trim()) {
        const dq = docNumberFilter.trim().toLowerCase();
        if (!String(m.docNumber).toLowerCase().includes(dq) && !m.reference.toLowerCase().includes(dq)) {
          continue;
        }
      }
      if (descFilter.trim()) {
        const sq = descFilter.trim().toLowerCase();
        const hit =
          m.actionLabel.toLowerCase().includes(sq) ||
          m.accountName.toLowerCase().includes(sq) ||
          m.category.toLowerCase().includes(sq) ||
          m.notes.toLowerCase().includes(sq);
        if (!hit) continue;
      }
      periodNet += m.inAmount - m.outAmount;
      rows.push({ ...m, balance: running });
    }

    return {
      rows,
      periodNet: Number(periodNet.toFixed(2)),
      totalSafeBalance: Number(totalSafeBalance.toFixed(2)),
    };
  }, [db, safeFilter, allowedSafeIds, allowedSafes, fromDate, toDate, periodPreset, docNumberFilter, descFilter]);

  if (!db || !currentUser || !perms) return null;

  const selectedRow =
    ledgerData.rows.find((r) => r.key === selectedRowKey) || ledgerData.rows[0] || null;

  const handleEditSelected = () => {
    if (!selectedRow || selectedRow.isOpening) return;
    if (selectedRow.invoiceId && selectedRow.invoiceType) {
      openTab('invoice', `${getInvoiceTypeLabel(selectedRow.invoiceType)} | ${selectedRow.docNumber}`, {
        invoiceType: selectedRow.invoiceType,
        invoiceId: selectedRow.invoiceId,
      });
    } else if (selectedRow.txId && (selectedRow.txType === 'receipt' || selectedRow.txType === 'payment')) {
      openTab(
        'treasury_voucher',
        `${selectedRow.txType === 'receipt' ? 'قبض' : 'صرف'} | ${selectedRow.docNumber}`,
        {
          voucherType: selectedRow.txType,
          voucherId: selectedRow.txId,
        }
      );
    }
  };

  const handleDeleteSelected = () => {
    if (!selectedRow || selectedRow.isOpening) return;
    if (selectedRow.invoiceId) {
      if (!perms.invoices.canDeleteInvoice) {
        showToast('ليس لديك صلاحية حذف الفواتير', 'error');
        return;
      }
      setConfirmDelete({ kind: 'invoice', id: selectedRow.invoiceId, num: selectedRow.docNumber });
    } else if (selectedRow.txId) {
      setConfirmDelete({ kind: 'tx', id: selectedRow.txId, num: selectedRow.docNumber });
    }
  };

  const handleTransfer = async () => {
    const amt = Number(transferAmount);
    if (!amt || amt <= 0) {
      showToast('يرجى إدخال مبلغ صحيح', 'error');
      return;
    }
    if (fromSafeId === toSafeId) {
      showToast('يجب اختيار خزينة محول إليها مختلفة', 'error');
      return;
    }
    const fromSafe = db.safes.find((s) => s.id === fromSafeId);
    const toSafe = db.safes.find((s) => s.id === toSafeId);
    await saveTreasuryTx({
      id: '',
      movementNumber: 0,
      type: 'transfer',
      amount: amt,
      accountId: null,
      accountName: '',
      category: `تحويل إلى ${toSafe?.name || ''}`,
      notes: transferNotes,
      safeId: fromSafeId,
      safeName: fromSafe?.name || '',
      toSafeId,
      toSafeName: toSafe?.name || '',
      reference: 'TRF',
      date: new Date().toISOString().slice(0, 10),
      time: new Date().toLocaleTimeString('ar-EG'),
      username: currentUser.username,
    });
    setTransferModal(false);
    setTransferAmount('');
  };

  const exportLedgerToExcel = () => {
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
          <td style="border:1px solid #999;padding:4px;text-align:center;">${formatMoney(r.inAmount)}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${formatMoney(r.outAmount)}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;font-weight:bold;">${formatMoney(r.balance)}</td>
          <td style="border:1px solid #999;padding:4px;">${r.accountName}</td>
          <td style="border:1px solid #999;padding:4px;">${r.category}</td>
          <td style="border:1px solid #999;padding:4px;">${r.notes}</td>
        </tr>`
      )
      .join('');

    const html = `
      <html dir="rtl" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
        <head><meta charset="UTF-8" /></head>
        <body style="font-family:Tahoma,Arial,sans-serif;direction:rtl;">
          <table style="border-collapse:collapse;">
            <tr><td colspan="12" style="font-size:22px;font-weight:bold;">حركة الخزينة</td></tr>
            <tr style="background:#f3f4f6;font-weight:bold;">
              <th style="border:1px solid #333;padding:5px;">م</th>
              <th style="border:1px solid #333;padding:5px;">الحركة</th>
              <th style="border:1px solid #333;padding:5px;">رقم الحركة</th>
              <th style="border:1px solid #333;padding:5px;">المرجع</th>
              <th style="border:1px solid #333;padding:5px;">التاريخ</th>
              <th style="border:1px solid #333;padding:5px;">الوقت</th>
              <th style="border:1px solid #333;padding:5px;">وارد</th>
              <th style="border:1px solid #333;padding:5px;">صادر</th>
              <th style="border:1px solid #333;padding:5px;">الرصيد</th>
              <th style="border:1px solid #333;padding:5px;">الحساب</th>
              <th style="border:1px solid #333;padding:5px;">البند</th>
              <th style="border:1px solid #333;padding:5px;">ملاحظات</th>
            </tr>
            ${rowsHtml}
          </table>
        </body>
      </html>`;

    const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `حركة-الخزينة-${fromDate}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden p-4 gap-3">
      {/* Header matching Screenshot 1_72a5f34e.jpg */}
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-[#8E2433]">حركة الخزينة</h1>
        <button
          type="button"
          onClick={() => closeTab(tabId)}
          className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer"
        >
          <Power className="w-4 h-4 text-rose-600" />
          <span>إغلاق</span>
        </button>
      </div>

      {/* Filters + KPI Tiles Row matching Screenshot 1_72a5f34e.jpg */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-end text-xs">
        {/* Right Filters */}
        <div className="xl:col-span-8 space-y-2">
          {/* Row 1: Safe Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="font-bold text-slate-700 w-24">الخزينة / طريقة السداد</label>
            <select
              value={safeFilter}
              onChange={(e) => setSafeFilter(e.target.value)}
              disabled={allowedSafes.length <= 1}
              className="border border-[#3B82F6] px-2.5 py-1 bg-white min-w-[200px] font-semibold"
            >
              {allowedSafes.length > 1 && <option value="">جميع الخزائن وطرق السداد</option>}
              {allowedSafes.map((sf) => (
                <option key={sf.id} value={sf.id}>
                  {sf.name}
                </option>
              ))}
            </select>
            {allowedSafes.length > 1 && (
              <button
                type="button"
                onClick={() => setSafeFilter('')}
                title="عرض كل الخزائن المسموح بها"
                className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5 text-slate-600" />
              </button>
            )}
          </div>

          {/* Row 2: Period + Dates */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={periodPreset}
              onChange={(e) => applyPreset(e.target.value as 'today' | 'month' | 'all' | 'custom')}
              className="border border-slate-400 px-2.5 py-1 bg-white w-28 font-semibold"
            >
              <option value="today">اليوم</option>
              <option value="month">الشهر الحالى</option>
              <option value="all">كل الفترات</option>
              <option value="custom">مخصص</option>
            </select>
            <input
              type="date"
              value={periodPreset === 'all' ? '' : fromDate}
              onChange={(e) => {
                setPeriodPreset('custom');
                setFromDate(e.target.value || '2000-01-01');
              }}
              className="border border-slate-400 px-2 py-1 bg-white font-mono-num"
            />
            <label className="font-bold text-slate-700 px-1">إلى التاريخ</label>
            <input
              type="date"
              value={periodPreset === 'all' ? '' : toDate}
              onChange={(e) => {
                setPeriodPreset('custom');
                setToDate(e.target.value || '2099-12-31');
              }}
              className="border border-slate-400 px-2 py-1 bg-white font-mono-num"
            />
          </div>

          {/* Row 3: Movement Number & Description Filters + Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="font-bold text-slate-700">رقم الحركة</label>
            <input
              type="text"
              value={docNumberFilter}
              onChange={(e) => setDocNumberFilter(e.target.value)}
              className="border border-slate-400 px-2 py-1 bg-white w-28 font-mono-num"
            />
            <label className="font-bold text-slate-700 px-1">وصف الحركة</label>
            <input
              type="text"
              value={descFilter}
              onChange={(e) => setDescFilter(e.target.value)}
              className="border border-slate-400 px-2 py-1 bg-white w-36"
            />
            <button
              type="button"
              onClick={() => setRefreshNonce((n) => n + 1)}
              className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Search className="w-4 h-4 text-slate-700" />
              <span>عرض التقرير</span>
            </button>
            <button
              type="button"
              onClick={() => {
                showToast('جارى الطباعة', 'info');
                triggerReliablePrint({
                  title: 'حركة الخزائن والبنوك',
                  filename: `treasury-ledger-${new Date().toISOString().slice(0, 10)}.html`,
                  showToast,
                });
              }}
              className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-slate-700" />
              <span>طباعة</span>
            </button>
            <button
              type="button"
              onClick={exportLedgerToExcel}
              title="تصدير لإكسل"
              className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 p-2 flex items-center justify-center cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
            </button>
          </div>
        </div>

        {/* Left KPI Summary Tiles matching Screenshot 1_72a5f34e.jpg */}
        <div className="xl:col-span-4 grid grid-cols-2 gap-2.5">
          <div className="bg-[#FAD961] text-slate-900 p-3 flex flex-col justify-between min-h-[78px] border border-amber-300">
            <span className="text-[11px] font-bold text-right">صافى حركة الخزينة للفترة</span>
            <span className="text-xl font-extrabold font-mono-num text-center" dir="ltr">
              {formatMoney(ledgerData.periodNet)}
            </span>
          </div>
          <div className="bg-[#22B565] text-slate-950 p-3 flex flex-col justify-between min-h-[78px] border border-emerald-600">
            <span className="text-[11px] font-bold text-right">رصيد الخزينة الإجمالى</span>
            <span className="text-xl font-extrabold font-mono-num text-center" dir="ltr">
              {formatMoney(ledgerData.totalSafeBalance)}
            </span>
          </div>
        </div>
      </div>

      {/* Main Content Split: Ledger Grid (Right) + Left Sidebar Actions */}
      <div className="flex-1 flex flex-col lg:flex-row gap-3 overflow-hidden">
        {/* Movements Table matching Screenshot 1_72a5f34e.jpg */}
        <div className="flex-1 overflow-auto border border-slate-300 bg-white">
          <table className="w-full text-xs border-collapse whitespace-nowrap">
            <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
              <tr>
                <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                <th className="p-2 border-l border-slate-200 text-right">الحركة</th>
                <th className="p-2 border-l border-slate-200 text-center">رقم الحركة</th>
                <th className="p-2 border-l border-slate-200 text-center">المرجع</th>
                <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                <th className="p-2 border-l border-slate-200 text-center">الوقت</th>
                <th className="p-2 border-l border-slate-200 text-center">وارد</th>
                <th className="p-2 border-l border-slate-200 text-center">صادر</th>
                <th className="p-2 border-l border-slate-200 text-center">الرصيد</th>
                <th className="p-2 border-l border-slate-200 text-right min-w-[140px]">الحساب</th>
                <th className="p-2 border-l border-slate-200 text-right">البند</th>
                <th className="p-2 text-right min-w-[140px]">ملاحظات</th>
              </tr>
            </thead>
            <tbody>
              {ledgerData.rows.map((r, idx) => {
                const isSelected = selectedRow?.key === r.key;
                return (
                  <tr
                    key={r.key}
                    onClick={() => setSelectedRowKey(r.key)}
                    onDoubleClick={handleEditSelected}
                    className={`border-b border-slate-200 cursor-pointer ${
                      isSelected
                        ? 'bg-[#1BB161] text-slate-950 font-semibold'
                        : idx % 2 === 0
                          ? 'bg-white hover:bg-emerald-50'
                          : 'bg-[#F7F7F7] hover:bg-emerald-50'
                    }`}
                  >
                    <td className="p-2 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                    <td className="p-2 border-l border-slate-200 text-right font-semibold">{r.actionLabel}</td>
                    <td className="p-2 border-l border-slate-200 text-center font-mono-num">{r.docNumber}</td>
                    <td className="p-2 border-l border-slate-200 text-center font-mono-num">{r.reference}</td>
                    <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                      {r.date ? formatDisplayDate(r.date) : ''}
                    </td>
                    <td className="p-2 border-l border-slate-200 text-center font-mono-num">{r.time}</td>
                    <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                      {formatMoney(r.inAmount)}
                    </td>
                    <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                      {formatMoney(r.outAmount)}
                    </td>
                    <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold">
                      {formatMoney(r.balance)}
                    </td>
                    <td className="p-2 border-l border-slate-200 text-right">{r.accountName}</td>
                    <td className="p-2 border-l border-slate-200 text-right">{r.category}</td>
                    <td className="p-2 text-right">{r.notes}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Left Sidebar Actions matching Screenshot 1_72a5f34e.jpg */}
        <aside className="w-full lg:w-[215px] shrink-0 space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!perms.treasury.canReceive}
              onClick={() => openTab('treasury_voucher', 'قبض | جديد', { voucherType: 'receipt' })}
              className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-3.5 flex flex-col items-center gap-1 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-5 h-5 text-[#0284C7]" strokeWidth={3} />
              <span>قبض</span>
            </button>
            <button
              type="button"
              disabled={!perms.treasury.canPay}
              onClick={() => openTab('treasury_voucher', 'صرف | جديد', { voucherType: 'payment' })}
              className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-3.5 flex flex-col items-center gap-1 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-5 h-5 text-[#0284C7]" strokeWidth={3} />
              <span>صرف</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!selectedRow || selectedRow.isOpening || selectedRow.txType === 'transfer'}
              onClick={handleEditSelected}
              className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-3.5 flex flex-col items-center gap-1 text-xs font-bold cursor-pointer"
            >
              <FileEdit className="w-5 h-5 text-amber-500" />
              <span>تعديل الفاتورة</span>
            </button>
            <button
              type="button"
              disabled={!selectedRow || selectedRow.isOpening}
              onClick={handleDeleteSelected}
              className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-3.5 flex flex-col items-center gap-1 text-xs font-bold cursor-pointer"
            >
              <X className="w-5 h-5 text-rose-600" strokeWidth={3} />
              <span>حذف الفاتورة</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setTransferModal(true)}
            className="w-full bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-3 px-2 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#0284C7]" strokeWidth={3} />
            <span>تحويل من خزينة لأخرى</span>
          </button>

          <div className="pt-2 space-y-1.5">
            <button
              type="button"
              onClick={() =>
                openTab(
                  'treasury_analysis',
                  'تحليل المصروفات',
                  { analysisMode: 'expenses' },
                  false
                )
              }
              className="w-full bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-3 px-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-slate-700" />
              <span>تحليل المصروفات</span>
            </button>
            <button
              type="button"
              onClick={() =>
                openTab(
                  'treasury_analysis',
                  'تحليل المقبوضات',
                  { analysisMode: 'receipts' },
                  false
                )
              }
              className="w-full bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-3 px-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-slate-700" />
              <span>تحليل المقبوضات</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Transfer Between Safes Modal */}
      {transferModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-md border border-slate-400 shadow-2xl p-5 space-y-4">
            <h3 className="text-lg font-bold text-[#0284C7]">تحويل من خزينة لأخرى</h3>
            <div>
              <label className="block text-xs font-bold mb-1">من خزينة</label>
              <select
                value={fromSafeId}
                onChange={(e) => setFromSafeId(e.target.value)}
                className="w-full border border-slate-300 px-3 py-1.5 text-sm bg-white"
              >
                {allowedSafes
                  .filter((s) => s.isActive !== false)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({formatMoney(s.balance)})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">إلى خزينة</label>
              <select
                value={toSafeId}
                onChange={(e) => setToSafeId(e.target.value)}
                className="w-full border border-slate-300 px-3 py-1.5 text-sm bg-white"
              >
                {db.safes
                  .filter((s) => s.isActive !== false)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({formatMoney(s.balance)})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">المبلغ</label>
              <input
                type="number"
                autoFocus
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                className="w-full border border-slate-300 px-3 py-1.5 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">ملاحظات</label>
              <input
                type="text"
                value={transferNotes}
                onChange={(e) => setTransferNotes(e.target.value)}
                className="w-full border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTransferModal(false)}
                className="bg-slate-100 border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={handleTransfer}
                className="bg-[#12A154] text-white px-5 py-1.5 text-xs font-bold cursor-pointer"
              >
                تنفيذ التحويل
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Coral Confirm Delete Modal */}
      {confirmDelete && (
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
                      if (confirmDelete.kind === 'invoice') deleteInvoice(confirmDelete.id);
                      else deleteTreasuryTx(confirmDelete.id);
                      setConfirmDelete(null);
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
                    onClick={() => setConfirmDelete(null)}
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
                    onClick={() => setConfirmDelete(null)}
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
