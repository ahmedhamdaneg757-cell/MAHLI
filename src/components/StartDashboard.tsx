import React from 'react';
import {
  BarChart3,
  FolderOpen,
  Coins,
  Users,
  Package,
  Presentation,
  ClipboardEdit,
  ListChecks,
  UserPlus,
  SearchCheck,
  FileSpreadsheet,
  ShoppingBag,
  Truck,
  HandCoins,
  ClipboardCheck,
  Calculator,
  Headphones,
  ArrowLeftRight,
  SlidersHorizontal,
  CalendarRange,
  CalendarClock,
  PieChart,
  Bell,
  BellRing,
  AlertTriangle,
  EyeOff,
  ChevronDown,
  ChevronUp,
  Search,
  User,
  X,
  RotateCcw,
  Scale,
  LogOut,
  FileText,
  TrendingUp,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import { SahlLogo } from './SahlLogo';
import { formatMoney, getInvoiceTypeLabel } from '../utils/formatters';
import { buildPurchasePrefillFromAlerts } from '../utils/reorderAlerts';
import { resolveAppBranding } from '../utils/appBranding';

type StartTheme = 'dark' | 'light' | 'blue' | 'purple';

const THEME_STORAGE_KEY = 'sahl_modern_start_theme_chosen';

export function StartDashboard() {
  const {
    db,
    currentUser,
    openTab,
    updateSettings,
    setShowQuickTour,
    showToast,
    activeReorderAlerts,
    dismissedAlertCount,
    autoOpenAlertsToken,
    alertTriggerSource,
    dismissReorderAlert,
    resetDismissedReorderAlerts,
    logout,
  } = useSahl();

  const [alertsOpen, setAlertsOpen] = React.useState(
    () => Boolean(autoOpenAlertsToken > 0 && activeReorderAlerts.length > 0)
  );
  const [showAllAlerts, setShowAllAlerts] = React.useState(false);
  const lastHandledAlertTokenRef = React.useRef<number>(autoOpenAlertsToken);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchFocused, setSearchFocused] = React.useState(false);
  const [userMenuOpen, setUserMenuOpen] = React.useState(false);
  const [themeChosenLocally, setThemeChosenLocally] = React.useState<boolean>(() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const searchContainerRef = React.useRef<HTMLDivElement>(null);
  const userMenuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (
      autoOpenAlertsToken > 0 &&
      autoOpenAlertsToken !== lastHandledAlertTokenRef.current &&
      activeReorderAlerts.length > 0
    ) {
      lastHandledAlertTokenRef.current = autoOpenAlertsToken;
      setAlertsOpen(true);
    }
  }, [autoOpenAlertsToken, activeReorderAlerts.length]);

  React.useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (searchContainerRef.current && !searchContainerRef.current.contains(target)) {
        setSearchFocused(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  if (!db || !currentUser) return null;
  const perms = currentUser.permissions;

  const effectiveTheme: StartTheme =
    db.settings.startTheme === 'dark' && !themeChosenLocally ? 'light' : db.settings.startTheme;

  const isDarkCanvas = effectiveTheme !== 'light';

  const themeClass =
    effectiveTheme === 'light'
      ? 'sahl-start-bg-light text-slate-900'
      : effectiveTheme === 'blue'
        ? 'sahl-start-bg-blue text-white'
        : effectiveTheme === 'purple'
          ? 'sahl-start-bg-purple text-white'
          : 'sahl-start-bg text-white';

  const handleSelectTheme = (nextTheme: StartTheme) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, '1');
    } catch {
      // Ignore storage failures in restricted contexts
    }
    setThemeChosenLocally(true);
    updateSettings({ startTheme: nextTheme });
  };

  const guard = (allowed: boolean, msg: string, fn: () => void) => {
    if (!allowed) {
      showToast(msg, 'error');
      return;
    }
    fn();
  };

  const quickSearchItems = [
    {
      id: 'items',
      label: 'البضاعة والأصناف',
      category: 'الأساسية',
      icon: <Package className="w-4 h-4 text-emerald-600" />,
      action: () => openTab('items', 'البضاعة', undefined, true),
    },
    {
      id: 'accounts',
      label: 'الحسابات والعملاء والموردين',
      category: 'الأساسية',
      icon: <Users className="w-4 h-4 text-sky-600" />,
      action: () =>
        guard(perms.accounts.canView, 'ليس لديك صلاحية عرض الحسابات', () =>
          openTab('accounts', 'الحسابات', undefined, true)
        ),
    },
    {
      id: 'treasury',
      label: 'الخزينة والنقدية',
      category: 'الأساسية',
      icon: <Coins className="w-4 h-4 text-amber-600" />,
      action: () =>
        guard(perms.treasury.canViewLedger, 'ليس لديك صلاحية عرض الخزينة', () =>
          openTab('treasury_ledger', 'الخزينة', undefined, true)
        ),
    },
    {
      id: 'invoices',
      label: 'سجل الفواتير',
      category: 'الأساسية',
      icon: <FolderOpen className="w-4 h-4 text-orange-600" />,
      action: () => openTab('invoices_list', 'الفواتير', undefined, true),
    },
    {
      id: 'partners',
      label: 'الشركاء والأسهم وتوزيع الأرباح',
      category: 'الأساسية',
      icon: <PieChart className="w-4 h-4 text-teal-600" />,
      action: () => openTab('partners', 'الشركاء والأسهم', undefined, true),
    },
    {
      id: 'owner_dashboard',
      label: 'لوحة المكسب والخسارة (ملخص المحل)',
      category: 'التقارير',
      icon: <TrendingUp className="w-4 h-4 text-emerald-600" />,
      action: () =>
        openTab('reports', 'لوحة المكسب والخسارة', { reportType: 'owner_dashboard' }, true),
    },
    {
      id: 'reports_hub',
      label: 'مركز التقارير',
      category: 'التقارير',
      icon: <BarChart3 className="w-4 h-4 text-purple-600" />,
      action: () => openTab('reports', 'تقارير', { reportType: 'hub' }, true),
    },
    {
      id: 'tour',
      label: 'جولة سريعة',
      category: 'ابدأ من هنا',
      icon: <Presentation className="w-4 h-4 text-fuchsia-600" />,
      action: () => setShowQuickTour(true),
    },
    {
      id: 'settings',
      label: 'إعداد البرنامج',
      category: 'ابدأ من هنا',
      icon: <ClipboardEdit className="w-4 h-4 text-sky-600" />,
      action: () =>
        guard(perms.general.manageProgram, 'ليس لديك صلاحية إدارة البرنامج', () =>
          openTab('settings', 'إعداد البرنامج', undefined, true)
        ),
    },
    {
      id: 'new_item',
      label: 'إدخال الأصناف (صنف جديد)',
      category: 'ابدأ من هنا',
      icon: <ListChecks className="w-4 h-4 text-slate-700" />,
      action: () => openTab('items', 'البضاعة', { openNewToken: Date.now() }, true),
    },
    {
      id: 'new_account',
      label: 'إدخال الحسابات (حساب جديد)',
      category: 'ابدأ من هنا',
      icon: <UserPlus className="w-4 h-4 text-cyan-600" />,
      action: () =>
        guard(perms.accounts.canView, 'ليس لديك صلاحية الحسابات', () =>
          openTab('accounts', 'الحسابات', { openNewToken: Date.now() }, true)
        ),
    },
    {
      id: 'sale',
      label: 'فاتورة بيع جديدة',
      category: 'المستندات',
      icon: <ShoppingBag className="w-4 h-4 text-emerald-600" />,
      action: () =>
        guard(perms.invoices.canSell, 'ليس لديك صلاحية البيع', () =>
          openTab('invoice', 'بيع | جديد', { invoiceType: 'sale' })
        ),
    },
    {
      id: 'purchase',
      label: 'فاتورة شراء جديدة',
      category: 'المستندات',
      icon: <Truck className="w-4 h-4 text-orange-600" />,
      action: () =>
        guard(perms.invoices.canBuy, 'ليس لديك صلاحية الشراء', () =>
          openTab('invoice', 'شراء | جديد', { invoiceType: 'purchase' })
        ),
    },
    {
      id: 'sale_return',
      label: 'مرتجع بيع',
      category: 'المستندات',
      icon: <RotateCcw className="w-4 h-4 text-emerald-600" />,
      action: () =>
        guard(perms.invoices.canReturn, 'ليس لديك صلاحية المرتجع', () =>
          openTab('invoice', 'مرتجع بيع | جديد', { invoiceType: 'sale_return' })
        ),
    },
    {
      id: 'quote',
      label: 'عرض أسعار',
      category: 'المستندات',
      icon: <Calculator className="w-4 h-4 text-sky-600" />,
      action: () => openTab('invoice', 'عرض أسعار | جديد', { invoiceType: 'quote' }),
    },
    {
      id: 'stock_count',
      label: 'جرد مخزن',
      category: 'المستندات',
      icon: <ClipboardCheck className="w-4 h-4 text-teal-600" />,
      action: () =>
        guard(perms.items.canAdjustStock, 'ليس لديك صلاحية جرد المخزن', () =>
          openTab('invoice', 'جرد مخزن | جديد', { invoiceType: 'stock_count' })
        ),
    },
    {
      id: 'payment',
      label: 'سند صرف نقدي',
      category: 'المستندات',
      icon: <Coins className="w-4 h-4 text-rose-600" />,
      action: () =>
        guard(perms.treasury.canPay, 'ليس لديك صلاحية الصرف', () =>
          openTab('treasury_voucher', 'صرف | جديد', { voucherType: 'payment' })
        ),
    },
    {
      id: 'adjust',
      label: 'تسوية مخزن',
      category: 'المستندات',
      icon: <SlidersHorizontal className="w-4 h-4 text-sky-600" />,
      action: () =>
        guard(perms.items.canAdjustStock, 'ليس لديك صلاحية التسوية المخزنية', () =>
          openTab('stock_operation', 'تسوية مخزن', { stockOpType: 'adjust' }, true)
        ),
    },
    {
      id: 'transfer',
      label: 'تحويل لمخزن',
      category: 'المستندات',
      icon: <ArrowLeftRight className="w-4 h-4 text-indigo-600" />,
      action: () =>
        guard(perms.items.canAdjustStock, 'ليس لديك صلاحية التحويل المخزنى', () =>
          openTab('invoice', 'تحويل لمخزن | جديد', { invoiceType: 'transfer' })
        ),
    },
    {
      id: 'receipt',
      label: 'سند قبض نقدي',
      category: 'المستندات',
      icon: <HandCoins className="w-4 h-4 text-amber-600" />,
      action: () =>
        guard(perms.treasury.canReceive, 'ليس لديك صلاحية القبض', () =>
          openTab('treasury_voucher', 'قبض | جديد', { voucherType: 'receipt' })
        ),
    },
    {
      id: 'purchase_return',
      label: 'مرتجع شراء',
      category: 'المستندات',
      icon: <Truck className="w-4 h-4 text-rose-800" />,
      action: () =>
        guard(perms.invoices.canReturn, 'ليس لديك صلاحية المرتجع', () =>
          openTab('invoice', 'مرتجع شراء | جديد', { invoiceType: 'purchase_return' })
        ),
    },
    {
      id: 'daily_report',
      label: 'الحركة اليومية',
      category: 'التقارير',
      icon: <FileSpreadsheet className="w-4 h-4 text-violet-600" />,
      action: () => openTab('reports', 'تقرير الحركة اليومية', { reportType: 'daily' }, true),
    },
    {
      id: 'sales_analysis',
      label: 'تحليل المبيعات',
      category: 'التقارير',
      icon: <SearchCheck className="w-4 h-4 text-amber-600" />,
      action: () =>
        guard(perms.general.advancedReports, 'ليس لديك صلاحية التقارير المتقدمة', () =>
          openTab('reports', 'تقرير تحليل المبيعات', { reportType: 'sales_analysis' }, true)
        ),
    },
    {
      id: 'period_detailed',
      label: 'تقرير مفصل عن مدة',
      category: 'التقارير',
      icon: <CalendarRange className="w-4 h-4 text-rose-600" />,
      action: () => openTab('reports', 'تقرير مفصل عن مدة', { reportType: 'period_detailed' }, true),
    },
    {
      id: 'items_period_summary',
      label: 'حركة الأصناف خلال مدة',
      category: 'التقارير',
      icon: <ListChecks className="w-4 h-4 text-emerald-600" />,
      action: () =>
        openTab('reports', 'تقرير حركة الأصناف خلال مدة', { reportType: 'items_period_summary' }, true),
    },
    {
      id: 'inventory_count_report',
      label: 'تقرير جرد الأصناف والمخزون (الكمية والقيمة والمكان)',
      category: 'التقارير',
      icon: <ClipboardCheck className="w-4 h-4 text-[#0284C7]" />,
      action: () =>
        openTab('reports', 'تقرير جرد الأصناف والمخزون', { reportType: 'inventory_count' }, true),
    },
    {
      id: 'egypt_taxes',
      label: 'تقرير الضرائب المستحقة (القانون المصري)',
      category: 'التقارير',
      icon: <Scale className="w-4 h-4 text-emerald-700" />,
      action: () =>
        openTab(
          'reports',
          'تقرير الضرائب المستحقة (القانون المصري)',
          { reportType: 'egypt_taxes' },
          true
        ),
    },
    {
      id: 'credit_due_report',
      label: 'تقرير الآجل ومواعيد الاستحقاق',
      category: 'التقارير',
      icon: <CalendarClock className="w-4 h-4 text-rose-600" />,
      action: () =>
        openTab(
          'reports',
          'تقرير الآجل ومواعيد الاستحقاق',
          { reportType: 'credit_due_report' },
          true
        ),
    },
    {
      id: 'support',
      label: 'الدعم الفنى',
      category: 'مساعدة',
      icon: <Headphones className="w-4 h-4 text-rose-600" />,
      action: () => openTab('support', 'الدعم الفنى', undefined, true),
    },
  ];

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const cleanInvoiceQuery = normalizedQuery.replace(/^#/, '');
  const matchingInvoicesQuick = normalizedQuery
    ? [...db.invoices]
        .sort((a, b) => b.invoiceNumber - a.invoiceNumber)
        .filter(
          (inv) =>
            String(inv.invoiceNumber).includes(cleanInvoiceQuery) ||
            inv.accountName.toLowerCase().includes(normalizedQuery)
        )
        .slice(0, 6)
        .map((inv) => ({
          id: `inv-${inv.id}`,
          label: `${getInvoiceTypeLabel(inv.type)} #${inv.invoiceNumber} — ${inv.accountName || 'نقدى'}`,
          category: 'فاتورة',
          icon: <FileText className="w-4 h-4 text-[#12A154]" />,
          action: () =>
            openTab('invoice', `${getInvoiceTypeLabel(inv.type)} | ${inv.invoiceNumber}`, {
              invoiceType: inv.type,
              invoiceId: inv.id,
            }),
        }))
    : [];
  const filteredQuickActions = normalizedQuery
    ? [
        ...quickSearchItems.filter((item) => item.label.toLowerCase().includes(normalizedQuery)),
        ...matchingInvoicesQuick,
      ]
    : [];

  const handleRunSearchAction = (action: () => void) => {
    action();
    setSearchQuery('');
    setSearchFocused(false);
  };

  const sectionHeadingColor = isDarkCanvas ? 'text-slate-100' : 'text-slate-700';
  const sectionContainerClass = isDarkCanvas
    ? 'bg-white/95 border-white/20 shadow-[0_12px_32px_rgba(0,0,0,0.28)]'
    : 'bg-white/75 backdrop-blur-sm border-slate-200/90 shadow-[0_6px_24px_rgba(15,23,42,0.05)]';

  const totalAlertsIndicator = activeReorderAlerts.length;
  const { appName, appSubtitle, logoLabel } = resolveAppBranding(db.settings);

  return (
    <div className={`flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col justify-between ${themeClass}`}>
      <div className="max-w-[1320px] w-full mx-auto space-y-5">
        {/* TOP HEADER CARD */}
        <header className="bg-white text-slate-900 rounded-2xl border border-slate-200/80 shadow-[0_6px_24px_rgba(15,23,42,0.06)] px-4 py-3">
          <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-3.5">
            {/* Brand Identity */}
            <div className="flex items-center gap-3 shrink-0">
              <SahlLogo size="compact" label={logoLabel} className="shadow-sm shrink-0" />
              <div className="text-right">
                <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-tight whitespace-nowrap">
                  {appName}
                </h1>
                <p className="text-[11px] sm:text-xs font-medium text-slate-500 mt-0.5">
                  {appSubtitle}
                </p>
              </div>
            </div>

            {/* Left Utility Controls: Search, Notifications, User Profile */}
            <div className="flex items-center gap-2.5 mr-auto">
              {/* Search Box */}
              <div ref={searchContainerRef} className="relative w-44 sm:w-52">
                <div className="flex items-center bg-slate-50 border border-slate-200/90 rounded-xl px-3 py-2 focus-within:border-emerald-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-emerald-500/15 transition-all">
                  <Search className="w-4 h-4 text-slate-400 shrink-0 ml-2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSearchFocused(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && filteredQuickActions.length > 0) {
                        e.preventDefault();
                        handleRunSearchAction(filteredQuickActions[0].action);
                      } else if (e.key === 'Escape') {
                        setSearchFocused(false);
                        setSearchQuery('');
                      }
                    }}
                    placeholder="البحث"
                    aria-label="البحث السريع فى شاشات البرنامج"
                    className="w-full bg-transparent text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="مسح البحث"
                      className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {searchFocused && normalizedQuery && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 bg-white rounded-xl border border-slate-200 shadow-xl z-40 max-h-64 overflow-y-auto py-1.5">
                    {filteredQuickActions.length > 0 ? (
                      filteredQuickActions.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleRunSearchAction(item.action)}
                          className="w-full px-3 py-2 text-right hover:bg-slate-50 flex items-center justify-between gap-2 text-xs cursor-pointer"
                        >
                          <span className="flex items-center gap-2 font-bold text-slate-800 truncate">
                            {item.icon}
                            <span className="truncate">{item.label}</span>
                          </span>
                          <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                            {item.category}
                          </span>
                        </button>
                      ))
                    ) : (
                      <div className="px-3 py-3 text-center text-xs text-slate-500">
                        لا توجد نتائج مطابقة
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Notification Bell */}
              <button
                type="button"
                onClick={() => setAlertsOpen((prev) => !prev)}
                title={
                  totalAlertsIndicator > 0
                    ? `تنبيهات حد الطلب (${totalAlertsIndicator})`
                    : 'التنبيهات'
                }
                aria-label="تنبيهات حد الطلب"
                className={`relative w-10 h-10 rounded-full border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  alertsOpen
                    ? 'bg-amber-50 border-amber-300 text-amber-700'
                    : 'bg-slate-100/90 hover:bg-slate-200/80 border-slate-200/80 text-slate-700'
                }`}
              >
                <Bell className="w-[18px] h-[18px]" strokeWidth={2} />
                {totalAlertsIndicator > 0 && (
                  <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold font-mono-num flex items-center justify-center shadow-sm">
                    {totalAlertsIndicator}
                  </span>
                )}
              </button>

              {/* User Profile & Quick Menu */}
              <div ref={userMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  title={`المستخدم الحالي: ${currentUser.username}`}
                  aria-label={`الحساب المفتوح: ${currentUser.username}`}
                  className={`h-10 pl-2.5 pr-1.5 rounded-xl border flex items-center gap-2 transition-colors cursor-pointer shrink-0 ${
                    userMenuOpen
                      ? 'bg-emerald-50/70 border-emerald-300 text-slate-900'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200/90 text-slate-800'
                  }`}
                >
                  <span className="relative w-7 h-7 rounded-lg bg-slate-800 text-white flex items-center justify-center text-[11px] font-extrabold shrink-0">
                    {currentUser.username?.slice(0, 2).toUpperCase() || <User className="w-3.5 h-3.5" />}
                    <span className="absolute -bottom-0.5 -left-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                  </span>
                  <div className="text-right leading-tight max-w-[115px] sm:max-w-[150px]">
                    <div className="text-xs font-extrabold text-slate-900 truncate">
                      {currentUser.username}
                    </div>
                    <div className="text-[10px] font-semibold text-emerald-700 truncate">
                      {perms.general.manageProgram ? 'مدير النظام' : 'حساب مستخدم'}
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                      userMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {userMenuOpen && (
                  <div className="absolute left-0 top-full mt-1.5 w-56 bg-white rounded-xl border border-slate-200 shadow-xl z-40 p-2 text-right">
                    <div className="px-2.5 py-2 border-b border-slate-100">
                      <div className="text-[10px] font-semibold text-slate-400">الحساب المفتوح حالياً</div>
                      <div className="text-xs font-extrabold text-slate-900 truncate mt-0.5">
                        {currentUser.username}
                      </div>
                      <div className="text-[11px] text-emerald-700 font-semibold mt-0.5 truncate">
                        {perms.general.manageProgram ? 'صلاحيات مدير النظام' : 'صلاحيات مخصصة'}
                      </div>
                    </div>
                    <div className="pt-1 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          guard(perms.general.manageProgram, 'ليس لديك صلاحية إدارة البرنامج', () =>
                            openTab('settings', 'إعداد البرنامج', undefined, true)
                          );
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                      >
                        <ClipboardEdit className="w-3.5 h-3.5 text-sky-600" />
                        <span>إعداد البرنامج</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          setShowQuickTour(true);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                      >
                        <Presentation className="w-3.5 h-3.5 text-purple-600" />
                        <span>جولة سريعة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          logout();
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer border-t border-slate-100 mt-1 pt-2"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>تبديل المستخدم / خروج</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* LOGIN / AUTOMATIC REORDER ALERTS PANEL */}
        {!alertsOpen && activeReorderAlerts.length > 0 && (
          <section className="bg-amber-50/95 border border-amber-300 text-slate-900 rounded-2xl px-4 py-2.5 shadow-sm flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-700 flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4" />
              </div>
              <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                يوجد <span className="font-mono-num text-rose-700">{activeReorderAlerts.length}</span>{' '}
                {activeReorderAlerts.length === 1 ? 'صنف وصل' : 'أصناف وصلت'} إلى حد الطلب ويحتاج متابعة
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAlertsOpen(true)}
                className="bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                عرض التفاصيل
              </button>
              <button
                type="button"
                onClick={() =>
                  guard(perms.invoices.canBuy, 'ليس لديك صلاحية الشراء', () => {
                    const draft = buildPurchasePrefillFromAlerts(db, activeReorderAlerts);
                    openTab('invoice', 'شراء | طلب نواقص', {
                      invoiceType: 'purchase',
                      prefillInvoice: draft,
                    });
                  })
                }
                className="bg-[#0B3C5D] hover:bg-[#092f4a] text-white rounded-xl px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>إنشاء فاتورة شراء للنواقص</span>
              </button>
            </div>
          </section>
        )}

        {alertsOpen && (
          activeReorderAlerts.length > 0 ? (
            <section className="bg-white text-slate-900 rounded-2xl border border-amber-300 shadow-lg overflow-hidden">
              <div className="bg-amber-50 border-b border-amber-200 text-slate-900 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BellRing className="w-5 h-5 text-amber-600 shrink-0" />
                  <span className="font-extrabold text-sm">
                    {alertTriggerSource === 'login'
                      ? `تنبيه تلقائي عند تسجيل الدخول — أصناف وصلت إلى حد الطلب (${activeReorderAlerts.length})`
                      : `تنبيهات حد الطلب التلقائية (${activeReorderAlerts.length} صنف يحتاج متابعة)`}
                  </span>
                  {activeReorderAlerts.some((a) => a.severity === 'critical') && (
                    <span className="bg-rose-600 text-white rounded-md text-[11px] font-bold px-2 py-0.5">
                      نفذ المخزون: {activeReorderAlerts.filter((a) => a.severity === 'critical').length}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {dismissedAlertCount > 0 && (
                    <button
                      type="button"
                      onClick={resetDismissedReorderAlerts}
                      className="bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 rounded-lg px-2.5 py-1 font-bold cursor-pointer"
                    >
                      إظهار المتجاهلة ({dismissedAlertCount})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      guard(perms.invoices.canBuy, 'ليس لديك صلاحية الشراء', () => {
                        const draft = buildPurchasePrefillFromAlerts(db, activeReorderAlerts);
                        openTab('invoice', 'شراء | طلب نواقص', {
                          invoiceType: 'purchase',
                          prefillInvoice: draft,
                        });
                      })
                    }
                    className="bg-[#0B3C5D] hover:bg-[#092f4a] text-white rounded-lg px-3 py-1 font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>إنشاء فاتورة شراء للنواقص</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openTab('items', 'البضاعة', { onlyLowStockToken: Date.now() }, true)}
                    className="bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 rounded-lg px-3 py-1 font-bold cursor-pointer"
                  >
                    عرض في البضاعة
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlertsOpen(false)}
                    className="bg-white hover:bg-slate-100 border border-slate-200 rounded-lg p-1 cursor-pointer"
                    title="إغلاق التنبيهات"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-3.5 space-y-2.5">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {(showAllAlerts ? activeReorderAlerts : activeReorderAlerts.slice(0, 6)).map((al) => {
                    const pct =
                      al.minQuantity > 0
                        ? Math.max(0, Math.min(100, (al.totalQty / al.minQuantity) * 100))
                        : 0;
                    return (
                      <div
                        key={al.item.id}
                        className={`rounded-xl border p-3 flex flex-col justify-between gap-2 ${
                          al.severity === 'critical'
                            ? 'bg-rose-50/70 border-rose-200'
                            : 'bg-amber-50/70 border-amber-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <AlertTriangle
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  al.severity === 'critical' ? 'text-rose-600' : 'text-amber-600'
                                }`}
                              />
                              <span className="font-bold text-xs text-slate-900 truncate">
                                {al.item.name}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                              كود #{al.item.codeNumber}
                              {al.item.category ? ` • ${al.item.category}` : ''}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                              al.severity === 'critical'
                                ? 'bg-rose-600 text-white'
                                : 'bg-amber-500 text-slate-950'
                            }`}
                          >
                            {al.severity === 'critical' ? 'نفذ تماماً' : 'حد الطلب'}
                          </span>
                        </div>

                        <div className="space-y-1 text-[11px]">
                          <div className="flex items-center justify-between font-mono-num">
                            <span>
                              الرصيد الحالي:{' '}
                              <strong className={al.severity === 'critical' ? 'text-rose-700' : 'text-amber-800'}>
                                {formatMoney(al.totalQty)}
                              </strong>{' '}
                              {al.item.baseUnit}
                            </span>
                            <span>
                              حد الطلب: <strong>{formatMoney(al.minQuantity)}</strong>
                            </span>
                          </div>
                          <svg
                            viewBox="0 0 100 6"
                            preserveAspectRatio="none"
                            className="w-full h-1.5 rounded-full bg-white border border-slate-200 overflow-hidden"
                          >
                            <rect
                              x="0"
                              y="0"
                              width={pct}
                              height="6"
                              rx="3"
                              fill={al.severity === 'critical' ? '#e11d48' : '#f59e0b'}
                            />
                          </svg>
                          {al.warehouseBreakdown.length > 1 && (
                            <div className="text-[10px] text-slate-500 font-mono-num pt-0.5 truncate">
                              {al.warehouseBreakdown
                                .map((wb) => `${wb.warehouseName}: ${formatMoney(wb.qty)}`)
                                .join(' · ')}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70">
                          <span className="text-[11px] text-slate-600 font-mono-num">
                            مقترح طلبه: <strong>{al.suggestedOrderQty}</strong> {al.item.baseUnit}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                guard(perms.invoices.canBuy, 'ليس لديك صلاحية الشراء', () => {
                                  const draft = buildPurchasePrefillFromAlerts(db, [al]);
                                  openTab('invoice', 'شراء | طلب تعويضي', {
                                    invoiceType: 'purchase',
                                    prefillInvoice: draft,
                                  });
                                })
                              }
                              className="bg-[#12A154] hover:bg-[#0E8F4B] text-white rounded-lg px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <ShoppingBag className="w-3 h-3" />
                              <span>طلب شراء</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => dismissReorderAlert(al.item.id, al.totalQty)}
                              title="تجاهل هذا التنبيه مؤقتاً"
                              className="bg-white hover:bg-slate-100 border border-slate-300 text-slate-600 rounded-lg p-1 cursor-pointer"
                            >
                              <EyeOff className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {activeReorderAlerts.length > 6 && (
                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAllAlerts((v) => !v)}
                      className="text-xs font-bold text-[#0B3C5D] hover:underline cursor-pointer"
                    >
                      {showAllAlerts
                        ? 'عرض عدد أقل'
                        : `عرض جميع الأصناف الناقصة (${activeReorderAlerts.length})`}
                    </button>
                  </div>
                )}
              </div>
            </section>
          ) : (
            <section className="bg-white text-slate-800 rounded-2xl border border-slate-200 shadow-sm px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <Bell className="w-4 h-4 text-emerald-600" />
                <span>لا توجد تنبيهات نقص مخزون نشطة حالياً.</span>
              </div>
              <div className="flex items-center gap-2">
                {dismissedAlertCount > 0 && (
                  <button
                    type="button"
                    onClick={resetDismissedReorderAlerts}
                    className="bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg px-3 py-1 text-xs font-bold cursor-pointer"
                  >
                    إظهار التنبيهات المتجاهلة ({dismissedAlertCount})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAlertsOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4 rotate-180" />
                </button>
              </div>
            </section>
          )
        )}

        {/* PRIMARY MODULE BUTTONS ROW */}
        <nav
          aria-label="الأقسام الرئيسية"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"
        >
          <HeaderModulePill
            label="البضاعة"
            tone="bg-[#e8f8ef] hover:bg-[#d6f3e3] text-[#0c6b39] border-[#c2ebd5]"
            icon={<Package className="w-4 h-4 text-[#12A154] shrink-0" />}
            onClick={() => openTab('items', 'البضاعة', undefined, true)}
          />
          <HeaderModulePill
            label="الحسابات"
            tone="bg-[#eaf4ff] hover:bg-[#d8ebff] text-[#0b5394] border-[#c4e0ff]"
            icon={<Users className="w-4 h-4 text-[#0284c7] shrink-0" />}
            onClick={() =>
              guard(perms.accounts.canView, 'ليس لديك صلاحية عرض الحسابات', () =>
                openTab('accounts', 'الحسابات', undefined, true)
              )
            }
          />
          <HeaderModulePill
            label="الخزينة"
            tone="bg-[#fef6df] hover:bg-[#fdeec4] text-[#925806] border-[#fbe29c]"
            icon={<Coins className="w-4 h-4 text-[#d97706] shrink-0" />}
            onClick={() =>
              guard(perms.treasury.canViewLedger, 'ليس لديك صلاحية عرض الخزينة', () =>
                openTab('treasury_ledger', 'الخزينة', undefined, true)
              )
            }
          />
          <HeaderModulePill
            label="الفواتير"
            tone="bg-[#fff0ea] hover:bg-[#ffe1d6] text-[#a53816] border-[#ffd0bf]"
            icon={<FolderOpen className="w-4 h-4 text-[#ea580c] shrink-0" />}
            onClick={() => openTab('invoices_list', 'الفواتير', undefined, true)}
          />
          <HeaderModulePill
            label="تقارير"
            tone="bg-[#f3ebff] hover:bg-[#e8d9ff] text-[#5b21b6] border-[#dcc7ff]"
            icon={<BarChart3 className="w-4 h-4 text-[#7c3aed] shrink-0" />}
            onClick={() => openTab('reports', 'تقارير', { reportType: 'hub' }, true)}
          />
          <HeaderModulePill
            label="الشركاء والأسهم"
            tone="bg-[#e8f7f6] hover:bg-[#d4f0ee] text-[#0f6460] border-[#bfe8e5]"
            icon={<PieChart className="w-4 h-4 text-[#0d9488] shrink-0" />}
            onClick={() => openTab('partners', 'الشركاء والأسهم', undefined, true)}
          />
        </nav>

        {/* MIDDLE ROW: "ابدأ من هنا" (6 uniform quick-action cards) */}
        <section className="space-y-2.5">
          <h2 className={`text-xs sm:text-sm font-bold px-1 ${sectionHeadingColor}`}>ابدأ من هنا</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            <QuickActionCard
              label="جولة سريعة"
              iconBg="bg-gradient-to-br from-[#b45bf4] to-[#9333ea]"
              icon={<Presentation className="w-7 h-7 text-white" strokeWidth={2} />}
              onClick={() => setShowQuickTour(true)}
            />
            <QuickActionCard
              label="إعداد البرنامج"
              iconBg="bg-gradient-to-br from-[#38bdf8] to-[#0284c7]"
              icon={<ClipboardEdit className="w-7 h-7 text-white" strokeWidth={2} />}
              onClick={() =>
                guard(perms.general.manageProgram, 'ليس لديك صلاحية إدارة البرنامج', () =>
                  openTab('settings', 'إعداد البرنامج', undefined, true)
                )
              }
            />
            <QuickActionCard
              label="إدخال الأصناف"
              iconBg="bg-gradient-to-br from-[#64748b] to-[#475569]"
              icon={<ListChecks className="w-7 h-7 text-white" strokeWidth={2} />}
              onClick={() => openTab('items', 'البضاعة', { openNewToken: Date.now() }, true)}
            />
            <QuickActionCard
              label="إدخال الحسابات"
              iconBg="bg-gradient-to-br from-[#38bdf8] to-[#0ea5e9]"
              icon={<UserPlus className="w-7 h-7 text-white" strokeWidth={2} />}
              onClick={() =>
                guard(perms.accounts.canView, 'ليس لديك صلاحية الحسابات', () =>
                  openTab('accounts', 'الحسابات', { openNewToken: Date.now() }, true)
                )
              }
            />
            <QuickActionCard
              label="الحركة اليومية"
              iconBg="bg-gradient-to-br from-[#a855f7] to-[#7e22ce]"
              icon={<FileSpreadsheet className="w-7 h-7 text-white" strokeWidth={2} />}
              onClick={() => openTab('reports', 'تقرير الحركة اليومية', { reportType: 'daily' }, true)}
            />
            <QuickActionCard
              label="تحليل المبيعات"
              iconBg="bg-gradient-to-br from-[#facc15] to-[#ca8a04]"
              icon={<SearchCheck className="w-7 h-7 text-white" strokeWidth={2} />}
              onClick={() =>
                guard(perms.general.advancedReports, 'ليس لديك صلاحية التقارير المتقدمة', () =>
                  openTab('reports', 'تقرير تحليل المبيعات', { reportType: 'sales_analysis' }, true)
                )
              }
            />
          </div>
        </section>

        {/* BOTTOM MAIN SPLIT: Document Selection (Right) + Interactive Report Previews (Left) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Right Container: اختر نوع المستند */}
          <section className={`lg:col-span-7 rounded-2xl border p-4 sm:p-5 ${sectionContainerClass}`}>
            <h2 className="text-xs sm:text-sm font-bold text-slate-700 mb-3.5 text-right">
              اختر نوع المستند
            </h2>

            {/* Hero Row: بيع & شراء */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-3.5">
              <button
                type="button"
                onClick={() =>
                  guard(perms.invoices.canSell, 'ليس لديك صلاحية البيع', () =>
                    openTab('invoice', 'بيع | جديد', { invoiceType: 'sale' })
                  )
                }
                className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#12a75c] to-[#087d41] text-white min-h-[158px] p-5 shadow-[0_10px_24px_rgba(16,167,92,0.24)] hover:brightness-105 active:scale-[0.99] transition-all flex flex-col items-center justify-center gap-3 cursor-pointer"
              >
                <div className="absolute -bottom-6 -left-6 w-28 h-28 rounded-full bg-white/10 pointer-events-none" />
                <div className="w-16 h-16 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center group-hover:scale-105 transition-transform">
                  <ShoppingBag className="w-9 h-9 text-white" strokeWidth={2} />
                </div>
                <span className="text-2xl font-extrabold tracking-wide whitespace-nowrap">بيع</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  guard(perms.invoices.canBuy, 'ليس لديك صلاحية الشراء', () =>
                    openTab('invoice', 'شراء | جديد', { invoiceType: 'purchase' })
                  )
                }
                className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#f26b4b] to-[#de4728] text-white min-h-[158px] p-5 shadow-[0_10px_24px_rgba(222,71,40,0.24)] hover:brightness-105 active:scale-[0.99] transition-all flex flex-col items-center justify-center gap-3 cursor-pointer"
              >
                <div className="absolute -bottom-6 -left-6 w-28 h-28 rounded-full bg-white/10 pointer-events-none" />
                <div className="w-16 h-16 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Truck className="w-9 h-9 text-white" strokeWidth={2} />
                </div>
                <span className="text-2xl font-extrabold tracking-wide whitespace-nowrap">شراء</span>
              </button>
            </div>

            {/* Sub-documents Row 1 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
              <DocumentTile
                label="مرتجع بيع"
                iconBg="bg-emerald-50"
                icon={<ShoppingBag className="w-7 h-7 text-[#109E56]" strokeWidth={2} />}
                onClick={() =>
                  guard(perms.invoices.canReturn, 'ليس لديك صلاحية المرتجع', () =>
                    openTab('invoice', 'مرتجع بيع | جديد', { invoiceType: 'sale_return' })
                  )
                }
              />
              <DocumentTile
                label="عرض أسعار"
                iconBg="bg-sky-50"
                icon={<Calculator className="w-7 h-7 text-[#0284c7]" strokeWidth={2} />}
                onClick={() => openTab('invoice', 'عرض أسعار | جديد', { invoiceType: 'quote' })}
              />
              <DocumentTile
                label="جرد مخزن"
                iconBg="bg-teal-50"
                icon={<ClipboardCheck className="w-7 h-7 text-[#0D9488]" strokeWidth={2} />}
                onClick={() =>
                  guard(perms.items.canAdjustStock, 'ليس لديك صلاحية جرد المخزن', () =>
                    openTab('invoice', 'جرد مخزن | جديد', { invoiceType: 'stock_count' })
                  )
                }
              />
              <DocumentTile
                label="صرف"
                iconBg="bg-rose-50"
                icon={<Coins className="w-7 h-7 text-[#e11d48]" strokeWidth={2} />}
                onClick={() =>
                  guard(perms.treasury.canPay, 'ليس لديك صلاحية الصرف', () =>
                    openTab('treasury_voucher', 'صرف | جديد', { voucherType: 'payment' })
                  )
                }
              />
            </div>

            {/* Sub-documents Row 2 */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <DocumentTile
                label="تسوية مخزن"
                iconBg="bg-sky-50"
                icon={<SlidersHorizontal className="w-7 h-7 text-[#0891B2]" strokeWidth={2} />}
                onClick={() =>
                  guard(perms.items.canAdjustStock, 'ليس لديك صلاحية التسوية المخزنية', () =>
                    openTab('stock_operation', 'تسوية مخزن', { stockOpType: 'adjust' }, true)
                  )
                }
              />
              <DocumentTile
                label="تحويل لمخزن"
                iconBg="bg-indigo-50"
                icon={<ArrowLeftRight className="w-7 h-7 text-[#2563eb]" strokeWidth={2} />}
                onClick={() =>
                  guard(perms.items.canAdjustStock, 'ليس لديك صلاحية التحويل المخزنى', () =>
                    openTab('invoice', 'تحويل لمخزن | جديد', { invoiceType: 'transfer' })
                  )
                }
              />
              <DocumentTile
                label="قبض"
                iconBg="bg-amber-50"
                icon={<HandCoins className="w-7 h-7 text-[#d97706]" strokeWidth={2} />}
                onClick={() =>
                  guard(perms.treasury.canReceive, 'ليس لديك صلاحية القبض', () =>
                    openTab('treasury_voucher', 'قبض | جديد', { voucherType: 'receipt' })
                  )
                }
              />
              <DocumentTile
                label="مرتجع شراء"
                cardClass="bg-[#f5e5e7] hover:bg-[#eed8db] border-[#e7cdd1] text-[#6d202b]"
                iconBg="bg-[#882D3A]/10"
                icon={<Truck className="w-7 h-7 text-[#7d2330]" strokeWidth={2} />}
                onClick={() =>
                  guard(perms.invoices.canReturn, 'ليس لديك صلاحية المرتجع', () =>
                    openTab('invoice', 'مرتجع شراء | جديد', { invoiceType: 'purchase_return' })
                  )
                }
              />
            </div>
          </section>

          {/* Left Container: تقارير (2x2 Chart Preview Cards) */}
          <section
            className={`lg:col-span-5 rounded-2xl border p-4 sm:p-5 flex flex-col ${sectionContainerClass}`}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-xs sm:text-sm font-bold text-slate-700 text-right">تقارير</h2>
              <button
                type="button"
                onClick={() =>
                  openTab(
                    'reports',
                    'تقرير الآجل ومواعيد الاستحقاق',
                    { reportType: 'credit_due_report' },
                    true
                  )
                }
                className="text-xs font-bold text-[#0B3C5D] hover:text-emerald-700 hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span>تقرير الآجل ومواعيد الاستحقاق</span>
              </button>
            </div>

            {/* Featured Owner Profit & Loss Dashboard Entry */}
            <button
              type="button"
              onClick={() =>
                openTab('reports', 'لوحة المكسب والخسارة', { reportType: 'owner_dashboard' }, true)
              }
              className="w-full mb-3 rounded-xl bg-emerald-50/85 hover:bg-emerald-100/80 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between gap-3 text-right transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#12A154] text-white flex items-center justify-center shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold text-slate-900 group-hover:text-emerald-800 truncate">
                    لوحة المكسب والخسارة (ملخص المحل)
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">
                    صافي الربح والخسارة، المبيعات، المصاريف، والسيولة بشكل مبسط
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-extrabold text-emerald-700 shrink-0">
                فتح الآن ←
              </span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 flex-1">
              {/* Chart Card 1: تحليل المبيعات */}
              <ReportChartCard
                title="تحليل المبيعات"
                caption="تحليل المبيعات"
                onClick={() =>
                  guard(perms.general.advancedReports, 'ليس لديك صلاحية التقارير المتقدمة', () =>
                    openTab('reports', 'تقرير تحليل المبيعات', { reportType: 'sales_analysis' }, true)
                  )
                }
                graphic={
                  <svg viewBox="0 0 180 86" className="w-full h-20" aria-hidden="true">
                    {/* Donut indicator */}
                    <circle
                      cx="132"
                      cy="43"
                      r="22"
                      fill="none"
                      stroke="#dbeafe"
                      strokeWidth="9"
                    />
                    <circle
                      cx="132"
                      cy="43"
                      r="22"
                      fill="none"
                      stroke="#0f766e"
                      strokeWidth="9"
                      strokeDasharray="96 140"
                      strokeLinecap="round"
                      transform="rotate(-90 132 43)"
                    />
                    <circle
                      cx="132"
                      cy="43"
                      r="22"
                      fill="none"
                      stroke="#34d399"
                      strokeWidth="9"
                      strokeDasharray="34 140"
                      strokeDashoffset="-96"
                      strokeLinecap="round"
                      transform="rotate(-90 132 43)"
                    />
                    {/* Upward trend line */}
                    <defs>
                      <linearGradient id="salesTrendFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10b981" stopOpacity="0.24" />
                        <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M14 68 L36 46 L54 56 L82 26 L94 31 L94 74 L14 74 Z"
                      fill="url(#salesTrendFill)"
                    />
                    <path
                      d="M14 68 L36 46 L54 56 L86 24"
                      fill="none"
                      stroke="#059669"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M78 24 H86 V32"
                      fill="none"
                      stroke="#059669"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                }
              />

              {/* Chart Card 2: الحركة اليومية */}
              <ReportChartCard
                title="الحركة اليومية"
                caption="الحركة اليومية"
                onClick={() => openTab('reports', 'تقرير الحركة اليومية', { reportType: 'daily' }, true)}
                graphic={
                  <svg viewBox="0 0 180 86" className="w-full h-20" aria-hidden="true">
                    <defs>
                      <linearGradient id="dailyWaveFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M10 62 C26 62, 30 34, 48 44 C64 52, 70 18, 92 24 C112 29, 118 56, 138 46 C152 38, 160 52, 170 50 L170 76 L10 76 Z"
                      fill="url(#dailyWaveFill)"
                    />
                    <path
                      d="M10 56 C30 56, 36 66, 56 54 C74 44, 82 62, 102 50 C124 38, 136 62, 170 46"
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M10 62 C26 62, 30 34, 48 44 C64 52, 70 18, 92 24 C112 29, 118 56, 138 46 C152 38, 160 52, 170 50"
                      fill="none"
                      stroke="#0f766e"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </svg>
                }
              />

              {/* Chart Card 3: حركة الأصناف خلال مدة */}
              <ReportChartCard
                title="حركة الأصناف خلال مدة"
                caption="حركة الأصناف خلال مدة"
                onClick={() =>
                  openTab('reports', 'تقرير حركة الأصناف خلال مدة', { reportType: 'items_period_summary' }, true)
                }
                graphic={
                  <svg viewBox="0 0 180 86" className="w-full h-20" aria-hidden="true">
                    <defs>
                      <linearGradient id="stepAreaFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="#14b8a6" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M10 66 H34 V46 H62 V58 H94 V30 H124 V48 H148 V38 H170 V74 H10 Z"
                      fill="url(#stepAreaFill)"
                    />
                    <path
                      d="M10 66 H34 V46 H62 V58 H94 V30 H124 V48 H148 V38 H170"
                      fill="none"
                      stroke="#0f766e"
                      strokeWidth="2.8"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                    <line x1="10" y1="74" x2="170" y2="74" stroke="#cbd5e1" strokeWidth="1.5" />
                  </svg>
                }
              />

              {/* Chart Card 4: تقرير مفصل عن مدة */}
              <ReportChartCard
                title="تقرير مفصل عن مدة"
                caption="تقرير مفصل عن مدة"
                onClick={() =>
                  openTab('reports', 'تقرير مفصل عن مدة', { reportType: 'period_detailed' }, true)
                }
                graphic={
                  <svg viewBox="0 0 180 86" className="w-full h-20" aria-hidden="true">
                    {/* Vertical bars */}
                    <rect x="22" y="48" width="12" height="24" rx="2" fill="#cbd5e1" />
                    <rect x="40" y="34" width="12" height="38" rx="2" fill="#0f766e" />
                    <rect x="58" y="42" width="12" height="30" rx="2" fill="#5eead4" />
                    <rect x="76" y="24" width="12" height="48" rx="2" fill="#334155" />
                    {/* Calendar frame */}
                    <rect
                      x="104"
                      y="20"
                      width="52"
                      height="52"
                      rx="7"
                      fill="#f8fafc"
                      stroke="#94a3b8"
                      strokeWidth="2"
                    />
                    <rect x="104" y="20" width="52" height="14" rx="5" fill="#64748b" />
                    <circle cx="118" cy="45" r="3" fill="#94a3b8" />
                    <circle cx="130" cy="45" r="3" fill="#94a3b8" />
                    <circle cx="142" cy="45" r="3" fill="#0f766e" />
                    <circle cx="118" cy="58" r="3" fill="#94a3b8" />
                    <circle cx="130" cy="58" r="3" fill="#0f766e" />
                    <circle cx="142" cy="58" r="3" fill="#94a3b8" />
                  </svg>
                }
              />
            </div>
          </section>
        </div>
      </div>

      {/* BOTTOM FOOTER: Support Button + Theme Swatches (Left side in RTL) */}
      <div className="max-w-[1320px] w-full mx-auto pt-6 flex items-center justify-end">
        <div className="flex flex-col items-end gap-2.5">
          <button
            type="button"
            onClick={() => openTab('support', 'الدعم الفنى', undefined, true)}
            className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-300/90 rounded-xl px-4 py-2 text-xs font-extrabold flex items-center gap-2 shadow-sm transition-all cursor-pointer active:scale-[0.98]"
          >
            <Headphones className="w-4 h-4 text-[#e0482b]" strokeWidth={2.2} />
            <span>الدعم الفني</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              title="الوضع الفاتح"
              onClick={() => handleSelectTheme('light')}
              className={`w-5 h-5 rounded-[5px] bg-white border-2 cursor-pointer transition-transform hover:scale-105 ${
                effectiveTheme === 'light'
                  ? 'border-[#12a75c] ring-2 ring-[#12a75c]/25'
                  : 'border-slate-300'
              }`}
            />
            <button
              type="button"
              title="الوضع الداكن"
              onClick={() => handleSelectTheme('dark')}
              className={`w-5 h-5 rounded-[5px] bg-[#202327] border-2 cursor-pointer transition-transform hover:scale-105 ${
                effectiveTheme === 'dark' ? 'border-emerald-400 ring-2 ring-emerald-400/25' : 'border-slate-400/60'
              }`}
            />
            <button
              type="button"
              title="أزرق ليلى"
              onClick={() => handleSelectTheme('blue')}
              className={`w-5 h-5 rounded-[5px] bg-[#0d233a] border-2 cursor-pointer transition-transform hover:scale-105 ${
                effectiveTheme === 'blue' ? 'border-sky-400 ring-2 ring-sky-400/25' : 'border-slate-400/60'
              }`}
            />
            <button
              type="button"
              title="بنفسجى"
              onClick={() => handleSelectTheme('purple')}
              className={`w-5 h-5 rounded-[5px] bg-[#3b1d5a] border-2 cursor-pointer transition-transform hover:scale-105 ${
                effectiveTheme === 'purple' ? 'border-purple-300 ring-2 ring-purple-300/25' : 'border-slate-400/60'
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function HeaderModulePill({
  label,
  tone,
  icon,
  onClick,
}: {
  label: string;
  tone: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${tone} w-full border rounded-2xl px-4 py-3.5 text-sm sm:text-[15px] font-extrabold shadow-[0_3px_12px_rgba(15,23,42,0.04)] hover:shadow-md hover:-translate-y-0.5 flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function QuickActionCard({
  label,
  iconBg,
  icon,
  onClick,
}: {
  label: string;
  iconBg: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group bg-white hover:bg-slate-50/90 text-slate-800 rounded-2xl border border-slate-200/80 p-4 min-h-[126px] shadow-[0_4px_14px_rgba(15,23,42,0.05)] hover:shadow-[0_8px_20px_rgba(15,23,42,0.08)] hover:-translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-center gap-3 cursor-pointer w-full"
    >
      <div
        className={`w-14 h-14 rounded-2xl ${iconBg} shadow-sm flex items-center justify-center group-hover:scale-105 transition-transform`}
      >
        {icon}
      </div>
      <span className="text-xs sm:text-sm font-extrabold text-slate-800 text-center leading-snug">
        {label}
      </span>
    </button>
  );
}

function DocumentTile({
  label,
  iconBg,
  icon,
  cardClass = 'bg-white hover:bg-slate-50/90 border-slate-200/80 text-slate-800',
  onClick,
}: {
  label: string;
  iconBg: string;
  icon: React.ReactNode;
  cardClass?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group rounded-2xl border p-4 min-h-[118px] shadow-[0_3px_12px_rgba(15,23,42,0.04)] hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98] transition-all flex flex-col items-center justify-center gap-2.5 cursor-pointer w-full ${cardClass}`}
    >
      <div
        className={`w-13 h-13 rounded-xl ${iconBg} flex items-center justify-center group-hover:scale-105 transition-transform`}
      >
        {icon}
      </div>
      <span className="text-sm font-extrabold text-center whitespace-nowrap">{label}</span>
    </button>
  );
}

function ReportChartCard({
  title,
  caption,
  graphic,
  onClick,
}: {
  title: string;
  caption: string;
  graphic: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group bg-white hover:bg-slate-50/90 rounded-2xl border border-slate-200/80 p-3.5 shadow-[0_3px_14px_rgba(15,23,42,0.04)] hover:shadow-md hover:-translate-y-0.5 active:scale-[0.99] transition-all flex flex-col justify-between text-right cursor-pointer min-h-[164px]"
    >
      <span className="text-[13px] font-extrabold text-slate-800 group-hover:text-emerald-700 transition-colors">
        {title}
      </span>
      <div className="my-1 flex items-center justify-center">{graphic}</div>
      <span className="text-[11px] font-semibold text-slate-500 text-center w-full">
        {caption}
      </span>
    </button>
  );
}
