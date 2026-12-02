import React, { useMemo, useRef, useState } from 'react';
import { FileText, Power, Search } from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { Invoice, InvoiceType } from '../types/sahl';
import { formatDisplayDate, formatMoney, getInvoiceTypeLabel } from '../utils/formatters';

interface Props {
  tabId: string;
  initialQuery?: string;
}

interface SerialMovementRow {
  id: string;
  itemName: string;
  serialsText: string;
  movementLabel: string;
  qtyIn: number;
  qtyOut: number;
  purchasePrice: number;
  purchaseTotal: number;
  salePrice: number;
  saleTotal: number;
  invoiceNumber: number | null;
  warehouseName: string;
  date: string;
  invoice: Invoice | null;
}

function getMovementLabel(type: InvoiceType): string {
  if (type === 'sale') return 'مبيعات';
  if (type === 'purchase') return 'مشتريات';
  return getInvoiceTypeLabel(type);
}

export function SerialSearchScreen({ tabId, initialQuery = '' }: Props) {
  const { db, openTab, closeTab, showToast } = useSahl();
  const [serialInput, setSerialInput] = useState(initialQuery);
  const [committedQuery, setCommittedQuery] = useState<string | null>(
    initialQuery.trim() ? initialQuery.trim() : null
  );
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const rows = useMemo<SerialMovementRow[]>(() => {
    if (!db || committedQuery === null) return [];
    const q = committedQuery.trim().toLowerCase();
    const results: SerialMovementRow[] = [];
    const serialsSeenInInvoices = new Set<string>();

    const sortedInvoices = [...db.invoices].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.invoiceNumber - a.invoiceNumber;
    });

    for (const inv of sortedInvoices) {
      if (inv.type === 'quote') continue;
      for (const line of inv.lines) {
        const lineSerials = (line.serials || []).map((s) => s.trim()).filter(Boolean);
        if (lineSerials.length === 0) continue;

        for (const s of lineSerials) {
          serialsSeenInInvoices.add(`${line.itemId}::${s.toLowerCase()}`);
        }

        const matched =
          !q || lineSerials.some((s) => s.toLowerCase().includes(q));
        if (!matched) continue;

        const item = db.items.find((i) => i.id === line.itemId);
        const isIn = inv.type === 'purchase' || inv.type === 'sale_return';
        const isOut =
          inv.type === 'sale' || inv.type === 'purchase_return' || inv.type === 'transfer';

        const qtyIn = isIn ? line.quantity : 0;
        const qtyOut = isOut ? line.quantity : 0;

        const purchasePrice =
          inv.type === 'purchase' || inv.type === 'purchase_return' || inv.type === 'stock_count'
            ? line.price
            : line.costAtSale || (item ? Number((item.avgPurchasePrice * (line.unitRatio || 1)).toFixed(2)) : 0);

        const purchaseTotal = Number((line.quantity * purchasePrice).toFixed(2));
        const isSaleSide = inv.type === 'sale' || inv.type === 'sale_return';
        const salePrice = isSaleSide ? line.price : 0;
        const saleTotal = isSaleSide ? line.total : 0;

        results.push({
          id: `${inv.id}_${line.id}`,
          itemName: line.itemName,
          serialsText: lineSerials.join(' , '),
          movementLabel: getMovementLabel(inv.type),
          qtyIn,
          qtyOut,
          purchasePrice,
          purchaseTotal,
          salePrice,
          saleTotal,
          invoiceNumber: inv.invoiceNumber,
          warehouseName: inv.warehouseName,
          date: inv.date,
          invoice: inv,
        });
      }
    }

    // Include item-level opening serials not yet tied to an invoice movement
    const defaultWh = db.warehouses[0]?.name || 'المخزن';
    for (const item of db.items) {
      const openingSerials = (item.serialNumbers || [])
        .map((s) => s.trim())
        .filter((s) => s && !serialsSeenInInvoices.has(`${item.id}::${s.toLowerCase()}`));
      if (openingSerials.length === 0) continue;

      const matchingSerials = !q
        ? openingSerials
        : openingSerials.filter((s) => s.toLowerCase().includes(q));
      if (matchingSerials.length === 0) continue;

      const count = matchingSerials.length;
      results.push({
        id: `item_${item.id}`,
        itemName: item.name,
        serialsText: matchingSerials.join(' , '),
        movementLabel: 'رصيد بالمخزن',
        qtyIn: count,
        qtyOut: 0,
        purchasePrice: item.avgPurchasePrice || 0,
        purchaseTotal: Number((count * (item.avgPurchasePrice || 0)).toFixed(2)),
        salePrice: item.salePrice || 0,
        saleTotal: Number((count * (item.salePrice || 0)).toFixed(2)),
        invoiceNumber: null,
        warehouseName: defaultWh,
        date: '',
        invoice: null,
      });
    }

    return results;
  }, [db, committedQuery]);

  if (!db) return null;

  const selectedRow =
    rows.find((r) => r.id === selectedRowId) || (rows.length > 0 ? rows[0] : null);

  const runSearch = (overrideQuery?: string) => {
    const q = (overrideQuery !== undefined ? overrideQuery : serialInput).trim();
    setCommittedQuery(q);
    setSelectedRowId(null);
  };

  const handleEditInvoice = (row: SerialMovementRow | null) => {
    if (!row) return;
    if (!row.invoice) {
      showToast('هذا السيريال مسجل كرصيد افتتاحى بالصنف ولا يرتبط بفاتورة', 'info');
      return;
    }
    const inv = row.invoice;
    openTab('invoice', `${getInvoiceTypeLabel(inv.type)} | ${inv.invoiceNumber}`, {
      invoiceType: inv.type,
      invoiceId: inv.id,
    });
  };

  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden select-none">
      {/* Top Header & Search Bar */}
      <div className="px-5 pt-3 pb-3 flex flex-wrap items-start justify-between gap-4 shrink-0">
        {/* Right side (title + serial input + search button) */}
        <div className="space-y-3">
          <h1 className="text-[28px] font-normal text-[#9F2B3B] leading-tight">
            بحث عن كود سيريال Serial Number
          </h1>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSearch();
            }}
            className="flex flex-col items-end gap-1.5"
          >
            <div className="flex items-center gap-3">
              <label
                htmlFor={`serial-search-input-${tabId}`}
                className="text-xs font-bold text-slate-800 whitespace-nowrap"
              >
                رقم السيريال Serial Number
              </label>
              <input
                id={`serial-search-input-${tabId}`}
                ref={inputRef}
                type="text"
                autoFocus
                value={serialInput}
                onChange={(e) => setSerialInput(e.target.value)}
                placeholder="أدخل كود السيريال أو اتركه فارغاً لعرض الكل..."
                className="w-64 border border-[#3B82F6] bg-white px-2.5 py-1 text-sm font-mono-num text-center focus:outline-none focus:ring-1 focus:ring-[#3B82F6]"
              />
            </div>

            <button
              type="submit"
              className="w-64 h-11 bg-[#F3F4F6] hover:bg-slate-200 border border-slate-400 flex items-center justify-center gap-2 text-sm font-bold text-slate-800 cursor-pointer shadow-xs"
            >
              <Search className="w-5 h-5 text-slate-700" />
              <span>بحث</span>
            </button>
          </form>
        </div>

        {/* Left side (Close button) */}
        <button
          type="button"
          onClick={() => closeTab(tabId)}
          className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-400 px-6 py-2 text-sm font-bold text-slate-800 flex items-center gap-2 cursor-pointer"
        >
          <Power className="w-4 h-4 text-rose-600" />
          <span>إغلاق</span>
        </button>
      </div>

      {/* Main Content: Results Grid + Left Sidebar */}
      <div className="flex-1 flex gap-2 px-3 pb-3 overflow-hidden">
        {/* 12-Column Serial Movement Grid */}
        <div className="flex-1 bg-white border border-slate-400 overflow-auto">
          <table className="w-full text-xs border-collapse min-w-[980px]">
            <thead className="bg-[#F8FAFC] border-b border-slate-300 sticky top-0 z-10 text-slate-800 font-semibold">
              <tr>
                <th className="p-2 border-l border-slate-200 text-right w-44">اسم الصنف</th>
                <th className="p-2 border-l border-slate-200 text-center w-40">أكواد السريال</th>
                <th className="p-2 border-l border-slate-200 text-center w-24">الحركة</th>
                <th className="p-2 border-l border-slate-200 text-center w-20">كمية وارد</th>
                <th className="p-2 border-l border-slate-200 text-center w-20">كمية صادر</th>
                <th className="p-2 border-l border-slate-200 text-center w-24">سعر الشراء</th>
                <th className="p-2 border-l border-slate-200 text-center w-24">إجمالى الشراء</th>
                <th className="p-2 border-l border-slate-200 text-center w-24">سعر البيع</th>
                <th className="p-2 border-l border-slate-200 text-center w-24">إجمالى البيع</th>
                <th className="p-2 border-l border-slate-200 text-center w-24">رقم الفاتورة</th>
                <th className="p-2 border-l border-slate-200 text-center w-28">المخزن</th>
                <th className="p-2 text-center w-28">التاريخ</th>
              </tr>
            </thead>
            <tbody>
              {committedQuery !== null && rows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="p-10 text-center text-slate-400 text-sm">
                    لا توجد حركات مسجلة مطابقة لكود السيريال "{committedQuery}"
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => {
                  const isSel = selectedRow?.id === row.id;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedRowId(row.id)}
                      onDoubleClick={() => handleEditInvoice(row)}
                      className={`cursor-pointer border-b border-slate-200 ${
                        isSel
                          ? 'bg-[#8BBDF7] text-slate-900 font-semibold'
                          : idx % 2 === 0
                            ? 'bg-white hover:bg-sky-50'
                            : 'bg-slate-50 hover:bg-sky-50'
                      }`}
                    >
                      <td className="p-2 border-l border-slate-200 text-right">{row.itemName}</td>
                      <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                        {row.serialsText}
                      </td>
                      <td className="p-2 border-l border-slate-200 text-center">{row.movementLabel}</td>
                      <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                        {formatMoney(row.qtyIn)}
                      </td>
                      <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                        {formatMoney(row.qtyOut)}
                      </td>
                      <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                        {formatMoney(row.purchasePrice)}
                      </td>
                      <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                        {formatMoney(row.purchaseTotal)}
                      </td>
                      <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                        {formatMoney(row.salePrice)}
                      </td>
                      <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                        {formatMoney(row.saleTotal)}
                      </td>
                      <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                        {row.invoiceNumber ?? '-'}
                      </td>
                      <td className="p-2 border-l border-slate-200 text-center">{row.warehouseName}</td>
                      <td className="p-2 text-center font-mono-num">
                        {row.date ? formatDisplayDate(row.date) : '-'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Left Sidebar Action: تعديل الفاتورة */}
        <aside className="w-24 shrink-0 flex flex-col gap-2">
          <button
            type="button"
            disabled={!selectedRow?.invoice}
            onClick={() => handleEditInvoice(selectedRow)}
            className="bg-[#F8FAFC] hover:bg-slate-100 disabled:opacity-45 border border-slate-400 py-3 px-1.5 flex flex-col items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer shadow-xs"
          >
            <FileText className="w-6 h-6 text-amber-500" />
            <span className="text-center leading-tight">تعديل الفاتورة</span>
          </button>
        </aside>
      </div>
    </div>
  );
}
