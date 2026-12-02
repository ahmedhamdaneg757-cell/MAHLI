import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  X,
  Download,
  Upload,
  LogOut,
  RotateCcw,
  ChevronLeft,
  ChevronDown,
  Check,
  Bell,
  BellRing,
  AlertTriangle,
  ShoppingBag,
  EyeOff,
  User,
  Clock,
  Settings,
  Warehouse,
  Users,
  Wallet,
  FileText,
  CalendarClock,
  BarChart3,
  HelpCircle,
  Home,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import { SahlLogo } from './SahlLogo';
import { DesktopInstallerModal, OfflineIndicator, PWAInstallButton } from './PWAInstallButton';
import type { SahlDatabase } from '../types/sahl';
import { BUILTIN_PRINT_TEMPLATES } from '../utils/printTemplates';
import { formatMoney } from '../utils/formatters';
import { buildPurchasePrefillFromAlerts } from '../utils/reorderAlerts';
import { resolveAppBranding } from '../utils/appBranding';
import { formatLicenseDateTime, formatRemainingDuration } from '../shared/licenseUtils';

interface SubMenuOption {
  label: string;
  active?: boolean;
  action: () => void;
}

interface MenuOption {
  label: string;
  action: () => void;
  dividerBefore?: boolean;
  disabled?: boolean;
  subOptions?: SubMenuOption[];
}

export function TopShell() {
  const {
    db,
    currentUser,
    tabs,
    activeTabId,
    setActiveTabId,
    closeTab,
    openTab,
    logout,
    setShowQuickTour,
    restoreBackup,
    resetDemoData,
    updateSettings,
    showToast,
    activeReorderAlerts,
    dismissedAlertCount,
    dismissReorderAlert,
    resetDismissedReorderAlerts,
    licenseStatus,
  } = useSahl();

  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [hoveredSubmenu, setHoveredSubmenu] = useState<string | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [desktopInstallerOpen, setDesktopInstallerOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const alertsRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (!db || !currentUser) return null;

  const perms = currentUser.permissions;

  const handleDownloadBackup = () => {
    if (!perms.general.createBackup) {
      showToast('ليس لديك صلاحية عمل نسخة احتياطية', 'error');
      return;
    }
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sahl-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('تم تحميل النسخة الاحتياطية بنجاح');
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SahlDatabase;
      await restoreBackup(parsed);
    } catch {
      showToast('تعذر قراءة ملف النسخة الاحتياطية', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const menus: Record<string, MenuOption[]> = {
    البرنامج: [
      {
        label: 'إعداد البرنامج',
        disabled: !perms.general.manageProgram,
        action: () => openTab('settings', 'إعداد البرنامج', undefined, true),
      },
      {
        label: 'تحميل وتثبيت نسخة الكمبيوتر (Windows)',
        action: () => setDesktopInstallerOpen(true),
        dividerBefore: true,
      },
      {
        label: 'عمل نسخة احتياطية',
        disabled: !perms.general.createBackup,
        action: handleDownloadBackup,
        dividerBefore: true,
      },
      {
        label: 'استرجاع نسخة احتياطية',
        disabled: !perms.general.restoreBackup,
        action: () => fileInputRef.current?.click(),
      },
      {
        label: 'تصميم نماذج الطباعة',
        disabled: !perms.general.manageProgram,
        action: () => openTab('print_templates', 'تصميم نماذج الطباعة', undefined, true),
        dividerBefore: true,
      },
      {
        label: 'تغيير نموذج طباعة فاتورة المبيعات',
        action: () => openTab('print_templates', 'تصميم نماذج الطباعة', undefined, true),
        subOptions: [
          ...BUILTIN_PRINT_TEMPLATES.map((tplName) => {
            const activeSaleTpl = db.settings.selectedPrintTemplates?.sale || 'Basic';
            return {
              label: tplName,
              active: activeSaleTpl === tplName,
              action: () =>
                updateSettings({
                  selectedPrintTemplates: {
                    ...(db.settings.selectedPrintTemplates || {}),
                    sale: tplName,
                  },
                }),
            };
          }),
          ...(db.settings.customPrintTemplates || [])
            .filter((t) => t.docType === 'sale')
            .map((t) => ({
              label: t.name,
              active: (db.settings.selectedPrintTemplates?.sale || 'Basic') === t.id,
              action: () =>
                updateSettings({
                  selectedPrintTemplates: {
                    ...(db.settings.selectedPrintTemplates || {}),
                    sale: t.id,
                  },
                }),
            })),
        ],
      },
      {
        label: 'استعادة البيانات التجريبية',
        disabled: !perms.general.manageProgram,
        action: () => resetDemoData(),
        dividerBefore: true,
      },
      {
        label: 'تبديل المستخدم / خروج',
        action: logout,
        dividerBefore: true,
      },
    ],
    المخزن: [
      {
        label: 'البضاعة والأصناف',
        action: () => openTab('items', 'البضاعة', undefined, true),
      },
      {
        label: 'استيراد الأصناف من Excel / CSV',
        disabled: !perms.items.canAdd,
        action: () => openTab('items', 'البضاعة', { openImportToken: Date.now() }, true),
      },
      {
        label: 'جرد مخزن',
        disabled: !perms.items.canAdjustStock,
        action: () => openTab('invoice', 'جرد مخزن | جديد', { invoiceType: 'stock_count' }),
        dividerBefore: true,
      },
      {
        label: 'تحويل لمخزن',
        disabled: !perms.items.canAdjustStock,
        action: () => openTab('invoice', 'تحويل لمخزن | جديد', { invoiceType: 'transfer' }),
      },
      {
        label: 'تسوية مخزن',
        disabled: !perms.items.canAdjustStock,
        action: () => openTab('stock_operation', 'تسوية مخزن', { stockOpType: 'adjust' }, true),
      },
      {
        label: 'تعديل أسعار البيع',
        action: () => openTab('bulk_prices', 'تعديل أسعار البيع', { bulkPriceItemIds: undefined }, true),
        dividerBefore: true,
      },
      {
        label: 'بحث عن كود سيريال Serial Number',
        action: () => openTab('serial_search', 'بحث عن كود سيريال Serial Number', undefined, true),
      },
      {
        label: 'طباعة ملصقات الباركود',
        action: () => openTab('barcode_print', 'طباعة ملصقات الباركود', undefined, true),
        dividerBefore: true,
      },
      {
        label: 'تصميم ملصقات الباركود',
        action: () => openTab('barcode_designer', 'ضبط حجم وشكل ملصقات الباركود', undefined, true),
      },
    ],
    الحسابات: [
      {
        label: 'قائمة الحسابات',
        disabled: !perms.accounts.canView,
        action: () => openTab('accounts', 'الحسابات', undefined, true),
      },
      {
        label: 'حسابات العملاء والموردين',
        disabled: !perms.accounts.canView,
        action: () => openTab('accounts', 'الحسابات', undefined, true),
      },
      {
        label: 'الشركاء والأسهم وتوزيع الأرباح',
        action: () => openTab('partners', 'الشركاء والأسهم', undefined, true),
        dividerBefore: true,
      },
      {
        label: 'توزيعات الأرباح الدورية للشركاء',
        action: () => openTab('partner_distributions', 'توزيعات الأرباح الدورية', undefined, true),
      },
    ],
    الخزينة: [
      {
        label: 'قبض (إيراد / تحصيل)',
        disabled: !perms.treasury.canReceive,
        action: () => openTab('treasury_voucher', 'قبض | جديد', { voucherType: 'receipt' }),
      },
      {
        label: 'صرف (مصروف / سداد مورد)',
        disabled: !perms.treasury.canPay,
        action: () => openTab('treasury_voucher', 'صرف | جديد', { voucherType: 'payment' }),
      },
      {
        label: 'حركة الخزائن والبنوك',
        disabled: !perms.treasury.canViewLedger,
        action: () => openTab('treasury_ledger', 'الخزينة', undefined, true),
        dividerBefore: true,
      },
      {
        label: 'تحليل المصروفات',
        disabled: !perms.treasury.canViewLedger,
        action: () => openTab('treasury_analysis', 'تحليل المصروفات', { analysisMode: 'expenses' }),
      },
      {
        label: 'تحليل المقبوضات',
        disabled: !perms.treasury.canViewLedger,
        action: () => openTab('treasury_analysis', 'تحليل المقبوضات', { analysisMode: 'receipts' }),
      },
    ],
    الفواتير: [
      {
        label: 'فاتورة بيع | جديد',
        disabled: !perms.invoices.canSell,
        action: () => openTab('invoice', 'بيع | جديد', { invoiceType: 'sale' }),
      },
      {
        label: 'فاتورة شراء | جديد',
        disabled: !perms.invoices.canBuy,
        action: () => openTab('invoice', 'شراء | جديد', { invoiceType: 'purchase' }),
      },
      {
        label: 'مرتجع بيع | جديد',
        disabled: !perms.invoices.canReturn,
        action: () => openTab('invoice', 'مرتجع بيع | جديد', { invoiceType: 'sale_return' }),
      },
      {
        label: 'مرتجع شراء | جديد',
        disabled: !perms.invoices.canReturn,
        action: () => openTab('invoice', 'مرتجع شراء | جديد', { invoiceType: 'purchase_return' }),
      },
      {
        label: 'عرض أسعار | جديد',
        action: () => openTab('invoice', 'عرض أسعار | جديد', { invoiceType: 'quote' }),
      },
      {
        label: 'سجل عروض الأسعار',
        action: () =>
          openTab('invoices_list', 'عروض الأسعار', { invoicesListFilter: { docFilter: 'quote' } }, false),
      },
      {
        label: 'سجل جميع الفواتير',
        action: () => openTab('invoices_list', 'الفواتير', undefined, true),
        dividerBefore: true,
      },
    ],
    تقسيط: [
      {
        label: 'إدارة عقود التقسيط',
        action: () => openTab('installments', 'تقسيط', undefined, true),
      },
    ],
    تقارير: [
      {
        label: 'لوحة المكسب والخسارة (ملخص المحل)',
        action: () =>
          openTab('reports', 'لوحة المكسب والخسارة', { reportType: 'owner_dashboard' }, true),
      },
      {
        label: 'الحركة اليومية',
        dividerBefore: true,
        action: () => openTab('reports', 'تقرير الحركة اليومية', { reportType: 'daily' }, true),
      },
      {
        label: 'تقرير مفصل عن مدة',
        action: () => openTab('reports', 'تقرير مفصل عن مدة', { reportType: 'period_detailed' }, true),
      },
      {
        label: 'تحليل المبيعات والأرباح',
        disabled: !perms.general.advancedReports,
        action: () => openTab('reports', 'تقرير تحليل المبيعات', { reportType: 'sales_analysis' }, true),
      },
      {
        label: 'تقرير تحليل المشتريات',
        disabled: !perms.general.advancedReports,
        action: () =>
          openTab('reports', 'تقرير تحليل المشتريات', { reportType: 'purchase_analysis' }, true),
      },
      {
        label: 'تقرير بضاعة مخزن',
        action: () => openTab('reports', 'تقرير بضاعة مخزن', { reportType: 'stock_value' }, true),
      },
      {
        label: 'تقرير جرد الأصناف والمخزون',
        action: () =>
          openTab('reports', 'تقرير جرد الأصناف والمخزون', { reportType: 'inventory_count' }, true),
      },
      {
        label: 'تقرير حركة الصنف',
        action: () => openTab('reports', 'تقرير حركة الصنف', { reportType: 'item_movement' }, true),
      },
      {
        label: 'تقرير المخزون الوارد والمنصرف',
        action: () => openTab('reports', 'تقرير المخزون الوارد والمنصرف', { reportType: 'in_out' }, true),
      },
      {
        label: 'تقرير حركة الأصناف خلال مدة',
        action: () =>
          openTab('reports', 'تقرير حركة الأصناف خلال مدة', { reportType: 'items_period_summary' }, true),
      },
      {
        label: 'تقرير الشركاء والأسهم والأرباح',
        action: () =>
          openTab('reports', 'تقرير الشركاء والأسهم والأرباح', { reportType: 'partners_report' }, true),
      },
      {
        label: 'تقرير حالة الشركاء الاستثمارية',
        action: () =>
          openTab(
            'reports',
            'تقرير حالة الشركاء الاستثمارية',
            { reportType: 'partners_investment_status' },
            true
          ),
      },
      {
        label: 'تقرير الضرائب المستحقة (القانون المصري)',
        dividerBefore: true,
        action: () =>
          openTab(
            'reports',
            'تقرير الضرائب المستحقة (القانون المصري)',
            { reportType: 'egypt_taxes' },
            true
          ),
      },
      {
        label: 'تقرير الآجل ومواعيد الاستحقاق',
        action: () =>
          openTab(
            'reports',
            'تقرير الآجل ومواعيد الاستحقاق',
            { reportType: 'credit_due_report' },
            true
          ),
      },
    ],
    مساعدة: [
      {
        label: 'جولة سريعة فى البرنامج',
        action: () => setShowQuickTour(true),
      },
      {
        label: 'الدعم الفنى',
        action: () => openTab('support', 'الدعم الفنى', undefined, true),
      },
    ],
    حسابى: [
      {
        label: `المستخدم الحالى: ${currentUser.username}`,
        action: () => {},
      },
      {
        label: 'تبديل المستخدم / تسجيل الخروج',
        action: logout,
        dividerBefore: true,
      },
    ],
  };

  const menuIcons: Record<string, React.ReactNode> = {
    البرنامج: <Settings className="w-3.5 h-3.5 shrink-0" />,
    المخزن: <Warehouse className="w-3.5 h-3.5 shrink-0" />,
    الحسابات: <Users className="w-3.5 h-3.5 shrink-0" />,
    الخزينة: <Wallet className="w-3.5 h-3.5 shrink-0" />,
    الفواتير: <FileText className="w-3.5 h-3.5 shrink-0" />,
    تقسيط: <CalendarClock className="w-3.5 h-3.5 shrink-0" />,
    تقارير: <BarChart3 className="w-3.5 h-3.5 shrink-0" />,
    مساعدة: <HelpCircle className="w-3.5 h-3.5 shrink-0" />,
    حسابى: <User className="w-3.5 h-3.5 shrink-0" />,
  };

  const { appName, appShortName, logoLabel } = resolveAppBranding(db.settings);

  return (
    <header className="no-print shrink-0 bg-white border-b border-slate-300 select-none">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={handleRestoreFile}
      />

      {/* Top Window Title Bar */}
      <div className="h-8 bg-white px-3 flex items-center justify-between border-b border-slate-200 text-xs text-slate-700">
        <div className="flex items-center gap-2 min-w-0">
          <SahlLogo size="sm" label={logoLabel} className="w-5 h-5 rounded-sm shrink-0" />
          <span className="font-semibold truncate">
            {appName} - نسخة مرخصة لـ : {db.settings.projectName}
          </span>
          <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-sm font-bold text-[11px] shrink-0">
            <User className="w-3 h-3 text-emerald-700" />
            <span>الحساب: {currentUser.username}</span>
          </span>
          {licenseStatus.enabled && licenseStatus.showRemainingToUsers && licenseStatus.expiresAt && (
            <span
              title={`ينتهى في: ${formatLicenseDateTime(licenseStatus.expiresAt)}`}
              className={`hidden xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-sm font-bold text-[11px] border shrink-0 ${
                licenseStatus.remainingMs <= 48 * 3600_000
                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <Clock className="w-3 h-3" />
              <span>الصلاحية: {formatRemainingDuration(licenseStatus.remainingMs)}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <OfflineIndicator />
          <PWAInstallButton variant="compact" />
          {/* Reorder Point Notification Bell */}
          <div ref={alertsRef} className="relative">
            <button
              type="button"
              onClick={() => setAlertsOpen((v) => !v)}
              title="تنبيهات حد الطلب للأصناف"
              className={`px-2 py-0.5 flex items-center gap-1.5 cursor-pointer whitespace-nowrap border transition-colors ${
                activeReorderAlerts.length > 0
                  ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100 font-bold'
                  : 'border-transparent text-slate-600 hover:bg-slate-100'
              }`}
            >
              {activeReorderAlerts.length > 0 ? (
                <BellRing className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <Bell className="w-3.5 h-3.5" />
              )}
              <span className="hidden md:inline">تنبيهات المخزون</span>
              {activeReorderAlerts.length > 0 && (
                <span className="bg-rose-600 text-white text-[10px] font-mono-num font-bold px-1.5 py-0.2 rounded-xs">
                  {activeReorderAlerts.length}
                </span>
              )}
            </button>

            {alertsOpen && (
              <div className="absolute left-0 top-full mt-1 w-80 sm:w-96 bg-white border border-slate-300 shadow-2xl z-50 text-right">
                <div className="bg-[#0B3C5D] text-white px-3 py-2 flex items-center justify-between text-xs font-bold">
                  <div className="flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-300" />
                    <span>تنبيهات حد الطلب ({activeReorderAlerts.length})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {dismissedAlertCount > 0 && (
                      <button
                        type="button"
                        onClick={resetDismissedReorderAlerts}
                        className="text-[11px] text-sky-200 hover:text-white underline cursor-pointer"
                      >
                        إظهار المتجاهلة ({dismissedAlertCount})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setAlertsOpen(false)}
                      className="text-white/80 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {activeReorderAlerts.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 space-y-2">
                    <Check className="w-8 h-8 text-[#12A154] mx-auto" />
                    <div className="font-bold text-slate-700">جميع الأصناف أعلى من حد الطلب</div>
                    {dismissedAlertCount > 0 && (
                      <button
                        type="button"
                        onClick={resetDismissedReorderAlerts}
                        className="text-sky-700 underline cursor-pointer"
                      >
                        عرض التنبيهات المتجاهلة ({dismissedAlertCount})
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-200">
                      {activeReorderAlerts.map((al) => (
                        <div key={al.item.id} className="p-2.5 hover:bg-slate-50 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`px-1.5 py-0.5 text-[10px] font-bold ${
                                    al.severity === 'critical'
                                      ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                      : 'bg-amber-100 text-amber-800 border border-amber-300'
                                  }`}
                                >
                                  {al.severity === 'critical' ? 'نفذ المخزون' : 'حد الطلب'}
                                </span>
                                <span className="font-bold text-xs text-slate-900 truncate">
                                  {al.item.name}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                                الرصيد الحالي:{' '}
                                <strong className={al.severity === 'critical' ? 'text-rose-600' : 'text-amber-700'}>
                                  {formatMoney(al.totalQty)}
                                </strong>{' '}
                                {al.item.baseUnit} | حد الطلب: <strong>{formatMoney(al.minQuantity)}</strong>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={!perms.invoices.canBuy}
                                onClick={() => {
                                  const draft = buildPurchasePrefillFromAlerts(db, [al]);
                                  setAlertsOpen(false);
                                  openTab('invoice', 'شراء | طلب تعويضي', {
                                    invoiceType: 'purchase',
                                    prefillInvoice: draft,
                                  });
                                }}
                                title="إنشاء فاتورة شراء لهذا الصنف"
                                className="bg-[#12A154] hover:bg-[#0E8F4B] disabled:opacity-40 text-white px-2 py-1 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <ShoppingBag className="w-3 h-3" />
                                <span>شراء</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => dismissReorderAlert(al.item.id, al.totalQty)}
                                title="تجاهل مؤقتاً"
                                className="bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-600 p-1 cursor-pointer"
                              >
                                <EyeOff className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="bg-slate-50 border-t border-slate-200 p-2 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={!perms.invoices.canBuy}
                        onClick={() => {
                          const draft = buildPurchasePrefillFromAlerts(db, activeReorderAlerts);
                          setAlertsOpen(false);
                          openTab('invoice', 'شراء | طلب نواقص', {
                            invoiceType: 'purchase',
                            prefillInvoice: draft,
                          });
                        }}
                        className="flex-1 bg-[#12A154] hover:bg-[#0E8F4B] disabled:opacity-40 text-white py-1.5 px-2 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>فاتورة شراء للنواقص ({activeReorderAlerts.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAlertsOpen(false);
                          openTab('items', 'البضاعة', { onlyLowStockToken: Date.now() }, true);
                        }}
                        className="bg-white hover:bg-slate-100 border border-slate-300 py-1.5 px-2.5 text-[11px] font-bold text-slate-700 cursor-pointer"
                      >
                        عرض بالبضاعة
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleDownloadBackup}
            title="عمل نسخة احتياطية"
            className="text-slate-600 hover:text-[#12A154] px-2 py-0.5 flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">نسخة احتياطية</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="استرجاع نسخة احتياطية"
            className="text-slate-600 hover:text-sky-600 px-2 py-0.5 flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">استرجاع</span>
          </button>
          <button
            type="button"
            onClick={() => resetDemoData()}
            title="إعادة ضبط البيانات التجريبية"
            className="text-slate-500 hover:text-amber-600 px-1.5 py-0.5 flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={logout}
            title="تسجيل الخروج"
            className="text-rose-600 hover:bg-rose-50 px-2 py-0.5 flex items-center gap-1 font-semibold cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>خروج</span>
          </button>
        </div>
      </div>

      {/* Main Arabic Menu Bar */}
      <div
        ref={menuRef}
        className="min-h-[40px] bg-slate-100/90 px-2.5 py-1 flex items-center flex-wrap gap-1.5 border-b border-slate-300 relative z-40"
      >
        {Object.keys(menus).map((menuName) => {
          const isOpen = openMenu === menuName;
          return (
            <div key={menuName} className="relative">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenMenu(isOpen ? null : menuName)}
                className={`px-3 py-1 text-[13px] font-bold whitespace-nowrap cursor-pointer border rounded-sm flex items-center gap-1.5 transition-all shadow-2xs ${
                  isOpen
                    ? 'bg-[#12A154] text-white border-[#0E8F4B] shadow-sm'
                    : 'bg-white text-slate-900 border-slate-300 hover:bg-emerald-50 hover:border-[#12A154] hover:text-[#0B723A]'
                }`}
              >
                <span className={isOpen ? 'text-white' : 'text-[#12A154]'}>{menuIcons[menuName]}</span>
                <span>{menuName}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                    isOpen ? 'rotate-180 text-white' : 'text-slate-400'
                  }`}
                />
              </button>

              {isOpen && (
                <div className="absolute right-0 top-full mt-0.5 w-60 bg-white border border-slate-300 shadow-lg py-1 z-50">
                  {menus[menuName].map((opt, i) => (
                    <React.Fragment key={opt.label + i}>
                      {opt.dividerBefore && <div className="my-1 border-t border-slate-200" />}
                      <div
                        className="relative"
                        onMouseEnter={() => setHoveredSubmenu(opt.subOptions ? opt.label : null)}
                        onMouseLeave={() => setHoveredSubmenu(null)}
                      >
                        <button
                          type="button"
                          disabled={opt.disabled}
                          onClick={() => {
                            if (opt.subOptions && opt.subOptions.length > 0) {
                              setHoveredSubmenu(hoveredSubmenu === opt.label ? null : opt.label);
                              return;
                            }
                            setOpenMenu(null);
                            setHoveredSubmenu(null);
                            if (!opt.disabled) opt.action();
                          }}
                          className={`w-full text-right px-3 py-1.5 text-xs font-medium flex items-center justify-between ${
                            opt.disabled
                              ? 'text-slate-400 cursor-not-allowed'
                              : 'text-slate-800 hover:bg-[#12A154] hover:text-white cursor-pointer'
                          }`}
                        >
                          <span>{opt.label}</span>
                          {opt.subOptions && <ChevronLeft className="w-3.5 h-3.5 shrink-0" />}
                        </button>

                        {opt.subOptions && hoveredSubmenu === opt.label && (
                          <div className="absolute right-full top-0 w-48 bg-white border border-slate-300 shadow-lg py-1 z-50">
                            {opt.subOptions.map((sub) => (
                              <button
                                key={sub.label}
                                type="button"
                                onClick={() => {
                                  setOpenMenu(null);
                                  setHoveredSubmenu(null);
                                  sub.action();
                                }}
                                className="w-full text-right px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-[#12A154] hover:text-white flex items-center justify-between cursor-pointer"
                              >
                                <span className="truncate">{sub.label}</span>
                                {sub.active && <Check className="w-3.5 h-3.5 shrink-0" />}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* MDI Tab Strip */}
      <div className="h-10 bg-slate-200 px-2.5 pt-1.5 flex items-end gap-1.5 overflow-x-auto border-b border-slate-300">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const isStartTab = tab.id === 'tab-start';
          return (
            <div
              key={tab.id}
              onClick={() => setActiveTabId(tab.id)}
              className={`group flex items-center gap-2 px-3.5 h-8 text-[13px] cursor-pointer border border-b-0 shrink-0 transition-all rounded-t-sm ${
                isActive
                  ? 'bg-white text-slate-950 font-extrabold border-slate-300 border-t-2 border-t-[#12A154] shadow-2xs'
                  : 'bg-slate-300/80 text-slate-800 font-bold border-slate-300 hover:bg-slate-100 hover:text-slate-950'
              }`}
            >
              {isStartTab && (
                <Home className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#12A154]' : 'text-slate-600'}`} />
              )}
              <span className="whitespace-nowrap">
                {isStartTab ? `ابدأ مع ${appShortName}` : tab.title}
              </span>
              {tab.closable && (
                <button
                  type="button"
                  title="إغلاق التبويب"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.id);
                  }}
                  className="text-slate-500 hover:text-rose-600 hover:bg-rose-50 p-0.5 rounded cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => openTab('invoice', 'بيع | جديد', { invoiceType: 'sale' })}
          title="فتح فاتورة بيع جديدة"
          aria-label="فتح فاتورة بيع جديدة"
          className="h-7 w-7 mb-0.5 bg-white hover:bg-emerald-50 border border-slate-300 hover:border-[#12A154] rounded-sm flex items-center justify-center text-[#12A154] cursor-pointer shrink-0 shadow-2xs transition-colors"
        >
          <Plus className="w-4 h-4" strokeWidth={3} />
        </button>
      </div>

      <DesktopInstallerModal
        open={desktopInstallerOpen}
        onClose={() => setDesktopInstallerOpen(false)}
      />
    </header>
  );
}
