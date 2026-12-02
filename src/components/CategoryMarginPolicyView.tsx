import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Check,
  Percent,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { CategoryProfitMarginRule, ProfitMarginRounding } from '../types/sahl';
import {
  ROUNDING_LABELS,
  calculatePricesFromMargin,
} from '../utils/profitMarginPolicy';
import { formatMoney } from '../utils/formatters';

interface Props {
  onBack: () => void;
}

const DEFAULT_FALLBACK_RULE: CategoryProfitMarginRule = {
  marginPercent: 20,
  minMarginPercent: 10,
  rounding: 'none',
  enabled: false,
};

export function CategoryMarginPolicyView({ onBack }: Props) {
  const { db, updateSettings, addItemCategory, showToast } = useSahl();

  const [autoApply, setAutoApply] = useState<boolean>(
    db?.settings.autoApplyCategoryMargin !== false
  );
  const [defaultRule, setDefaultRule] = useState<CategoryProfitMarginRule>(
    () =>
      db?.settings.defaultProfitMargin
        ? { ...DEFAULT_FALLBACK_RULE, ...db.settings.defaultProfitMargin }
        : { ...DEFAULT_FALLBACK_RULE }
  );
  const [categoryRules, setCategoryRules] = useState<
    Record<string, CategoryProfitMarginRule>
  >(() => structuredClone(db?.settings.categoryProfitMargins || {}));

  const [search, setSearch] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [bulkMargin, setBulkMargin] = useState('25');
  const [bulkMinMargin, setBulkMinMargin] = useState('10');
  const [bulkRounding, setBulkRounding] = useState<ProfitMarginRounding>('none');
  const [sampleCost, setSampleCost] = useState<number>(100);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!db || dirty) return;
    setAutoApply(db.settings.autoApplyCategoryMargin !== false);
    setDefaultRule(
      db.settings.defaultProfitMargin
        ? { ...DEFAULT_FALLBACK_RULE, ...db.settings.defaultProfitMargin }
        : { ...DEFAULT_FALLBACK_RULE }
    );
    setCategoryRules(structuredClone(db.settings.categoryProfitMargins || {}));
  }, [db, dirty]);

  const allCategories = useMemo(() => {
    if (!db) return [];
    const set = new Set<string>(db.itemCategories || []);
    for (const key of Object.keys(categoryRules)) {
      if (key.trim()) set.add(key.trim());
    }
    for (const it of db.items) {
      if (it.category?.trim()) set.add(it.category.trim());
    }
    return Array.from(set);
  }, [db, categoryRules]);

  const itemCountByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    if (!db) return map;
    for (const it of db.items) {
      const cat = (it.category || '').trim();
      if (cat) map[cat] = (map[cat] || 0) + 1;
    }
    return map;
  }, [db]);

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allCategories;
    return allCategories.filter((c) => c.toLowerCase().includes(q));
  }, [allCategories, search]);

  if (!db) return null;

  const updateCatRule = (
    cat: string,
    patch: Partial<CategoryProfitMarginRule>,
    enableOnCreate = true
  ) => {
    setDirty(true);
    setCategoryRules((prev) => {
      const existing = prev[cat] || {
        marginPercent: defaultRule.marginPercent || 20,
        minMarginPercent: defaultRule.minMarginPercent || 0,
        rounding: defaultRule.rounding || 'none',
        enabled: enableOnCreate,
      };
      return {
        ...prev,
        [cat]: {
          ...existing,
          ...patch,
        },
      };
    });
  };

  const removeCatRule = (cat: string) => {
    setDirty(true);
    setCategoryRules((prev) => {
      const next = { ...prev };
      delete next[cat];
      return next;
    });
  };

  const handleAddCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      showToast('يرجى كتابة اسم التصنيف الجديد', 'error');
      return;
    }
    await addItemCategory(trimmed);
    setNewCategoryName('');
    setDirty(true);
    setCategoryRules((prev) => {
      if (prev[trimmed]) return prev;
      return {
        ...prev,
        [trimmed]: {
          marginPercent: Math.max(0, Number(bulkMargin) || 20),
          minMarginPercent: Math.max(0, Number(bulkMinMargin) || 0),
          rounding: bulkRounding,
          enabled: true,
        },
      };
    });
  };

  const handleBulkApply = () => {
    const m = Math.max(0, Number(bulkMargin) || 0);
    const minM = Math.max(0, Number(bulkMinMargin) || 0);
    if (allCategories.length === 0) return;
    setDirty(true);
    setCategoryRules((prev) => {
      const next = { ...prev };
      for (const cat of allCategories) {
        next[cat] = {
          marginPercent: m,
          minMarginPercent: minM,
          rounding: bulkRounding,
          enabled: true,
        };
      }
      return next;
    });
    showToast(`تم تطبيق هامش ${m}% على ${allCategories.length} تصنيف (اضغط حفظ لتأكيد السياسة)`, 'info');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const cleaned: Record<string, CategoryProfitMarginRule> = {};
      for (const [k, rule] of Object.entries(categoryRules)) {
        const key = k.trim();
        if (!key) continue;
        cleaned[key] = {
          marginPercent: Math.max(0, Number(rule.marginPercent) || 0),
          minMarginPercent: Math.max(0, Number(rule.minMarginPercent) || 0),
          rounding: rule.rounding || 'none',
          enabled: Boolean(rule.enabled),
        };
      }
      await updateSettings({
        autoApplyCategoryMargin: autoApply,
        defaultProfitMargin: {
          marginPercent: Math.max(0, Number(defaultRule.marginPercent) || 0),
          minMarginPercent: Math.max(0, Number(defaultRule.minMarginPercent) || 0),
          rounding: defaultRule.rounding || 'none',
          enabled: Boolean(defaultRule.enabled),
        },
        categoryProfitMargins: cleaned,
      });
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  const handleResetUnsaved = () => {
    setAutoApply(db.settings.autoApplyCategoryMargin !== false);
    setDefaultRule(
      db.settings.defaultProfitMargin
        ? { ...DEFAULT_FALLBACK_RULE, ...db.settings.defaultProfitMargin }
        : { ...DEFAULT_FALLBACK_RULE }
    );
    setCategoryRules(structuredClone(db.settings.categoryProfitMargins || {}));
    setDirty(false);
  };

  const activeCustomCount = Object.values(categoryRules).filter((r) => r.enabled).length;
  const defaultPreview = calculatePricesFromMargin(sampleCost, defaultRule);

  return (
    <div className="space-y-5">
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-9 h-9 bg-[#489578] text-white">
              <Percent className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-2xl font-bold text-[#489578]">
                سياسة هوامش الربح حسب التصنيف
              </h1>
              <p className="text-xs text-slate-600">
                تحديد نسبة هامش الربح الافتراضية لكل تصنيف من الأصناف ليتم احتساب سعر البيع وأقل سعر تلقائياً عند إضافة صنف جديد
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {dirty && (
            <button
              type="button"
              onClick={handleResetUnsaved}
              className="bg-slate-100 hover:bg-slate-200 border border-slate-300 px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-700" />
              <span>تراجع عن التعديلات</span>
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="bg-[#FAD961] hover:bg-[#f6cf43] border border-amber-400 px-6 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-60"
          >
            <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
            <span>{saving ? 'جارٍ الحفظ...' : 'حفظ السياسة'}</span>
          </button>
          <button
            type="button"
            onClick={onBack}
            className="bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-slate-300 px-5 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4 text-slate-700" />
            <span>عودة لإعدادات البرنامج</span>
          </button>
        </div>
      </div>

      {/* Global Auto-Apply Switch + Summary */}
      <div className="bg-[#F2FBF6] border border-[#12A154]/30 p-4 flex flex-wrap items-center justify-between gap-4">
        <label className="flex items-center gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoApply}
            onChange={(e) => {
              setDirty(true);
              setAutoApply(e.target.checked);
            }}
            className="w-4 h-4 accent-[#12A154]"
          />
          <div>
            <div className="text-sm font-bold text-slate-900">
              تطبيق سياسة هامش الربح تلقائياً عند إضافة صنف جديد
            </div>
            <div className="text-xs text-slate-600">
              عند إدخال سعر الشراء واختيار التصنيف في شاشة إضافة الصنف (أو عند الاستيراد بدون سعر بيع)، يتم حساب سعر البيع تلقائياً مع إمكانية تعديله يدوياً
            </div>
          </div>
        </label>

        <div className="flex items-center gap-4 text-xs">
          <div className="bg-white border border-slate-300 px-3 py-1.5">
            <span className="text-slate-500">التصنيفات المفعّلة: </span>
            <span className="font-bold font-mono-num text-[#12A154]">
              {activeCustomCount} / {allCategories.length}
            </span>
          </div>
          <div className="flex items-center gap-1.5 bg-white border border-slate-300 px-2.5 py-1">
            <Calculator className="w-3.5 h-3.5 text-[#489578]" />
            <span className="text-slate-600 font-semibold">سعر شراء تجريبي للمعاينة:</span>
            <input
              type="number"
              min={1}
              step="1"
              dir="ltr"
              value={sampleCost}
              onChange={(e) => setSampleCost(Math.max(1, Number(e.target.value) || 100))}
              className="w-20 border border-slate-300 px-1.5 py-0.5 text-xs font-mono-num text-center focus:outline-none focus:border-[#12A154]"
            />
          </div>
        </div>
      </div>

      {/* Default Fallback Policy Card */}
      <div className="border border-slate-300 bg-white">
        <div className="bg-[#F8FAFC] border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#489578]" />
            <h2 className="text-sm font-bold text-slate-800">
              السياسة الافتراضية العامة (للتصنيفات غير المخصصة أو الأصناف بدون تصنيف)
            </h2>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={defaultRule.enabled}
              onChange={(e) => {
                setDirty(true);
                setDefaultRule((prev) => ({ ...prev, enabled: e.target.checked }));
              }}
              className="w-4 h-4 accent-[#12A154]"
            />
            <span>تفعيل السياسة الافتراضية</span>
          </label>
        </div>

        <div className={`p-4 grid grid-cols-1 sm:grid-cols-4 gap-4 items-end ${!defaultRule.enabled ? 'opacity-65' : ''}`}>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              نسبة هامش الربح %
            </label>
            <input
              type="number"
              min={0}
              step="0.5"
              dir="ltr"
              value={defaultRule.marginPercent}
              onChange={(e) => {
                setDirty(true);
                setDefaultRule((prev) => ({
                  ...prev,
                  marginPercent: Math.max(0, Number(e.target.value) || 0),
                }));
              }}
              className="w-full border border-slate-300 px-3 py-1.5 text-sm font-mono-num text-left focus:outline-none focus:border-[#489578]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              هامش أقل سعر بيع % (اختياري)
            </label>
            <input
              type="number"
              min={0}
              step="0.5"
              dir="ltr"
              value={defaultRule.minMarginPercent ?? 0}
              onChange={(e) => {
                setDirty(true);
                setDefaultRule((prev) => ({
                  ...prev,
                  minMarginPercent: Math.max(0, Number(e.target.value) || 0),
                }));
              }}
              className="w-full border border-slate-300 px-3 py-1.5 text-sm font-mono-num text-left focus:outline-none focus:border-[#489578]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              تقريب سعر البيع
            </label>
            <select
              value={defaultRule.rounding || 'none'}
              onChange={(e) => {
                setDirty(true);
                setDefaultRule((prev) => ({
                  ...prev,
                  rounding: e.target.value as ProfitMarginRounding,
                }));
              }}
              className="w-full border border-slate-300 px-2.5 py-1.5 text-sm bg-white focus:outline-none focus:border-[#489578]"
            >
              {(Object.keys(ROUNDING_LABELS) as ProfitMarginRounding[]).map((key) => (
                <option key={key} value={key}>
                  {ROUNDING_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
            <div className="text-slate-500">معاينة على شراء {formatMoney(sampleCost)}:</div>
            <div className="font-bold text-slate-900 mt-0.5 flex items-center gap-3 font-mono-num">
              <span>البيع: {formatMoney(defaultPreview.salePrice)}</span>
              {defaultPreview.minPrice !== undefined && (
                <span className="text-slate-600">أقل سعر: {formatMoney(defaultPreview.minPrice)}</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Category Tools Bar: Search, Add Category, Bulk Apply */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 bg-[#F8FAFC] border border-slate-300 p-3">
        {/* Search */}
        <div className="lg:col-span-3 relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم التصنيف..."
            className="w-full bg-white border border-slate-300 pr-8 pl-2.5 py-1.5 text-xs focus:outline-none focus:border-[#489578]"
          />
        </div>

        {/* Add Category */}
        <div className="lg:col-span-4 flex items-center gap-1.5">
          <input
            type="text"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAddCategory()}
            placeholder="اسم تصنيف جديد..."
            className="flex-1 bg-white border border-slate-300 px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#489578]"
          />
          <button
            type="button"
            onClick={handleAddCategory}
            className="bg-[#489578] hover:bg-[#3a7c63] text-white px-3 py-1.5 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة تصنيف</span>
          </button>
        </div>

        {/* Bulk Apply */}
        <div className="lg:col-span-5 flex flex-wrap items-center justify-end gap-1.5 text-xs">
          <span className="font-bold text-slate-700">تطبيق موحد:</span>
          <input
            type="number"
            min={0}
            step="0.5"
            dir="ltr"
            value={bulkMargin}
            onChange={(e) => setBulkMargin(e.target.value)}
            title="هامش الربح %"
            className="w-16 bg-white border border-slate-300 px-1.5 py-1 text-xs font-mono-num text-center"
          />
          <span className="text-slate-500">%</span>
          <input
            type="number"
            min={0}
            step="0.5"
            dir="ltr"
            value={bulkMinMargin}
            onChange={(e) => setBulkMinMargin(e.target.value)}
            title="هامش أقل سعر %"
            className="w-16 bg-white border border-slate-300 px-1.5 py-1 text-xs font-mono-num text-center"
          />
          <span className="text-slate-500">أدنى%</span>
          <select
            value={bulkRounding}
            onChange={(e) => setBulkRounding(e.target.value as ProfitMarginRounding)}
            className="bg-white border border-slate-300 px-1.5 py-1 text-xs"
          >
            {(Object.keys(ROUNDING_LABELS) as ProfitMarginRounding[]).map((key) => (
              <option key={key} value={key}>
                {ROUNDING_LABELS[key]}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleBulkApply}
            className="bg-white hover:bg-slate-100 border border-slate-300 px-2.5 py-1 font-bold text-slate-800 cursor-pointer"
          >
            تطبيق على الكل
          </button>
        </div>
      </div>

      {/* Category Margin Policy Table */}
      <div className="border border-slate-300 overflow-x-auto bg-white">
        <table className="w-full text-xs border-collapse min-w-[780px]">
          <thead className="bg-[#489578] text-white font-bold">
            <tr>
              <th className="p-2.5 border-l border-white/20 text-right w-52">التصنيف</th>
              <th className="p-2.5 border-l border-white/20 text-center w-20">تفعيل</th>
              <th className="p-2.5 border-l border-white/20 text-center w-32">هامش الربح %</th>
              <th className="p-2.5 border-l border-white/20 text-center w-36">هامش أقل سعر %</th>
              <th className="p-2.5 border-l border-white/20 text-center w-36">التقريب</th>
              <th className="p-2.5 border-l border-white/20 text-center">
                معاينة على شراء {formatMoney(sampleCost)}
              </th>
              <th className="p-2.5 text-center w-24">إجراء</th>
            </tr>
          </thead>
          <tbody>
            {filteredCategories.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-slate-500">
                  لا توجد تصنيفات مطابقة للبحث. يمكنك إضافة تصنيف جديد من الأعلى.
                </td>
              </tr>
            ) : (
              filteredCategories.map((cat) => {
                const custom = categoryRules[cat];
                const hasCustom = Boolean(custom);
                const effectiveRule: CategoryProfitMarginRule | null = hasCustom
                  ? custom.enabled
                    ? custom
                    : null
                  : defaultRule.enabled
                    ? defaultRule
                    : null;
                const preview = effectiveRule
                  ? calculatePricesFromMargin(sampleCost, effectiveRule)
                  : null;
                const itemsCount = itemCountByCategory[cat] || 0;
                const invalidMin =
                  hasCustom &&
                  custom.enabled &&
                  (custom.minMarginPercent ?? 0) > custom.marginPercent;

                return (
                  <tr
                    key={cat}
                    className={`border-b border-slate-200 hover:bg-slate-50 ${
                      hasCustom && custom.enabled ? 'bg-[#F7FCF9]' : ''
                    }`}
                  >
                    <td className="p-2.5 border-l border-slate-200">
                      <div className="font-bold text-slate-900">{cat}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                        <span>عدد الأصناف: {itemsCount}</span>
                        {!hasCustom && defaultRule.enabled && (
                          <span className="bg-slate-100 text-slate-700 border border-slate-200 px-1.5 py-0.5 text-[10px]">
                            يستخدم الافتراضي
                          </span>
                        )}
                        {hasCustom && !custom.enabled && (
                          <span className="bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 text-[10px]">
                            موقوف لهذا التصنيف
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="p-2 border-l border-slate-200 text-center">
                      <input
                        type="checkbox"
                        checked={hasCustom ? custom.enabled : false}
                        onChange={(e) =>
                          updateCatRule(cat, { enabled: e.target.checked }, e.target.checked)
                        }
                        className="w-4 h-4 accent-[#12A154] cursor-pointer"
                        title="تفعيل سياسة مخصصة لهذا التصنيف"
                      />
                    </td>

                    <td className="p-2 border-l border-slate-200">
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="0.5"
                          dir="ltr"
                          value={hasCustom ? custom.marginPercent : ''}
                          placeholder={defaultRule.enabled ? String(defaultRule.marginPercent) : '0'}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            updateCatRule(cat, { marginPercent: val, enabled: true });
                          }}
                          className="w-full border border-slate-300 bg-white px-2.5 py-1 text-sm font-mono-num text-left focus:outline-none focus:border-[#12A154]"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 pointer-events-none">
                          %
                        </span>
                      </div>
                    </td>

                    <td className="p-2 border-l border-slate-200">
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          step="0.5"
                          dir="ltr"
                          value={hasCustom ? (custom.minMarginPercent ?? 0) : ''}
                          placeholder={defaultRule.enabled ? String(defaultRule.minMarginPercent ?? 0) : '0'}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            updateCatRule(cat, { minMarginPercent: val, enabled: true });
                          }}
                          className={`w-full border bg-white px-2.5 py-1 text-sm font-mono-num text-left focus:outline-none focus:border-[#12A154] ${
                            invalidMin ? 'border-amber-500' : 'border-slate-300'
                          }`}
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 pointer-events-none">
                          %
                        </span>
                      </div>
                      {invalidMin && (
                        <div className="text-[10px] text-amber-700 flex items-center gap-1 mt-0.5">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>أكبر من هامش البيع</span>
                        </div>
                      )}
                    </td>

                    <td className="p-2 border-l border-slate-200">
                      <select
                        value={hasCustom ? (custom.rounding || 'none') : (defaultRule.rounding || 'none')}
                        onChange={(e) =>
                          updateCatRule(cat, {
                            rounding: e.target.value as ProfitMarginRounding,
                            enabled: true,
                          })
                        }
                        className="w-full border border-slate-300 bg-white px-2 py-1 text-xs focus:outline-none focus:border-[#12A154]"
                      >
                        {(Object.keys(ROUNDING_LABELS) as ProfitMarginRounding[]).map((key) => (
                          <option key={key} value={key}>
                            {ROUNDING_LABELS[key]}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="p-2 border-l border-slate-200 text-center">
                      {preview ? (
                        <div className="font-mono-num">
                          <span className="font-bold text-[#12A154]">
                            بيع: {formatMoney(preview.salePrice)}
                          </span>
                          {preview.minPrice !== undefined && (
                            <span className="text-slate-600 mr-2">
                              | أدنى: {formatMoney(preview.minPrice)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">غير مطبق</span>
                      )}
                    </td>

                    <td className="p-2 text-center">
                      {hasCustom ? (
                        <button
                          type="button"
                          onClick={() => removeCatRule(cat)}
                          title="إلغاء التخصيص والعودة للافتراضي"
                          className="text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-2 py-1 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>مسح</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            updateCatRule(cat, {
                              marginPercent: defaultRule.marginPercent || 20,
                              minMarginPercent: defaultRule.minMarginPercent || 10,
                              rounding: defaultRule.rounding || 'none',
                              enabled: true,
                            })
                          }
                          className="text-[#489578] hover:underline text-[11px] font-bold cursor-pointer"
                        >
                          تخصيص
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
