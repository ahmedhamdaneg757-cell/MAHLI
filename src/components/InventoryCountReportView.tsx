import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  FileSpreadsheet,
  MapPin,
  PackageX,
  Power,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { Item, Warehouse } from '../types/sahl';
import {
  exportTableToExcel,
  formatDisplayDate,
  formatMoney,
  matchesItemLocation,
} from '../utils/formatters';
import { triggerReliablePrint } from '../utils/printHelper';
import { getVisibleWarehouses } from '../utils/sahlHelpers';

interface Props {
  tabId: string;
}

type BalanceFilter = 'all' | 'positive' | 'zero' | 'zero_or_negative' | 'low_stock';
type ValuationBasis = 'avg_cost' | 'last_cost' | 'sale_price';
type LocationDisplayMode = 'per_warehouse' | 'grouped';
type SortKey =
  | 'code'
  | 'name'
  | 'category'
  | 'location'
  | 'stand'
  | 'shelf'
  | 'qty'
  | 'unitValue'
  | 'totalValue';

interface InventoryCountRow {
  rowKey: string;
  item: Item;
  warehouse: Warehouse | null;
  locationLabel: string;
  qty: number;
  reservedQty: number;
  unitValue: number;
  totalValue: number;
  saleValue: number;
  status: 'ok' | 'zero' | 'negative' | 'low';
}

function getRowStatus(qty: number, minQuantity: number): 'ok' | 'zero' | 'negative' | 'low' {
  if (qty < 0) return 'negative';
  if (qty === 0) return 'zero';
  if (minQuantity > 0 && qty <= minQuantity) return 'low';
  return 'ok';
}

function getStatusMeta(status: InventoryCountRow['status']) {
  switch (status) {
    case 'negative':
      return {
        label: 'رصيد سالب',
        badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
      };
    case 'zero':
      return {
        label: 'رصيد صفر',
        badgeClass: 'bg-red-50 text-red-700 border-red-200',
      };
    case 'low':
      return {
        label: 'تحت حد الطلب',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
      };
    case 'ok':
    default:
      return {
        label: 'متوفر',
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      };
  }
}

function getItemUnitValue(item: Item, basis: ValuationBasis): number {
  if (basis === 'last_cost') return item.lastPurchasePrice || item.avgPurchasePrice || 0;
  if (basis === 'sale_price') return item.salePrice || 0;
  return item.avgPurchasePrice || item.lastPurchasePrice || 0;
}

export function InventoryCountReportView({ tabId }: Props) {
  const { db, currentUser, closeTab, openTab, saveStockOperation, showToast } = useSahl();

  const perms = currentUser?.permissions;
  const canSeeCost = Boolean(perms?.items.canViewPurchaseCost);
  const canAdjustStock = Boolean(perms?.items.canAdjustStock);

  const [searchQuery, setSearchQuery] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState('');
  const [standFilter, setStandFilter] = useState('');
  const [shelfFilter, setShelfFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [balanceFilter, setBalanceFilter] = useState<BalanceFilter>('all');
  const [valuationBasis, setValuationBasis] = useState<ValuationBasis>(
    canSeeCost ? 'avg_cost' : 'sale_price'
  );
  const [locationMode, setLocationMode] = useState<LocationDisplayMode>('per_warehouse');
  const [includeUnused, setIncludeUnused] = useState(false);
  const [printBlankCountCol, setPrintBlankCountCol] = useState(false);

  // Interactive physical count mode
  const [physicalCountMode, setPhysicalCountMode] = useState(false);
  const [actualCountsMap, setActualCountsMap] = useState<Record<string, string>>({});
  const [countNotes, setCountNotes] = useState('');
  const [postingCount, setPostingCount] = useState(false);

  const [selectedRowKey, setSelectedRowKey] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('code');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const visibleWarehouses = useMemo(() => {
    if (!db) return [];
    return getVisibleWarehouses(db, currentUser, warehouseFilter || undefined);
  }, [db, currentUser, warehouseFilter]);

  const effectiveValuationBasis: ValuationBasis =
    !canSeeCost && valuationBasis !== 'sale_price' ? 'sale_price' : valuationBasis;

  const uniqueLocationStands = useMemo(() => {
    if (!db) return [];
    return Array.from(
      new Set(db.items.map((i) => (i.locationColumn || '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, 'ar', { numeric: true }));
  }, [db]);

  const uniqueLocationShelves = useMemo(() => {
    if (!db) return [];
    return Array.from(
      new Set(db.items.map((i) => (i.locationShelf || '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, 'ar', { numeric: true }));
  }, [db]);

  // Build base inventory rows before balance filter (so KPI counts stay meaningful)
  const baseRows = useMemo<InventoryCountRow[]>(() => {
    if (!db) return [];

    const activeWarehouses =
      warehouseFilter && visibleWarehouses.some((w) => w.id === warehouseFilter)
        ? visibleWarehouses.filter((w) => w.id === warehouseFilter)
        : visibleWarehouses;

    const q = searchQuery.trim().toLowerCase();

    const matchedItems = db.items.filter((itm) => {
      if (itm.isService) return false;
      if (!includeUnused && itm.isUnused) return false;
      if (categoryFilter && itm.category !== categoryFilter) return false;
      if (standFilter && (itm.locationColumn || '').trim() !== standFilter) return false;
      if (shelfFilter && (itm.locationShelf || '').trim() !== shelfFilter) return false;

      if (q) {
        const matchCode = String(itm.codeNumber).toLowerCase().includes(q);
        const matchName = itm.name.toLowerCase().includes(q);
        const matchBarcode = (itm.barcode || '').toLowerCase().includes(q);
        const matchCode1 = (itm.itemCode1 || '').toLowerCase().includes(q);
        const matchCode2 = (itm.itemCode2 || '').toLowerCase().includes(q);
        const matchCat = (itm.category || '').toLowerCase().includes(q);
        const matchLoc = matchesItemLocation(itm, q);
        if (!matchCode && !matchName && !matchBarcode && !matchCode1 && !matchCode2 && !matchCat && !matchLoc) {
          return false;
        }
      }
      return true;
    });

    const effectiveMode: LocationDisplayMode = physicalCountMode ? 'per_warehouse' : locationMode;
    const rows: InventoryCountRow[] = [];

    if (effectiveMode === 'per_warehouse') {
      for (const itm of matchedItems) {
        for (const wh of activeWarehouses) {
          const qty = Number(itm.stockByWarehouse[wh.id] ?? 0);
          const reservedQty = Number(itm.reservedByWarehouse?.[wh.id] ?? 0);
          const unitValue = getItemUnitValue(itm, effectiveValuationBasis);
          rows.push({
            rowKey: `${itm.id}__${wh.id}`,
            item: itm,
            warehouse: wh,
            locationLabel: wh.name,
            qty,
            reservedQty,
            unitValue,
            totalValue: qty * unitValue,
            saleValue: qty * (itm.salePrice || 0),
            status: getRowStatus(qty, itm.minQuantity || 0),
          });
        }
      }
    } else {
      for (const itm of matchedItems) {
        let totalQty = 0;
        let totalReserved = 0;
        const stockedLocations: string[] = [];

        for (const wh of activeWarehouses) {
          const whQty = Number(itm.stockByWarehouse[wh.id] ?? 0);
          const whRes = Number(itm.reservedByWarehouse?.[wh.id] ?? 0);
          totalQty += whQty;
          totalReserved += whRes;
          if (whQty !== 0) {
            stockedLocations.push(
              activeWarehouses.length > 1 ? `${wh.name} (${formatMoney(whQty)})` : wh.name
            );
          }
        }

        const locationLabel =
          activeWarehouses.length === 1
            ? activeWarehouses[0].name
            : stockedLocations.length > 0
              ? stockedLocations.join(' ، ')
              : 'غير متوفر بأي مخزن';

        const unitValue = getItemUnitValue(itm, effectiveValuationBasis);
        rows.push({
          rowKey: `${itm.id}__grouped`,
          item: itm,
          warehouse: activeWarehouses.length === 1 ? activeWarehouses[0] : null,
          locationLabel,
          qty: totalQty,
          reservedQty: totalReserved,
          unitValue,
          totalValue: totalQty * unitValue,
          saleValue: totalQty * (itm.salePrice || 0),
          status: getRowStatus(totalQty, itm.minQuantity || 0),
        });
      }
    }

    return rows;
  }, [
    db,
    visibleWarehouses,
    warehouseFilter,
    searchQuery,
    includeUnused,
    categoryFilter,
    standFilter,
    shelfFilter,
    locationMode,
    physicalCountMode,
    effectiveValuationBasis,
  ]);

  // Apply balance filter & sort
  const filteredRows = useMemo(() => {
    const filtered = baseRows.filter((row) => {
      if (balanceFilter === 'positive') return row.qty > 0;
      if (balanceFilter === 'zero') return row.qty === 0;
      if (balanceFilter === 'zero_or_negative') return row.qty <= 0;
      if (balanceFilter === 'low_stock') return row.status === 'low' || row.status === 'negative';
      return true;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case 'code':
          return (a.item.codeNumber - b.item.codeNumber) * dir;
        case 'name':
          return a.item.name.localeCompare(b.item.name, 'ar') * dir;
        case 'category':
          return (a.item.category || '').localeCompare(b.item.category || '', 'ar') * dir;
        case 'location':
          return a.locationLabel.localeCompare(b.locationLabel, 'ar') * dir;
        case 'stand':
          return (a.item.locationColumn || '')
            .localeCompare(b.item.locationColumn || '', 'ar', { numeric: true }) * dir;
        case 'shelf':
          return (a.item.locationShelf || '')
            .localeCompare(b.item.locationShelf || '', 'ar', { numeric: true }) * dir;
        case 'qty':
          return (a.qty - b.qty) * dir;
        case 'unitValue':
          return (a.unitValue - b.unitValue) * dir;
        case 'totalValue':
          return (a.totalValue - b.totalValue) * dir;
        default:
          return 0;
      }
    });
  }, [baseRows, balanceFilter, sortKey, sortDir]);

  // Summary metrics
  const summary = useMemo(() => {
    const totalRows = filteredRows.length;
    const distinctItems = new Set(filteredRows.map((r) => r.item.id)).size;
    const totalQty = filteredRows.reduce((s, r) => s + r.qty, 0);
    const totalReserved = filteredRows.reduce((s, r) => s + r.reservedQty, 0);
    const totalCurrentValue = filteredRows.reduce((s, r) => s + r.totalValue, 0);
    const totalSaleValue = filteredRows.reduce((s, r) => s + r.saleValue, 0);

    const zeroCountAll = baseRows.filter((r) => r.qty === 0).length;
    const negativeCountAll = baseRows.filter((r) => r.qty < 0).length;
    const lowStockCountAll = baseRows.filter((r) => r.status === 'low').length;
    const positiveCountAll = baseRows.filter((r) => r.qty > 0).length;

    let countedRows = 0;
    let changedRows = 0;
    let netDiffQty = 0;
    let netDiffValue = 0;

    if (physicalCountMode) {
      for (const r of filteredRows) {
        const raw = actualCountsMap[r.rowKey];
        if (raw !== undefined && raw.trim() !== '') {
          const actual = Number(raw);
          if (!Number.isNaN(actual)) {
            countedRows += 1;
            const diff = actual - r.qty;
            if (diff !== 0) {
              changedRows += 1;
              netDiffQty += diff;
              netDiffValue += diff * r.unitValue;
            }
          }
        }
      }
    }

    return {
      totalRows,
      distinctItems,
      totalQty,
      totalReserved,
      totalCurrentValue,
      totalSaleValue,
      zeroCountAll,
      negativeCountAll,
      lowStockCountAll,
      positiveCountAll,
      countedRows,
      changedRows,
      netDiffQty,
      netDiffValue,
    };
  }, [filteredRows, baseRows, physicalCountMode, actualCountsMap]);

  if (!db || !perms) return null;

  const selectedRow =
    filteredRows.find((r) => r.rowKey === selectedRowKey) || filteredRows[0] || null;

  const valuationLabel =
    effectiveValuationBasis === 'last_cost'
      ? 'آخر سعر شراء'
      : effectiveValuationBasis === 'sale_price'
        ? 'سعر البيع'
        : 'متوسط التكلفة';

  const activeWarehouseLabel = warehouseFilter
    ? visibleWarehouses.find((w) => w.id === warehouseFilter)?.name || 'مخزن محدد'
    : 'جميع الأماكن / المخازن';

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const sortArrow = (key: SortKey) => {
    if (sortKey !== key) return '';
    return sortDir === 'asc' ? ' ▲' : ' ▼';
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setWarehouseFilter('');
    setStandFilter('');
    setShelfFilter('');
    setCategoryFilter('');
    setBalanceFilter('all');
    setIncludeUnused(false);
    setValuationBasis(canSeeCost ? 'avg_cost' : 'sale_price');
  };

  const handleEnablePhysicalCount = () => {
    if (!physicalCountMode) {
      setLocationMode('per_warehouse');
      setPhysicalCountMode(true);
    } else {
      setPhysicalCountMode(false);
    }
  };

  const handleFillBookQuantities = () => {
    const next: Record<string, string> = { ...actualCountsMap };
    for (const r of filteredRows) {
      if (next[r.rowKey] === undefined || next[r.rowKey] === '') {
        next[r.rowKey] = String(r.qty);
      }
    }
    setActualCountsMap(next);
    showToast('تم نسخ الأرصدة الدفترية في خانات العد الفعلي الفارغة', 'info');
  };

  const handlePostInventoryCount = async () => {
    if (!canAdjustStock) {
      showToast('ليس لديك صلاحية تنفيذ تسويات وجرد المخزن', 'error');
      return;
    }

    // Group modified rows by warehouseId
    const byWarehouse = new Map<
      string,
      {
        warehouse: Warehouse;
        lines: Array<{
          itemId: string;
          itemName: string;
          systemQty: number;
          actualOrChangeQty: number;
          diffQty: number;
        }>;
      }
    >();

    for (const r of baseRows) {
      if (!r.warehouse) continue;
      const raw = actualCountsMap[r.rowKey];
      if (raw === undefined || raw.trim() === '') continue;
      const actual = Number(raw);
      if (Number.isNaN(actual)) continue;
      const diff = actual - r.qty;
      if (diff === 0) continue;

      const existing = byWarehouse.get(r.warehouse.id) || {
        warehouse: r.warehouse,
        lines: [],
      };
      existing.lines.push({
        itemId: r.item.id,
        itemName: r.item.name,
        systemQty: r.qty,
        actualOrChangeQty: actual,
        diffQty: diff,
      });
      byWarehouse.set(r.warehouse.id, existing);
    }

    if (byWarehouse.size === 0) {
      showToast('لا توجد فروقات مسجلة للترحيل (الكمية الفعلية تطابق الدفترية أو لم تُدخل)', 'error');
      return;
    }

    setPostingCount(true);
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      for (const entry of byWarehouse.values()) {
        await saveStockOperation({
          id: '',
          operationNumber: 0,
          type: 'count',
          date: todayIso,
          fromWarehouseId: entry.warehouse.id,
          fromWarehouseName: entry.warehouse.name,
          notes: countNotes.trim() || `ترحيل جرد فعلي من تقرير الجرد (${formatDisplayDate(todayIso)})`,
          username: currentUser?.username || 'مدير النظام',
          lines: entry.lines,
        });
      }
      setActualCountsMap({});
      setCountNotes('');
      showToast('تم ترحيل فروقات الجرد وتحديث أرصدة المخازن بنجاح');
    } finally {
      setPostingCount(false);
    }
  };

  const handleExportExcel = () => {
    const baseHeaders = [
      'م',
      'الاستاند',
      'الرف',
      'الكود',
      'كود إضافي / باركود',
      'الصنف',
      'التصنيف',
      'المكان (المخزن)',
      'الوحدة',
      'الكمية الحالية',
      `سعر الوحدة (${valuationLabel})`,
      'القيمة الحالية',
      'حالة الرصيد',
    ];

    if (physicalCountMode) {
      baseHeaders.push('العد الفعلي', 'الفرق', 'قيمة الفرق');
    } else if (printBlankCountCol) {
      baseHeaders.push('العد الفعلي', 'ملاحظات');
    }

    const excelRows = filteredRows.map((r, idx) => {
      const secondaryCode = [r.item.itemCode1, r.item.barcode].filter(Boolean).join(' / ');
      const rowValues: Array<string | number> = [
        idx + 1,
        (r.item.locationColumn || '').trim(),
        (r.item.locationShelf || '').trim(),
        r.item.codeNumber,
        secondaryCode,
        r.item.name,
        r.item.category || '',
        r.locationLabel,
        r.item.baseUnit,
        r.qty,
        r.unitValue,
        r.totalValue,
        getStatusMeta(r.status).label,
      ];

      if (physicalCountMode) {
        const raw = actualCountsMap[r.rowKey];
        const hasVal = raw !== undefined && raw.trim() !== '' && !Number.isNaN(Number(raw));
        const actual = hasVal ? Number(raw) : '';
        const diff = hasVal ? Number(raw) - r.qty : '';
        const diffVal = hasVal ? (Number(raw) - r.qty) * r.unitValue : '';
        rowValues.push(actual, diff, diffVal);
      } else if (printBlankCountCol) {
        rowValues.push('', '');
      }
      return rowValues;
    });

    exportTableToExcel(
      `تقرير-جرد-الأصناف-${activeWarehouseLabel}`,
      baseHeaders,
      excelRows
    );
  };

  const handlePrint = () => {
    showToast('جارى تجهيز كشف الجرد للطباعة', 'info');
    triggerReliablePrint({
      title: `تقرير جرد الأصناف والمخزون — ${activeWarehouseLabel}`,
      filename: `inventory-count-${new Date().toISOString().slice(0, 10)}.html`,
      showToast,
    });
  };

  const todayDisplay = formatDisplayDate(new Date().toISOString().slice(0, 10));

  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden p-4 gap-3">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3C5D] flex items-center gap-2.5">
            <ClipboardCheck className="w-7 h-7 text-[#12A154] shrink-0" />
            <span>تقرير جرد الأصناف والمخزون</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            عرض الكود، الصنف، المكان، الكمية الحالية، والقيمة الحالية — مع فلاتر الأرصدة الصفرية وخيار الجرد الفعلي ({todayDisplay})
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
            <span>تصدير إكسل</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="bg-white hover:bg-slate-100 border border-slate-300 px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-700" />
            <span>طباعة</span>
          </button>
          <button
            type="button"
            onClick={() => closeTab(tabId)}
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Power className="w-4 h-4 text-rose-600" />
            <span>إغلاق</span>
          </button>
        </div>
      </div>

      {/* Interactive KPI Summary Strip (Clickable filters) */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 text-xs">
        <button
          type="button"
          onClick={() => setBalanceFilter('all')}
          className={`text-right p-3 border transition-colors cursor-pointer ${
            balanceFilter === 'all'
              ? 'bg-sky-50 border-[#0284C7] ring-1 ring-[#0284C7]'
              : 'bg-slate-50 hover:bg-slate-100 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-slate-600 font-bold mb-1">
            <span>إجمالي السجلات</span>
            <Boxes className="w-4 h-4 text-[#0284C7]" />
          </div>
          <div className="text-lg font-extrabold text-slate-900 font-mono-num">
            {summary.totalRows}
          </div>
          <div className="text-[11px] text-slate-500">
            {summary.distinctItems} صنف فريد · موجب: {summary.positiveCountAll}
          </div>
        </button>

        <div className="text-right p-3 bg-slate-50 border border-slate-200">
          <div className="text-slate-600 font-bold mb-1">إجمالي الكمية الحالية</div>
          <div className="text-lg font-extrabold text-slate-900 font-mono-num">
            {formatMoney(summary.totalQty)}
          </div>
          <div className="text-[11px] text-slate-500">
            {summary.totalReserved > 0
              ? `منها محجوز: ${formatMoney(summary.totalReserved)}`
              : 'إجمالي الرصيد بالمخازن المحددة'}
          </div>
        </div>

        <div className="text-right p-3 bg-emerald-50/70 border border-emerald-200">
          <div className="text-emerald-900 font-bold mb-1">
            القيمة الحالية ({valuationLabel})
          </div>
          <div className="text-lg font-extrabold text-[#0B723A] font-mono-num">
            {formatMoney(summary.totalCurrentValue)}
          </div>
          <div className="text-[11px] text-emerald-800/80">
            {effectiveValuationBasis !== 'sale_price'
              ? `بسعر البيع: ${formatMoney(summary.totalSaleValue)}`
              : 'مقيّم بسعر البيع'}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setBalanceFilter((prev) => (prev === 'zero' ? 'all' : 'zero'))}
          className={`text-right p-3 border transition-colors cursor-pointer ${
            balanceFilter === 'zero'
              ? 'bg-red-50 border-red-500 ring-1 ring-red-400'
              : 'bg-slate-50 hover:bg-red-50/50 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-red-700 font-bold mb-1">
            <span>رصيدها صفر (= 0)</span>
            <PackageX className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-lg font-extrabold text-red-700 font-mono-num">
            {summary.zeroCountAll}
          </div>
          <div className="text-[11px] text-slate-500">
            اضغط لعرض الأصناف الصفرية فقط
          </div>
        </button>

        <button
          type="button"
          onClick={() => setBalanceFilter((prev) => (prev === 'low_stock' ? 'all' : 'low_stock'))}
          className={`text-right p-3 border transition-colors cursor-pointer ${
            balanceFilter === 'low_stock'
              ? 'bg-amber-50 border-amber-500 ring-1 ring-amber-400'
              : 'bg-slate-50 hover:bg-amber-50/50 border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between text-amber-800 font-bold mb-1">
            <span>تحت حد الطلب / سالب</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-lg font-extrabold text-amber-800 font-mono-num">
            {summary.lowStockCountAll + summary.negativeCountAll}
          </div>
          <div className="text-[11px] text-slate-500">
            تحتاج مراجعة أو إعادة طلب
          </div>
        </button>
      </div>

      {/* Filters & Controls Panel */}
      <div className="no-print bg-slate-50 border border-slate-300 p-3 space-y-2.5 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-[minmax(190px,2fr)_minmax(130px,1.3fr)_minmax(115px,1fr)_minmax(110px,1fr)_minmax(125px,1.2fr)_minmax(190px,1.8fr)] gap-2.5 items-end">
          {/* Quick Search */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">بحث (الكود / الصنف / استاند ورف)</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="رقم الصنف، الاسم، الاستاند أو الرف..."
                className="w-full bg-white border border-slate-400 pr-8 pl-7 py-1.5 text-xs focus:outline-none focus:border-[#0284C7]"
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

          {/* Location / Warehouse */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">المكان (المخزن / الفرع)</label>
            <select
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="w-full bg-white border border-slate-400 px-2.5 py-1.5 text-xs"
            >
              <option value="">جميع المخازن</option>
              {visibleWarehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>

          {/* Stand Filter */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">الاستاند</label>
            <select
              value={standFilter}
              onChange={(e) => setStandFilter(e.target.value)}
              className="w-full bg-white border border-slate-400 px-2.5 py-1.5 text-xs"
            >
              <option value="">كل الاستاندات</option>
              {uniqueLocationStands.map((stand) => (
                <option key={stand} value={stand}>
                  استاند: {stand}
                </option>
              ))}
            </select>
          </div>

          {/* Shelf Filter */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">الرف</label>
            <select
              value={shelfFilter}
              onChange={(e) => setShelfFilter(e.target.value)}
              className="w-full bg-white border border-slate-400 px-2.5 py-1.5 text-xs"
            >
              <option value="">كل الرفوف</option>
              {uniqueLocationShelves.map((shelf) => (
                <option key={shelf} value={shelf}>
                  رف: {shelf}
                </option>
              ))}
            </select>
          </div>

          {/* Category */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">التصنيف</label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full bg-white border border-slate-400 px-2.5 py-1.5 text-xs"
            >
              <option value="">كل التصنيفات</option>
              {db.itemCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Balance Filter Dropdown (including Zero Filter!) */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">فلتر الرصيد (الأصناف الصفرية)</label>
            <select
              value={balanceFilter}
              onChange={(e) => setBalanceFilter(e.target.value as BalanceFilter)}
              className="w-full bg-white border border-slate-400 px-2.5 py-1.5 text-xs font-bold text-slate-800"
            >
              <option value="all">جميع الأرصدة (شامل الرصيد صفر)</option>
              <option value="positive">إخفاء الرصيد صفر (المتوفر &gt; 0 فقط)</option>
              <option value="zero">الأصناف التي رصيدها صفر فقط (= 0)</option>
              <option value="zero_or_negative">الأرصدة الصفرية والسالبة (≤ 0)</option>
              <option value="low_stock">تحت حد الطلب / سالب</option>
            </select>
          </div>
        </div>

        {/* Second Controls Row: Quick zero-filter chips + Valuation basis + Location Grouping + Physical Count Mode */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-200">
          <div className="flex flex-wrap items-center gap-3">
            {/* Quick Zero Filter Pills */}
            <div className="flex items-center gap-1 bg-white border border-slate-300 p-0.5">
              {[
                { id: 'all' as const, label: 'الكل' },
                { id: 'positive' as const, label: 'متوفر (> 0)' },
                { id: 'zero' as const, label: 'رصيد صفر (= 0)' },
                { id: 'low_stock' as const, label: 'حد الطلب' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setBalanceFilter(opt.id)}
                  className={`px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                    balanceFilter === opt.id
                      ? opt.id === 'zero'
                        ? 'bg-red-600 text-white'
                        : 'bg-[#0B3C5D] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Valuation Method */}
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-slate-700">تقييم القيمة:</span>
              <select
                value={effectiveValuationBasis}
                onChange={(e) => setValuationBasis(e.target.value as ValuationBasis)}
                className="bg-white border border-slate-300 px-2 py-1 text-[11px] font-bold"
              >
                {canSeeCost && <option value="avg_cost">متوسط سعر الشراء</option>}
                {canSeeCost && <option value="last_cost">آخر سعر شراء</option>}
                <option value="sale_price">سعر البيع</option>
              </select>
            </div>

            {/* Location Display Mode */}
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-slate-700">عرض المكان:</span>
              <select
                value={physicalCountMode ? 'per_warehouse' : locationMode}
                disabled={physicalCountMode}
                onChange={(e) => setLocationMode(e.target.value as LocationDisplayMode)}
                className="bg-white border border-slate-300 px-2 py-1 text-[11px] font-bold disabled:opacity-60"
              >
                <option value="per_warehouse">كل مكان (مخزن) في سطر</option>
                <option value="grouped">مجمع لكل صنف</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={includeUnused}
                onChange={(e) => setIncludeUnused(e.target.checked)}
                className="accent-[#0B3C5D]"
              />
              <span>تضمين غير المستخدم</span>
            </label>

            {!physicalCountMode && (
              <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={printBlankCountCol}
                  onChange={(e) => setPrintBlankCountCol(e.target.checked)}
                  className="accent-[#12A154]"
                />
                <span>إضافة عمود «العد اليدوي» للطباعة</span>
              </label>
            )}

            <button
              type="button"
              onClick={handleEnablePhysicalCount}
              className={`px-3 py-1.5 text-[11px] font-bold border flex items-center gap-1.5 cursor-pointer transition-colors ${
                physicalCountMode
                  ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                  : 'bg-white hover:bg-amber-50 text-slate-800 border-slate-300'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{physicalCountMode ? 'إيقاف وضع الجرد الفعلي' : 'تفعيل وضع الجرد الفعلي'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetFilters}
              title="إعادة ضبط الفلاتر"
              className="bg-white hover:bg-slate-100 border border-slate-300 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة ضبط</span>
            </button>
          </div>
        </div>

        {/* Physical Count Mode Helper Toolbar */}
        {physicalCountMode && (
          <div className="bg-amber-50 border border-amber-300 p-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold text-amber-950">
                وضع الجرد الفعلي مفعل — أدخل الكمية الفعلية الموجودة بالمكان لحساب العجز والزيادة:
              </span>
              <span className="bg-white border border-amber-200 px-2 py-0.5 font-mono-num font-bold text-slate-800">
                تم عد: {summary.countedRows} | فروقات: {summary.changedRows}
              </span>
              {summary.changedRows > 0 && (
                <span
                  className={`px-2 py-0.5 font-mono-num font-bold border ${
                    summary.netDiffValue >= 0
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : 'bg-rose-50 text-rose-800 border-rose-300'
                  }`}
                >
                  صافي فرق القيمة: {summary.netDiffValue > 0 ? '+' : ''}
                  {formatMoney(summary.netDiffValue)}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={countNotes}
                onChange={(e) => setCountNotes(e.target.value)}
                placeholder="ملاحظات محضر الجرد (اختياري)..."
                className="bg-white border border-amber-300 px-2.5 py-1 text-xs w-52 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleFillBookQuantities}
                className="bg-white hover:bg-amber-100 border border-amber-300 px-2.5 py-1 text-[11px] font-bold text-amber-950 cursor-pointer"
              >
                نسخ الدفتري للفارغ
              </button>
              <button
                type="button"
                onClick={() => setActualCountsMap({})}
                className="bg-white hover:bg-slate-100 border border-slate-300 px-2.5 py-1 text-[11px] font-bold text-slate-700 cursor-pointer"
              >
                مسح العد
              </button>
              {canAdjustStock && (
                <button
                  type="button"
                  disabled={postingCount || summary.changedRows === 0}
                  onClick={() => void handlePostInventoryCount()}
                  className="bg-[#12A154] hover:bg-[#0E8F4B] disabled:opacity-50 text-white px-3.5 py-1 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{postingCount ? 'جارى الترحيل...' : 'ترحيل فروقات الجرد للمخزن'}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Main Inventory Table */}
      <div className="flex-1 overflow-auto border border-slate-300 bg-white">
        <table className="w-full text-xs border-collapse">
          <thead className="bg-[#F1F5F9] border-b-2 border-slate-300 font-bold text-slate-800 sticky top-0 z-10 shadow-[0_1px_0_0_#cbd5e1]">
            <tr>
              <th className="px-2.5 py-2.5 border-l border-slate-200 text-center w-11 whitespace-nowrap">م</th>
              <th
                onClick={() => handleSort('stand')}
                className="px-3 py-2.5 border-l border-slate-200 text-center min-w-[95px] whitespace-nowrap cursor-pointer hover:bg-sky-100/70 bg-sky-50/70 text-[#0B3C5D] select-none"
              >
                الاستاند{sortArrow('stand')}
              </th>
              <th
                onClick={() => handleSort('shelf')}
                className="px-3 py-2.5 border-l border-slate-200 text-center min-w-[85px] whitespace-nowrap cursor-pointer hover:bg-indigo-100/70 bg-indigo-50/70 text-indigo-950 select-none"
              >
                الرف{sortArrow('shelf')}
              </th>
              <th
                onClick={() => handleSort('code')}
                className="px-3 py-2.5 border-l border-slate-200 text-center min-w-[135px] whitespace-nowrap cursor-pointer hover:bg-slate-200/70 select-none"
              >
                الكود{sortArrow('code')}
              </th>
              <th
                onClick={() => handleSort('name')}
                className="px-3 py-2.5 border-l border-slate-200 text-right min-w-[210px] whitespace-nowrap cursor-pointer hover:bg-slate-200/70 select-none"
              >
                الصنف{sortArrow('name')}
              </th>
              <th
                onClick={() => handleSort('location')}
                className="px-3 py-2.5 border-l border-slate-200 text-center min-w-[130px] whitespace-nowrap cursor-pointer hover:bg-slate-200/70 select-none"
              >
                المكان (المخزن){sortArrow('location')}
              </th>
              <th className="px-3 py-2.5 border-l border-slate-200 text-center w-24 whitespace-nowrap">
                الوحدة
              </th>
              <th
                onClick={() => handleSort('qty')}
                className="px-3 py-2.5 border-l border-slate-200 text-center min-w-[90px] whitespace-nowrap cursor-pointer hover:bg-slate-200/70 select-none"
              >
                الكمية{sortArrow('qty')}
              </th>
              <th
                onClick={() => handleSort('unitValue')}
                className="px-3 py-2.5 border-l border-slate-200 text-center min-w-[100px] whitespace-nowrap cursor-pointer hover:bg-slate-200/70 select-none"
              >
                سعر الوحدة{sortArrow('unitValue')}
              </th>
              <th
                onClick={() => handleSort('totalValue')}
                className="px-3 py-2.5 border-l border-slate-200 text-center min-w-[115px] whitespace-nowrap cursor-pointer hover:bg-slate-200/70 select-none"
              >
                القيمة الحالية{sortArrow('totalValue')}
              </th>
              <th
                className={`px-3 py-2.5 text-center min-w-[100px] whitespace-nowrap ${
                  physicalCountMode || printBlankCountCol ? 'border-l border-slate-200' : ''
                }`}
              >
                الحالة
              </th>
              {physicalCountMode && (
                <>
                  <th className="px-3 py-2.5 border-l border-slate-200 text-center w-28 whitespace-nowrap bg-amber-50">
                    العد الفعلي
                  </th>
                  <th className="px-3 py-2.5 border-l border-slate-200 text-center w-20 whitespace-nowrap bg-amber-50">
                    الفرق
                  </th>
                  <th className="px-3 py-2.5 text-center w-24 whitespace-nowrap bg-amber-50">
                    قيمة الفرق
                  </th>
                </>
              )}
              {!physicalCountMode && printBlankCountCol && (
                <>
                  <th className="px-3 py-2.5 border-l border-slate-200 text-center w-24 whitespace-nowrap bg-slate-100">
                    العد الفعلي
                  </th>
                  <th className="px-3 py-2.5 text-center w-28 whitespace-nowrap bg-slate-100">ملاحظات</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {filteredRows.length === 0 ? (
              <tr>
                <td
                  colSpan={physicalCountMode ? 14 : printBlankCountCol ? 13 : 11}
                  className="p-10 text-center text-slate-500 text-sm"
                >
                  لا توجد أصناف مطابقة لمعايير البحث والفلتر المحددة.
                </td>
              </tr>
            ) : (
              filteredRows.map((row, idx) => {
                const isSelected = selectedRow?.rowKey === row.rowKey;
                const statusMeta = getStatusMeta(row.status);
                const standText = (row.item.locationColumn || '').trim();
                const shelfText = (row.item.locationShelf || '').trim();

                const rawActual = actualCountsMap[row.rowKey] ?? '';
                const hasActual = rawActual.trim() !== '' && !Number.isNaN(Number(rawActual));
                const actualNum = hasActual ? Number(rawActual) : 0;
                const diffQty = hasActual ? actualNum - row.qty : 0;
                const diffValue = diffQty * row.unitValue;

                return (
                  <tr
                    key={row.rowKey}
                    onClick={() => setSelectedRowKey(row.rowKey)}
                    className={`border-b border-slate-200 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#E6F7EE]'
                        : row.qty === 0
                          ? 'bg-rose-50/35 hover:bg-rose-50/70'
                          : idx % 2 === 0
                            ? 'bg-white hover:bg-slate-50'
                            : 'bg-slate-50/60 hover:bg-slate-100/70'
                    }`}
                  >
                    <td className="px-2.5 py-2 border-l border-slate-200 text-center font-mono-num text-slate-500">
                      {idx + 1}
                    </td>

                    {/* Stand (الاستاند) */}
                    <td className="px-3 py-2 border-l border-slate-200 text-center align-middle bg-sky-50/20">
                      {standText ? (
                        <span className="inline-block bg-sky-50 border border-sky-200 text-[#0B3C5D] px-2.5 py-0.5 text-[11px] font-mono-num font-bold whitespace-nowrap">
                          {standText}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    {/* Shelf (الرف) */}
                    <td className="px-3 py-2 border-l border-slate-200 text-center align-middle bg-indigo-50/20">
                      {shelfText ? (
                        <span className="inline-block bg-indigo-50 border border-indigo-200 text-indigo-900 px-2.5 py-0.5 text-[11px] font-mono-num font-bold whitespace-nowrap">
                          {shelfText}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    {/* Code */}
                    <td className="px-3 py-2 border-l border-slate-200 text-center align-middle">
                      <div className="font-mono-num font-bold text-slate-900 leading-tight">
                        {row.item.codeNumber}
                      </div>
                      {(row.item.itemCode1 || row.item.barcode) && (
                        <div className="text-[10px] font-mono-num text-slate-500 leading-tight mt-0.5 space-y-0.5">
                          {row.item.itemCode1 && <div>{row.item.itemCode1}</div>}
                          {row.item.barcode && <div className="tracking-tight">{row.item.barcode}</div>}
                        </div>
                      )}
                    </td>

                    {/* Item Name */}
                    <td className="px-3 py-2 border-l border-slate-200 text-right align-middle">
                      <div className="font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                        <span>{row.item.name}</span>
                        {row.item.isUnused && (
                          <span className="bg-slate-200 text-slate-700 text-[10px] px-1.5 py-0.2 rounded">
                            غير مستخدم
                          </span>
                        )}
                      </div>
                      {row.item.category && (
                        <div className="text-[10px] text-slate-500 mt-0.5">{row.item.category}</div>
                      )}
                    </td>

                    {/* Warehouse Location */}
                    <td className="px-3 py-2 border-l border-slate-200 text-center align-middle">
                      <div className="inline-flex items-center justify-center gap-1 text-slate-800 font-semibold">
                        <MapPin className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                        <span>{row.locationLabel}</span>
                      </div>
                    </td>

                    {/* Unit */}
                    <td className="px-3 py-2 border-l border-slate-200 text-center text-slate-700 whitespace-nowrap">
                      {row.item.baseUnit}
                    </td>

                    {/* Current Qty */}
                    <td
                      className={`px-3 py-2 border-l border-slate-200 text-center font-mono-num font-extrabold whitespace-nowrap ${
                        row.qty < 0
                          ? 'text-rose-700'
                          : row.qty === 0
                            ? 'text-red-600'
                            : row.status === 'low'
                              ? 'text-amber-700'
                              : 'text-slate-900'
                      }`}
                    >
                      {formatMoney(row.qty)}
                      {row.reservedQty > 0 && (
                        <div className="text-[10px] font-normal text-slate-500">
                          محجوز: {formatMoney(row.reservedQty)}
                        </div>
                      )}
                    </td>

                    {/* Unit Price / Cost */}
                    <td className="px-3 py-2 border-l border-slate-200 text-center font-mono-num text-slate-700 whitespace-nowrap">
                      {formatMoney(row.unitValue)}
                    </td>

                    {/* Current Value */}
                    <td className="px-3 py-2 border-l border-slate-200 text-center font-mono-num font-extrabold text-[#0B723A] whitespace-nowrap">
                      {formatMoney(row.totalValue)}
                    </td>

                    {/* Stock Status */}
                    <td
                      className={`px-3 py-2 text-center whitespace-nowrap ${
                        physicalCountMode || printBlankCountCol ? 'border-l border-slate-200' : ''
                      }`}
                    >
                      <span
                        className={`inline-block px-2 py-0.5 text-[10px] font-bold border ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </td>

                    {/* Interactive Physical Count Columns */}
                    {physicalCountMode && (
                      <>
                        <td
                          className="p-1.5 border-l border-slate-200 text-center bg-amber-50/40"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="number"
                            step="any"
                            value={rawActual}
                            onChange={(e) =>
                              setActualCountsMap((prev) => ({
                                ...prev,
                                [row.rowKey]: e.target.value,
                              }))
                            }
                            placeholder={String(row.qty)}
                            className="w-24 bg-white border border-amber-300 px-2 py-1 text-center font-mono-num text-xs font-bold focus:outline-none focus:border-amber-600"
                          />
                        </td>
                        <td
                          className={`px-3 py-2 border-l border-slate-200 text-center font-mono-num font-extrabold bg-amber-50/40 whitespace-nowrap ${
                            !hasActual || diffQty === 0
                              ? 'text-slate-400'
                              : diffQty > 0
                                ? 'text-emerald-700'
                                : 'text-rose-700'
                          }`}
                        >
                          {hasActual ? `${diffQty > 0 ? '+' : ''}${formatMoney(diffQty)}` : '—'}
                        </td>
                        <td
                          className={`px-3 py-2 text-center font-mono-num font-bold bg-amber-50/40 whitespace-nowrap ${
                            !hasActual || diffValue === 0
                              ? 'text-slate-400'
                              : diffValue > 0
                                ? 'text-emerald-700'
                                : 'text-rose-700'
                          }`}
                        >
                          {hasActual
                            ? `${diffValue > 0 ? '+' : ''}${formatMoney(diffValue)}`
                            : '—'}
                        </td>
                      </>
                    )}

                    {/* Blank Print Columns */}
                    {!physicalCountMode && printBlankCountCol && (
                      <>
                        <td className="p-2 border-l border-slate-200 bg-slate-50/50" />
                        <td className="p-2 bg-slate-50/50" />
                      </>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
          {filteredRows.length > 0 && (
            <tfoot className="bg-[#F1F5F9] border-t-2 border-slate-300 font-extrabold text-slate-900 sticky bottom-0 z-10 shadow-[0_-1px_0_0_#cbd5e1]">
              <tr>
                <td colSpan={7} className="px-3 py-2.5 border-l border-slate-200 text-right">
                  الإجمالي ({summary.totalRows} سجل · {summary.distinctItems} صنف)
                </td>
                <td className="px-3 py-2.5 border-l border-slate-200 text-center font-mono-num whitespace-nowrap">
                  {formatMoney(summary.totalQty)}
                </td>
                <td className="px-3 py-2.5 border-l border-slate-200 text-center text-slate-400">—</td>
                <td className="px-3 py-2.5 border-l border-slate-200 text-center font-mono-num text-[#0B723A] whitespace-nowrap">
                  {formatMoney(summary.totalCurrentValue)}
                </td>
                <td
                  colSpan={physicalCountMode ? 4 : printBlankCountCol ? 3 : 1}
                  className="px-3 py-2.5 text-center text-[11px] text-slate-500"
                >
                  {valuationLabel}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Footer Totals & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-1 text-xs">
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-700">عدد السجلات:</span>
            <span className="bg-slate-100 border border-slate-300 px-3 py-1 font-mono-num font-bold text-slate-900">
              {summary.totalRows}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-700">إجمالي الكمية:</span>
            <span className="bg-slate-100 border border-slate-300 px-4 py-1 font-mono-num font-bold text-slate-900">
              {formatMoney(summary.totalQty)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-700">إجمالي القيمة الحالية ({valuationLabel}):</span>
            <span className="bg-emerald-50 border border-emerald-300 px-4 py-1 font-mono-num font-extrabold text-[#0B723A]">
              {formatMoney(summary.totalCurrentValue)}
            </span>
          </div>
        </div>

        {selectedRow && (
          <div className="no-print flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                openTab(
                  'reports',
                  `تقرير حركة الصنف | ${selectedRow.item.name}`,
                  { reportType: 'item_movement', itemId: selectedRow.item.id },
                  false
                )
              }
              className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-4 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ClipboardList className="w-4 h-4 text-[#0284C7]" />
              <span>حركة الصنف: {selectedRow.item.name}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
