import React, { useState } from 'react';
import { AlertCircle, Check, Power } from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import { SahlLogo } from './SahlLogo';
import type { GranularPermissions, UserAccount, UserPermissions } from '../types/sahl';
import { cashierPermissions, deriveGranularPermissions } from '../data/seedData';
import { getAllowedSafeIds, getAllowedWarehouseIds } from '../utils/sahlHelpers';

interface Props {
  user: UserAccount | null; // null means creating new user
  onClose: () => void;
}

type PermTab = 'general' | 'invoices' | 'items' | 'accounts' | 'treasury' | 'installments';

export function UserPermissionsModal({ user, onClose }: Props) {
  const { db, saveUser, showToast } = useSahl();
  const [activeTab, setActiveTab] = useState<PermTab>('general');
  const [username, setUsername] = useState(user?.username || '');
  const [password, setPassword] = useState(user?.password || '');
  const [isActive, setIsActive] = useState<boolean>(user ? user.isActive !== false : true);

  const basePerms: UserPermissions = user
    ? structuredClone(user.permissions)
    : structuredClone(cashierPermissions);

  const [permissions, setPermissions] = useState<UserPermissions>(basePerms);
  const [granular, setGranular] = useState<GranularPermissions>(() => deriveGranularPermissions(basePerms));

  const [selectedWhIds, setSelectedWhIds] = useState<string[]>(() =>
    db
      ? getAllowedWarehouseIds(db, {
          id: user?.id || '',
          username: '',
          password: '',
          permissions: basePerms,
        })
      : []
  );
  const [selectedSafeIds, setSelectedSafeIds] = useState<string[]>(() =>
    db
      ? getAllowedSafeIds(db, {
          id: user?.id || '',
          username: '',
          password: '',
          permissions: basePerms,
        })
      : []
  );

  if (!db) return null;

  const tabs: Array<{ id: PermTab; label: string }> = [
    { id: 'general', label: 'صلاحيات عامة' },
    { id: 'invoices', label: 'الفواتير' },
    { id: 'items', label: 'البضاعة' },
    { id: 'accounts', label: 'الحسابات' },
    { id: 'treasury', label: 'الخزينة' },
    { id: 'installments', label: 'تقسيط' },
  ];

  const handleSave = async () => {
    if (!username.trim()) {
      showToast('يرجى إدخال اسم المستخدم', 'error');
      return;
    }

    if (user?.id === 'usr-admin' && !isActive) {
      showToast('لا يمكن تعطيل مدير النظام الأساسي', 'error');
      return;
    }

    const allWhSelected = selectedWhIds.length >= db.warehouses.length && db.warehouses.every((w) => selectedWhIds.includes(w.id));
    const allSafeSelected = selectedSafeIds.length >= db.safes.length && db.safes.every((s) => selectedSafeIds.includes(s.id));

    const syncedPermissions: UserPermissions = {
      ...permissions,
      general: {
        ...permissions.general,
        warehouseScopeId: allWhSelected
          ? 'all'
          : selectedWhIds.length === 1
            ? selectedWhIds[0]
            : 'custom',
        allowedWarehouseIds: allWhSelected ? undefined : selectedWhIds,
        safeScopeId: allSafeSelected
          ? 'all'
          : selectedSafeIds.length === 1
            ? selectedSafeIds[0]
            : 'custom',
        allowedSafeIds: allSafeSelected ? undefined : selectedSafeIds,
      },
      invoices: {
        canSell: granular.sales.add || granular.sales.view,
        canBuy: granular.purchases.add || granular.purchases.view,
        canReturn: granular.sales.returns || granular.purchases.returns,
        canEditPrice: granular.sales.editPrices,
        canGiveDiscount: granular.sales.addDiscount,
        canDeleteInvoice: granular.sales.delete || granular.purchases.delete,
      },
      items: {
        canAdd: granular.itemsMatrix.add,
        canEdit: granular.itemsMatrix.edit,
        canDelete: granular.itemsMatrix.delete,
        canViewPurchaseCost: granular.itemsMatrix.viewCost,
        canAdjustStock:
          granular.stockCount.add || granular.transfers.add || granular.adjustments.add,
      },
      accounts: {
        canView: granular.accountsMatrix.view,
        canAddEdit: granular.accountsMatrix.add || granular.accountsMatrix.edit,
        canDelete: granular.accountsMatrix.delete,
        canViewStatement: granular.accountsMatrix.statement,
      },
      treasury: {
        canReceive: granular.receipts.add,
        canPay: granular.expenses.add,
        canViewLedger: granular.treasuryMatrix.viewLedger,
      },
      installments: {
        canManage: granular.installmentsMatrix.add || granular.installmentsMatrix.edit,
        canCollect: granular.installmentsMatrix.collectPayment,
      },
      granular,
    };

    await saveUser({
      id: user?.id || '',
      username: username.trim(),
      password,
      isActive,
      permissions: syncedPermissions,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50 p-3">
      <div className="bg-white w-full max-w-[960px] border border-slate-500 shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
        {/* Window Title */}
        <div className="bg-white border-b border-slate-200 px-3 py-1.5 flex items-center justify-between text-xs text-slate-700">
          <div className="flex items-center gap-2">
            <SahlLogo size="sm" className="w-5 h-5 rounded-sm" />
            <span className="font-semibold">بيانات وصلاحيات مستخدم</span>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-rose-600 px-2 font-bold cursor-pointer">
            ✕
          </button>
        </div>

        {/* Header Row: Title on Right, Save & Back on Left (matches 5_dd4a760e.jpg) */}
        <div className="px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-2xl font-bold text-[#489578]">بيانات وصلاحيات مستخدم</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              className="bg-[#FAD961] hover:bg-[#f6cf43] border border-amber-400 px-10 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4 text-[#12A154]" strokeWidth={3} />
              <span>حفظ</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="bg-[#E5E7EB] hover:bg-[#D1D5DB] border border-slate-300 px-8 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              <Power className="w-4 h-4 text-slate-700" />
              <span>تراجع</span>
            </button>
          </div>
        </div>

        {/* Username & Password */}
        <div className="px-6 pb-4 grid grid-cols-1 sm:grid-cols-12 gap-3 bg-white">
          <div className="sm:col-start-5 sm:col-span-4">
            <label className="block text-xs font-bold text-slate-700 mb-1">اسم المستخدم</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full border border-[#3B82F6] px-2.5 py-1 text-sm focus:outline-none"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-xs font-bold text-slate-700 mb-1">كلمة السر</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="اتركه فارغاً للدخول بدون كلمة سر"
              className="w-full border border-slate-400 px-2.5 py-1 text-sm focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
        </div>

        {/* 6 Blue Tabs */}
        <div className="px-6 grid grid-cols-3 sm:grid-cols-6 gap-2">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-3 text-sm font-bold text-white transition-colors cursor-pointer ${
                  active ? 'bg-[#3B82F6] ring-1 ring-inset ring-white/50' : 'bg-[#7FB5F4] hover:bg-[#60A1EE]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="m-6 mt-3 border border-slate-300 p-5 min-h-[300px] overflow-y-auto bg-white text-xs">
          {/* TAB 1: صلاحيات عامة */}
          {activeTab === 'general' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-4">
                <PermCheckbox
                  label="إدارة البرنامج"
                  danger
                  checked={permissions.general.manageProgram}
                  onChange={(v) =>
                    setPermissions({
                      ...permissions,
                      general: { ...permissions.general, manageProgram: v },
                    })
                  }
                />
                <span className="text-xs text-slate-500">
                  إعدادات البرنامج / المستخدمين / تحديث البرنامج / تعديل تصميم نماذج الفواتير والتقارير
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-12">
                <PermCheckbox
                  label="عمل نسخة احتياطية"
                  checked={permissions.general.createBackup}
                  onChange={(v) =>
                    setPermissions({
                      ...permissions,
                      general: { ...permissions.general, createBackup: v },
                    })
                  }
                />
                <PermCheckbox
                  label="استرجاع نسخة احتياطية"
                  danger
                  checked={permissions.general.restoreBackup}
                  onChange={(v) =>
                    setPermissions({
                      ...permissions,
                      general: { ...permissions.general, restoreBackup: v },
                    })
                  }
                />
              </div>

              <div>
                <PermCheckbox
                  label="تقارير متقدمة"
                  danger
                  checked={permissions.general.advancedReports}
                  onChange={(v) =>
                    setPermissions({
                      ...permissions,
                      general: { ...permissions.general, advancedReports: v },
                    })
                  }
                />
              </div>

              {/* Allowed Warehouses & Safes/Payment Methods side-by-side matching Screenshot 5_dd4a760e.jpg */}
              <div className="pt-3 grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-2xl">
                {/* المخازن المسموح بها */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-bold text-slate-800">
                      <span className="w-2 h-2 rounded-full bg-rose-600 inline-block" />
                      <span>المخازن المسموح بها</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedWhIds(
                          selectedWhIds.length === db.warehouses.length
                            ? [db.warehouses[0]?.id].filter(Boolean)
                            : db.warehouses.map((w) => w.id)
                        )
                      }
                      className="text-[11px] text-[#0284C7] hover:underline font-semibold cursor-pointer"
                    >
                      {selectedWhIds.length === db.warehouses.length ? 'تحديد واحد' : 'تحديد الكل'}
                    </button>
                  </div>
                  <div className="border border-slate-400 h-36 overflow-y-auto p-2 bg-white space-y-1.5">
                    {db.warehouses.map((w) => {
                      const checked = selectedWhIds.includes(w.id);
                      return (
                        <label
                          key={w.id}
                          className="flex items-center gap-2 px-1 py-0.5 hover:bg-slate-50 cursor-pointer select-none font-semibold text-slate-800"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedWhIds((prev) => (prev.includes(w.id) ? prev : [...prev, w.id]));
                              } else {
                                setSelectedWhIds((prev) => prev.filter((id) => id !== w.id));
                              }
                            }}
                            className="w-3.5 h-3.5 accent-[#2563EB] shrink-0"
                          />
                          <span className={w.isActive === false ? 'text-slate-400 line-through' : ''}>
                            {w.name}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  <div className="pt-1.5">
                    <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={isActive}
                        onChange={(e) => setIsActive(e.target.checked)}
                        className="w-3.5 h-3.5 accent-[#2563EB]"
                      />
                      <span>مستخدم نشط</span>
                    </label>
                  </div>
                </div>

                {/* الخزائن المسموح بها */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-bold text-slate-800">
                      <span className="w-2 h-2 rounded-full bg-rose-600 inline-block" />
                      <span>الخزائن المسموح بها</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedSafeIds(
                          selectedSafeIds.length === db.safes.length
                            ? [db.safes[0]?.id].filter(Boolean)
                            : db.safes.map((s) => s.id)
                        )
                      }
                      className="text-[11px] text-[#0284C7] hover:underline font-semibold cursor-pointer"
                    >
                      {selectedSafeIds.length === db.safes.length ? 'تحديد واحد' : 'تحديد الكل'}
                    </button>
                  </div>
                  <div className="border border-slate-400 h-36 overflow-y-auto p-2 bg-white space-y-1.5">
                    {db.safes.map((s) => {
                      const checked = selectedSafeIds.includes(s.id);
                      return (
                        <label
                          key={s.id}
                          className="flex items-center justify-between gap-2 px-1 py-0.5 hover:bg-slate-50 cursor-pointer select-none font-semibold text-slate-800"
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedSafeIds((prev) => (prev.includes(s.id) ? prev : [...prev, s.id]));
                                } else {
                                  setSelectedSafeIds((prev) => prev.filter((id) => id !== s.id));
                                }
                              }}
                              className="w-3.5 h-3.5 accent-[#2563EB] shrink-0"
                            />
                            <span className={s.isActive === false ? 'text-slate-400 line-through' : ''}>
                              {s.name}
                            </span>
                          </span>
                          {(s.commissionPercent || 0) > 0 || (s.fixedCommission || 0) > 0 ? (
                            <span className="text-[10px] font-mono-num text-slate-500">
                              {s.commissionPercent ? `${s.commissionPercent}%` : ''}
                              {s.fixedCommission ? ` +${s.fixedCommission}` : ''}
                            </span>
                          ) : null}
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: الفواتير (exact 7-column matrix matching Screenshot 3_f6b221ab.jpg) */}
          {activeTab === 'invoices' && (
            <div className="space-y-4">
              {/* Sales Block */}
              <div className="space-y-2.5 pb-3 border-b border-slate-100">
                <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-center">
                  <PermCheckbox
                    label="استعراض فواتير المبيعات"
                    checked={granular.sales.view}
                    onChange={(v) => setGranular({ ...granular, sales: { ...granular.sales, view: v } })}
                  />
                  <PermCheckbox
                    label="إضافة"
                    checked={granular.sales.add}
                    onChange={(v) => setGranular({ ...granular, sales: { ...granular.sales, add: v } })}
                  />
                  <PermCheckbox
                    label="تعديل"
                    checked={granular.sales.edit}
                    onChange={(v) => setGranular({ ...granular, sales: { ...granular.sales, edit: v } })}
                  />
                  <PermCheckbox
                    label="حذف"
                    checked={granular.sales.delete}
                    onChange={(v) => setGranular({ ...granular, sales: { ...granular.sales, delete: v } })}
                  />
                  <PermCheckbox
                    label="تعديل أسعار البيع"
                    checked={granular.sales.editPrices}
                    onChange={(v) => setGranular({ ...granular, sales: { ...granular.sales, editPrices: v } })}
                  />
                  <PermCheckbox
                    label="البيع بأقل من التكلفة"
                    checked={granular.sales.sellBelowCost}
                    onChange={(v) => setGranular({ ...granular, sales: { ...granular.sales, sellBelowCost: v } })}
                  />
                  <PermCheckbox
                    label="إضافة خصم للفاتورة"
                    checked={granular.sales.addDiscount}
                    onChange={(v) => setGranular({ ...granular, sales: { ...granular.sales, addDiscount: v } })}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-center">
                  <div className="hidden sm:block sm:col-span-4" />
                  <PermCheckbox
                    label="إظهار ربحية الفاتورة"
                    checked={granular.sales.showProfit}
                    onChange={(v) => setGranular({ ...granular, sales: { ...granular.sales, showProfit: v } })}
                  />
                  <PermCheckbox
                    label="متابعة توصيل الطلبات"
                    checked={granular.sales.trackDelivery}
                    onChange={(v) => setGranular({ ...granular, sales: { ...granular.sales, trackDelivery: v } })}
                  />
                  <PermCheckbox
                    label="مرتجعات المبيعات"
                    checked={granular.sales.returns}
                    onChange={(v) => setGranular({ ...granular, sales: { ...granular.sales, returns: v } })}
                  />
                </div>
              </div>

              {/* Purchases + Stock Ops Matrix */}
              <div className="space-y-2.5 pb-3 border-b border-slate-100">
                <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-center">
                  <PermCheckbox
                    label="استعراض فواتير الشراء"
                    checked={granular.purchases.view}
                    onChange={(v) => setGranular({ ...granular, purchases: { ...granular.purchases, view: v } })}
                  />
                  <PermCheckbox
                    label="إضافة"
                    checked={granular.purchases.add}
                    onChange={(v) => setGranular({ ...granular, purchases: { ...granular.purchases, add: v } })}
                  />
                  <PermCheckbox
                    label="تعديل"
                    checked={granular.purchases.edit}
                    onChange={(v) => setGranular({ ...granular, purchases: { ...granular.purchases, edit: v } })}
                  />
                  <PermCheckbox
                    label="حذف"
                    checked={granular.purchases.delete}
                    onChange={(v) => setGranular({ ...granular, purchases: { ...granular.purchases, delete: v } })}
                  />
                  <PermCheckbox
                    label="مرتجعات المشتريات"
                    checked={granular.purchases.returns}
                    onChange={(v) => setGranular({ ...granular, purchases: { ...granular.purchases, returns: v } })}
                  />
                </div>

                {[
                  { key: 'stockCount' as const, label: 'استعراض الجرد' },
                  { key: 'transfers' as const, label: 'استعراض تحويلات الفروع' },
                  { key: 'adjustments' as const, label: 'استعراض التسويات' },
                ].map((row) => (
                  <div key={row.key} className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-center">
                    <PermCheckbox
                      label={row.label}
                      checked={granular[row.key].view}
                      onChange={(v) => setGranular({ ...granular, [row.key]: { ...granular[row.key], view: v } })}
                    />
                    <PermCheckbox
                      label="إضافة"
                      checked={granular[row.key].add}
                      onChange={(v) => setGranular({ ...granular, [row.key]: { ...granular[row.key], add: v } })}
                    />
                    <PermCheckbox
                      label="تعديل"
                      checked={granular[row.key].edit}
                      onChange={(v) => setGranular({ ...granular, [row.key]: { ...granular[row.key], edit: v } })}
                    />
                    <PermCheckbox
                      label="حذف"
                      checked={granular[row.key].delete}
                      onChange={(v) => setGranular({ ...granular, [row.key]: { ...granular[row.key], delete: v } })}
                    />
                  </div>
                ))}
              </div>

              {/* Expenses & Receipts + Allow Skip Safe */}
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-start">
                  <PermCheckbox
                    label="استعراض المصروفات"
                    checked={granular.expenses.view}
                    onChange={(v) => setGranular({ ...granular, expenses: { ...granular.expenses, view: v } })}
                  />
                  <PermCheckbox
                    label="إضافة"
                    checked={granular.expenses.add}
                    onChange={(v) => setGranular({ ...granular, expenses: { ...granular.expenses, add: v } })}
                  />
                  <PermCheckbox
                    label="تعديل"
                    checked={granular.expenses.edit}
                    onChange={(v) => setGranular({ ...granular, expenses: { ...granular.expenses, edit: v } })}
                  />
                  <PermCheckbox
                    label="حذف"
                    checked={granular.expenses.delete}
                    onChange={(v) => setGranular({ ...granular, expenses: { ...granular.expenses, delete: v } })}
                  />
                  <div className="col-span-2 sm:col-span-3 space-y-1">
                    <PermCheckbox
                      label="يمكن إلغاء الخزينة فى الصرف أو القبض"
                      danger
                      checked={granular.allowSkipSafeInVoucher}
                      onChange={(v) => setGranular({ ...granular, allowSkipSafeInVoucher: v })}
                    />
                    <p className="text-[10px] text-slate-500 leading-relaxed">
                      هذه الخاصية تسمح بتسجيل صرف أو قبض يؤثر على حساب العميل أو المورد بدون التأثير فى الخزينة
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-center">
                  <PermCheckbox
                    label="استعراض المقبوضات"
                    checked={granular.receipts.view}
                    onChange={(v) => setGranular({ ...granular, receipts: { ...granular.receipts, view: v } })}
                  />
                  <PermCheckbox
                    label="إضافة"
                    checked={granular.receipts.add}
                    onChange={(v) => setGranular({ ...granular, receipts: { ...granular.receipts, add: v } })}
                  />
                  <PermCheckbox
                    label="تعديل"
                    checked={granular.receipts.edit}
                    onChange={(v) => setGranular({ ...granular, receipts: { ...granular.receipts, edit: v } })}
                  />
                  <PermCheckbox
                    label="حذف"
                    checked={granular.receipts.delete}
                    onChange={(v) => setGranular({ ...granular, receipts: { ...granular.receipts, delete: v } })}
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: البضاعة (exact layout matching Screenshot 4_6d11442e.jpg) */}
          {activeTab === 'items' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl">
                <PermCheckbox
                  label="عرض الأصناف"
                  checked={granular.itemsMatrix.view}
                  onChange={(v) => setGranular({ ...granular, itemsMatrix: { ...granular.itemsMatrix, view: v } })}
                />
                <PermCheckbox
                  label="إضافة"
                  checked={granular.itemsMatrix.add}
                  onChange={(v) => setGranular({ ...granular, itemsMatrix: { ...granular.itemsMatrix, add: v } })}
                />
                <PermCheckbox
                  label="تعديل"
                  checked={granular.itemsMatrix.edit}
                  onChange={(v) => setGranular({ ...granular, itemsMatrix: { ...granular.itemsMatrix, edit: v } })}
                />
                <PermCheckbox
                  label="حذف"
                  checked={granular.itemsMatrix.delete}
                  onChange={(v) => setGranular({ ...granular, itemsMatrix: { ...granular.itemsMatrix, delete: v } })}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-3xl">
                <PermCheckbox
                  label="تقرير حركة الصنف"
                  checked={granular.itemsMatrix.itemMovementReport}
                  onChange={(v) =>
                    setGranular({ ...granular, itemsMatrix: { ...granular.itemsMatrix, itemMovementReport: v } })
                  }
                />
                <PermCheckbox
                  label="تقرير بضاعة مخزن"
                  checked={granular.itemsMatrix.warehouseStockReport}
                  onChange={(v) =>
                    setGranular({ ...granular, itemsMatrix: { ...granular.itemsMatrix, warehouseStockReport: v } })
                  }
                />
                <PermCheckbox
                  label="المخزون الوارد والمنصرف"
                  checked={granular.itemsMatrix.inOutReport}
                  onChange={(v) =>
                    setGranular({ ...granular, itemsMatrix: { ...granular.itemsMatrix, inOutReport: v } })
                  }
                />
                <PermCheckbox
                  label="تقرير شحنة"
                  checked={granular.itemsMatrix.shipmentReport}
                  onChange={(v) =>
                    setGranular({ ...granular, itemsMatrix: { ...granular.itemsMatrix, shipmentReport: v } })
                  }
                />
              </div>

              <div className="space-y-3 pt-1">
                <PermCheckbox
                  label="يمكنه معرفة تكلفة الأصناف"
                  danger
                  checked={granular.itemsMatrix.viewCost}
                  onChange={(v) => setGranular({ ...granular, itemsMatrix: { ...granular.itemsMatrix, viewCost: v } })}
                />
                <PermCheckbox
                  label="يمكنه بيع أو تحويل كميات غير متاحة بالمخزن"
                  danger
                  checked={granular.itemsMatrix.sellUnavailableStock}
                  onChange={(v) =>
                    setGranular({ ...granular, itemsMatrix: { ...granular.itemsMatrix, sellUnavailableStock: v } })
                  }
                />
                <PermCheckbox
                  label="طباعة ملصقات الباركود"
                  danger
                  checked={granular.itemsMatrix.printBarcodeLabels}
                  onChange={(v) =>
                    setGranular({ ...granular, itemsMatrix: { ...granular.itemsMatrix, printBarcodeLabels: v } })
                  }
                />
              </div>
            </div>
          )}

          {/* TAB 4: الحسابات (exact layout matching Screenshot 5_4c804e2d.jpg) */}
          {activeTab === 'accounts' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 max-w-2xl">
                <PermCheckbox
                  label="عرض الحسابات"
                  checked={granular.accountsMatrix.view}
                  onChange={(v) =>
                    setGranular({ ...granular, accountsMatrix: { ...granular.accountsMatrix, view: v } })
                  }
                />
                <PermCheckbox
                  label="رصيد الحساب"
                  checked={granular.accountsMatrix.viewBalance}
                  onChange={(v) =>
                    setGranular({ ...granular, accountsMatrix: { ...granular.accountsMatrix, viewBalance: v } })
                  }
                />
                <PermCheckbox
                  label="إضافة"
                  checked={granular.accountsMatrix.add}
                  onChange={(v) =>
                    setGranular({ ...granular, accountsMatrix: { ...granular.accountsMatrix, add: v } })
                  }
                />
                <PermCheckbox
                  label="تعديل"
                  checked={granular.accountsMatrix.edit}
                  onChange={(v) =>
                    setGranular({ ...granular, accountsMatrix: { ...granular.accountsMatrix, edit: v } })
                  }
                />
                <PermCheckbox
                  label="حذف"
                  checked={granular.accountsMatrix.delete}
                  onChange={(v) =>
                    setGranular({ ...granular, accountsMatrix: { ...granular.accountsMatrix, delete: v } })
                  }
                />
              </div>
              <div>
                <PermCheckbox
                  label="كشف حساب"
                  checked={granular.accountsMatrix.statement}
                  onChange={(v) =>
                    setGranular({ ...granular, accountsMatrix: { ...granular.accountsMatrix, statement: v } })
                  }
                />
              </div>
            </div>
          )}

          {/* TAB 5: الخزينة (exact layout matching Screenshot 6_ee434496.jpg) */}
          {activeTab === 'treasury' && (
            <div className="space-y-3.5">
              <PermCheckbox
                label="عرض حركة الخزينة"
                checked={granular.treasuryMatrix.viewLedger}
                onChange={(v) =>
                  setGranular({ ...granular, treasuryMatrix: { ...granular.treasuryMatrix, viewLedger: v } })
                }
              />
              <PermCheckbox
                label="تحليل المقبوضات"
                checked={granular.treasuryMatrix.receiptsAnalysis}
                onChange={(v) =>
                  setGranular({ ...granular, treasuryMatrix: { ...granular.treasuryMatrix, receiptsAnalysis: v } })
                }
              />
              <PermCheckbox
                label="تحليل المصروفات"
                checked={granular.treasuryMatrix.expensesAnalysis}
                onChange={(v) =>
                  setGranular({ ...granular, treasuryMatrix: { ...granular.treasuryMatrix, expensesAnalysis: v } })
                }
              />
            </div>
          )}

          {/* TAB 6: تقسيط (exact layout matching Screenshot 7_bed1ddf2.jpg) */}
          {activeTab === 'installments' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-xl">
                <PermCheckbox
                  label="عرض عقود التقسيط"
                  checked={granular.installmentsMatrix.viewContracts}
                  onChange={(v) =>
                    setGranular({
                      ...granular,
                      installmentsMatrix: { ...granular.installmentsMatrix, viewContracts: v },
                    })
                  }
                />
                <PermCheckbox
                  label="إضافة"
                  checked={granular.installmentsMatrix.add}
                  onChange={(v) =>
                    setGranular({ ...granular, installmentsMatrix: { ...granular.installmentsMatrix, add: v } })
                  }
                />
                <PermCheckbox
                  label="تعديل"
                  checked={granular.installmentsMatrix.edit}
                  onChange={(v) =>
                    setGranular({ ...granular, installmentsMatrix: { ...granular.installmentsMatrix, edit: v } })
                  }
                />
                <PermCheckbox
                  label="حذف"
                  checked={granular.installmentsMatrix.delete}
                  onChange={(v) =>
                    setGranular({ ...granular, installmentsMatrix: { ...granular.installmentsMatrix, delete: v } })
                  }
                />
              </div>
              <div>
                <PermCheckbox
                  label="سداد القسط"
                  checked={granular.installmentsMatrix.collectPayment}
                  onChange={(v) =>
                    setGranular({
                      ...granular,
                      installmentsMatrix: { ...granular.installmentsMatrix, collectPayment: v },
                    })
                  }
                />
              </div>
              <div>
                <PermCheckbox
                  label="الأقساط المستحقة والمتأخرة"
                  checked={granular.installmentsMatrix.dueAndOverdue}
                  onChange={(v) =>
                    setGranular({
                      ...granular,
                      installmentsMatrix: { ...granular.installmentsMatrix, dueAndOverdue: v },
                    })
                  }
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PermCheckbox({
  label,
  checked,
  onChange,
  danger,
}: {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
  danger?: boolean;
}) {
  return (
    <label className="flex items-center gap-1.5 font-semibold text-slate-800 cursor-pointer select-none whitespace-nowrap">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-3.5 h-3.5 accent-[#2563EB] shrink-0"
      />
      {danger && <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
      <span>{label}</span>
    </label>
  );
}
