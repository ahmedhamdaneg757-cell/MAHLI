import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, PlusSquare, Power, Printer, X } from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import { deriveGranularPermissions } from '../data/seedData';
import type { Account, TreasuryTransaction } from '../types/sahl';
import { AccountFormModal } from './AccountsScreen';
import { formatMoney, formatDisplayDate } from '../utils/formatters';
import { calculateSafeCommission, getVisibleSafes } from '../utils/sahlHelpers';
import { PrintDocumentRenderer } from './PrintDocumentRenderer';
import { resolvePrintTemplate } from '../utils/printTemplates';
import { openPrintPageInNewTab, triggerReliablePrint } from '../utils/printHelper';

interface Props {
  tabId: string;
  voucherType: 'receipt' | 'payment';
  initialVoucherId?: string;
  prefillAccountId?: string;
  prefillAmount?: number;
  isModal?: boolean;
  onClose?: () => void;
}

export function TreasuryVoucherScreen({
  tabId,
  voucherType,
  initialVoucherId,
  prefillAccountId,
  prefillAmount,
  isModal = false,
  onClose,
}: Props) {
  const { db, currentUser, closeTab, saveTreasuryTx, saveAccount, showToast } = useSahl();
  const handleClose = () => (onClose ? onClose() : closeTab(tabId));

  const existingTx = initialVoucherId
    ? db?.treasuryTransactions.find((t) => t.id === initialVoucherId) || null
    : null;

  const today = new Date().toISOString().slice(0, 10);
  const nowTime = new Date().toLocaleTimeString('ar-EG');

  const prefillAcc = db?.accounts.find((a) => a.id === (existingTx?.accountId ?? prefillAccountId)) || null;

  const [editingId, setEditingId] = useState<string>(existingTx?.id || '');
  const [amount, setAmount] = useState<string>(
    existingTx ? String(existingTx.amount) : prefillAmount ? String(prefillAmount) : ''
  );
  const [accountId, setAccountId] = useState<string | null>(existingTx?.accountId ?? prefillAcc?.id ?? null);
  const [accountName, setAccountName] = useState<string>(existingTx?.accountName ?? prefillAcc?.name ?? '');
  const [showAccountGrid, setShowAccountGrid] = useState(false);
  const [accountLookupIndex, setAccountLookupIndex] = useState(0);
  const [editAccountModal, setEditAccountModal] = useState<Account | null>(null);
  const [category, setCategory] = useState<string>(existingTx?.category || '');
  const [notes, setNotes] = useState<string>(existingTx?.notes || '');

  const visibleSafes = useMemo(
    () => (db ? getVisibleSafes(db, currentUser, existingTx?.safeId) : []),
    [db, currentUser, existingTx?.safeId]
  );

  const [safeId, setSafeId] = useState<string>(
    existingTx?.safeId ?? visibleSafes[0]?.id ?? db?.safes[0]?.id ?? 'safe-1'
  );
  const [reference, setReference] = useState<string>(existingTx?.reference || '');
  const [date, setDate] = useState<string>(existingTx?.date || today);
  const [time, setTime] = useState<string>(existingTx?.time || nowTime);
  const [printCheck, setPrintCheck] = useState<boolean>(false);
  const [printPreview, setPrintPreview] = useState<{
    tx: TreasuryTransaction;
    keepOpenNew: boolean;
    afterBalance: number | null;
  } | null>(null);
  const [autoPrintPending, setAutoPrintPending] = useState<boolean>(false);
  const [printSandboxBlocked, setPrintSandboxBlocked] = useState<boolean>(false);

  const dateInputRef = useRef<HTMLInputElement>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const accountInputRef = useRef<HTMLInputElement>(null);
  const notesInputRef = useRef<HTMLInputElement>(null);
  const accountLookupWrapperRef = useRef<HTMLDivElement>(null);
  const printSheetRef = useRef<HTMLDivElement>(null);

  const perms = useMemo(
    () => (currentUser ? deriveGranularPermissions(currentUser.permissions) : null),
    [currentUser]
  );

  useEffect(() => {
    if (!showAccountGrid) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (
        accountLookupWrapperRef.current &&
        !accountLookupWrapperRef.current.contains(e.target as Node)
      ) {
        setShowAccountGrid(false);
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [showAccountGrid]);

  if (!db) return null;

  const isReceipt = voucherType === 'receipt';
  const selectedSafe = safeId ? db.safes.find((s) => s.id === safeId) : undefined;
  const numAmount = Number(amount) || 0;
  const previewCommission = isReceipt ? calculateSafeCommission(selectedSafe, numAmount) : 0;
  const nextMovementNumber =
    existingTx?.movementNumber ||
    db.treasuryTransactions.reduce((m, t) => Math.max(m, t.movementNumber), 0) + 1;

  const resolvedAccountId =
    accountId ||
    (accountName.trim()
      ? db.accounts.find((a) => a.name.trim() === accountName.trim())?.id || null
      : null);

  const selectedAccount = resolvedAccountId
    ? db.accounts.find((a) => a.id === resolvedAccountId) || null
    : null;
  const accountNetBalance = selectedAccount ? selectedAccount.debit - selectedAccount.credit : null;
  const projectedBalance =
    accountNetBalance !== null && numAmount > 0
      ? Number((accountNetBalance + (isReceipt ? -numAmount : numAmount)).toFixed(2))
      : null;

  const baseCategories = isReceipt ? db.revenueCategories : db.expenseCategories;
  const categoriesList =
    category && !baseCategories.includes(category) ? [category, ...baseCategories] : baseCategories;

  const filteredAccounts = db.accounts.filter((a) => {
    if (!accountName.trim()) return true;
    const q = accountName.trim().toLowerCase();
    return (
      a.name.toLowerCase().includes(q) ||
      a.code.toLowerCase().includes(q) ||
      a.mobile.includes(q) ||
      String(a.accountNumber).includes(q)
    );
  });

  const selectAccount = (acc: Account) => {
    setAccountId(acc.id);
    setAccountName(acc.name);
    setShowAccountGrid(false);
    setTimeout(() => notesInputRef.current?.focus(), 0);
  };

  const resetForm = () => {
    setEditingId('');
    setAmount('');
    setAccountId(null);
    setAccountName('');
    setShowAccountGrid(false);
    setAccountLookupIndex(0);
    setCategory('');
    setNotes('');
    setReference('');
    setDate(new Date().toISOString().slice(0, 10));
    setTime(new Date().toLocaleTimeString('ar-EG'));
    setTimeout(() => amountInputRef.current?.focus(), 0);
  };

  const handleSave = async (keepOpenNew: boolean) => {
    const numAmt = Number(amount);
    if (!numAmt || numAmt <= 0) {
      showToast('يرجى إدخال مبلغ صحيح أكبر من صفر', 'error');
      amountInputRef.current?.focus();
      return;
    }
    const sf = safeId ? db.safes.find((s) => s.id === safeId) : null;
    if (!sf && !perms?.allowSkipSafeInVoucher) {
      showToast('يرجى اختيار الخزينة أو طريقة السداد', 'error');
      return;
    }

    const finalAccountId = resolvedAccountId;
    const finalAccountName = selectedAccount?.name || accountName.trim();
    const afterBal =
      selectedAccount !== null
        ? Number(
            (
              selectedAccount.debit -
              selectedAccount.credit +
              (isReceipt ? -numAmt : numAmt)
            ).toFixed(2)
          )
        : null;

    const saved = await saveTreasuryTx({
      id: editingId,
      movementNumber: nextMovementNumber,
      type: voucherType,
      amount: numAmt,
      accountId: finalAccountId,
      accountName: finalAccountName,
      category: category.trim(),
      notes,
      safeId: sf?.id || '',
      safeName: sf?.name || '',
      reference,
      date,
      time,
      username: currentUser?.username || 'مدير النظام',
    });
    if (!saved) return;

    if (printCheck) {
      setPrintSandboxBlocked(false);
      setAutoPrintPending(true);
      setPrintPreview({ tx: saved, keepOpenNew, afterBalance: afterBal });
      return;
    }

    if (keepOpenNew) {
      resetForm();
    } else {
      handleClose();
    }
  };

  useEffect(() => {
    if (!printPreview || !autoPrintPending) return;
    const timer = setTimeout(() => {
      setAutoPrintPending(false);
      const label = printPreview.tx.type === 'receipt' ? 'سند قبض' : 'سند صرف';
      triggerReliablePrint({
        element: printSheetRef.current,
        title: `${label} #${printPreview.tx.movementNumber}`,
        showToast,
        openNewTabOnBlock: false,
        onBlocked: () => setPrintSandboxBlocked(true),
      });
    }, 90);
    return () => clearTimeout(timer);
  }, [printPreview, autoPrintPending]);

  const highlightedAccount = filteredAccounts[accountLookupIndex] || filteredAccounts[0] || null;

  return (
    <div
      className={`flex-1 bg-white overflow-y-auto ${isModal ? 'p-5' : 'px-5 py-4'}`}
      onKeyDown={(e) => {
        if (e.key === 'F9') {
          e.preventDefault();
          handleSave(false);
        } else if (e.key === 'F12') {
          e.preventDefault();
          handleSave(true);
        }
      }}
    >
      <div className="relative w-full">
        {/* Right-aligned Sahl Voucher Form Column (matches 2_648094d9.jpg & 3_43c871e8.jpg) */}
        <div className={`${isModal ? 'w-full' : 'w-full max-w-[490px]'} space-y-3`}>
          <div className="flex items-center justify-start pb-1">
            <h1 className="text-3xl font-bold text-[#9F2B3B]">{isReceipt ? 'قبض' : 'صرف'}</h1>
          </div>

          {/* المبلغ */}
          <div className={isModal ? 'w-full' : 'w-full max-w-[260px]'}>
            <label className="block text-xs font-bold text-slate-700 mb-1">المبلغ</label>
            <input
              ref={amountInputRef}
              type="number"
              step="0.01"
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  accountInputRef.current?.focus();
                  setShowAccountGrid(true);
                  setAccountLookupIndex(0);
                }
              }}
              className="w-full border border-slate-400 focus:border-[#3B82F6] focus:ring-1 focus:ring-[#3B82F6] px-2.5 py-1.5 text-base font-bold font-mono-num text-right focus:outline-none"
            />
          </div>

          {/* الحساب + ... + رقم الحساب + الرصيد */}
          <div ref={accountLookupWrapperRef} className="relative">
            <label className="block text-xs font-bold text-slate-700 mb-1">الحساب</label>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                ref={accountInputRef}
                type="text"
                value={accountName}
                onFocus={() => {
                  setShowAccountGrid(true);
                  setAccountLookupIndex(0);
                }}
                onChange={(e) => {
                  setAccountName(e.target.value);
                  setAccountId(null);
                  setAccountLookupIndex(0);
                  setShowAccountGrid(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setShowAccountGrid(true);
                    setAccountLookupIndex((i) => Math.min(Math.max(0, filteredAccounts.length - 1), i + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setAccountLookupIndex((i) => Math.max(0, i - 1));
                  } else if (e.key === 'Enter' && showAccountGrid && highlightedAccount) {
                    e.preventDefault();
                    selectAccount(highlightedAccount);
                  } else if (e.key === 'Escape') {
                    setShowAccountGrid(false);
                  }
                }}
                className={`${isModal ? 'flex-1 min-w-[180px]' : 'w-[260px]'} border border-slate-400 focus:border-[#3B82F6] focus:ring-1 focus:ring-[#3B82F6] px-2.5 py-1.5 text-sm focus:outline-none`}
              />
              <button
                type="button"
                title="عرض قائمة الحسابات"
                onClick={() => {
                  setShowAccountGrid((v) => !v);
                  setAccountLookupIndex(0);
                }}
                className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-2.5 py-1.5 text-sm font-bold cursor-pointer leading-none h-[34px]"
              >
                ...
              </button>
              <div
                title="رقم الحساب"
                className="min-w-[30px] h-[34px] bg-slate-200 border border-slate-200 px-2 flex items-center justify-center text-xs font-mono-num font-bold text-slate-700"
              >
                {selectedAccount ? selectedAccount.accountNumber : ''}
              </div>
              {accountNetBalance !== null && (
                <div className="bg-slate-100 border border-slate-300 px-2.5 h-[34px] flex items-center gap-2 text-xs font-mono-num font-bold whitespace-nowrap">
                  <span>
                    {accountNetBalance === 0
                      ? 'الرصيد: 0'
                      : `${formatMoney(Math.abs(accountNetBalance))} ${accountNetBalance >= 0 ? 'عليه' : 'له'}`}
                  </span>
                  {projectedBalance !== null && (
                    <span className="text-[#12A154] border-r border-slate-300 pr-2">
                      بعد السند: {formatMoney(Math.abs(projectedBalance))}{' '}
                      {projectedBalance === 0 ? '' : projectedBalance > 0 ? 'عليه' : 'له'}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Wide Inline Accounts Lookup Overlay (matches 3_43c871e8.jpg) */}
            {showAccountGrid && (
              <div
                className={`${
                  isModal ? 'relative mt-1' : 'absolute right-0 left-auto w-[min(1180px,calc(100vw-48px))] mt-1'
                } z-30 border-4 border-[#12A154] bg-white shadow-2xl flex flex-col`}
              >
                <div className="max-h-80 overflow-auto">
                  <table className="w-full text-xs border-collapse whitespace-nowrap">
                    <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-700 sticky top-0">
                      <tr>
                        <th className="p-2 text-center w-12">م</th>
                        <th className="p-2 text-right">اسم الحساب</th>
                        <th className="p-2 text-center">كود</th>
                        <th className="p-2 text-center">له</th>
                        <th className="p-2 text-center">عليه</th>
                        <th className="p-2 text-center">موبايل</th>
                        <th className="p-2 text-center">إيميل</th>
                        <th className="p-2 text-center">عنوان</th>
                        <th className="p-2 text-center">عنوان ٢</th>
                        <th className="p-2 text-center">معلومات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAccounts.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="p-6 text-center text-slate-400">
                            لا توجد حسابات مطابقة
                          </td>
                        </tr>
                      ) : (
                        filteredAccounts.map((acc, idx) => {
                          const isHighlighted = idx === accountLookupIndex;
                          return (
                            <tr
                              key={acc.id}
                              onMouseEnter={() => setAccountLookupIndex(idx)}
                              onClick={() => selectAccount(acc)}
                              className={`cursor-pointer border-b border-slate-200 ${
                                isHighlighted
                                  ? 'bg-[#12A154] text-white font-semibold'
                                  : idx % 2 === 1
                                    ? 'bg-slate-50 hover:bg-emerald-50 text-slate-800'
                                    : 'bg-white hover:bg-emerald-50 text-slate-800'
                              }`}
                            >
                              <td className="p-1.5 text-center font-mono-num">{acc.accountNumber}</td>
                              <td className="p-1.5 text-right font-semibold">{acc.name}</td>
                              <td className="p-1.5 text-center font-mono-num">{acc.code || ''}</td>
                              <td className="p-1.5 text-center font-mono-num">{formatMoney(acc.credit)}</td>
                              <td className="p-1.5 text-center font-mono-num">{formatMoney(acc.debit)}</td>
                              <td className="p-1.5 text-center font-mono-num">{acc.mobile || ''}</td>
                              <td className="p-1.5 text-center">{acc.email || ''}</td>
                              <td className="p-1.5 text-center">{acc.address || ''}</td>
                              <td className="p-1.5 text-center">{acc.address2 || ''}</td>
                              <td className="p-1.5 text-center">{acc.notes || ''}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="bg-[#12A154] px-3 py-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAccountGrid(false)}
                    className="bg-[#F3F4F6] hover:bg-white border border-slate-300 px-7 py-1.5 text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    إخفاء
                  </button>
                  <button
                    type="button"
                    disabled={!highlightedAccount}
                    onClick={() => highlightedAccount && setEditAccountModal(highlightedAccount)}
                    className="bg-[#F3F4F6] hover:bg-white disabled:opacity-50 border border-slate-300 px-7 py-1.5 text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    تعديل
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* بند الإيراد / بند المصروف */}
          <div className={isModal ? 'w-full' : 'w-full max-w-[260px]'}>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isReceipt ? 'بند الإيراد' : 'بند المصروف'}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full border border-slate-400 focus:border-[#3B82F6] px-2.5 py-1.5 text-sm bg-white focus:outline-none"
            >
              <option value="" />
              {categoriesList.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* ملاحظات */}
          <div className="w-full">
            <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات</label>
            <input
              ref={notesInputRef}
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full border border-slate-400 focus:border-[#3B82F6] px-2.5 py-1.5 text-sm focus:outline-none"
            />
          </div>

          {/* الخزينة أو البنك */}
          <div className={isModal ? 'w-full' : 'w-full max-w-[295px]'}>
            <label className="block text-xs font-bold text-slate-700 mb-1">الخزينة أو البنك</label>
            <div className="flex items-center gap-1.5">
              <select
                value={safeId}
                onChange={(e) => setSafeId(e.target.value)}
                className="flex-1 border border-slate-400 focus:border-[#3B82F6] px-2.5 py-1.5 text-sm bg-white focus:outline-none"
              >
                {!safeId && <option value="" />}
                {visibleSafes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                title="مسح اختيار الخزينة"
                onClick={() => setSafeId('')}
                className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-2 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isReceipt && previewCommission > 0 && (
              <div className="mt-1 text-[11px] bg-amber-50 border border-amber-200 text-amber-800 px-2 py-1 font-semibold flex items-center justify-between">
                <span>عمولة السداد: {formatMoney(previewCommission)}</span>
                <span>الصافى بالخزينة: {formatMoney(numAmount - previewCommission)}</span>
              </div>
            )}
          </div>

          {/* المرجع */}
          <div className={isModal ? 'w-full' : 'w-full max-w-[260px]'}>
            <label className="block text-xs font-bold text-slate-700 mb-1">المرجع</label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              className="w-full border border-slate-400 focus:border-[#3B82F6] px-2.5 py-1.5 text-sm font-mono-num focus:outline-none"
            />
          </div>

          {/* رقم الحركة + التاريخ والوقت */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-4 text-xs font-bold text-slate-700">
              <span>رقم الحركة</span>
              <span className="font-mono-num text-slate-900 text-sm">{nextMovementNumber}</span>
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="block text-xs font-bold text-slate-700 mb-1">التاريخ</label>
                <input
                  ref={dateInputRef}
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full border border-slate-400 px-2.5 py-1.5 text-sm font-mono-num"
                />
              </div>
              <button
                type="button"
                title={`التاريخ المعروض: ${formatDisplayDate(date)}`}
                onClick={() => {
                  const el = dateInputRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
                  if (el?.showPicker) el.showPicker();
                  else el?.focus();
                }}
                className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-2.5 h-[34px] text-xs font-bold cursor-pointer"
              >
                ...
              </button>
              <div className="flex-1">
                <label className="block text-xs font-bold text-slate-700 mb-1">الوقت</label>
                <input
                  type="text"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full border border-slate-400 px-2.5 py-1.5 text-sm font-mono-num"
                />
              </div>
            </div>
          </div>

          {/* Bottom Action Row matching 2_648094d9.jpg (طباعة under حفظ) */}
          <div className="pt-4 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="flex flex-col items-start gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSave(false)}
                  className="bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-slate-300 px-7 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer min-w-[126px] justify-center"
                >
                  <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
                  <span>حفظ</span>
                </button>
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={printCheck}
                    onChange={(e) => setPrintCheck(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#12A154]"
                  />
                  <span>طباعة</span>
                </label>
              </div>

              <button
                type="button"
                onClick={() => handleSave(true)}
                className="bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-slate-300 px-6 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer min-w-[132px] justify-center"
              >
                <PlusSquare className="w-4 h-4 text-slate-700" />
                <span>حفظ | جديد</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-slate-300 px-6 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer min-w-[120px] justify-center"
            >
              <Power className="w-4 h-4 text-rose-600" />
              <span>تراجع</span>
            </button>
          </div>
        </div>
      </div>

      {/* Edit highlighted account directly from lookup overlay ("تعديل") */}
      {editAccountModal && (
        <AccountFormModal
          account={editAccountModal}
          onSave={async (acc, keepOpen) => {
            if (!acc.name.trim()) {
              showToast('يرجى إدخال اسم الحساب', 'error');
              return;
            }
            await saveAccount(acc);
            if (accountId === acc.id) setAccountName(acc.name);
            if (!keepOpen) setEditAccountModal(null);
          }}
          onClose={() => setEditAccountModal(null)}
        />
      )}

      {/* Printable Voucher Modal when "طباعة" is checked on save */}
      {printPreview && (
        <div className="sahl-print-modal-root fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="sahl-print-modal-card bg-white w-full max-w-md border border-slate-400 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="no-print bg-[#12A154] text-white px-4 py-2.5 flex items-center justify-between">
              <span className="font-bold text-sm">
                {printPreview.tx.type === 'receipt' ? 'معاينة طباعة سند قبض' : 'معاينة طباعة سند صرف'}
              </span>
              <button
                type="button"
                onClick={() => {
                  const keep = printPreview.keepOpenNew;
                  setPrintPreview(null);
                  setPrintSandboxBlocked(false);
                  if (keep) resetForm();
                  else handleClose();
                }}
                className="cursor-pointer font-bold"
              >
                ✕
              </button>
            </div>

            {printSandboxBlocked && (
              <div className="no-print bg-amber-50 border-b border-amber-300 text-amber-900 px-3 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                <span>
                  إطار المعاينة يمنع نافذة الطباعة المباشرة هنا — اضغط «طباعة» أو «فتح صفحة الطباعة» للانتقال إلى صفحة الطباعة مباشرة.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const label = printPreview.tx.type === 'receipt' ? 'سند قبض' : 'سند صرف';
                    openPrintPageInNewTab(printSheetRef.current, {
                      title: `${label} #${printPreview.tx.movementNumber}`,
                    });
                  }}
                  className="bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                >
                  فتح صفحة الطباعة
                </button>
              </div>
            )}

            <div className="sahl-print-modal-body p-5 bg-[#E5E7EB] overflow-y-auto flex justify-center">
              <div ref={printSheetRef} className="w-full flex justify-center">
                <PrintDocumentRenderer
                  settings={db.settings}
                  template={resolvePrintTemplate(
                    db.settings,
                    printPreview.tx.type === 'receipt' ? 'receipt' : 'payment'
                  )}
                  voucher={{ tx: printPreview.tx, afterBalance: printPreview.afterBalance }}
                />
              </div>
            </div>

            <div className="no-print bg-slate-100 border-t border-slate-300 px-4 py-2.5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const label = printPreview.tx.type === 'receipt' ? 'سند قبض' : 'سند صرف';
                  openPrintPageInNewTab(printSheetRef.current, {
                    title: `${label} #${printPreview.tx.movementNumber}`,
                  });
                }}
                className="bg-white hover:bg-slate-50 border border-slate-300 px-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                صفحة الطباعة
              </button>
              <button
                type="button"
                onClick={() => {
                  const label = printPreview.tx.type === 'receipt' ? 'سند قبض' : 'سند صرف';
                  triggerReliablePrint({
                    element: printSheetRef.current,
                    title: `${label} #${printPreview.tx.movementNumber}`,
                    showToast,
                    openNewTabOnBlock: true,
                    onBlocked: () => setPrintSandboxBlocked(true),
                  });
                }}
                className="bg-[#12A154] hover:bg-[#0e8a47] text-white px-5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>طباعة</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const keep = printPreview.keepOpenNew;
                  setPrintPreview(null);
                  setPrintSandboxBlocked(false);
                  if (keep) resetForm();
                  else handleClose();
                }}
                className="bg-white border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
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
