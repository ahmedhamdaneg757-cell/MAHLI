import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Power, Printer, Plus, CheckSquare } from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import { defaultBarcodeDesign } from '../data/seedData';
import type { BarcodeDesignSettings, Item } from '../types/sahl';
import { BARCODE_PRINTERS, SingleBarcodeLabel } from './BarcodeLabelGraphic';
import { openPrintPageInNewTab, triggerReliablePrint } from '../utils/printHelper';

interface Props {
  tabId: string;
  initialItems?: Array<{ itemId: string; quantity: number }>;
}

interface LabelRow {
  itemId: string;
  checked: boolean;
  barcode: string;
  count: number;
  editedBarcode?: boolean;
}

export function BarcodePrintScreen({ tabId, initialItems }: Props) {
  const { db, closeTab, openTab, saveItem, updateSettings, showToast } = useSahl();

  const buildRowsFromInitial = (): LabelRow[] => {
    if (!db) return [];
    if (initialItems && initialItems.length > 0) {
      return initialItems
        .map((entry) => {
          const itm = db.items.find((i) => i.id === entry.itemId);
          if (!itm) return null;
          return {
            itemId: itm.id,
            checked: true,
            barcode: itm.barcode || '',
            count: Math.max(1, entry.quantity || 1),
          };
        })
        .filter(Boolean) as LabelRow[];
    }
    const first = db.items[0];
    return first
      ? [{ itemId: first.id, checked: true, barcode: first.barcode || '', count: 1 }]
      : [];
  };

  const [rows, setRows] = useState<LabelRow[]>(buildRowsFromInitial);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(() => buildRowsFromInitial()[0]?.itemId || null);
  const [activeCell, setActiveCell] = useState<{ itemId: string; field: 'barcode' | 'count' } | null>(null);
  const [addItemId, setAddItemId] = useState('');
  const [printSheetOpen, setPrintSheetOpen] = useState(false);
  const [printSandboxBlocked, setPrintSandboxBlocked] = useState(false);
  const printSheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!db || !initialItems || initialItems.length === 0) return;
    const next = initialItems
      .map((entry) => {
        const itm = db.items.find((i) => i.id === entry.itemId);
        if (!itm) return null;
        return {
          itemId: itm.id,
          checked: true,
          barcode: itm.barcode || '',
          count: Math.max(1, entry.quantity || 1),
        };
      })
      .filter(Boolean) as LabelRow[];
    setRows(next);
    setSelectedItemId(next[next.length - 1]?.itemId || null);
  }, [initialItems]);

  const design: BarcodeDesignSettings = useMemo(
    () => ({ ...defaultBarcodeDesign, ...(db?.settings.barcodeDesign || {}) }),
    [db?.settings.barcodeDesign]
  );

  if (!db) return null;

  const itemMap = new Map<string, Item>(db.items.map((i) => [i.id, i]));
  const allChecked = rows.length > 0 && rows.every((r) => r.checked);

  const handleToggleAll = () => {
    const next = !allChecked;
    setRows((prev) => prev.map((r) => ({ ...r, checked: next })));
  };

  const handleBarcodeBlur = async (row: LabelRow) => {
    const itm = itemMap.get(row.itemId);
    if (!itm) return;
    if (row.barcode.trim() !== (itm.barcode || '')) {
      await saveItem({ ...itm, barcode: row.barcode.trim() });
    }
  };

  const handleGenerateNewBarcodes = async () => {
    const updatedRows = [...rows];
    let generatedCount = 0;

    for (let idx = 0; idx < updatedRows.length; idx++) {
      const r = updatedRows[idx];
      const itm = itemMap.get(r.itemId);
      if (!itm) continue;
      if (!r.barcode.trim()) {
        const gen = '689' + Math.floor(1000000000 + Math.random() * 8999999999).toString();
        updatedRows[idx] = { ...r, barcode: gen, editedBarcode: true };
        await saveItem({ ...itm, barcode: gen });
        generatedCount++;
      }
    }

    // Also populate any other catalog items missing barcodes if none in grid were empty
    if (generatedCount === 0) {
      for (const itm of db.items) {
        if (!itm.barcode.trim()) {
          const gen = '689' + Math.floor(1000000000 + Math.random() * 8999999999).toString();
          await saveItem({ ...itm, barcode: gen });
          generatedCount++;
        }
      }
    }

    setRows(updatedRows);
    if (generatedCount > 0) {
      showToast(`تم توليد ${generatedCount} كود باركود للأصناف الجديدة`);
    } else {
      showToast('جميع الأصناف لديها أكواد باركود بالفعل', 'info');
    }
  };

  const handleAddItemRow = (itemId: string) => {
    if (!itemId) return;
    const itm = itemMap.get(itemId);
    if (!itm) return;
    if (rows.some((r) => r.itemId === itemId)) {
      setRows((prev) => prev.map((r) => (r.itemId === itemId ? { ...r, checked: true } : r)));
      return;
    }
    setRows((prev) => [...prev, { itemId: itm.id, checked: true, barcode: itm.barcode || '', count: 1 }]);
    setAddItemId('');
  };

  const handleLoadAllItems = () => {
    setRows(
      db.items.map((itm) => ({
        itemId: itm.id,
        checked: true,
        barcode: itm.barcode || '',
        count: 1,
      }))
    );
  };

  const labelsToPrint: Item[] = [];
  for (const r of rows) {
    if (!r.checked || r.count <= 0) continue;
    const itm = itemMap.get(r.itemId);
    if (!itm) continue;
    const syncedItem: Item = { ...itm, barcode: r.barcode || itm.barcode };
    const safeCount = Math.min(200, Math.max(1, Math.round(r.count)));
    for (let c = 0; c < safeCount; c++) {
      labelsToPrint.push(syncedItem);
    }
  }

  const handleOpenPrint = () => {
    if (labelsToPrint.length === 0) {
      showToast('يرجى تحديد صنف واحد على الأقل وعدد ملصقات أكبر من صفر', 'error');
      return;
    }
    setPrintSheetOpen(true);
  };

  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden">
      {/* Header */}
      <div className="no-print px-5 py-3 flex items-center justify-between">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#9F2B3B]">طباعة ملصقات الباركود</h1>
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
      <div className="no-print bg-[#1BB161] text-white text-center py-2.5 px-4 text-sm font-semibold">
        ينصح باستخدام طابعة باركود للطباعة بسهولة وسرعة
      </div>

      {/* Main Split Body */}
      <div className="no-print flex-1 p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 overflow-hidden">
        {/* Right Side: Barcode Items Grid (first in RTL) */}
        <div className="lg:col-span-7 flex flex-col border border-slate-300 bg-white overflow-hidden">
          <div className="flex-1 overflow-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                <tr>
                  <th className="p-2 border-l border-slate-200 text-center w-10">
                    <input
                      type="checkbox"
                      checked={allChecked}
                      onChange={handleToggleAll}
                      title="تحديد الكل"
                      className="w-3.5 h-3.5 accent-[#12A154] cursor-pointer"
                    />
                  </th>
                  <th className="p-2 border-l border-slate-200 text-center w-20">رقم الصنف</th>
                  <th className="p-2 border-l border-slate-200 text-right">اسم الصنف</th>
                  <th className="p-2 border-l border-slate-200 text-center w-40">كود الباركود</th>
                  <th className="p-2 text-center w-28">عدد الملصقات</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400">
                      لا توجد أصناف محددة — أضف أصنافاً من القائمة بالأسفل
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => {
                    const itm = itemMap.get(r.itemId);
                    if (!itm) return null;
                    const isBarcodeActive =
                      activeCell?.itemId === r.itemId && activeCell.field === 'barcode';
                    const isCountActive =
                      activeCell?.itemId === r.itemId && activeCell.field === 'count';

                    const isSelectedRow = selectedItemId === r.itemId;

                    return (
                      <tr
                        key={r.itemId}
                        onClick={() => setSelectedItemId(r.itemId)}
                        className="border-b border-slate-200 cursor-pointer"
                      >
                        <td className="p-1.5 border-l border-slate-200 text-center bg-white">
                          <input
                            type="checkbox"
                            checked={r.checked}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((x) =>
                                  x.itemId === r.itemId ? { ...x, checked: e.target.checked } : x
                                )
                              )
                            }
                            className="w-3.5 h-3.5 accent-[#12A154] cursor-pointer"
                          />
                        </td>
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num bg-white">
                          {itm.codeNumber}
                        </td>
                        <td
                          className={`p-1.5 border-l border-slate-200 font-semibold ${
                            isSelectedRow ? 'bg-[#1BB161] text-slate-950' : 'bg-white text-slate-900'
                          }`}
                        >
                          {itm.name}
                        </td>
                        <td
                          className={`p-0 border-l border-slate-200 ${
                            isBarcodeActive ? 'bg-[#19A860] text-white' : 'bg-[#FEF08A] text-slate-900'
                          }`}
                        >
                          <input
                            type="text"
                            value={r.barcode}
                            onFocus={() => {
                              setSelectedItemId(r.itemId);
                              setActiveCell({ itemId: r.itemId, field: 'barcode' });
                            }}
                            onBlur={() => {
                              setActiveCell(null);
                              handleBarcodeBlur(r);
                            }}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((x) =>
                                  x.itemId === r.itemId
                                    ? { ...x, barcode: e.target.value, editedBarcode: true }
                                    : x
                                )
                              )
                            }
                            className="w-full px-2 py-1.5 text-center font-mono-num font-bold bg-transparent focus:outline-none"
                          />
                        </td>
                        <td
                          className={`p-0 ${
                            isCountActive ? 'bg-[#19A860] text-white' : 'bg-[#FEF08A] text-slate-900'
                          }`}
                        >
                          <input
                            type="number"
                            min={1}
                            value={r.count}
                            onFocus={() => setActiveCell({ itemId: r.itemId, field: 'count' })}
                            onBlur={() => setActiveCell(null)}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((x) =>
                                  x.itemId === r.itemId
                                    ? { ...x, count: Math.max(0, Number(e.target.value)) }
                                    : x
                                )
                              )
                            }
                            className="w-full px-2 py-1.5 text-center font-mono-num font-bold bg-transparent focus:outline-none"
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Quick Add Item Footer */}
          <div className="bg-[#F8FAFC] border-t border-slate-300 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-1 min-w-[200px]">
              <select
                value={addItemId}
                onChange={(e) => handleAddItemRow(e.target.value)}
                className="border border-slate-300 bg-white px-2.5 py-1 text-xs flex-1 max-w-xs"
              >
                <option value="">+ إضافة صنف إلى قائمة الطباعة...</option>
                {db.items.map((itm) => (
                  <option key={itm.id} value={itm.id}>
                    {itm.codeNumber} - {itm.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleLoadAllItems}
                className="bg-white hover:bg-slate-100 border border-slate-300 px-3 py-1 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#12A154]" />
                <span>إضافة كل الأصناف</span>
              </button>
            </div>
            <div className="text-xs text-slate-600 font-semibold flex items-center gap-1.5">
              <CheckSquare className="w-3.5 h-3.5 text-[#12A154]" />
              <span>إجمالى الملصقات: </span>
              <span className="font-mono-num font-bold text-slate-900">{labelsToPrint.length}</span>
            </div>
          </div>
        </div>

        {/* Left Side: Designer, Generate, Printer Select, Print Button */}
        <div className="lg:col-span-5 flex flex-col items-start justify-start space-y-4 pt-1">
          <div className="w-full max-w-[300px] space-y-3">
            <button
              type="button"
              onClick={() => openTab('barcode_designer', 'ضبط حجم وشكل ملصقات الباركود', undefined, true)}
              className="w-full bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-3 px-4 text-sm font-bold text-slate-800 cursor-pointer"
            >
              تصميم ملصقات الباركود
            </button>

            <button
              type="button"
              onClick={handleGenerateNewBarcodes}
              className="w-full bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-3 px-4 text-sm font-bold text-slate-800 cursor-pointer"
            >
              توليد أكواد باركود للأصناف الجديدة
            </button>

            <div className="pt-2 space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">اختر طابعة الباركود</label>
              <select
                value={design.printerName}
                onChange={(e) =>
                  updateSettings({ barcodeDesign: { ...design, printerName: e.target.value } })
                }
                className="w-full border border-slate-400 bg-white px-2.5 py-1.5 text-xs font-semibold text-left"
                dir="ltr"
              >
                {BARCODE_PRINTERS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleOpenPrint}
              className="w-full bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-6 px-4 text-sm font-bold text-slate-800 flex flex-col items-center justify-center gap-2 cursor-pointer"
            >
              <Printer className="w-6 h-6 text-slate-700" />
              <span>طباعة ملصقات الباركود</span>
            </button>
          </div>
        </div>
      </div>

      {/* Printable Label Sheet Modal */}
      {printSheetOpen && (
        <div className="sahl-print-modal-root fixed inset-0 bg-black/55 flex items-center justify-center z-50 p-4">
          <div className="sahl-print-modal-card bg-white w-full max-w-4xl border border-slate-400 shadow-2xl flex flex-col max-h-[90vh]">
            <div className="no-print bg-[#12A154] text-white px-4 py-3 flex items-center justify-between">
              <h3 className="font-bold text-sm">
                معاينة طباعة ملصقات الباركود ({labelsToPrint.length} ملصق — {design.printerName})
              </h3>
              <button
                onClick={() => {
                  setPrintSheetOpen(false);
                  setPrintSandboxBlocked(false);
                }}
                className="font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {printSandboxBlocked && (
              <div className="no-print bg-amber-50 border-b border-amber-300 text-amber-900 px-4 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                <span>
                  إطار المعاينة يمنع نافذة الطباعة المباشرة هنا — اضغط «فتح صفحة الطباعة» للانتقال إلى صفحة الطباعة مباشرة.
                </span>
                <button
                  type="button"
                  onClick={() =>
                    openPrintPageInNewTab(printSheetRef.current, {
                      title: 'ملصقات الباركود',
                    })
                  }
                  className="bg-amber-600 hover:bg-amber-700 text-white px-3 py-1 text-xs font-bold cursor-pointer"
                >
                  فتح صفحة الطباعة
                </button>
              </div>
            )}

            <div className="sahl-print-modal-body flex-1 overflow-auto p-6 bg-slate-100">
              <div ref={printSheetRef} className="bg-white p-4 shadow-sm border border-slate-300 flex flex-wrap gap-2 justify-center">
                {design.isDoubleLabel
                  ? Array.from({ length: Math.ceil(labelsToPrint.length / 2) }).map((_, pairIdx) => {
                      const first = labelsToPrint[pairIdx * 2];
                      const second = labelsToPrint[pairIdx * 2 + 1];
                      return (
                        <div
                          key={pairIdx}
                          className="flex items-stretch border border-dashed border-slate-300 p-0.5 bg-white break-inside-avoid"
                          style={{ gap: `${Math.max(2, design.doubleLabelGapMm * 4)}px` }}
                        >
                          <SingleBarcodeLabel item={first} companyName={db.settings.projectName} design={design} />
                          {second && (
                            <SingleBarcodeLabel item={second} companyName={db.settings.projectName} design={design} />
                          )}
                        </div>
                      );
                    })
                  : labelsToPrint.map((itm, idx) => (
                      <SingleBarcodeLabel
                        key={`${itm.id}-${idx}`}
                        item={itm}
                        companyName={db.settings.projectName}
                        design={design}
                      />
                    ))}
              </div>
            </div>

            <div className="no-print bg-slate-100 px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-300">
              <span className="text-xs text-slate-600">
                المقاس: {design.labelWidthMm}مم عرض × {design.barcodeHeightMm}مم طول الباركود
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPrintSheetOpen(false);
                    setPrintSandboxBlocked(false);
                  }}
                  className="bg-white border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
                >
                  إغلاق
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openPrintPageInNewTab(printSheetRef.current, {
                      title: 'ملصقات الباركود',
                    });
                  }}
                  className="bg-white hover:bg-slate-50 border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
                >
                  صفحة الطباعة
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerReliablePrint({
                      element: printSheetRef.current,
                      title: 'ملصقات الباركود',
                      showToast,
                      openNewTabOnBlock: true,
                      onBlocked: () => setPrintSandboxBlocked(true),
                    });
                  }}
                  className="bg-[#12A154] text-white px-6 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة الآن</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
