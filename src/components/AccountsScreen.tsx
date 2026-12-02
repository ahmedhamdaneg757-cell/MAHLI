import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NumericInput } from './NumericInput';
import {
  Power,
  Plus,
  FileEdit,
  X,
  CircleDollarSign,
  FileSpreadsheet,
  Printer,
  FileText,
  Check,
  RotateCcw,
  Copy,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Calendar,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { Account, AccountType } from '../types/sahl';
import { formatMoney, formatMoneyFixed } from '../utils/formatters';
import { triggerReliablePrint } from '../utils/printHelper';

interface Props {
  tabId: string;
  openNewToken?: number;
}

export function AccountsScreen({ tabId, openNewToken }: Props) {
  const { db, currentUser, closeTab, saveAccount, deleteAccount, openTab, refreshDb, showToast } =
    useSahl();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [onlyReview, setOnlyReview] = useState(false);
  const [selectedId, setSelectedId] = useState<string>('');
  const [formModal, setFormModal] = useState<{ open: boolean; account: Account | null }>({
    open: false,
    account: null,
  });
  const [confirmDeleteAcc, setConfirmDeleteAcc] = useState<Account | null>(null);

  const perms = currentUser?.permissions;
  const canAdd = perms?.granular ? perms.granular.accountsMatrix.add : perms?.accounts.canAddEdit ?? true;
  const canEdit = perms?.granular ? perms.granular.accountsMatrix.edit : perms?.accounts.canAddEdit ?? true;
  const canDelete = perms?.granular ? perms.granular.accountsMatrix.delete : perms?.accounts.canDelete ?? true;
  const canViewBalance = perms?.granular ? perms.granular.accountsMatrix.viewBalance : true;
  const canStatement = perms?.granular
    ? perms.granular.accountsMatrix.statement
    : perms?.accounts.canViewStatement ?? true;

  const lastHandledTokenRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (openNewToken && openNewToken !== lastHandledTokenRef.current) {
      lastHandledTokenRef.current = openNewToken;
      if (canAdd) {
        setFormModal({ open: true, account: null });
      }
    }
  }, [openNewToken, canAdd]);

  const uniqueCategories = useMemo(() => {
    if (!db) return [];
    return Array.from(new Set(db.accounts.map((a) => (a.category || '').trim()).filter(Boolean))).sort();
  }, [db]);

  const filtered = useMemo(() => {
    if (!db) return [];
    return db.accounts.filter((a) => {
      if (onlyReview && !a.needsReview) return false;
      if (typeFilter && a.type !== typeFilter) return false;
      if (categoryFilter && (a.category || '') !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hit =
          a.name.toLowerCase().includes(q) ||
          a.mobile.toLowerCase().includes(q) ||
          a.code.toLowerCase().includes(q) ||
          a.email.toLowerCase().includes(q) ||
          (a.category || '').toLowerCase().includes(q) ||
          (a.address || '').toLowerCase().includes(q) ||
          String(a.accountNumber).includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [db, search, typeFilter, categoryFilter, onlyReview]);

  const selectedAccount = db?.accounts.find((a) => a.id === selectedId) || filtered[0] || null;

  // Coral Delete Confirm Keyboard Shortcuts (1, 2, 3, Escape)
  useEffect(() => {
    if (!confirmDeleteAcc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '1' || e.key === 'Enter') {
        e.preventDefault();
        deleteAccount(confirmDeleteAcc.id);
        setConfirmDeleteAcc(null);
      } else if (e.key === '2' || e.key === '3' || e.key === 'Escape') {
        e.preventDefault();
        setConfirmDeleteAcc(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDeleteAcc, deleteAccount]);

  if (!db || !perms) return null;

  const totalCredit = filtered.reduce((s, a) => s + a.credit, 0);
  const totalDebit = filtered.reduce((s, a) => s + a.debit, 0);

  // Excel export matching Screenshot 8_50fa7e83.jpg
  const exportAccountsToExcel = () => {
    const rowsHtml = filtered
      .map(
        (a) => `
        <tr>
          <td style="border:1px solid #999;padding:4px;font-weight:bold;">${a.name}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${a.credit > 0 ? formatMoneyFixed(a.credit) : '-'}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${a.debit > 0 ? formatMoneyFixed(a.debit) : '-'}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${a.type}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${a.category || ''}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${a.code || ''}</td>
          <td style="border:1px solid #999;padding:4px;text-align:center;">${a.mobile || ''}</td>
          <td style="border:1px solid #999;padding:4px;">${a.email || ''}</td>
          <td style="border:1px solid #999;padding:4px;">${a.address || ''}</td>
          <td style="border:1px solid #999;padding:4px;">${[a.address2, a.notes].filter(Boolean).join(' - ')}</td>
        </tr>`
      )
      .join('');

    const html = `
      <html dir="rtl" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
        <head><meta charset="UTF-8" /></head>
        <body style="font-family:Tahoma,Arial,sans-serif;direction:rtl;">
          <table style="border-collapse:collapse;">
            <tr><td colspan="10" style="font-size:24px;font-weight:bold;text-align:right;padding-bottom:8px;">الحسابات</td></tr>
            <tr style="background:#f3f4f6;font-weight:bold;">
              <th style="border:1px solid #333;padding:6px;">اسم الحساب</th>
              <th style="border:1px solid #333;padding:6px;">له</th>
              <th style="border:1px solid #333;padding:6px;">عليه</th>
              <th style="border:1px solid #333;padding:6px;">طبيعة الحساب</th>
              <th style="border:1px solid #333;padding:6px;">التصنيف</th>
              <th style="border:1px solid #333;padding:6px;">كود</th>
              <th style="border:1px solid #333;padding:6px;">هاتف/موبايل</th>
              <th style="border:1px solid #333;padding:6px;">إيميل</th>
              <th style="border:1px solid #333;padding:6px;">عنوان</th>
              <th style="border:1px solid #333;padding:6px;">معلومات أخرى</th>
            </tr>
            ${rowsHtml}
          </table>
        </body>
      </html>`;

    const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'الحسابات.xls';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopyAccountInfo = () => {
    if (!selectedAccount) return;
    const text = [
      selectedAccount.name,
      selectedAccount.address,
      selectedAccount.address2,
      selectedAccount.mobile,
    ]
      .filter(Boolean)
      .join('\n');
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    showToast('تم نسخ بيانات الحساب', 'info');
  };

  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden p-4 gap-3">
      {/* Top Header Row matching Screenshot 1_db8faff6.jpg */}
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-[#8E2433]">الحسابات</h1>
        <button
          type="button"
          onClick={() => closeTab(tabId)}
          className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer"
        >
          <Power className="w-4 h-4 text-rose-600" />
          <span>إغلاق</span>
        </button>
      </div>

      {/* Main Split Body */}
      <div className="flex-1 flex flex-col lg:flex-row gap-3 overflow-hidden">
        {/* Right Area: Filters + Grid + Totals */}
        <div className="flex-1 flex flex-col overflow-hidden gap-2">
          {/* Filter Strip matching Screenshot 1_db8faff6.jpg & 2_1761394b.jpg */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex-1 min-w-[210px] space-y-1.5">
              <div className="flex items-center gap-2">
                <label className="font-bold text-slate-700 whitespace-nowrap">بحث عن</label>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="flex-1 border border-[#3B82F6] px-2.5 py-1 bg-white text-sm focus:outline-none"
                />
              </div>
              <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyReview}
                  onChange={(e) => setOnlyReview(e.target.checked)}
                  className="w-4 h-4 accent-[#12A154]"
                />
                <span>إظهار الحسابات تحت المراجعة فقط</span>
              </label>
            </div>

            <div className="w-40">
              <label className="block font-bold text-slate-700 mb-1">طبيعة الحساب</label>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="w-full border border-slate-400 px-2 py-1 bg-white font-semibold"
              >
                <option value="">جميع الحسابات</option>
                <option value="عميل">العملاء فقط</option>
                <option value="مورد">الموردين فقط</option>
                <option value="مندوب بيع">مندوبى المبيعات فقط</option>
                <option value="أخرى">الحسابات الأخرى فقط</option>
              </select>
            </div>

            <div className="w-36">
              <label className="block font-bold text-slate-700 mb-1">التصنيف</label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full border border-slate-400 px-2 py-1 bg-white font-semibold"
              >
                <option value=""></option>
                {uniqueCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => refreshDb()}
              className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-4 py-3 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
              <span>تحديث</span>
            </button>
          </div>

          {/* Accounts Grid matching Screenshot 1_db8faff6.jpg columns */}
          <div className="flex-1 overflow-auto border border-slate-300 bg-white">
            <table className="w-full text-xs border-collapse whitespace-nowrap">
              <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                <tr>
                  <th className="p-2 border-l border-slate-200 text-center w-20">رقم الحساب</th>
                  <th className="p-2 border-l border-slate-200 text-right min-w-[180px]">اسم الحساب</th>
                  <th className="p-2 border-l border-slate-200 text-center">له - دائن</th>
                  <th className="p-2 border-l border-slate-200 text-center">عليه - مدين</th>
                  <th className="p-2 border-l border-slate-200 text-center">نوع الحساب</th>
                  <th className="p-2 border-l border-slate-200 text-center">التصنيف</th>
                  <th className="p-2 border-l border-slate-200 text-center">كود</th>
                  <th className="p-2 border-l border-slate-200 text-center">موبايل</th>
                  <th className="p-2 border-l border-slate-200 text-right">إيميل</th>
                  <th className="p-2 border-l border-slate-200 text-right">عنوان</th>
                  <th className="p-2 text-right">ملاحظات</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="p-8 text-center text-slate-400">
                      لا توجد حسابات مطابقة
                    </td>
                  </tr>
                ) : (
                  filtered.map((acc, idx) => {
                    const isSelected = selectedAccount?.id === acc.id;
                    return (
                      <tr
                        key={acc.id}
                        onClick={() => setSelectedId(acc.id)}
                        onDoubleClick={() =>
                          canEdit && setFormModal({ open: true, account: acc })
                        }
                        className={`cursor-pointer border-b border-slate-200 ${
                          isSelected
                            ? 'bg-[#1BB161] text-slate-950 font-semibold'
                            : idx % 2 === 0
                              ? 'bg-white hover:bg-emerald-50'
                              : 'bg-[#F7F7F7] hover:bg-emerald-50'
                        }`}
                      >
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                          {acc.accountNumber}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-right font-semibold">
                          {acc.name}
                          {acc.needsReview && (
                            <span
                              title={acc.reviewDate ? `تحت المراجعة: ${acc.reviewDate}` : 'تحت المراجعة'}
                              className="inline-block w-2 h-2 rounded-full bg-amber-500 mr-1.5"
                            />
                          )}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold">
                          {canViewBalance ? formatMoney(acc.credit) : '***'}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num font-bold">
                          {canViewBalance ? formatMoney(acc.debit) : '***'}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center">{acc.type}</td>
                        <td className="p-2 border-l border-slate-200 text-center">{acc.category || ''}</td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                          {acc.code || ''}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-center font-mono-num">
                          {acc.mobile || ''}
                        </td>
                        <td className="p-2 border-l border-slate-200 text-right">{acc.email || ''}</td>
                        <td className="p-2 border-l border-slate-200 text-right">{acc.address || ''}</td>
                        <td className="p-2 text-right">{acc.notes || ''}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Bottom Totals matching Screenshot 1_db8faff6.jpg */}
          {canViewBalance && (
            <div className="pt-1 flex flex-wrap items-center justify-end gap-6 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700">إجمالى عليهم</span>
                <span className="bg-[#EFEFEF] border border-slate-300 px-6 py-1.5 font-mono-num font-bold min-w-[130px] text-center">
                  {formatMoney(totalDebit)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-700">إجمالى لهم</span>
                <span className="bg-[#EFEFEF] border border-slate-300 px-6 py-1.5 font-mono-num font-bold min-w-[130px] text-center">
                  {formatMoney(totalCredit)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Left Sidebar Action Stack matching Screenshot 1_db8faff6.jpg & 6_1395c9c0.jpg */}
        <aside className="w-full lg:w-[225px] space-y-2 shrink-0 flex flex-col">
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={!canAdd}
              onClick={() => setFormModal({ open: true, account: null })}
              className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-3 flex flex-col items-center gap-1 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-5 h-5 text-[#0284C7]" strokeWidth={3} />
              <span>جديد</span>
            </button>
            <button
              type="button"
              disabled={!canEdit || !selectedAccount}
              onClick={() => selectedAccount && setFormModal({ open: true, account: selectedAccount })}
              className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-3 flex flex-col items-center gap-1 text-xs font-bold cursor-pointer"
            >
              <FileEdit className="w-5 h-5 text-amber-500" />
              <span>تعديل</span>
            </button>
            <button
              type="button"
              disabled={!canDelete || !selectedAccount}
              onClick={() => selectedAccount && setConfirmDeleteAcc(selectedAccount)}
              className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-3 flex flex-col items-center gap-1 text-xs font-bold cursor-pointer"
            >
              <X className="w-5 h-5 text-rose-600" strokeWidth={3} />
              <span>حذف</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!perms.treasury.canReceive || !selectedAccount}
              onClick={() =>
                selectedAccount &&
                openTab('treasury_voucher', 'قبض | جديد', {
                  voucherType: 'receipt',
                  prefillAccountId: selectedAccount.id,
                })
              }
              className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-3.5 flex flex-col items-center gap-1 text-xs font-bold cursor-pointer"
            >
              <CircleDollarSign className="w-5 h-5 text-[#12A154]" />
              <span>قبض</span>
            </button>
            <button
              type="button"
              disabled={!perms.treasury.canPay || !selectedAccount}
              onClick={() =>
                selectedAccount &&
                openTab('treasury_voucher', 'صرف | جديد', {
                  voucherType: 'payment',
                  prefillAccountId: selectedAccount.id,
                })
              }
              className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-3.5 flex flex-col items-center gap-1 text-xs font-bold cursor-pointer"
            >
              <CircleDollarSign className="w-5 h-5 text-[#12A154]" />
              <span>صرف</span>
            </button>
          </div>

          <div className="grid grid-cols-12 gap-1.5 pt-2">
            <button
              type="button"
              onClick={exportAccountsToExcel}
              title="تصدير لإكسل"
              className="col-span-3 bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-2.5 flex items-center justify-center cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
            </button>
            <button
              type="button"
              onClick={() => {
                showToast('جارى الطباعة', 'info');
                triggerReliablePrint({
                  title: 'قائمة الحسابات',
                  filename: `accounts-list-${new Date().toISOString().slice(0, 10)}.html`,
                  showToast,
                });
              }}
              className="col-span-9 bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-slate-700" />
              <span>طباعة قائمة الحسابات</span>
            </button>
          </div>

          <button
            type="button"
            disabled={!selectedAccount || !canStatement}
            onClick={() =>
              selectedAccount &&
              openTab('account_statement', `كشف حساب | ${selectedAccount.name}`, {
                accountId: selectedAccount.id,
                statementWithItems: false,
              })
            }
            className="w-full bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-slate-700" />
            <span>كشف حساب</span>
          </button>

          <button
            type="button"
            disabled={!selectedAccount || !canStatement}
            onClick={() =>
              selectedAccount &&
              openTab('account_statement', `كشف حساب بالأصناف | ${selectedAccount.name}`, {
                accountId: selectedAccount.id,
                statementWithItems: true,
              })
            }
            className="w-full bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-40 border border-slate-300 py-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-slate-700" />
            <span>كشف حساب بالأصناف</span>
          </button>

          {/* Bottom-Left Selected Account Preview Card matching Screenshot 1_db8faff6.jpg */}
          <div className="bg-white border border-slate-300 p-2.5 min-h-[105px] flex flex-col justify-between text-xs mt-1">
            {selectedAccount ? (
              <div className="text-right space-y-0.5 text-slate-800">
                <div className="font-bold">{selectedAccount.name}</div>
                {selectedAccount.address && <div>{selectedAccount.address}</div>}
                {selectedAccount.address2 && <div>{selectedAccount.address2}</div>}
                {selectedAccount.mobile && (
                  <div className="font-mono-num text-slate-600">{selectedAccount.mobile}</div>
                )}
              </div>
            ) : (
              <div />
            )}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                disabled={!selectedAccount}
                onClick={handleCopyAccountInfo}
                title="نسخ بيانات الحساب"
                className="text-slate-600 hover:text-slate-900 disabled:opacity-40 p-1 cursor-pointer"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Green Add / Edit Account Modal (Screenshots 3_623a82c3.jpg, 4_f5a85847.jpg, 12_4aefbaf4.jpg) */}
      {formModal.open && (
        <AccountFormModal
          account={formModal.account}
          onSave={async (acc, keepOpen) => {
            if (!acc.name.trim()) {
              showToast('يرجى إدخال اسم الحساب', 'error');
              return;
            }
            await saveAccount(acc);
            if (!keepOpen) setFormModal({ open: false, account: null });
          }}
          onClose={() => setFormModal({ open: false, account: null })}
        />
      )}

      {/* Coral Confirm Delete Account Modal matching Screenshot 5_faccea67.jpg */}
      {confirmDeleteAcc && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-4">
          <div className="w-full max-w-[540px] border border-slate-600 shadow-2xl overflow-hidden bg-white">
            <div className="bg-white px-3 py-1 text-xs font-semibold text-slate-800 border-b border-slate-300">
              هل أنت متأكد ؟
            </div>
            <div className="bg-[#F26C57] text-white px-8 py-10 text-center space-y-8">
              <div className="text-3xl font-bold">هل أنت متأكد ؟</div>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      deleteAccount(confirmDeleteAcc.id);
                      setConfirmDeleteAcc(null);
                    }}
                    className="w-full bg-[#F3F4F6] hover:bg-white text-slate-900 py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow"
                  >
                    <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
                    <span>نعم</span>
                  </button>
                  <div className="text-xs font-bold font-mono-num">1</div>
                </div>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAcc(null)}
                    className="w-full bg-[#F3F4F6] hover:bg-white text-slate-900 py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow"
                  >
                    <X className="w-4 h-4 text-rose-600" strokeWidth={3} />
                    <span>لا</span>
                  </button>
                  <div className="text-xs font-bold font-mono-num">2</div>
                </div>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAcc(null)}
                    className="w-full bg-[#F3F4F6] hover:bg-white text-slate-900 py-2.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow"
                  >
                    <RotateCcw className="w-4 h-4 text-[#E85222]" />
                    <span>تراجع</span>
                  </button>
                  <div className="text-xs font-bold font-mono-num">3</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function toSlashDate(iso?: string): string {
  if (!iso) return '';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  return `${Number(m[2])}/${Number(m[3])}/${m[1]}`;
}

function parseSlashOrIso(val: string): string | null {
  const trimmed = val.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const m = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  const year = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function SahlMiniCalendar({
  value,
  onSelect,
}: {
  value: string;
  onSelect: (iso: string) => void;
}) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const initialIso = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayIso;
  const [initY, initM] = initialIso.split('-').map(Number);
  const [viewYear, setViewYear] = useState(initY);
  const [viewMonth, setViewMonth] = useState(initM - 1); // 0-indexed

  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  const offset = (firstOfMonth.getDay() + 1) % 7; // Saturday = 0
  const startDate = new Date(viewYear, viewMonth, 1 - offset);

  const cells: Array<{ iso: string; day: number; inMonth: boolean }> = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    cells.push({
      iso,
      day: d.getDate(),
      inMonth: d.getMonth() === viewMonth,
    });
  }

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div
      dir="ltr"
      onClick={(e) => e.stopPropagation()}
      className="w-[230px] bg-white border border-slate-500 shadow-2xl text-slate-900 select-none text-[11px] font-sans"
    >
      <div className="flex items-center justify-between px-2 py-1.5 border-b border-slate-200 bg-[#F8FAFC]">
        <button
          type="button"
          onClick={prevMonth}
          className="p-0.5 hover:bg-slate-200 text-slate-700 cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <span className="font-bold text-xs text-slate-800">
          {MONTH_NAMES[viewMonth]}, {viewYear}
        </span>
        <button
          type="button"
          onClick={nextMonth}
          className="p-0.5 hover:bg-slate-200 text-slate-700 cursor-pointer"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-7 text-center font-semibold text-slate-700 border-b border-slate-200 py-1 px-1">
        <span>Sat</span>
        <span>Sun</span>
        <span>Mon</span>
        <span>Tue</span>
        <span>Wed</span>
        <span>Thu</span>
        <span>Fri</span>
      </div>

      <div className="grid grid-cols-7 text-center p-1 gap-y-0.5">
        {cells.map((c) => {
          const isSelected = c.iso === initialIso;
          const isToday = c.iso === todayIso;
          return (
            <button
              key={c.iso}
              type="button"
              onClick={() => onSelect(c.iso)}
              className={`py-0.5 text-center font-mono-num cursor-pointer ${
                isSelected
                  ? 'border border-[#3B82F6] bg-[#DBEAFE] text-slate-950 font-bold'
                  : isToday
                    ? 'border border-rose-500 text-rose-700 font-bold hover:bg-slate-100'
                    : c.inMonth
                      ? 'text-slate-900 hover:bg-slate-100'
                      : 'text-slate-400 hover:bg-slate-100'
              }`}
            >
              {c.day}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => onSelect(todayIso)}
        className="w-full py-1.5 px-2 border-t border-slate-200 flex items-center justify-center gap-2 hover:bg-slate-100 cursor-pointer"
      >
        <span className="inline-block w-5 h-3 border border-[#3B82F6] bg-white" />
        <span className="font-semibold text-slate-800">Today: {toSlashDate(todayIso)}</span>
      </button>
    </div>
  );
}

export function AccountFormModal({
  account,
  initialName,
  onSave,
  onClose,
}: {
  account: Account | null;
  initialName?: string;
  onSave: (acc: Account, keepOpen: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const { db } = useSahl();
  const today = new Date().toISOString().slice(0, 10);
  const buildEmpty = (): Account => ({
    id: '',
    accountNumber: 0,
    name: initialName || '',
    type: 'عميل',
    code: '',
    category: '',
    mobile: '',
    email: '',
    address: '',
    address2: '',
    notes: '',
    openingCredit: 0,
    openingDebit: 0,
    balanceDate: today,
    credit: 0,
    debit: 0,
    needsReview: false,
    reviewDate: today,
  });

  const [form, setForm] = useState<Account>(() => (account ? structuredClone(account) : buildEmpty()));
  const [balanceDateText, setBalanceDateText] = useState<string>(() =>
    toSlashDate(account?.balanceDate || today)
  );
  const [reviewDateText, setReviewDateText] = useState<string>(() =>
    toSlashDate(account?.reviewDate || today)
  );
  const [openCalendar, setOpenCalendar] = useState<'balance' | 'review' | null>(null);
  const [catOpen, setCatOpen] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (account && nameInputRef.current) {
      nameInputRef.current.focus();
      nameInputRef.current.select();
    }
  }, [account]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!modalRef.current?.contains(e.target as Node)) {
        setOpenCalendar(null);
        setCatOpen(false);
      }
    };
    window.addEventListener('mousedown', onDocClick);
    return () => window.removeEventListener('mousedown', onDocClick);
  }, []);

  const categories = useMemo(() => {
    const existing = db
      ? db.accounts.map((a) => (a.category || '').trim()).filter(Boolean)
      : [];
    return Array.from(new Set(['VIP', ...existing])).sort();
  }, [db]);

  const types: AccountType[] = ['عميل', 'مورد', 'مندوب بيع', 'أخرى'];

  // Recalculate current credit/debit preserving existing transactions when opening balance changes
  const updateOpeningBalances = (nextOpeningCredit: number, nextOpeningDebit: number) => {
    const baseAccount = account;
    if (!baseAccount) {
      const net = nextOpeningDebit - nextOpeningCredit;
      setForm({
        ...form,
        openingCredit: nextOpeningCredit,
        openingDebit: nextOpeningDebit,
        credit: net < 0 ? Math.abs(net) : 0,
        debit: net >= 0 ? net : 0,
      });
      return;
    }
    const oldOpeningNet = baseAccount.openingDebit - baseAccount.openingCredit;
    const newOpeningNet = nextOpeningDebit - nextOpeningCredit;
    const baseCurrentNet = baseAccount.debit - baseAccount.credit;
    const updatedNet = Number((baseCurrentNet + (newOpeningNet - oldOpeningNet)).toFixed(2));
    setForm({
      ...form,
      openingCredit: nextOpeningCredit,
      openingDebit: nextOpeningDebit,
      credit: updatedNet < 0 ? Math.abs(updatedNet) : 0,
      debit: updatedNet >= 0 ? updatedNet : 0,
    });
  };

  return (
    <div
      className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-3"
      onClick={() => {
        setOpenCalendar(null);
        setCatOpen(false);
      }}
    >
      <div
        ref={modalRef}
        onClick={(e) => {
          e.stopPropagation();
          setOpenCalendar(null);
          setCatOpen(false);
        }}
        className="bg-[#12A154] text-white w-full max-w-[780px] border border-[#0b723a] shadow-2xl overflow-visible relative"
      >
        <div className="p-5 space-y-3.5">
          {/* Name & Account Type */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
            <div className="sm:col-span-6">
              <label className="block text-xs font-bold mb-1">اسم الحساب</label>
              <input
                ref={nameInputRef}
                type="text"
                autoFocus
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full bg-white text-slate-900 px-3 py-1.5 text-sm font-semibold focus:outline-none"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-xs font-bold mb-1.5">طبيعة الحساب</label>
              <div className="flex flex-wrap items-center gap-4 text-sm font-semibold">
                {types.map((t) => (
                  <label key={t} className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="acc-type"
                      checked={form.type === t}
                      onChange={() => setForm({ ...form, type: t })}
                    />
                    <span>{t}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-[#19B15E] px-3 py-1 text-sm font-bold">رصيد الحساب السابق</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">له / دائن</label>
              <NumericInput
                min={0}
                value={form.openingCredit}
                placeholder="0"
                onChange={(val) => updateOpeningBalances(val, form.openingDebit)}
                className="w-full bg-white text-slate-900 px-3 py-1.5 text-sm font-mono-num text-center placeholder:text-slate-400"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">عليه / مدين</label>
              <NumericInput
                min={0}
                value={form.openingDebit}
                placeholder="0"
                onChange={(val) => updateOpeningBalances(form.openingCredit, val)}
                className="w-full bg-white text-slate-900 px-3 py-1.5 text-sm font-mono-num text-center placeholder:text-slate-400"
              />
            </div>
            <div className="relative">
              <label className="block text-xs font-bold mb-1">تاريخ الرصيد</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  dir="ltr"
                  value={balanceDateText}
                  onChange={(e) => {
                    const txt = e.target.value;
                    setBalanceDateText(txt);
                    const parsed = parseSlashOrIso(txt);
                    if (parsed) setForm({ ...form, balanceDate: parsed });
                  }}
                  placeholder="M/D/YYYY"
                  className="flex-1 bg-white text-slate-900 px-2.5 py-1.5 text-sm font-mono-num text-right focus:outline-none"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCatOpen(false);
                    setOpenCalendar((prev) => (prev === 'balance' ? null : 'balance'));
                  }}
                  className="bg-[#F3F4F6] hover:bg-white text-slate-900 px-2.5 py-1.5 text-xs font-bold cursor-pointer"
                >
                  ...
                </button>
              </div>
              {openCalendar === 'balance' && (
                <div className="absolute left-0 top-full mt-1 z-50">
                  <SahlMiniCalendar
                    value={form.balanceDate || today}
                    onSelect={(iso) => {
                      setForm({ ...form, balanceDate: iso });
                      setBalanceDateText(toSlashDate(iso));
                      setOpenCalendar(null);
                    }}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="bg-[#19B15E] px-3 py-1 text-sm font-bold">بيانات إضافية</div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">كود الحساب</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                className="w-full bg-white text-slate-900 px-2.5 py-1.5 text-sm focus:outline-none"
              />
            </div>
            <div className="relative">
              <label className="block text-xs font-bold mb-1">التصنيف</label>
              <div className="flex items-center bg-white text-slate-900">
                <input
                  type="text"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="flex-1 w-full bg-white text-slate-900 px-2.5 py-1.5 text-sm focus:outline-none"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenCalendar(null);
                    setCatOpen((v) => !v);
                  }}
                  className="px-1.5 py-1.5 text-slate-600 hover:text-slate-950 cursor-pointer shrink-0"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
              {catOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute inset-x-0 top-full bg-white border border-slate-400 shadow-lg z-40 max-h-36 overflow-y-auto text-slate-900 text-xs"
                >
                  {categories.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setForm({ ...form, category: c });
                        setCatOpen(false);
                      }}
                      className={`w-full text-right px-2.5 py-1.5 hover:bg-[#1BB161] hover:text-white cursor-pointer ${
                        form.category === c ? 'bg-emerald-50 font-bold' : ''
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">موبايل</label>
              <input
                type="text"
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                className="w-full bg-white text-slate-900 px-2.5 py-1.5 text-sm font-mono-num focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">إيميل</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full bg-white text-slate-900 px-2.5 py-1.5 text-sm focus:outline-none"
              />
            </div>
          </div>

          {/* Two-line Address (عنوان) + Multi-line Notes (ملاحظات) matching Screenshot 3_623a82c3.jpg */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold">عنوان</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full bg-white text-slate-900 px-2.5 py-1.5 text-sm focus:outline-none"
              />
              <input
                type="text"
                value={form.address2 || ''}
                onChange={(e) => setForm({ ...form, address2: e.target.value })}
                className="w-full bg-white text-slate-900 px-2.5 py-1.5 text-sm focus:outline-none"
              />
            </div>
            <div className="flex flex-col">
              <label className="block text-xs font-bold mb-1">ملاحظات</label>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="flex-1 w-full bg-white text-slate-900 px-2.5 py-1.5 text-sm resize-none focus:outline-none"
              />
            </div>
          </div>

          {/* Review Reminder Row + Inline Calendar Picker matching Screenshot 3_96074faa.jpg */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={form.needsReview}
                onChange={(e) => {
                  const checked = e.target.checked;
                  const nextDate = form.reviewDate || today;
                  setForm({
                    ...form,
                    needsReview: checked,
                    reviewDate: checked ? nextDate : form.reviewDate,
                  });
                  if (checked) {
                    setReviewDateText(toSlashDate(nextDate));
                  } else {
                    setOpenCalendar((prev) => (prev === 'review' ? null : prev));
                  }
                }}
                className="w-4 h-4"
              />
              <span>ذكرنى بمراجعة الحساب لاحقا</span>
            </label>

            {form.needsReview && (
              <div className="relative">
                <div className="flex items-center bg-white text-slate-900 border border-slate-300 h-7">
                  <input
                    type="text"
                    dir="ltr"
                    value={reviewDateText}
                    onChange={(e) => {
                      const txt = e.target.value;
                      setReviewDateText(txt);
                      const parsed = parseSlashOrIso(txt);
                      if (parsed) setForm({ ...form, reviewDate: parsed });
                    }}
                    className="w-32 px-2 text-xs font-mono-num text-right focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCatOpen(false);
                      setOpenCalendar((prev) => (prev === 'review' ? null : 'review'));
                    }}
                    className="h-full px-1.5 bg-[#E5E7EB] hover:bg-slate-300 border-r border-slate-300 flex items-center gap-0.5 text-slate-700 cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5 text-[#0284C7]" />
                    <ChevronDown className="w-3 h-3" />
                  </button>
                </div>

                {openCalendar === 'review' && (
                  <div className="absolute left-0 top-full mt-0.5 z-50">
                    <SahlMiniCalendar
                      value={form.reviewDate || today}
                      onSelect={(iso) => {
                        setForm({ ...form, reviewDate: iso });
                        setReviewDateText(toSlashDate(iso));
                        setOpenCalendar(null);
                      }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="bg-[#0F8A47] px-5 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onSave(form, false)}
              className="bg-[#F3F4F6] hover:bg-white text-slate-900 px-7 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
              <span>حفظ</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                await onSave(form, true);
                const empty = buildEmpty();
                setForm(empty);
                setBalanceDateText(toSlashDate(today));
                setReviewDateText(toSlashDate(today));
                setOpenCalendar(null);
              }}
              className="bg-[#F3F4F6] hover:bg-white text-slate-900 px-6 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#0284C7]" strokeWidth={3} />
              <span>حفظ | جديد</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="bg-[#F3F4F6] hover:bg-white text-slate-900 px-6 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <Power className="w-4 h-4 text-rose-600" />
            <span>تراجع</span>
          </button>
        </div>
      </div>
    </div>
  );
}
