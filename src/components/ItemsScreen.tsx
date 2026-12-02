import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Power,
  Plus,
  FileEdit,
  X,
  FileSpreadsheet,
  Printer,
  Barcode,
  Search,
  Tag,
  ClipboardList,
  Check,
  Upload,
  MapPin,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { Item } from '../types/sahl';
import {
  formatMoney,
  formatDisplayDate,
  exportTableToExcel,
  matchesItemLocation,
} from '../utils/formatters';
import { ItemFormModal } from './ItemFormModal';
import { ItemsImportModal } from './ItemsImportModal';
import { triggerReliablePrint } from '../utils/printHelper';

interface Props {
  tabId: string;
  openNewToken?: number;
  openImportToken?: number;
  onlyLowStockToken?: number;
}

export function ItemsScreen({ tabId, openNewToken, openImportToken, onlyLowStockToken }: Props) {
  const { db, currentUser, closeTab, deleteItem, openTab, refreshDb, showToast } = useSahl();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [manufacturerFilter, setManufacturerFilter] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [showUnused, setShowUnused] = useState(false);
  const [selectedId, setSelectedId] = useState<string>('');
  const [formModal, setFormModal] = useState<{ open: boolean; item: Item | null }>({ open: false, item: null });
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [showShipmentReport, setShowShipmentReport] = useState(false);
  const [shipmentQuery, setShipmentQuery] = useState('');
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<Item | null>(null);
  const [cannotDeleteAlert, setCannotDeleteAlert] = useState(false);

  const perms = currentUser?.permissions;
  const lastHandledTokenRef = useRef<number | undefined>(undefined);
  const lastHandledImportTokenRef = useRef<number | undefined>(undefined);
  const lastHandledLowStockTokenRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (openNewToken && openNewToken !== lastHandledTokenRef.current) {
      lastHandledTokenRef.current = openNewToken;
      if (perms?.items.canAdd) {
        setFormModal({ open: true, item: null });
      }
    }
  }, [openNewToken, perms?.items.canAdd]);

  useEffect(() => {
    if (openImportToken && openImportToken !== lastHandledImportTokenRef.current) {
      lastHandledImportTokenRef.current = openImportToken;
      if (perms?.items.canAdd) {
        setImportModalOpen(true);
      }
    }
  }, [openImportToken, perms?.items.canAdd]);

  useEffect(() => {
    if (onlyLowStockToken && onlyLowStockToken !== lastHandledLowStockTokenRef.current) {
      lastHandledLowStockTokenRef.current = onlyLowStockToken;
      setOnlyLowStock(true);
    }
  }, [onlyLowStockToken]);

  const uniqueBrands = useMemo(() => {
    if (!db) return [];
    return Array.from(new Set(db.items.map((i) => i.brand || '').filter(Boolean)));
  }, [db]);

  const uniqueManufacturers = useMemo(() => {
    if (!db) return [];
    return Array.from(new Set(db.items.map((i) => i.manufacturer || '').filter(Boolean)));
  }, [db]);

  // Compute last purchase date per item from purchaseHistory or purchase invoices
  const lastPurchaseDateMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (!db) return map;
    for (const inv of db.invoices) {
      if (inv.type !== 'purchase') continue;
      for (const l of inv.lines) {
        if (!map[l.itemId] || inv.date > map[l.itemId]) {
          map[l.itemId] = inv.date;
        }
      }
    }
    for (const itm of db.items) {
      if (itm.purchaseHistory && itm.purchaseHistory.length > 0) {
        const latest = itm.purchaseHistory.reduce(
          (max, h) => (h.date > max ? h.date : max),
          ''
        );
        if (latest && (!map[itm.id] || latest > map[itm.id])) {
          map[itm.id] = latest;
        }
      }
    }
    return map;
  }, [db]);

  const filteredItems = useMemo(() => {
    if (!db) return [];
    return db.items.filter((itm) => {
      if (!showUnused && itm.isUnused) return false;
      const totalQty = Object.values(itm.stockByWarehouse).reduce((a, b) => a + b, 0);
      if (onlyLowStock && (itm.isService || totalQty > itm.minQuantity)) return false;
      if (categoryFilter && itm.category !== categoryFilter) return false;
      if (brandFilter && (itm.brand || '') !== brandFilter) return false;
      if (manufacturerFilter && (itm.manufacturer || '') !== manufacturerFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hit =
          itm.name.toLowerCase().includes(q) ||
          itm.barcode.toLowerCase().includes(q) ||
          itm.itemCode1.toLowerCase().includes(q) ||
          itm.itemCode2.toLowerCase().includes(q) ||
          String(itm.codeNumber).includes(q) ||
          matchesItemLocation(itm, q);
        if (!hit) return false;
      }
      return true;
    });
  }, [db, search, categoryFilter, brandFilter, manufacturerFilter, onlyLowStock, showUnused]);

  if (!db || !perms) return null;

  const selectedItem = filteredItems.find((i) => i.id === selectedId) || filteredItems[0] || null;
  const totalStockAcrossAll = filteredItems.reduce(
    (sum, i) => sum + Object.values(i.stockByWarehouse).reduce((a, b) => a + b, 0),
    0
  );

  const handleTryDelete = (itm: Item) => {
    const hasStock = Object.values(itm.stockByWarehouse).some((q) => q !== 0);
    const hasInvoices = db.invoices.some((inv) => inv.lines.some((l) => l.itemId === itm.id));
    const hasStockOps = db.stockOperations.some((op) => op.lines.some((l) => l.itemId === itm.id));
    if (hasStock || hasInvoices || hasStockOps) {
      setCannotDeleteAlert(true);
      return;
    }
    setConfirmDeleteItem(itm);
  };

  const handleExportExcel = () => {
    const headers = [
      'الاستاند',
      'الرف',
      'رقم الصنف',
      'اسم الصنف',
      'الوحدة',
      'الكمية المتاحة',
      'سعر البيع',
      'الخصم %',
      'أقل سعر',
      ...(perms.items.canViewPurchaseCost ? ['متوسط سعر الشراء', 'آخر سعر شراء'] : []),
      'تصنيف الصنف',
      'الماركة',
      'المصنع',
      'كود الصنف',
      'كود آخر للصنف',
      'باركود',
      'تاريخ آخر شراء',
      'أقل كمية',
    ];
    exportTableToExcel(
      'قائمة-الأصناف',
      headers,
      filteredItems.map((i) => {
        const qty = Object.values(i.stockByWarehouse).reduce((a, b) => a + b, 0);
        const lastDate = lastPurchaseDateMap[i.id] ? formatDisplayDate(lastPurchaseDateMap[i.id]) : '';
        return [
          i.locationColumn || '',
          i.locationShelf || '',
          i.codeNumber,
          i.name,
          i.baseUnit,
          i.isService ? 'خدمة' : qty,
          i.salePrice,
          i.discountPercent || 0,
          i.minPrice || 0,
          ...(perms.items.canViewPurchaseCost ? [i.avgPurchasePrice, i.lastPurchasePrice] : []),
          i.category || '',
          i.brand || '',
          i.manufacturer || '',
          i.itemCode1 || '',
          i.itemCode2 || '',
          i.barcode || '',
          lastDate,
          i.minQuantity || 0,
        ];
      })
    );
  };

  return (
    <div className="flex-1 bg-white flex flex-col lg:flex-row overflow-hidden">
      {/* Main Content Area (Right in RTL) */}
      <div className="flex-1 flex flex-col p-4 overflow-hidden">
        {/* Top Title + Filter Strip matching Screenshot 2_ca68c15b.jpg & 5_f6761b3c.jpg */}
        <div className="flex flex-wrap items-start justify-between gap-4 pb-2">
          <div className="flex-1 space-y-2">
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="w-56">
                <label className="block text-xs font-bold text-slate-600 mb-0.5">بحث عن</label>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="اسم الصنف / باركود / كود / استاند ورف..."
                  className="w-full border border-slate-400 px-2.5 py-1 text-xs focus:outline-none focus:border-[#1BB161]"
                />
              </div>

              <div className="w-36">
                <label className="block text-xs font-bold text-slate-600 mb-0.5">التصنيف</label>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full border border-slate-400 px-2 py-1 text-xs bg-white"
                >
                  <option value=""></option>
                  {db.itemCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-32">
                <label className="block text-xs font-bold text-slate-600 mb-0.5">الماركة</label>
                <select
                  value={brandFilter}
                  onChange={(e) => setBrandFilter(e.target.value)}
                  className="w-full border border-slate-400 px-2 py-1 text-xs bg-white"
                >
                  <option value=""></option>
                  {uniqueBrands.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-32">
                <label className="block text-xs font-bold text-slate-600 mb-0.5">المصنع</label>
                <select
                  value={manufacturerFilter}
                  onChange={(e) => setManufacturerFilter(e.target.value)}
                  className="w-full border border-slate-400 px-2 py-1 text-xs bg-white"
                >
                  <option value=""></option>
                  {uniqueManufacturers.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={async () => {
                  await refreshDb();
                  showToast('تم تحديث قائمة الأصناف', 'info');
                }}
                className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4 text-[#1BB161]" strokeWidth={3} />
                <span>تحديث</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs font-semibold text-slate-700">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyLowStock}
                  onChange={(e) => setOnlyLowStock(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#1BB161]"
                />
                <span>عرض الأصناف التى تجاوزت أقل كمية</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showUnused}
                  onChange={(e) => setShowUnused(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#1BB161]"
                />
                <span>عرض الأصناف الغير مستخدمة</span>
              </label>
            </div>
          </div>

          <h1 className="text-3xl font-bold text-[#9F2B3B]">البضاعة</h1>
        </div>

        {/* 17-Column Sahl DataGrid */}
        <div className="flex-1 overflow-auto border border-slate-300 mt-1 bg-white">
          <table className="w-full text-xs border-collapse min-w-[1400px]">
            <thead className="bg-[#F8FAFC] text-slate-800 border-b border-slate-300 font-bold sticky top-0 z-10">
              <tr>
                <th className="p-2 border-l border-slate-200 text-center min-w-[90px] bg-sky-50/70 text-[#0B3C5D]">الاستاند</th>
                <th className="p-2 border-l border-slate-200 text-center min-w-[85px] bg-indigo-50/70 text-indigo-950">الرف</th>
                <th className="p-2 border-l border-slate-200 text-center w-20">رقم الصنف</th>
                <th className="p-2 border-l border-slate-200 text-right min-w-[200px]">اسم الصنف</th>
                <th className="p-2 border-l border-slate-200 text-center">الوحدة</th>
                <th className="p-2 border-l border-slate-200 text-center">الكمية المتاحة</th>
                <th className="p-2 border-l border-slate-200 text-center">سعر البيع</th>
                <th className="p-2 border-l border-slate-200 text-center">الخصم %</th>
                <th className="p-2 border-l border-slate-200 text-center">أقل سعر</th>
                {perms.items.canViewPurchaseCost && (
                  <>
                    <th className="p-2 border-l border-slate-200 text-center">متوسط سعر الشراء</th>
                    <th className="p-2 border-l border-slate-200 text-center">آخر سعر شراء</th>
                  </>
                )}
                <th className="p-2 border-l border-slate-200 text-center">تصنيف الصنف</th>
                <th className="p-2 border-l border-slate-200 text-center">الماركة</th>
                <th className="p-2 border-l border-slate-200 text-center">المصنع</th>
                <th className="p-2 border-l border-slate-200 text-center">كود الصنف</th>
                <th className="p-2 border-l border-slate-200 text-center">كود آخر للصنف</th>
                <th className="p-2 border-l border-slate-200 text-center">باركود</th>
                <th className="p-2 border-l border-slate-200 text-center">تاريخ آخر شراء</th>
                <th className="p-2 text-center">أقل كمية</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={perms.items.canViewPurchaseCost ? 19 : 17} className="p-8 text-center text-slate-400 text-sm">
                    لا توجد أصناف مطابقة للبحث
                  </td>
                </tr>
              ) : (
                filteredItems.map((itm, idx) => {
                  const totalQty = Object.values(itm.stockByWarehouse).reduce((a, b) => a + b, 0);
                  const isSelected = selectedItem?.id === itm.id;
                  const isLow = !itm.isService && itm.minQuantity > 0 && totalQty <= itm.minQuantity;
                  const lastPurchaseDate = lastPurchaseDateMap[itm.id];
                  const standText = (itm.locationColumn || '').trim();
                  const shelfText = (itm.locationShelf || '').trim();

                  return (
                    <tr
                      key={itm.id}
                      onClick={() => setSelectedId(itm.id)}
                      onDoubleClick={() => perms.items.canEdit && setFormModal({ open: true, item: itm })}
                      className={`cursor-pointer border-b border-slate-200 ${
                        isSelected
                          ? 'bg-[#1BB161] text-slate-950 font-semibold'
                          : idx % 2 === 0
                            ? 'bg-white hover:bg-emerald-50'
                            : 'bg-slate-50 hover:bg-emerald-50'
                      }`}
                    >
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {standText ? (
                          <span
                            className={`inline-block px-2 py-0.5 text-[11px] font-bold border ${
                              isSelected
                                ? 'bg-white/85 text-slate-900 border-emerald-700/30'
                                : 'bg-sky-50 text-[#0B3C5D] border-sky-200'
                            }`}
                          >
                            {standText}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {shelfText ? (
                          <span
                            className={`inline-block px-2 py-0.5 text-[11px] font-bold border ${
                              isSelected
                                ? 'bg-white/85 text-slate-900 border-emerald-700/30'
                                : 'bg-indigo-50 text-indigo-900 border-indigo-200'
                            }`}
                          >
                            {shelfText}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{itm.codeNumber}</td>
                      <td className="p-1.5 border-l border-slate-200 text-right font-semibold">{itm.name}</td>
                      <td className="p-1.5 border-l border-slate-200 text-center">{itm.baseUnit}</td>
                      <td
                        className={`p-1.5 border-l border-slate-200 text-center font-mono-num font-bold ${
                          isLow && !isSelected ? 'text-rose-600' : ''
                        }`}
                      >
                        {itm.isService ? 'خدمة' : formatMoney(totalQty)}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {formatMoney(itm.salePrice)}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {itm.discountPercent || 0}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {formatMoney(itm.minPrice || 0)}
                      </td>
                      {perms.items.canViewPurchaseCost && (
                        <>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {formatMoney(itm.avgPurchasePrice)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {formatMoney(itm.lastPurchasePrice)}
                          </td>
                        </>
                      )}
                      <td className="p-1.5 border-l border-slate-200 text-center">{itm.category || ''}</td>
                      <td className="p-1.5 border-l border-slate-200 text-center">{itm.brand || ''}</td>
                      <td className="p-1.5 border-l border-slate-200 text-center">{itm.manufacturer || ''}</td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{itm.itemCode1 || ''}</td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{itm.itemCode2 || ''}</td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{itm.barcode || ''}</td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {lastPurchaseDate ? formatDisplayDate(lastPurchaseDate) : ''}
                      </td>
                      <td className="p-1.5 text-center font-mono-num">{itm.minQuantity || 0}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Bottom Summary Bar */}
        <div className="pt-2 flex items-center justify-between text-xs">
          <span className="text-slate-500">عدد الأصناف المعروضة: {filteredItems.length}</span>
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-700">إجمالى الكمية</span>
            <span className="bg-slate-200 border border-slate-300 px-5 py-1 font-mono-num font-bold text-slate-900">
              {formatMoney(totalStockAcrossAll)}
            </span>
          </div>
        </div>
      </div>

      {/* Left Sidebar Action Stack */}
      <aside className="w-full lg:w-[240px] bg-[#F8FAFC] border-t lg:border-t-0 lg:border-r border-slate-300 p-3 flex flex-col justify-between gap-3 shrink-0 overflow-y-auto">
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => closeTab(tabId)}
            className="w-full bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-2 px-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Power className="w-4 h-4 text-rose-600" />
            <span>إغلاق</span>
          </button>

          <div className="grid grid-cols-3 gap-1.5 pt-1">
            <button
              type="button"
              disabled={!perms.items.canAdd}
              onClick={() => setFormModal({ open: true, item: null })}
              className="bg-white hover:bg-slate-100 disabled:opacity-40 border border-slate-300 py-2.5 flex flex-col items-center gap-1 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#0284C7]" strokeWidth={3} />
              <span>جديد</span>
            </button>
            <button
              type="button"
              disabled={!perms.items.canEdit || !selectedItem}
              onClick={() => selectedItem && setFormModal({ open: true, item: selectedItem })}
              className="bg-white hover:bg-slate-100 disabled:opacity-40 border border-slate-300 py-2.5 flex flex-col items-center gap-1 text-xs font-bold cursor-pointer"
            >
              <FileEdit className="w-4 h-4 text-amber-500" />
              <span>تعديل</span>
            </button>
            <button
              type="button"
              disabled={!perms.items.canDelete || !selectedItem}
              onClick={() => selectedItem && handleTryDelete(selectedItem)}
              className="bg-white hover:bg-slate-100 disabled:opacity-40 border border-slate-300 py-2.5 flex flex-col items-center gap-1 text-xs font-bold cursor-pointer"
            >
              <X className="w-4 h-4 text-rose-600" strokeWidth={3} />
              <span>حذف</span>
            </button>
          </div>

          <div className="grid grid-cols-12 gap-1.5">
            <button
              type="button"
              onClick={handleExportExcel}
              title="تصدير لإكسل"
              className="col-span-3 bg-white hover:bg-slate-100 border border-slate-300 py-2 flex items-center justify-center cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
            </button>
            <button
              type="button"
              onClick={() => {
                showToast('جارى الطباعة', 'info');
                triggerReliablePrint({
                  title: 'قائمة الأصناف',
                  filename: `items-list-${new Date().toISOString().slice(0, 10)}.html`,
                  showToast,
                });
              }}
              className="col-span-9 bg-white hover:bg-slate-100 border border-slate-300 py-2 px-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-slate-600" />
              <span>طباعة قائمة الأصناف</span>
            </button>
          </div>

          <button
            type="button"
            disabled={!perms.items.canAdd}
            onClick={() => setImportModalOpen(true)}
            className="w-full bg-[#ECFDF5] hover:bg-[#D1FAE5] disabled:opacity-40 border border-[#12A154] text-[#065F46] py-2 px-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#12A154]" />
            <span>استيراد من Excel / CSV</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openTab(
                'reports',
                selectedItem ? `تقرير حركة الصنف | ${selectedItem.name}` : 'تقرير حركة الصنف',
                { reportType: 'item_movement', itemId: selectedItem?.id },
                false
              )
            }
            className="w-full bg-white hover:bg-slate-100 border border-slate-300 py-2 px-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <ClipboardList className="w-4 h-4 text-slate-600" />
            <span>تقرير حركة الصنف</span>
          </button>

          <button
            type="button"
            onClick={() => openTab('reports', 'تقرير بضاعة مخزن', { reportType: 'stock_value' }, true)}
            className="w-full bg-white hover:bg-slate-100 border border-slate-300 py-2 px-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <ClipboardList className="w-4 h-4 text-slate-600" />
            <span>تقرير بضاعة مخزن</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openTab('reports', 'تقرير جرد الأصناف والمخزون', { reportType: 'inventory_count' }, true)
            }
            className="w-full bg-white hover:bg-slate-100 border border-slate-300 py-2 px-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <ClipboardList className="w-4 h-4 text-[#0284C7]" />
            <span>تقرير جرد الأصناف والمخزون</span>
          </button>

          <button
            type="button"
            onClick={() => openTab('reports', 'تقرير المخزون الوارد والمنصرف', { reportType: 'in_out' }, true)}
            className="w-full bg-white hover:bg-slate-100 border border-slate-300 py-2 px-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <ClipboardList className="w-4 h-4 text-slate-600" />
            <span>تقرير المخزون الوارد والمنصرف</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openTab('reports', 'تقرير حركة الأصناف خلال مدة', { reportType: 'items_period_summary' }, true)
            }
            className="w-full bg-white hover:bg-slate-100 border border-slate-300 py-2 px-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <ClipboardList className="w-4 h-4 text-[#12A154]" />
            <span>تقرير حركة الأصناف خلال مدة</span>
          </button>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() =>
                openTab(
                  'bulk_prices',
                  'تعديل أسعار البيع',
                  { bulkPriceItemIds: filteredItems.map((i) => i.id) },
                  true
                )
              }
              className="bg-white hover:bg-slate-100 border border-slate-300 py-2 px-1.5 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Tag className="w-3.5 h-3.5 text-[#12A154]" />
              <span>تعديل أسعار البيع</span>
            </button>
            <button
              type="button"
              onClick={() =>
                openTab(
                  'barcode_print',
                  'طباعة ملصقات الباركود',
                  {
                    barcodeItems: selectedItem ? [{ itemId: selectedItem.id, quantity: 1 }] : [],
                  },
                  false
                )
              }
              className="bg-white hover:bg-slate-100 border border-slate-300 py-2 px-1.5 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Barcode className="w-3.5 h-3.5 text-slate-700" />
              <span>طباعة ملصقات الباركود</span>
            </button>
            <button
              type="button"
              onClick={() => openTab('serial_search', 'بحث عن كود سيريال Serial Number', undefined, true)}
              className="bg-white hover:bg-slate-100 border border-slate-300 py-2 px-1.5 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-[#0284C7]" />
              <span>بحث عن كود سيريال Serial Number</span>
            </button>
            <button
              type="button"
              onClick={() => setShowShipmentReport(true)}
              className="bg-white hover:bg-slate-100 border border-slate-300 py-2 px-1.5 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <ClipboardList className="w-3.5 h-3.5 text-slate-600" />
              <span>تقرير شحنة</span>
            </button>
          </div>
        </div>

        {/* Bottom Warehouse Quantities & Location for Selected Item */}
        <div className="space-y-2">
          {selectedItem && (
            <div className="border border-sky-200 bg-sky-50/70 p-2 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#0B3C5D]">
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>مكان الصنف (اللوكيشن)</span>
                </span>
                {perms.items.canEdit && (
                  <button
                    type="button"
                    onClick={() => setFormModal({ open: true, item: selectedItem })}
                    className="text-[10px] text-[#0284C7] hover:underline cursor-pointer"
                  >
                    تعديل
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div className="bg-white border border-sky-200 px-2 py-1 text-center">
                  <div className="text-[10px] text-slate-500">الاستاند</div>
                  <div className="font-mono-num font-bold text-slate-900">
                    {(selectedItem.locationColumn || '').trim() || '—'}
                  </div>
                </div>
                <div className="bg-white border border-sky-200 px-2 py-1 text-center">
                  <div className="text-[10px] text-slate-500">الرف</div>
                  <div className="font-mono-num font-bold text-slate-900">
                    {(selectedItem.locationShelf || '').trim() || '—'}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-1">
            <div className="text-xs font-bold text-slate-700">كمية الصنف فى المخازن</div>
          <div className="border border-slate-300 bg-white">
            <table className="w-full text-[11px]">
              <thead className="bg-slate-100 border-b border-slate-300 font-bold">
                <tr>
                  <th className="p-1.5 text-right">المخزن</th>
                  <th className="p-1.5 text-center">كمية المخزن</th>
                  <th className="p-1.5 text-center">محجوزة</th>
                </tr>
              </thead>
              <tbody>
                {selectedItem ? (
                  db.warehouses.map((wh) => (
                    <tr key={wh.id} className="border-b border-slate-100">
                      <td className="p-1.5 font-semibold">{wh.name}</td>
                      <td className="p-1.5 text-center font-mono-num">
                        {formatMoney(selectedItem.stockByWarehouse[wh.id] ?? 0)}
                      </td>
                      <td className="p-1.5 text-center font-mono-num">
                        {selectedItem.reservedByWarehouse[wh.id] ?? 0}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={3} className="p-2 text-center text-slate-400">
                      اختر صنفاً
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          </div>
        </div>
      </aside>

      {/* Add / Edit Item Modal */}
      {formModal.open && (
        <ItemFormModal
          item={formModal.item}
          onClose={() => setFormModal({ open: false, item: null })}
        />
      )}

      {/* Import Items from Excel / CSV Modal */}
      {importModalOpen && <ItemsImportModal onClose={() => setImportModalOpen(false)} />}

      {/* Bright Blue Delete Guard Alert Modal matching Screenshot 7_1bef024e.jpg */}
      {cannotDeleteAlert && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4">
          <div className="w-full max-w-lg border border-slate-500 shadow-2xl overflow-hidden bg-[#00A2E8]">
            <div className="bg-white px-3 py-1.5 flex items-center justify-between text-xs font-semibold text-slate-800 border-b border-slate-300">
              <span>يوجد فواتير أو رصيد افتتاحى لهذا الصنف لذلك لا يمكن حذفه</span>
              <button
                type="button"
                onClick={() => setCannotDeleteAlert(false)}
                className="text-slate-600 hover:text-rose-600 font-bold cursor-pointer px-1"
              >
                ✕
              </button>
            </div>
            <div className="px-6 py-10 text-center space-y-8">
              <p className="text-white text-2xl font-bold leading-relaxed">
                يوجد فواتير أو رصيد افتتاحى لهذا الصنف لذلك لا يمكن حذفه
              </p>
              <div>
                <button
                  type="button"
                  autoFocus
                  onClick={() => setCannotDeleteAlert(false)}
                  className="bg-[#F3F4F6] hover:bg-white border border-slate-300 px-12 py-2.5 text-sm font-bold text-slate-900 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Check className="w-5 h-5 text-[#12A154]" strokeWidth={3} />
                  <span>شكرا</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Item Modal */}
      {confirmDeleteItem && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-sm border border-slate-400 shadow-2xl p-5 space-y-4">
            <h3 className="font-bold text-base text-rose-700">تأكيد حذف الصنف</h3>
            <p className="text-sm text-slate-700">
              هل تريد حذف الصنف <span className="font-bold">"{confirmDeleteItem.name}"</span> نهائياً؟
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="bg-slate-100 border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteItem(confirmDeleteItem.id);
                  setConfirmDeleteItem(null);
                }}
                className="bg-rose-600 text-white px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                حذف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shipment Report Modal */}
      {showShipmentReport && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-2xl border border-slate-400 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="font-bold text-base text-slate-800">تقرير حركة شحنة</h3>
              <button onClick={() => setShowShipmentReport(false)} className="cursor-pointer font-bold">
                ✕
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={shipmentQuery}
              onChange={(e) => setShipmentQuery(e.target.value)}
              placeholder="ابحث بكود الشحنة أو اسم الصنف..."
              className="w-full border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="max-h-64 overflow-y-auto border border-slate-200">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-100 font-bold">
                  <tr>
                    <th className="p-2 text-right">كود الشحنة</th>
                    <th className="p-2 text-right">الصنف</th>
                    <th className="p-2 text-center">رقم الفاتورة</th>
                    <th className="p-2 text-center">التاريخ</th>
                    <th className="p-2 text-center">الكمية</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const rows = db.invoices.flatMap((inv) =>
                      inv.lines
                        .filter(
                          (l) =>
                            l.shipmentCode &&
                            (!shipmentQuery.trim() ||
                              l.shipmentCode.toLowerCase().includes(shipmentQuery.trim().toLowerCase()) ||
                              l.itemName.toLowerCase().includes(shipmentQuery.trim().toLowerCase()))
                        )
                        .map((l) => ({ inv, l }))
                    );
                    if (rows.length === 0) {
                      return (
                        <tr>
                          <td colSpan={5} className="p-6 text-center text-slate-400">
                            لا توجد حركات مسجلة بأكواد شحنات مطابقة
                          </td>
                        </tr>
                      );
                    }
                    return rows.map(({ inv, l }) => (
                      <tr key={l.id} className="border-t border-slate-200">
                        <td className="p-2 font-mono-num font-bold">{l.shipmentCode}</td>
                        <td className="p-2">{l.itemName}</td>
                        <td className="p-2 text-center font-mono-num">{inv.invoiceNumber}</td>
                        <td className="p-2 text-center font-mono-num">{inv.date}</td>
                        <td className="p-2 text-center font-mono-num">{l.quantity}</td>
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end">
              <button
                onClick={() => setShowShipmentReport(false)}
                className="bg-slate-100 border border-slate-300 px-5 py-1.5 text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
