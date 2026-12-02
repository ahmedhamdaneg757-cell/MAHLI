import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Calculator, Check, Power, X } from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import { formatMoney } from '../utils/formatters';
import { NumericInput } from './NumericInput';

interface Props {
  tabId: string;
  itemIds?: string[];
}

interface PriceDraft {
  salePrice: number;
  discountPercent: number;
}

export function BulkPriceEditScreen({ tabId, itemIds }: Props) {
  const { db, closeTab, bulkUpdatePrices, showToast } = useSahl();

  const displayedItems = useMemo(() => {
    if (!db) return [];
    if (itemIds === undefined) return db.items;
    const byId = new Map(db.items.map((itm) => [itm.id, itm]));
    const seen = new Set<string>();
    const scoped: typeof db.items = [];
    for (const id of itemIds) {
      if (seen.has(id)) continue;
      seen.add(id);
      const itm = byId.get(id);
      if (itm) scoped.push(itm);
    }
    return scoped;
  }, [db, itemIds]);

  const [drafts, setDrafts] = useState<Record<string, PriceDraft>>({});
  const [focusedCell, setFocusedCell] = useState<{ itemId: string; field: keyof PriceDraft } | null>(null);
  const [markupPercent, setMarkupPercent] = useState<number>(15);
  const [bulkDiscountPercent, setBulkDiscountPercent] = useState<number>(0);
  const [costBasis, setCostBasis] = useState<'last' | 'avg'>('last');
  const [roundToInt, setRoundToInt] = useState<boolean>(true);
  const [ignoreZeroPercent, setIgnoreZeroPercent] = useState<boolean>(true);
  const [saving, setSaving] = useState(false);
  const [confirmSaveModal, setConfirmSaveModal] = useState<{
    totalCount: number;
    changedCount: number;
    priceChangedCount: number;
    discountChangedCount: number;
  } | null>(null);

  const cellRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    const map: Record<string, PriceDraft> = {};
    for (const itm of displayedItems) {
      map[itm.id] = {
        salePrice: itm.salePrice,
        discountPercent: itm.discountPercent ?? 0,
      };
    }
    setDrafts(map);
    setFocusedCell(null);
  }, [displayedItems]);

  if (!db) return null;

  const handleCalculatePrices = () => {
    const skipMarkup = ignoreZeroPercent && markupPercent === 0;
    const shouldApplyDiscount = !ignoreZeroPercent || bulkDiscountPercent > 0;

    if (skipMarkup && !shouldApplyDiscount) {
      showToast('تم تجاهل الحساب لأن النسبة صفر', 'info');
      return;
    }

    const clampedDiscount = Math.max(0, Math.min(100, Number(bulkDiscountPercent) || 0));

    setDrafts((prev) => {
      const next = { ...prev };
      for (const itm of displayedItems) {
        const cur = next[itm.id] || {
          salePrice: itm.salePrice,
          discountPercent: itm.discountPercent ?? 0,
        };
        let nextSalePrice = cur.salePrice;
        if (!skipMarkup) {
          const baseCost = costBasis === 'last' ? itm.lastPurchasePrice : itm.avgPurchasePrice;
          if (baseCost > 0) {
            const raw = baseCost * (1 + markupPercent / 100);
            nextSalePrice = roundToInt ? Math.round(raw) : Number(raw.toFixed(2));
          }
        }
        next[itm.id] = {
          ...cur,
          salePrice: nextSalePrice,
          discountPercent: shouldApplyDiscount ? clampedDiscount : cur.discountPercent,
        };
      }
      return next;
    });

    if (!skipMarkup && shouldApplyDiscount && clampedDiscount > 0) {
      showToast(`تم حساب أسعار البيع بنسبة ${markupPercent}% وتطبيق خصم ${clampedDiscount}%`);
    } else if (!skipMarkup) {
      showToast(`تم حساب أسعار البيع بنسبة ${markupPercent}%`);
    } else {
      showToast(`تم تطبيق خصم ${clampedDiscount}% على جميع الأصناف`);
    }
  };

  const handleApplyDiscountAll = () => {
    const clampedDiscount = Math.max(0, Math.min(100, Number(bulkDiscountPercent) || 0));
    setDrafts((prev) => {
      const next = { ...prev };
      for (const itm of displayedItems) {
        const cur = next[itm.id] || {
          salePrice: itm.salePrice,
          discountPercent: itm.discountPercent ?? 0,
        };
        next[itm.id] = { ...cur, discountPercent: clampedDiscount };
      }
      return next;
    });
    showToast(`تم تطبيق خصم ${clampedDiscount}% على جميع الأصناف (${displayedItems.length} صنف)`);
  };

  const handleRequestSave = () => {
    if (displayedItems.length === 0) return;
    let changedCount = 0;
    let priceChangedCount = 0;
    let discountChangedCount = 0;
    for (const itm of displayedItems) {
      const vals = drafts[itm.id] || {
        salePrice: itm.salePrice,
        discountPercent: itm.discountPercent ?? 0,
      };
      const priceChanged = Number(vals.salePrice) !== Number(itm.salePrice);
      const discChanged = Number(vals.discountPercent) !== Number(itm.discountPercent ?? 0);
      if (priceChanged) priceChangedCount += 1;
      if (discChanged) discountChangedCount += 1;
      if (priceChanged || discChanged) changedCount += 1;
    }
    setConfirmSaveModal({
      totalCount: displayedItems.length,
      changedCount,
      priceChangedCount,
      discountChangedCount,
    });
  };

  const handleSaveAll = async () => {
    if (displayedItems.length === 0) return;
    setConfirmSaveModal(null);
    setSaving(true);
    try {
      const updates = displayedItems.map((itm) => {
        const vals = drafts[itm.id] || {
          salePrice: itm.salePrice,
          discountPercent: itm.discountPercent ?? 0,
        };
        return {
          id: itm.id,
          salePrice: vals.salePrice,
          discountPercent: vals.discountPercent,
        };
      });
      await bulkUpdatePrices(updates);
    } finally {
      setSaving(false);
    }
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    field: keyof PriceDraft
  ) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextItem = displayedItems[rowIndex + 1];
      if (nextItem) {
        const nextEl = cellRefs.current[`${nextItem.id}:${field}`];
        nextEl?.focus();
        nextEl?.select();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevItem = displayedItems[rowIndex - 1];
      if (prevItem) {
        const prevEl = cellRefs.current[`${prevItem.id}:${field}`];
        prevEl?.focus();
        prevEl?.select();
      }
    }
  };

  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3 flex items-center justify-between">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#9F2B3B]">تعديل أسعار البيع</h1>
        <button
          type="button"
          onClick={() => closeTab(tabId)}
          className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer"
        >
          <Power className="w-4 h-4 text-rose-600" />
          <span>إغلاق</span>
        </button>
      </div>

      {/* Green Tip Banner */}
      <div className="bg-[#1BB161] text-white text-center py-2.5 px-4 text-xs sm:text-sm font-semibold">
        يمكنك تعديل أسعار البيع مباشرة أمام كل صنف فى الحقول الصفراء .. أو إضافة نسبة محددة على سعر الشراء الأخير أو متوسط سعر الشراء لكل صنف
      </div>

      {/* Data Grid */}
      <div className="flex-1 overflow-auto m-4 mb-2 border border-slate-300 bg-white">
        <table className="min-w-[820px] w-auto text-xs border-collapse">
          <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
            <tr>
              <th className="p-2 border-l border-slate-200 text-center w-11">م</th>
              <th className="p-2 border-l border-slate-200 text-center w-16">رقم</th>
              <th className="p-2 border-l border-slate-200 text-right min-w-[260px]">اسم الصنف</th>
              <th className="p-2 border-l border-slate-200 text-center w-24">الوحدة</th>
              <th className="p-2 border-l border-slate-200 text-center w-32">متوسط سعر الشراء</th>
              <th className="p-2 border-l border-slate-200 text-center w-28">آخر سعر شراء</th>
              <th className="p-2 border-l border-slate-200 text-center w-24">
                {db.settings.priceListNames[0] || 'سعر البيع'}
              </th>
              <th className="p-2 border-l border-slate-200 text-center w-20">الخصم %</th>
            </tr>
          </thead>
          <tbody>
            {displayedItems.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 px-6 text-center text-slate-400 font-semibold">
                  لا توجد أصناف مطابقة للعرض
                </td>
              </tr>
            ) : (
              displayedItems.map((itm, idx) => {
                const row = drafts[itm.id] || {
                  salePrice: itm.salePrice,
                  discountPercent: itm.discountPercent ?? 0,
                };

                const renderEditableCell = (field: keyof PriceDraft) => {
                  const active = focusedCell?.itemId === itm.id && focusedCell.field === field;
                  return (
                    <td
                      className={`p-0 border-l border-slate-200 ${
                        active ? 'bg-[#1BB161] text-slate-950' : 'bg-[#EFE11A] text-slate-900'
                      }`}
                    >
                      <NumericInput
                        inputRef={(el) => {
                          cellRefs.current[`${itm.id}:${field}`] = el;
                        }}
                        min={0}
                        value={row[field]}
                        onFocus={() => {
                          setFocusedCell({ itemId: itm.id, field });
                        }}
                        onBlur={() => setFocusedCell(null)}
                        onKeyDown={(e) => handleCellKeyDown(e, idx, field)}
                        onChange={(val) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [itm.id]: { ...row, [field]: val },
                          }))
                        }
                        className="w-full px-2 py-1.5 text-center font-mono-num font-bold placeholder:text-slate-400 bg-transparent focus:outline-none"
                      />
                    </td>
                  );
                };

                return (
                  <tr key={itm.id} className="border-b border-slate-200 hover:bg-slate-50">
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{itm.codeNumber}</td>
                    <td className="p-1.5 border-l border-slate-200 font-semibold text-slate-900">{itm.name}</td>
                    <td className="p-1.5 border-l border-slate-200 text-center">{itm.baseUnit}</td>
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                      {formatMoney(itm.avgPurchasePrice)}
                    </td>
                    <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                      {formatMoney(itm.lastPurchasePrice)}
                    </td>
                    {renderEditableCell('salePrice')}
                    {renderEditableCell('discountPercent')}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Bottom Green Markup Panel + Save Button */}
      <div className="px-4 pb-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        {/* Green Calculator Box (Right in RTL) */}
        <div className="lg:col-span-7 bg-[#1BB161] text-slate-950 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-3 flex-1 min-w-[260px]">
            <div className="text-base font-bold text-slate-900">حساب أسعار البيع بإضافة النسب التالية</div>
            <div className="flex flex-wrap items-center gap-5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold">سعر البيع</span>
                <NumericInput
                  allowNegative
                  value={markupPercent}
                  onChange={(val) => setMarkupPercent(val)}
                  className="w-24 bg-white border border-slate-400 px-2 py-1 text-center text-sm font-mono-num font-bold placeholder:text-slate-400"
                />
                <span className="text-xs font-bold">%</span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-bold">الخصم</span>
                <NumericInput
                  min={0}
                  max={100}
                  value={bulkDiscountPercent}
                  onChange={(val) => setBulkDiscountPercent(Math.max(0, Math.min(100, val)))}
                  className="w-24 bg-white border border-slate-400 px-2 py-1 text-center text-sm font-mono-num font-bold placeholder:text-slate-400"
                />
                <span className="text-xs font-bold">%</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs font-bold">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="costBasis"
                  checked={costBasis === 'last'}
                  onChange={() => setCostBasis('last')}
                  className="accent-slate-900"
                />
                <span>إلى آخر سعر شراء</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="costBasis"
                  checked={costBasis === 'avg'}
                  onChange={() => setCostBasis('avg')}
                  className="accent-slate-900"
                />
                <span>إلى متوسط سعر الشراء</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs font-bold">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={roundToInt}
                  onChange={(e) => setRoundToInt(e.target.checked)}
                  className="w-3.5 h-3.5 accent-slate-900"
                />
                <span>تقريب السعر إلى رقم صحيح</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ignoreZeroPercent}
                  onChange={(e) => setIgnoreZeroPercent(e.target.checked)}
                  className="w-3.5 h-3.5 accent-slate-900"
                />
                <span>تجاهل حساب السعر إذا كانت النسبة صفر</span>
              </label>
            </div>
          </div>

          <div className="flex items-stretch gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCalculatePrices}
              className="bg-[#F3F4F6] hover:bg-white border border-slate-300 px-5 py-5 text-xs font-bold flex flex-col items-center justify-center gap-2 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Calculator className="w-6 h-6 text-amber-500" />
              <span>حساب أسعار البيع</span>
            </button>
            <button
              type="button"
              onClick={handleApplyDiscountAll}
              className="bg-[#F3F4F6] hover:bg-white border border-slate-300 px-5 py-5 text-xs font-bold flex flex-col items-center justify-center gap-2 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Calculator className="w-6 h-6 text-[#12A154]" />
              <span>تطبيق الخصم</span>
            </button>
          </div>
        </div>

        {/* Save Button (Left in RTL) */}
        <div className="lg:col-span-5 flex items-stretch">
          <button
            type="button"
            disabled={saving || displayedItems.length === 0}
            onClick={handleRequestSave}
            className="w-full max-w-[260px] bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-50 border border-slate-300 py-5 px-6 text-sm font-bold flex flex-col items-center justify-center gap-2 cursor-pointer"
          >
            <Check className="w-8 h-8 text-[#12A154]" strokeWidth={3} />
            <span>{saving ? 'جاري الحفظ...' : 'حفظ'}</span>
          </button>
        </div>
      </div>

      {/* Save Confirmation Modal */}
      {confirmSaveModal && (
        <div
          className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4"
          onClick={() => setConfirmSaveModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-[460px] border border-slate-500 shadow-2xl overflow-hidden"
          >
            <div className="bg-[#12A154] text-white px-3.5 py-2 text-xs font-bold flex items-center justify-between">
              <span>تأكيد حفظ تعديلات أسعار البيع</span>
              <button
                type="button"
                onClick={() => setConfirmSaveModal(null)}
                className="hover:opacity-80 cursor-pointer font-bold"
              >
                ✕
              </button>
            </div>
            <div className="p-6 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-full bg-amber-100 text-amber-600 flex items-center justify-center">
                <AlertTriangle className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-bold text-slate-900">
                  هل أنت متأكد من حفظ التعديلات؟
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {confirmSaveModal.changedCount > 0
                    ? `سيتم تحديث بيانات ${confirmSaveModal.changedCount} صنف معدل من أصل ${confirmSaveModal.totalCount} صنف فى قاعدة البيانات.`
                    : `لم يتم رصد تغييرات عن القيم الحالية، هل تريد تأكيد الحفظ على ${confirmSaveModal.totalCount} صنف؟`}
                </p>
              </div>

              {confirmSaveModal.changedCount > 0 && (
                <div className="grid grid-cols-2 gap-2 bg-slate-50 border border-slate-200 p-2.5 text-xs">
                  <div className="text-slate-700">
                    تعديل سعر البيع:{' '}
                    <span className="font-mono-num font-bold text-[#12A154]">
                      {confirmSaveModal.priceChangedCount}
                    </span>
                  </div>
                  <div className="text-slate-700">
                    تعديل نسبة الخصم:{' '}
                    <span className="font-mono-num font-bold text-[#0284C7]">
                      {confirmSaveModal.discountChangedCount}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  autoFocus
                  onClick={handleSaveAll}
                  className="flex-1 bg-[#12A154] hover:bg-[#0e8d49] text-white border border-[#0b723a] py-2.5 px-4 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Check className="w-4 h-4" strokeWidth={3} />
                  <span>نعم، حفظ التعديلات</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmSaveModal(null)}
                  className="flex-1 bg-[#F3F4F6] hover:bg-slate-200 text-slate-800 border border-slate-300 py-2.5 px-4 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <X className="w-4 h-4 text-rose-600" strokeWidth={3} />
                  <span>إلغاء</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
