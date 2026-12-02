export type AccountType = 'عميل' | 'مورد' | 'مندوب بيع' | 'أخرى';

export type InvoiceType =
  | 'sale'
  | 'purchase'
  | 'sale_return'
  | 'purchase_return'
  | 'quote'
  | 'transfer'
  | 'stock_count';

export type PaymentMethod = 'cash' | 'credit';

export interface Warehouse {
  id: string;
  name: string;
  isActive?: boolean;
}

export interface Safe {
  id: string;
  name: string;
  balance: number;
  commissionPercent?: number;
  minCommission?: number;
  fixedCommission?: number;
  isActive?: boolean;
}

export interface GranularPermissions {
  sales: {
    view: boolean;
    add: boolean;
    edit: boolean;
    delete: boolean;
    editPrices: boolean;
    sellBelowCost: boolean;
    addDiscount: boolean;
    showProfit: boolean;
    trackDelivery: boolean;
    returns: boolean;
  };
  purchases: {
    view: boolean;
    add: boolean;
    edit: boolean;
    delete: boolean;
    returns: boolean;
  };
  stockCount: { view: boolean; add: boolean; edit: boolean; delete: boolean };
  transfers: { view: boolean; add: boolean; edit: boolean; delete: boolean };
  adjustments: { view: boolean; add: boolean; edit: boolean; delete: boolean };
  expenses: { view: boolean; add: boolean; edit: boolean; delete: boolean };
  receipts: { view: boolean; add: boolean; edit: boolean; delete: boolean };
  allowSkipSafeInVoucher: boolean;
  itemsMatrix: {
    view: boolean;
    add: boolean;
    edit: boolean;
    delete: boolean;
    itemMovementReport: boolean;
    warehouseStockReport: boolean;
    inOutReport: boolean;
    shipmentReport: boolean;
    viewCost: boolean;
    sellUnavailableStock: boolean;
    printBarcodeLabels: boolean;
  };
  accountsMatrix: {
    view: boolean;
    viewBalance: boolean;
    add: boolean;
    edit: boolean;
    delete: boolean;
    statement: boolean;
  };
  treasuryMatrix: {
    viewLedger: boolean;
    receiptsAnalysis: boolean;
    expensesAnalysis: boolean;
  };
  installmentsMatrix: {
    viewContracts: boolean;
    add: boolean;
    edit: boolean;
    delete: boolean;
    collectPayment: boolean;
    dueAndOverdue: boolean;
  };
}

export interface UserPermissions {
  general: {
    manageProgram: boolean;
    createBackup: boolean;
    restoreBackup: boolean;
    advancedReports: boolean;
    warehouseScopeId: string; // 'all' or specific warehouseId
    safeScopeId: string; // 'all' or specific safeId
    allowedWarehouseIds?: string[];
    allowedSafeIds?: string[];
  };
  invoices: {
    canSell: boolean;
    canBuy: boolean;
    canReturn: boolean;
    canEditPrice: boolean;
    canGiveDiscount: boolean;
    canDeleteInvoice: boolean;
  };
  items: {
    canAdd: boolean;
    canEdit: boolean;
    canDelete: boolean;
    canViewPurchaseCost: boolean;
    canAdjustStock: boolean;
  };
  accounts: {
    canView: boolean;
    canAddEdit: boolean;
    canDelete: boolean;
    canViewStatement: boolean;
  };
  treasury: {
    canReceive: boolean;
    canPay: boolean;
    canViewLedger: boolean;
  };
  installments: {
    canManage: boolean;
    canCollect: boolean;
  };
  granular?: GranularPermissions;
}

export interface UserAccount {
  id: string;
  username: string;
  password: string; // empty string means no password required
  isActive?: boolean;
  permissions: UserPermissions;
}

export interface BarcodeDesignSettings {
  topMarginMm: number;
  leftMarginMm: number;
  barcodeHeightMm: number;
  labelWidthMm: number;
  showCompanyName: boolean;
  showItemName: boolean;
  showItemCode: boolean;
  showPrice: boolean;
  fontFamily: string;
  codeSource: 'codeNumber' | 'barcode' | 'itemCode1';
  companyFontSize: number;
  itemNameFontSize: number;
  priceFontSize: number;
  isDoubleLabel: boolean;
  doubleLabelGapMm: number;
  printerName: string;
}

export type PrintDocType =
  | 'sale'
  | 'sale_return'
  | 'quote'
  | 'purchase'
  | 'purchase_return'
  | 'payment'
  | 'receipt'
  | 'stock_count'
  | 'transfer'
  | 'stock_adjust';

export type BuiltInPrintTemplateId =
  | 'Basic'
  | 'Small Receipt'
  | 'Template 01'
  | 'Template 02'
  | 'Template 03'
  | 'Template 04';

export interface CustomPrintTemplate {
  id: string;
  name: string;
  docType: PrintDocType;
  baseTemplateId: BuiltInPrintTemplateId;
  paperWidth: 'a4' | 'a5' | '80mm';
  accentColor: string;
  headerGreeting: string;
  documentTitle: string;
  footerMessage: string;
  showLogoBadge: boolean;
  showContactLines: boolean;
  showAccountDetails: boolean;
  showSalesRep: boolean;
  showUsername: boolean;
  showBalanceSummary: boolean;
  showItemCode: boolean;
  showUnit: boolean;
  showDiscount: boolean;
  showSerials: boolean;
  showAmountInWords: boolean;
  customHeaderTags: string;
  customFooterTags: string;
  updatedAt: string;
}

export interface SupportSettings {
  bannerText: string;
  steps: string[];
  remoteButtonText: string;
  teamViewerId: string;
  teamViewerPassword: string;
  website: string;
  email: string;
  phone: string;
  whatsapp: string;
  viber: string;
  chatStatusText: string;
  chatGreeting: string;
  chatAutoReply: string;
}

export type ProfitMarginRounding = 'none' | 'nearest_0_5' | 'nearest_1' | 'nearest_5';

export interface CategoryProfitMarginRule {
  marginPercent: number;
  minMarginPercent?: number;
  rounding?: ProfitMarginRounding;
  enabled: boolean;
}

export type EgyptianActivityType =
  | 'general_trade'
  | 'food_essentials'
  | 'manufacturing'
  | 'contracting'
  | 'services_consulting'
  | 'ecommerce_freelance'
  | 'import_export'
  | 'medical_education';

export type EgyptianLegalEntity = 'individual' | 'corporate';

export type EgyptianTaxRegime = 'standard' | 'law6_2025' | 'law152_2020';

export interface EgyptTaxProfile {
  activityType: EgyptianActivityType;
  legalEntity: EgyptianLegalEntity;
  taxRegime: EgyptianTaxRegime;
  vatRegistered: boolean;
  pricesIncludeVat: boolean;
  taxableSalesPercent: number; // 0..100
  serviceTableTaxMode: boolean; // 10% professional/consulting table tax vs 14% general VAT
  isWithholdingObligated: boolean; // المادة 59 خصم وتحصيل
}

export type AppLogoIconPreset =
  | 'default'
  | 'store'
  | 'warehouse'
  | 'shopping'
  | 'briefcase'
  | 'gem'
  | 'calculator'
  | 'rocket';

export type AppLogoColorKey =
  | 'emerald'
  | 'blue'
  | 'slate'
  | 'rose'
  | 'amber'
  | 'purple'
  | 'teal'
  | 'orange';

export interface AuthorizedDeviceEntry {
  deviceId: string;
  label: string;
  platform: string;
  approvedAt: string;
  lastSeenAt?: string;
  hostHash?: string;
}

export interface AppLicenseConfig {
  enabled: boolean;
  expiresAt: string | null;
  forceLocked?: boolean;
  lockMessage?: string;
  ownerPhone?: string;
  showRemainingToUsers?: boolean;
  ownerKeyHash: string;
  updatedAt?: string;
  deviceLockEnabled?: boolean;
  hostBindingEnabled?: boolean;
  boundHostHash?: string | null;
  boundHostLabel?: string | null;
  maxDevices?: number;
  authorizedDevices?: AuthorizedDeviceEntry[];
}

export type AppFontFamilyKey =
  | 'cairo'
  | 'tajawal'
  | 'almarai'
  | 'ibm_plex'
  | 'readex'
  | 'changa'
  | 'tahoma';

export interface AppAppearanceSettings {
  appZoomPercent: number;
  fontScalePercent: number;
  fontFamily: AppFontFamilyKey;
  fontBold: boolean;
  fontColor: string;
}

export interface AppSettings {
  appName?: string;
  appSubtitle?: string;
  appShortName?: string;
  showLogoLabel?: boolean;
  appLogoImage?: string;
  appLogoIcon?: AppLogoIconPreset;
  appLogoBgColor?: AppLogoColorKey;
  projectName: string;
  contactLines: [string, string, string];
  priceListNames: [string, string, string];
  showSerialInInvoice: boolean;
  showShipmentInInvoice: boolean;
  autoShowItemDetailsAfterAdd: boolean;
  showChangeCalculatorAfterSale: boolean;
  usePreviousCustomerPrice: boolean;
  showReorderAlertOnLogin?: boolean;
  extraCategoryLabels: [string, string, string]; // التصنيف الثاني، الثالث، الرابع
  salesPrintCopies: number;
  startTheme: 'dark' | 'light' | 'blue' | 'purple';
  appearance?: AppAppearanceSettings;
  barcodeDesign?: BarcodeDesignSettings;
  selectedPrintTemplates?: Partial<Record<PrintDocType, string>>;
  customPrintTemplates?: CustomPrintTemplate[];
  defaultPrinterName?: string;
  supportInfo?: SupportSettings;
  initialSharePrice?: number;
  partnerValuationAdjustment?: number;
  partnerInventoryValuationBasis?: 'avg_cost' | 'last_cost' | 'sale_price';
  autoApplyCategoryMargin?: boolean;
  categoryProfitMargins?: Record<string, CategoryProfitMarginRule>;
  defaultProfitMargin?: CategoryProfitMarginRule;
  taxProfile?: EgyptTaxProfile;
  appLicense?: AppLicenseConfig;
}

export interface ItemUnit {
  id: string;
  name: string;
  ratioToBase: number;
  salePrice: number;
}

export interface Item {
  id: string;
  codeNumber: number; // رقم صنف (17, 66, 300...)
  name: string;
  salePrice: number;
  salePrice2?: number;
  salePrice3?: number;
  discountPercent: number;
  minPrice: number;
  category: string;
  brand?: string;
  manufacturer?: string;
  extraCat4?: string;
  locationColumn?: string; // موقع الصنف: العمود
  locationShelf?: string; // موقع الصنف: الرف
  barcode: string;
  itemCode1: string;
  itemCode2: string;
  minQuantity: number;
  showInTouchMenu: boolean;
  isService: boolean;
  isUnused: boolean;
  baseUnit: string;
  units: ItemUnit[];
  stockByWarehouse: Record<string, number>; // warehouseId -> qty in base units
  reservedByWarehouse: Record<string, number>;
  avgPurchasePrice: number;
  lastPurchasePrice: number;
  purchaseHistory: Array<{
    date: string;
    supplierName: string;
    unit: string;
    price: number;
  }>;
  serialNumbers: string[];
}

export interface Account {
  id: string;
  accountNumber: number;
  name: string;
  type: AccountType;
  code: string;
  category: string;
  mobile: string;
  email: string;
  address: string;
  address2?: string;
  notes: string;
  openingCredit: number; // له / دائن
  openingDebit: number; // عليه / مدين
  balanceDate: string;
  credit: number; // current له / دائن
  debit: number; // current عليه / مدين
  needsReview: boolean;
  reviewDate?: string;
}

export interface InvoiceLine {
  id: string;
  itemId: string;
  itemCodeNumber: number;
  itemName: string;
  unitName: string;
  unitRatio: number;
  availableQty: number;
  quantity: number;
  deliveredQty?: number;
  price: number;
  costAtSale: number;
  discountPercent: number;
  discountAmount: number;
  expiryDate?: string;
  taxPercent?: number;
  taxAmount?: number;
  specs?: string;
  total: number;
  serials: string[];
  shipmentCode: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: number;
  type: InvoiceType;
  date: string; // YYYY-MM-DD
  createdAt: string;
  accountId: string | null;
  accountName: string;
  paymentMethod: PaymentMethod;
  warehouseId: string;
  warehouseName: string;
  toWarehouseId?: string;
  toWarehouseName?: string;
  safeId: string;
  safeName: string;
  priceListIndex: 0 | 1 | 2;
  salesRepId: string | null;
  salesRepName: string;
  reference: string;
  notes: string;
  lines: InvoiceLine[];
  subtotal: number;
  discountAmount: number;
  discountPercent: number;
  netTotal: number;
  paidAmount: number;
  tenderedAmount?: number;
  changeAmount?: number;
  previousBalance: number;
  currentBalance: number;
  safeCommission?: number;
  validUntil?: string;
  dueDate?: string;
  username: string;
}

export interface TreasuryTransaction {
  id: string;
  movementNumber: number;
  type: 'receipt' | 'payment' | 'transfer'; // قبض | صرف | تحويل
  amount: number;
  accountId: string | null;
  accountName: string;
  category: string; // بند الإيراد أو بند المصروف
  notes: string;
  safeId: string;
  safeName: string;
  toSafeId?: string;
  toSafeName?: string;
  safeCommission?: number;
  reference: string;
  date: string;
  time: string;
  createdAt?: string;
  username: string;
}

export interface StockOperation {
  id: string;
  operationNumber: number;
  type: 'transfer' | 'count' | 'adjust'; // تحويل لمخزن | جرد مخزن | تسوية مخزن
  date: string;
  fromWarehouseId: string;
  fromWarehouseName: string;
  toWarehouseId?: string;
  toWarehouseName?: string;
  notes: string;
  username: string;
  lines: Array<{
    itemId: string;
    itemName: string;
    systemQty: number;
    actualOrChangeQty: number;
    diffQty: number;
  }>;
}

export interface InstallmentEntry {
  id: string;
  number: number;
  dueDate: string;
  amount: number;
  paidAmount: number;
  status: 'pending' | 'partial' | 'paid';
  paidDate?: string;
}

export interface InstallmentContract {
  id: string;
  contractNumber: number;
  accountId: string;
  accountName: string;
  invoiceNumber?: number;
  totalAmount: number;
  downPayment: number;
  remainingPrincipal: number;
  monthsCount: number;
  startDate: string;
  notes: string;
  installments: InstallmentEntry[];
}

export interface Partner {
  id: string;
  codeNumber: number;
  name: string;
  phone: string;
  email?: string;
  notes: string;
  joinDate: string; // YYYY-MM-DD
  exitDate?: string; // YYYY-MM-DD
  isActive: boolean;
}

export type PartnerTransactionType =
  | 'capital_deposit'
  | 'capital_withdrawal'
  | 'profit_withdrawal';

export interface PartnerTransaction {
  id: string;
  transactionNumber: number;
  partnerId: string;
  partnerName: string;
  type: PartnerTransactionType;
  date: string; // YYYY-MM-DD
  amount: number;
  equityBeforeTx: number;
  totalSharesBeforeTx: number;
  sharePriceAtTx: number;
  sharesDelta: number;
  safeId?: string;
  safeName?: string;
  treasuryTxId?: string;
  batchId?: string;
  batchTitle?: string;
  expectedSharePercent?: number;
  expectedAmount?: number;
  notes: string;
  username: string;
  createdAt: string;
}

export interface SahlDatabase {
  settings: AppSettings;
  warehouses: Warehouse[];
  safes: Safe[];
  users: UserAccount[];
  items: Item[];
  accounts: Account[];
  invoices: Invoice[];
  treasuryTransactions: TreasuryTransaction[];
  stockOperations: StockOperation[];
  installments: InstallmentContract[];
  partners?: Partner[];
  partnerTransactions?: PartnerTransaction[];
  expenseCategories: string[];
  revenueCategories: string[];
  itemCategories: string[];
}

export type TabScreenType =
  | 'start'
  | 'invoice'
  | 'items'
  | 'accounts'
  | 'account_statement'
  | 'treasury_voucher'
  | 'treasury_ledger'
  | 'treasury_analysis'
  | 'invoices_list'
  | 'stock_operation'
  | 'installments'
  | 'partners'
  | 'partner_distributions'
  | 'reports'
  | 'settings'
  | 'support'
  | 'barcode_print'
  | 'barcode_designer'
  | 'bulk_prices'
  | 'serial_search'
  | 'print_templates';

export interface WorkspaceTab {
  id: string;
  title: string;
  screen: TabScreenType;
  closable: boolean;
  payload?: {
    invoiceType?: InvoiceType;
    invoiceId?: string;
    prefillInvoice?: Partial<Invoice>;
    initialSerialQuery?: string;
    voucherType?: 'receipt' | 'payment';
    voucherId?: string;
    prefillAccountId?: string;
    prefillAmount?: number;
    accountId?: string;
    statementWithItems?: boolean;
    analysisMode?: 'expenses' | 'receipts';
    invoicesListFilter?: {
      docFilter?: string;
      category?: string;
      accountId?: string;
      fromDate?: string;
      toDate?: string;
    };
    stockOpType?: 'transfer' | 'count' | 'adjust';
    reportType?:
      | 'hub'
      | 'owner_dashboard'
      | 'daily'
      | 'period_detailed'
      | 'sales_analysis'
      | 'purchase_analysis'
      | 'stock_value'
      | 'inventory_count'
      | 'item_movement'
      | 'in_out'
      | 'items_period_summary'
      | 'partners_report'
      | 'partners_investment_status'
      | 'egypt_taxes'
      | 'credit_due_report';
    itemId?: string;
    partnerId?: string;
    barcodeItems?: Array<{ itemId: string; quantity: number }>;
    bulkPriceItemIds?: string[];
    openNewToken?: number;
    openImportToken?: number;
    onlyLowStockToken?: number;
  };
}
