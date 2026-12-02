import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Power, Printer, Search, X } from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import { exportTableToExcel, formatMoney } from '../utils/formatters';
import { triggerReliablePrint } from '../utils/printHelper';

interface Props {
  tabId: string;
  mode: 'expenses' | 'receipts';
}

export function TreasuryAnalysisScreen({ tabId, mode }: Props) {
  const { db, closeTab, openTab, showToast } = useSahl();

  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 8)}01`;

  const [periodPreset, setPeriodPreset] = useState<'today' | 'month' | 'all' | 'custom'>('month');
  const [fromDate, setFromDate] = useState<string>(monthStart);
  const [toDate, setToDate] = useState<string>(today);
  const [accountFilterId, setAccountFilterId] = useState<string>('');
  const [accountQuery, setAccountQuery] = useState<string>('');
  const [showAccountLookup, setShowAccountLookup] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [selectedCat, setSelectedCat] = useState<string>('');
  const [selectedAccKey, setSelectedAccKey] = useState<string>('');
  const [, setRefreshNonce] = useState(0);

  const isExpenses = mode === 'expenses';
  const txType = isExpenses ? 'payment' : 'receipt';
  const titleText = isExpenses ? 'تحليل المصروفات' : 'تحليل المقبوضات';

  const applyPreset = (preset: 'today' | 'month' | 'all' | 'custom') => {
    setPeriodPreset(preset);
    if (preset === 'today') {
      setFromDate(today);
      setToDate(today);
    } else if (preset === 'month') {
      setFromDate(monthStart);
      setToDate(today);
    } else if (preset === 'all') {
      setFromDate('2000-01-01');
      setToDate('2099-12-31');
    }
  };

  const filteredTxs = useMemo(() => {
    if (!db) return [];
    return db.treasuryTransactions.filter((t) => {
      if (t.type !== txType) return false;
      if (t.date < fromDate || t.date > toDate) return false;
      if (accountFilterId && t.accountId !== accountFilterId) return false;
      if (categoryFilter && (t.category || '') !== categoryFilter) return false;
      return true;
    });
  }, [db, txType, fromDate, toDate, accountFilterId, categoryFilter]);

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of filteredTxs) {
      const cat = (t.category || '').trim();
      if (!cat) continue;
      map.set(cat, (map.get(cat) || 0) + t.amount);
    }
    return Array.from(map.entries())
      .map(([category, total]) => ({ category, total: Number(total.toFixed(2)) }))
      .sort((a, b) => a.category.localeCompare(b.category));
  }, [filteredTxs]);

  const byAccount = useMemo(() => {
    const map = new Map<string, { accountId: string | null; accountName: string; total: number }>();
    for (const t of filteredTxs) {
      const name = (t.accountName || '').trim();
      if (!name) continue;
      const key = t.accountId || name;
      const prev = map.get(key);
      if (prev) {
        prev.total = Number((prev.total + t.amount).toFixed(2));
      } else {
        map.set(key, { accountId: t.accountId, accountName: name, total: Number(t.amount.toFixed(2)) });
      }
    }
    return Array.from(map.entries())
      .map(([key, val]) => ({ key, ...val }))
      .sort((a, b) => a.accountName.localeCompare(b.accountName));
  }, [filteredTxs]);

  if (!db) return null;

  const categoryOptions = isExpenses ? db.expenseCategories : db.revenueCategories;
  const selectedAccountObj = accountFilterId
    ? db.accounts.find((a) => a.id === accountFilterId) || null
    : null;

  const totalByCategory = byCategory.reduce((s, r) => s + r.total, 0);
  const totalByAccount = byAccount.reduce((s, r) => s + r.total, 0);

  const activeCat = selectedCat || byCategory[0]?.category || '';
  const activeAccRow = byAccount.find((a) => a.key === selectedAccKey) || byAccount[0] || null;

  const lookupAccounts = db.accounts.filter((a) => {
    if (!accountQuery.trim() || accountQuery.trim() === selectedAccountObj?.name) return true;
    const q = accountQuery.trim().toLowerCase();
    return a.name.toLowerCase().includes(q) || String(a.accountNumber).includes(q);
  });

  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden p-4 gap-3">
      {/* Header matching Screenshot 2_25055344.jpg */}
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-[#00A2E8]">{titleText}</h1>
        <button
          type="button"
          onClick={() => closeTab(tabId)}
          className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer"
        >
          <Power className="w-4 h-4 text-rose-600" />
          <span>إغلاق</span>
        </button>
      </div>

      {/* Filters Area matching Screenshot 2_25055344.jpg */}
      <div className="space-y-2 text-xs relative">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={periodPreset}
            onChange={(e) => applyPreset(e.target.value as 'today' | 'month' | 'all' | 'custom')}
            className="border border-slate-400 px-2.5 py-1 bg-white w-32 font-semibold"
          >
            <option value="today">اليوم</option>
            <option value="month">الشهر الحالى</option>
            <option value="all">كل الفترات</option>
            <option value="custom">مخصص</option>
          </select>
          <input
            type="date"
            value={periodPreset === 'all' ? '' : fromDate}
            onChange={(e) => {
              setPeriodPreset('custom');
              setFromDate(e.target.value || '2000-01-01');
            }}
            className="border border-slate-400 px-2 py-1 bg-white font-mono-num"
          />
          <label className="font-bold text-slate-700">إلى التاريخ</label>
          <input
            type="date"
            value={periodPreset === 'all' ? '' : toDate}
            onChange={(e) => {
              setPeriodPreset('custom');
              setToDate(e.target.value || '2099-12-31');
            }}
            className="border border-slate-400 px-2 py-1 bg-white font-mono-num"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="font-bold text-slate-700">الحساب</label>
          <div className="flex items-center gap-1">
            <input
              type="text"
              value={accountQuery}
              onFocus={() => setShowAccountLookup(true)}
              onChange={(e) => {
                setAccountQuery(e.target.value);
                if (!e.target.value) setAccountFilterId('');
                setShowAccountLookup(true);
              }}
              className="border border-slate-400 px-2.5 py-1 bg-white w-48"
            />
            <button
              type="button"
              onClick={() => setShowAccountLookup((v) => !v)}
              className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-2.5 py-1 font-bold cursor-pointer"
            >
              ...
            </button>
            {selectedAccountObj ? (
              <button
                type="button"
                onClick={() => {
                  setAccountFilterId('');
                  setAccountQuery('');
                }}
                title="مسح اختيار الحساب"
                className="bg-slate-200 hover:bg-slate-300 border border-slate-300 px-2 py-1 font-mono-num font-bold flex items-center gap-1 cursor-pointer"
              >
                <span>{selectedAccountObj.accountNumber}</span>
                <X className="w-3 h-3 text-slate-600" />
              </button>
            ) : (
              <span className="bg-slate-100 border border-slate-300 px-2.5 py-1 text-slate-400"> </span>
            )}
          </div>

          <label className="font-bold text-slate-700 mr-2">اسم البند</label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="border border-slate-400 px-2.5 py-1 bg-white min-w-[160px]"
          >
            <option value=""></option>
            {categoryOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setRefreshNonce((n) => n + 1)}
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-8 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <Search className="w-4 h-4 text-slate-700" />
            <span>عرض التقرير</span>
          </button>
        </div>

        {/* Inline Green Account Lookup */}
        {showAccountLookup && (
          <div className="absolute right-12 top-16 z-40 w-full max-w-lg border-4 border-[#12A154] bg-white shadow-2xl">
            <div className="max-h-52 overflow-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-100 border-b border-slate-300 font-bold sticky top-0">
                  <tr>
                    <th className="p-1.5 text-center w-14">رقم</th>
                    <th className="p-1.5 text-right">اسم الحساب</th>
                    <th className="p-1.5 text-center">الطبيعة</th>
                  </tr>
                </thead>
                <tbody>
                  {lookupAccounts.map((acc) => (
                    <tr
                      key={acc.id}
                      onClick={() => {
                        setAccountFilterId(acc.id);
                        setAccountQuery(acc.name);
                        setShowAccountLookup(false);
                      }}
                      className={`cursor-pointer border-b border-slate-200 ${
                        acc.id === accountFilterId
                          ? 'bg-[#12A154] text-white font-semibold'
                          : 'hover:bg-emerald-50'
                      }`}
                    >
                      <td className="p-1.5 text-center font-mono-num">{acc.accountNumber}</td>
                      <td className="p-1.5 text-right font-semibold">{acc.name}</td>
                      <td className="p-1.5 text-center">{acc.type}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="bg-slate-100 px-3 py-1.5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowAccountLookup(false)}
                className="bg-white border border-slate-300 px-4 py-1 text-xs font-bold cursor-pointer"
              >
                إخفاء
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Dual Split Side-by-Side Tables matching Screenshots 2_25055344.jpg & 3_aff4520c.jpg */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-4 overflow-hidden">
        {/* Right Column: حسب البند */}
        <div className="flex flex-col overflow-hidden gap-2">
          <div className="text-left font-bold text-[#8CC63F] text-base">حسب البند</div>
          <div className="flex-1 overflow-auto border border-slate-300 bg-white">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0">
                <tr>
                  <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                  <th className="p-2 border-l border-slate-200 text-right">البند</th>
                  <th className="p-2 text-center w-36">الإجمالى</th>
                </tr>
              </thead>
              <tbody>
                {byCategory.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="p-8 text-center text-slate-400">
                      لا توجد بنود مسجلة خلال هذه الفترة
                    </td>
                  </tr>
                ) : (
                  byCategory.map((r, idx) => {
                    const isSel = activeCat === r.category;
                    return (
                      <tr
                        key={r.category}
                        onClick={() => setSelectedCat(r.category)}
                        className={`cursor-pointer border-b border-slate-200 ${
                          isSel
                            ? 'bg-[#1BB161] text-slate-950 font-semibold'
                            : idx % 2 === 0
                              ? 'bg-white hover:bg-emerald-50'
                              : 'bg-[#F7F7F7] hover:bg-emerald-50'
                        }`}
                      >
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                        <td className="p-2 border-l border-slate-200 text-right font-semibold">{r.category}</td>
                        <td className="p-2 text-center font-mono-num font-bold">{formatMoney(r.total)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Right Footer: Total + Detailed Report + Excel + Print */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  showToast('جارى الطباعة', 'info');
                  triggerReliablePrint({
                    title: titleText,
                    filename: `treasury-analysis-${new Date().toISOString().slice(0, 10)}.html`,
                    showToast,
                  });
                }}
                className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-4 py-2 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-slate-700" />
                <span>طباعة</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportTableToExcel(
                    `${titleText}-حسب-البند`,
                    ['م', 'البند', 'الإجمالى'],
                    byCategory.map((r, idx) => [idx + 1, r.category, r.total])
                  )
                }
                className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 p-2 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
              </button>
              <button
                type="button"
                disabled={!activeCat}
                onClick={() =>
                  activeCat &&
                  openTab('invoices_list', 'الفواتير', {
                    invoicesListFilter: {
                      docFilter: isExpenses ? 'payment' : 'receipt',
                      category: activeCat,
                      fromDate,
                      toDate,
                    },
                  })
                }
                className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 px-4 py-2 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-4 h-4 text-slate-700" />
                <span>تقرير تفصيلى</span>
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-700">إجمالى</span>
              <span className="bg-[#EFEFEF] border border-slate-300 px-5 py-1.5 font-mono-num font-bold min-w-[110px] text-center">
                {formatMoney(totalByCategory)}
              </span>
            </div>
          </div>
        </div>

        {/* Left Column: حسب الحساب */}
        <div className="flex flex-col overflow-hidden gap-2">
          <div className="text-left font-bold text-[#8CC63F] text-base">حسب الحساب</div>
          <div className="flex-1 overflow-auto border border-slate-300 bg-white">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0">
                <tr>
                  <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                  <th className="p-2 border-l border-slate-200 text-right">الحساب</th>
                  <th className="p-2 text-center w-36">الإجمالى</th>
                </tr>
              </thead>
              <tbody>
                {byAccount.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="p-8 text-center text-slate-400">
                      لا توجد حسابات مسجلة خلال هذه الفترة
                    </td>
                  </tr>
                ) : (
                  byAccount.map((r, idx) => {
                    const isSel = activeAccRow?.key === r.key;
                    return (
                      <tr
                        key={r.key}
                        onClick={() => setSelectedAccKey(r.key)}
                        className={`cursor-pointer border-b border-slate-200 ${
                          isSel
                            ? 'bg-[#1BB161] text-slate-950 font-semibold'
                            : idx % 2 === 0
                              ? 'bg-white hover:bg-emerald-50'
                              : 'bg-[#F7F7F7] hover:bg-emerald-50'
                        }`}
                      >
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                        <td className="p-2 border-l border-slate-200 text-right font-semibold">{r.accountName}</td>
                        <td className="p-2 text-center font-mono-num font-bold">{formatMoney(r.total)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Left Footer: Total + Detailed Report + Excel + Print */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  showToast('جارى الطباعة', 'info');
                  triggerReliablePrint({
                    title: titleText,
                    filename: `treasury-analysis-${new Date().toISOString().slice(0, 10)}.html`,
                    showToast,
                  });
                }}
                className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-4 py-2 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-slate-700" />
                <span>طباعة</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportTableToExcel(
                    `${titleText}-حسب-الحساب`,
                    ['م', 'الحساب', 'الإجمالى'],
                    byAccount.map((r, idx) => [idx + 1, r.accountName, r.total])
                  )
                }
                className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 p-2 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
              </button>
              <button
                type="button"
                disabled={!activeAccRow}
                onClick={() =>
                  activeAccRow &&
                  openTab('invoices_list', 'الفواتير', {
                    invoicesListFilter: {
                      docFilter: isExpenses ? 'payment' : 'receipt',
                      accountId: activeAccRow.accountId || '',
                      fromDate,
                      toDate,
                    },
                  })
                }
                className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 px-4 py-2 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-4 h-4 text-slate-700" />
                <span>تقرير تفصيلى</span>
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-700">إجمالى</span>
              <span className="bg-[#EFEFEF] border border-slate-300 px-5 py-1.5 font-mono-num font-bold min-w-[110px] text-center">
                {formatMoney(totalByAccount)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
