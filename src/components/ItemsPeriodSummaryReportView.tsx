import React, { useMemo, useState } from 'react';
import {
  ClipboardList,
  FileSpreadsheet,
  Power,
  Printer,
  Search,
  X,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { Item } from '../types/sahl';
import {
  exportTableToExcel,
  formatDisplayDate,
  formatMoney,
  matchesItemLocation,
} from '../utils/formatters';
import { triggerReliablePrint } from '../utils/printHelper';

interface Props {
  tabId: string;
}

type PeriodPreset = 'today' | 'week' | 'month' | 'prev_month' | 'year' | 'all' | 'custom';
type SortKey =
  | 'codeNumber'
  | 'name'
  | 'category'
  | 'openingQty'
  | 'purchaseQty'
  | 'saleReturnQty'
  | 'saleQty'
  | 'purchaseReturnQty'
  | 'adjustNetQty'
  | 'endingQty'
  | 'endingValue'
  | 'salesValue';

interface ItemPeriodRow {
  item: Item;
  codeDisplay: string;
  openingQty: number;
  purchaseQty: number;
  saleReturnQty: number;
  transferInQty: number;
  saleQty: number;
  purchaseReturnQty: number;
  transferOutQty: number;
  adjustQty: number;
  adjustNetQty: number;
  endingQty: number;
  unitCost: number;
  endingValue: number;
  salesValue: number;
  purchasesValue: number;
  isLowStock: boolean;
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function ItemsPeriodSummaryReportView({ tabId }: Props) {
  const { db, currentUser, closeTab, openTab, showToast } = useSahl();

  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 8)}01`;

  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('month');
  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(today);
  const [warehouseFilter, setWarehouseFilter] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [manufacturerFilter, setManufacturerFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyActiveOrStocked, setOnlyActiveOrStocked] = useState(false);
  const [includeUnused, setIncludeUnused] = useState(false);
  const [costMethod, setCostMethod] = useState<'avg' | 'last'>('avg');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('codeNumber');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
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

  const uniqueBrands = useMemo(() => {
    if (!db) return [];
    return Array.from(new Set(db.items.map((i) => i.brand || '').filter(Boolean)));
  }, [db]);

  const uniqueManufacturers = useMemo(() => {
    if (!db) return [];
    return Array.from(new Set(db.items.map((i) => i.manufacturer || '').filter(Boolean)));
  }, [db]);

  const rows = useMemo<ItemPeriodRow[]>(() => {
    if (!db) return [];
    const q = searchQuery.trim().toLowerCase();

    const computed = db.items
      .filter((itm) => {
        if (itm.isService) return false;
        if (!includeUnused && itm.isUnused) return false;
        if (catFilter && itm.category !== catFilter) return false;
        if (brandFilter && (itm.brand || '') !== brandFilter) return false;
        if (manufacturerFilter && (itm.manufacturer || '') !== manufacturerFilter) return false;
        if (q) {
          const hit =
            itm.name.toLowerCase().includes(q) ||
            (itm.itemCode1 || '').toLowerCase().includes(q) ||
            (itm.itemCode2 || '').toLowerCase().includes(q) ||
            (itm.barcode || '').toLowerCase().includes(q) ||
            String(itm.codeNumber).includes(q) ||
            (itm.category || '').toLowerCase().includes(q) ||
            matchesItemLocation(itm, q);
          if (!hit) return false;
        }
        return true;
      })
      .map((itm) => {
        const currentStock = warehouseFilter
          ? itm.stockByWarehouse[warehouseFilter] ?? 0
          : Object.values(itm.stockByWarehouse).reduce((a, b) => a + b, 0);

        let netFromStartToNow = 0;
        let purchaseQty = 0;
        let saleReturnQty = 0;
        let transferInQty = 0;
        let saleQty = 0;
        let purchaseReturnQty = 0;
        let transferOutQty = 0;
        let adjustQty = 0;
        let salesValue = 0;
        let purchasesValue = 0;

        for (const inv of db.invoices) {
          const isFromOrAfterStart = inv.date >= fromDate;
          const isInPeriod = inv.date >= fromDate && inv.date <= toDate;

          if (inv.type === 'transfer') {
            for (const l of inv.lines) {
              if (l.itemId !== itm.id) continue;
              const qty = l.quantity * (l.unitRatio || 1);
              let delta = 0;
              let inTr = 0;
              let outTr = 0;
              if (!warehouseFilter) {
                delta = 0;
              } else if (inv.warehouseId === warehouseFilter) {
                outTr = qty;
                delta = -qty;
              } else if (inv.toWarehouseId === warehouseFilter) {
                inTr = qty;
                delta = qty;
              }
              if (isFromOrAfterStart) netFromStartToNow += delta;
              if (isInPeriod) {
                transferInQty += inTr;
                transferOutQty += outTr;
              }
            }
            continue;
          }

          if (warehouseFilter && inv.warehouseId !== warehouseFilter) continue;

          for (const l of inv.lines) {
            if (l.itemId !== itm.id) continue;
            const qty = l.quantity * (l.unitRatio || 1);

            if (inv.type === 'stock_count') {
              const delta = qty - (l.availableQty ?? 0);
              if (isFromOrAfterStart) netFromStartToNow += delta;
              if (isInPeriod) adjustQty += delta;
              continue;
            }

            if (inv.type === 'purchase') {
              if (isFromOrAfterStart) netFromStartToNow += qty;
              if (isInPeriod) {
                purchaseQty += qty;
                purchasesValue += l.total;
              }
            } else if (inv.type === 'sale_return') {
              if (isFromOrAfterStart) netFromStartToNow += qty;
              if (isInPeriod) {
                saleReturnQty += qty;
                salesValue -= l.total;
              }
            } else if (inv.type === 'sale') {
              if (isFromOrAfterStart) netFromStartToNow -= qty;
              if (isInPeriod) {
                saleQty += qty;
                salesValue += l.total;
              }
            } else if (inv.type === 'purchase_return') {
              if (isFromOrAfterStart) netFromStartToNow -= qty;
              if (isInPeriod) {
                purchaseReturnQty += qty;
                purchasesValue -= l.total;
              }
            }
          }
        }

        for (const op of db.stockOperations) {
          const isFromOrAfterStart = op.date >= fromDate;
          const isInPeriod = op.date >= fromDate && op.date <= toDate;

          for (const l of op.lines) {
            if (l.itemId !== itm.id) continue;
            let delta = 0;
            let inTr = 0;
            let outTr = 0;
            let adj = 0;

            if (op.type === 'transfer') {
              if (!warehouseFilter) {
                delta = 0;
              } else if (op.fromWarehouseId === warehouseFilter) {
                outTr = Math.abs(l.actualOrChangeQty);
                delta = -outTr;
              } else if (op.toWarehouseId === warehouseFilter) {
                inTr = Math.abs(l.actualOrChangeQty);
                delta = inTr;
              }
            } else {
              if (warehouseFilter && op.fromWarehouseId !== warehouseFilter) continue;
              delta = l.diffQty;
              adj = l.diffQty;
            }

            if (isFromOrAfterStart) netFromStartToNow += delta;
            if (isInPeriod) {
              transferInQty += inTr;
              transferOutQty += outTr;
              adjustQty += adj;
            }
          }
        }

        const openingQty = currentStock - netFromStartToNow;
        const adjustNetQty = transferInQty - transferOutQty + adjustQty;
        const endingQty =
          openingQty +
          purchaseQty +
          saleReturnQty -
          saleQty -
          purchaseReturnQty +
          adjustNetQty;

        const unitCost = costMethod === 'last' ? itm.lastPurchasePrice : itm.avgPurchasePrice;
        const endingValue = endingQty * unitCost;
        const codeDisplay = itm.itemCode1 || itm.barcode || String(itm.codeNumber);

        return {
          item: itm,
          codeDisplay,
          openingQty,
          purchaseQty,
          saleReturnQty,
          transferInQty,
          saleQty,
          purchaseReturnQty,
          transferOutQty,
          adjustQty,
          adjustNetQty,
          endingQty,
          unitCost,
          endingValue,
          salesValue,
          purchasesValue,
          isLowStock: itm.minQuantity > 0 && endingQty <= itm.minQuantity,
        };
      })
      .filter((r) => {
        if (!onlyActiveOrStocked) return true;
        return (
          r.openingQty !== 0 ||
          r.purchaseQty !== 0 ||
          r.saleReturnQty !== 0 ||
          r.saleQty !== 0 ||
          r.purchaseReturnQty !== 0 ||
          r.adjustNetQty !== 0 ||
          r.endingQty !== 0
        );
      });

    computed.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') cmp = a.item.name.localeCompare(b.item.name, 'ar');
      else if (sortKey === 'category')
        cmp = (a.item.category || '').localeCompare(b.item.category || '', 'ar');
      else if (sortKey === 'codeNumber') cmp = a.item.codeNumber - b.item.codeNumber;
      else cmp = Number(a[sortKey]) - Number(b[sortKey]);
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return computed;
  }, [
    db,
    searchQuery,
    includeUnused,
    catFilter,
    brandFilter,
    manufacturerFilter,
    warehouseFilter,
    fromDate,
    toDate,
    costMethod,
    onlyActiveOrStocked,
    sortKey,
    sortDir,
  ]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => {
        acc.openingQty += r.openingQty;
        acc.purchaseQty += r.purchaseQty;
        acc.saleReturnQty += r.saleReturnQty;
        acc.saleQty += r.saleQty;
        acc.purchaseReturnQty += r.purchaseReturnQty;
        acc.adjustNetQty += r.adjustNetQty;
        acc.endingQty += r.endingQty;
        acc.endingValue += r.endingValue;
        acc.salesValue += r.salesValue;
        acc.purchasesValue += r.purchasesValue;
        return acc;
      },
      {
        openingQty: 0,
        purchaseQty: 0,
        saleReturnQty: 0,
        saleQty: 0,
        purchaseReturnQty: 0,
        adjustNetQty: 0,
        endingQty: 0,
        endingValue: 0,
        salesValue: 0,
        purchasesValue: 0,
      }
    );
  }, [rows]);

  if (!db || !perms) return null;

  const selectedRow = rows.find((r) => r.item.id === selectedItemId) || rows[0] || null;
  const activeWarehouseName = warehouseFilter
    ? db.warehouses.find((w) => w.id === warehouseFilter)?.name || ''
    : 'جميع المخازن';

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'codeNumber' || key === 'name' || key === 'category' ? 'asc' : 'desc');
    }
  };

  const sortIndicator = (key: SortKey) => {
    if (sortKey !== key) return '';
    return sortDir === 'asc' ? ' ▲' : ' ▼';
  };

  const handleExportExcel = () => {
    const headers = [
      'م',
      'الاستاند',
      'الرف',
      'رقم الصنف',
      'كود الصنف',
      'الباركود',
      'اسم الصنف',
      'التصنيف',
      'الوحدة',
      'أول المدة',
      'الوارد (شراء)',
      'مرتجع مبيعات',
      'المنصرف (بيع)',
      'مرتجع مشتريات',
      'تحويلات / تسويات',
      'رصيد آخر المدة',
      'الحد الأدنى',
      'سعر البيع',
      'صافى المبيعات (قيمة)',
      ...(canSeeCost ? ['سعر التكلفة', 'قيمة آخر المدة', 'صافى المشتريات (قيمة)'] : []),
    ];

    const dataRows = rows.map((r, idx) => [
      idx + 1,
      (r.item.locationColumn || '').trim(),
      (r.item.locationShelf || '').trim(),
      r.item.codeNumber,
      r.item.itemCode1 || '',
      r.item.barcode || '',
      r.item.name,
      r.item.category || '',
      r.item.baseUnit,
      r.openingQty,
      r.purchaseQty,
      r.saleReturnQty,
      r.saleQty,
      r.purchaseReturnQty,
      r.adjustNetQty,
      r.endingQty,
      r.item.minQuantity || 0,
      r.item.salePrice,
      r.salesValue,
      ...(canSeeCost ? [r.unitCost, r.endingValue, r.purchasesValue] : []),
    ]);

    dataRows.push([
      '',
      '',
      '',
      '',
      '',
      '',
      'الإجمالى',
      '',
      '',
      totals.openingQty,
      totals.purchaseQty,
      totals.saleReturnQty,
      totals.saleQty,
      totals.purchaseReturnQty,
      totals.adjustNetQty,
      totals.endingQty,
      '',
      '',
      totals.salesValue,
      ...(canSeeCost ? ['', totals.endingValue, totals.purchasesValue] : []),
    ]);

    exportTableToExcel(
      `تقرير-حركة-الأصناف-خلال-مدة-${fromDate}-to-${toDate}`,
      headers,
      dataRows
    );
    showToast('تم تصدير التقرير لإكسل');
  };

  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden p-4 gap-3">
      {/* Print-only Header */}
      <div className="hidden print:block border-b-2 border-slate-800 pb-2 mb-2">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">{db.settings.projectName}</h1>
            <div className="text-sm font-bold text-[#00A2E8]">تقرير حركة الأصناف خلال مدة</div>
          </div>
          <div className="text-xs text-left font-mono-num">
            <div>
              الفترة: {formatDisplayDate(fromDate)} إلى {formatDisplayDate(toDate)}
            </div>
            <div>المخزن: {activeWarehouseName}</div>
          </div>
        </div>
      </div>

      {/* Screen Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#00A2E8]">
            تقرير حركة الأصناف خلال مدة
          </h1>
          <span className="text-xs font-semibold text-slate-600 bg-slate-100 border border-slate-300 px-2.5 py-1 font-mono-num">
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
          {/* Row 1: Period + From + To + Warehouse */}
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

            <div className="flex items-center gap-1.5">
              <label className="font-bold text-slate-700">المخزن</label>
              <select
                value={warehouseFilter}
                onChange={(e) => setWarehouseFilter(e.target.value)}
                className="border border-slate-400 px-2.5 py-1 bg-white min-w-[150px]"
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
                  title="مسح اختيار المخزن"
                  className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5 text-slate-600" />
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Search + Category + Brand + Manufacturer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <div>
              <label className="block font-bold text-slate-700 mb-0.5">بحث بالصنف / الكود</label>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="اسم الصنف / كود / رقم / باركود..."
                className="w-full border border-slate-400 px-2.5 py-1 bg-white"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-0.5">التصنيف</label>
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="w-full border border-slate-400 px-2 py-1 bg-white"
              >
                <option value="">جميع التصنيفات</option>
                {db.itemCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-0.5">الماركة</label>
              <select
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="w-full border border-slate-400 px-2 py-1 bg-white"
              >
                <option value="">جميع الماركات</option>
                {uniqueBrands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-0.5">المصنع</label>
              <select
                value={manufacturerFilter}
                onChange={(e) => setManufacturerFilter(e.target.value)}
                className="w-full border border-slate-400 px-2 py-1 bg-white"
              >
                <option value="">جميع المصانع</option>
                {uniqueManufacturers.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 3: Options & Cost Method */}
          <div className="flex flex-wrap items-center gap-5 pt-0.5">
            <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={onlyActiveOrStocked}
                onChange={(e) => setOnlyActiveOrStocked(e.target.checked)}
                className="accent-[#12A154]"
              />
              <span>الأصناف التى لها رصيد أو حركة فقط</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={includeUnused}
                onChange={(e) => setIncludeUnused(e.target.checked)}
                className="accent-[#12A154]"
              />
              <span>إظهار الأصناف غير المستخدمة</span>
            </label>
            {canSeeCost && (
              <div className="flex items-center gap-3 border-r border-slate-300 pr-4">
                <span className="font-bold text-slate-700">التقييم:</span>
                <label className="flex items-center gap-1 cursor-pointer font-semibold">
                  <input
                    type="radio"
                    name={`cost-method-${tabId}`}
                    checked={costMethod === 'avg'}
                    onChange={() => setCostMethod('avg')}
                    className="accent-[#00A2E8]"
                  />
                  <span>متوسط الشراء</span>
                </label>
                <label className="flex items-center gap-1 cursor-pointer font-semibold">
                  <input
                    type="radio"
                    name={`cost-method-${tabId}`}
                    checked={costMethod === 'last'}
                    onChange={() => setCostMethod('last')}
                    className="accent-[#00A2E8]"
                  />
                  <span>آخر سعر شراء</span>
                </label>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-3 flex flex-wrap lg:justify-end gap-1.5">
          <button
            type="button"
            onClick={() => {
              setRefreshNonce((n) => n + 1);
              showToast('تم تحديث التقرير للمدة المحددة', 'info');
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
                title: 'تقرير حركة الأصناف خلال مدة',
                filename: `items-period-summary-${fromDate}-to-${toDate}.html`,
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
            onClick={handleExportExcel}
            title="تصدير لإكسل"
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-3 py-2 flex items-center gap-1 font-bold text-[#12A154] cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>إكسل</span>
          </button>
          <button
            type="button"
            disabled={!selectedRow}
            onClick={() => {
              if (!selectedRow) return;
              openTab(
                'reports',
                `تقرير حركة الصنف | ${selectedRow.item.name}`,
                { reportType: 'item_movement', itemId: selectedRow.item.id },
                false
              );
            }}
            title="فتح كارت حركة الصنف المحدد"
            className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-45 border border-slate-300 px-3 py-2 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <ClipboardList className="w-4 h-4 text-slate-700" />
            <span>حركة الصنف</span>
          </button>
        </div>
      </div>

      {/* Main DataGrid */}
      <div className="flex-1 overflow-auto border border-slate-300 bg-white">
        <table className="w-full text-xs border-collapse whitespace-nowrap">
          <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
            <tr>
              <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
              <th className="p-2 border-l border-slate-200 text-center bg-sky-50/70 text-[#0B3C5D]">الاستاند</th>
              <th className="p-2 border-l border-slate-200 text-center bg-indigo-50/70 text-indigo-950">الرف</th>
              <th
                onClick={() => handleSort('codeNumber')}
                className="p-2 border-l border-slate-200 text-center cursor-pointer hover:bg-slate-100"
              >
                رقم الصنف{sortIndicator('codeNumber')}
              </th>
              <th className="p-2 border-l border-slate-200 text-center">كود الصنف</th>
              <th
                onClick={() => handleSort('name')}
                className="p-2 border-l border-slate-200 text-right min-w-[180px] cursor-pointer hover:bg-slate-100"
              >
                اسم الصنف{sortIndicator('name')}
              </th>
              <th
                onClick={() => handleSort('category')}
                className="p-2 border-l border-slate-200 text-center cursor-pointer hover:bg-slate-100"
              >
                التصنيف{sortIndicator('category')}
              </th>
              <th className="p-2 border-l border-slate-200 text-center">الوحدة</th>
              <th
                onClick={() => handleSort('openingQty')}
                className="p-2 border-l border-slate-200 text-center bg-slate-100/70 cursor-pointer hover:bg-slate-200"
              >
                أول المدة{sortIndicator('openingQty')}
              </th>
              <th
                onClick={() => handleSort('purchaseQty')}
                className="p-2 border-l border-slate-200 text-center bg-emerald-50/70 text-emerald-900 cursor-pointer hover:bg-emerald-100"
              >
                الوارد (شراء){sortIndicator('purchaseQty')}
              </th>
              <th
                onClick={() => handleSort('saleReturnQty')}
                className="p-2 border-l border-slate-200 text-center bg-teal-50/70 text-teal-900 cursor-pointer hover:bg-teal-100"
              >
                مرتجع بيع{sortIndicator('saleReturnQty')}
              </th>
              <th
                onClick={() => handleSort('saleQty')}
                className="p-2 border-l border-slate-200 text-center bg-sky-50/70 text-sky-900 cursor-pointer hover:bg-sky-100"
              >
                المنصرف (بيع){sortIndicator('saleQty')}
              </th>
              <th
                onClick={() => handleSort('purchaseReturnQty')}
                className="p-2 border-l border-slate-200 text-center bg-rose-50/70 text-rose-900 cursor-pointer hover:bg-rose-100"
              >
                مرتجع شراء{sortIndicator('purchaseReturnQty')}
              </th>
              <th
                onClick={() => handleSort('adjustNetQty')}
                className="p-2 border-l border-slate-200 text-center cursor-pointer hover:bg-slate-100"
              >
                تسويات / تحويلات{sortIndicator('adjustNetQty')}
              </th>
              <th
                onClick={() => handleSort('endingQty')}
                className="p-2 border-l border-slate-200 text-center bg-amber-50/70 text-slate-950 cursor-pointer hover:bg-amber-100"
              >
                آخر المدة{sortIndicator('endingQty')}
              </th>
              <th className="p-2 border-l border-slate-200 text-center">الحد الأدنى</th>
              <th className="p-2 border-l border-slate-200 text-center">سعر البيع</th>
              <th
                onClick={() => handleSort('salesValue')}
                className="p-2 border-l border-slate-200 text-center cursor-pointer hover:bg-slate-100"
              >
                صافى المبيعات{sortIndicator('salesValue')}
              </th>
              {canSeeCost && (
                <>
                  <th className="p-2 border-l border-slate-200 text-center">سعر التكلفة</th>
                  <th
                    onClick={() => handleSort('endingValue')}
                    className="p-2 text-center cursor-pointer hover:bg-slate-100"
                  >
                    قيمة آخر المدة{sortIndicator('endingValue')}
                  </th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={canSeeCost ? 20 : 18}
                  className="p-8 text-center text-slate-500 font-semibold"
                >
                  لا توجد أصناف مطابقة لمعايير البحث خلال المدة المحددة
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => {
                const isSel = selectedRow?.item.id === row.item.id;
                const adjTooltip =
                  row.transferInQty || row.transferOutQty || row.adjustQty
                    ? `تحويل وارد: ${formatMoney(row.transferInQty)} | تحويل صادر: ${formatMoney(row.transferOutQty)} | جرد/تسوية: ${formatMoney(row.adjustQty)}`
                    : undefined;

                return (
                  <tr
                    key={row.item.id}
                    onClick={() => setSelectedItemId(row.item.id)}
                    onDoubleClick={() =>
                      openTab(
                        'reports',
                        `تقرير حركة الصنف | ${row.item.name}`,
                        { reportType: 'item_movement', itemId: row.item.id },
                        false
                      )
                    }
                    className={`cursor-pointer border-b border-slate-200 ${
                      isSel
                        ? 'bg-[#1BB161] text-slate-950 font-semibold'
                        : idx % 2 === 0
                          ? 'bg-white hover:bg-emerald-50'
                          : 'bg-slate-50 hover:bg-emerald-50'
                    }`}
                  >
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                      {idx + 1}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                      {(row.item.locationColumn || '').trim() ? (
                        <span className="inline-block bg-sky-50 border border-sky-200 text-[#0B3C5D] px-2 py-0.5 text-[11px] font-bold">
                          {(row.item.locationColumn || '').trim()}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                      {(row.item.locationShelf || '').trim() ? (
                        <span className="inline-block bg-indigo-50 border border-indigo-200 text-indigo-900 px-2 py-0.5 text-[11px] font-bold">
                          {(row.item.locationShelf || '').trim()}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                      {row.item.codeNumber}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                      {row.codeDisplay}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 font-semibold">
                      {row.item.name}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 text-center">
                      {row.item.category || '-'}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 text-center">
                      {row.item.baseUnit}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold">
                      {formatMoney(row.openingQty)}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                      {formatMoney(row.purchaseQty)}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                      {formatMoney(row.saleReturnQty)}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                      {formatMoney(row.saleQty)}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                      {formatMoney(row.purchaseReturnQty)}
                    </td>
                    <td
                      title={adjTooltip}
                      className="p-1.5 border-l border-slate-200 text-center font-mono-num"
                    >
                      {row.adjustNetQty > 0
                        ? `+${formatMoney(row.adjustNetQty)}`
                        : formatMoney(row.adjustNetQty)}
                    </td>
                    <td
                      className={`p-1.5 border-l border-slate-200 text-center font-mono-num font-extrabold ${
                        !isSel && row.endingQty < 0
                          ? 'text-rose-700'
                          : !isSel && row.isLowStock
                            ? 'text-amber-700'
                            : ''
                      }`}
                    >
                      {formatMoney(row.endingQty)}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                      {formatMoney(row.item.minQuantity || 0)}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                      {formatMoney(row.item.salePrice)}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-semibold">
                      {formatMoney(row.salesValue)}
                    </td>
                    {canSeeCost && (
                      <>
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {formatMoney(row.unitCost)}
                        </td>
                        <td className="p-1.5 text-center font-mono-num font-bold">
                          {formatMoney(row.endingValue)}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Bottom Summary Strip */}
      <div className="flex flex-wrap items-center justify-start gap-3 pt-1 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-slate-700">الأصناف</span>
          <span className="bg-slate-200 border border-slate-300 px-3 py-1 font-mono-num font-bold min-w-[50px] text-center">
            {rows.length}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-slate-700">أول المدة</span>
          <span className="bg-slate-200 border border-slate-300 px-3 py-1 font-mono-num font-bold min-w-[65px] text-center">
            {formatMoney(totals.openingQty)}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-emerald-800">الوارد (شراء)</span>
          <span className="bg-emerald-100 border border-emerald-300 px-3 py-1 font-mono-num font-bold min-w-[65px] text-center">
            {formatMoney(totals.purchaseQty)}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-teal-800">مرتجع بيع</span>
          <span className="bg-teal-100 border border-teal-300 px-3 py-1 font-mono-num font-bold min-w-[60px] text-center">
            {formatMoney(totals.saleReturnQty)}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-sky-800">المنصرف (بيع)</span>
          <span className="bg-sky-100 border border-sky-300 px-3 py-1 font-mono-num font-bold min-w-[65px] text-center">
            {formatMoney(totals.saleQty)}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-rose-800">مرتجع شراء</span>
          <span className="bg-rose-100 border border-rose-300 px-3 py-1 font-mono-num font-bold min-w-[60px] text-center">
            {formatMoney(totals.purchaseReturnQty)}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-slate-700">تسويات / تحويلات</span>
          <span className="bg-slate-200 border border-slate-300 px-3 py-1 font-mono-num font-bold min-w-[60px] text-center">
            {formatMoney(totals.adjustNetQty)}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-amber-900">آخر المدة</span>
          <span className="bg-amber-100 border border-amber-300 px-3 py-1 font-mono-num font-extrabold min-w-[70px] text-center">
            {formatMoney(totals.endingQty)}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-slate-700">صافى المبيعات</span>
          <span className="bg-slate-200 border border-slate-300 px-3 py-1 font-mono-num font-bold min-w-[80px] text-center">
            {formatMoney(totals.salesValue)}
          </span>
        </div>
        {canSeeCost && (
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-700">قيمة آخر المدة</span>
            <span className="bg-slate-200 border border-slate-300 px-3 py-1 font-mono-num font-extrabold min-w-[90px] text-center">
              {formatMoney(totals.endingValue)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
