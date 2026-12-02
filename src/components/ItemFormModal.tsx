import React, { useMemo, useState } from 'react';
import { AlertCircle, Check, ChevronDown, MapPin, Percent, Plus, Power, RotateCcw, X } from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { Item, ItemUnit } from '../types/sahl';
import { formatItemLocation } from '../utils/formatters';
import { NumericInput } from './NumericInput';
import {
  calculatePricesFromMargin,
  resolveCategoryMarginRule,
} from '../utils/profitMarginPolicy';

interface Props {
  item: Item | null; // null = new item
  initialName?: string;
  onClose: () => void;
  onSaved?: (savedName: string) => void;
}

const STANDARD_UNITS = [
  'قطعة',
  'كرتون',
  'كرتون(12 ق)',
  'دستة',
  'باكت',
  'علبة',
  'بالة',
  'شنطة',
  'كيلو',
  'جرام',
  'لتر',
  'متر',
  'جوال',
  'جهاز',
];

export function ItemFormModal({ item, initialName = '', onClose, onSaved }: Props) {
  const { db, saveItem, showToast } = useSahl();

  const buildInitialState = (src: Item | null, nameOverride = ''): Item => {
    const whMap: Record<string, number> = {};
    const resMap: Record<string, number> = {};
    for (const wh of db?.warehouses || []) {
      whMap[wh.id] = src?.stockByWarehouse[wh.id] ?? 0;
      resMap[wh.id] = src?.reservedByWarehouse[wh.id] ?? 0;
    }
    return {
      id: src?.id || '',
      codeNumber: src?.codeNumber || 0,
      name: src?.name || nameOverride,
      salePrice: src?.salePrice ?? 0,
      salePrice2: src?.salePrice2 ?? 0,
      salePrice3: src?.salePrice3 ?? 0,
      discountPercent: src?.discountPercent ?? 0,
      minPrice: src?.minPrice ?? 0,
      category: src?.category || '',
      brand: src?.brand || '',
      manufacturer: src?.manufacturer || '',
      extraCat4: src?.extraCat4 || '',
      locationColumn: src?.locationColumn || '',
      locationShelf: src?.locationShelf || '',
      barcode: src?.barcode || '',
      itemCode1: src?.itemCode1 || '',
      itemCode2: src?.itemCode2 || '',
      minQuantity: src?.minQuantity ?? 0,
      showInTouchMenu: src?.showInTouchMenu ?? false,
      isService: src?.isService ?? false,
      isUnused: src?.isUnused ?? false,
      baseUnit: src?.baseUnit || 'قطعة',
      units: src?.units?.length
        ? structuredClone(src.units)
        : [{ id: `u-${Date.now()}`, name: src?.baseUnit || 'قطعة', ratioToBase: 1, salePrice: src?.salePrice ?? 0 }],
      stockByWarehouse: whMap,
      reservedByWarehouse: resMap,
      avgPurchasePrice: src?.avgPurchasePrice ?? 0,
      lastPurchasePrice: src?.lastPurchasePrice ?? 0,
      purchaseHistory: src?.purchaseHistory || [],
      serialNumbers: src?.serialNumbers || [],
    };
  };

  const [form, setForm] = useState<Item>(() => buildInitialState(item, initialName));
  const [purchaseCostInput, setPurchaseCostInput] = useState<number>(item?.avgPurchasePrice ?? 0);
  const [salePriceManuallyEdited, setSalePriceManuallyEdited] = useState<boolean>(Boolean(item));
  const [minPriceManuallyEdited, setMinPriceManuallyEdited] = useState<boolean>(Boolean(item));
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>(db?.warehouses[0]?.id || '');
  const [selectedUnitId, setSelectedUnitId] = useState<string>(form.units[0]?.id || '');

  // Combo dropdown visibility states
  const [openCombo, setOpenCombo] = useState<
    null | 'category' | 'brand' | 'manufacturer' | 'locationColumn' | 'locationShelf' | 'baseUnit' | 'newUnit'
  >(null);
  const [comboShowAll, setComboShowAll] = useState(false);

  // Add Unit Modal state (matches screenshots 2_effa2a32 & 3_4b7cf174)
  const [addUnitModalOpen, setAddUnitModalOpen] = useState(false);
  const [newUnitName, setNewUnitName] = useState('');
  const [unitRelation, setUnitRelation] = useState<'larger' | 'smaller' | null>(null);
  const [unitFactor, setUnitFactor] = useState<string>('');
  const [newUnitSalePrice, setNewUnitSalePrice] = useState<string>('');
  const [priceManuallyEdited, setPriceManuallyEdited] = useState(false);

  // Edit Unit Price Modal state
  const [editUnitPriceModal, setEditUnitPriceModal] = useState<{
    unitId: string;
    name: string;
    isBase: boolean;
    salePrice: number;
  } | null>(null);

  const brandOptions = useMemo(() => {
    if (!db) return [];
    return Array.from(new Set(db.items.map((i) => i.brand).filter(Boolean) as string[]));
  }, [db]);

  const manufacturerOptions = useMemo(() => {
    if (!db) return [];
    return Array.from(new Set(db.items.map((i) => i.manufacturer).filter(Boolean) as string[]));
  }, [db]);

  const locationColumnOptions = useMemo(() => {
    if (!db) return [];
    return Array.from(
      new Set(db.items.map((i) => (i.locationColumn || '').trim()).filter(Boolean))
    );
  }, [db]);

  const locationShelfOptions = useMemo(() => {
    if (!db) return [];
    return Array.from(
      new Set(db.items.map((i) => (i.locationShelf || '').trim()).filter(Boolean))
    );
  }, [db]);

  if (!db) return null;

  const generateBarcode = () => {
    const code = '6221' + Math.floor(100000000 + Math.random() * 899999999).toString();
    setForm((prev) => ({ ...prev, barcode: code }));
  };

  const openAddUnitModal = () => {
    setNewUnitName('');
    setUnitRelation(null);
    setUnitFactor('');
    setNewUnitSalePrice('');
    setPriceManuallyEdited(false);
    setOpenCombo(null);
    setAddUnitModalOpen(true);
  };

  const handleFactorOrRelationChange = (rel: 'larger' | 'smaller', factorStr: string) => {
    setUnitRelation(rel);
    setUnitFactor(factorStr);
    const n = parseFloat(factorStr);
    if (!priceManuallyEdited && !Number.isNaN(n) && n > 0 && form.salePrice > 0) {
      const computed = rel === 'larger' ? form.salePrice * n : form.salePrice / n;
      setNewUnitSalePrice(String(Number(computed.toFixed(2))));
    }
  };

  const handleConfirmAddUnit = () => {
    const trimmedName = newUnitName.trim();
    if (!trimmedName) {
      showToast('يرجى إدخال اسم الوحدة الجديدة', 'error');
      return;
    }
    if (!unitRelation) {
      showToast('يرجى تحديد هل الوحدة الجديدة أكبر أم أصغر من الوحدة الرئيسية', 'error');
      return;
    }
    const factorNum = parseFloat(unitFactor);
    if (Number.isNaN(factorNum) || factorNum <= 0) {
      showToast('يرجى إدخال معامل التحويل بشكل صحيح', 'error');
      return;
    }
    const baseName = form.baseUnit.trim() || 'قطعة';
    if (trimmedName === baseName || form.units.some((u, idx) => idx > 0 && u.name === trimmedName)) {
      showToast('هذه الوحدة مضافة بالفعل لهذا الصنف', 'error');
      return;
    }

    const ratioToBase = unitRelation === 'larger' ? factorNum : Number((1 / factorNum).toFixed(6));
    const parsedPrice = parseFloat(newUnitSalePrice);
    const salePrice = Number.isNaN(parsedPrice) ? 0 : parsedPrice;

    const created: ItemUnit = {
      id: `u-${Date.now()}`,
      name: trimmedName,
      ratioToBase,
      salePrice,
    };

    setForm((prev) => ({ ...prev, units: [...prev.units, created] }));
    setSelectedUnitId(created.id);
    setAddUnitModalOpen(false);
  };

  const activeMarginPolicy = useMemo(
    () => resolveCategoryMarginRule(db.settings, form.category),
    [db.settings, form.category]
  );

  const applyMarginPolicy = (
    nextCategory: string,
    nextCost: number,
    forceOverride = false
  ) => {
    if (item && !forceOverride) return;
    const resolved = resolveCategoryMarginRule(db.settings, nextCategory, {
      ignoreAutoToggle: forceOverride,
    });
    if (!resolved || nextCost <= 0) return;

    const calc = calculatePricesFromMargin(nextCost, resolved.rule);
    const shouldUpdateSale = forceOverride || !salePriceManuallyEdited;
    const shouldUpdateMin =
      calc.minPrice !== undefined && (forceOverride || !minPriceManuallyEdited);

    if (!shouldUpdateSale && !shouldUpdateMin) return;

    if (forceOverride) {
      setSalePriceManuallyEdited(false);
      setMinPriceManuallyEdited(false);
    }

    setForm((prev) => ({
      ...prev,
      category: nextCategory,
      salePrice: shouldUpdateSale ? calc.salePrice : prev.salePrice,
      minPrice: shouldUpdateMin && calc.minPrice !== undefined ? calc.minPrice : prev.minPrice,
      units: shouldUpdateSale
        ? prev.units.map((u, idx) => (idx === 0 ? { ...u, salePrice: calc.salePrice } : u))
        : prev.units,
    }));
  };

  const handleCategoryChange = (nextCategory: string) => {
    setForm((prev) => ({ ...prev, category: nextCategory }));
    if (!item) {
      applyMarginPolicy(nextCategory, purchaseCostInput, false);
    }
  };

  const handlePurchaseCostChange = (nextCost: number) => {
    setPurchaseCostInput(nextCost);
    if (!item) {
      applyMarginPolicy(form.category, nextCost, false);
    }
  };

  const persist = async (keepOpenNew: boolean) => {
    if (!form.name.trim()) {
      showToast('يرجى إدخال اسم الصنف', 'error');
      return;
    }
    const baseUnitName = form.baseUnit.trim() || 'قطعة';
    const units: ItemUnit[] =
      form.units.length > 0
        ? form.units.map((u, idx) =>
            idx === 0 ? { ...u, name: baseUnitName, ratioToBase: 1, salePrice: Number(form.salePrice) || 0 } : u
          )
        : [{ id: `u-${Date.now()}`, name: baseUnitName, ratioToBase: 1, salePrice: Number(form.salePrice) || 0 }];

    const payload: Item = {
      ...form,
      name: form.name.trim(),
      locationColumn: (form.locationColumn || '').trim(),
      locationShelf: (form.locationShelf || '').trim(),
      baseUnit: baseUnitName,
      units,
      avgPurchasePrice: Number(purchaseCostInput) || form.avgPurchasePrice,
      lastPurchasePrice: Number(purchaseCostInput) || form.lastPurchasePrice,
    };

    await saveItem(payload);
    onSaved?.(payload.name);

    if (keepOpenNew) {
      const fresh = buildInitialState(null, '');
      setForm(fresh);
      setSelectedUnitId(fresh.units[0]?.id || '');
      setPurchaseCostInput(0);
      setSalePriceManuallyEdited(false);
      setMinPriceManuallyEdited(false);
    } else {
      onClose();
    }
  };

  const renderComboField = (
    label: string,
    value: string,
    onChange: (val: string) => void,
    options: string[],
    comboKey: 'category' | 'brand' | 'manufacturer' | 'locationColumn' | 'locationShelf',
    placeholder = ''
  ) => {
    const q = value.trim().toLowerCase();
    const visibleOptions =
      comboShowAll || !q ? options : options.filter((opt) => opt.toLowerCase().includes(q));

    return (
      <div
        className="relative"
        data-combo-wrapper={comboKey}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setOpenCombo((prev) => (prev === comboKey ? null : prev));
          }
        }}
      >
        <label className="block text-xs font-bold mb-1">{label}</label>
        <div className="flex bg-white border border-[#0D7C40]">
          <input
            type="text"
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              setComboShowAll(false);
              setOpenCombo(comboKey);
            }}
            onFocus={() => {
              setComboShowAll(false);
              setOpenCombo(comboKey);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' || e.key === 'Enter' || e.key === 'Tab') {
                setOpenCombo(null);
              }
            }}
            placeholder={placeholder}
            className="w-full bg-white text-slate-900 px-2.5 py-1 text-sm focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              if (openCombo === comboKey) {
                setOpenCombo(null);
              } else {
                setComboShowAll(true);
                setOpenCombo(comboKey);
              }
            }}
            className="px-1.5 bg-[#F1F5F9] hover:bg-slate-200 text-slate-700 border-r border-slate-300 flex items-center justify-center cursor-pointer"
            tabIndex={-1}
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
        {openCombo === comboKey && visibleOptions.length > 0 && (
          <div className="absolute right-0 left-0 top-full mt-0.5 bg-white text-slate-900 border border-slate-400 shadow-lg z-30 max-h-36 overflow-y-auto text-xs">
            {visibleOptions.map((opt) => (
              <button
                key={opt}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(opt);
                  setOpenCombo(null);
                }}
                className="w-full text-right px-2.5 py-1.5 hover:bg-[#3B82F6] hover:text-white cursor-pointer block"
              >
                {opt}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  const displayedBaseUnit = form.baseUnit.trim() || 'قطعة';

  return (
    <div
      className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-3"
      onClick={() => setOpenCombo(null)}
    >
      <div
        className="bg-[#15A85C] text-white w-full max-w-[840px] border border-[#0B723A] shadow-2xl overflow-hidden max-h-[95vh] flex flex-col"
        onClick={(e) => {
          e.stopPropagation();
          if (!(e.target as HTMLElement).closest('[data-combo-wrapper]')) {
            setOpenCombo(null);
          }
        }}
      >
        {/* Main Form Body */}
        <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto">
          {/* Top Block: Item Name + PurchaseCost/Price/Discount/MinPrice aligned right like Sahl */}
          <div className="w-full max-w-[640px] space-y-2.5">
            <div>
              <label className="block text-sm font-bold mb-1">اسم الصنف</label>
              <input
                type="text"
                autoFocus
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full bg-white text-slate-900 px-3 py-1.5 text-sm font-semibold border border-[#0D7C40] focus:outline-none focus:ring-1 focus:ring-white"
              />
            </div>

            <div className="grid grid-cols-12 gap-2.5 items-end">
              <div className="col-span-3">
                <label className="block text-xs font-bold mb-1">سعر الشراء</label>
                <NumericInput
                  min={0}
                  value={purchaseCostInput}
                  onChange={handlePurchaseCostChange}
                  className="w-full bg-white text-slate-900 placeholder:text-slate-400 px-2.5 py-1 text-sm font-mono-num text-left border border-[#0D7C40] focus:outline-none"
                />
              </div>

              <div className="col-span-4">
                <label className="block text-xs font-bold mb-1">
                  {db.settings.priceListNames[0] || 'سعر البيع'}
                </label>
                <NumericInput
                  min={0}
                  value={form.salePrice}
                  onChange={(val) => {
                    setSalePriceManuallyEdited(true);
                    setForm((prev) => ({
                      ...prev,
                      salePrice: val,
                      units: prev.units.map((u, idx) => (idx === 0 ? { ...u, salePrice: val } : u)),
                    }));
                  }}
                  className="w-full bg-white text-slate-900 placeholder:text-slate-400 px-2.5 py-1 text-sm font-mono-num text-left border border-[#0D7C40] focus:outline-none"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-bold mb-1">الخصم %</label>
                <NumericInput
                  min={0}
                  max={100}
                  value={form.discountPercent}
                  onChange={(val) => setForm({ ...form, discountPercent: val })}
                  className="w-full bg-white text-slate-900 placeholder:text-slate-400 px-2.5 py-1 text-sm font-mono-num text-left border border-[#0D7C40] focus:outline-none"
                />
              </div>

              <div className="col-span-3">
                <label className="block text-xs font-bold mb-1">أقل سعر</label>
                <NumericInput
                  min={0}
                  value={form.minPrice}
                  onChange={(val) => {
                    setMinPriceManuallyEdited(true);
                    setForm({ ...form, minPrice: val });
                  }}
                  className="w-full bg-white text-slate-900 placeholder:text-slate-400 px-2.5 py-1 text-sm font-mono-num text-left border border-[#0D7C40] focus:outline-none"
                />
              </div>
            </div>

            {!item && activeMarginPolicy && (
              <div className="bg-[#0F8848] border border-white/25 px-3 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Percent className="w-3.5 h-3.5 text-[#FAD961] shrink-0" />
                  <span>
                    سياسة هامش الربح ({activeMarginPolicy.label}):{' '}
                    <strong className="font-mono-num text-[#FAD961]">
                      +{activeMarginPolicy.rule.marginPercent}%
                    </strong>
                    {(activeMarginPolicy.rule.minMarginPercent ?? 0) > 0 && (
                      <span className="mr-2 opacity-90">
                        | أقل سعر: +{activeMarginPolicy.rule.minMarginPercent}%
                      </span>
                    )}
                    {purchaseCostInput <= 0 && (
                      <span className="mr-2 text-white/85">
                        — أدخل سعر الشراء لحساب سعر البيع تلقائياً
                      </span>
                    )}
                  </span>
                </div>
                {purchaseCostInput > 0 && (salePriceManuallyEdited || minPriceManuallyEdited) && (
                  <button
                    type="button"
                    onClick={() => applyMarginPolicy(form.category, purchaseCostInput, true)}
                    className="bg-[#FAD961] hover:bg-[#f6cf43] text-slate-900 px-2.5 py-0.5 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>إعادة تطبيق الهامش</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* بيانات إضافية Section Bar */}
          <div className="bg-[#1DBA67] px-3 py-1 text-sm font-bold text-white shadow-xs">بيانات إضافية</div>

          {/* Extra Fields Grid: Row 1 (التصنيف | الماركة | المصنع) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            {renderComboField('التصنيف', form.category, handleCategoryChange, db.itemCategories, 'category')}
            {renderComboField(
              db.settings.extraCategoryLabels[0] || 'الماركة',
              form.brand || '',
              (val) => setForm({ ...form, brand: val }),
              brandOptions,
              'brand'
            )}
            {renderComboField(
              db.settings.extraCategoryLabels[1] || 'المصنع',
              form.manufacturer || '',
              (val) => setForm({ ...form, manufacturer: val }),
              manufacturerOptions,
              'manufacturer'
            )}
          </div>

          {/* Extra Fields Grid: Row 2 (باركود | كود الصنف | كود آخر للصنف | أقل كمية للصنف) */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-3">
              <label className="flex items-center justify-between text-xs font-bold mb-1">
                <span>باركود</span>
                <span title="يستخدم للبحث بالباركود أو طباعة الملصقات — اضغط (...) لتوليد رقم جديد">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600 fill-white" />
                </span>
              </label>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={form.barcode}
                  onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                  className="flex-1 min-w-0 bg-white text-slate-900 px-2 py-1 text-sm font-mono-num border border-[#0D7C40] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={generateBarcode}
                  title="توليد باركود تلقائى"
                  className="bg-[#F3F4F6] text-slate-800 border border-slate-300 px-2.5 font-bold text-xs hover:bg-white cursor-pointer shrink-0"
                >
                  ...
                </button>
              </div>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold mb-1">كود الصنف</label>
              <input
                type="text"
                value={form.itemCode1}
                onChange={(e) => setForm({ ...form, itemCode1: e.target.value })}
                className="w-full bg-white text-slate-900 px-2.5 py-1 text-sm border border-[#0D7C40] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold mb-1">كود آخر للصنف</label>
              <input
                type="text"
                value={form.itemCode2}
                onChange={(e) => setForm({ ...form, itemCode2: e.target.value })}
                className="w-full bg-white text-slate-900 px-2.5 py-1 text-sm border border-[#0D7C40] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold mb-1" title="يتم إرسال تنبيه تلقائي عند وصول الرصيد لهذا الحد">
                حد الطلب (أقل كمية)
              </label>
              <NumericInput
                min={0}
                value={form.minQuantity}
                onChange={(val) => setForm({ ...form, minQuantity: val })}
                className="w-full bg-white text-slate-900 placeholder:text-slate-400 px-2.5 py-1 text-sm font-mono-num text-left border border-[#0D7C40] focus:outline-none"
              />
            </div>
          </div>

          {/* Extra Fields Row 3: مكان الصنف (الاستاند والرف) */}
          <div className="bg-[#0F8848] border border-white/25 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <MapPin className="w-4 h-4 text-[#FAD961] shrink-0" />
                <span>مكان الصنف بالمخزن (الاستاند والرف)</span>
              </div>
              <span className="text-[11px] bg-white/15 px-2.5 py-0.5 font-mono-num font-semibold text-[#FAD961]">
                {formatItemLocation(form) || 'أدخل الاستاند والرف لتسهيل البيع والشراء والجرد'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              {renderComboField(
                'الاستاند',
                form.locationColumn || '',
                (val) => setForm({ ...form, locationColumn: val }),
                locationColumnOptions,
                'locationColumn',
                'مثال: A1 أو استاند 3'
              )}
              {renderComboField(
                'الرف',
                form.locationShelf || '',
                (val) => setForm({ ...form, locationShelf: val }),
                locationShelfOptions,
                'locationShelf',
                'مثال: 2 أو رف علوي'
              )}
            </div>
          </div>

          {/* 3 Checkboxes */}
          <div className="flex flex-wrap items-center gap-6 pt-0.5 text-sm font-semibold">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.showInTouchMenu}
                onChange={(e) => setForm({ ...form, showInTouchMenu: e.target.checked })}
                className="w-4 h-4 accent-white"
              />
              <span>يظهر فى قائمة اللمس</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isService}
                onChange={(e) => setForm({ ...form, isService: e.target.checked })}
                className="w-4 h-4 accent-white"
              />
              <span>خدمة ليس له كمية</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isUnused}
                onChange={(e) => setForm({ ...form, isUnused: e.target.checked })}
                className="w-4 h-4 accent-white"
              />
              <span>صنف غير مستخدم</span>
            </label>
          </div>

          {/* Bottom Split: Opening Stock in Warehouses & Item Units */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-1">
            {/* الكمية الافتتاحية فى المخازن (Right side in RTL) */}
            <div className="md:col-span-5 space-y-2">
              <div className="bg-[#1DBA67] px-3 py-1 text-sm font-bold">الكمية الافتتاحية فى المخازن</div>
              <div
                className={`bg-white text-slate-900 border border-[#0D7C40] h-[168px] overflow-y-auto ${
                  form.isService ? 'opacity-50 pointer-events-none' : ''
                }`}
              >
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-700 sticky top-0">
                    <tr>
                      <th className="p-1.5 border-l border-slate-200 text-right">المخزن</th>
                      <th className="p-1.5 border-l border-slate-200 text-center">الكمية</th>
                      <th className="p-1.5 text-center">سعر الشراء</th>
                    </tr>
                  </thead>
                  <tbody>
                    {db.warehouses.map((wh) => {
                      const isSel = selectedWarehouseId === wh.id;
                      return (
                        <tr
                          key={wh.id}
                          onClick={() => setSelectedWarehouseId(wh.id)}
                          className="border-b border-slate-200"
                        >
                          <td
                            className={`p-1.5 font-semibold border-l border-slate-200 ${
                              isSel ? 'bg-[#8BBDF7] text-slate-900' : ''
                            }`}
                          >
                            {wh.name}
                          </td>
                          <td className="p-0.5 border-l border-slate-200">
                            <NumericInput
                              min={0}
                              value={form.stockByWarehouse[wh.id] ?? 0}
                              onFocus={() => setSelectedWarehouseId(wh.id)}
                              onChange={(val) =>
                                setForm({
                                  ...form,
                                  stockByWarehouse: {
                                    ...form.stockByWarehouse,
                                    [wh.id]: val,
                                  },
                                })
                              }
                              className="w-full px-1.5 py-0.5 text-center font-mono-num placeholder:text-slate-400 focus:bg-blue-50 focus:outline-none"
                            />
                          </td>
                          <td className="p-0.5">
                            <NumericInput
                              min={0}
                              value={purchaseCostInput}
                              onFocus={() => setSelectedWarehouseId(wh.id)}
                              onChange={handlePurchaseCostChange}
                              className="w-full px-1.5 py-0.5 text-center font-mono-num placeholder:text-slate-400 focus:bg-blue-50 focus:outline-none"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* وحدات الصنف (Left side in RTL) */}
            <div className="md:col-span-7 space-y-2">
              <div className="bg-[#1DBA67] px-3 py-1 text-sm font-bold">وحدات الصنف</div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-bold whitespace-nowrap">الوحدة الأساسية</label>
                <div
                  className="relative w-44"
                  data-combo-wrapper="baseUnit"
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setOpenCombo((prev) => (prev === 'baseUnit' ? null : prev));
                    }
                  }}
                >
                  <div className="flex bg-white border border-[#0D7C40]">
                    <input
                      type="text"
                      value={form.baseUnit}
                      onChange={(e) => {
                        setForm({ ...form, baseUnit: e.target.value });
                        setComboShowAll(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape' || e.key === 'Enter' || e.key === 'Tab') {
                          setOpenCombo(null);
                        }
                      }}
                      className="w-full bg-white text-slate-900 px-2.5 py-1 text-xs font-semibold focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (openCombo === 'baseUnit') {
                          setOpenCombo(null);
                        } else {
                          setComboShowAll(true);
                          setOpenCombo('baseUnit');
                        }
                      }}
                      className="px-1.5 bg-[#F1F5F9] hover:bg-slate-200 text-slate-700 border-r border-slate-300 flex items-center justify-center cursor-pointer"
                      tabIndex={-1}
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {openCombo === 'baseUnit' && (
                    <div className="absolute right-0 left-0 top-full mt-0.5 bg-white text-slate-900 border border-slate-400 shadow-lg z-30 max-h-40 overflow-y-auto text-xs">
                      {STANDARD_UNITS.map((u) => (
                        <button
                          key={u}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setForm({ ...form, baseUnit: u });
                            setOpenCombo(null);
                          }}
                          className="w-full text-right px-2.5 py-1 hover:bg-[#3B82F6] hover:text-white cursor-pointer block"
                        >
                          {u}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <span className="text-[11px] text-[#074F29] font-semibold">كرتونة، قطعة، كيلو...إلخ</span>
              </div>

              <div className="grid grid-cols-12 gap-2.5">
                <div className="col-span-8 bg-white text-slate-900 h-[132px] overflow-y-auto border border-[#0D7C40]">
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-[#F8FAFC] border-b border-slate-300 text-slate-700 sticky top-0">
                      <tr>
                        <th className="p-1.5 border-l border-slate-200 text-right">اسم الوحدة</th>
                        <th className="p-1.5 border-l border-slate-200 text-center">النسبة إلى الوحدة</th>
                        <th className="p-1.5 text-center">سعر البيع</th>
                      </tr>
                    </thead>
                    <tbody>
                      {form.units.map((u, idx) => {
                        const isSel = selectedUnitId === u.id;
                        return (
                          <tr
                            key={u.id}
                            onClick={() => setSelectedUnitId(u.id)}
                            className={`cursor-pointer border-b border-slate-100 ${
                              isSel ? 'bg-[#8BBDF7] text-slate-900 font-semibold' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="p-1.5 border-l border-slate-200">
                              {idx === 0 ? displayedBaseUnit : u.name}
                            </td>
                            <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                              {idx === 0 ? 1 : u.ratioToBase}
                            </td>
                            <td className="p-1.5 text-center font-mono-num">
                              {idx === 0 ? form.salePrice : u.salePrice}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="col-span-4 flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={openAddUnitModal}
                    className="bg-[#F3F4F6] hover:bg-white text-slate-900 border border-slate-300 py-2 px-2 text-xs font-bold cursor-pointer"
                  >
                    أضف وحدة
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (form.units.length <= 1 || form.units[0]?.id === selectedUnitId) {
                        showToast('لا يمكن حذف الوحدة الأساسية', 'error');
                        return;
                      }
                      const remaining = form.units.filter((u) => u.id !== selectedUnitId);
                      setForm({ ...form, units: remaining });
                      setSelectedUnitId(remaining[0]?.id || '');
                    }}
                    className="bg-[#F3F4F6] hover:bg-white text-slate-900 border border-slate-300 py-2 px-2 text-xs font-bold cursor-pointer"
                  >
                    حذف وحدة
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const idx = form.units.findIndex((x) => x.id === selectedUnitId);
                      const u = idx >= 0 ? form.units[idx] : form.units[0];
                      if (!u) return;
                      setEditUnitPriceModal({
                        unitId: u.id,
                        name: idx === 0 ? displayedBaseUnit : u.name,
                        isBase: idx === 0,
                        salePrice: idx === 0 ? form.salePrice : u.salePrice,
                      });
                    }}
                    className="bg-[#F3F4F6] hover:bg-white text-slate-900 border border-slate-300 py-2 px-2 text-xs font-bold cursor-pointer"
                  >
                    تعديل سعر البيع
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Action Buttons (matches Screenshot_2026-11-26_112017) */}
        <div className="bg-[#15A85C] px-5 pb-4 pt-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => persist(false)}
              className="bg-[#F3F4F6] hover:bg-white text-slate-900 border border-slate-300 px-8 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
              <span>حفظ</span>
            </button>
            <button
              type="button"
              onClick={() => persist(true)}
              className="bg-[#F3F4F6] hover:bg-white text-slate-900 border border-slate-300 px-6 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#0284C7]" strokeWidth={3} />
              <span>حفظ | جديد</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="bg-[#F3F4F6] hover:bg-white text-slate-900 border border-slate-300 px-8 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <Power className="w-4 h-4 text-rose-600" />
            <span>تراجع</span>
          </button>
        </div>
      </div>

      {/* Add Unit Sub-Modal ("أضف وحدة للصنف" matching 2_effa2a32.jpg & 3_4b7cf174.jpg) */}
      {addUnitModalOpen && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4"
          onClick={() => setOpenCombo(null)}
        >
          <div
            className="bg-white text-slate-900 w-full max-w-[490px] border border-slate-500 shadow-2xl overflow-hidden"
            onClick={(e) => {
              e.stopPropagation();
              if (!(e.target as HTMLElement).closest('[data-combo-wrapper]')) {
                setOpenCombo(null);
              }
            }}
          >
            {/* Window Title Bar */}
            <div className="px-3 py-1.5 border-b border-slate-200 flex items-center justify-between bg-white">
              <span className="text-xs font-semibold text-slate-700">أضف وحدة للصنف</span>
              <button
                type="button"
                onClick={() => setAddUnitModalOpen(false)}
                className="text-slate-500 hover:text-slate-900 p-0.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="pt-5 pb-5 space-y-5">
              <h3 className="text-2xl font-normal text-slate-800 text-center">
                وحدة الصنف الرئيسية : {displayedBaseUnit}
              </h3>

              {/* اسم الوحدة الجديدة */}
              <div className="px-6 flex flex-col items-center">
                <div className="w-full max-w-[360px]">
                  <div className="flex items-end gap-3">
                    <div
                      className="relative flex-1"
                      data-combo-wrapper="newUnit"
                      onBlur={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                          setOpenCombo((prev) => (prev === 'newUnit' ? null : prev));
                        }
                      }}
                    >
                      <label className="block text-xs font-bold text-slate-700 mb-1">اسم الوحدة الجديدة</label>
                      <div className="flex border border-[#3B82F6] bg-white">
                        <input
                          type="text"
                          autoFocus
                          value={newUnitName}
                          onChange={(e) => {
                            setNewUnitName(e.target.value);
                            setComboShowAll(false);
                            setOpenCombo('newUnit');
                          }}
                          onFocus={() => {
                            setComboShowAll(false);
                            setOpenCombo('newUnit');
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape' || e.key === 'Enter' || e.key === 'Tab') {
                              setOpenCombo(null);
                            }
                          }}
                          className="w-full px-2.5 py-1 text-sm text-slate-900 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (openCombo === 'newUnit') {
                              setOpenCombo(null);
                            } else {
                              setComboShowAll(true);
                              setOpenCombo('newUnit');
                            }
                          }}
                          className="px-1.5 bg-[#F8FAFC] hover:bg-slate-200 border-r border-slate-300 text-slate-700 cursor-pointer"
                          tabIndex={-1}
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {openCombo === 'newUnit' &&
                        (() => {
                          const q = newUnitName.trim().toLowerCase();
                          const list = STANDARD_UNITS.filter(
                            (u) => u !== displayedBaseUnit && (comboShowAll || !q || u.toLowerCase().includes(q))
                          );
                          if (list.length === 0) return null;
                          return (
                            <div className="absolute right-0 left-0 top-full mt-0.5 bg-white border border-slate-400 shadow-lg z-30 max-h-40 overflow-y-auto text-xs">
                              {list.map((u) => (
                                <button
                                  key={u}
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => {
                                    setNewUnitName(u);
                                    setOpenCombo(null);
                                  }}
                                  className="w-full text-right px-2.5 py-1.5 hover:bg-[#3B82F6] hover:text-white cursor-pointer block"
                                >
                                  {u}
                                </button>
                              ))}
                            </div>
                          );
                        })()}
                    </div>
                    <span className="text-xs text-slate-600 pb-1.5 whitespace-nowrap">كرتونة/قطعة/كيلو...إلخ</span>
                  </div>
                </div>
              </div>

              {/* هل الوحدة الجديدة أكبر من الوحدة الرئيسية ؟ */}
              <div className="px-6 text-center space-y-2">
                <div className="text-xs font-bold text-slate-700">هل الوحدة الجديدة أكبر من الوحدة الرئيسية ؟</div>
                <div className="flex items-center justify-center gap-6 text-xs font-semibold text-slate-800">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="unitRelation"
                      checked={unitRelation === 'larger'}
                      onChange={() => handleFactorOrRelationChange('larger', unitFactor)}
                      className="w-3.5 h-3.5 accent-slate-800"
                    />
                    <span>أكبر من الوحدة الرئيسية</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="unitRelation"
                      checked={unitRelation === 'smaller'}
                      onChange={() => handleFactorOrRelationChange('smaller', unitFactor)}
                      className="w-3.5 h-3.5 accent-slate-800"
                    />
                    <span>أصغر من الوحدة الرئيسية</span>
                  </label>
                </div>
              </div>

              {/* Light gray ratio band shown once relation is selected (matches 3_4b7cf174.jpg) */}
              {unitRelation && (
                <div className="bg-[#EFEFEF] py-3 px-6 flex flex-col items-center gap-1.5 border-y border-slate-200">
                  <label className="text-xs font-bold text-slate-800 text-center">
                    {unitRelation === 'larger'
                      ? 'كم تحتوى الوحدة الجديدة من الوحدة الرئيسية ؟'
                      : 'كم تحتوى الوحدة الرئيسية من الوحدة الجديدة ؟'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    inputMode="decimal"
                    value={unitFactor}
                    onChange={(e) => {
                      const v = e.target.value.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
                      if (/^\d*\.?\d*$/.test(v)) handleFactorOrRelationChange(unitRelation, v);
                    }}
                    placeholder="مثال: 10"
                    className="w-36 bg-white border border-slate-400 px-2.5 py-1 text-center text-sm font-mono-num focus:outline-none focus:border-[#3B82F6]"
                  />
                </div>
              )}

              {/* سعر بيع الوحدة */}
              <div className="px-6 flex flex-col items-center">
                <div className="w-36">
                  <label className="block text-xs font-bold text-slate-700 mb-1 text-right">سعر بيع الوحدة</label>
                  <input
                    type="text"
                    dir="ltr"
                    inputMode="decimal"
                    placeholder="0"
                    value={newUnitSalePrice}
                    onChange={(e) => {
                      const v = e.target.value.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
                      if (/^\d*\.?\d*$/.test(v)) {
                        setPriceManuallyEdited(true);
                        setNewUnitSalePrice(v);
                      }
                    }}
                    className="w-full bg-white border border-[#3B82F6] px-2.5 py-1 text-center text-sm font-mono-num placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
              </div>

              {/* Bottom Buttons */}
              <div className="px-6 pt-1 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={handleConfirmAddUnit}
                  className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-5 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
                  <span>أضف الوحدة للصنف</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAddUnitModalOpen(false)}
                  className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Power className="w-4 h-4 text-rose-600" />
                  <span>تراجع</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Unit Sale Price Mini Modal */}
      {editUnitPriceModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
          <div className="bg-white text-slate-900 w-full max-w-sm border border-slate-500 shadow-2xl overflow-hidden">
            <div className="px-3 py-1.5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">تعديل سعر بيع الوحدة ({editUnitPriceModal.name})</span>
              <button
                type="button"
                onClick={() => setEditUnitPriceModal(null)}
                className="text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold mb-1">سعر البيع الجديد</label>
                <NumericInput
                  min={0}
                  autoFocus
                  value={editUnitPriceModal.salePrice}
                  onChange={(val) =>
                    setEditUnitPriceModal({ ...editUnitPriceModal, salePrice: val })
                  }
                  className="w-full border border-[#3B82F6] px-3 py-1.5 text-sm font-mono-num text-center placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              <div className="flex justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (editUnitPriceModal.isBase) {
                      setSalePriceManuallyEdited(true);
                      setForm({ ...form, salePrice: editUnitPriceModal.salePrice });
                    } else {
                      setForm({
                        ...form,
                        units: form.units.map((u) =>
                          u.id === editUnitPriceModal.unitId
                            ? { ...u, salePrice: editUnitPriceModal.salePrice }
                            : u
                        ),
                      });
                    }
                    setEditUnitPriceModal(null);
                  }}
                  className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
                  <span>موافق</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditUnitPriceModal(null)}
                  className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Power className="w-4 h-4 text-rose-600" />
                  <span>تراجع</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
