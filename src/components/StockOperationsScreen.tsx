import React, { useState } from 'react';
import { ArrowLeftRight, Check, ClipboardCheck, Power, SlidersHorizontal } from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import {
  formatDisplayDate,
  formatMoney,
  matchesItemLocation,
} from '../utils/formatters';

interface Props {
  tabId: string;
  opType: 'transfer' | 'count' | 'adjust';
}

export function StockOperationsScreen({ tabId, opType }: Props) {
  const { db, currentUser, closeTab, saveStockOperation, showToast } = useSahl();
  const [fromWhId, setFromWhId] = useState(db?.warehouses[0]?.id || 'wh-1');
  const [toWhId, setToWhId] = useState(db?.warehouses[1]?.id || db?.warehouses[0]?.id || 'wh-2');
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');
  const [valuesMap, setValuesMap] = useState<Record<string, string>>({});

  if (!db || !currentUser) return null;

  const title =
    opType === 'transfer' ? 'تحويل لمخزن' : opType === 'count' ? 'جرد مخزن' : 'تسوية مخزن';

  const items = db.items.filter((i) => {
    if (i.isService) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      i.name.toLowerCase().includes(q) ||
      String(i.codeNumber).includes(q) ||
      (i.barcode || '').toLowerCase().includes(q) ||
      (i.itemCode1 || '').toLowerCase().includes(q) ||
      matchesItemLocation(i, q)
    );
  });

  const handleApply = async () => {
    if (opType === 'transfer' && fromWhId === toWhId) {
      showToast('يجب اختيار مخزن محول إليه مختلف', 'error');
      return;
    }

    const lines = items
      .map((itm) => {
        const raw = valuesMap[itm.id];
        if (raw === undefined || raw === '') return null;
        const num = Number(raw);
        const sysQty = itm.stockByWarehouse[fromWhId] ?? 0;
        if (opType === 'transfer' && num <= 0) return null;
        if (opType === 'adjust' && num === 0) return null;
        const diffQty = opType === 'count' ? num - sysQty : num;
        return {
          itemId: itm.id,
          itemName: itm.name,
          systemQty: sysQty,
          actualOrChangeQty: num,
          diffQty,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (lines.length === 0) {
      showToast('لم تقم بإدخال أى كميات لتنفيذ العملية', 'error');
      return;
    }

    const fromWh = db.warehouses.find((w) => w.id === fromWhId);
    const toWh = db.warehouses.find((w) => w.id === toWhId);

    await saveStockOperation({
      id: '',
      operationNumber: 0,
      type: opType,
      date: new Date().toISOString().slice(0, 10),
      fromWarehouseId: fromWhId,
      fromWarehouseName: fromWh?.name || '',
      toWarehouseId: opType === 'transfer' ? toWhId : undefined,
      toWarehouseName: opType === 'transfer' ? toWh?.name : undefined,
      notes,
      username: currentUser.username,
      lines,
    });
    setValuesMap({});
    setNotes('');
  };

  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden p-4 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          {opType === 'transfer' ? (
            <ArrowLeftRight className="w-6 h-6 text-[#0891B2]" />
          ) : opType === 'count' ? (
            <ClipboardCheck className="w-6 h-6 text-[#F59E0B]" />
          ) : (
            <SlidersHorizontal className="w-6 h-6 text-[#0891B2]" />
          )}
          <h1 className="text-2xl font-bold text-slate-800">{title}</h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleApply}
            className="bg-[#12A154] hover:bg-[#0e8a47] text-white px-5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" strokeWidth={3} />
            <span>حفظ وتنفيذ</span>
          </button>
          <button
            type="button"
            onClick={() => closeTab(tabId)}
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Power className="w-4 h-4 text-rose-600" />
            <span>إغلاق</span>
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-3 border border-slate-200 text-xs">
        <div>
          <label className="block font-bold mb-1">
            {opType === 'transfer' ? 'من مخزن' : 'المخزن'}
          </label>
          <select
            value={fromWhId}
            onChange={(e) => setFromWhId(e.target.value)}
            className="w-full border border-slate-300 px-2.5 py-1.5 bg-white"
          >
            {db.warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>

        {opType === 'transfer' && (
          <div>
            <label className="block font-bold mb-1">إلى مخزن</label>
            <select
              value={toWhId}
              onChange={(e) => setToWhId(e.target.value)}
              className="w-full border border-slate-300 px-2.5 py-1.5 bg-white"
            >
              {db.warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block font-bold mb-1">بحث عن صنف</label>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="اسم الصنف / كود / استاند ورف..."
            className="w-full border border-slate-300 px-2.5 py-1.5 bg-white"
          />
        </div>

        <div>
          <label className="block font-bold mb-1">ملاحظات</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full border border-slate-300 px-2.5 py-1.5 bg-white"
          />
        </div>
      </div>

      {/* Items Grid */}
      <div className="flex-1 overflow-auto border border-slate-300">
        <table className="w-full text-xs border-collapse">
          <thead className="bg-[#12A154] text-white sticky top-0">
            <tr>
              <th className="p-2 border-l border-white/20 text-center">الاستاند</th>
              <th className="p-2 border-l border-white/20 text-center">الرف</th>
              <th className="p-2 border-l border-white/20 text-center w-20">رقم صنف</th>
              <th className="p-2 border-l border-white/20 text-right">اسم الصنف</th>
              <th className="p-2 border-l border-white/20 text-center">الوحدة</th>
              <th className="p-2 border-l border-white/20 text-center">الرصيد الحالى فى المخزن</th>
              <th className="p-2 border-l border-white/20 text-center w-40">
                {opType === 'transfer'
                  ? 'الكمية المحولة'
                  : opType === 'count'
                    ? 'الكمية الفعلية (الجرد)'
                    : 'كمية التسوية (+/-)'}
              </th>
              <th className="p-2 text-center">النتيجة / الفرق</th>
            </tr>
          </thead>
          <tbody>
            {items.map((itm, idx) => {
              const sysQty = itm.stockByWarehouse[fromWhId] ?? 0;
              const raw = valuesMap[itm.id] ?? '';
              const num = Number(raw);
              let preview = '-';
              if (raw !== '') {
                if (opType === 'transfer') preview = `المتبقى: ${formatMoney(sysQty - num)}`;
                else if (opType === 'count') preview = `الفرق: ${formatMoney(num - sysQty)}`;
                else preview = `بعد التسوية: ${formatMoney(sysQty + num)}`;
              }
              const standText = (itm.locationColumn || '').trim();
              const shelfText = (itm.locationShelf || '').trim();

              return (
                <tr key={itm.id} className={`border-b border-slate-200 ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                  <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                    {standText ? (
                      <span className="inline-block bg-sky-50 border border-sky-200 text-[#0B3C5D] px-2 py-0.5 text-[11px] font-bold">
                        {standText}
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                    {shelfText ? (
                      <span className="inline-block bg-indigo-50 border border-indigo-200 text-indigo-900 px-2 py-0.5 text-[11px] font-bold">
                        {shelfText}
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="p-2 border-l border-slate-200 text-center font-mono-num">{itm.codeNumber}</td>
                  <td className="p-2 border-l border-slate-200 text-right font-semibold">{itm.name}</td>
                  <td className="p-2 border-l border-slate-200 text-center">{itm.baseUnit}</td>
                  <td className="p-2 text-center font-mono-num font-bold">{formatMoney(sysQty)}</td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="0.01"
                      value={raw}
                      onChange={(e) => setValuesMap({ ...valuesMap, [itm.id]: e.target.value })}
                      placeholder={opType === 'count' ? String(sysQty) : '0'}
                      className="w-full border border-slate-300 px-2 py-1 text-center font-mono-num bg-white"
                    />
                  </td>
                  <td className="p-2 text-center font-mono-num font-bold text-[#0284C7]">{preview}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Recent Operations Log */}
      {db.stockOperations.filter((o) => o.type === opType).length > 0 && (
        <div className="border-t border-slate-200 pt-2">
          <div className="text-xs font-bold text-slate-600 mb-1">آخر العمليات المنفذة:</div>
          <div className="flex flex-wrap gap-2">
            {db.stockOperations
              .filter((o) => o.type === opType)
              .slice(-4)
              .reverse()
              .map((o) => (
                <div key={o.id} className="bg-slate-100 border border-slate-300 px-3 py-1 text-[11px]">
                  #{o.operationNumber} · {formatDisplayDate(o.date)} · {o.fromWarehouseName}
                  {o.toWarehouseName ? ` -> ${o.toWarehouseName}` : ''} ({o.lines.length} أصناف)
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
