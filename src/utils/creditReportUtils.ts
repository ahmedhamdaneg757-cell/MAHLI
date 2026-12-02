import type {
  Account,
  AccountType,
  InstallmentContract,
  Invoice,
  InvoiceType,
  SahlDatabase,
} from '../types/sahl';
import { getInvoiceTypeLabel } from './formatters';

export type CreditDirection = 'receivable' | 'payable';
export type DueStatus = 'overdue' | 'due_today' | 'due_soon' | 'upcoming' | 'no_due_date';
export type ObligationSource = 'invoice' | 'installment' | 'opening' | 'adjustment';

export interface DueObligationItem {
  id: string;
  accountId: string;
  accountName: string;
  accountNumber: number;
  accountType: AccountType;
  accountMobile: string;
  direction: CreditDirection;
  source: ObligationSource;
  sourceLabel: string;
  documentDate: string;
  dueDate?: string;
  originalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  dueStatus: DueStatus;
  daysDiff: number | null;
  overdueDays: number;
  notes: string;
  salesRepName?: string;
  invoiceId?: string;
  invoiceType?: InvoiceType;
  invoiceNumber?: number;
  contractId?: string;
  contractNumber?: number;
  entryId?: string;
}

export interface CreditAccountSummary {
  account: Account;
  direction: CreditDirection | 'balanced';
  regularReceivable: number;
  installmentsRemaining: number;
  totalReceivable: number;
  regularPayable: number;
  netBalance: number;
  overdueAmount: number;
  overdueCount: number;
  dueTodayAmount: number;
  dueSoonAmount: number;
  upcomingAmount: number;
  noDueDateAmount: number;
  nextDueDate?: string;
  oldestOverdueDays: number;
  openInvoicesCount: number;
  openInstallmentsCount: number;
  totalCreditSales: number;
  totalCreditPurchases: number;
  totalCollected: number;
  totalPaidOut: number;
  lastCreditDate?: string;
  lastPaymentDate?: string;
  obligations: DueObligationItem[];
}

export interface AgingBucketSummary {
  key:
    | 'overdue_90_plus'
    | 'overdue_61_90'
    | 'overdue_31_60'
    | 'overdue_1_30'
    | 'due_today'
    | 'upcoming_1_7'
    | 'upcoming_8_30'
    | 'upcoming_31_plus'
    | 'no_due_date';
  label: string;
  receivableCount: number;
  receivableAmount: number;
  payableCount: number;
  payableAmount: number;
}

export interface CreditMovementRow {
  id: string;
  date: string;
  sortKey: string;
  accountId: string;
  accountName: string;
  accountType: AccountType;
  kind:
    | 'credit_sale'
    | 'partial_sale'
    | 'credit_purchase'
    | 'credit_sale_return'
    | 'credit_purchase_return'
    | 'receipt'
    | 'payment'
    | 'installment_contract'
    | 'installment_payment';
  kindLabel: string;
  direction: CreditDirection;
  reference: string;
  debitImpact: number;
  creditImpact: number;
  dueDate?: string;
  safeOrWarehouse: string;
  notes: string;
  invoiceId?: string;
  invoiceType?: InvoiceType;
  voucherId?: string;
  voucherType?: 'receipt' | 'payment';
}

export interface CreditReportResult {
  asOfDate: string;
  dueSoonDays: number;
  accounts: CreditAccountSummary[];
  obligations: DueObligationItem[];
  agingBuckets: AgingBucketSummary[];
  movements: CreditMovementRow[];
  totals: {
    accountsWithReceivable: number;
    accountsWithPayable: number;
    totalRegularReceivable: number;
    totalInstallmentsRemaining: number;
    totalReceivable: number;
    totalPayable: number;
    netCreditPosition: number;
    overdueReceivable: number;
    overduePayable: number;
    dueTodayReceivable: number;
    dueSoonReceivable: number;
    noDueDateReceivable: number;
  };
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function parseIsoDayMs(iso?: string): number | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso.trim())) return null;
  const [y, m, d] = iso.trim().split('-').map(Number);
  if (!y || !m || !d) return null;
  return Date.UTC(y, m - 1, d);
}

export function classifyDueStatus(
  dueDate: string | undefined,
  asOfDate: string,
  dueSoonDays = 7
): { dueStatus: DueStatus; daysDiff: number | null; overdueDays: number } {
  const dueMs = parseIsoDayMs(dueDate);
  const asOfMs = parseIsoDayMs(asOfDate);
  if (dueMs === null || asOfMs === null) {
    return { dueStatus: 'no_due_date', daysDiff: null, overdueDays: 0 };
  }
  const daysDiff = Math.round((dueMs - asOfMs) / 86_400_000);
  if (daysDiff < 0) {
    return { dueStatus: 'overdue', daysDiff, overdueDays: Math.abs(daysDiff) };
  }
  if (daysDiff === 0) {
    return { dueStatus: 'due_today', daysDiff: 0, overdueDays: 0 };
  }
  if (daysDiff <= dueSoonDays) {
    return { dueStatus: 'due_soon', daysDiff, overdueDays: 0 };
  }
  return { dueStatus: 'upcoming', daysDiff, overdueDays: 0 };
}

export function getDueStatusLabel(status: DueStatus, daysDiff: number | null): string {
  switch (status) {
    case 'overdue':
      return daysDiff !== null ? `متأخر (${Math.abs(daysDiff)} يوم)` : 'متأخر';
    case 'due_today':
      return 'يستحق اليوم';
    case 'due_soon':
      return daysDiff !== null ? `خلال ${daysDiff} يوم` : 'قريب الاستحقاق';
    case 'upcoming':
      return daysDiff !== null ? `بعد ${daysDiff} يوم` : 'قادم';
    case 'no_due_date':
      return 'بدون موعد محدد';
  }
}

interface RawChargeDoc {
  id: string;
  source: ObligationSource;
  sourceLabel: string;
  documentDate: string;
  sortKey: string;
  dueDate?: string;
  amount: number;
  notes: string;
  salesRepName?: string;
  invoiceId?: string;
  invoiceType?: InvoiceType;
  invoiceNumber?: number;
}

function allocateFifoCharges(
  charges: RawChargeDoc[],
  openRegularBalance: number,
  account: Account,
  direction: CreditDirection,
  asOfDate: string,
  dueSoonDays: number
): DueObligationItem[] {
  if (openRegularBalance <= 0.005) return [];

  const sorted = [...charges].sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  const totalCharges = round2(sorted.reduce((s, c) => s + c.amount, 0));
  let settledRemaining = Math.max(0, round2(totalCharges - openRegularBalance));

  const obligations: DueObligationItem[] = [];
  let allocatedOpen = 0;

  for (const ch of sorted) {
    if (ch.amount <= 0.005) continue;
    const paidOnThis = Math.min(ch.amount, settledRemaining);
    settledRemaining = round2(settledRemaining - paidOnThis);
    const remaining = round2(ch.amount - paidOnThis);

    if (remaining > 0.005) {
      allocatedOpen = round2(allocatedOpen + remaining);
      const cls = classifyDueStatus(ch.dueDate, asOfDate, dueSoonDays);
      obligations.push({
        id: ch.id,
        accountId: account.id,
        accountName: account.name,
        accountNumber: account.accountNumber,
        accountType: account.type,
        accountMobile: account.mobile || '',
        direction,
        source: ch.source,
        sourceLabel: ch.sourceLabel,
        documentDate: ch.documentDate,
        dueDate: ch.dueDate,
        originalAmount: round2(ch.amount),
        paidAmount: round2(paidOnThis),
        remainingAmount: remaining,
        dueStatus: cls.dueStatus,
        daysDiff: cls.daysDiff,
        overdueDays: cls.overdueDays,
        notes: ch.notes,
        salesRepName: ch.salesRepName,
        invoiceId: ch.invoiceId,
        invoiceType: ch.invoiceType,
        invoiceNumber: ch.invoiceNumber,
      });
    }
  }

  const unallocatedResidual = round2(openRegularBalance - allocatedOpen);
  if (unallocatedResidual > 0.005) {
    const cls = classifyDueStatus(undefined, asOfDate, dueSoonDays);
    obligations.push({
      id: `adj-${direction}-${account.id}`,
      accountId: account.id,
      accountName: account.name,
      accountNumber: account.accountNumber,
      accountType: account.type,
      accountMobile: account.mobile || '',
      direction,
      source: 'adjustment',
      sourceLabel: direction === 'receivable' ? 'رصيد آجل / تسويات أخرى' : 'مستحقات / تسويات أخرى',
      documentDate: account.balanceDate || asOfDate,
      dueDate: undefined,
      originalAmount: unallocatedResidual,
      paidAmount: 0,
      remainingAmount: unallocatedResidual,
      dueStatus: cls.dueStatus,
      daysDiff: cls.daysDiff,
      overdueDays: cls.overdueDays,
      notes: account.notes || 'فرق رصيد حساب حالي غير مرتبط بفاتورة محددة',
    });
  }

  return obligations;
}

function getUnpaidInvoiceCharge(inv: Invoice): {
  direction: CreditDirection | null;
  chargeAmount: number;
  isPartialSale: boolean;
} {
  if (inv.type === 'quote' || inv.type === 'transfer' || inv.type === 'stock_count') {
    return { direction: null, chargeAmount: 0, isPartialSale: false };
  }
  if (inv.paymentMethod === 'credit') {
    if (inv.type === 'sale' || inv.type === 'purchase_return') {
      return { direction: 'receivable', chargeAmount: round2(inv.netTotal), isPartialSale: false };
    }
    if (inv.type === 'purchase' || inv.type === 'sale_return') {
      return { direction: 'payable', chargeAmount: round2(inv.netTotal), isPartialSale: false };
    }
  }
  if (
    inv.paymentMethod === 'cash' &&
    inv.type === 'sale' &&
    inv.accountId &&
    inv.tenderedAmount !== undefined &&
    inv.tenderedAmount < inv.netTotal - 0.005
  ) {
    const paid = Math.max(0, inv.tenderedAmount);
    const unpaid = round2(inv.netTotal - paid);
    if (unpaid > 0.005) {
      return { direction: 'receivable', chargeAmount: unpaid, isPartialSale: true };
    }
  }
  return { direction: null, chargeAmount: 0, isPartialSale: false };
}

export function computeCreditReport(
  db: SahlDatabase,
  options?: { asOfDate?: string; dueSoonDays?: number }
): CreditReportResult {
  const asOfDate = options?.asOfDate || new Date().toISOString().slice(0, 10);
  const dueSoonDays = options?.dueSoonDays ?? 7;

  const accountsMap = new Map(db.accounts.map((a) => [a.id, a]));
  const invoicesByAcc = new Map<string, Invoice[]>();
  for (const inv of db.invoices) {
    if (!inv.accountId) continue;
    const list = invoicesByAcc.get(inv.accountId) || [];
    list.push(inv);
    invoicesByAcc.set(inv.accountId, list);
  }

  const contractsByAcc = new Map<string, InstallmentContract[]>();
  for (const contract of db.installments || []) {
    const list = contractsByAcc.get(contract.accountId) || [];
    list.push(contract);
    contractsByAcc.set(contract.accountId, list);
  }

  const treasuryByAcc = new Map<string, typeof db.treasuryTransactions>();
  for (const tx of db.treasuryTransactions) {
    if (!tx.accountId) continue;
    const list = treasuryByAcc.get(tx.accountId) || [];
    list.push(tx);
    treasuryByAcc.set(tx.accountId, list);
  }

  const accountSummaries: CreditAccountSummary[] = [];
  const allObligations: DueObligationItem[] = [];

  for (const account of db.accounts) {
    const accInvoices = invoicesByAcc.get(account.id) || [];
    const accContracts = contractsByAcc.get(account.id) || [];
    const accTx = treasuryByAcc.get(account.id) || [];

    const netRegular = round2((account.debit || 0) - (account.credit || 0));
    const regularReceivable = netRegular > 0.005 ? netRegular : 0;
    const regularPayable = netRegular < -0.005 ? Math.abs(netRegular) : 0;

    // Build charge documents for FIFO attribution
    const receivableCharges: RawChargeDoc[] = [];
    const payableCharges: RawChargeDoc[] = [];

    if ((account.openingDebit || 0) > 0.005) {
      receivableCharges.push({
        id: `open-deb-${account.id}`,
        source: 'opening',
        sourceLabel: 'رصيد افتتاحي (عليه)',
        documentDate: account.balanceDate || asOfDate,
        sortKey: `0000-${account.balanceDate || '0000-00-00'}-open`,
        dueDate: undefined,
        amount: round2(account.openingDebit),
        notes: account.notes || 'رصيد أول المدة',
      });
    }

    if ((account.openingCredit || 0) > 0.005) {
      payableCharges.push({
        id: `open-crd-${account.id}`,
        source: 'opening',
        sourceLabel: 'رصيد افتتاحي (له)',
        documentDate: account.balanceDate || asOfDate,
        sortKey: `0000-${account.balanceDate || '0000-00-00'}-open`,
        dueDate: undefined,
        amount: round2(account.openingCredit),
        notes: account.notes || 'رصيد أول المدة',
      });
    }

    let totalCreditSales = 0;
    let totalCreditPurchases = 0;
    let lastCreditDate: string | undefined;

    for (const inv of accInvoices) {
      const { direction, chargeAmount, isPartialSale } = getUnpaidInvoiceCharge(inv);
      if (!direction || chargeAmount <= 0.005) continue;

      if (!lastCreditDate || inv.date > lastCreditDate) {
        lastCreditDate = inv.date;
      }

      if (inv.type === 'sale') totalCreditSales = round2(totalCreditSales + chargeAmount);
      if (inv.type === 'purchase') totalCreditPurchases = round2(totalCreditPurchases + chargeAmount);

      const doc: RawChargeDoc = {
        id: `inv-ob-${inv.id}`,
        source: 'invoice',
        sourceLabel: isPartialSale
          ? `متبقي بيع نقدي #${inv.invoiceNumber}`
          : `فاتورة ${getInvoiceTypeLabel(inv.type)} #${inv.invoiceNumber}`,
        documentDate: inv.date,
        sortKey: `${inv.date}-${inv.createdAt || ''}-${String(inv.invoiceNumber).padStart(7, '0')}`,
        dueDate: inv.dueDate || undefined,
        amount: chargeAmount,
        notes: inv.notes || '',
        salesRepName: inv.salesRepName || undefined,
        invoiceId: inv.id,
        invoiceType: inv.type,
        invoiceNumber: inv.invoiceNumber,
      };

      if (direction === 'receivable') receivableCharges.push(doc);
      else payableCharges.push(doc);
    }

    const regularRecObligations = allocateFifoCharges(
      receivableCharges,
      regularReceivable,
      account,
      'receivable',
      asOfDate,
      dueSoonDays
    );

    const regularPayObligations = allocateFifoCharges(
      payableCharges,
      regularPayable,
      account,
      'payable',
      asOfDate,
      dueSoonDays
    );

    // Installment obligations (tracked separately in sahlEngine; never added to account.debit)
    const installmentObligations: DueObligationItem[] = [];
    let installmentsRemaining = 0;

    for (const contract of accContracts) {
      for (const entry of contract.installments) {
        const rem = round2(entry.amount - entry.paidAmount);
        if (entry.status === 'paid' || rem <= 0.005) continue;
        installmentsRemaining = round2(installmentsRemaining + rem);
        const cls = classifyDueStatus(entry.dueDate, asOfDate, dueSoonDays);
        installmentObligations.push({
          id: `inst-ob-${contract.id}-${entry.id}`,
          accountId: account.id,
          accountName: account.name,
          accountNumber: account.accountNumber,
          accountType: account.type,
          accountMobile: account.mobile || '',
          direction: 'receivable',
          source: 'installment',
          sourceLabel: `قسط ${entry.number}/${contract.monthsCount} (عقد #${contract.contractNumber})`,
          documentDate: contract.startDate,
          dueDate: entry.dueDate,
          originalAmount: round2(entry.amount),
          paidAmount: round2(entry.paidAmount),
          remainingAmount: rem,
          dueStatus: cls.dueStatus,
          daysDiff: cls.daysDiff,
          overdueDays: cls.overdueDays,
          notes: contract.notes || '',
          contractId: contract.id,
          contractNumber: contract.contractNumber,
          entryId: entry.id,
        });
      }
    }

    let totalCollected = 0;
    let totalPaidOut = 0;
    let lastPaymentDate: string | undefined;
    for (const tx of accTx) {
      if (tx.type === 'receipt') {
        totalCollected = round2(totalCollected + tx.amount);
        if (!lastPaymentDate || tx.date > lastPaymentDate) lastPaymentDate = tx.date;
      } else if (tx.type === 'payment') {
        totalPaidOut = round2(totalPaidOut + tx.amount);
        if (!lastPaymentDate || tx.date > lastPaymentDate) lastPaymentDate = tx.date;
      }
    }

    const obligations = [
      ...regularRecObligations,
      ...installmentObligations,
      ...regularPayObligations,
    ];

    allObligations.push(...obligations);

    const totalReceivable = round2(regularReceivable + installmentsRemaining);
    const netBalance = round2(totalReceivable - regularPayable);

    let overdueAmount = 0;
    let overdueCount = 0;
    let dueTodayAmount = 0;
    let dueSoonAmount = 0;
    let upcomingAmount = 0;
    let noDueDateAmount = 0;
    let oldestOverdueDays = 0;
    let nextDueDate: string | undefined;

    for (const ob of obligations) {
      if (ob.dueStatus === 'overdue') {
        overdueAmount = round2(overdueAmount + ob.remainingAmount);
        overdueCount += 1;
        oldestOverdueDays = Math.max(oldestOverdueDays, ob.overdueDays);
      } else if (ob.dueStatus === 'due_today') {
        dueTodayAmount = round2(dueTodayAmount + ob.remainingAmount);
      } else if (ob.dueStatus === 'due_soon') {
        dueSoonAmount = round2(dueSoonAmount + ob.remainingAmount);
      } else if (ob.dueStatus === 'upcoming') {
        upcomingAmount = round2(upcomingAmount + ob.remainingAmount);
      } else {
        noDueDateAmount = round2(noDueDateAmount + ob.remainingAmount);
      }

      if (ob.dueDate && (!nextDueDate || ob.dueDate < nextDueDate)) {
        nextDueDate = ob.dueDate;
      }
    }

    const hasActivity =
      totalReceivable > 0.005 ||
      regularPayable > 0.005 ||
      totalCreditSales > 0.005 ||
      totalCreditPurchases > 0.005 ||
      accContracts.length > 0 ||
      accTx.length > 0;

    if (!hasActivity && account.type === 'مندوب بيع') {
      continue;
    }

    accountSummaries.push({
      account,
      direction:
        netBalance > 0.005
          ? 'receivable'
          : netBalance < -0.005
            ? 'payable'
            : 'balanced',
      regularReceivable,
      installmentsRemaining,
      totalReceivable,
      regularPayable,
      netBalance,
      overdueAmount,
      overdueCount,
      dueTodayAmount,
      dueSoonAmount,
      upcomingAmount,
      noDueDateAmount,
      nextDueDate,
      oldestOverdueDays,
      openInvoicesCount: obligations.filter((o) => o.source === 'invoice').length,
      openInstallmentsCount: installmentObligations.length,
      totalCreditSales,
      totalCreditPurchases,
      totalCollected,
      totalPaidOut,
      lastCreditDate,
      lastPaymentDate,
      obligations,
    });
  }

  // Sort obligations by urgency: overdue (most overdue first) -> due today -> soon -> upcoming -> no due date
  const statusRank: Record<DueStatus, number> = {
    overdue: 0,
    due_today: 1,
    due_soon: 2,
    upcoming: 3,
    no_due_date: 4,
  };
  allObligations.sort((a, b) => {
    const rDiff = statusRank[a.dueStatus] - statusRank[b.dueStatus];
    if (rDiff !== 0) return rDiff;
    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return b.remainingAmount - a.remainingAmount;
  });

  // Sort accounts: highest overdue first, then total exposure
  accountSummaries.sort((a, b) => {
    if (b.overdueAmount !== a.overdueAmount) return b.overdueAmount - a.overdueAmount;
    const absA = Math.max(a.totalReceivable, a.regularPayable);
    const absB = Math.max(b.totalReceivable, b.regularPayable);
    return absB - absA;
  });

  // Build Aging Buckets
  const agingBuckets: AgingBucketSummary[] = [
    { key: 'overdue_90_plus', label: 'متأخر أكثر من 90 يوم', receivableCount: 0, receivableAmount: 0, payableCount: 0, payableAmount: 0 },
    { key: 'overdue_61_90', label: 'متأخر 61 – 90 يوم', receivableCount: 0, receivableAmount: 0, payableCount: 0, payableAmount: 0 },
    { key: 'overdue_31_60', label: 'متأخر 31 – 60 يوم', receivableCount: 0, receivableAmount: 0, payableCount: 0, payableAmount: 0 },
    { key: 'overdue_1_30', label: 'متأخر 1 – 30 يوم', receivableCount: 0, receivableAmount: 0, payableCount: 0, payableAmount: 0 },
    { key: 'due_today', label: 'يستحق اليوم', receivableCount: 0, receivableAmount: 0, payableCount: 0, payableAmount: 0 },
    { key: 'upcoming_1_7', label: 'يستحق خلال 1 – 7 أيام', receivableCount: 0, receivableAmount: 0, payableCount: 0, payableAmount: 0 },
    { key: 'upcoming_8_30', label: 'يستحق خلال 8 – 30 يوم', receivableCount: 0, receivableAmount: 0, payableCount: 0, payableAmount: 0 },
    { key: 'upcoming_31_plus', label: 'يستحق بعد أكثر من 30 يوم', receivableCount: 0, receivableAmount: 0, payableCount: 0, payableAmount: 0 },
    { key: 'no_due_date', label: 'بدون موعد استحقاق محدد', receivableCount: 0, receivableAmount: 0, payableCount: 0, payableAmount: 0 },
  ];
  const bucketMap = new Map(agingBuckets.map((b) => [b.key, b]));

  for (const ob of allObligations) {
    let bucketKey: AgingBucketSummary['key'] = 'no_due_date';
    if (ob.daysDiff === null) {
      bucketKey = 'no_due_date';
    } else if (ob.daysDiff < -90) {
      bucketKey = 'overdue_90_plus';
    } else if (ob.daysDiff <= -61) {
      bucketKey = 'overdue_61_90';
    } else if (ob.daysDiff <= -31) {
      bucketKey = 'overdue_31_60';
    } else if (ob.daysDiff < 0) {
      bucketKey = 'overdue_1_30';
    } else if (ob.daysDiff === 0) {
      bucketKey = 'due_today';
    } else if (ob.daysDiff <= 7) {
      bucketKey = 'upcoming_1_7';
    } else if (ob.daysDiff <= 30) {
      bucketKey = 'upcoming_8_30';
    } else {
      bucketKey = 'upcoming_31_plus';
    }
    const bucket = bucketMap.get(bucketKey)!;
    if (ob.direction === 'receivable') {
      bucket.receivableCount += 1;
      bucket.receivableAmount = round2(bucket.receivableAmount + ob.remainingAmount);
    } else {
      bucket.payableCount += 1;
      bucket.payableAmount = round2(bucket.payableAmount + ob.remainingAmount);
    }
  }

  // Build chronological register of credit movements & settlements
  const movements: CreditMovementRow[] = [];

  for (const inv of db.invoices) {
    if (!inv.accountId) continue;
    const { direction, chargeAmount, isPartialSale } = getUnpaidInvoiceCharge(inv);
    if (!direction || chargeAmount <= 0.005) continue;
    const acc = accountsMap.get(inv.accountId);
    const kind: CreditMovementRow['kind'] = isPartialSale
      ? 'partial_sale'
      : inv.type === 'sale'
        ? 'credit_sale'
        : inv.type === 'purchase'
          ? 'credit_purchase'
          : inv.type === 'sale_return'
            ? 'credit_sale_return'
            : 'credit_purchase_return';

    movements.push({
      id: `mv-inv-${inv.id}`,
      date: inv.date,
      sortKey: `${inv.date}-${inv.createdAt || ''}-inv-${String(inv.invoiceNumber).padStart(7, '0')}`,
      accountId: inv.accountId,
      accountName: inv.accountName || acc?.name || '',
      accountType: acc?.type || 'عميل',
      kind,
      kindLabel: isPartialSale ? 'بيع نقدي (متبقي آجل)' : `${getInvoiceTypeLabel(inv.type)} آجل`,
      direction,
      reference: `#${inv.invoiceNumber}`,
      debitImpact: direction === 'receivable' ? chargeAmount : 0,
      creditImpact: direction === 'payable' ? chargeAmount : 0,
      dueDate: inv.dueDate || undefined,
      safeOrWarehouse: inv.warehouseName,
      notes: inv.notes || '',
      invoiceId: inv.id,
      invoiceType: inv.type,
    });
  }

  for (const tx of db.treasuryTransactions) {
    if (!tx.accountId) continue;
    const acc = accountsMap.get(tx.accountId);
    const isInstallmentPay =
      tx.category === 'سداد أقساط' || (tx.reference || '').startsWith('INST-');
    const kind: CreditMovementRow['kind'] = isInstallmentPay
      ? 'installment_payment'
      : tx.type === 'receipt'
        ? 'receipt'
        : 'payment';
    const isSupplier = acc?.type === 'مورد';

    movements.push({
      id: `mv-tr-${tx.id}`,
      date: tx.date,
      sortKey: `${tx.date}-${tx.createdAt || ''}-tr-${String(tx.movementNumber).padStart(7, '0')}`,
      accountId: tx.accountId,
      accountName: tx.accountName || acc?.name || '',
      accountType: acc?.type || 'عميل',
      kind,
      kindLabel: isInstallmentPay
        ? 'تحصيل قسط'
        : tx.type === 'receipt'
          ? 'سند قبض / تحصيل'
          : 'سند صرف / سداد',
      direction: isSupplier ? 'payable' : 'receivable',
      reference: tx.reference || `#${tx.movementNumber}`,
      debitImpact: tx.type === 'payment' ? round2(tx.amount) : 0,
      creditImpact: tx.type === 'receipt' ? round2(tx.amount) : 0,
      safeOrWarehouse: tx.safeName,
      notes: tx.notes || tx.category || '',
      voucherId: tx.id,
      voucherType: tx.type === 'receipt' ? 'receipt' : 'payment',
    });
  }

  for (const c of db.installments || []) {
    const acc = accountsMap.get(c.accountId);
    const financed = round2(c.totalAmount - c.downPayment);
    if (financed <= 0.005) continue;
    movements.push({
      id: `mv-inst-${c.id}`,
      date: c.startDate,
      sortKey: `${c.startDate}-inst-${String(c.contractNumber).padStart(7, '0')}`,
      accountId: c.accountId,
      accountName: c.accountName || acc?.name || '',
      accountType: acc?.type || 'عميل',
      kind: 'installment_contract',
      kindLabel: `عقد تقسيط (${c.monthsCount} أقساط)`,
      direction: 'receivable',
      reference: `عقد #${c.contractNumber}`,
      debitImpact: financed,
      creditImpact: 0,
      dueDate: c.installments.find((e) => e.status !== 'paid')?.dueDate,
      safeOrWarehouse: 'نظام التقسيط',
      notes: c.notes || '',
    });
  }

  movements.sort((a, b) => b.sortKey.localeCompare(a.sortKey));

  const totalRegularReceivable = round2(accountSummaries.reduce((s, a) => s + a.regularReceivable, 0));
  const totalInstallmentsRemaining = round2(
    accountSummaries.reduce((s, a) => s + a.installmentsRemaining, 0)
  );
  const totalReceivable = round2(totalRegularReceivable + totalInstallmentsRemaining);
  const totalPayable = round2(accountSummaries.reduce((s, a) => s + a.regularPayable, 0));

  return {
    asOfDate,
    dueSoonDays,
    accounts: accountSummaries,
    obligations: allObligations,
    agingBuckets,
    movements,
    totals: {
      accountsWithReceivable: accountSummaries.filter((a) => a.totalReceivable > 0.005).length,
      accountsWithPayable: accountSummaries.filter((a) => a.regularPayable > 0.005).length,
      totalRegularReceivable,
      totalInstallmentsRemaining,
      totalReceivable,
      totalPayable,
      netCreditPosition: round2(totalReceivable - totalPayable),
      overdueReceivable: round2(
        allObligations
          .filter((o) => o.direction === 'receivable' && o.dueStatus === 'overdue')
          .reduce((s, o) => s + o.remainingAmount, 0)
      ),
      overduePayable: round2(
        allObligations
          .filter((o) => o.direction === 'payable' && o.dueStatus === 'overdue')
          .reduce((s, o) => s + o.remainingAmount, 0)
      ),
      dueTodayReceivable: round2(
        allObligations
          .filter((o) => o.direction === 'receivable' && o.dueStatus === 'due_today')
          .reduce((s, o) => s + o.remainingAmount, 0)
      ),
      dueSoonReceivable: round2(
        allObligations
          .filter((o) => o.direction === 'receivable' && o.dueStatus === 'due_soon')
          .reduce((s, o) => s + o.remainingAmount, 0)
      ),
      noDueDateReceivable: round2(
        allObligations
          .filter((o) => o.direction === 'receivable' && o.dueStatus === 'no_due_date')
          .reduce((s, o) => s + o.remainingAmount, 0)
      ),
    },
  };
}
