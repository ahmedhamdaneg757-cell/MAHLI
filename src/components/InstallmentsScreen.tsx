import React, { useState } from 'react';
import { CalendarClock, Check, Plus, Power } from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import { formatDisplayDate, formatMoney } from '../utils/formatters';
import { getVisibleSafes } from '../utils/sahlHelpers';
import type { InstallmentContract } from '../types/sahl';

interface Props {
  tabId: string;
}

export function InstallmentsScreen({ tabId }: Props) {
  const { db, currentUser, closeTab, saveInstallmentContract, payInstallmentEntry, showToast } = useSahl();
  const [selectedContractId, setSelectedContractId] = useState<string>(db?.installments[0]?.id || '');
  const [newModal, setNewModal] = useState(false);

  const [accountId, setAccountId] = useState(db?.accounts.find((a) => a.type === 'عميل')?.id || '');
  const [totalAmount, setTotalAmount] = useState('5000');
  const [downPayment, setDownPayment] = useState('1000');
  const [monthsCount, setMonthsCount] = useState('4');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const visibleSafes = db ? getVisibleSafes(db, currentUser) : [];
  const [collectSafeId, setCollectSafeId] = useState(visibleSafes[0]?.id || db?.safes[0]?.id || 'safe-1');

  if (!db || !currentUser) return null;

  const selectedContract =
    db.installments.find((c) => c.id === selectedContractId) || db.installments[0] || null;

  const handleCreateContract = async () => {
    const acc = db.accounts.find((a) => a.id === accountId);
    const total = Number(totalAmount);
    const down = Number(downPayment) || 0;
    const months = Math.max(1, Number(monthsCount) || 1);
    if (!acc || !total || total <= down) {
      showToast('يرجى إدخال بيانات عقد تقسيط صحيحة', 'error');
      return;
    }

    const remaining = total - down;
    const perMonth = Number((remaining / months).toFixed(2));
    const entries = Array.from({ length: months }, (_, i) => {
      const d = new Date(startDate);
      d.setMonth(d.getMonth() + i + 1);
      return {
        id: `ie-${Date.now()}-${i}`,
        number: i + 1,
        dueDate: d.toISOString().slice(0, 10),
        amount: i === months - 1 ? Number((remaining - perMonth * (months - 1)).toFixed(2)) : perMonth,
        paidAmount: 0,
        status: 'pending' as const,
      };
    });

    const contract: InstallmentContract = {
      id: '',
      contractNumber: 0,
      accountId: acc.id,
      accountName: acc.name,
      totalAmount: total,
      downPayment: down,
      remainingPrincipal: remaining,
      monthsCount: months,
      startDate,
      notes,
      installments: entries,
    };

    await saveInstallmentContract(contract);
    setNewModal(false);
  };

  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden p-4 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-6 h-6 text-[#12A154]" />
          <h1 className="text-2xl font-bold text-slate-800">إدارة التقسيط والأقساط</h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-bold text-slate-600">خزينة التحصيل:</span>
            <select
              value={collectSafeId}
              onChange={(e) => setCollectSafeId(e.target.value)}
              className="border border-slate-300 px-2 py-1.5 bg-white"
            >
              {visibleSafes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            disabled={!currentUser.permissions.installments.canManage}
            onClick={() => setNewModal(true)}
            className="bg-[#12A154] hover:bg-[#0e8a47] disabled:opacity-40 text-white px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>عقد تقسيط جديد</span>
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

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-hidden">
        {/* Contracts List */}
        <div className="lg:col-span-5 border border-slate-300 overflow-auto">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-[#12A154] text-white sticky top-0">
              <tr>
                <th className="p-2 text-center w-16">عقد #</th>
                <th className="p-2 text-right">العميل</th>
                <th className="p-2 text-center">الإجمالى</th>
                <th className="p-2 text-center">المتبقى</th>
              </tr>
            </thead>
            <tbody>
              {db.installments.map((c) => {
                const isSel = selectedContract?.id === c.id;
                return (
                  <tr
                    key={c.id}
                    onClick={() => setSelectedContractId(c.id)}
                    className={`cursor-pointer border-b border-slate-200 ${
                      isSel ? 'bg-[#12A154] text-white font-semibold' : 'hover:bg-emerald-50'
                    }`}
                  >
                    <td className="p-2 text-center font-mono-num">{c.contractNumber}</td>
                    <td className="p-2 text-right font-semibold">{c.accountName}</td>
                    <td className="p-2 text-center font-mono-num">{formatMoney(c.totalAmount)}</td>
                    <td className="p-2 text-center font-mono-num font-bold">{formatMoney(c.remainingPrincipal)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Selected Contract Schedule */}
        <div className="lg:col-span-7 border border-slate-300 flex flex-col overflow-hidden">
          {selectedContract ? (
            <>
              <div className="bg-slate-50 border-b border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-slate-800 text-sm">
                    عقد #{selectedContract.contractNumber} — {selectedContract.accountName}
                  </span>
                  {selectedContract.notes && (
                    <div className="text-slate-500 mt-0.5">{selectedContract.notes}</div>
                  )}
                </div>
                <div className="flex gap-4 font-mono-num">
                  <span>المقدم: {formatMoney(selectedContract.downPayment)}</span>
                  <span className="font-bold text-rose-700">
                    المتبقى: {formatMoney(selectedContract.remainingPrincipal)}
                  </span>
                </div>
              </div>

              <div className="flex-1 overflow-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-slate-100 border-b border-slate-300 font-bold">
                    <tr>
                      <th className="p-2 text-center">القسط</th>
                      <th className="p-2 text-center">تاريخ الاستحقاق</th>
                      <th className="p-2 text-center">قيمة القسط</th>
                      <th className="p-2 text-center">المدفوع</th>
                      <th className="p-2 text-center">الحالة</th>
                      <th className="p-2 text-center">تحصيل</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedContract.installments.map((entry) => (
                      <tr key={entry.id} className="border-b border-slate-200">
                        <td className="p-2 text-center font-mono-num font-bold">{entry.number}</td>
                        <td className="p-2 text-center font-mono-num">{formatDisplayDate(entry.dueDate)}</td>
                        <td className="p-2 text-center font-mono-num">{formatMoney(entry.amount)}</td>
                        <td className="p-2 text-center font-mono-num">{formatMoney(entry.paidAmount)}</td>
                        <td className="p-2 text-center font-bold">
                          {entry.status === 'paid' ? (
                            <span className="text-emerald-700">مسدد</span>
                          ) : entry.status === 'partial' ? (
                            <span className="text-amber-600">سداد جزئى</span>
                          ) : (
                            <span className="text-rose-600">مستحق</span>
                          )}
                        </td>
                        <td className="p-2 text-center">
                          {entry.status !== 'paid' && (
                            <button
                              type="button"
                              disabled={!currentUser.permissions.installments.canCollect}
                              onClick={() =>
                                payInstallmentEntry(
                                  selectedContract.id,
                                  entry.id,
                                  entry.amount - entry.paidAmount,
                                  collectSafeId
                                )
                              }
                              className="bg-[#12A154] hover:bg-[#0e8a47] text-white px-3 py-1 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>سداد</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">
              اختر عقد تقسيط لعرض الأقساط
            </div>
          )}
        </div>
      </div>

      {/* New Contract Modal */}
      {newModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-md border border-slate-400 shadow-2xl p-5 space-y-3">
            <h3 className="text-lg font-bold text-[#12A154]">إنشاء عقد تقسيط جديد</h3>
            <div>
              <label className="block text-xs font-bold mb-1">العميل</label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full border border-slate-300 px-3 py-1.5 text-sm bg-white"
              >
                {db.accounts
                  .filter((a) => a.type === 'عميل')
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">إجمالى المبلغ</label>
                <input
                  type="number"
                  value={totalAmount}
                  onChange={(e) => setTotalAmount(e.target.value)}
                  className="w-full border border-slate-300 px-3 py-1.5 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">المقدم</label>
                <input
                  type="number"
                  value={downPayment}
                  onChange={(e) => setDownPayment(e.target.value)}
                  className="w-full border border-slate-300 px-3 py-1.5 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">عدد الأقساط (شهور)</label>
                <input
                  type="number"
                  value={monthsCount}
                  onChange={(e) => setMonthsCount(e.target.value)}
                  className="w-full border border-slate-300 px-3 py-1.5 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">تاريخ البدء</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full border border-slate-300 px-3 py-1.5 text-sm font-mono-num"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">ملاحظات / البيان</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setNewModal(false)}
                className="bg-slate-100 border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                onClick={handleCreateContract}
                className="bg-[#12A154] text-white px-5 py-1.5 text-xs font-bold cursor-pointer"
              >
                حفظ العقد
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
