import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FileEdit,
  FileSpreadsheet,
  Power,
  Printer,
  RotateCcw,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { Invoice, InvoiceLine, InvoiceType } from '../types/sahl';
import {
  exportInvoiceToExcel,
  exportTableToExcel,
  formatDisplayDate,
  formatMoney,
  formatMoneyFixed,
  getInvoiceTypeLabel,
} from '../utils/formatters';
import { PrintDocumentRenderer } from './PrintDocumentRenderer';
import {
  BUILTIN_PRINT_TEMPLATES,
  invoiceTypeToPrintDocType,
  resolvePrintTemplate,
} from '../utils/printTemplates';
import { openPrintPageInNewTab, triggerReliablePrint } from '../utils/printHelper';

export type DocFilterType =
  | 'sale'
  | 'purchase'
  | 'sale_return'
  | 'purchase_return'
  | 'count'
  | 'transfer'
  | 'adjust'
  | 'receipt'
  | 'payment'
  | 'quote';

interface Props {
  tabId: string;
  initialFilter?: {
    docFilter?: string;
    category?: string;
    accountId?: string;
    fromDate?: string;
    toDate?: string;
  };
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

function formatDotOrMoney(val: number): string {
  if (!val) return '٠';
  return formatMoney(val);
}

export function InvoicesListScreen({ tabId, initialFilter }: Props) {
  const { db, currentUser, closeTab, openTab, deleteInvoice, deleteTreasuryTx, showToast } =
    useSahl();

  const today = new Date().toISOString().slice(0, 10);
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const monthStart = `${today.slice(0, 8)}01`;

  const [docType, setDocType] = useState<DocFilterType>(
    (initialFilter?.docFilter as DocFilterType) || 'sale'
  );
  const [hasSearched, setHasSearched] = useState<boolean>(Boolean(initialFilter));
  const [viewMode, setViewMode] = useState<'invoices' | 'items'>('invoices');
  const [periodPreset, setPeriodPreset] = useState<'today' | 'month' | 'year' | 'all' | 'custom'>(
    initialFilter?.fromDate ? 'custom' : 'year'
  );
  const [fromDate, setFromDate] = useState<string>(initialFilter?.fromDate || yearStart);
  const [toDate, setToDate] = useState<string>(initialFilter?.toDate || today);
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'cash' | 'credit'>('all');
  const [warehouseFilter, setWarehouseFilter] = useState<string>('');
  const [safeFilter, setSafeFilter] = useState<string>('');
  const [salesRepFilter, setSalesRepFilter] = useState<string>('');
  const [accountIdFilter, setAccountIdFilter] = useState<string>(initialFilter?.accountId || '');
  const [accountQuery, setAccountQuery] = useState<string>('');
  const [showAccountLookup, setShowAccountLookup] = useState<boolean>(false);
  const [docNumFilter, setDocNumFilter] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>(initialFilter?.category || '');
  const [userFilter, setUserFilter] = useState<string>('');
  const [notesFilter, setNotesFilter] = useState<string>('');
  const [selectedRowId, setSelectedRowId] = useState<string>('');
  const [selectedDetailId, setSelectedDetailId] = useState<string>('');
  const [selectedItemRowKey, setSelectedItemRowKey] = useState<string>('');

  const fromDateRef = useRef<HTMLInputElement>(null);
  const toDateRef = useRef<HTMLInputElement>(null);

  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'invoice' | 'tx';
    id: string;
    num: number | string;
  } | null>(null);
  const [printPreviewInvoice, setPrintPreviewInvoice] = useState<Invoice | null>(null);
  const [previewTemplateOverride, setPreviewTemplateOverride] = useState<string>('');
  const [printSandboxBlocked, setPrintSandboxBlocked] = useState<boolean>(false);
  const printSheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialFilter?.accountId && db) {
      const found = db.accounts.find((a) => a.id === initialFilter.accountId);
      if (found) setAccountQuery(found.name);
    }
  }, [initialFilter?.accountId, db]);

  useEffect(() => {
    if (!confirmDelete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '1' || e.key === 'Enter') {
        e.preventDefault();
        if (confirmDelete.kind === 'invoice') deleteInvoice(confirmDelete.id);
        else deleteTreasuryTx(confirmDelete.id);
        setConfirmDelete(null);
        setSelectedRowId('');
        setSelectedItemRowKey('');
      } else if (e.key === '2' || e.key === '3' || e.key === 'Escape') {
        e.preventDefault();
        setConfirmDelete(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDelete, deleteInvoice, deleteTreasuryTx]);

  const applyPreset = (preset: 'today' | 'month' | 'year' | 'all' | 'custom') => {
    setPeriodPreset(preset);
    if (preset === 'today') {
      setFromDate(today);
      setToDate(today);
    } else if (preset === 'month') {
      setFromDate(monthStart);
      setToDate(today);
    } else if (preset === 'year') {
      setFromDate(yearStart);
      setToDate(today);
    } else if (preset === 'all') {
      setFromDate('2000-01-01');
      setToDate('2099-12-31');
    }
  };

  const isInvoiceMode =
    docType === 'sale' ||
    docType === 'purchase' ||
    docType === 'sale_return' ||
    docType === 'purchase_return' ||
    docType === 'quote' ||
    docType === 'transfer';
  const isTreasuryMode = docType === 'receipt' || docType === 'payment';
  const isStockOpMode = docType === 'count' || docType === 'adjust';

  const invoiceRows = useMemo(() => {
    if (!db || !isInvoiceMode || !hasSearched) return [];
    return db.invoices
      .filter((inv) => {
        if (inv.type !== (docType as InvoiceType)) return false;
        if (inv.date < fromDate || inv.date > toDate) return false;
        if (paymentFilter !== 'all' && inv.paymentMethod !== paymentFilter) return false;
        if (
          warehouseFilter &&
          inv.warehouseId !== warehouseFilter &&
          inv.toWarehouseId !== warehouseFilter
        ) {
          return false;
        }
        if (safeFilter && inv.safeId !== safeFilter) return false;
        if (salesRepFilter && inv.salesRepId !== salesRepFilter) return false;
        if (accountIdFilter && inv.accountId !== accountIdFilter) return false;
        if (userFilter && inv.username !== userFilter) return false;
        if (
          docNumFilter.trim() &&
          !String(inv.invoiceNumber).includes(docNumFilter.trim()) &&
          !inv.reference.toLowerCase().includes(docNumFilter.trim().toLowerCase())
        ) {
          return false;
        }
        if (notesFilter.trim() && !inv.notes.toLowerCase().includes(notesFilter.trim().toLowerCase())) {
          return false;
        }
        return true;
      })
      .slice()
      .reverse();
  }, [
    db,
    isInvoiceMode,
    hasSearched,
    docType,
    fromDate,
    toDate,
    paymentFilter,
    warehouseFilter,
    safeFilter,
    salesRepFilter,
    accountIdFilter,
    userFilter,
    docNumFilter,
    notesFilter,
  ]);

  const treasuryRows = useMemo(() => {
    if (!db || !isTreasuryMode || !hasSearched) return [];
    return db.treasuryTransactions
      .filter((tr) => {
        if (tr.type !== docType) return false;
        if (tr.date < fromDate || tr.date > toDate) return false;
        if (safeFilter && tr.safeId !== safeFilter) return false;
        if (accountIdFilter && tr.accountId !== accountIdFilter) return false;
        if (categoryFilter && (tr.category || '') !== categoryFilter) return false;
        if (userFilter && tr.username !== userFilter) return false;
        if (
          docNumFilter.trim() &&
          !String(tr.movementNumber).includes(docNumFilter.trim()) &&
          !tr.reference.toLowerCase().includes(docNumFilter.trim().toLowerCase())
        ) {
          return false;
        }
        if (notesFilter.trim() && !tr.notes.toLowerCase().includes(notesFilter.trim().toLowerCase())) {
          return false;
        }
        return true;
      })
      .slice()
      .reverse();
  }, [
    db,
    isTreasuryMode,
    hasSearched,
    docType,
    fromDate,
    toDate,
    safeFilter,
    accountIdFilter,
    categoryFilter,
    userFilter,
    docNumFilter,
    notesFilter,
  ]);

  const stockOpRows = useMemo(() => {
    if (!db || !isStockOpMode || !hasSearched) return [];

    const legacyOps = db.stockOperations
      .filter((op) => {
        if (op.type !== docType) return false;
        if (op.date < fromDate || op.date > toDate) return false;
        if (
          warehouseFilter &&
          op.fromWarehouseId !== warehouseFilter &&
          op.toWarehouseId !== warehouseFilter
        ) {
          return false;
        }
        if (userFilter && op.username !== userFilter) return false;
        if (docNumFilter.trim() && !String(op.operationNumber).includes(docNumFilter.trim())) {
          return false;
        }
        if (notesFilter.trim() && !op.notes.toLowerCase().includes(notesFilter.trim().toLowerCase())) {
          return false;
        }
        return true;
      })
      .map((op) => ({
        ...op,
        invoiceId: undefined as string | undefined,
        invoiceRef: undefined as Invoice | undefined,
      }));

    const invoiceCountOps =
      docType === 'count'
        ? db.invoices
            .filter((inv) => {
              if (inv.type !== 'stock_count') return false;
              if (inv.date < fromDate || inv.date > toDate) return false;
              if (warehouseFilter && inv.warehouseId !== warehouseFilter) return false;
              if (userFilter && inv.username !== userFilter) return false;
              if (
                docNumFilter.trim() &&
                !String(inv.invoiceNumber).includes(docNumFilter.trim()) &&
                !inv.reference.toLowerCase().includes(docNumFilter.trim().toLowerCase())
              ) {
                return false;
              }
              if (notesFilter.trim() && !inv.notes.toLowerCase().includes(notesFilter.trim().toLowerCase())) {
                return false;
              }
              return true;
            })
            .map((inv) => ({
              id: inv.id,
              operationNumber: inv.invoiceNumber,
              type: 'count' as const,
              date: inv.date,
              fromWarehouseId: inv.warehouseId,
              fromWarehouseName: inv.warehouseName,
              toWarehouseId: undefined,
              toWarehouseName: undefined,
              notes: inv.notes,
              username: inv.username,
              lines: inv.lines.map((l) => {
                const actual = l.quantity * (l.unitRatio || 1);
                const sys = l.availableQty ?? 0;
                return {
                  itemId: l.itemId,
                  itemName: l.itemName,
                  systemQty: sys,
                  actualOrChangeQty: actual,
                  diffQty: actual - sys,
                };
              }),
              invoiceId: inv.id,
              invoiceRef: inv,
            }))
        : [];

    return [...legacyOps, ...invoiceCountOps]
      .sort((a, b) => `${a.date}-${String(a.operationNumber).padStart(6, '0')}`.localeCompare(`${b.date}-${String(b.operationNumber).padStart(6, '0')}`))
      .reverse();
  }, [
    db,
    isStockOpMode,
    hasSearched,
    docType,
    fromDate,
    toDate,
    warehouseFilter,
    userFilter,
    docNumFilter,
    notesFilter,
  ]);

  const flattenedInvoiceItems = useMemo(() => {
    if (!isInvoiceMode || !hasSearched || viewMode !== 'items') return [];
    const itemsMap = new Map((db?.items || []).map((itm) => [itm.id, itm]));
    const rows: Array<{
      key: string;
      invoice: Invoice;
      line: InvoiceLine;
      itemCode: string;
      inQty: number;
      outQty: number;
      lineCost: number;
      lineProfit: number;
    }> = [];
    const isOut =
      docType === 'sale' ||
      docType === 'purchase_return' ||
      docType === 'quote' ||
      docType === 'transfer';
    for (const inv of invoiceRows) {
      for (const line of inv.lines) {
        const master = itemsMap.get(line.itemId);
        const lineCost = (line.costAtSale || 0) * line.quantity * (line.unitRatio || 1);
        const lineProfit = line.total - lineCost;
        rows.push({
          key: `${inv.id}-${line.id}`,
          invoice: inv,
          line,
          itemCode: master?.itemCode1 || master?.barcode || '',
          inQty: isOut ? 0 : line.quantity,
          outQty: isOut ? line.quantity : 0,
          lineCost,
          lineProfit,
        });
      }
    }
    return rows;
  }, [isInvoiceMode, hasSearched, viewMode, db?.items, invoiceRows, docType]);

  const flattenedStockItems = useMemo(() => {
    if (!isStockOpMode || !hasSearched || viewMode !== 'items') return [];
    const itemsMap = new Map((db?.items || []).map((itm) => [itm.id, itm]));
    const rows: Array<{
      key: string;
      op: (typeof stockOpRows)[number];
      line: (typeof stockOpRows)[number]['lines'][number];
      codeNumber: number | string;
      itemCode: string;
      inQty: number;
      outQty: number;
    }> = [];
    for (const op of stockOpRows) {
      for (const l of op.lines) {
        const master = itemsMap.get(l.itemId);
        rows.push({
          key: `${op.id}-${l.itemId}`,
          op,
          line: l,
          codeNumber: master?.codeNumber ?? '',
          itemCode: master?.itemCode1 || master?.barcode || '',
          inQty: l.diffQty > 0 ? l.diffQty : 0,
          outQty: l.diffQty < 0 ? Math.abs(l.diffQty) : 0,
        });
      }
    }
    return rows;
  }, [isStockOpMode, hasSearched, viewMode, db?.items, stockOpRows]);

  if (!db || !currentUser) return null;

  const perms = currentUser.permissions;
  const canViewCostAndProfit =
    perms.items.canViewPurchaseCost && (perms.granular ? perms.granular.sales.showProfit : true);

  const radioOptions: Array<{ id: DocFilterType; label: string }> = [
    { id: 'sale', label: 'فواتير البيع' },
    { id: 'purchase', label: 'فواتير الشراء' },
    { id: 'sale_return', label: 'مرتجع البيع' },
    { id: 'purchase_return', label: 'مرتجع الشراء' },
    { id: 'count', label: 'جرد المخازن' },
    { id: 'transfer', label: 'تحويلات الفروع' },
    { id: 'adjust', label: 'تسويات' },
    { id: 'receipt', label: 'مقبوضات' },
    { id: 'payment', label: 'مصروفات' },
    { id: 'quote', label: 'عروض الأسعار' },
  ];

  const allCategories = Array.from(
    new Set([...db.expenseCategories, ...db.revenueCategories].filter(Boolean))
  );
  const salesReps = db.accounts.filter((a) => a.type === 'مندوب بيع');
  const itemsMasterMap = new Map(db.items.map((i) => [i.id, i]));

  const selectedInvoice =
    isInvoiceMode && hasSearched
      ? viewMode === 'items'
        ? flattenedInvoiceItems.find((r) => r.key === selectedItemRowKey)?.invoice ||
          flattenedInvoiceItems[0]?.invoice ||
          null
        : invoiceRows.find((i) => i.id === selectedRowId) || invoiceRows[0] || null
      : null;

  const selectedTreasury =
    isTreasuryMode && hasSearched
      ? treasuryRows.find((t) => t.id === selectedRowId) || treasuryRows[0] || null
      : null;

  const selectedStockOp =
    isStockOpMode && hasSearched
      ? stockOpRows.find((o) => o.id === selectedRowId) || stockOpRows[0] || null
      : null;

  const totalSalesGross = invoiceRows.reduce((s, i) => s + i.subtotal, 0);
  const totalSalesDiscount = invoiceRows.reduce((s, i) => s + i.discountAmount, 0);
  const totalSalesNet = invoiceRows.reduce((s, i) => s + i.netTotal, 0);
  const totalSalesCost = invoiceRows.reduce(
    (s, inv) =>
      s + inv.lines.reduce((ls, l) => ls + (l.costAtSale || 0) * l.quantity * (l.unitRatio || 1), 0),
    0
  );
  const totalSalesProfit = totalSalesNet - totalSalesCost;

  const totalInAmount = isTreasuryMode
    ? docType === 'receipt'
      ? treasuryRows.reduce((s, t) => s + t.amount, 0)
      : 0
    : 0;
  const totalOutAmount = isTreasuryMode
    ? docType === 'payment'
      ? treasuryRows.reduce((s, t) => s + t.amount, 0)
      : 0
    : 0;

  const selectedAccObj = accountIdFilter
    ? db.accounts.find((a) => a.id === accountIdFilter) || null
    : null;

  const lookupAccounts = db.accounts.filter((a) => {
    if (!accountQuery.trim() || accountQuery.trim() === selectedAccObj?.name) return true;
    const q = accountQuery.trim().toLowerCase();
    return a.name.toLowerCase().includes(q) || String(a.accountNumber).includes(q);
  });

  const handleEditSelected = () => {
    if (selectedInvoice) {
      openTab(
        'invoice',
        `${getInvoiceTypeLabel(selectedInvoice.type)} | ${selectedInvoice.invoiceNumber}`,
        {
          invoiceType: selectedInvoice.type,
          invoiceId: selectedInvoice.id,
        }
      );
    } else if (selectedStockOp?.invoiceId) {
      openTab(
        'invoice',
        `جرد مخزن | ${selectedStockOp.operationNumber}`,
        {
          invoiceType: 'stock_count',
          invoiceId: selectedStockOp.invoiceId,
        }
      );
    } else if (
      selectedTreasury &&
      (selectedTreasury.type === 'receipt' || selectedTreasury.type === 'payment')
    ) {
      openTab(
        'treasury_voucher',
        `${selectedTreasury.type === 'receipt' ? 'قبض' : 'صرف'} | ${selectedTreasury.movementNumber}`,
        {
          voucherType: selectedTreasury.type,
          voucherId: selectedTreasury.id,
        }
      );
    }
  };

  const handleExportReport = () => {
    if (isInvoiceMode && viewMode === 'items') {
      exportTableToExcel(
        `أصناف-الفواتير-${docType}`,
        [
          'م',
          'التاريخ',
          'الوقت',
          'رقم الفاتورة',
          'المرجع',
          'رقم الصنف',
          'كود الصنف',
          'اسم الصنف',
          'الوحدة',
          'كمية وارد',
          'كمية صادر',
          'سعر البيع',
          'إجمالى السعر',
          'الخصم %',
          'الخصم',
        ],
        flattenedInvoiceItems.map((r, idx) => [
          idx + 1,
          formatDisplayDate(r.invoice.date),
          getTimeFromIso(r.invoice.createdAt),
          r.invoice.invoiceNumber,
          r.invoice.reference,
          r.line.itemCodeNumber,
          r.itemCode,
          r.line.itemName,
          r.line.unitName,
          r.inQty,
          r.outQty,
          r.line.price,
          r.line.total,
          r.line.discountPercent || 0,
          r.line.discountAmount || 0,
        ])
      );
      return;
    }

    if (isInvoiceMode) {
      exportTableToExcel(
        `الفواتير-${docType}`,
        [
          'م',
          'التاريخ',
          'الوقت',
          'رقم الفاتورة',
          'المرجع',
          'الحساب',
          'كاش',
          'إجمالى السعر',
          'الخصم',
          'صافى السعر',
          ...(canViewCostAndProfit ? ['إجمالى التكلفة', 'الربح'] : []),
          'المخزن',
          'مندوب البيع',
          'ملاحظات',
          'سُجلت بواسطة',
        ],
        invoiceRows.map((i, idx) => {
          const cost = i.lines.reduce(
            (s, l) => s + (l.costAtSale || 0) * l.quantity * (l.unitRatio || 1),
            0
          );
          return [
            idx + 1,
            formatDisplayDate(i.date),
            getTimeFromIso(i.createdAt),
            i.invoiceNumber,
            i.reference,
            i.accountName,
            i.type === 'quote' ? 'عرض أسعار' : i.paymentMethod === 'cash' ? 'نقدية' : 'آجل',
            i.subtotal,
            i.discountAmount,
            i.netTotal,
            ...(canViewCostAndProfit ? [cost, i.netTotal - cost] : []),
            i.warehouseName,
            i.salesRepName || '',
            i.notes,
            i.username,
          ];
        })
      );
    } else if (isTreasuryMode) {
      exportTableToExcel(
        `الفواتير-${docType}`,
        [
          'م',
          'رقم الحركة',
          'المرجع',
          'التاريخ',
          'الوقت',
          'وارد',
          'صادر',
          'البند',
          'الحساب',
          'ملاحظات',
          'سُجلت بواسطة',
        ],
        treasuryRows.map((t, idx) => [
          idx + 1,
          t.movementNumber,
          t.reference,
          formatDisplayDate(t.date),
          t.time,
          t.type === 'receipt' ? t.amount : 0,
          t.type === 'payment' ? t.amount : 0,
          t.category,
          t.accountName,
          t.notes,
          t.username,
        ])
      );
    } else {
      exportTableToExcel(
        `الفواتير-${docType}`,
        ['م', 'رقم الحركة', 'التاريخ', 'المخزن', 'إلى مخزن', 'الأصناف', 'ملاحظات', 'المستخدم'],
        stockOpRows.map((o, idx) => [
          idx + 1,
          o.operationNumber,
          formatDisplayDate(o.date),
          o.fromWarehouseName,
          o.toWarehouseName || '',
          o.lines.length,
          o.notes,
          o.username,
        ])
      );
    }
  };

  const runSearch = (mode: 'invoices' | 'items') => {
    setHasSearched(true);
    setViewMode(isTreasuryMode ? 'invoices' : mode);
    setSelectedRowId('');
    setSelectedDetailId('');
    setSelectedItemRowKey('');
  };

  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden p-4 gap-2">
      {/* Top Header matching Screenshot 2_0227062d.jpg */}
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-[#8E2433] shrink-0">الفواتير</h1>

        {!hasSearched ? (
          <div className="flex-1 max-w-2xl mx-auto bg-[#FFF200] text-slate-900 py-2 px-6 text-center text-xs font-bold border border-amber-300 shadow-xs">
            حدد ما تبحث عنه أولا .. ثم اضغط عرض الفواتير
          </div>
        ) : (
          <div className="flex-1" />
        )}

        <button
          type="button"
          onClick={() => closeTab(tabId)}
          className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer shrink-0"
        >
          <Power className="w-4 h-4 text-rose-600" />
          <span>إغلاق</span>
        </button>
      </div>

      {/* Emerald Green Radio Bar matching Screenshots 2_0227062d.jpg .. 5_50fb7ce5.jpg */}
      <div className="bg-[#12A154] text-white px-4 py-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-bold">
        {radioOptions.map((opt) => (
          <label key={opt.id} className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name={`doc-filter-${tabId}`}
              checked={docType === opt.id}
              onChange={() => {
                setDocType(opt.id);
                setSelectedRowId('');
                setSelectedDetailId('');
                setSelectedItemRowKey('');
                if (opt.id === 'receipt' || opt.id === 'payment') {
                  setViewMode('invoices');
                }
              }}
              className="accent-white"
            />
            <span>{opt.label}</span>
          </label>
        ))}
      </div>

      {/* Multi-Column Filter Grid matching Screenshots 2_0227062d.jpg .. 5_50fb7ce5.jpg */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-start text-xs relative">
        <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-3 gap-y-1.5">
          {/* Row 1 Col 1: Period Preset + From Date */}
          <div className="flex items-center gap-1">
            <select
              value={periodPreset}
              onChange={(e) =>
                applyPreset(e.target.value as 'today' | 'month' | 'year' | 'all' | 'custom')
              }
              className="border border-slate-400 px-1.5 py-1 bg-white w-24 font-semibold"
            >
              <option value="year">العام الحالى</option>
              <option value="month">الشهر الحالى</option>
              <option value="today">اليوم</option>
              <option value="all">كل الفترات</option>
              <option value="custom">مخصص</option>
            </select>
            <input
              ref={fromDateRef}
              type="date"
              value={periodPreset === 'all' ? '' : fromDate}
              onChange={(e) => {
                setPeriodPreset('custom');
                setFromDate(e.target.value || '2000-01-01');
              }}
              className="flex-1 min-w-0 border border-slate-400 px-1.5 py-1 bg-white font-mono-num"
            />
            <button
              type="button"
              onClick={() => fromDateRef.current?.showPicker?.()}
              className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-1.5 py-1 font-bold cursor-pointer"
            >
              ...
            </button>
          </div>

          {/* Row 1 Col 2: To Date */}
          <div className="flex items-center gap-1.5">
            <label className="font-bold text-slate-700 whitespace-nowrap">إلى التاريخ</label>
            <input
              ref={toDateRef}
              type="date"
              value={periodPreset === 'all' ? '' : toDate}
              onChange={(e) => {
                setPeriodPreset('custom');
                setToDate(e.target.value || '2099-12-31');
              }}
              className="flex-1 min-w-0 border border-slate-400 px-1.5 py-1 bg-white font-mono-num"
            />
            <button
              type="button"
              onClick={() => toDateRef.current?.showPicker?.()}
              className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-1.5 py-1 font-bold cursor-pointer"
            >
              ...
            </button>
          </div>

          {/* Row 1 Col 3: Warehouse */}
          <div className="flex items-center gap-1">
            <label className="font-bold text-slate-700 w-14 shrink-0">المخزن</label>
            <select
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="flex-1 min-w-0 border border-slate-400 px-1.5 py-1 bg-white"
            >
              <option value=""></option>
              {db.warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setWarehouseFilter('')}
              className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5 text-slate-600" />
            </button>
          </div>

          {/* Row 1 Col 4: Account */}
          <div className="flex items-center gap-1">
            <label className="font-bold text-slate-700 whitespace-nowrap">الحساب</label>
            <input
              type="text"
              value={accountQuery}
              onFocus={() => setShowAccountLookup(true)}
              onChange={(e) => {
                setAccountQuery(e.target.value);
                if (!e.target.value) setAccountIdFilter('');
                setShowAccountLookup(true);
              }}
              className="flex-1 min-w-0 border border-slate-400 px-1.5 py-1 bg-white"
            />
            <button
              type="button"
              onClick={() => setShowAccountLookup((v) => !v)}
              className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-1.5 py-1 font-bold cursor-pointer"
            >
              ...
            </button>
            {selectedAccObj ? (
              <button
                type="button"
                onClick={() => {
                  setAccountIdFilter('');
                  setAccountQuery('');
                }}
                title="مسح الحساب"
                className="bg-slate-200 border border-slate-300 px-1.5 py-1 font-mono-num font-bold flex items-center gap-0.5 cursor-pointer"
              >
                <span>{selectedAccObj.accountNumber}</span>
                <X className="w-3 h-3" />
              </button>
            ) : (
              <span className="bg-slate-200 border border-slate-300 w-6 h-6 inline-block shrink-0" />
            )}
          </div>

          {/* Row 2 Col 1: نوع الفاتورة (الكل | نقدى | آجل) */}
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-700 whitespace-nowrap">نوع الفاتورة</span>
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="radio"
                name={`pay-filter-${tabId}`}
                checked={paymentFilter === 'all'}
                onChange={() => setPaymentFilter('all')}
              />
              <span>الكل</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="radio"
                name={`pay-filter-${tabId}`}
                checked={paymentFilter === 'cash'}
                onChange={() => setPaymentFilter('cash')}
              />
              <span>نقدى</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="radio"
                name={`pay-filter-${tabId}`}
                checked={paymentFilter === 'credit'}
                onChange={() => setPaymentFilter('credit')}
              />
              <span>آجل</span>
            </label>
          </div>

          {/* Row 2 Col 2: Safe */}
          <div className="flex items-center gap-1">
            <label className="font-bold text-slate-700 w-14 shrink-0">الخزينة</label>
            <select
              value={safeFilter}
              onChange={(e) => setSafeFilter(e.target.value)}
              className="flex-1 min-w-0 border border-slate-400 px-1.5 py-1 bg-white"
            >
              <option value=""></option>
              {db.safes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setSafeFilter('')}
              className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5 text-slate-600" />
            </button>
          </div>

          {/* Row 2 Col 3: Sales Rep */}
          <div className="flex items-center gap-1">
            <label className="font-bold text-slate-700 whitespace-nowrap">مندوب البيع</label>
            <select
              value={salesRepFilter}
              onChange={(e) => setSalesRepFilter(e.target.value)}
              className="flex-1 min-w-0 border border-slate-400 px-1.5 py-1 bg-white"
            >
              <option value=""></option>
              {salesReps.map((rep) => (
                <option key={rep.id} value={rep.id}>
                  {rep.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setSalesRepFilter('')}
              className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5 text-slate-600" />
            </button>
          </div>

          {/* Row 2 Col 4: Doc#/Ref */}
          <div className="flex items-center gap-1">
            <label className="font-bold text-slate-700 whitespace-nowrap">رقم الحركة/المرجع</label>
            <input
              type="text"
              value={docNumFilter}
              onChange={(e) => setDocNumFilter(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runSearch(viewMode)}
              className="flex-1 min-w-0 border border-slate-400 px-1.5 py-1 bg-white font-mono-num"
            />
          </div>

          {/* Row 3 Col 1: User */}
          <div className="flex items-center gap-1">
            <label className="font-bold text-slate-700 w-16 shrink-0">المستخدم</label>
            <select
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              className="flex-1 min-w-0 border border-slate-400 px-1.5 py-1 bg-white"
            >
              <option value=""></option>
              {db.users.map((u) => (
                <option key={u.id} value={u.username}>
                  {u.username}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setUserFilter('')}
              className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5 text-slate-600" />
            </button>
          </div>

          {/* Row 3 Col 2: Notes */}
          <div className="flex items-center gap-1.5">
            <label className="font-bold text-slate-700 w-14 shrink-0">ملاحظات</label>
            <input
              type="text"
              value={notesFilter}
              onChange={(e) => setNotesFilter(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runSearch(viewMode)}
              className="flex-1 min-w-0 border border-slate-400 px-1.5 py-1 bg-white"
            />
          </div>

          {/* Row 3 Col 3: Category (active when Treasury mode) */}
          {isTreasuryMode && (
            <div className="flex items-center gap-1">
              <label className="font-bold text-slate-700 whitespace-nowrap">اسم البند</label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="flex-1 min-w-0 border border-slate-400 px-1.5 py-1 bg-white"
              >
                <option value=""></option>
                {allCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Left: Two Search Buttons matching Screenshots 2_0227062d.jpg .. 5_50fb7ce5.jpg */}
        <div className="lg:col-span-3 flex items-center justify-end gap-2 self-end">
          <button
            type="button"
            onClick={() => runSearch('invoices')}
            className={`flex-1 border px-3 py-2.5 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
              hasSearched && viewMode === 'invoices'
                ? 'bg-emerald-50 border-[#12A154] text-slate-950'
                : 'bg-[#F3F4F6] hover:bg-slate-200 border-slate-300'
            }`}
          >
            <Search className="w-4 h-4 text-slate-700" />
            <span>عرض الفواتير</span>
          </button>
          <button
            type="button"
            disabled={isTreasuryMode}
            onClick={() => runSearch('items')}
            className={`flex-1 border px-3 py-2.5 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 ${
              hasSearched && viewMode === 'items'
                ? 'bg-emerald-50 border-[#12A154] text-slate-950'
                : 'bg-[#F3F4F6] hover:bg-slate-200 border-slate-300'
            }`}
          >
            <Search className="w-4 h-4 text-slate-700" />
            <span>عرض الأصناف</span>
          </button>
        </div>

        {showAccountLookup && (
          <div className="absolute left-0 top-10 z-40 w-full max-w-md border-4 border-[#12A154] bg-white shadow-2xl">
            <div className="max-h-52 overflow-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-100 border-b border-slate-300 font-bold sticky top-0">
                  <tr>
                    <th className="p-1.5 text-center w-14">رقم</th>
                    <th className="p-1.5 text-right">اسم الحساب</th>
                  </tr>
                </thead>
                <tbody>
                  {lookupAccounts.map((acc) => (
                    <tr
                      key={acc.id}
                      onClick={() => {
                        setAccountIdFilter(acc.id);
                        setAccountQuery(acc.name);
                        setShowAccountLookup(false);
                      }}
                      className={`cursor-pointer border-b border-slate-200 ${
                        acc.id === accountIdFilter
                          ? 'bg-[#12A154] text-white font-semibold'
                          : 'hover:bg-emerald-50'
                      }`}
                    >
                      <td className="p-1.5 text-center font-mono-num">{acc.accountNumber}</td>
                      <td className="p-1.5 text-right font-semibold">{acc.name}</td>
                    </tr>
                  ))}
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
      </div>

      {/* Main Split Content: Stacked Grids (Right) + Left Sidebar Actions */}
      <div className="flex-1 flex flex-col lg:flex-row gap-3 overflow-hidden">
        <div className="flex-1 flex flex-col overflow-hidden gap-2">
          {/* Primary / Single Grid */}
          <div className="flex-1 overflow-auto border border-slate-300 bg-white">
            {isTreasuryMode ? (
              <table className="w-full text-xs border-collapse whitespace-nowrap">
                <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                  <tr>
                    <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                    <th className="p-2 border-l border-slate-200 text-center">رقم الحركة</th>
                    <th className="p-2 border-l border-slate-200 text-center">المرجع</th>
                    <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                    <th className="p-2 border-l border-slate-200 text-center">الوقت</th>
                    <th className="p-2 border-l border-slate-200 text-center">وارد</th>
                    <th className="p-2 border-l border-slate-200 text-center">صادر</th>
                    <th className="p-2 border-l border-slate-200 text-right">البند</th>
                    <th className="p-2 border-l border-slate-200 text-right">الحساب</th>
                    <th className="p-2 border-l border-slate-200 text-right">ملاحظات</th>
                    <th className="p-2 text-center">سُجلت بواسطة</th>
                  </tr>
                </thead>
                <tbody>
                  {!hasSearched ? null : treasuryRows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="p-8 text-center text-slate-400">
                        لا توجد حركات مطابقة
                      </td>
                    </tr>
                  ) : (
                    treasuryRows.map((tr, idx) => {
                      const isSel = selectedTreasury?.id === tr.id;
                      return (
                        <tr
                          key={tr.id}
                          onClick={() => setSelectedRowId(tr.id)}
                          onDoubleClick={handleEditSelected}
                          className={`cursor-pointer border-b border-slate-200 ${
                            isSel
                              ? 'bg-[#1BB161] text-slate-950 font-semibold'
                              : idx % 2 === 0
                                ? 'bg-white hover:bg-emerald-50'
                                : 'bg-[#F7F7F7] hover:bg-emerald-50'
                          }`}
                        >
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {idx + 1}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {tr.movementNumber}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {tr.reference}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatDisplayDate(tr.date)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {tr.time}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatMoneyFixed(tr.type === 'receipt' ? tr.amount : 0)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatMoneyFixed(tr.type === 'payment' ? tr.amount : 0)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-right">{tr.category}</td>
                          <td className="p-2 border-l border-slate-200 text-right">{tr.accountName}</td>
                          <td className="p-2 border-l border-slate-200 text-right">{tr.notes}</td>
                          <td className="p-2 text-center">{tr.username}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : isStockOpMode && viewMode === 'items' ? (
              <table className="w-full text-xs border-collapse whitespace-nowrap">
                <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                  <tr>
                    <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                    <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                    <th className="p-2 border-l border-slate-200 text-center">رقم الحركة</th>
                    <th className="p-2 border-l border-slate-200 text-center">رقم الصنف</th>
                    <th className="p-2 border-l border-slate-200 text-center">كود الصنف</th>
                    <th className="p-2 border-l border-slate-200 text-right min-w-[180px]">اسم الصنف</th>
                    <th className="p-2 border-l border-slate-200 text-center">كمية وارد</th>
                    <th className="p-2 border-l border-slate-200 text-center">كمية صادر</th>
                    <th className="p-2 border-l border-slate-200 text-center">المخزن</th>
                    <th className="p-2 text-right">ملاحظات</th>
                  </tr>
                </thead>
                <tbody>
                  {!hasSearched ? null : flattenedStockItems.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="p-8 text-center text-slate-400">
                        لا توجد أصناف مطابقة
                      </td>
                    </tr>
                  ) : (
                    flattenedStockItems.map((r, idx) => {
                      const isSel = selectedItemRowKey === r.key || (!selectedItemRowKey && idx === 0);
                      return (
                        <tr
                          key={r.key}
                          onClick={() => setSelectedItemRowKey(r.key)}
                          className={`cursor-pointer border-b border-slate-200 ${
                            isSel
                              ? 'bg-[#1BB161] text-slate-950 font-semibold'
                              : idx % 2 === 0
                                ? 'bg-white hover:bg-emerald-50'
                                : 'bg-[#F7F7F7] hover:bg-emerald-50'
                          }`}
                        >
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatDisplayDate(r.op.date)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {r.op.operationNumber}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {r.codeNumber}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {r.itemCode}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-right font-semibold">
                            {r.line.itemName}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatDotOrMoney(r.inQty)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatDotOrMoney(r.outQty)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center">{r.op.fromWarehouseName}</td>
                          <td className="p-2 text-right">{r.op.notes}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : isStockOpMode ? (
              <table className="w-full text-xs border-collapse whitespace-nowrap">
                <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                  <tr>
                    <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                    <th className="p-2 border-l border-slate-200 text-center">رقم الحركة</th>
                    <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                    <th className="p-2 border-l border-slate-200 text-center">من المخزن</th>
                    <th className="p-2 border-l border-slate-200 text-center">إلى المخزن</th>
                    <th className="p-2 border-l border-slate-200 text-center">عدد الأصناف</th>
                    <th className="p-2 border-l border-slate-200 text-right">ملاحظات</th>
                    <th className="p-2 text-center">سُجلت بواسطة</th>
                  </tr>
                </thead>
                <tbody>
                  {!hasSearched ? null : stockOpRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-400">
                        لا توجد حركات مخزنية مطابقة
                      </td>
                    </tr>
                  ) : (
                    stockOpRows.map((op, idx) => {
                      const isSel = selectedStockOp?.id === op.id;
                      return (
                        <tr
                          key={op.id}
                          onClick={() => setSelectedRowId(op.id)}
                          onDoubleClick={handleEditSelected}
                          className={`cursor-pointer border-b border-slate-200 ${
                            isSel
                              ? 'bg-[#1BB161] text-slate-950 font-semibold'
                              : idx % 2 === 0
                                ? 'bg-white hover:bg-emerald-50'
                                : 'bg-[#F7F7F7] hover:bg-emerald-50'
                          }`}
                        >
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {op.operationNumber}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatDisplayDate(op.date)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center">{op.fromWarehouseName}</td>
                          <td className="p-2 border-l border-slate-200 text-center">
                            {op.toWarehouseName || ''}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {op.lines.length}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-right">{op.notes}</td>
                          <td className="p-2 text-center">{op.username}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : viewMode === 'items' ? (
              /* Flattened Items Across Invoices Grid matching Screenshot 5_50fb7ce5.jpg */
              <table className="w-full text-xs border-collapse whitespace-nowrap">
                <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                  <tr>
                    <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                    <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                    <th className="p-2 border-l border-slate-200 text-center">الوقت</th>
                    <th className="p-2 border-l border-slate-200 text-center">رقم الفاتورة</th>
                    <th className="p-2 border-l border-slate-200 text-center">المرجع</th>
                    <th className="p-2 border-l border-slate-200 text-center">رقم الصنف</th>
                    <th className="p-2 border-l border-slate-200 text-center">كود الصنف</th>
                    <th className="p-2 border-l border-slate-200 text-right min-w-[180px]">اسم الصنف</th>
                    <th className="p-2 border-l border-slate-200 text-center">الوحدة</th>
                    <th className="p-2 border-l border-slate-200 text-center">كمية وارد</th>
                    <th className="p-2 border-l border-slate-200 text-center">كمية صادر</th>
                    <th className="p-2 border-l border-slate-200 text-center">سعر البيع</th>
                    <th className="p-2 border-l border-slate-200 text-center">إجمالى السعر</th>
                    <th className="p-2 border-l border-slate-200 text-center">الخصم %</th>
                    <th className="p-2 text-center">الخصم</th>
                  </tr>
                </thead>
                <tbody>
                  {!hasSearched ? null : flattenedInvoiceItems.length === 0 ? (
                    <tr>
                      <td colSpan={15} className="p-8 text-center text-slate-400">
                        لا توجد أصناف مطابقة
                      </td>
                    </tr>
                  ) : (
                    flattenedInvoiceItems.map((r, idx) => {
                      const isSel =
                        selectedItemRowKey === r.key || (!selectedItemRowKey && idx === 0);
                      return (
                        <tr
                          key={r.key}
                          onClick={() => setSelectedItemRowKey(r.key)}
                          onDoubleClick={handleEditSelected}
                          className={`cursor-pointer border-b border-slate-200 ${
                            isSel
                              ? 'bg-[#1BB161] text-slate-950 font-semibold'
                              : idx % 2 === 0
                                ? 'bg-white hover:bg-emerald-50'
                                : 'bg-[#F7F7F7] hover:bg-emerald-50'
                          }`}
                        >
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {idx + 1}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatDisplayDate(r.invoice.date)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {getTimeFromIso(r.invoice.createdAt)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {r.invoice.invoiceNumber}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {r.invoice.reference}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {r.line.itemCodeNumber}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {r.itemCode}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-right font-semibold">
                            {r.line.itemName}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center">
                            {r.line.unitName}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatDotOrMoney(r.inQty)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatDotOrMoney(r.outQty)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatMoney(r.line.price)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold">
                            {formatMoney(r.line.total)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatDotOrMoney(r.line.discountPercent || 0)}
                          </td>
                          <td className="p-2 text-center font-mono-num">
                            {formatDotOrMoney(r.line.discountAmount || 0)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : (
              /* Master Invoices Table matching Screenshots 3_2b1fe4e1.jpg & 4_c4283fbb.jpg */
              <table className="w-full text-xs border-collapse whitespace-nowrap">
                <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                  <tr>
                    <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                    <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                    <th className="p-2 border-l border-slate-200 text-center">الوقت</th>
                    <th className="p-2 border-l border-slate-200 text-center">رقم الفاتورة</th>
                    <th className="p-2 border-l border-slate-200 text-center">المرجع</th>
                    <th className="p-2 border-l border-slate-200 text-right min-w-[150px]">الحساب</th>
                    <th className="p-2 border-l border-slate-200 text-center">كاش</th>
                    <th className="p-2 border-l border-slate-200 text-center">إجمالى السعر</th>
                    <th className="p-2 border-l border-slate-200 text-center">الخصم</th>
                    <th className="p-2 border-l border-slate-200 text-center">صافى السعر</th>
                    {canViewCostAndProfit && (
                      <>
                        <th className="p-2 border-l border-slate-200 text-center">إجمالى التكلفة</th>
                        <th className="p-2 border-l border-slate-200 text-center">الربح</th>
                      </>
                    )}
                    <th className="p-2 border-l border-slate-200 text-center">المخزن</th>
                    <th className="p-2 border-l border-slate-200 text-center">مندوب البيع</th>
                    <th className="p-2 border-l border-slate-200 text-right">ملاحظات</th>
                    <th className="p-2 text-center">سُجلت بواسطة</th>
                  </tr>
                </thead>
                <tbody>
                  {!hasSearched ? null : invoiceRows.length === 0 ? (
                    <tr>
                      <td colSpan={canViewCostAndProfit ? 16 : 14} className="p-8 text-center text-slate-400">
                        لا توجد فواتير مطابقة
                      </td>
                    </tr>
                  ) : (
                    invoiceRows.map((inv, idx) => {
                      const isSel = selectedInvoice?.id === inv.id;
                      const invCost = inv.lines.reduce(
                        (s, l) => s + (l.costAtSale || 0) * l.quantity * (l.unitRatio || 1),
                        0
                      );
                      const invProfit = inv.netTotal - invCost;
                      return (
                        <tr
                          key={inv.id}
                          onClick={() => {
                            setSelectedRowId(inv.id);
                            setSelectedDetailId('');
                          }}
                          onDoubleClick={handleEditSelected}
                          className={`cursor-pointer border-b border-slate-200 ${
                            isSel
                              ? 'bg-[#1BB161] text-slate-950 font-semibold'
                              : idx % 2 === 0
                                ? 'bg-white hover:bg-emerald-50'
                                : 'bg-[#F7F7F7] hover:bg-emerald-50'
                          }`}
                        >
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {idx + 1}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatDisplayDate(inv.date)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {getTimeFromIso(inv.createdAt)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {inv.invoiceNumber}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {inv.reference}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-right font-semibold">
                            {inv.accountName}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center">
                            {inv.type === 'quote' ? 'عرض أسعار' : inv.paymentMethod === 'cash' ? 'نقدية' : 'آجل'}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatMoneyFixed(inv.subtotal)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                            {formatMoneyFixed(inv.discountAmount)}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold">
                            {formatMoneyFixed(inv.netTotal)}
                          </td>
                          {canViewCostAndProfit && (
                            <>
                              <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                                {formatMoneyFixed(invCost)}
                              </td>
                              <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                                {formatMoneyFixed(invProfit)}
                              </td>
                            </>
                          )}
                          <td className="p-2 border-l border-slate-200 text-center">{inv.warehouseName}</td>
                          <td className="p-2 border-l border-slate-200 text-center">
                            {inv.salesRepName || ''}
                          </td>
                          <td className="p-2 border-l border-slate-200 text-right">{inv.notes}</td>
                          <td className="p-2 text-center">{inv.username}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>

          {/* Middle Summary Strip matching Screenshots 3_2b1fe4e1.jpg .. 5_50fb7ce5.jpg */}
          <div className="flex flex-wrap items-center justify-end gap-3 text-xs">
            {isTreasuryMode ? (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-700">إجمالى المنصرف</span>
                  <span className="bg-[#EFEFEF] border border-slate-300 px-5 py-1 font-mono-num font-bold min-w-[95px] text-center">
                    {hasSearched ? formatMoney(totalOutAmount) : '0'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-700">إجمالى الوارد</span>
                  <span className="bg-[#EFEFEF] border border-slate-300 px-5 py-1 font-mono-num font-bold min-w-[95px] text-center">
                    {hasSearched ? formatMoney(totalInAmount) : '0'}
                  </span>
                </div>
              </>
            ) : isInvoiceMode ? (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold">
                    {docType === 'sale' ? 'إجمالى المبيعات' : docType === 'quote' ? 'إجمالى عروض الأسعار' : 'الإجمالى'}
                  </span>
                  <span className="bg-[#EFEFEF] border border-slate-300 px-4 py-1 font-mono-num font-bold min-w-[90px] text-center">
                    {hasSearched ? formatMoney(totalSalesGross) : '0'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-700">إجمالى الخصم</span>
                  <span className="bg-[#EFEFEF] border border-slate-300 px-4 py-1 font-mono-num font-bold min-w-[75px] text-center">
                    {hasSearched ? formatMoney(totalSalesDiscount) : '0'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-700">
                    {docType === 'sale' ? 'صافى المبيعات' : docType === 'quote' ? 'صافى عروض الأسعار' : 'الصافى'}
                  </span>
                  <span className="bg-[#EFEFEF] border border-slate-300 px-4 py-1 font-mono-num font-bold min-w-[90px] text-center">
                    {hasSearched ? formatMoney(totalSalesNet) : '0'}
                  </span>
                </div>
                {canViewCostAndProfit && (
                  <>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-slate-700">تكلفة المبيعات</span>
                      <span className="bg-[#EFEFEF] border border-slate-300 px-4 py-1 font-mono-num font-bold min-w-[90px] text-center">
                        {hasSearched ? formatMoney(totalSalesCost) : '0'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-slate-700">إجمالى الربح</span>
                      <span className="bg-[#EFEFEF] border border-slate-300 px-4 py-1 font-mono-num font-bold min-w-[85px] text-center">
                        {hasSearched ? formatMoney(totalSalesProfit) : '0'}
                      </span>
                    </div>
                  </>
                )}
              </>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-700">عدد الحركات</span>
                <span className="bg-[#EFEFEF] border border-slate-300 px-5 py-1 font-mono-num font-bold min-w-[80px] text-center">
                  {hasSearched ? stockOpRows.length : '0'}
                </span>
              </div>
            )}
          </div>

          {/* Bottom Line-Items Detail Grid matching Screenshots 2_0227062d.jpg, 3_2b1fe4e1.jpg, 4_c4283fbb.jpg */}
          {viewMode === 'invoices' && (isInvoiceMode || isStockOpMode) && (
            <div className="h-[175px] overflow-auto border border-slate-300 bg-white shrink-0">
              {isStockOpMode ? (
                <table className="w-full text-xs border-collapse whitespace-nowrap">
                  <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                    <tr>
                      <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                      <th className="p-2 border-l border-slate-200 text-right min-w-[180px]">اسم الصنف</th>
                      <th className="p-2 border-l border-slate-200 text-center">الرصيد الدفترى</th>
                      <th className="p-2 border-l border-slate-200 text-center">الكمية / الفعلى</th>
                      <th className="p-2 text-center">الفرق</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedStockOp?.lines.map((l, idx) => (
                      <tr key={l.itemId} className="border-b border-slate-200 hover:bg-emerald-50">
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {idx + 1}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-right font-semibold">
                          {l.itemName}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {formatMoney(l.systemQty)}
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {formatMoney(l.actualOrChangeQty)}
                        </td>
                        <td className="p-1.5 text-center font-mono-num font-bold">
                          {formatMoney(l.diffQty)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-xs border-collapse whitespace-nowrap">
                  <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                    <tr>
                      <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                      <th className="p-2 border-l border-slate-200 text-center">رقم الصنف</th>
                      <th className="p-2 border-l border-slate-200 text-center">كود الصنف</th>
                      <th className="p-2 border-l border-slate-200 text-right min-w-[180px]">اسم الصنف</th>
                      <th className="p-2 border-l border-slate-200 text-center">الوحدة</th>
                      <th className="p-2 border-l border-slate-200 text-center">الكمية</th>
                      <th className="p-2 border-l border-slate-200 text-center">سعر البيع</th>
                      <th className="p-2 border-l border-slate-200 text-center">إجمالى السعر</th>
                      {canViewCostAndProfit && (
                        <>
                          <th className="p-2 border-l border-slate-200 text-center">سعر الشراء</th>
                          <th className="p-2 border-l border-slate-200 text-center">إجمالى التكلفة</th>
                        </>
                      )}
                      <th className="p-2 border-l border-slate-200 text-center">الخصم %</th>
                      <th className="p-2 border-l border-slate-200 text-center">الخصم</th>
                      {canViewCostAndProfit && <th className="p-2 text-center">الربح</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {selectedInvoice?.lines.map((line, idx) => {
                      const master = itemsMasterMap.get(line.itemId);
                      const lineCost = (line.costAtSale || 0) * line.quantity * (line.unitRatio || 1);
                      const lineProfit = line.total - lineCost;
                      const isLineSel =
                        selectedDetailId === line.id ||
                        (!selectedDetailId && idx === selectedInvoice.lines.length - 1);
                      return (
                        <tr
                          key={line.id}
                          onClick={() => setSelectedDetailId(line.id)}
                          className={`cursor-pointer border-b border-slate-200 ${
                            isLineSel
                              ? 'bg-[#1BB161] text-slate-950 font-semibold'
                              : idx % 2 === 0
                                ? 'bg-white hover:bg-emerald-50'
                                : 'bg-[#F7F7F7] hover:bg-emerald-50'
                          }`}
                        >
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {idx + 1}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {line.itemCodeNumber}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {master?.itemCode1 || master?.barcode || ''}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-right font-semibold">
                            {line.itemName}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center">
                            {line.unitName}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {formatMoney(line.quantity)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {formatMoney(line.price)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold">
                            {formatMoney(line.total)}
                          </td>
                          {canViewCostAndProfit && (
                            <>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                                {formatMoneyFixed(line.costAtSale || 0)}
                              </td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                                {formatMoneyFixed(lineCost)}
                              </td>
                            </>
                          )}
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {formatDotOrMoney(line.discountPercent || 0)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {formatDotOrMoney(line.discountAmount || 0)}
                          </td>
                          {canViewCostAndProfit && (
                            <td className="p-1.5 text-center font-mono-num font-bold">
                              {formatMoneyFixed(lineProfit)}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>

        {/* Left Sidebar Actions matching Screenshots 2_0227062d.jpg .. 5_50fb7ce5.jpg */}
        <aside className="w-full lg:w-[195px] shrink-0 space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!selectedInvoice && !selectedTreasury && !selectedStockOp?.invoiceId}
              onClick={handleEditSelected}
              className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-4 flex flex-col items-center gap-1.5 text-xs font-bold cursor-pointer"
            >
              <FileEdit className="w-5 h-5 text-amber-500" />
              <span>تعديل</span>
            </button>
            <button
              type="button"
              disabled={
                (!selectedInvoice && !selectedTreasury && !selectedStockOp?.invoiceId) ||
                (selectedInvoice || selectedStockOp?.invoiceId
                  ? !currentUser.permissions.invoices.canDeleteInvoice
                  : false)
              }
              onClick={() => {
                if (selectedInvoice) {
                  setConfirmDelete({
                    kind: 'invoice',
                    id: selectedInvoice.id,
                    num: selectedInvoice.invoiceNumber,
                  });
                } else if (selectedStockOp?.invoiceId) {
                  setConfirmDelete({
                    kind: 'invoice',
                    id: selectedStockOp.invoiceId,
                    num: selectedStockOp.operationNumber,
                  });
                } else if (selectedTreasury) {
                  setConfirmDelete({
                    kind: 'tx',
                    id: selectedTreasury.id,
                    num: selectedTreasury.movementNumber,
                  });
                }
              }}
              className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-4 flex flex-col items-center gap-1.5 text-xs font-bold cursor-pointer"
            >
              <X className="w-5 h-5 text-rose-600" strokeWidth={3} />
              <span>حذف</span>
            </button>
          </div>

          <div className="grid grid-cols-12 gap-1.5">
            <button
              type="button"
              onClick={handleExportReport}
              title="تصدير التقرير لإكسل"
              className="col-span-4 bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-3 flex items-center justify-center cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
            </button>
            <button
              type="button"
              onClick={() => {
                showToast('جارى الطباعة', 'info');
                triggerReliablePrint({
                  title: 'تقرير الفواتير والحركات',
                  filename: `invoices-report-${new Date().toISOString().slice(0, 10)}.html`,
                  showToast,
                });
              }}
              className="col-span-8 bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-3 px-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-slate-700" />
              <span>طباعة التقرير</span>
            </button>
          </div>

          {viewMode === 'invoices' && (
            <div className="grid grid-cols-12 gap-1.5">
              <button
                type="button"
                disabled={!selectedInvoice && !selectedStockOp?.invoiceRef}
                onClick={() => {
                  const invToExport = selectedInvoice || selectedStockOp?.invoiceRef;
                  if (invToExport) exportInvoiceToExcel(invToExport, db.settings);
                }}
                title="تصدير الفاتورة لإكسل"
                className="col-span-4 bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-3 flex items-center justify-center cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
              </button>
              <button
                type="button"
                disabled={!selectedInvoice && !selectedTreasury && !selectedStockOp?.invoiceId}
                onClick={() => {
                  const inv = selectedInvoice || selectedStockOp?.invoiceRef || null;
                  if (inv) {
                    setPrintSandboxBlocked(false);
                    setPrintPreviewInvoice(inv);
                    return;
                  }
                  showToast('جارى الطباعة', 'info');
                  triggerReliablePrint({
                    title: 'طباعة الحركة',
                    filename: `voucher-${new Date().toISOString().slice(0, 10)}.html`,
                    showToast,
                  });
                }}
                className="col-span-8 bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-3 px-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-slate-700" />
                <span>{docType === 'quote' ? 'طباعة العرض' : 'طباعة الفاتورة'}</span>
              </button>
            </div>
          )}

          {viewMode === 'invoices' && selectedInvoice?.type === 'quote' && (
            <button
              type="button"
              onClick={() => {
                if (!currentUser.permissions.invoices.canSell) {
                  showToast('ليس لديك صلاحية البيع', 'error');
                  return;
                }
                openTab('invoice', 'بيع | جديد', {
                  invoiceType: 'sale',
                  prefillInvoice: {
                    accountId: selectedInvoice.accountId,
                    accountName:
                      selectedInvoice.accountName === 'عميل عرض أسعار' ? '' : selectedInvoice.accountName,
                    warehouseId: selectedInvoice.warehouseId,
                    priceListIndex: selectedInvoice.priceListIndex,
                    salesRepId: selectedInvoice.salesRepId,
                    reference: selectedInvoice.reference || `عرض #${selectedInvoice.invoiceNumber}`,
                    notes: selectedInvoice.notes,
                    discountAmount: selectedInvoice.discountAmount,
                    discountPercent: selectedInvoice.discountPercent,
                    lines: selectedInvoice.lines,
                  },
                });
                showToast('تم تحويل عرض الأسعار إلى فاتورة بيع جديدة', 'success');
              }}
              className="w-full bg-[#0D9488] hover:bg-[#0b7e74] text-white border border-[#0b7e74] py-2.5 px-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>تحويل لفاتورة بيع</span>
            </button>
          )}
        </aside>
      </div>

      {/* Print Preview Modal for Selected Invoice / Quote */}
      {printPreviewInvoice && (() => {
        const docType = invoiceTypeToPrintDocType(printPreviewInvoice.type);
        const resolvedTpl = resolvePrintTemplate(
          db.settings,
          docType,
          previewTemplateOverride || undefined
        );
        const customDocTemplates = (db.settings.customPrintTemplates || []).filter(
          (t) => t.docType === docType
        );
        const copiesCount =
          printPreviewInvoice.type === 'sale'
            ? Math.max(1, db.settings.salesPrintCopies || 1)
            : 1;
        return (
          <div className="sahl-print-modal-root fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="sahl-print-modal-card bg-white w-full max-w-3xl border border-slate-400 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
              <div className="no-print bg-[#12A154] text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm">
                    {printPreviewInvoice.type === 'quote' ? 'معاينة طباعة عرض الأسعار' : 'معاينة طباعة الفاتورة'}
                  </span>
                  {copiesCount > 1 && (
                    <span className="bg-white/20 px-2 py-0.5 text-[11px] font-bold">
                      عدد النسخ: {copiesCount}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold">النموذج:</label>
                  <select
                    value={previewTemplateOverride || db.settings.selectedPrintTemplates?.[docType] || 'Basic'}
                    onChange={(e) => setPreviewTemplateOverride(e.target.value)}
                    className="bg-white text-slate-900 border border-slate-300 px-2 py-0.5 text-xs font-bold"
                  >
                    {BUILTIN_PRINT_TEMPLATES.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                    {customDocTemplates.map((ct) => (
                      <option key={ct.id} value={ct.id}>
                        {ct.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setPrintPreviewInvoice(null);
                      setPreviewTemplateOverride('');
                      setPrintSandboxBlocked(false);
                    }}
                    className="cursor-pointer font-bold mr-2"
                  >
                    ✕
                  </button>
                </div>
              </div>
              {printSandboxBlocked && (
                <div className="no-print bg-amber-50 border-b border-amber-300 text-amber-900 px-4 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                  <span>
                    إطار المعاينة يمنع نافذة الطباعة المباشرة هنا — اضغط «فتح صفحة الطباعة» للانتقال إلى صفحة الطباعة مباشرة.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      openPrintPageInNewTab(printSheetRef.current, {
                        title: `${getInvoiceTypeLabel(printPreviewInvoice.type)} #${printPreviewInvoice.invoiceNumber}`,
                        copies: copiesCount,
                      });
                    }}
                    className="bg-amber-600 hover:bg-amber-700 text-white px-3 py-1 text-xs font-bold cursor-pointer"
                  >
                    فتح صفحة الطباعة
                  </button>
                </div>
              )}
              <div className="sahl-print-modal-body p-5 bg-[#E5E7EB] overflow-y-auto flex justify-center">
                <div ref={printSheetRef} className="w-full flex flex-col items-center">
                  <div className="sahl-print-copy-item w-full flex justify-center">
                    <PrintDocumentRenderer
                      settings={db.settings}
                      template={resolvedTpl}
                      invoice={printPreviewInvoice}
                    />
                  </div>
                  {copiesCount > 1 && (
                    <div className="sahl-print-copies-extra w-full">
                      {Array.from({ length: copiesCount - 1 }).map((_, copyIdx) => (
                        <div key={copyIdx} className="sahl-print-copy-item w-full flex flex-col items-center">
                          <div className="sahl-print-page-break w-full" />
                          <PrintDocumentRenderer
                            settings={db.settings}
                            template={resolvedTpl}
                            invoice={printPreviewInvoice}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="no-print bg-slate-100 border-t border-slate-300 px-4 py-2.5 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => exportInvoiceToExcel(printPreviewInvoice, db.settings)}
                  className="bg-white border border-slate-300 px-3 py-1.5 text-xs font-bold cursor-pointer"
                >
                  تصدير Excel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openPrintPageInNewTab(printSheetRef.current, {
                      title: `${getInvoiceTypeLabel(printPreviewInvoice.type)} #${printPreviewInvoice.invoiceNumber}`,
                      copies: copiesCount,
                    });
                  }}
                  className="bg-white hover:bg-slate-50 border border-slate-300 px-3 py-1.5 text-xs font-bold cursor-pointer"
                >
                  صفحة الطباعة
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerReliablePrint({
                      element: printSheetRef.current,
                      title: `${getInvoiceTypeLabel(printPreviewInvoice.type)} #${printPreviewInvoice.invoiceNumber}`,
                      copies: copiesCount,
                      showToast,
                      openNewTabOnBlock: true,
                      onBlocked: () => setPrintSandboxBlocked(true),
                    })
                  }
                  className="bg-[#12A154] hover:bg-[#0e8a47] text-white px-5 py-1.5 text-xs font-bold cursor-pointer"
                >
                  طباعة
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPrintPreviewInvoice(null);
                    setPreviewTemplateOverride('');
                    setPrintSandboxBlocked(false);
                  }}
                  className="bg-white border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Coral Confirm Delete Modal matching Screenshot 7_d6b704e9.jpg */}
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
                      setSelectedRowId('');
                      setSelectedItemRowKey('');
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
