import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  Check,
  Printer,
  FileSpreadsheet,
  Plus,
  X,
  Tag,
  Hand,
  Power,
  Download,
  HelpCircle,
  Edit3,
  Trash2,
  Sliders,
  RotateCcw,
  Barcode,
  Pin,
  ShoppingBag,
  Columns3,
  Copy,
  Scissors,
  ClipboardPaste,
  CheckSquare,
  MapPin,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import { SahlLogo } from './SahlLogo';
import { ItemFormModal } from './ItemFormModal';
import { AccountFormModal } from './AccountsScreen';
import { TreasuryVoucherScreen } from './TreasuryVoucherScreen';
import { NumericInput } from './NumericInput';
import type { Account, Invoice, InvoiceLine, InvoiceType, Item, ItemUnit } from '../types/sahl';
import {
  exportInvoiceToExcel,
  formatDisplayDate,
  formatItemLocation,
  formatMoney,
  formatMoneyFixed,
  getInvoiceBadgeColor,
  getInvoiceTypeLabel,
  matchesItemLocation,
} from '../utils/formatters';
import {
  calculateSafeCommission,
  getVisibleSafes,
  getVisibleWarehouses,
} from '../utils/sahlHelpers';
import { PrintDocumentRenderer } from './PrintDocumentRenderer';
import {
  BUILTIN_PRINT_TEMPLATES,
  invoiceTypeToPrintDocType,
  resolvePrintTemplate,
} from '../utils/printTemplates';
import { openPrintPageInNewTab, triggerReliablePrint } from '../utils/printHelper';

interface Props {
  tabId: string;
  initialType: InvoiceType;
  initialInvoiceId?: string;
  initialDraft?: Partial<Invoice>;
}

type InvoiceColumnKey =
  | 'itemCodeNumber'
  | 'itemCode1'
  | 'itemCode2'
  | 'barcode'
  | 'itemName'
  | 'locationStand'
  | 'locationShelf'
  | 'unitName'
  | 'quantity'
  | 'unitRatio'
  | 'availableQty'
  | 'deliveredQty'
  | 'price'
  | 'grossTotal'
  | 'expiryDate'
  | 'discountPercent'
  | 'discountAmount'
  | 'distributedDiscount'
  | 'netTotalCol'
  | 'taxPercent'
  | 'taxAmount'
  | 'serials'
  | 'category'
  | 'finalTotal'
  | 'salePrice'
  | 'specs';

const INVOICE_COLUMNS_DEF: ReadonlyArray<{
  key: InvoiceColumnKey;
  label: string;
  align: 'left' | 'center' | 'right';
  isNumeric?: boolean;
}> = [
  { key: 'locationStand', label: 'الاستاند', align: 'center' },
  { key: 'locationShelf', label: 'الرف', align: 'center' },
  { key: 'itemCodeNumber', label: 'رقم الصنف', align: 'center' },
  { key: 'itemCode1', label: 'كود الصنف 1', align: 'center' },
  { key: 'itemCode2', label: 'كود الصنف 2', align: 'center' },
  { key: 'barcode', label: 'باركود', align: 'center' },
  { key: 'itemName', label: 'اسم الصنف', align: 'right' },
  { key: 'unitName', label: 'وحدة', align: 'center' },
  { key: 'quantity', label: 'الكمية', align: 'center', isNumeric: true },
  { key: 'unitRatio', label: 'محتويات الوحدة', align: 'center', isNumeric: true },
  { key: 'availableQty', label: 'المتاح', align: 'center', isNumeric: true },
  { key: 'deliveredQty', label: 'تم التسليم', align: 'center', isNumeric: true },
  { key: 'price', label: 'السعر', align: 'center', isNumeric: true },
  { key: 'grossTotal', label: 'الإجمالى', align: 'center', isNumeric: true },
  { key: 'expiryDate', label: 'تاريخ الصلاحية', align: 'center' },
  { key: 'discountPercent', label: '% الخصم', align: 'center', isNumeric: true },
  { key: 'discountAmount', label: 'الخصم', align: 'center', isNumeric: true },
  { key: 'distributedDiscount', label: 'توزيع الخصم', align: 'center', isNumeric: true },
  { key: 'netTotalCol', label: 'الصافى', align: 'center', isNumeric: true },
  { key: 'taxPercent', label: 'نسبة الضريبة', align: 'center', isNumeric: true },
  { key: 'taxAmount', label: 'ض. القيمة المضافة', align: 'center', isNumeric: true },
  { key: 'serials', label: 'سيريال', align: 'center' },
  { key: 'category', label: 'التصنيف', align: 'center' },
  { key: 'finalTotal', label: 'النهائى', align: 'center', isNumeric: true },
  { key: 'salePrice', label: 'سعر البيع', align: 'center', isNumeric: true },
  { key: 'specs', label: 'مواصفات الصنف', align: 'right' },
];

const ALL_INVOICE_COLUMN_KEYS: InvoiceColumnKey[] = INVOICE_COLUMNS_DEF.map((c) => c.key);

let sharedLineClipboard: InvoiceLine[] = [];

export function InvoiceScreen({ tabId, initialType, initialInvoiceId, initialDraft }: Props) {
  const {
    db,
    currentUser,
    closeTab,
    updateTabTitle,
    saveInvoice,
    updateInvoiceTender,
    deleteInvoice,
    saveAccount,
    openTab,
    showToast,
  } = useSahl();

  const perms = currentUser?.permissions;
  const today = new Date().toISOString().slice(0, 10);

  const [pinnedWarehouseId, setPinnedWarehouseId] = useState<string>(
    () => localStorage.getItem('sahl_pinned_warehouse') || ''
  );
  const [pinnedSafeId, setPinnedSafeId] = useState<string>(
    () => localStorage.getItem('sahl_pinned_safe') || ''
  );

  const visibleWarehouses = useMemo(
    () => (db ? getVisibleWarehouses(db, currentUser) : []),
    [db, currentUser]
  );
  const visibleSafes = useMemo(
    () => (db ? getVisibleSafes(db, currentUser) : []),
    [db, currentUser]
  );

  const defaultWhId =
    pinnedWarehouseId && visibleWarehouses.some((w) => w.id === pinnedWarehouseId)
      ? pinnedWarehouseId
      : visibleWarehouses[0]?.id || db?.warehouses[0]?.id || 'wh-1';

  const defaultSafeId =
    pinnedSafeId && visibleSafes.some((s) => s.id === pinnedSafeId)
      ? pinnedSafeId
      : visibleSafes[0]?.id || db?.safes[0]?.id || 'safe-1';

  const [editingId, setEditingId] = useState<string | undefined>(initialInvoiceId);
  const [invoiceNumber, setInvoiceNumber] = useState<number>(0);
  const [invoiceDate, setInvoiceDate] = useState<string>(today);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'credit'>('cash');
  const [accountId, setAccountId] = useState<string | null>(null);
  const [accountSearch, setAccountSearch] = useState<string>('');
  const [showAccountLookup, setShowAccountLookup] = useState(false);
  const [accountLookupIndex, setAccountLookupIndex] = useState<number>(0);

  const defaultToWhId =
    db?.warehouses.find((w) => w.id !== defaultWhId)?.id || db?.warehouses[0]?.id || 'wh-2';

  const [warehouseId, setWarehouseId] = useState<string>(defaultWhId);
  const [toWarehouseId, setToWarehouseId] = useState<string>(defaultToWhId);
  const [safeId, setSafeId] = useState<string>(defaultSafeId);
  const [priceListIndex, setPriceListIndex] = useState<0 | 1 | 2>(0);
  const [salesRepId, setSalesRepId] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [reference, setReference] = useState<string>(() => currentUser?.username || '');
  const [lines, setLines] = useState<InvoiceLine[]>([]);
  const [selectedLineId, setSelectedLineId] = useState<string>('');
  const [invoiceDiscountAmount, setInvoiceDiscountAmount] = useState<number>(0);
  const [invoiceDiscountPercent, setInvoiceDiscountPercent] = useState<number>(0);
  const [validUntil, setValidUntil] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>('');
  const [printAfterSave, setPrintAfterSave] = useState<boolean>(false);

  // Entry Bar States
  const [itemQuery, setItemQuery] = useState<string>('');
  const [showItemLookup, setShowItemLookup] = useState<boolean>(false);
  const [itemLookupIndex, setItemLookupIndex] = useState<number>(0);
  const [itemCategoryFilter, setItemCategoryFilter] = useState<string>('');
  const [selectedEntryItem, setSelectedEntryItem] = useState<Item | null>(null);
  const [selectedEntryUnit, setSelectedEntryUnit] = useState<ItemUnit | null>(null);
  const [entryQty, setEntryQty] = useState<number>(1);
  const [entryPrice, setEntryPrice] = useState<number>(0);
  const [showInquiryOverlay, setShowInquiryOverlay] = useState<boolean>(false);

  // Touch Menu
  const [showTouchMenu, setShowTouchMenu] = useState<boolean>(false);
  const [touchQuickAdd, setTouchQuickAdd] = useState<boolean>(true);

  // Sub-modals matching Sahl screenshots
  const [unitPicker, setUnitPicker] = useState<{
    item: Item;
    units: ItemUnit[];
    chosenId: string;
    directFromTouch?: boolean;
  } | null>(null);
  const [qtyModal, setQtyModal] = useState<{ lineId: string; value: number } | null>(null);
  const [priceModal, setPriceModal] = useState<{ lineId: string; value: number } | null>(null);
  const [deleteLineModal, setDeleteLineModal] = useState<string | null>(null);
  const [deleteInvoiceModal, setDeleteInvoiceModal] = useState<boolean>(false);
  const [itemOptionsModal, setItemOptionsModal] = useState<{
    lineId: string;
    itemName: string;
    discountAmount: number;
    discountPercent: number;
    serials: string[];
    serialInput: string;
    shipmentCode: string;
    deliveredQty: number;
    expiryDate: string;
    taxPercent: number;
    specs: string;
  } | null>(null);
  const [invoiceDiscountModal, setInvoiceDiscountModal] = useState<{
    amount: number;
    percent: number;
  } | null>(null);
  const [calendarModal, setCalendarModal] = useState<boolean>(false);
  const [findInvoiceModal, setFindInvoiceModal] = useState<string | null>(null);
  const [findInvoiceAllTypes, setFindInvoiceAllTypes] = useState<boolean>(false);
  const [findInvoiceHighlightIdx, setFindInvoiceHighlightIdx] = useState<number>(0);
  const [changeCalcModal, setChangeCalcModal] = useState<{
    total: number;
    paid: string;
    pendingPrintInvoice?: Invoice | null;
    targetInvoice?: Invoice | null;
  } | null>(null);
  const [pendingChangeCalc, setPendingChangeCalc] = useState<{ total: number; paid: string } | null>(null);
  const [creditPurchasePrompt, setCreditPurchasePrompt] = useState<{
    accountId: string | null;
    amount: number;
  } | null>(null);
  const [creditSalePrompt, setCreditSalePrompt] = useState<{
    accountId: string | null;
    amount: number;
  } | null>(null);
  const [pendingCreditPrompt, setPendingCreditPrompt] = useState<{
    side: 'sale' | 'purchase';
    accountId: string | null;
    amount: number;
  } | null>(null);
  const [creditVoucherModal, setCreditVoucherModal] = useState<{
    voucherType: 'receipt' | 'payment';
    accountId: string | null;
  } | null>(null);
  const [printPreviewInvoice, setPrintPreviewInvoice] = useState<Invoice | null>(null);
  const [previewTemplateOverride, setPreviewTemplateOverride] = useState<string>('');
  const [autoPrintPending, setAutoPrintPending] = useState<boolean>(false);
  const [printSandboxBlocked, setPrintSandboxBlocked] = useState<boolean>(false);
  const [newItemModal, setNewItemModal] = useState<{ open: boolean; item: Item | null; initName: string }>({
    open: false,
    item: null,
    initName: '',
  });
  const [accountFormModal, setAccountFormModal] = useState<{
    open: boolean;
    account: Account | null;
    initName: string;
  }>({
    open: false,
    account: null,
    initName: '',
  });

  const searchInputRef = useRef<HTMLInputElement>(null);
  const qtyInputRef = useRef<HTMLInputElement>(null);
  const priceInputRef = useRef<HTMLInputElement>(null);
  const printSheetRef = useRef<HTMLDivElement>(null);

  const isPurchaseSide = initialType === 'purchase' || initialType === 'purchase_return';
  const isQuote = initialType === 'quote';
  const isTransfer = initialType === 'transfer';
  const isStockCount = initialType === 'stock_count';
  const isNonFinancial = isTransfer || isStockCount;

  const columnStorageKey = `sahl_invoice_visible_cols_v3_${
    isTransfer ? 'transfer' : isStockCount ? 'stock_count' : 'financial'
  }`;

  const getDefaultVisibleColumns = (): InvoiceColumnKey[] => {
    if (isTransfer) {
      return ['locationStand', 'locationShelf', 'itemCodeNumber', 'itemName', 'unitName', 'availableQty', 'quantity'];
    }
    if (isStockCount) {
      return ['locationStand', 'locationShelf', 'itemCodeNumber', 'itemName', 'unitName', 'availableQty', 'quantity', 'price'];
    }
    const base: InvoiceColumnKey[] = [
      'locationStand',
      'locationShelf',
      'itemCodeNumber',
      'itemName',
      'unitName',
      'availableQty',
      'quantity',
      'price',
      'grossTotal',
      'discountPercent',
      'discountAmount',
    ];
    if (db?.settings.showSerialInInvoice) base.push('serials');
    return base;
  };

  const [visibleColumns, setVisibleColumns] = useState<InvoiceColumnKey[]>(() => {
    try {
      const raw = localStorage.getItem(columnStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = ALL_INVOICE_COLUMN_KEYS.filter((k) =>
            parsed.includes(k)
          );
          if (valid.length > 0) return valid;
        }
      }
    } catch {
      // ignore storage errors
    }
    return getDefaultVisibleColumns();
  });

  const [selectedLineIds, setSelectedLineIds] = useState<string[]>([]);
  const [gridContextMenu, setGridContextMenu] = useState<{
    x: number;
    y: number;
    showColumnsSubmenu: boolean;
  } | null>(null);
  const [columnsPopoverOpen, setColumnsPopoverOpen] = useState<boolean>(false);

  const toggleColumnVisibility = (key: InvoiceColumnKey) => {
    setVisibleColumns((prev) => {
      const exists = prev.includes(key);
      if (exists && prev.length <= 1) {
        showToast('يجب الإبقاء على عمود واحد ظاهر على الأقل', 'info');
        return prev;
      }
      const nextSet = new Set(prev);
      if (exists) nextSet.delete(key);
      else nextSet.add(key);
      const nextOrdered = ALL_INVOICE_COLUMN_KEYS.filter((k) => nextSet.has(k));
      try {
        localStorage.setItem(columnStorageKey, JSON.stringify(nextOrdered));
      } catch {
        // ignore storage errors
      }
      return nextOrdered;
    });
  };

  const resetDefaultColumns = () => {
    const def = getDefaultVisibleColumns();
    setVisibleColumns(def);
    try {
      localStorage.setItem(columnStorageKey, JSON.stringify(def));
    } catch {
      // ignore
    }
  };

  const showAllColumns = () => {
    const all = [...ALL_INVOICE_COLUMN_KEYS];
    setVisibleColumns(all);
    try {
      localStorage.setItem(columnStorageKey, JSON.stringify(all));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!gridContextMenu && !columnsPopoverOpen) return;
    const handleClose = () => {
      setGridContextMenu(null);
      setColumnsPopoverOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('click', handleClose);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('click', handleClose);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [gridContextMenu, columnsPopoverOpen]);

  const sameTypeInvoices = useMemo(() => {
    if (!db) return [];
    return db.invoices
      .filter((i) => i.type === initialType)
      .sort((a, b) => a.invoiceNumber - b.invoiceNumber);
  }, [db, initialType]);

  // Load invoice into form
  const loadInvoice = (inv: Invoice) => {
    setEditingId(inv.id);
    setInvoiceNumber(inv.invoiceNumber);
    setInvoiceDate(inv.date);
    setPaymentMethod(inv.paymentMethod);
    setAccountId(inv.accountId);
    setAccountSearch(inv.accountName);
    setWarehouseId(inv.warehouseId);
    setToWarehouseId(
      inv.toWarehouseId ||
        db?.warehouses.find((w) => w.id !== inv.warehouseId)?.id ||
        db?.warehouses[0]?.id ||
        'wh-2'
    );
    setSafeId(inv.safeId);
    setPriceListIndex(inv.priceListIndex);
    setSalesRepId(inv.salesRepId || '');
    setNotes(inv.notes);
    setReference(inv.reference);
    setLines(structuredClone(inv.lines));
    setSelectedLineId(inv.lines[0]?.id || '');
    setSelectedLineIds(inv.lines[0]?.id ? [inv.lines[0].id] : []);
    setInvoiceDiscountAmount(inv.discountAmount);
    setInvoiceDiscountPercent(inv.discountPercent);
    setValidUntil(inv.validUntil || '');
    setDueDate(inv.dueDate || '');
    updateTabTitle(tabId, `${getInvoiceTypeLabel(initialType)} | ${inv.invoiceNumber}`, {
      invoiceId: inv.id,
    });
  };

  const resetToNew = (justSavedInvoiceNumber?: number, deletedInvoiceId?: string) => {
    if (!db) return;
    const maxFromDb = sameTypeInvoices
      .filter((i) => i.id !== deletedInvoiceId)
      .reduce(
        (m, i) => Math.max(m, i.invoiceNumber),
        initialType === 'sale' ? 3200 : 0
      );
    const nextNum = Math.max(maxFromDb, justSavedInvoiceNumber || 0) + 1;
    setEditingId(undefined);
    setInvoiceNumber(nextNum);
    setInvoiceDate(today);
    setPaymentMethod('cash');
    setAccountId(null);
    setAccountSearch('');
    const nextFromWh =
      pinnedWarehouseId && visibleWarehouses.some((w) => w.id === pinnedWarehouseId)
        ? pinnedWarehouseId
        : visibleWarehouses.some((w) => w.id === warehouseId)
          ? warehouseId
          : visibleWarehouses[0]?.id || db.warehouses[0]?.id || 'wh-1';
    setWarehouseId(nextFromWh);
    setToWarehouseId(
      db.warehouses.find((w) => w.id !== nextFromWh)?.id || db.warehouses[0]?.id || 'wh-2'
    );
    if (pinnedSafeId && visibleSafes.some((s) => s.id === pinnedSafeId)) {
      setSafeId(pinnedSafeId);
    } else if (!visibleSafes.some((s) => s.id === safeId)) {
      setSafeId(visibleSafes[0]?.id || db.safes[0]?.id || 'safe-1');
    }
    setNotes('');
    setReference(currentUser?.username || '');
    setLines([]);
    setSelectedLineId('');
    setSelectedLineIds([]);
    setInvoiceDiscountAmount(0);
    setInvoiceDiscountPercent(0);
    setValidUntil('');
    setDueDate('');
    setSelectedEntryItem(null);
    setSelectedEntryUnit(null);
    setItemQuery('');
    setEntryQty(1);
    setEntryPrice(0);
    updateTabTitle(tabId, `${getInvoiceTypeLabel(initialType)} | جديد`, { invoiceId: undefined });
  };

  // Initial mount load
  useEffect(() => {
    if (!db) return;
    if (initialInvoiceId) {
      const found = db.invoices.find((i) => i.id === initialInvoiceId);
      if (found) {
        loadInvoice(found);
        return;
      }
    }
    const nextNum =
      db.invoices
        .filter((i) => i.type === initialType)
        .reduce((m, i) => Math.max(m, i.invoiceNumber), initialType === 'sale' ? 3200 : 0) + 1;
    setInvoiceNumber(nextNum);

    if (initialDraft) {
      const whId = initialDraft.warehouseId || defaultWhId;
      setWarehouseId(whId);
      if (initialDraft.accountId !== undefined) setAccountId(initialDraft.accountId || null);
      if (initialDraft.accountName) setAccountSearch(initialDraft.accountName);
      if (initialDraft.priceListIndex !== undefined) setPriceListIndex(initialDraft.priceListIndex);
      if (initialDraft.salesRepId) setSalesRepId(initialDraft.salesRepId);
      setReference(initialDraft.reference || currentUser?.username || '');
      if (initialDraft.notes) setNotes(initialDraft.notes);
      if (initialDraft.discountAmount !== undefined) setInvoiceDiscountAmount(initialDraft.discountAmount);
      if (initialDraft.discountPercent !== undefined) setInvoiceDiscountPercent(initialDraft.discountPercent);
      if (initialDraft.lines && initialDraft.lines.length > 0) {
        const clonedLines = initialDraft.lines.map((l, idx) => {
          const master = db.items.find((it) => it.id === l.itemId);
          return {
            ...l,
            id: `ln-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
            availableQty: master ? (master.stockByWarehouse[whId] ?? 0) : l.availableQty,
            serials: [...(l.serials || [])],
          };
        });
        setLines(clonedLines);
        setSelectedLineId(clonedLines[0]?.id || '');
      }
    }
  }, [initialInvoiceId, initialType]);

  const subtotal = useMemo(() => lines.reduce((s, l) => s + l.total, 0), [lines]);

  const itemById = useMemo(() => {
    const map = new Map<string, Item>();
    if (db) {
      for (const itm of db.items) map.set(itm.id, itm);
    }
    return map;
  }, [db]);

  const lineMetricsById = useMemo(() => {
    const map = new Map<
      string,
      {
        grossTotal: number;
        distributedDiscount: number;
        netAfterAllDiscounts: number;
        taxPercent: number;
        taxAmount: number;
        finalTotal: number;
        salePrice: number;
        deliveredQty: number;
        specs: string;
      }
    >();
    for (const l of lines) {
      const itm = itemById.get(l.itemId);
      const grossTotal = Number((l.quantity * l.price).toFixed(2));
      const distributedDiscount =
        !isNonFinancial && subtotal > 0 && invoiceDiscountAmount > 0
          ? Number(((l.total / subtotal) * invoiceDiscountAmount).toFixed(2))
          : 0;
      const netAfterAllDiscounts = Number(Math.max(0, l.total - distributedDiscount).toFixed(2));
      const taxPercent = Math.max(0, Number(l.taxPercent || 0));
      const taxAmount =
        !isNonFinancial && taxPercent > 0
          ? Number(((netAfterAllDiscounts * taxPercent) / 100).toFixed(2))
          : Number(l.taxAmount || 0);
      const finalTotal = Number((netAfterAllDiscounts + taxAmount).toFixed(2));
      const matchedUnit = itm?.units.find((u) => u.name === l.unitName);
      const salePrice = matchedUnit
        ? matchedUnit.salePrice
        : itm
          ? Number((itm.salePrice * (l.unitRatio || 1)).toFixed(2))
          : l.price;
      const deliveredQty = l.deliveredQty !== undefined ? l.deliveredQty : l.quantity;
      const specs =
        (l.specs && l.specs.trim()) ||
        [itm?.brand, itm?.manufacturer, itm?.extraCat4].filter(Boolean).join(' - ') ||
        '';
      map.set(l.id, {
        grossTotal,
        distributedDiscount,
        netAfterAllDiscounts,
        taxPercent,
        taxAmount,
        finalTotal,
        salePrice,
        deliveredQty,
        specs,
      });
    }
    return map;
  }, [lines, itemById, isNonFinancial, subtotal, invoiceDiscountAmount]);

  const totalTaxAmount = useMemo(() => {
    if (isNonFinancial) return 0;
    let sum = 0;
    for (const m of lineMetricsById.values()) sum += m.taxAmount;
    return Number(sum.toFixed(2));
  }, [lineMetricsById, isNonFinancial]);

  const netTotal = useMemo(
    () => Math.max(0, Number((subtotal - invoiceDiscountAmount + totalTaxAmount).toFixed(2))),
    [subtotal, invoiceDiscountAmount, totalTaxAmount]
  );

  const getPriceForItem = (item: Item, unit?: ItemUnit | null): number => {
    if (!db) return item.salePrice;
    if (isPurchaseSide || isStockCount) {
      return Number(((item.lastPurchasePrice || item.avgPurchasePrice || 0) * (unit?.ratioToBase || 1)).toFixed(2));
    }
    // Check previous customer price setting
    if (db.settings.usePreviousCustomerPrice && accountId) {
      const prevInv = [...db.invoices]
        .reverse()
        .find((inv) => inv.type === 'sale' && inv.accountId === accountId && inv.lines.some((l) => l.itemId === item.id));
      const prevLine = prevInv?.lines.find((l) => l.itemId === item.id);
      if (prevLine) return prevLine.price;
    }
    if (unit && unit.ratioToBase !== 1) return unit.salePrice;
    if (priceListIndex === 1 && item.salePrice2) return item.salePrice2;
    if (priceListIndex === 2 && item.salePrice3) return item.salePrice3;
    return unit?.salePrice ?? item.salePrice;
  };

  const addItemLine = (item: Item, unit: ItemUnit, qty: number, price: number) => {
    const defaultDiscPct =
      !isPurchaseSide && !isNonFinancial ? Math.max(0, Number(item.discountPercent) || 0) : 0;
    const gross = qty * price;
    const defaultDiscAmt =
      defaultDiscPct > 0 ? Number(((gross * defaultDiscPct) / 100).toFixed(2)) : 0;
    const lineTotal = Number(Math.max(0, gross - defaultDiscAmt).toFixed(2));
    const available = item.stockByWarehouse[warehouseId] ?? 0;

    // Merge if same item + unit + price exists
    const existingIdx = lines.findIndex(
      (l) => l.itemId === item.id && l.unitName === unit.name && l.price === price
    );
    let targetId = '';
    if (existingIdx >= 0 && !db?.settings.autoShowItemDetailsAfterAdd) {
      const updated = [...lines];
      const ex = updated[existingIdx];
      const nextQty = ex.quantity + qty;
      const nextGross = nextQty * ex.price;
      const disc =
        ex.discountPercent > 0 ? (nextGross * ex.discountPercent) / 100 : ex.discountAmount;
      const nextTotal = Number(Math.max(0, nextGross - disc).toFixed(2));
      const nextTaxPct = Math.max(0, Number(ex.taxPercent || 0));
      const nextTaxAmt = nextTaxPct > 0 ? Number(((nextTotal * nextTaxPct) / 100).toFixed(2)) : 0;
      const syncDelivered = ex.deliveredQty === undefined || ex.deliveredQty === ex.quantity;
      updated[existingIdx] = {
        ...ex,
        quantity: nextQty,
        deliveredQty: syncDelivered ? nextQty : ex.deliveredQty,
        discountAmount: Number(disc.toFixed(2)),
        total: nextTotal,
        taxAmount: nextTaxAmt,
      };
      setLines(updated);
      targetId = ex.id;
    } else {
        const newLine: InvoiceLine = {
        id: `ln-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        itemId: item.id,
        itemCodeNumber: item.codeNumber,
        itemName: item.name,
        unitName: unit.name,
        unitRatio: unit.ratioToBase,
        availableQty: available,
        quantity: qty,
        deliveredQty: qty,
        price,
        costAtSale: item.avgPurchasePrice * unit.ratioToBase,
        discountPercent: defaultDiscPct,
        discountAmount: defaultDiscAmt,
        expiryDate: '',
        taxPercent: 0,
        taxAmount: 0,
        specs: [item.brand, item.manufacturer].filter(Boolean).join(' - '),
        total: lineTotal,
        serials: [],
        shipmentCode: '',
      };
      setLines((prev) => [...prev, newLine]);
      targetId = newLine.id;
    }
    setSelectedLineId(targetId);
    setSelectedLineIds([targetId]);

    if (db?.settings.autoShowItemDetailsAfterAdd) {
      setItemOptionsModal({
        lineId: targetId,
        itemName: item.name,
        discountAmount: defaultDiscAmt,
        discountPercent: defaultDiscPct,
        serials: [],
        serialInput: '',
        shipmentCode: '',
        deliveredQty: qty,
        expiryDate: '',
        taxPercent: 0,
        specs: [item.brand, item.manufacturer].filter(Boolean).join(' - '),
      });
    }

    setItemQuery('');
    setSelectedEntryItem(null);
    setSelectedEntryUnit(null);
    setEntryQty(1);
    setEntryPrice(0);
    setShowItemLookup(false);
    searchInputRef.current?.focus();
  };

  const applyChosenItemUnit = (item: Item, unit: ItemUnit, directFromTouch = false) => {
    const p = getPriceForItem(item, unit);
    if (directFromTouch && touchQuickAdd) {
      addItemLine(item, unit, 1, p);
    } else {
      setSelectedEntryItem(item);
      setSelectedEntryUnit(unit);
      setItemQuery(item.name);
      setEntryQty(1);
      setEntryPrice(p);
      setShowItemLookup(false);
      setTimeout(() => {
        qtyInputRef.current?.focus();
        qtyInputRef.current?.select();
      }, 0);
    }
  };

  const selectItemForEntry = (item: Item, directFromTouch = false) => {
    const units = item.units.length
      ? item.units
      : [{ id: 'base', name: item.baseUnit, ratioToBase: 1, salePrice: item.salePrice }];

    if (units.length > 1) {
      setUnitPicker({ item, units, chosenId: units[0].id, directFromTouch });
      setShowItemLookup(false);
      return;
    }

    applyChosenItemUnit(item, units[0], directFromTouch);
  };

  const handleSave = async (withPrint: boolean, startNewAfter: boolean) => {
    if (!db) return;
    if (lines.length === 0) {
      showToast('يرجى إضافة صنف واحد على الأقل للفاتورة', 'error');
      return;
    }
    if (isTransfer && (!toWarehouseId || toWarehouseId === warehouseId)) {
      showToast('يرجى اختيار مخزن محول إليه مختلف عن المخزن المصدر', 'error');
      return;
    }
    if (!isNonFinancial && !isQuote && paymentMethod === 'credit' && !accountId) {
      showToast('فى حالة الفاتورة الآجل يجب اختيار الحساب (العميل / المورد)', 'error');
      return;
    }
    if (!reference.trim()) {
      showToast('يرجى اختيار المراجع (حقل إجبارى)', 'error');
      return;
    }

    const wh = db.warehouses.find((w) => w.id === warehouseId);
    const toWh = isTransfer ? db.warehouses.find((w) => w.id === toWarehouseId) : undefined;
    const sf = db.safes.find((s) => s.id === safeId);
    const acc = !isNonFinancial && accountId ? db.accounts.find((a) => a.id === accountId) : null;
    const rep = !isNonFinancial && salesRepId ? db.accounts.find((a) => a.id === salesRepId) : null;

    const existingEditingInv = editingId ? db.invoices.find((inv) => inv.id === editingId) : undefined;
    const preservedTendered =
      !isNonFinancial && !isQuote && paymentMethod === 'cash'
        ? existingEditingInv?.tenderedAmount
        : undefined;
    const preservedChange =
      preservedTendered !== undefined
        ? Number((preservedTendered - netTotal).toFixed(2))
        : undefined;

    const payload: Invoice = {
      id: editingId || '',
      invoiceNumber,
      type: initialType,
      date: invoiceDate,
      createdAt: new Date().toISOString(),
      accountId: isNonFinancial ? null : accountId,
      accountName: isTransfer
        ? `${wh?.name || 'المخزن'} ← ${toWh?.name || ''}`
        : isStockCount
          ? wh?.name || 'المخزن'
          : isQuote
            ? acc?.name || accountSearch || 'عميل عرض أسعار'
            : acc?.name || accountSearch || (paymentMethod === 'cash' ? (isPurchaseSide ? 'مورد نقدى' : 'عميل نقدى') : ''),
      paymentMethod: isNonFinancial || isQuote ? 'cash' : paymentMethod,
      warehouseId,
      warehouseName: wh?.name || 'المخزن',
      toWarehouseId: isTransfer ? toWarehouseId : undefined,
      toWarehouseName: isTransfer ? toWh?.name || '' : undefined,
      safeId,
      safeName: sf?.name || 'الخزينة العامة',
      priceListIndex,
      salesRepId: isNonFinancial ? null : salesRepId || null,
      salesRepName: rep?.name || '',
      reference,
      notes,
      lines,
      subtotal: isNonFinancial ? 0 : subtotal,
      discountAmount: isNonFinancial ? 0 : invoiceDiscountAmount,
      discountPercent: isNonFinancial ? 0 : invoiceDiscountPercent,
      netTotal: isNonFinancial ? 0 : netTotal,
      paidAmount: isNonFinancial || isQuote ? 0 : paymentMethod === 'cash' ? netTotal : 0,
      tenderedAmount: preservedTendered,
      changeAmount: preservedChange,
      previousBalance: acc ? acc.debit - acc.credit : 0,
      currentBalance: acc ? acc.debit - acc.credit : 0,
      validUntil: isQuote && validUntil ? validUntil : undefined,
      dueDate: !isNonFinancial && !isQuote && paymentMethod === 'credit' && dueDate ? dueDate : undefined,
      username: currentUser?.username || 'مدير النظام',
    };

    const saved = await saveInvoice(payload);
    if (!saved) return;

    const shouldShowChange =
      initialType === 'sale' && db.settings.showChangeCalculatorAfterSale && paymentMethod === 'cash';
    const shouldShowCreditSale = initialType === 'sale' && paymentMethod === 'credit';
    const shouldShowCreditPurchase = initialType === 'purchase' && paymentMethod === 'credit';

    if (withPrint) {
      if (shouldShowChange) {
        setChangeCalcModal({
          total: saved.netTotal,
          paid: '',
          pendingPrintInvoice: saved,
          targetInvoice: saved,
        });
      } else {
        showToast('جارى الطباعة', 'success');
        setPrintSandboxBlocked(false);
        setAutoPrintPending(true);
        setPrintPreviewInvoice(saved);
        if (shouldShowCreditSale) {
          setPendingCreditPrompt({ side: 'sale', accountId: saved.accountId, amount: saved.netTotal });
        } else if (shouldShowCreditPurchase) {
          setPendingCreditPrompt({ side: 'purchase', accountId: saved.accountId, amount: saved.netTotal });
        }
      }
    } else {
      if (shouldShowChange) {
        setChangeCalcModal({ total: saved.netTotal, paid: '', targetInvoice: saved });
      }
      if (shouldShowCreditSale) {
        setCreditSalePrompt({ accountId: saved.accountId, amount: saved.netTotal });
      }
      if (shouldShowCreditPurchase) {
        setCreditPurchasePrompt({ accountId: saved.accountId, amount: saved.netTotal });
      }
    }

    if (startNewAfter) {
      resetToNew(saved.invoiceNumber);
    } else {
      loadInvoice(saved);
    }
  };

  useEffect(() => {
    if (!printPreviewInvoice || !autoPrintPending) return;
    const timer = setTimeout(() => {
      setAutoPrintPending(false);
      const copies =
        printPreviewInvoice.type === 'sale'
          ? Math.max(1, db?.settings.salesPrintCopies || 1)
          : 1;
      triggerReliablePrint({
        element: printSheetRef.current,
        title: `${getInvoiceTypeLabel(printPreviewInvoice.type)} #${printPreviewInvoice.invoiceNumber}`,
        copies,
        showToast,
        openNewTabOnBlock: false,
        onBlocked: () => setPrintSandboxBlocked(true),
      });
    }, 90);
    return () => clearTimeout(timer);
  }, [printPreviewInvoice, autoPrintPending]);

  const confirmChangeCalcModal = () => {
    const modal = changeCalcModal;
    if (!modal) return;
    const hasPaidInput = modal.paid.trim() !== '';
    const paidNum = hasPaidInput ? Number(modal.paid) : NaN;
    const pendingInv = modal.pendingPrintInvoice || null;
    const targetInv = modal.targetInvoice || pendingInv || null;
    setChangeCalcModal(null);

    let updatedInv = targetInv;
    if (targetInv && hasPaidInput && !Number.isNaN(paidNum) && paidNum >= 0) {
      const tendered = Number(paidNum.toFixed(2));
      const change = Number((tendered - targetInv.netTotal).toFixed(2));
      const effectivePaid =
        targetInv.type === 'sale' && targetInv.paymentMethod === 'cash'
          ? Math.max(0, Math.min(targetInv.netTotal, tendered))
          : targetInv.paidAmount;
      const unpaidRemainder =
        targetInv.type === 'sale' && targetInv.paymentMethod === 'cash' && tendered < targetInv.netTotal
          ? Number((targetInv.netTotal - Math.max(0, tendered)).toFixed(2))
          : 0;
      const nextCurrentBalance = Number(((targetInv.previousBalance || 0) + unpaidRemainder).toFixed(2));
      updatedInv = {
        ...targetInv,
        tenderedAmount: tendered,
        changeAmount: change,
        paidAmount: targetInv.accountId ? effectivePaid : targetInv.paidAmount,
        currentBalance: nextCurrentBalance,
      };
      void updateInvoiceTender(targetInv.id, tendered, change);
    }

    if (pendingInv) {
      showToast('جارى الطباعة', 'success');
      setPrintSandboxBlocked(false);
      setAutoPrintPending(true);
      setPrintPreviewInvoice(updatedInv || pendingInv);
    }
  };

  const closePrintPreviewModal = () => {
    setPrintPreviewInvoice(null);
    setPreviewTemplateOverride('');
    setPrintSandboxBlocked(false);
    setAutoPrintPending(false);
    if (pendingChangeCalc) {
      setChangeCalcModal(pendingChangeCalc);
      setPendingChangeCalc(null);
    }
    if (pendingCreditPrompt) {
      if (pendingCreditPrompt.side === 'sale') {
        setCreditSalePrompt({ accountId: pendingCreditPrompt.accountId, amount: pendingCreditPrompt.amount });
      } else {
        setCreditPurchasePrompt({ accountId: pendingCreditPrompt.accountId, amount: pendingCreditPrompt.amount });
      }
      setPendingCreditPrompt(null);
    }
  };

  const handleConvertQuoteToSale = () => {
    if (!db || lines.length === 0) {
      showToast('يرجى إضافة صنف واحد على الأقل لعرض الأسعار أولاً', 'error');
      return;
    }
    if (!perms?.invoices.canSell) {
      showToast('ليس لديك صلاحية البيع', 'error');
      return;
    }
    openTab('invoice', 'بيع | جديد', {
      invoiceType: 'sale',
      prefillInvoice: {
        accountId,
        accountName: accountSearch === 'عميل عرض أسعار' ? '' : accountSearch,
        warehouseId,
        priceListIndex,
        salesRepId: salesRepId || null,
        reference: reference || currentUser?.username || '',
        notes,
        discountAmount: invoiceDiscountAmount,
        discountPercent: invoiceDiscountPercent,
        lines,
      },
    });
    showToast('تم تحويل أصناف عرض الأسعار إلى فاتورة بيع جديدة', 'success');
  };

  // Keyboard shortcuts (F5, F6, F7, F8, F9, F10, F11, F12)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F3') {
        e.preventDefault();
        setFindInvoiceModal('');
        setFindInvoiceHighlightIdx(0);
        setFindInvoiceAllTypes(false);
      } else if (e.key === 'F5') {
        e.preventDefault();
        const line = lines.find((l) => l.id === selectedLineId) || lines[0];
        if (line) setQtyModal({ lineId: line.id, value: line.quantity });
      } else if (e.key === 'F6') {
        e.preventDefault();
        if (isTransfer || (!perms?.invoices.canEditPrice && !isPurchaseSide && !isStockCount)) return;
        const line = lines.find((l) => l.id === selectedLineId) || lines[0];
        if (line) setPriceModal({ lineId: line.id, value: line.price });
      } else if (e.key === 'F7') {
        e.preventDefault();
        const line = lines.find((l) => l.id === selectedLineId) || lines[0];
        if (line) {
          setItemOptionsModal({
            lineId: line.id,
            itemName: line.itemName,
            discountAmount: line.discountAmount,
            discountPercent: line.discountPercent,
            serials: [...line.serials],
            serialInput: '',
            shipmentCode: line.shipmentCode,
            deliveredQty: line.deliveredQty ?? line.quantity,
            expiryDate: line.expiryDate || '',
            taxPercent: line.taxPercent || 0,
            specs: line.specs || '',
          });
        }
      } else if (e.key === 'F8') {
        e.preventDefault();
        const line = lines.find((l) => l.id === selectedLineId) || lines[0];
        if (line) setDeleteLineModal(line.id);
      } else if (e.key === 'F9') {
        e.preventDefault();
        handleSave(false, false);
      } else if (e.key === 'F10') {
        e.preventDefault();
        resetToNew();
      } else if (e.key === 'F11') {
        e.preventDefault();
        if (lines.length > 0) {
          const existingInv = editingId ? db?.invoices.find((inv) => inv.id === editingId) : undefined;
          const previewAcc = accountId ? db?.accounts.find((a) => a.id === accountId) : undefined;
          const previewPrevBalance = existingInv
            ? existingInv.previousBalance
            : previewAcc
              ? Number((previewAcc.debit - previewAcc.credit).toFixed(2))
              : 0;
          const previewCurrBalance = existingInv
            ? existingInv.currentBalance
            : !isQuote && paymentMethod === 'credit' && previewAcc
              ? Number(
                  (
                    previewPrevBalance +
                    (initialType === 'sale' || initialType === 'purchase_return' ? netTotal : -netTotal)
                  ).toFixed(2)
                )
              : previewPrevBalance;
          const fakeInv: Invoice = {
            id: editingId || 'preview',
            invoiceNumber,
            type: initialType,
            date: invoiceDate,
            createdAt: existingInv?.createdAt || new Date().toISOString(),
            accountId,
            accountName: accountSearch || (isQuote ? 'عميل عرض أسعار' : 'عميل نقدى'),
            paymentMethod: isQuote ? 'cash' : paymentMethod,
            warehouseId,
            warehouseName: db?.warehouses.find((w) => w.id === warehouseId)?.name || 'المخزن',
            safeId,
            safeName: db?.safes.find((s) => s.id === safeId)?.name || 'الخزينة',
            priceListIndex,
            salesRepId: salesRepId || null,
            salesRepName: db?.accounts.find((a) => a.id === salesRepId)?.name || '',
            reference,
            notes,
            lines,
            subtotal,
            discountAmount: invoiceDiscountAmount,
            discountPercent: invoiceDiscountPercent,
            netTotal,
            paidAmount: isQuote ? 0 : paymentMethod === 'cash' ? netTotal : 0,
            tenderedAmount: existingInv?.tenderedAmount,
            changeAmount:
              existingInv?.tenderedAmount !== undefined
                ? Number((existingInv.tenderedAmount - netTotal).toFixed(2))
                : undefined,
            previousBalance: previewPrevBalance,
            currentBalance: previewCurrBalance,
            validUntil: isQuote && validUntil ? validUntil : undefined,
            dueDate: !isQuote && paymentMethod === 'credit' && dueDate ? dueDate : undefined,
            username: currentUser?.username || 'مدير النظام',
          };
          setPrintPreviewInvoice(fakeInv);
        }
      } else if (e.key === 'F12') {
        e.preventDefault();
        handleSave(printAfterSave, true);
      } else if (e.ctrlKey || e.metaKey) {
        const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
        const isTyping =
          activeTag === 'INPUT' ||
          activeTag === 'TEXTAREA' ||
          activeTag === 'SELECT' ||
          (document.activeElement as HTMLElement | null)?.isContentEditable;
        if (isTyping || window.getSelection()?.toString()) return;

        const key = e.key.toLowerCase();
        if (key === 'a' && lines.length > 0) {
          e.preventDefault();
          setSelectedLineIds(lines.map((l) => l.id));
          if (!selectedLineId && lines[0]) setSelectedLineId(lines[0].id);
        } else if (key === 'c') {
          const targets = getTargetLines();
          if (targets.length > 0) {
            e.preventDefault();
            handleCopyLines();
          }
        } else if (key === 'x') {
          const targets = getTargetLines();
          if (targets.length > 0) {
            e.preventDefault();
            handleCutLines();
          }
        } else if (key === 'v' && sharedLineClipboard.length > 0) {
          e.preventDefault();
          handlePasteLines();
        } else if (key === 'd') {
          const targets = getTargetLines();
          if (targets.length > 0) {
            e.preventDefault();
            handleDeleteTargetLines();
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!db || !perms) return null;

  const filteredSearchItems = db.items.filter((i) => {
    if (i.isUnused) return false;
    if (itemCategoryFilter && i.category !== itemCategoryFilter) return false;
    if (!itemQuery.trim()) return true;
    const q = itemQuery.trim().toLowerCase();
    return (
      i.name.toLowerCase().includes(q) ||
      i.barcode.includes(q) ||
      i.itemCode1.toLowerCase().includes(q) ||
      String(i.codeNumber).includes(q) ||
      matchesItemLocation(i, q) ||
      (i.serialNumbers || []).some((s) => s.toLowerCase().includes(q))
    );
  });

  const filteredAccounts = db.accounts.filter((a) => {
    if (!accountSearch.trim()) return true;
    const q = accountSearch.trim().toLowerCase();
    return a.name.toLowerCase().includes(q) || a.mobile.includes(q) || a.code.toLowerCase().includes(q);
  });

  const salesReps = db.accounts.filter((a) => a.type === 'مندوب بيع');
  const reviewerUsers = db.users.filter((u) => u.isActive !== false);
  const selectedLine = lines.find((l) => l.id === selectedLineId) || null;
  const touchItems = db.items.filter((i) => i.showInTouchMenu && !i.isUnused);
  const inquiryItem =
    selectedEntryItem || (selectedLine ? db.items.find((i) => i.id === selectedLine.itemId) || null : null);

  const getTargetLines = (): InvoiceLine[] => {
    if (selectedLineIds.length > 0) {
      const matched = lines.filter((l) => selectedLineIds.includes(l.id));
      if (matched.length > 0) return matched;
    }
    return selectedLine ? [selectedLine] : [];
  };

  const handleCopyLines = () => {
    const targets = getTargetLines();
    if (targets.length === 0) return;
    sharedLineClipboard = structuredClone(targets);
    showToast(`تم نسخ ${targets.length} صنف`, 'info');
  };

  const handleCutLines = () => {
    const targets = getTargetLines();
    if (targets.length === 0) return;
    sharedLineClipboard = structuredClone(targets);
    const removeSet = new Set(targets.map((t) => t.id));
    setLines((prev) => prev.filter((l) => !removeSet.has(l.id)));
    setSelectedLineIds([]);
    setSelectedLineId('');
    showToast(`تم قص ${targets.length} صنف`, 'info');
  };

  const handlePasteLines = () => {
    if (sharedLineClipboard.length === 0) return;
    const pasted = sharedLineClipboard.map((src, idx) => {
      const itm = itemById.get(src.itemId);
      return {
        ...structuredClone(src),
        id: `ln-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        availableQty: itm ? (itm.stockByWarehouse[warehouseId] ?? 0) : src.availableQty,
      };
    });
    setLines((prev) => [...prev, ...pasted]);
    const lastId = pasted[pasted.length - 1]?.id || '';
    setSelectedLineId(lastId);
    setSelectedLineIds(pasted.map((p) => p.id));
    showToast(`تم لصق ${pasted.length} صنف`, 'success');
  };

  const handleDeleteTargetLines = () => {
    const targets = getTargetLines();
    if (targets.length === 0) return;
    if (targets.length === 1) {
      setDeleteLineModal(targets[0].id);
      return;
    }
    const removeSet = new Set(targets.map((t) => t.id));
    setLines((prev) => prev.filter((l) => !removeSet.has(l.id)));
    setSelectedLineIds([]);
    setSelectedLineId('');
    showToast(`تم حذف ${targets.length} أصناف من الفاتورة`, 'info');
  };

  const activeColumns = INVOICE_COLUMNS_DEF.filter((col) => visibleColumns.includes(col.key));
  const totalVisibleColSpan =
    1 + activeColumns.length + (db.settings.showShipmentInInvoice ? 1 : 0);

  const gridTotals = useMemo(() => {
    let quantity = 0;
    let deliveredQty = 0;
    let grossTotal = 0;
    let discountAmount = 0;
    let distributedDiscount = 0;
    let netTotalCol = 0;
    let taxAmount = 0;
    let finalTotal = 0;
    for (const l of lines) {
      const m = lineMetricsById.get(l.id);
      quantity += l.quantity;
      deliveredQty += m?.deliveredQty ?? l.quantity;
      grossTotal += m?.grossTotal ?? l.quantity * l.price;
      discountAmount += l.discountAmount;
      distributedDiscount += m?.distributedDiscount ?? 0;
      netTotalCol += m?.netAfterAllDiscounts ?? l.total;
      taxAmount += m?.taxAmount ?? 0;
      finalTotal += m?.finalTotal ?? l.total;
    }
    return {
      quantity,
      deliveredQty,
      grossTotal,
      discountAmount,
      distributedDiscount,
      netTotalCol,
      taxAmount,
      finalTotal,
    };
  }, [lines, lineMetricsById]);

  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden select-none">
      {/* Main Row: Right Sidebar + Left Main Area */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* RIGHT SIDEBAR (in RTL right side) */}
        <aside className="w-full lg:w-[144px] bg-white border-b lg:border-b-0 lg:border-l border-slate-300 p-2 flex flex-col gap-2 shrink-0 overflow-y-auto">
          <div className="hidden lg:flex justify-center">
            <SahlLogo size="sidebar" className="shadow-xs" />
          </div>

          <div className={`py-2 text-center font-bold text-sm ${getInvoiceBadgeColor(initialType)}`}>
            {getInvoiceTypeLabel(initialType)}
          </div>

          {/* Browse Saved Invoices Navigation */}
          <div className="grid grid-cols-4 border border-slate-300 bg-[#F8FAFC]">
            <button
              type="button"
              title="بحث عن فاتورة (F3)"
              onClick={() => {
                setFindInvoiceModal('');
                setFindInvoiceHighlightIdx(0);
                setFindInvoiceAllTypes(false);
              }}
              className="p-1.5 hover:bg-sky-100 flex items-center justify-center border-l border-slate-300 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-[#0284C7]" />
            </button>
            <button
              type="button"
              title="أول فاتورة"
              onClick={() => sameTypeInvoices[0] && loadInvoice(sameTypeInvoices[0])}
              className="p-1.5 hover:bg-slate-200 flex items-center justify-center border-l border-slate-300 cursor-pointer"
            >
              <ChevronsLeft className="w-3.5 h-3.5 text-slate-700 rotate-180" />
            </button>
            <button
              type="button"
              title="الفاتورة السابقة"
              onClick={() => {
                if (!sameTypeInvoices.length) return;
                const idx = sameTypeInvoices.findIndex((i) => i.id === editingId);
                const prev = idx > 0 ? sameTypeInvoices[idx - 1] : sameTypeInvoices[sameTypeInvoices.length - 1];
                if (prev) loadInvoice(prev);
              }}
              className="p-1.5 hover:bg-slate-200 flex items-center justify-center border-l border-slate-300 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5 text-slate-700" />
            </button>
            <button
              type="button"
              title="الفاتورة التالية"
              onClick={() => {
                if (!sameTypeInvoices.length) return;
                const idx = sameTypeInvoices.findIndex((i) => i.id === editingId);
                const next = idx >= 0 && idx < sameTypeInvoices.length - 1 ? sameTypeInvoices[idx + 1] : sameTypeInvoices[0];
                if (next) loadInvoice(next);
              }}
              className="p-1.5 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5 text-slate-700" />
            </button>
          </div>

          {/* Big Blue Checkmark Save|Print|New F12 */}
          <button
            type="button"
            onClick={() => handleSave(printAfterSave, true)}
            className="bg-[#F8FAFC] hover:bg-slate-100 border border-slate-300 py-3 px-2 flex flex-col items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <div className="w-12 h-12 bg-[#0284C7] text-white flex items-center justify-center rounded-sm shadow">
              <Check className="w-8 h-8" strokeWidth={3.5} />
            </div>
            <span className="text-[11px] font-bold text-slate-800 text-center leading-tight">
              {printAfterSave ? 'حفظ | طباعة | جديد F12' : 'حفظ | جديد F12'}
            </span>
          </button>

          {!isNonFinancial && !isPurchaseSide && (
            <label className="flex items-center justify-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer py-0.5">
              <input
                type="checkbox"
                checked={printAfterSave}
                onChange={(e) => setPrintAfterSave(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#0284C7]"
              />
              <span>{isQuote ? 'طباعة العرض' : 'طباعة الفاتورة'}</span>
            </label>
          )}

          {/* Line Item Shortcut Buttons (F5, F6, F8, F7) */}
          <div className="space-y-1.5 pt-1">
            <button
              type="button"
              disabled={!selectedLine}
              onClick={() => selectedLine && setQtyModal({ lineId: selectedLine.id, value: selectedLine.quantity })}
              className="w-full bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-45 border border-slate-300 py-1.5 px-2 text-xs font-bold flex items-center justify-between cursor-pointer"
            >
              <span>تعديل الكمية F5</span>
              <Edit3 className="w-3.5 h-3.5 text-slate-600" />
            </button>
            <button
              type="button"
              disabled={isTransfer || !selectedLine || (!perms.invoices.canEditPrice && !isPurchaseSide && !isStockCount)}
              onClick={() => selectedLine && setPriceModal({ lineId: selectedLine.id, value: selectedLine.price })}
              className="w-full bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-45 border border-slate-300 py-1.5 px-2 text-xs font-bold flex items-center justify-between cursor-pointer"
            >
              <span>تعديل السعر F6</span>
              <Tag className="w-3.5 h-3.5 text-slate-600" />
            </button>
            <button
              type="button"
              disabled={!selectedLine}
              onClick={() => selectedLine && setDeleteLineModal(selectedLine.id)}
              className="w-full bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-45 border border-slate-300 py-1.5 px-2 text-xs font-bold flex items-center justify-between cursor-pointer"
            >
              <span>حذف الصنف F8</span>
              <Trash2 className="w-3.5 h-3.5 text-rose-600" />
            </button>
            <button
              type="button"
              disabled={!selectedLine}
              onClick={() =>
                selectedLine &&
                setItemOptionsModal({
                  lineId: selectedLine.id,
                  itemName: selectedLine.itemName,
                  discountAmount: selectedLine.discountAmount,
                  discountPercent: selectedLine.discountPercent,
                  serials: [...selectedLine.serials],
                  serialInput: '',
                  shipmentCode: selectedLine.shipmentCode,
                  deliveredQty: selectedLine.deliveredQty ?? selectedLine.quantity,
                  expiryDate: selectedLine.expiryDate || '',
                  taxPercent: selectedLine.taxPercent || 0,
                  specs: selectedLine.specs || '',
                })
              }
              className="w-full bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-45 border border-slate-300 py-1.5 px-2 text-xs font-bold flex items-center justify-between cursor-pointer"
            >
              <span>خيارات أخرى F7</span>
              <Sliders className="w-3.5 h-3.5 text-slate-600" />
            </button>

            {isQuote && (
              <button
                type="button"
                disabled={lines.length === 0}
                onClick={handleConvertQuoteToSale}
                className="w-full bg-[#0D9488] hover:bg-[#0b7e74] disabled:opacity-45 text-white border border-[#0b7e74] py-2 px-2 text-xs font-bold flex items-center justify-between cursor-pointer shadow-sm mt-2"
              >
                <span>تحويل لفاتورة بيع</span>
                <ShoppingBag className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </aside>

        {/* CENTER / LEFT WORKSPACE */}
        <div className="flex-1 flex flex-col p-2.5 overflow-hidden relative">
          {/* Top Entry Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch">
            {/* Steps 1..4 & Account Row (9 cols) */}
            <div className="lg:col-span-9 flex flex-col gap-2">
              {/* Row 1: Step 1 Search, Inquiry, Step 2 Qty, Step 3 Price, Step 4 Add */}
              <div className="grid grid-cols-12 gap-1.5 items-end">
                {/* Step 1: ابحث عن الصنف */}
                <div className="col-span-12 sm:col-span-6">
                  <div className="flex items-center justify-between mb-1 gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="border border-rose-500 text-rose-600 px-1 text-[11px] font-bold">1</span>
                      <span className="text-xs font-bold text-slate-700">ابحث عن الصنف</span>
                    </div>
                    <div className="flex items-center gap-1 flex-wrap">
                      {(() => {
                        const activeItemForBadge =
                          selectedEntryItem || (selectedLine ? itemById.get(selectedLine.itemId) : undefined);
                        const standText = (activeItemForBadge?.locationColumn || '').trim();
                        const shelfText = (activeItemForBadge?.locationShelf || '').trim();
                        return (
                          <>
                            {standText && (
                              <span
                                title="الاستاند"
                                className="h-5 px-1.5 bg-sky-50 border border-sky-300 text-[11px] font-mono-num font-bold text-[#0B3C5D] flex items-center gap-1"
                              >
                                <MapPin className="w-3 h-3 text-[#0284C7] shrink-0" />
                                <span>استاند: {standText}</span>
                              </span>
                            )}
                            {shelfText && (
                              <span
                                title="الرف"
                                className="h-5 px-1.5 bg-indigo-50 border border-indigo-300 text-[11px] font-mono-num font-bold text-indigo-900 flex items-center gap-1"
                              >
                                <span>رف: {shelfText}</span>
                              </span>
                            )}
                          </>
                        );
                      })()}
                      <span
                        title="رقم الصنف"
                        className="min-w-[38px] h-5 px-1.5 bg-slate-100 border border-slate-200 text-[11px] font-mono-num font-semibold text-slate-600 flex items-center justify-center"
                      >
                        {selectedEntryItem ? selectedEntryItem.codeNumber : selectedLine?.itemCodeNumber || ''}
                      </span>
                      <span
                        title="الوحدة"
                        className="min-w-[46px] h-5 px-1.5 bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-600 flex items-center justify-center"
                      >
                        {selectedEntryUnit ? selectedEntryUnit.name : selectedLine?.unitName || ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (!inquiryItem) {
                            showToast('يرجى اختيار صنف للاستعلام عنه', 'info');
                            return;
                          }
                          setShowInquiryOverlay((v) => !v);
                        }}
                        className="bg-slate-900 text-white px-2 py-0.5 text-[11px] font-bold flex items-center gap-1 rounded-sm cursor-pointer hover:bg-slate-700"
                      >
                        <HelpCircle className="w-3 h-3" />
                        <span>استعلام</span>
                      </button>
                    </div>
                  </div>
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={itemQuery}
                    onFocus={() => {
                      setItemLookupIndex(0);
                      setShowItemLookup(itemQuery.trim().length > 0 && !selectedEntryItem);
                    }}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setItemQuery(nextVal);
                      setSelectedEntryItem(null);
                      setSelectedEntryUnit(null);
                      setItemLookupIndex(0);
                      setShowItemLookup(nextVal.trim().length > 0);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        if (itemQuery.trim().length > 0) {
                          setShowItemLookup(true);
                          setItemLookupIndex((i) => Math.min(Math.max(0, filteredSearchItems.length - 1), i + 1));
                        }
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setItemLookupIndex((i) => Math.max(0, i - 1));
                      } else if (e.key === 'Enter') {
                        e.preventDefault();
                        if (selectedEntryItem && selectedEntryUnit && !showItemLookup) {
                          addItemLine(selectedEntryItem, selectedEntryUnit, entryQty, entryPrice);
                        } else if (itemQuery.trim().length > 0 && filteredSearchItems.length > 0) {
                          const chosen = filteredSearchItems[itemLookupIndex] || filteredSearchItems[0];
                          selectItemForEntry(chosen);
                        }
                      } else if (e.key === 'Escape') {
                        setShowItemLookup(false);
                      }
                    }}
                    placeholder="اكتب اسم الصنف أو امسح الباركود..."
                    className={`w-full h-11 px-3 text-base font-bold text-white placeholder:text-white/75 focus:outline-none transition-colors ${
                      selectedEntryItem ? 'bg-[#12A154] focus:bg-[#D94E28]' : 'bg-[#D94E28]'
                    }`}
                  />
                </div>

                {/* Step 2: الكمية */}
                <div className="col-span-4 sm:col-span-2">
                  <div className="flex items-center gap-1 mb-1">
                    <span className="border border-rose-500 text-rose-600 px-1 text-[11px] font-bold">2</span>
                    <span className="text-xs font-bold text-slate-700">الكمية</span>
                  </div>
                  <NumericInput
                    inputRef={qtyInputRef}
                    min={0}
                    value={entryQty}
                    onChange={(val) => setEntryQty(val)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (!isTransfer && (perms.invoices.canEditPrice || isPurchaseSide || isStockCount)) {
                          priceInputRef.current?.focus();
                          priceInputRef.current?.select();
                        } else if (selectedEntryItem && selectedEntryUnit) {
                          addItemLine(selectedEntryItem, selectedEntryUnit, entryQty, entryPrice);
                        }
                      }
                    }}
                    className="w-full h-11 bg-[#2BA866] text-white placeholder:text-white/60 text-center text-lg font-bold font-mono-num focus:outline-none focus:bg-[#D94E28]"
                  />
                </div>

                {/* Step 3: سعر البيع / الشراء (Hidden box for Warehouse Transfer matching 2_3a263307.jpg) */}
                <div className="col-span-4 sm:col-span-2">
                  <div className="flex items-center gap-1 mb-1">
                    <span className="border border-rose-500 text-rose-600 px-1 text-[11px] font-bold">3</span>
                    {!isTransfer && (
                      <span className="text-xs font-bold text-slate-700">
                        {isPurchaseSide || isStockCount ? 'سعر الشراء' : 'سعر البيع'}
                      </span>
                    )}
                  </div>
                  {isTransfer ? (
                    <div className="h-11" />
                  ) : (
                    <NumericInput
                      inputRef={priceInputRef}
                      min={0}
                      disabled={!perms.invoices.canEditPrice && !isPurchaseSide && !isStockCount}
                      value={entryPrice}
                      onChange={(val) => setEntryPrice(val)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && selectedEntryItem && selectedEntryUnit) {
                          e.preventDefault();
                          addItemLine(selectedEntryItem, selectedEntryUnit, entryQty, entryPrice);
                        }
                      }}
                      className="w-full h-11 bg-[#2BA866] text-white placeholder:text-white/60 text-center text-lg font-bold font-mono-num focus:outline-none focus:bg-[#D94E28] disabled:opacity-80"
                    />
                  )}
                </div>

                {/* Step 4: أضف */}
                <div className="col-span-4 sm:col-span-2">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <div className="flex items-center gap-1">
                      <span className="border border-rose-500 text-rose-600 px-1 text-[11px] font-bold">4</span>
                      <span className="text-xs font-bold text-slate-700">أضف</span>
                    </div>
                    <button
                      type="button"
                      title="بحث عن فاتورة (F3)"
                      onClick={() => {
                        setFindInvoiceModal('');
                        setFindInvoiceHighlightIdx(0);
                        setFindInvoiceAllTypes(false);
                      }}
                      className="bg-sky-50 hover:bg-sky-100 border border-sky-300 text-[#0B3C5D] px-2 py-0.5 text-[11px] font-bold flex items-center gap-1 rounded-sm cursor-pointer whitespace-nowrap transition-colors"
                    >
                      <Search className="w-3 h-3 text-[#0284C7] shrink-0" />
                      <span>بحث عن فاتورة</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedEntryItem && selectedEntryUnit) {
                        addItemLine(selectedEntryItem, selectedEntryUnit, entryQty, entryPrice);
                      } else if (filteredSearchItems.length > 0) {
                        selectItemForEntry(filteredSearchItems[itemLookupIndex] || filteredSearchItems[0]);
                      }
                    }}
                    className="w-full h-11 bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <Download className="w-6 h-6 text-[#0284C7]" />
                  </button>
                </div>
              </div>

              {/* Row 2: Account & Cash/Credit or Quote Valid Until (Hidden for Warehouse Transfer & Stock Count) */}
              {!isNonFinancial && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-700">{isQuote ? 'العميل / الجهة' : 'الحساب'}</span>
                  <div className="flex-1 min-w-[200px] flex items-center gap-1">
                    <input
                      type="text"
                      value={accountSearch}
                      onFocus={() => {
                        setShowAccountLookup(true);
                        setAccountLookupIndex(0);
                      }}
                      onChange={(e) => {
                        setAccountSearch(e.target.value);
                        setAccountId(null);
                        setAccountLookupIndex(0);
                        setShowAccountLookup(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setShowAccountLookup(true);
                          setAccountLookupIndex((i) => Math.min(Math.max(0, filteredAccounts.length - 1), i + 1));
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setAccountLookupIndex((i) => Math.max(0, i - 1));
                        } else if (e.key === 'Enter' && showAccountLookup && filteredAccounts.length > 0) {
                          e.preventDefault();
                          const chosen = filteredAccounts[accountLookupIndex] || filteredAccounts[0];
                          setAccountId(chosen.id);
                          setAccountSearch(chosen.name);
                          setShowAccountLookup(false);
                        } else if (e.key === 'Escape') {
                          setShowAccountLookup(false);
                        }
                      }}
                      placeholder={isQuote ? 'ابحث عن عميل أو اكتب اسم الجهة...' : 'ابحث عن عميل أو مورد...'}
                      className="flex-1 border border-slate-400 px-2.5 py-1 text-xs font-semibold focus:outline-none focus:bg-[#D94E28] focus:text-white focus:placeholder:text-white/75 focus:border-[#D94E28]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccountLookup((v) => !v)}
                      className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 p-1.5 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5 text-slate-700" />
                    </button>
                  </div>

                  {isQuote ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-700 whitespace-nowrap">صالح حتى</span>
                      <input
                        type="date"
                        value={validUntil}
                        onChange={(e) => setValidUntil(e.target.value)}
                        className="border border-slate-400 px-2 py-1 text-xs font-mono-num bg-white focus:outline-none focus:border-[#0D9488]"
                      />
                    </div>
                  ) : (
                    <>
                      <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={paymentMethod === 'cash'}
                          onChange={() => setPaymentMethod('cash')}
                          className="w-3.5 h-3.5 accent-[#12A154]"
                        />
                        <span>نقدى</span>
                      </label>

                      <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={paymentMethod === 'credit'}
                          onChange={() => setPaymentMethod('credit')}
                          className="w-3.5 h-3.5 accent-[#12A154]"
                        />
                        <span>آجل</span>
                      </label>

                      {paymentMethod === 'credit' && (
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] font-bold text-rose-700 whitespace-nowrap">
                            استحقاق:
                          </span>
                          <input
                            type="date"
                            value={dueDate}
                            onChange={(e) => setDueDate(e.target.value)}
                            title="تاريخ استحقاق الفاتورة الآجل (اختياري)"
                            className="border border-rose-300 px-1.5 py-0.5 text-[11px] font-mono-num bg-rose-50/40 focus:outline-none focus:border-rose-500"
                          />
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Row 3: Notes & Reference */}
              <div className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-8 flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-700 whitespace-nowrap">ملاحظات</span>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="flex-1 border border-slate-400 px-2.5 py-1 text-xs focus:outline-none focus:border-[#12A154]"
                  />
                </div>
                <div className="col-span-4 flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
                    المراجع <span className="text-rose-600">*</span>
                  </span>
                  <select
                    required
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    aria-label="المراجع"
                    className={`w-full border px-2 py-1 text-xs font-semibold focus:outline-none focus:border-[#12A154] ${
                      !reference.trim()
                        ? 'border-rose-500 bg-rose-50/40'
                        : 'border-slate-400 bg-white'
                    }`}
                  >
                    <option value="">-- اختر المراجع --</option>
                    {reviewerUsers.map((u) => (
                      <option key={u.id} value={u.username}>
                        {u.username}
                      </option>
                    ))}
                    {reference && !reviewerUsers.some((u) => u.username === reference) && (
                      <option value={reference}>{reference}</option>
                    )}
                  </select>
                </div>
              </div>
            </div>

            {/* Left KPI Box (Invoice #, Clickable Date, Yellow Net Total) */}
            <div className="lg:col-span-3 flex flex-col border border-slate-300 overflow-hidden">
              <div className="bg-[#12A154] text-white px-3 py-1.5 flex items-center justify-between border-b border-white/25">
                <span className="font-bold text-lg">#</span>
                <span className="font-mono-num font-bold text-lg">{invoiceNumber}</span>
              </div>
              <button
                type="button"
                onClick={() => setCalendarModal(true)}
                title="اضغط لتغيير التاريخ"
                className={`bg-[#12A154] hover:bg-[#0e8d49] text-white px-3 py-1.5 text-center font-mono-num font-bold text-sm cursor-pointer ${
                  isNonFinancial ? 'flex-1 flex items-center justify-center' : 'border-b border-white/25'
                }`}
              >
                {formatDisplayDate(invoiceDate)}
              </button>
              {!isNonFinancial && (
                <div className="flex-1 bg-[#FBC02D] text-slate-900 px-3 py-2 flex items-center justify-center font-mono-num font-extrabold text-2xl">
                  {netTotal === 0 ? formatMoneyFixed(0) : formatMoney(netTotal)}
                </div>
              )}
            </div>
          </div>

          {/* INLINE OVERLAYS OR INVOICE LINES TABLE */}
          <div className="flex-1 mt-2.5 relative flex flex-col overflow-hidden border border-slate-300 bg-white">
            {/* Inline Item Search Overlay (appears only after typing >= 1 char) */}
            {showItemLookup && itemQuery.trim().length > 0 && (
              <div className="absolute inset-0 z-30 bg-white border-4 border-[#12A154] flex flex-col shadow-xl">
                {filteredSearchItems.length === 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setNewItemModal({ open: true, item: null, initName: itemQuery.trim() })
                    }
                    className="flex-1 flex items-center justify-center text-2xl font-bold text-slate-600 hover:bg-emerald-50 cursor-pointer"
                  >
                    هذا الصنف غير موجود .. انقر هنا لاضافته
                  </button>
                ) : (
                  <div className="flex-1 overflow-auto">
                    <table className="w-full text-xs border-collapse whitespace-nowrap">
                      <thead className="bg-slate-100 border-b border-slate-300 font-bold sticky top-0">
                        <tr>
                          <th className="p-2 text-center">الاستاند</th>
                          <th className="p-2 text-center">الرف</th>
                          <th className="p-2 text-center w-12">م</th>
                          <th className="p-2 text-right">اسم الصنف</th>
                          <th className="p-2 text-center">الوحدة</th>
                          <th className="p-2 text-center">التصنيف</th>
                          <th className="p-2 text-center">الماركة</th>
                          <th className="p-2 text-center">المصنع</th>
                          <th className="p-2 text-center">كمية المخزن</th>
                          <th className="p-2 text-center">كمية المخازن</th>
                          <th className="p-2 text-center">سعر البيع</th>
                          <th className="p-2 text-center">كود ١</th>
                          <th className="p-2 text-center">كود ٢</th>
                          {perms.items.canViewPurchaseCost && (
                            <>
                              <th className="p-2 text-center">متوسط سعر الشراء</th>
                              <th className="p-2 text-center">آخر سعر شراء</th>
                            </>
                          )}
                          <th className="p-2 text-center">باركود</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredSearchItems.map((itm, idx) => {
                          const whQty = itm.stockByWarehouse[warehouseId] ?? 0;
                          const allQty = Object.values(itm.stockByWarehouse).reduce((a, b) => a + b, 0);
                          const isHighlighted = idx === itemLookupIndex;
                          const standText = (itm.locationColumn || '').trim();
                          const shelfText = (itm.locationShelf || '').trim();
                          return (
                            <tr
                              key={itm.id}
                              onMouseEnter={() => setItemLookupIndex(idx)}
                              onClick={() => selectItemForEntry(itm)}
                              className={`cursor-pointer border-b border-slate-200 ${
                                isHighlighted
                                  ? 'bg-[#12A154] text-white font-semibold'
                                  : 'hover:bg-emerald-50 text-slate-800'
                              }`}
                            >
                              <td className="p-1.5 text-center font-mono-num">
                                {standText ? (
                                  <span
                                    className={`inline-block px-2 py-0.5 text-[11px] font-bold border ${
                                      isHighlighted
                                        ? 'bg-white/20 text-white border-white/40'
                                        : 'bg-sky-50 text-[#0B3C5D] border-sky-200'
                                    }`}
                                  >
                                    {standText}
                                  </span>
                                ) : (
                                  <span className="opacity-50">—</span>
                                )}
                              </td>
                              <td className="p-1.5 text-center font-mono-num">
                                {shelfText ? (
                                  <span
                                    className={`inline-block px-2 py-0.5 text-[11px] font-bold border ${
                                      isHighlighted
                                        ? 'bg-white/20 text-white border-white/40'
                                        : 'bg-indigo-50 text-indigo-900 border-indigo-200'
                                    }`}
                                  >
                                    {shelfText}
                                  </span>
                                ) : (
                                  <span className="opacity-50">—</span>
                                )}
                              </td>
                              <td className="p-1.5 text-center font-mono-num">{itm.codeNumber}</td>
                              <td className="p-1.5 text-right font-semibold">{itm.name}</td>
                              <td className="p-1.5 text-center">{itm.baseUnit}</td>
                              <td className="p-1.5 text-center">{itm.category || ''}</td>
                              <td className="p-1.5 text-center">{itm.brand || ''}</td>
                              <td className="p-1.5 text-center">{itm.manufacturer || ''}</td>
                              <td className="p-1.5 text-center font-mono-num">{formatMoney(whQty)}</td>
                              <td className="p-1.5 text-center font-mono-num">{formatMoney(allQty)}</td>
                              <td className="p-1.5 text-center font-mono-num">{formatMoney(itm.salePrice)}</td>
                              <td className="p-1.5 text-center">{itm.itemCode1 || ''}</td>
                              <td className="p-1.5 text-center">{itm.itemCode2 || ''}</td>
                              {perms.items.canViewPurchaseCost && (
                                <>
                                  <td className="p-1.5 text-center font-mono-num">
                                    {formatMoney(itm.avgPurchasePrice)}
                                  </td>
                                  <td className="p-1.5 text-center font-mono-num">
                                    {formatMoney(itm.lastPurchasePrice)}
                                  </td>
                                </>
                              )}
                              <td className="p-1.5 text-center font-mono-num">{itm.barcode || ''}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="bg-slate-100 border-t border-slate-300 px-3 py-1.5 flex items-center justify-between gap-3">
                  <select
                    value={itemCategoryFilter}
                    onChange={(e) => {
                      setItemCategoryFilter(e.target.value);
                      setItemLookupIndex(0);
                    }}
                    className="border border-slate-300 bg-white px-3 py-1 text-xs"
                  >
                    <option value="">الكل</option>
                    {db.itemCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const target = filteredSearchItems[itemLookupIndex] || filteredSearchItems[0];
                        if (target) setNewItemModal({ open: true, item: target, initName: '' });
                      }}
                      className="bg-white border border-slate-300 px-4 py-1 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                    >
                      تعديل
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowItemLookup(false)}
                      className="bg-white border border-slate-300 px-4 py-1 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                    >
                      إخفاء
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Inline Accounts Lookup Overlay (Screenshot 19 / 25) */}
            {showAccountLookup && (
              <div className="absolute inset-0 z-30 bg-white border-4 border-[#12A154] flex flex-col shadow-xl">
                {filteredAccounts.length === 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setAccountFormModal({ open: true, account: null, initName: accountSearch.trim() })
                    }
                    className="flex-1 flex items-center justify-center text-2xl font-bold text-slate-600 hover:bg-emerald-50 cursor-pointer"
                  >
                    هذا الحساب غير موجود .. انقر هنا لاضافته
                  </button>
                ) : (
                  <div className="flex-1 overflow-auto">
                    <table className="w-full text-xs border-collapse whitespace-nowrap">
                      <thead className="bg-slate-100 border-b border-slate-300 font-bold sticky top-0">
                        <tr>
                          <th className="p-2 text-center w-12">م</th>
                          <th className="p-2 text-right">اسم الحساب</th>
                          <th className="p-2 text-center">كود</th>
                          <th className="p-2 text-center">له</th>
                          <th className="p-2 text-center">عليه</th>
                          <th className="p-2 text-center">موبايل</th>
                          <th className="p-2 text-right">إيميل</th>
                          <th className="p-2 text-right">عنوان</th>
                          <th className="p-2 text-right">عنوان ٢</th>
                          <th className="p-2 text-right">ملاحظات</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredAccounts.map((acc, idx) => (
                          <tr
                            key={acc.id}
                            onMouseEnter={() => setAccountLookupIndex(idx)}
                            onClick={() => {
                              setAccountId(acc.id);
                              setAccountSearch(acc.name);
                              setShowAccountLookup(false);
                            }}
                            className={`cursor-pointer border-b border-slate-200 ${
                              idx === accountLookupIndex
                                ? 'bg-[#12A154] text-white font-semibold'
                                : 'hover:bg-emerald-50 text-slate-800'
                            }`}
                          >
                            <td className="p-1.5 text-center font-mono-num">{acc.accountNumber}</td>
                            <td className="p-1.5 text-right font-semibold">{acc.name}</td>
                            <td className="p-1.5 text-center font-mono-num">{acc.code || ''}</td>
                            <td className="p-1.5 text-center font-mono-num">{formatMoney(acc.credit)}</td>
                            <td className="p-1.5 text-center font-mono-num">{formatMoney(acc.debit)}</td>
                            <td className="p-1.5 text-center font-mono-num">{acc.mobile || ''}</td>
                            <td className="p-1.5 text-right">{acc.email || ''}</td>
                            <td className="p-1.5 text-right">{acc.address || ''}</td>
                            <td className="p-1.5 text-right">{acc.address2 || ''}</td>
                            <td className="p-1.5 text-right">{acc.notes || ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="bg-slate-100 border-t border-slate-300 px-3 py-1.5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = filteredAccounts[accountLookupIndex] || filteredAccounts[0] || null;
                      setAccountFormModal({
                        open: true,
                        account: target,
                        initName: target ? '' : accountSearch.trim(),
                      });
                    }}
                    className="bg-white border border-slate-300 px-4 py-1 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                  >
                    تعديل
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAccountLookup(false)}
                    className="bg-white border border-slate-300 px-4 py-1 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                  >
                    إخفاء
                  </button>
                </div>
              </div>
            )}

            {/* Inquiry Overlay "? استعلام" (Screenshot 33 / 34) */}
            {showInquiryOverlay && inquiryItem && (
              <div className="absolute top-0 left-6 z-30 w-full max-w-[560px] bg-white border-4 border-[#12A154] shadow-2xl p-3 space-y-3">
                <div className="bg-sky-50 border border-sky-200 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-bold text-slate-900">
                    {inquiryItem.name} <span className="text-slate-500 font-mono-num">(#{inquiryItem.codeNumber})</span>
                  </div>
                  <div className="flex items-center gap-1 font-mono-num font-bold text-[#0B3C5D]">
                    <MapPin className="w-3.5 h-3.5 text-[#0284C7]" />
                    <span>{formatItemLocation(inquiryItem) || 'المكان: غير محدد'}</span>
                  </div>
                </div>
                <div className="grid grid-cols-12 gap-3">
                  <div className="col-span-8 space-y-1">
                    <div className="bg-[#12A154] text-white text-center text-xs font-bold py-1">
                      كمية الصنف فى المخازن
                    </div>
                    <table className="w-full text-xs border border-slate-300">
                      <thead className="bg-slate-100 font-bold">
                        <tr>
                          <th className="p-1 text-right">المخزن</th>
                          <th className="p-1 text-center">كمية المخزن</th>
                          <th className="p-1 text-center">محجوزة</th>
                        </tr>
                      </thead>
                      <tbody>
                        {db.warehouses.map((w, wIdx) => (
                          <tr
                            key={w.id}
                            className={`border-t border-slate-200 ${
                              wIdx === 0 ? 'bg-[#12A154] text-white font-semibold' : ''
                            }`}
                          >
                            <td className="p-1 font-semibold">{w.name}</td>
                            <td className="p-1 text-center font-mono-num">
                              {formatMoney(inquiryItem.stockByWarehouse[w.id] ?? 0)}
                            </td>
                            <td className="p-1 text-center font-mono-num">
                              {inquiryItem.reservedByWarehouse[w.id] ?? 0}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="col-span-4 space-y-1.5">
                    <div className="bg-[#12A154] text-white text-center text-xs font-bold py-1">أسعار البيع</div>
                    <div className="space-y-1.5">
                      {[inquiryItem.salePrice, inquiryItem.salePrice2 || 0, inquiryItem.salePrice3 || 0].map(
                        (p, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => {
                              if (selectedEntryItem) setEntryPrice(p);
                              setShowInquiryOverlay(false);
                            }}
                            className="w-full bg-slate-100 hover:bg-emerald-50 border border-slate-300 py-1.5 text-xs font-mono-num font-bold cursor-pointer"
                          >
                            {formatMoney(p)}
                          </button>
                        )
                      )}
                    </div>
                    <div className="text-[11px] font-bold text-slate-600 text-center">سعر البيع</div>
                  </div>
                </div>

                {perms.items.canViewPurchaseCost && (
                  <div className="space-y-1">
                    <div className="bg-[#12A154] text-white text-center text-xs font-bold py-1">أسعار الشراء</div>
                    <div className="max-h-28 overflow-y-auto border border-slate-300">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-100 font-bold">
                          <tr>
                            <th className="p-1 text-center">الوحدة</th>
                            <th className="p-1 text-center">سعر الشراء</th>
                            <th className="p-1 text-center">التاريخ</th>
                            <th className="p-1 text-right">المورد</th>
                          </tr>
                        </thead>
                        <tbody>
                          {inquiryItem.purchaseHistory.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="p-2 text-center text-slate-400">
                                لا يوجد سجل مشتريات
                              </td>
                            </tr>
                          ) : (
                            inquiryItem.purchaseHistory.map((h, i) => (
                              <tr
                                key={i}
                                className={`border-t border-slate-200 ${
                                  i === 0 ? 'bg-[#12A154] text-white font-semibold' : ''
                                }`}
                              >
                                <td className="p-1 text-center">{h.unit}</td>
                                <td className="p-1 text-center font-mono-num">{formatMoney(h.price)}</td>
                                <td className="p-1 text-center font-mono-num">{formatDisplayDate(h.date)}</td>
                                <td className="p-1 text-right">{h.supplierName}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setNewItemModal({ open: true, item: inquiryItem, initName: '' })}
                    className="bg-slate-100 border border-slate-300 px-4 py-1 text-xs font-bold cursor-pointer hover:bg-slate-200"
                  >
                    تعديل
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowInquiryOverlay(false)}
                    className="bg-slate-100 border border-slate-300 px-4 py-1 text-xs font-bold cursor-pointer hover:bg-slate-200"
                  >
                    إخفاء
                  </button>
                </div>
              </div>
            )}

            {/* Main Invoice Lines Data Grid */}
            <div
              className="flex-1 overflow-auto relative"
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setColumnsPopoverOpen(false);
                const menuW = 210;
                const menuH = 230;
                const x = Math.max(8, Math.min(e.clientX, window.innerWidth - menuW - 8));
                const y = Math.max(8, Math.min(e.clientY, window.innerHeight - menuH - 8));
                setGridContextMenu({ x, y, showColumnsSubmenu: false });
              }}
            >
              <table className="min-w-max w-full text-xs border-collapse">
                <thead className="bg-[#12A154] text-white sticky top-0 z-10">
                  <tr>
                    <th className="p-1.5 border-l border-white/20 text-center w-12">
                      <div className="flex items-center justify-center gap-1">
                        <span>م</span>
                        <button
                          type="button"
                          title="الأعمدة الظاهرة (كليك يمين على الجدول)"
                          onClick={(e) => {
                            e.stopPropagation();
                            setGridContextMenu(null);
                            setColumnsPopoverOpen((v) => !v);
                          }}
                          className="p-0.5 rounded-xs bg-white/15 hover:bg-white/30 text-white cursor-pointer"
                        >
                          <Columns3 className="w-3 h-3" />
                        </button>
                      </div>
                    </th>
                    {activeColumns.map((col, cIdx) => {
                      const isLast = cIdx === activeColumns.length - 1 && !db.settings.showShipmentInInvoice;
                      const alignCls =
                        col.align === 'right'
                          ? 'text-right'
                          : col.align === 'left'
                            ? 'text-left'
                            : 'text-center';
                      return (
                        <th
                          key={col.key}
                          className={`p-2 ${alignCls} whitespace-nowrap ${
                            isLast ? '' : 'border-l border-white/20'
                          } ${col.key === 'itemName' ? 'min-w-[180px]' : ''}`}
                        >
                          {col.label}
                        </th>
                      );
                    })}
                    {db.settings.showShipmentInInvoice && (
                      <th className="p-2 border-r border-white/20 text-center whitespace-nowrap">الشحنة</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {lines.length === 0 ? (
                    <tr>
                      <td colSpan={totalVisibleColSpan} className="p-10 text-center text-slate-400 text-sm">
                        {isTransfer
                          ? 'ابحث عن الصنف بالأعلى أو استخدم قائمة اللمس لإضافة أصناف للتحويل'
                          : isStockCount
                            ? 'ابحث عن الصنف بالأعلى لإضافته لجرد المخزن'
                            : isQuote
                              ? 'ابحث عن الصنف بالأعلى أو استخدم قائمة اللمس لإضافة أصناف لعرض الأسعار'
                              : 'ابحث عن الصنف بالأعلى أو استخدم قائمة اللمس لإضافة أصناف للفاتورة'}
                      </td>
                    </tr>
                  ) : (
                    lines.map((line, idx) => {
                      const isSel = line.id === selectedLineId || selectedLineIds.includes(line.id);
                      const itm = itemById.get(line.itemId);
                      const m = lineMetricsById.get(line.id);
                      return (
                        <tr
                          key={line.id}
                          onClick={(e) => {
                            setSelectedLineId(line.id);
                            if (e.ctrlKey || e.metaKey) {
                              setSelectedLineIds((prev) =>
                                prev.includes(line.id) ? prev.filter((id) => id !== line.id) : [...prev, line.id]
                              );
                            } else {
                              setSelectedLineIds([line.id]);
                            }
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (!selectedLineIds.includes(line.id)) {
                              setSelectedLineId(line.id);
                              setSelectedLineIds([line.id]);
                            }
                            setColumnsPopoverOpen(false);
                            const menuW = 210;
                            const menuH = 230;
                            const x = Math.max(8, Math.min(e.clientX, window.innerWidth - menuW - 8));
                            const y = Math.max(8, Math.min(e.clientY, window.innerHeight - menuH - 8));
                            setGridContextMenu({ x, y, showColumnsSubmenu: false });
                          }}
                          className={`cursor-pointer border-b border-slate-200 ${
                            isSel
                              ? 'bg-[#12A154] text-white font-semibold'
                              : idx % 2 === 0
                                ? 'bg-white hover:bg-emerald-50'
                                : 'bg-slate-50 hover:bg-emerald-50'
                          }`}
                        >
                          <td className="p-1.5 text-center font-mono-num">{idx + 1}</td>
                          {activeColumns.map((col) => {
                            const alignCls =
                              col.align === 'right'
                                ? 'text-right'
                                : col.align === 'left'
                                  ? 'text-left'
                                  : 'text-center';
                            const numCls = col.isNumeric ? 'font-mono-num' : '';

                            switch (col.key) {
                              case 'itemCodeNumber':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} font-mono-num`}>
                                    {line.itemCodeNumber}
                                  </td>
                                );
                              case 'itemCode1':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} font-mono-num`}>
                                    {itm?.itemCode1 || '-'}
                                  </td>
                                );
                              case 'itemCode2':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} font-mono-num`}>
                                    {itm?.itemCode2 || '-'}
                                  </td>
                                );
                              case 'barcode':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} font-mono-num`}>
                                    {itm?.barcode || '-'}
                                  </td>
                                );
                              case 'itemName': {
                                const locLabel = formatItemLocation(itm, 'full');
                                const hideLocCols =
                                  !visibleColumns.includes('locationStand') &&
                                  !visibleColumns.includes('locationShelf');
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} font-semibold`}>
                                    <div>{line.itemName}</div>
                                    {hideLocCols && locLabel && (
                                      <div className="text-[10px] font-mono-num opacity-85 flex items-center gap-1">
                                        <MapPin className="w-2.5 h-2.5 shrink-0" />
                                        <span>{locLabel}</span>
                                      </div>
                                    )}
                                    {!visibleColumns.includes('serials') && line.serials.length > 0 && (
                                      <div className="text-[10px] font-mono-num opacity-85">
                                        سيريال: {line.serials.join(' , ')}
                                      </div>
                                    )}
                                  </td>
                                );
                              }
                              case 'locationStand': {
                                const standText = (itm?.locationColumn || '').trim();
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} font-mono-num whitespace-nowrap`}>
                                    {standText ? (
                                      <span
                                        className={`inline-block px-2 py-0.5 text-[11px] font-bold border ${
                                          isSel
                                            ? 'bg-white/20 text-white border-white/40'
                                            : 'bg-sky-50 text-[#0B3C5D] border-sky-200'
                                        }`}
                                      >
                                        {standText}
                                      </span>
                                    ) : (
                                      '—'
                                    )}
                                  </td>
                                );
                              }
                              case 'locationShelf': {
                                const shelfText = (itm?.locationShelf || '').trim();
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} font-mono-num whitespace-nowrap`}>
                                    {shelfText ? (
                                      <span
                                        className={`inline-block px-2 py-0.5 text-[11px] font-bold border ${
                                          isSel
                                            ? 'bg-white/20 text-white border-white/40'
                                            : 'bg-indigo-50 text-indigo-900 border-indigo-200'
                                        }`}
                                      >
                                        {shelfText}
                                      </span>
                                    ) : (
                                      '—'
                                    )}
                                  </td>
                                );
                              }
                              case 'unitName':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} whitespace-nowrap`}>
                                    {line.unitName}
                                  </td>
                                );
                              case 'quantity':
                                return (
                                  <td
                                    key={col.key}
                                    onDoubleClick={() => setQtyModal({ lineId: line.id, value: line.quantity })}
                                    className={`p-1.5 ${alignCls} ${numCls} font-bold`}
                                  >
                                    {formatMoney(line.quantity)}
                                  </td>
                                );
                              case 'unitRatio':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} ${numCls}`}>
                                    {formatMoney(line.unitRatio || 1)}
                                  </td>
                                );
                              case 'availableQty':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} ${numCls}`}>
                                    {formatMoney(line.availableQty)}
                                  </td>
                                );
                              case 'deliveredQty':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} ${numCls}`}>
                                    {formatMoney(m?.deliveredQty ?? line.quantity)}
                                  </td>
                                );
                              case 'price':
                                return (
                                  <td
                                    key={col.key}
                                    onDoubleClick={() => {
                                      if (!isTransfer && (perms.invoices.canEditPrice || isPurchaseSide || isStockCount)) {
                                        setPriceModal({ lineId: line.id, value: line.price });
                                      }
                                    }}
                                    className={`p-1.5 ${alignCls} ${numCls}`}
                                  >
                                    {formatMoney(line.price)}
                                  </td>
                                );
                              case 'grossTotal':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} ${numCls} font-bold`}>
                                    {formatMoney(m?.grossTotal ?? line.quantity * line.price)}
                                  </td>
                                );
                              case 'expiryDate':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} font-mono-num whitespace-nowrap`}>
                                    {line.expiryDate ? formatDisplayDate(line.expiryDate) : '-'}
                                  </td>
                                );
                              case 'discountPercent':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} ${numCls}`}>
                                    {formatMoney(line.discountPercent)}
                                  </td>
                                );
                              case 'discountAmount':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} ${numCls}`}>
                                    {formatMoney(line.discountAmount)}
                                  </td>
                                );
                              case 'distributedDiscount':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} ${numCls}`}>
                                    {formatMoney(m?.distributedDiscount ?? 0)}
                                  </td>
                                );
                              case 'netTotalCol':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} ${numCls} font-bold`}>
                                    {formatMoney(m?.netAfterAllDiscounts ?? line.total)}
                                  </td>
                                );
                              case 'taxPercent':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} ${numCls}`}>
                                    {formatMoney(m?.taxPercent ?? 0)}%
                                  </td>
                                );
                              case 'taxAmount':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} ${numCls}`}>
                                    {formatMoney(m?.taxAmount ?? 0)}
                                  </td>
                                );
                              case 'serials':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} font-mono-num`}>
                                    {line.serials.join(', ') || '-'}
                                  </td>
                                );
                              case 'category':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} whitespace-nowrap`}>
                                    {itm?.category || '-'}
                                  </td>
                                );
                              case 'finalTotal':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} ${numCls} font-bold`}>
                                    {formatMoney(m?.finalTotal ?? line.total)}
                                  </td>
                                );
                              case 'salePrice':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls} ${numCls}`}>
                                    {formatMoney(m?.salePrice ?? line.price)}
                                  </td>
                                );
                              case 'specs':
                                return (
                                  <td key={col.key} className={`p-1.5 ${alignCls}`}>
                                    {m?.specs || '-'}
                                  </td>
                                );
                            }
                          })}
                          {db.settings.showShipmentInInvoice && (
                            <td className="p-1.5 text-center font-mono-num">{line.shipmentCode || '-'}</td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {lines.length > 0 && (
                  <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-800 sticky bottom-0 z-10">
                    <tr>
                      <td className="p-1.5 text-center font-mono-num border-l border-slate-200">{lines.length}</td>
                      {activeColumns.map((col) => {
                        let footerVal = '';
                        if (col.key === 'quantity') footerVal = formatMoney(gridTotals.quantity);
                        else if (col.key === 'deliveredQty') footerVal = formatMoney(gridTotals.deliveredQty);
                        else if (col.key === 'grossTotal') footerVal = formatMoney(gridTotals.grossTotal);
                        else if (col.key === 'discountAmount') footerVal = formatMoney(gridTotals.discountAmount);
                        else if (col.key === 'distributedDiscount')
                          footerVal = formatMoney(gridTotals.distributedDiscount);
                        else if (col.key === 'netTotalCol') footerVal = formatMoney(gridTotals.netTotalCol);
                        else if (col.key === 'taxAmount') footerVal = formatMoney(gridTotals.taxAmount);
                        else if (col.key === 'finalTotal') footerVal = formatMoney(gridTotals.finalTotal);
                        const alignCls =
                          col.align === 'right'
                            ? 'text-right'
                            : col.align === 'left'
                              ? 'text-left'
                              : 'text-center';
                        return (
                          <td
                            key={col.key}
                            className={`p-1.5 ${alignCls} font-mono-num border-l border-slate-200`}
                          >
                            {footerVal}
                          </td>
                        );
                      })}
                      {db.settings.showShipmentInInvoice && <td className="p-1.5" />}
                    </tr>
                  </tfoot>
                )}
              </table>

              {/* Direct Toolbar Popover for Visible Columns */}
              {columnsPopoverOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="fixed top-36 right-8 z-50 w-56 bg-[#F8FAFC] border border-slate-400 shadow-2xl text-xs text-slate-900 select-none"
                >
                  <div className="bg-slate-200 px-2.5 py-1.5 font-bold flex items-center justify-between border-b border-slate-300">
                    <span>الأعمدة الظاهرة ({visibleColumns.length}/24)</span>
                    <button
                      type="button"
                      onClick={() => setColumnsPopoverOpen(false)}
                      className="text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="max-h-[380px] overflow-y-auto py-1 divide-y divide-slate-100">
                    {INVOICE_COLUMNS_DEF.map((col) => {
                      const checked = visibleColumns.includes(col.key);
                      return (
                        <button
                          key={col.key}
                          type="button"
                          onClick={() => toggleColumnVisibility(col.key)}
                          className={`w-full px-2.5 py-1 flex items-center justify-between text-right cursor-pointer transition-colors ${
                            checked ? 'hover:bg-sky-50 font-semibold' : 'hover:bg-sky-100 text-slate-700'
                          }`}
                        >
                          <span>{col.label}</span>
                          <span
                            className={`w-5 h-5 flex items-center justify-center border ${
                              checked
                                ? 'bg-[#93C5FD] border-[#3B82F6] text-slate-900'
                                : 'bg-white border-slate-300 text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="bg-slate-100 border-t border-slate-300 p-1.5 flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={showAllColumns}
                      className="flex-1 bg-white hover:bg-slate-200 border border-slate-300 py-1 font-bold text-[11px] cursor-pointer"
                    >
                      إظهار الكل
                    </button>
                    <button
                      type="button"
                      onClick={resetDefaultColumns}
                      className="flex-1 bg-white hover:bg-slate-200 border border-slate-300 py-1 font-bold text-[11px] cursor-pointer"
                    >
                      الافتراضى
                    </button>
                  </div>
                </div>
              )}

              {/* Right-Click Context Menu matching Sahl Desktop (الأعمدة الظاهرة + قص/نسخ/لصق/حذف/تحديد الكل) */}
              {gridContextMenu && (() => {
                const subW = 210;
                const openSubLeft = gridContextMenu.x > subW + 24;
                const subX = openSubLeft ? gridContextMenu.x - subW + 2 : gridContextMenu.x + 196;
                const maxSubH = Math.min(540, window.innerHeight - 24);
                const subY = Math.max(8, Math.min(gridContextMenu.y, window.innerHeight - maxSubH - 8));
                const hasSelection = getTargetLines().length > 0;
                const canPaste = sharedLineClipboard.length > 0;

                return (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{ left: gridContextMenu.x, top: gridContextMenu.y }}
                    className="fixed z-50 w-52 bg-[#F8FAFC] border border-slate-400 shadow-2xl py-1 text-xs text-slate-900 select-none"
                  >
                    <div
                      onMouseEnter={() =>
                        setGridContextMenu((prev) => (prev ? { ...prev, showColumnsSubmenu: true } : null))
                      }
                      onClick={() =>
                        setGridContextMenu((prev) =>
                          prev ? { ...prev, showColumnsSubmenu: !prev.showColumnsSubmenu } : null
                        )
                      }
                      className="px-2.5 py-1.5 flex items-center justify-between hover:bg-[#93C5FD] cursor-pointer font-semibold"
                    >
                      <span>الأعمدة الظاهرة</span>
                      <ChevronLeft className="w-3.5 h-3.5 text-slate-700" />
                    </div>

                    <div className="my-1 border-t border-slate-300" />

                    <button
                      type="button"
                      disabled={!hasSelection}
                      onMouseEnter={() =>
                        setGridContextMenu((prev) => (prev ? { ...prev, showColumnsSubmenu: false } : null))
                      }
                      onClick={() => {
                        handleCutLines();
                        setGridContextMenu(null);
                      }}
                      className="w-full px-2.5 py-1.5 flex items-center justify-between hover:bg-[#93C5FD] disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <Scissors className="w-3.5 h-3.5 text-slate-600" />
                        <span>قص</span>
                      </span>
                      <span className="text-[11px] font-mono-num text-slate-500">Ctrl+X</span>
                    </button>

                    <button
                      type="button"
                      disabled={!hasSelection}
                      onMouseEnter={() =>
                        setGridContextMenu((prev) => (prev ? { ...prev, showColumnsSubmenu: false } : null))
                      }
                      onClick={() => {
                        handleCopyLines();
                        setGridContextMenu(null);
                      }}
                      className="w-full px-2.5 py-1.5 flex items-center justify-between hover:bg-[#93C5FD] disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <Copy className="w-3.5 h-3.5 text-slate-600" />
                        <span>نسخ</span>
                      </span>
                      <span className="text-[11px] font-mono-num text-slate-500">Ctrl+C</span>
                    </button>

                    <button
                      type="button"
                      disabled={!canPaste}
                      onMouseEnter={() =>
                        setGridContextMenu((prev) => (prev ? { ...prev, showColumnsSubmenu: false } : null))
                      }
                      onClick={() => {
                        handlePasteLines();
                        setGridContextMenu(null);
                      }}
                      className="w-full px-2.5 py-1.5 flex items-center justify-between hover:bg-[#93C5FD] disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <ClipboardPaste className="w-3.5 h-3.5 text-slate-600" />
                        <span>لصق</span>
                      </span>
                      <span className="text-[11px] font-mono-num text-slate-500">Ctrl+V</span>
                    </button>

                    <button
                      type="button"
                      disabled={!hasSelection}
                      onMouseEnter={() =>
                        setGridContextMenu((prev) => (prev ? { ...prev, showColumnsSubmenu: false } : null))
                      }
                      onClick={() => {
                        handleDeleteTargetLines();
                        setGridContextMenu(null);
                      }}
                      className="w-full px-2.5 py-1.5 flex items-center justify-between hover:bg-[#93C5FD] disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                        <span>حذف</span>
                      </span>
                      <span className="text-[11px] font-mono-num text-slate-500">Ctrl+D</span>
                    </button>

                    <button
                      type="button"
                      disabled={lines.length === 0}
                      onMouseEnter={() =>
                        setGridContextMenu((prev) => (prev ? { ...prev, showColumnsSubmenu: false } : null))
                      }
                      onClick={() => {
                        setSelectedLineIds(lines.map((l) => l.id));
                        if (lines[0]) setSelectedLineId(lines[0].id);
                        setGridContextMenu(null);
                      }}
                      className="w-full px-2.5 py-1.5 flex items-center justify-between hover:bg-[#93C5FD] disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <CheckSquare className="w-3.5 h-3.5 text-slate-600" />
                        <span>تحديد الكل</span>
                      </span>
                      <span className="text-[11px] font-mono-num text-slate-500">Ctrl+A</span>
                    </button>

                    {gridContextMenu.showColumnsSubmenu && (
                      <div
                        style={{ left: subX, top: subY, width: subW, maxHeight: maxSubH }}
                        className="fixed z-50 bg-[#F8FAFC] border border-slate-400 shadow-2xl flex flex-col overflow-hidden"
                      >
                        <div className="overflow-y-auto py-1 flex-1">
                          {INVOICE_COLUMNS_DEF.map((col) => {
                            const checked = visibleColumns.includes(col.key);
                            return (
                              <button
                                key={col.key}
                                type="button"
                                onClick={() => toggleColumnVisibility(col.key)}
                                className="w-full px-2.5 py-1 flex items-center justify-between text-right hover:bg-[#93C5FD] cursor-pointer"
                              >
                                <span className={checked ? 'font-semibold text-slate-900' : 'text-slate-700'}>
                                  {col.label}
                                </span>
                                <span
                                  className={`w-5 h-5 flex items-center justify-center ${
                                    checked
                                      ? 'bg-[#93C5FD] border border-[#3B82F6] text-slate-900'
                                      : 'text-transparent'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <div className="bg-slate-100 border-t border-slate-300 p-1 flex items-center justify-between gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={showAllColumns}
                            className="flex-1 bg-white hover:bg-slate-200 border border-slate-300 py-0.5 font-bold text-[11px] cursor-pointer"
                          >
                            الكل
                          </button>
                          <button
                            type="button"
                            onClick={resetDefaultColumns}
                            className="flex-1 bg-white hover:bg-slate-200 border border-slate-300 py-0.5 font-bold text-[11px] cursor-pointer"
                          >
                            الافتراضى
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Touch Menu ("قائمة اللمس") Collapsible Strip (Screenshot 9, 46, 47) */}
          {showTouchMenu && (
            <div className="mt-2 bg-[#E5E7EB] border border-slate-300 p-2 space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-1.5 max-h-36 overflow-y-auto">
                {touchItems.map((itm) => {
                  const locLabel = formatItemLocation(itm, 'compact');
                  return (
                    <button
                      key={itm.id}
                      type="button"
                      onClick={() => selectItemForEntry(itm, true)}
                      className="bg-[#F8FAFC] hover:bg-emerald-50 border border-slate-300 px-2 py-2 text-xs font-bold text-slate-800 cursor-pointer flex flex-col items-center justify-center gap-0.5"
                    >
                      <span className="truncate w-full text-center">{itm.name}</span>
                      {locLabel && (
                        <span className="text-[10px] font-mono-num text-[#0284C7] truncate w-full text-center">
                          {locLabel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={touchQuickAdd}
                    onChange={(e) => setTouchQuickAdd(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#12A154]"
                  />
                  <span>أضف مباشرة بدون السؤال عن الكمية أو السعر</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowTouchMenu(false)}
                  className="bg-white border border-slate-300 px-2 py-0.5 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* GREEN CONTEXT BAR (Warehouse / Transfer Destination / Price List / Safe / Discount / Sales Rep) */}
      <div className="bg-[#12A154] text-white px-3 py-1.5 flex flex-wrap items-center gap-4 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="font-bold">المخزن</span>
          <select
            value={warehouseId}
            onChange={(e) => {
              const nextWh = e.target.value;
              setWarehouseId(nextWh);
              if (!editingId) {
                setLines((prev) =>
                  prev.map((l) => {
                    const itm = db.items.find((i) => i.id === l.itemId);
                    return itm ? { ...l, availableQty: itm.stockByWarehouse[nextWh] ?? 0 } : l;
                  })
                );
              }
            }}
            className="bg-white text-slate-900 px-2 py-1 font-semibold border border-white/30"
          >
            {visibleWarehouses
              .concat(
                warehouseId && !visibleWarehouses.some((w) => w.id === warehouseId)
                  ? db.warehouses.filter((w) => w.id === warehouseId)
                  : []
              )
              .map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
          </select>
          <button
            type="button"
            title={pinnedWarehouseId === warehouseId ? 'إلغاء تثبيت المخزن الافتراضى' : 'تثبيت المخزن الافتراضى'}
            onClick={() => {
              const next = pinnedWarehouseId === warehouseId ? '' : warehouseId;
              setPinnedWarehouseId(next);
              localStorage.setItem('sahl_pinned_warehouse', next);
              showToast(next ? 'تم تثبيت المخزن الافتراضى للفواتير الجديدة' : 'تم إلغاء تثبيت المخزن', 'info');
            }}
            className={`p-1 border cursor-pointer transition-colors ${
              pinnedWarehouseId === warehouseId
                ? 'bg-white text-[#0284C7] border-white shadow-sm'
                : 'bg-white/15 text-white/85 border-white/25 hover:bg-white/25'
            }`}
          >
            <Pin className="w-3.5 h-3.5" />
          </button>
        </div>

        {isTransfer ? (
          <div className="flex items-center gap-1.5">
            <span className="font-bold">تحويل إلى</span>
            <select
              value={toWarehouseId}
              onChange={(e) => setToWarehouseId(e.target.value)}
              className="bg-white text-slate-900 px-2 py-1 font-semibold border border-white/30 min-w-[140px]"
            >
              {db.warehouses
                .filter((w) => w.isActive !== false || w.id === toWarehouseId)
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
            </select>
          </div>
        ) : isStockCount ? null : isPurchaseSide ? (
          <>
            <div className="flex items-center gap-1.5">
              <span className="font-bold">خصم</span>
              <button
                type="button"
                disabled={!perms.invoices.canGiveDiscount}
                onClick={() =>
                  setInvoiceDiscountModal({ amount: invoiceDiscountAmount, percent: invoiceDiscountPercent })
                }
                className="bg-white text-slate-900 px-4 py-1 font-mono-num font-bold min-w-[70px] text-center cursor-pointer hover:bg-yellow-50"
              >
                {formatMoney(invoiceDiscountAmount)}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-bold">الخزينة / السداد</span>
              <select
                value={safeId}
                onChange={(e) => setSafeId(e.target.value)}
                className="bg-white text-slate-900 px-2 py-1 font-semibold border border-white/30"
              >
                {visibleSafes
                  .concat(
                    safeId && !visibleSafes.some((s) => s.id === safeId)
                      ? db.safes.filter((s) => s.id === safeId)
                      : []
                  )
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                title={pinnedSafeId === safeId ? 'إلغاء تثبيت الخزينة الافتراضية' : 'تثبيت الخزينة الافتراضية'}
                onClick={() => {
                  const next = pinnedSafeId === safeId ? '' : safeId;
                  setPinnedSafeId(next);
                  localStorage.setItem('sahl_pinned_safe', next);
                  showToast(next ? 'تم تثبيت الخزينة الافتراضية للفواتير الجديدة' : 'تم إلغاء تثبيت الخزينة', 'info');
                }}
                className={`p-1 border cursor-pointer transition-colors ${
                  pinnedSafeId === safeId
                    ? 'bg-white text-[#0284C7] border-white shadow-sm'
                    : 'bg-white/15 text-white/85 border-white/25 hover:bg-white/25'
                }`}
              >
                <Pin className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-1.5">
              <span className="font-bold">سعر البيع</span>
              <select
                value={priceListIndex}
                onChange={(e) => setPriceListIndex(Number(e.target.value) as 0 | 1 | 2)}
                className="bg-white text-slate-900 px-2 py-1 font-semibold border border-white/30"
              >
                {db.settings.priceListNames.map((name, idx) => (
                  <option key={idx} value={idx}>
                    {name || `قائمة ${idx + 1}`}
                  </option>
                ))}
              </select>
            </div>

            {!isQuote && (
              <div className="flex items-center gap-1.5">
                <span className="font-bold">طريقة السداد</span>
                <select
                  value={safeId}
                  onChange={(e) => setSafeId(e.target.value)}
                  className="bg-white text-slate-900 px-2 py-1 font-semibold border border-white/30"
                >
                  {visibleSafes
                    .concat(
                      safeId && !visibleSafes.some((s) => s.id === safeId)
                        ? db.safes.filter((s) => s.id === safeId)
                        : []
                    )
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  title={pinnedSafeId === safeId ? 'إلغاء تثبيت طريقة السداد الافتراضية' : 'تثبيت طريقة السداد الافتراضية'}
                  onClick={() => {
                    const next = pinnedSafeId === safeId ? '' : safeId;
                    setPinnedSafeId(next);
                    localStorage.setItem('sahl_pinned_safe', next);
                    showToast(next ? 'تم تثبيت طريقة السداد الافتراضية للفواتير الجديدة' : 'تم إلغاء التثبيت', 'info');
                  }}
                  className={`p-1 border cursor-pointer transition-colors ${
                    pinnedSafeId === safeId
                      ? 'bg-white text-[#0284C7] border-white shadow-sm'
                      : 'bg-white/15 text-white/85 border-white/25 hover:bg-white/25'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" />
                </button>
                {initialType === 'sale' &&
                  paymentMethod === 'cash' &&
                  (() => {
                    const chosenSafe = db.safes.find((s) => s.id === safeId);
                    const fee = calculateSafeCommission(chosenSafe, netTotal);
                    if (fee <= 0) return null;
                    return (
                      <span
                        title={`صافى المبلغ بعد خصم العمولة: ${formatMoney(netTotal - fee)}`}
                        className="bg-amber-300 text-slate-900 px-2 py-0.5 text-[11px] font-bold font-mono-num border border-amber-500/40"
                      >
                        عمولة: {formatMoney(fee)}
                      </span>
                    );
                  })()}
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <span className="font-bold">خصم</span>
              <button
                type="button"
                disabled={!perms.invoices.canGiveDiscount}
                onClick={() =>
                  setInvoiceDiscountModal({ amount: invoiceDiscountAmount, percent: invoiceDiscountPercent })
                }
                className="bg-white text-slate-900 px-4 py-1 font-mono-num font-bold min-w-[70px] text-center cursor-pointer hover:bg-yellow-50"
              >
                {formatMoney(invoiceDiscountAmount)}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-bold">مندوب</span>
              <select
                value={salesRepId}
                onChange={(e) => setSalesRepId(e.target.value)}
                className="bg-white text-slate-900 px-2 py-1 font-semibold border border-white/30 min-w-[110px]"
              >
                <option value="">-- بدون --</option>
                {salesReps.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
      </div>

      {/* BOTTOM DARK TOOLBAR (Matching Screenshot 9) */}
      <div className="bg-[#1F2428] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleSave(false, false)}
            className="bg-[#F3F4F6] hover:bg-white text-slate-900 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
            <span>حفظ F9</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (lines.length === 0) {
                showToast('الفاتورة فارغة', 'error');
                return;
              }
              const existingInv = editingId ? db.invoices.find((inv) => inv.id === editingId) : undefined;
              const previewAcc = !isNonFinancial && accountId ? db.accounts.find((a) => a.id === accountId) : undefined;
              const previewPrevBalance = existingInv
                ? existingInv.previousBalance
                : previewAcc
                  ? Number((previewAcc.debit - previewAcc.credit).toFixed(2))
                  : 0;
              const previewCurrBalance = existingInv
                ? existingInv.currentBalance
                : !isNonFinancial && !isQuote && paymentMethod === 'credit' && previewAcc
                  ? Number(
                      (
                        previewPrevBalance +
                        (initialType === 'sale' || initialType === 'purchase_return' ? netTotal : -netTotal)
                      ).toFixed(2)
                    )
                  : previewPrevBalance;
              setPrintPreviewInvoice({
                id: editingId || 'preview',
                invoiceNumber,
                type: initialType,
                date: invoiceDate,
                createdAt: existingInv?.createdAt || new Date().toISOString(),
                accountId: isNonFinancial ? null : accountId,
                accountName: isTransfer
                  ? `${db.warehouses.find((w) => w.id === warehouseId)?.name || 'المخزن'} ← ${
                      db.warehouses.find((w) => w.id === toWarehouseId)?.name || ''
                    }`
                  : isStockCount
                    ? db.warehouses.find((w) => w.id === warehouseId)?.name || 'المخزن'
                    : accountSearch || (isQuote ? 'عميل عرض أسعار' : isPurchaseSide ? 'مورد نقدى' : 'عميل نقدى'),
                paymentMethod: isNonFinancial || isQuote ? 'cash' : paymentMethod,
                warehouseId,
                warehouseName: db.warehouses.find((w) => w.id === warehouseId)?.name || 'المخزن',
                toWarehouseId: isTransfer ? toWarehouseId : undefined,
                toWarehouseName: isTransfer
                  ? db.warehouses.find((w) => w.id === toWarehouseId)?.name || ''
                  : undefined,
                safeId,
                safeName: db.safes.find((s) => s.id === safeId)?.name || 'الخزينة',
                priceListIndex,
                salesRepId: isNonFinancial ? null : salesRepId || null,
                salesRepName: isNonFinancial ? '' : db.accounts.find((a) => a.id === salesRepId)?.name || '',
                reference,
                notes,
                lines,
                subtotal: isNonFinancial ? 0 : subtotal,
                discountAmount: isNonFinancial ? 0 : invoiceDiscountAmount,
                discountPercent: isNonFinancial ? 0 : invoiceDiscountPercent,
                netTotal: isNonFinancial ? 0 : netTotal,
                paidAmount: isNonFinancial || isQuote ? 0 : paymentMethod === 'cash' ? netTotal : 0,
                tenderedAmount: existingInv?.tenderedAmount,
                changeAmount:
                  existingInv?.tenderedAmount !== undefined
                    ? Number((existingInv.tenderedAmount - (isNonFinancial ? 0 : netTotal)).toFixed(2))
                    : undefined,
                previousBalance: previewPrevBalance,
                currentBalance: previewCurrBalance,
                validUntil: isQuote && validUntil ? validUntil : undefined,
                dueDate: !isNonFinancial && !isQuote && paymentMethod === 'credit' && dueDate ? dueDate : undefined,
                username: currentUser.username,
              });
            }}
            className="bg-[#F3F4F6] hover:bg-white text-slate-900 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-700" />
            <span>طباعة F11</span>
          </button>

          <button
            type="button"
            title={isQuote ? 'تصدير عرض الأسعار لملف إكسل' : 'تصدير الفاتورة لملف إكسل'}
            onClick={() => {
              if (lines.length === 0) return;
              exportInvoiceToExcel(
                {
                  id: editingId || 'xls',
                  invoiceNumber,
                  type: initialType,
                  date: invoiceDate,
                  createdAt: new Date().toISOString(),
                  accountId: isNonFinancial ? null : accountId,
                  accountName: isTransfer
                    ? `${db.warehouses.find((w) => w.id === warehouseId)?.name || 'المخزن'} ← ${
                        db.warehouses.find((w) => w.id === toWarehouseId)?.name || ''
                      }`
                    : isStockCount
                      ? db.warehouses.find((w) => w.id === warehouseId)?.name || 'المخزن'
                      : accountSearch || (isQuote ? 'عميل عرض أسعار' : isPurchaseSide ? 'مورد نقدى' : 'عميل نقدى'),
                  paymentMethod: isNonFinancial || isQuote ? 'cash' : paymentMethod,
                  warehouseId,
                  warehouseName: db.warehouses.find((w) => w.id === warehouseId)?.name || 'المخزن',
                  toWarehouseId: isTransfer ? toWarehouseId : undefined,
                  toWarehouseName: isTransfer
                    ? db.warehouses.find((w) => w.id === toWarehouseId)?.name || ''
                    : undefined,
                  safeId,
                  safeName: db.safes.find((s) => s.id === safeId)?.name || 'الخزينة',
                  priceListIndex,
                  salesRepId: isNonFinancial ? null : salesRepId || null,
                  salesRepName: isNonFinancial ? '' : db.accounts.find((a) => a.id === salesRepId)?.name || '',
                  reference,
                  notes,
                  lines,
                  subtotal: isNonFinancial ? 0 : subtotal,
                  discountAmount: isNonFinancial ? 0 : invoiceDiscountAmount,
                  discountPercent: isNonFinancial ? 0 : invoiceDiscountPercent,
                  netTotal: isNonFinancial ? 0 : netTotal,
                  paidAmount: isNonFinancial || isQuote ? 0 : paymentMethod === 'cash' ? netTotal : 0,
                  previousBalance: 0,
                  currentBalance: 0,
                  validUntil: isQuote && validUntil ? validUntil : undefined,
                  username: currentUser.username,
                },
                db.settings
              );
            }}
            className="bg-[#F3F4F6] hover:bg-white text-slate-900 px-2.5 py-1.5 flex items-center justify-center cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
          </button>

          <button
            type="button"
            onClick={() => resetToNew()}
            className="bg-[#F3F4F6] hover:bg-white text-slate-900 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#0284C7]" strokeWidth={3} />
            <span>جديد F10</span>
          </button>

          <button
            type="button"
            disabled={
              editingId
                ? !perms.invoices.canDeleteInvoice
                : lines.length === 0 &&
                  !notes.trim() &&
                  !accountId &&
                  !accountSearch.trim() &&
                  invoiceDiscountAmount === 0
            }
            onClick={() => {
              if (editingId && !perms.invoices.canDeleteInvoice) {
                showToast('ليس لديك صلاحية حذف الفاتورة', 'error');
                return;
              }
              setDeleteInvoiceModal(true);
            }}
            title={
              editingId && !perms.invoices.canDeleteInvoice
                ? 'ليس لديك صلاحية حذف الفاتورة'
                : isQuote
                  ? 'حذف العرض مع رسالة تأكيد'
                  : 'حذف الفاتورة مع رسالة تأكيد'
            }
            className="bg-[#F3F4F6] hover:bg-rose-50 hover:text-rose-700 disabled:opacity-45 disabled:hover:bg-[#F3F4F6] disabled:hover:text-slate-900 disabled:cursor-not-allowed text-slate-900 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4 text-rose-600" strokeWidth={3} />
            <span>{isQuote ? 'حذف العرض' : 'حذف الفاتورة'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openTab(
                'bulk_prices',
                'تعديل أسعار البيع',
                {
                  bulkPriceItemIds:
                    lines.length > 0 ? Array.from(new Set(lines.map((l) => l.itemId))) : undefined,
                },
                true
              )
            }
            className="bg-[#F3F4F6] hover:bg-white text-slate-900 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Tag className="w-4 h-4 text-slate-700" />
            <span>تعديل الأسعار</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const grouped = new Map<string, number>();
              for (const l of lines) {
                grouped.set(l.itemId, (grouped.get(l.itemId) || 0) + Math.max(1, Math.round(l.quantity)));
              }
              openTab(
                'barcode_print',
                'طباعة ملصقات الباركود',
                {
                  barcodeItems: Array.from(grouped.entries()).map(([itemId, quantity]) => ({
                    itemId,
                    quantity,
                  })),
                },
                true
              );
            }}
            className="bg-[#F3F4F6] hover:bg-white text-slate-900 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Barcode className="w-4 h-4 text-slate-700" />
            <span>طباعة الباركود</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowTouchMenu((v) => !v)}
            className={`px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              showTouchMenu ? 'bg-[#0284C7] text-white' : 'bg-[#F3F4F6] hover:bg-white text-slate-900'
            }`}
          >
            <Hand className="w-4 h-4" />
            <span>قائمة اللمس</span>
          </button>

          <button
            type="button"
            onClick={() => closeTab(tabId)}
            className="bg-[#F3F4F6] hover:bg-white text-slate-900 px-4 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Power className="w-4 h-4 text-rose-600" />
            <span>إغلاق</span>
          </button>
        </div>
      </div>

      {/* ================= MODALS ================= */}

      {/* 1. Yellow Unit Picker Modal ("اختر وحدة الصنف" - Screenshot 9) */}
      {unitPicker && (
        <div
          className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4"
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              const curIdx = unitPicker.units.findIndex((u) => u.id === unitPicker.chosenId);
              const nextIdx = Math.min(unitPicker.units.length - 1, Math.max(0, curIdx) + 1);
              setUnitPicker({ ...unitPicker, chosenId: unitPicker.units[nextIdx].id });
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              const curIdx = unitPicker.units.findIndex((u) => u.id === unitPicker.chosenId);
              const prevIdx = Math.max(0, curIdx - 1);
              setUnitPicker({ ...unitPicker, chosenId: unitPicker.units[prevIdx].id });
            } else if (e.key === 'Enter') {
              e.preventDefault();
              const chosen =
                unitPicker.units.find((u) => u.id === unitPicker.chosenId) || unitPicker.units[0];
              const fromTouch = Boolean(unitPicker.directFromTouch);
              const pickedItem = unitPicker.item;
              setUnitPicker(null);
              applyChosenItemUnit(pickedItem, chosen, fromTouch);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setUnitPicker(null);
            }
          }}
        >
          <div className="bg-[#F5B025] w-full max-w-[300px] border border-slate-500 shadow-2xl overflow-hidden">
            <div className="bg-white px-3 py-1.5 flex items-center justify-between text-xs font-semibold">
              <span>اختر وحدة الصنف</span>
              <button onClick={() => setUnitPicker(null)} className="cursor-pointer font-bold">
                ✕
              </button>
            </div>
            <div className="p-4 space-y-3 text-center">
              <h3 className="text-2xl font-bold text-slate-900">اختر وحدة الصنف</h3>
              <div className="bg-white border border-slate-300 divide-y max-h-48 overflow-y-auto">
                {unitPicker.units.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setUnitPicker({ ...unitPicker, chosenId: u.id })}
                    onDoubleClick={() => {
                      const fromTouch = Boolean(unitPicker.directFromTouch);
                      const pickedItem = unitPicker.item;
                      setUnitPicker(null);
                      applyChosenItemUnit(pickedItem, u, fromTouch);
                    }}
                    className={`w-full py-2.5 px-3 text-lg font-bold cursor-pointer ${
                      unitPicker.chosenId === u.id
                        ? 'bg-[#1E88E5] text-white'
                        : 'text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {u.name}
                  </button>
                ))}
              </div>
              <button
                type="button"
                autoFocus
                onClick={() => {
                  const chosen =
                    unitPicker.units.find((u) => u.id === unitPicker.chosenId) || unitPicker.units[0];
                  const fromTouch = Boolean(unitPicker.directFromTouch);
                  const pickedItem = unitPicker.item;
                  setUnitPicker(null);
                  applyChosenItemUnit(pickedItem, chosen, fromTouch);
                }}
                className="w-full bg-[#F3F4F6] hover:bg-white border border-slate-400 py-2 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
                <span>موافق</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Blue Edit Quantity Modal ("أدخل الكمية" - Screenshot 38) */}
      {qtyModal && (
        <BluePromptModal
          title="أدخل الكمية"
          initialValue={qtyModal.value}
          onCancel={() => setQtyModal(null)}
          onConfirm={(val) => {
            const newQty = Math.max(0.01, val);
            setLines((prev) =>
              prev.map((l) => {
                if (l.id !== qtyModal.lineId) return l;
                const gross = newQty * l.price;
                const disc = l.discountPercent > 0 ? (gross * l.discountPercent) / 100 : l.discountAmount;
                const nextTotal = Number(Math.max(0, gross - disc).toFixed(2));
                const nextTaxPct = Math.max(0, Number(l.taxPercent || 0));
                const nextTaxAmt = nextTaxPct > 0 ? Number(((nextTotal * nextTaxPct) / 100).toFixed(2)) : 0;
                const syncDelivered = l.deliveredQty === undefined || l.deliveredQty === l.quantity;
                return {
                  ...l,
                  quantity: newQty,
                  deliveredQty: syncDelivered ? newQty : l.deliveredQty,
                  total: nextTotal,
                  taxAmount: nextTaxAmt,
                };
              })
            );
            setQtyModal(null);
          }}
        />
      )}

      {/* 3. Blue Edit Price Modal ("أدخل السعر الجديد" - Screenshot 40) */}
      {priceModal && (
        <BluePromptModal
          title="أدخل السعر الجديد"
          initialValue={priceModal.value}
          onCancel={() => setPriceModal(null)}
          onConfirm={(val) => {
            const newPrice = Math.max(0, val);
            setLines((prev) =>
              prev.map((l) => {
                if (l.id !== priceModal.lineId) return l;
                const gross = l.quantity * newPrice;
                const disc = l.discountPercent > 0 ? (gross * l.discountPercent) / 100 : l.discountAmount;
                const nextTotal = Number(Math.max(0, gross - disc).toFixed(2));
                const nextTaxPct = Math.max(0, Number(l.taxPercent || 0));
                const nextTaxAmt = nextTaxPct > 0 ? Number(((nextTotal * nextTaxPct) / 100).toFixed(2)) : 0;
                return {
                  ...l,
                  price: newPrice,
                  total: nextTotal,
                  taxAmount: nextTaxAmt,
                };
              })
            );
            setPriceModal(null);
          }}
        />
      )}

      {/* 4. Coral Confirm Delete Line ("هل أنت متأكد ؟" - Screenshot 41) */}
      {deleteLineModal && (
        <CoralConfirmModal
          message="هل أنت متأكد ؟"
          onYes={() => {
            setLines((prev) => prev.filter((l) => l.id !== deleteLineModal));
            setDeleteLineModal(null);
          }}
          onNo={() => setDeleteLineModal(null)}
        />
      )}

      {/* 5. Coral Confirm Delete Invoice (Screenshot 49) */}
      {deleteInvoiceModal && (
        <CoralConfirmModal
          message={
            editingId
              ? isQuote
                ? `هل أنت متأكد من حذف عرض الأسعار رقم #${invoiceNumber} ؟ لن يمكن استرجاعه بعد ذلك !!!`
                : `هل أنت متأكد من حذف الفاتورة رقم #${invoiceNumber} ؟ لن يمكن استرجاعها بعد ذلك !!!`
              : isQuote
                ? `هل أنت متأكد من حذف بيانات عرض الأسعار الحالى رقم #${invoiceNumber} وإفراغ أصنافه ؟`
                : `هل أنت متأكد من حذف الفاتورة الحالية رقم #${invoiceNumber} وإفراغ جميع الأصناف ؟`
          }
          onYes={async () => {
            const targetId = editingId;
            setDeleteInvoiceModal(false);
            if (targetId) {
              await deleteInvoice(targetId);
              resetToNew(undefined, targetId);
            } else {
              resetToNew();
              showToast(isQuote ? 'تم حذف بيانات عرض الأسعار الحالى' : 'تم حذف الفاتورة الحالية', 'info');
            }
          }}
          onNo={() => setDeleteInvoiceModal(false)}
        />
      )}

      {/* 6. Item Other Options Modal ("خيارات أخرى للصنف" - Screenshot 2_cea9405b & 42) */}
      {itemOptionsModal && (() => {
        const modalLine = lines.find((l) => l.id === itemOptionsModal.lineId);
        const modalItem = modalLine ? db.items.find((i) => i.id === modalLine.itemId) : undefined;
        const availableSerials = (modalItem?.serialNumbers || []).filter(
          (s) => s.trim() && !itemOptionsModal.serials.includes(s.trim())
        );
        const knownShipmentCodes = Array.from(
          new Set(
            db.invoices
              .flatMap((inv) => inv.lines)
              .filter((l) => (!modalLine || l.itemId === modalLine.itemId) && l.shipmentCode?.trim())
              .map((l) => l.shipmentCode.trim())
          )
        );
        const addSerialCode = (raw?: string) => {
          const code = (raw !== undefined ? raw : itemOptionsModal.serialInput).trim();
          if (!code) return;
          if (itemOptionsModal.serials.includes(code)) {
            showToast('تم إضافة كود السريال هذا مسبقاً', 'info');
            setItemOptionsModal({ ...itemOptionsModal, serialInput: '' });
            return;
          }
          setItemOptionsModal({
            ...itemOptionsModal,
            serials: [...itemOptionsModal.serials, code],
            serialInput: '',
          });
        };

        return (
          <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4">
            <div className="bg-white w-full max-w-[490px] border border-slate-400 shadow-2xl overflow-hidden">
              <div className="bg-white border-b border-slate-200 px-3 py-1.5 flex items-center justify-between text-xs font-semibold">
                <span>خيارات أخرى للصنف</span>
                <button
                  type="button"
                  onClick={() => setItemOptionsModal(null)}
                  className="cursor-pointer font-bold"
                >
                  ✕
                </button>
              </div>
              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setItemOptionsModal(null)}
                    className="bg-slate-100 hover:bg-slate-200 border border-slate-300 px-3 py-1 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Power className="w-3.5 h-3.5 text-rose-600" />
                    <span>تراجع</span>
                  </button>
                  <h3 className="text-xl font-bold text-[#12A154] truncate text-left">
                    {itemOptionsModal.itemName}
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 border border-slate-200">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">أدخل قيمة الخصم</label>
                    <NumericInput
                      min={0}
                      value={itemOptionsModal.discountAmount}
                      onChange={(val) =>
                        setItemOptionsModal({
                          ...itemOptionsModal,
                          discountAmount: val,
                          discountPercent: 0,
                        })
                      }
                      className="w-full border border-[#3B82F6] bg-white px-2.5 py-1.5 text-sm font-mono-num text-center placeholder:text-slate-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">أو نسبة الخصم %</label>
                    <NumericInput
                      min={0}
                      max={100}
                      value={itemOptionsModal.discountPercent}
                      onChange={(val) =>
                        setItemOptionsModal({
                          ...itemOptionsModal,
                          discountPercent: val,
                          discountAmount: 0,
                        })
                      }
                      className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono-num text-center placeholder:text-slate-400"
                    />
                  </div>
                </div>

                <div className="space-y-2 bg-slate-50 p-3 border border-slate-200">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-slate-700">
                      أدخل أكواد السريال (Serial Numbers) المختلفة لهذه الكمية
                    </label>
                    {modalLine && (
                      <span className="text-[11px] font-mono-num font-bold text-slate-600">
                        {itemOptionsModal.serials.length} / {modalLine.quantity}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      autoFocus
                      value={itemOptionsModal.serialInput}
                      onChange={(e) =>
                        setItemOptionsModal({ ...itemOptionsModal, serialInput: e.target.value })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          addSerialCode();
                        }
                      }}
                      placeholder="امسح الباركود أو اكتب السيريال واضغط Enter..."
                      className="flex-1 border border-[#3B82F6] bg-white px-2.5 py-1 text-xs font-mono-num focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => addSerialCode()}
                      className="bg-white hover:bg-slate-100 border border-slate-300 px-3 py-1 text-xs font-bold cursor-pointer"
                    >
                      أضف الكود
                    </button>
                  </div>

                  <div className="bg-white border border-slate-300 h-24 overflow-y-auto divide-y divide-slate-100 text-xs font-mono-num">
                    {itemOptionsModal.serials.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-slate-400">
                        لا توجد أكواد سيريال مضافة
                      </div>
                    ) : (
                      itemOptionsModal.serials.map((sn, idx) => (
                        <div
                          key={`${sn}-${idx}`}
                          className="px-2.5 py-1 flex items-center justify-between hover:bg-slate-50"
                        >
                          <span className="font-semibold text-slate-800">{sn}</span>
                          <button
                            type="button"
                            title="حذف الكود"
                            onClick={() =>
                              setItemOptionsModal({
                                ...itemOptionsModal,
                                serials: itemOptionsModal.serials.filter((_, i) => i !== idx),
                              })
                            }
                            className="text-slate-400 hover:text-rose-600 px-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  {!isPurchaseSide && availableSerials.length > 0 && (
                    <div className="pt-1">
                      <div className="text-[11px] font-bold text-slate-600 mb-1">
                        سيريالات متاحة بالمخزن (اضغط للإضافة):
                      </div>
                      <div className="flex flex-wrap gap-1 max-h-16 overflow-y-auto">
                        {availableSerials.slice(0, 12).map((sn) => (
                          <button
                            key={sn}
                            type="button"
                            onClick={() => addSerialCode(sn)}
                            className="bg-white hover:bg-sky-50 border border-slate-300 px-2 py-0.5 text-[11px] font-mono-num text-slate-800 cursor-pointer"
                          >
                            + {sn}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2.5 bg-slate-50 p-3 border border-slate-200">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">تم التسليم</label>
                    <NumericInput
                      min={0}
                      value={itemOptionsModal.deliveredQty}
                      onChange={(val) =>
                        setItemOptionsModal({ ...itemOptionsModal, deliveredQty: val })
                      }
                      className="w-full border border-slate-300 bg-white px-2 py-1 text-xs font-mono-num text-center"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">تاريخ الصلاحية</label>
                    <input
                      type="date"
                      value={itemOptionsModal.expiryDate}
                      onChange={(e) =>
                        setItemOptionsModal({ ...itemOptionsModal, expiryDate: e.target.value })
                      }
                      className="w-full border border-slate-300 bg-white px-2 py-1 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">نسبة الضريبة %</label>
                    <NumericInput
                      min={0}
                      max={100}
                      value={itemOptionsModal.taxPercent}
                      onChange={(val) =>
                        setItemOptionsModal({ ...itemOptionsModal, taxPercent: val })
                      }
                      className="w-full border border-slate-300 bg-white px-2 py-1 text-xs font-mono-num text-center"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">مواصفات الصنف</label>
                  <input
                    type="text"
                    value={itemOptionsModal.specs}
                    onChange={(e) =>
                      setItemOptionsModal({ ...itemOptionsModal, specs: e.target.value })
                    }
                    placeholder="اكتب مواصفات أو ملاحظات الصنف بالفاتورة..."
                    className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    الشحنة (أدخل أو اختر كود الشحنة لمتابعة الشحنات)
                  </label>
                  <input
                    type="text"
                    list={`shipment-codes-${tabId}`}
                    value={itemOptionsModal.shipmentCode}
                    onChange={(e) =>
                      setItemOptionsModal({ ...itemOptionsModal, shipmentCode: e.target.value })
                    }
                    className="w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  {knownShipmentCodes.length > 0 && (
                    <datalist id={`shipment-codes-${tabId}`}>
                      {knownShipmentCodes.map((code) => (
                        <option key={code} value={code} />
                      ))}
                    </datalist>
                  )}
                </div>

                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setLines((prev) =>
                        prev.map((l) => {
                          if (l.id !== itemOptionsModal.lineId) return l;
                          const gross = l.quantity * l.price;
                          const disc =
                            itemOptionsModal.discountPercent > 0
                              ? (gross * itemOptionsModal.discountPercent) / 100
                              : itemOptionsModal.discountAmount;
                          const lineTotal = Number(Math.max(0, gross - disc).toFixed(2));
                          const taxPct = Math.max(0, Number(itemOptionsModal.taxPercent) || 0);
                          const taxAmt =
                            taxPct > 0 ? Number(((lineTotal * taxPct) / 100).toFixed(2)) : 0;
                          return {
                            ...l,
                            discountAmount: Number(disc.toFixed(2)),
                            discountPercent: itemOptionsModal.discountPercent,
                            total: lineTotal,
                            deliveredQty: Math.max(0, Number(itemOptionsModal.deliveredQty) || 0),
                            expiryDate: itemOptionsModal.expiryDate || undefined,
                            taxPercent: taxPct,
                            taxAmount: taxAmt,
                            specs: itemOptionsModal.specs.trim() || undefined,
                            serials: itemOptionsModal.serials,
                            shipmentCode: itemOptionsModal.shipmentCode,
                          };
                        })
                      );
                      setItemOptionsModal(null);
                    }}
                    className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-400 px-10 py-2 rounded-full text-sm font-bold flex items-center gap-2 cursor-pointer"
                  >
                    <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
                    <span>موافق</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 7. Invoice Discount Modal ("خصم الفاتورة" - Screenshot 35) */}
      {invoiceDiscountModal && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-[460px] border border-slate-400 shadow-2xl overflow-hidden">
            <div className="bg-white border-b border-slate-200 px-3 py-1.5 flex items-center justify-between text-xs font-semibold">
              <span>خصم</span>
              <button onClick={() => setInvoiceDiscountModal(null)} className="cursor-pointer font-bold">
                ✕
              </button>
            </div>
            <div className="p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-2xl font-bold text-[#0284C7]">خصم الفاتورة</h3>
                <button
                  type="button"
                  onClick={() => setInvoiceDiscountModal(null)}
                  className="bg-slate-100 border border-slate-300 px-4 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Power className="w-3.5 h-3.5 text-rose-600" />
                  <span>تراجع</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4 text-center">
                <div>
                  <label className="block text-xs font-bold text-[#489578] mb-1">أدخل قيمة الخصم</label>
                  <NumericInput
                    min={0}
                    autoFocus
                    value={invoiceDiscountModal.amount}
                    onChange={(amt) => {
                      const pct = subtotal > 0 ? Number(((amt / subtotal) * 100).toFixed(2)) : 0;
                      setInvoiceDiscountModal({ amount: amt, percent: pct });
                    }}
                    className="w-full border-2 border-[#3B82F6] py-2 text-center text-lg font-mono-num placeholder:text-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#489578] mb-1">أو نسبة الخصم %</label>
                  <NumericInput
                    min={0}
                    max={100}
                    value={invoiceDiscountModal.percent}
                    onChange={(pct) => {
                      const amt = Number(((subtotal * pct) / 100).toFixed(2));
                      setInvoiceDiscountModal({ amount: amt, percent: pct });
                    }}
                    className="w-full border border-slate-400 py-2 text-center text-lg font-mono-num placeholder:text-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#489578] mb-1">إجمالى الفاتورة</label>
                  <div className="bg-slate-200 py-2 text-lg font-mono-num font-bold">{formatMoney(subtotal)}</div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#489578] mb-1">الإجمالى بعد الخصم</label>
                  <div className="bg-slate-200 py-2 text-lg font-mono-num font-bold">
                    {formatMoney(Math.max(0, subtotal - invoiceDiscountModal.amount))}
                  </div>
                </div>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setInvoiceDiscountAmount(invoiceDiscountModal.amount);
                    setInvoiceDiscountPercent(invoiceDiscountModal.percent);
                    setInvoiceDiscountModal(null);
                  }}
                  className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-400 px-10 py-2 rounded-full text-sm font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
                  <span>موافق</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 8. Blue Calendar Date Picker Modal (Screenshot 37 / 40) */}
      {calendarModal && (
        <BlueCalendarModal
          initialDate={invoiceDate}
          onConfirm={(nextDate) => {
            setInvoiceDate(nextDate);
            setCalendarModal(false);
          }}
          onCancel={() => setCalendarModal(false)}
        />
      )}

      {/* 9. Find Invoice Modal */}
      {findInvoiceModal !== null && (() => {
        const pool = findInvoiceAllTypes
          ? [...db.invoices]
          : [...sameTypeInvoices];
        const sortedPool = pool.sort((a, b) => {
          if (b.date !== a.date) return b.date.localeCompare(a.date);
          return b.invoiceNumber - a.invoiceNumber;
        });
        const rawQuery = findInvoiceModal.trim();
        const q = rawQuery.replace(/^#/, '').toLowerCase();
        const matchedInvoices = q
          ? sortedPool.filter((inv) => {
              const numStr = String(inv.invoiceNumber);
              const displayDate = formatDisplayDate(inv.date).toLowerCase();
              return (
                numStr.includes(q) ||
                inv.accountName.toLowerCase().includes(q) ||
                inv.reference.toLowerCase().includes(q) ||
                inv.notes.toLowerCase().includes(q) ||
                inv.date.includes(q) ||
                displayDate.includes(q) ||
                String(inv.netTotal).includes(q) ||
                inv.lines.some(
                  (l) =>
                    l.itemName.toLowerCase().includes(q) ||
                    String(l.itemCodeNumber).includes(q)
                )
              );
            })
          : sortedPool;
        const displayedInvoices = matchedInvoices.slice(0, 60);
        const safeHighlightIdx =
          displayedInvoices.length > 0
            ? Math.min(findInvoiceHighlightIdx, displayedInvoices.length - 1)
            : -1;

        const openFoundInvoice = (inv: Invoice) => {
          setFindInvoiceModal(null);
          if (inv.type === initialType) {
            loadInvoice(inv);
          } else {
            openTab(
              'invoice',
              `${getInvoiceTypeLabel(inv.type)} | ${inv.invoiceNumber}`,
              { invoiceType: inv.type, invoiceId: inv.id }
            );
          }
        };

        return (
          <div
            className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4"
            onClick={() => setFindInvoiceModal(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white w-full max-w-3xl border border-slate-500 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            >
              <div className="bg-[#0B3C5D] text-white px-4 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Search className="w-4 h-4 text-sky-300" />
                  <span>
                    بحث عن فاتورة ({findInvoiceAllTypes ? 'جميع الفواتير' : getInvoiceTypeLabel(initialType)})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setFindInvoiceModal(null)}
                  className="text-white/80 hover:text-white cursor-pointer p-0.5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 bg-slate-50 border-b border-slate-300 flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[240px] relative">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    autoFocus
                    value={findInvoiceModal}
                    onChange={(e) => {
                      setFindInvoiceModal(e.target.value);
                      setFindInvoiceHighlightIdx(0);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        setFindInvoiceModal(null);
                      } else if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        if (displayedInvoices.length > 0) {
                          setFindInvoiceHighlightIdx((i) =>
                            Math.min(displayedInvoices.length - 1, i + 1)
                          );
                        }
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setFindInvoiceHighlightIdx((i) => Math.max(0, i - 1));
                      } else if (e.key === 'Enter') {
                        e.preventDefault();
                        const exact = q
                          ? matchedInvoices.find((i) => String(i.invoiceNumber) === q)
                          : undefined;
                        const target =
                          exact ||
                          (safeHighlightIdx >= 0 ? displayedInvoices[safeHighlightIdx] : undefined);
                        if (target) {
                          openFoundInvoice(target);
                        } else {
                          showToast('لم يتم العثور على فاتورة مطابقة', 'error');
                        }
                      }
                    }}
                    placeholder="ابحث برقم الفاتورة، اسم العميل / المورد، التاريخ، الصنف أو الملاحظات..."
                    className="w-full bg-white border border-slate-400 pr-9 pl-3 py-2 text-xs font-semibold focus:outline-none focus:border-[#0284C7]"
                  />
                </div>

                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={findInvoiceAllTypes}
                    onChange={(e) => {
                      setFindInvoiceAllTypes(e.target.checked);
                      setFindInvoiceHighlightIdx(0);
                    }}
                    className="w-3.5 h-3.5 accent-[#0284C7]"
                  />
                  <span>جميع الأنواع</span>
                </label>

                <span className="text-[11px] font-bold text-slate-600 bg-white border border-slate-300 px-2.5 py-1.5">
                  النتائج: <span className="font-mono-num text-[#0B3C5D]">{matchedInvoices.length}</span>
                </span>
              </div>

              <div className="flex-1 overflow-auto bg-white">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                    <tr>
                      <th className="p-2 border-l border-slate-200 text-center w-24">رقم الفاتورة</th>
                      {findInvoiceAllTypes && (
                        <th className="p-2 border-l border-slate-200 text-center w-24">النوع</th>
                      )}
                      <th className="p-2 border-l border-slate-200 text-center w-24">التاريخ</th>
                      <th className="p-2 border-l border-slate-200 text-right">العميل / الحساب</th>
                      <th className="p-2 border-l border-slate-200 text-center w-16">السداد</th>
                      <th className="p-2 border-l border-slate-200 text-center w-16">الأصناف</th>
                      <th className="p-2 text-center w-28">الإجمالى</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedInvoices.length === 0 ? (
                      <tr>
                        <td
                          colSpan={findInvoiceAllTypes ? 7 : 6}
                          className="p-10 text-center text-slate-400 text-sm"
                        >
                          لا توجد فواتير مطابقة للبحث
                        </td>
                      </tr>
                    ) : (
                      displayedInvoices.map((inv, idx) => {
                        const isHi = idx === safeHighlightIdx;
                        const isCurrent = inv.id === editingId;
                        return (
                          <tr
                            key={inv.id}
                            onClick={() => setFindInvoiceHighlightIdx(idx)}
                            onDoubleClick={() => openFoundInvoice(inv)}
                            className={`cursor-pointer border-b border-slate-200 transition-colors ${
                              isHi
                                ? 'bg-[#12A154] text-white font-semibold'
                                : isCurrent
                                  ? 'bg-emerald-50 hover:bg-emerald-100'
                                  : idx % 2 === 0
                                    ? 'bg-white hover:bg-sky-50'
                                    : 'bg-slate-50/70 hover:bg-sky-50'
                            }`}
                          >
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold">
                              #{inv.invoiceNumber}
                            </td>
                            {findInvoiceAllTypes && (
                              <td className="p-2 border-l border-slate-200 text-center">
                                {getInvoiceTypeLabel(inv.type)}
                              </td>
                            )}
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                              {formatDisplayDate(inv.date)}
                            </td>
                            <td className="p-2 border-l border-slate-200 text-right">
                              <div>{inv.accountName || '—'}</div>
                              {inv.notes && (
                                <div className={`text-[10px] truncate max-w-[220px] ${isHi ? 'text-white/85' : 'text-slate-500'}`}>
                                  {inv.notes}
                                </div>
                              )}
                            </td>
                            <td className="p-2 border-l border-slate-200 text-center">
                              {inv.paymentMethod === 'credit' ? 'آجل' : 'نقدى'}
                            </td>
                            <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                              {inv.lines.length}
                            </td>
                            <td className="p-2 text-center font-mono-num font-bold">
                              {formatMoney(inv.netTotal)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="bg-slate-100 border-t border-slate-300 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setFindInvoiceModal(null);
                    openTab('invoices_list', 'الفواتير', undefined, true);
                  }}
                  className="bg-white hover:bg-slate-50 border border-slate-300 px-3 py-1.5 font-bold text-slate-700 cursor-pointer"
                >
                  فتح سجل جميع الفواتير
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safeHighlightIdx < 0}
                    onClick={() => {
                      const target =
                        safeHighlightIdx >= 0 ? displayedInvoices[safeHighlightIdx] : undefined;
                      if (target) openFoundInvoice(target);
                    }}
                    className="bg-[#12A154] hover:bg-[#0E8F4B] disabled:opacity-45 text-white px-5 py-1.5 font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" strokeWidth={3} />
                    <span>فتح الفاتورة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFindInvoiceModal(null)}
                    className="bg-white hover:bg-slate-200 border border-slate-300 px-4 py-1.5 font-bold text-slate-800 cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 10. Change Calculator Modal ("حساب الباقى" - Screenshot 10) */}
      {changeCalcModal && (() => {
        const hasPaidInput = changeCalcModal.paid.trim() !== '';
        const paidNum = hasPaidInput ? Number(changeCalcModal.paid) : 0;
        const diff = Number((paidNum - changeCalcModal.total).toFixed(2));
        const isShort = hasPaidInput && !Number.isNaN(paidNum) && diff < 0;
        return (
          <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4">
            <div className="bg-white w-full max-w-[440px] border border-slate-400 shadow-2xl overflow-hidden">
              <div className="bg-white border-b border-slate-200 px-3 py-1.5 flex items-center justify-between text-xs font-semibold">
                <span>حساب الباقى</span>
                <button onClick={() => setChangeCalcModal(null)} className="cursor-pointer font-bold">
                  ✕
                </button>
              </div>
              <div className="p-6 space-y-4 text-center">
                <div>
                  <div className="text-xs font-bold text-slate-600 mb-1">المبلغ المطلوب من العميل</div>
                  <div className="bg-[#12A154] text-white py-3 text-4xl font-bold font-mono-num">
                    {formatMoney(changeCalcModal.total)}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-600 mb-1">المدفوع من العميل</div>
                  <input
                    type="number"
                    autoFocus
                    value={changeCalcModal.paid}
                    onChange={(e) => setChangeCalcModal({ ...changeCalcModal, paid: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        confirmChangeCalcModal();
                      } else if (e.key === 'Escape') {
                        setChangeCalcModal(null);
                      }
                    }}
                    className="w-full border-2 border-[#3B82F6] py-2.5 text-center text-2xl font-bold font-mono-num"
                  />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-600 mb-1">باقى المبلغ الذى يرد للعميل</div>
                  <div
                    className={`bg-slate-100 border border-slate-300 py-3 font-mono-num ${
                      isShort ? 'text-rose-600' : 'text-slate-900'
                    }`}
                  >
                    <div className="text-2xl font-bold" dir="ltr">
                      {hasPaidInput && !Number.isNaN(paidNum) ? formatMoney(diff) : '0'}
                    </div>
                    {isShort && (
                      <div className="text-[11px] font-bold text-rose-600 mt-0.5">
                        المدفوع أقل من المطلوب (متبقى على العميل: {formatMoney(Math.abs(diff))})
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={confirmChangeCalcModal}
                  className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-400 px-10 py-2 text-sm font-bold cursor-pointer inline-flex items-center gap-2"
                >
                  {changeCalcModal.pendingPrintInvoice && <Printer className="w-4 h-4 text-[#12A154]" />}
                  <span>شكرا</span>
                </button>
                <p className="text-[11px] text-slate-500">
                  {changeCalcModal.pendingPrintInvoice
                    ? 'بعد إدخال المدفوع ومعرفة الباقى اضغط «شكرا» لفتح طباعة الفاتورة فوراً وحساب الرصيد الحالى.'
                    : isShort && changeCalcModal.targetInvoice?.accountId
                      ? 'المتبقى على العميل سيُضاف تلقائياً إلى رصيده الحالى عند الضغط على «شكرا».'
                      : 'أدخل المدفوع لمعرفة الباقى الذى يرد للعميل أو المتبقى عليه.'}
                </p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 11. Credit Purchase / Credit Sale Payment Prompts (Screenshot 24 / 32 / 4_aafaf9ca) */}
      {creditPurchasePrompt && (
        <CoralConfirmModal
          message="هل دفعت للمورد جزء من حساب الفاتورة ؟"
          onYes={() => {
            const p = creditPurchasePrompt;
            setCreditPurchasePrompt(null);
            setCreditVoucherModal({
              voucherType: 'payment',
              accountId: p.accountId,
            });
          }}
          onNo={() => setCreditPurchasePrompt(null)}
        />
      )}

      {creditSalePrompt && (
        <CoralConfirmModal
          message="هل دفع العميل جزء من حساب الفاتورة ؟"
          onYes={() => {
            const p = creditSalePrompt;
            setCreditSalePrompt(null);
            setCreditVoucherModal({
              voucherType: 'receipt',
              accountId: p.accountId,
            });
          }}
          onNo={() => setCreditSalePrompt(null)}
        />
      )}

      {creditVoucherModal && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-[660px] border border-slate-500 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-white border-b border-slate-300 px-3 py-1.5 flex items-center justify-between text-xs font-semibold">
              <span>{creditVoucherModal.voucherType === 'payment' ? 'صرف | جديد' : 'قبض | جديد'}</span>
              <button
                type="button"
                onClick={() => setCreditVoucherModal(null)}
                className="cursor-pointer font-bold text-slate-700 hover:text-rose-600"
              >
                ✕
              </button>
            </div>
            <TreasuryVoucherScreen
              tabId={tabId}
              voucherType={creditVoucherModal.voucherType}
              prefillAccountId={creditVoucherModal.accountId || undefined}
              isModal
              onClose={() => setCreditVoucherModal(null)}
            />
          </div>
        </div>
      )}

      {/* 12. Printable Invoice Modal (renders active Print Template) */}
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
                    onClick={closePrintPreviewModal}
                    className="cursor-pointer font-bold mr-2"
                  >
                    ✕
                  </button>
                </div>
              </div>
              {printSandboxBlocked && (
                <div className="no-print bg-amber-50 border-b border-amber-300 text-amber-900 px-4 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                  <span>
                    إطار المعاينة يمنع نافذة الطباعة المباشرة هنا — اضغط «طباعة» أو «فتح صفحة الطباعة» للانتقال إلى صفحة الطباعة مباشرة.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      openPrintPageInNewTab(printSheetRef.current, {
                        title: `${getInvoiceTypeLabel(printPreviewInvoice.type)} #${printPreviewInvoice.invoiceNumber}`,
                        copies: copiesCount,
                      });
                    }}
                    className="bg-amber-600 hover:bg-amber-700 text-white px-3 py-1 text-xs font-bold cursor-pointer shrink-0"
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
              <div className="no-print bg-slate-100 border-t border-slate-300 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingChangeCalc(null);
                    setPendingCreditPrompt(null);
                    setPrintPreviewInvoice(null);
                    setPreviewTemplateOverride('');
                    setPrintSandboxBlocked(false);
                    openTab('print_templates', 'تصميم نماذج الطباعة', undefined, true);
                  }}
                  className="bg-white hover:bg-slate-50 border border-slate-300 px-3 py-1.5 text-xs font-bold text-[#0284C7] cursor-pointer"
                >
                  تصميم نماذج الطباعة
                </button>
                <div className="flex flex-wrap items-center gap-2">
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
                    className="bg-white hover:bg-slate-50 border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-800 cursor-pointer"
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
                    onClick={closePrintPreviewModal}
                    className="bg-white border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 13. Add / Edit Item Directly From Search */}
      {newItemModal.open && (
        <ItemFormModal
          item={newItemModal.item}
          initialName={newItemModal.initName}
          onSaved={(savedName) => {
            setItemQuery(savedName);
            setShowItemLookup(true);
          }}
          onClose={() => setNewItemModal({ open: false, item: null, initName: '' })}
        />
      )}

      {/* 14. Add / Edit Account Directly From Lookup */}
      {accountFormModal.open && (
        <AccountFormModal
          account={accountFormModal.account}
          initialName={accountFormModal.initName}
          onSave={async (acc, keepOpen) => {
            if (!acc.name.trim()) {
              showToast('يرجى إدخال اسم الحساب', 'error');
              return;
            }
            await saveAccount(acc);
            if (acc.id) setAccountId(acc.id);
            setAccountSearch(acc.name);
            if (!keepOpen) {
              setAccountFormModal({ open: false, account: null, initName: '' });
              setShowAccountLookup(false);
            }
          }}
          onClose={() => setAccountFormModal({ open: false, account: null, initName: '' })}
        />
      )}
    </div>
  );
}

function BlueCalendarModal({
  initialDate,
  onConfirm,
  onCancel,
}: {
  initialDate: string;
  onConfirm: (isoDate: string) => void;
  onCancel: () => void;
}) {
  const parseIso = (iso: string) => {
    const parts = iso.split('-').map(Number);
    if (parts.length === 3 && !parts.some(Number.isNaN)) {
      return new Date(parts[0], parts[1] - 1, parts[2]);
    }
    return new Date();
  };

  const formatIso = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const todayDate = new Date();
  const todayIso = formatIso(todayDate);

  const [selectedIso, setSelectedIso] = useState(initialDate || todayIso);
  const initialParsed = parseIso(initialDate || todayIso);
  const [viewYear, setViewYear] = useState(initialParsed.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialParsed.getMonth());

  const monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  // Sahl calendar header runs Saturday -> Friday
  const dayHeaders = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  // JS getDay(): 0=Sun..6=Sat -> map Sat=0, Sun=1, ..., Fri=6
  const startOffset = (firstOfMonth.getDay() + 1) % 7;
  const gridStart = new Date(viewYear, viewMonth, 1 - startOffset);

  const cells = Array.from({ length: 42 }, (_, idx) => {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + idx);
    return {
      date: d,
      iso: formatIso(d),
      dayNum: d.getDate(),
      inMonth: d.getMonth() === viewMonth,
    };
  });

  const hijriLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('ar-SA-u-ca-islamic', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(parseIso(selectedIso));
    } catch {
      return '';
    }
  }, [selectedIso]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4">
      <div className="bg-[#00A2E8] w-full max-w-[540px] border border-slate-500 shadow-2xl p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
          {/* Right side in RTL: Monthly Calendar Widget */}
          <div className="flex flex-col gap-3">
            <div className="bg-white border border-slate-400 p-2 text-slate-900 select-none" dir="ltr">
              <div className="flex items-center justify-between px-1 pb-2 font-bold text-xs">
                <button
                  type="button"
                  onClick={prevMonth}
                  className="px-2 py-0.5 hover:bg-slate-100 rounded cursor-pointer"
                >
                  ◀
                </button>
                <span>
                  {monthNames[viewMonth]}, {viewYear}
                </span>
                <button
                  type="button"
                  onClick={nextMonth}
                  className="px-2 py-0.5 hover:bg-slate-100 rounded cursor-pointer"
                >
                  ▶
                </button>
              </div>
              <div className="grid grid-cols-7 text-center text-[11px] font-semibold border-b border-slate-200 pb-1 mb-1">
                {dayHeaders.map((dh) => (
                  <div key={dh}>{dh}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 text-center text-xs font-mono-num">
                {cells.map((cell) => {
                  const isSel = cell.iso === selectedIso;
                  const isToday = cell.iso === todayIso;
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => {
                        setSelectedIso(cell.iso);
                        setViewYear(cell.date.getFullYear());
                        setViewMonth(cell.date.getMonth());
                      }}
                      className={`py-1 cursor-pointer transition-colors ${
                        isSel
                          ? 'bg-[#3B82F6] text-white font-bold'
                          : cell.inMonth
                            ? 'text-slate-900 hover:bg-slate-100'
                            : 'text-slate-400 hover:bg-slate-50'
                      } ${isToday ? 'ring-1 ring-inset ring-rose-500' : ''}`}
                    >
                      {cell.dayNum}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedIso(todayIso);
                  setViewYear(todayDate.getFullYear());
                  setViewMonth(todayDate.getMonth());
                }}
                className="w-full mt-2 pt-1.5 border-t border-slate-200 flex items-center justify-center gap-2 text-[11px] font-semibold text-slate-700 hover:text-[#0284C7] cursor-pointer"
              >
                <span className="inline-block w-4 h-2.5 border border-rose-500" />
                <span>
                  Today: {todayDate.getMonth() + 1}/{todayDate.getDate()}/{todayDate.getFullYear()}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onConfirm(selectedIso)}
              className="bg-[#F3F4F6] hover:bg-white border border-slate-400 py-2 text-sm font-bold text-slate-900 cursor-pointer"
            >
              موافق
            </button>
          </div>

          {/* Left side in RTL: Hijri Notice Panel */}
          <div className="flex flex-col gap-3">
            <div className="flex-1 bg-[#F3F4F6] border border-slate-300 p-4 flex flex-col items-center justify-center text-center gap-3">
              <p className="text-xs font-bold text-slate-800 leading-relaxed">
                التقويم الهجرى حيكون هنا .. لو شغلك متوقف على التاريخ الهجرى .. ابعت لنا رسالة فورا من الموقع
              </p>
              {hijriLabel && (
                <div className="text-[11px] font-semibold text-[#0284C7] bg-white border border-slate-200 px-3 py-1">
                  الموافق هجرياً: {hijriLabel}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onCancel}
              className="bg-[#F3F4F6] hover:bg-white border border-slate-400 py-2 text-sm font-bold text-slate-900 cursor-pointer"
            >
              تجاهل
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function BluePromptModal({
  title,
  initialValue,
  onConfirm,
  onCancel,
}: {
  title: string;
  initialValue: number;
  onConfirm: (val: number) => void;
  onCancel: () => void;
}) {
  const [val, setVal] = useState<number>(initialValue);
  return (
    <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4">
      <div className="bg-[#00A2E8] w-full max-w-[540px] border border-slate-500 shadow-2xl overflow-hidden">
        <div className="bg-white px-3 py-1 text-xs font-semibold border-b border-slate-300">{title}</div>
        <div className="p-8 text-center space-y-6">
          <h3 className="text-3xl font-bold text-white">{title}</h3>
          <NumericInput
            min={0}
            autoFocus
            value={val}
            onChange={(num) => setVal(num)}
            onKeyDown={(e) => e.key === 'Enter' && onConfirm(val)}
            className="w-full max-w-sm mx-auto block bg-white px-4 py-2.5 text-xl text-center font-mono-num placeholder:text-slate-400"
          />
          <div className="flex justify-center gap-8">
            <button
              type="button"
              onClick={() => onConfirm(val)}
              className="bg-[#F3F4F6] hover:bg-white border border-slate-400 px-8 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
              <span>موافق</span>
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="bg-[#F3F4F6] hover:bg-white border border-slate-400 px-8 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 text-orange-600" />
              <span>إغلاق</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CoralConfirmModal({
  message,
  onYes,
  onNo,
}: {
  message: string;
  onYes: () => void;
  onNo: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '1') {
        e.preventDefault();
        onYes();
      } else if (e.key === '2' || e.key === '3' || e.key === 'Escape') {
        e.preventDefault();
        onNo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onYes, onNo]);

  return (
    <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4">
      <div className="bg-[#F2796B] w-full max-w-[580px] border border-slate-500 shadow-2xl overflow-hidden">
        <div className="bg-white px-3 py-1 text-xs font-semibold border-b border-slate-300">{message}</div>
        <div className="p-8 text-center space-y-8">
          <h3 className="text-2xl font-bold text-white leading-relaxed">{message}</h3>
          <div className="grid grid-cols-3 gap-4 max-w-md mx-auto">
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={onYes}
                className="w-full bg-[#F3F4F6] hover:bg-white border border-slate-400 py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
                <span>نعم</span>
              </button>
              <span className="text-xs font-bold text-white font-mono-num">1</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={onNo}
                className="w-full bg-[#F3F4F6] hover:bg-white border border-slate-400 py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <X className="w-4 h-4 text-rose-600" strokeWidth={3} />
                <span>لا</span>
              </button>
              <span className="text-xs font-bold text-white font-mono-num">2</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={onNo}
                className="w-full bg-[#F3F4F6] hover:bg-white border border-slate-400 py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 text-orange-600" />
                <span>تراجع</span>
              </button>
              <span className="text-xs font-bold text-white font-mono-num">3</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
