import type {
  Invoice,
  Partner,
  PartnerTransaction,
  SahlDatabase,
  TreasuryTransaction,
} from '../types/sahl';

export interface OperationalProfitBreakdown {
  netSales: number;
  salesCost: number;
  grossProfit: number;
  otherRevenues: number;
  expenses: number;
  netProfit: number;
}

export interface AssetValuationSummary {
  inventoryValue: number;
  inventorySaleValue: number;
  inventoryItemsCount: number;
  inventoryTotalUnits: number;
  safesTotal: number;
  receivablesTotal: number;
  receivablesAccountsCount: number;
  installmentsReceivableTotal: number;
  payablesTotal: number;
  payablesAccountsCount: number;
  valuationAdjustment: number;
  inventoryBasis: 'avg_cost' | 'last_cost' | 'sale_price';
  netAssetValuation: number;
}

export interface ValuationBeforeTx {
  netCapitalBefore: number;
  cumulativeProfitBefore: number;
  profitWithdrawnBefore: number;
  equityBefore: number;
  totalSharesBefore: number;
  sharePriceBefore: number;
  assetSharePriceBefore: number;
  initialSharePrice: number;
  assetValuation: AssetValuationSummary;
}

export interface PartnerSnapshotRow {
  partner: Partner;
  firstEntryDate: string;
  investedCapital: number;
  capitalWithdrawn: number;
  netCapital: number;
  shares: number;
  avgEntrySharePrice: number;
  ownershipPercent: number;
  earnedProfitToDate: number;
  profitWithdrawnToDate: number;
  availableProfit: number;
  currentStakeValue: number;
  bookStakeValue: number;
  roiToDatePercent: number;
}

export interface SubPeriodBreakdown {
  fromDate: string;
  toDate: string;
  timeLabel?: string;
  totalShares: number;
  sharePriceStart: number;
  netProfit: number;
  eps: number;
  partnerAllocations: Array<{
    partnerId: string;
    partnerName: string;
    shares: number;
    ownershipPercent: number;
    profitAllocated: number;
  }>;
}

export interface PartnerPeriodReportRow {
  partner: Partner;
  entryDate: string;
  accountedFromDate: string;
  joinedMidPeriod: boolean;
  openingCapital: number;
  addedCapitalInPeriod: number;
  withdrawnCapitalInPeriod: number;
  closingCapital: number;
  openingShares: number;
  addedSharesInPeriod: number;
  withdrawnSharesInPeriod: number;
  closingShares: number;
  avgEntrySharePrice: number;
  ownershipPercent: number;
  periodProfit: number;
  profitSharePercent: number;
  periodRoiPercent: number;
  profitWithdrawnInPeriod: number;
  cumulativeEarnedProfit: number;
  cumulativeProfitWithdrawn: number;
  availableProfitBalance: number;
  currentStakeValue: number;
}

export interface PartnersPeriodReportResult {
  fromDate: string;
  toDate: string;
  method: 'time_weighted' | 'end_of_period';
  profitBreakdown: OperationalProfitBreakdown;
  unallocatedPrePartnerProfit: number;
  allocatedPeriodProfit: number;
  startSharePrice: number;
  endSharePrice: number;
  assetSharePrice: number;
  assetValuation: AssetValuationSummary;
  sharePriceChangePct: number;
  totalOpeningShares: number;
  totalClosingShares: number;
  totalAddedCapital: number;
  totalClosingCapital: number;
  totalProfitWithdrawnInPeriod: number;
  totalAvailableProfit: number;
  totalEquityEnd: number;
  subPeriods: SubPeriodBreakdown[];
  partnerRows: PartnerPeriodReportRow[];
  transactionsInPeriod: PartnerTransaction[];
}

const EXCLUDED_RECEIPT_CATEGORIES = new Set([
  'تحصيل من عميل',
  'دفعة من عميل',
  'سداد عملاء',
  'سداد أقساط',
  'إيداع رأس مال شريك',
  'رأس مال شريك',
  'زيادة رأس مال',
]);

const EXCLUDED_PAYMENT_CATEGORIES = new Set([
  'سداد مورد',
  'دفعة لمورد',
  'توزيع أرباح / مسحوبات شريك',
  'مسحوبات شريك',
  'تخارج شريك',
]);

export function isPartnerTreasuryEntry(category?: string, reference?: string): boolean {
  if (reference && reference.startsWith('PRT-')) return true;
  if (!category) return false;
  return (
    category === 'إيداع رأس مال شريك' ||
    category === 'رأس مال شريك' ||
    category === 'زيادة رأس مال' ||
    category === 'توزيع أرباح / مسحوبات شريك' ||
    category === 'مسحوبات شريك' ||
    category === 'تخارج شريك'
  );
}

export function addUtcDays(isoDate: string, deltaDays: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays));
  return d.toISOString().slice(0, 10);
}

export function sortPartnerTransactions(txs: PartnerTransaction[]): PartnerTransaction[] {
  return [...txs].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.createdAt || '').localeCompare(b.createdAt || '') ||
      (a.transactionNumber || 0) - (b.transactionNumber || 0)
  );
}

function getPartnerTxMoment(tx: PartnerTransaction): string {
  if (tx.createdAt && tx.createdAt.slice(0, 10) === tx.date) {
    return tx.createdAt;
  }
  return `${tx.date}T00:00:00.000Z`;
}

function getInvoiceMoment(inv: Invoice): string {
  if (inv.createdAt && inv.createdAt.slice(0, 10) === inv.date) {
    return inv.createdAt;
  }
  return `${inv.date}T12:00:00.000Z`;
}

function getTreasuryMoment(tr: TreasuryTransaction): string {
  if (tr.createdAt && tr.createdAt.slice(0, 10) === tr.date) {
    return tr.createdAt;
  }
  return `${tr.date}T12:00:00.000Z`;
}

function formatIsoTimeShort(isoMoment: string): string {
  try {
    const d = new Date(isoMoment);
    if (Number.isNaN(d.getTime())) return isoMoment.slice(11, 16);
    return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return isoMoment.slice(11, 16);
  }
}

function computeOperationalProfitBetweenMoments(
  db: SahlDatabase,
  startMoment: string,
  endMoment: string,
  inclusiveEnd: boolean
): OperationalProfitBreakdown {
  if (startMoment > endMoment) {
    return {
      netSales: 0,
      salesCost: 0,
      grossProfit: 0,
      otherRevenues: 0,
      expenses: 0,
      netProfit: 0,
    };
  }

  const inRange = (m: string) =>
    m >= startMoment && (inclusiveEnd ? m <= endMoment : m < endMoment);

  let netSales = 0;
  let salesCost = 0;

  for (const inv of db.invoices) {
    const m = getInvoiceMoment(inv);
    if (!inRange(m)) continue;
    if (inv.type === 'sale') {
      netSales += inv.netTotal;
      for (const l of inv.lines) {
        salesCost += l.costAtSale * l.quantity;
      }
    } else if (inv.type === 'sale_return') {
      netSales -= inv.netTotal;
      for (const l of inv.lines) {
        salesCost -= l.costAtSale * l.quantity;
      }
    }
  }

  const grossProfit = netSales - salesCost;

  let otherRevenues = 0;
  let expenses = 0;

  for (const tr of db.treasuryTransactions) {
    if (isPartnerTreasuryEntry(tr.category, tr.reference)) continue;
    const m = getTreasuryMoment(tr);
    if (!inRange(m)) continue;

    if (tr.type === 'receipt') {
      if (tr.category && !EXCLUDED_RECEIPT_CATEGORIES.has(tr.category)) {
        otherRevenues += tr.amount;
      }
    } else if (tr.type === 'payment') {
      if (tr.category && !EXCLUDED_PAYMENT_CATEGORIES.has(tr.category)) {
        expenses += tr.amount;
      }
    }
  }

  const netProfit = grossProfit + otherRevenues - expenses;

  return {
    netSales: Number(netSales.toFixed(2)),
    salesCost: Number(salesCost.toFixed(2)),
    grossProfit: Number(grossProfit.toFixed(2)),
    otherRevenues: Number(otherRevenues.toFixed(2)),
    expenses: Number(expenses.toFixed(2)),
    netProfit: Number(netProfit.toFixed(2)),
  };
}

export function computeOperationalProfit(
  db: SahlDatabase,
  fromDate: string,
  toDate: string
): OperationalProfitBreakdown {
  if (fromDate > toDate) {
    return {
      netSales: 0,
      salesCost: 0,
      grossProfit: 0,
      otherRevenues: 0,
      expenses: 0,
      netProfit: 0,
    };
  }
  return computeOperationalProfitBetweenMoments(
    db,
    `${fromDate}T00:00:00.000Z`,
    `${toDate}T99:99:99.999Z`,
    true
  );
}

export function computeCurrentAssetValuation(db: SahlDatabase): AssetValuationSummary {
  const inventoryBasis = db.settings.partnerInventoryValuationBasis || 'avg_cost';
  let inventoryValue = 0;
  let inventorySaleValue = 0;
  let inventoryItemsCount = 0;
  let inventoryTotalUnits = 0;

  for (const itm of db.items) {
    if (itm.isService) continue;
    const rawQty = Object.values(itm.stockByWarehouse || {}).reduce((s, q) => s + q, 0);
    const qty = Math.max(0, rawQty);
    if (qty > 0) {
      inventoryItemsCount += 1;
      inventoryTotalUnits += qty;
    }
    const unitVal =
      inventoryBasis === 'sale_price'
        ? itm.salePrice || 0
        : inventoryBasis === 'last_cost'
          ? itm.lastPurchasePrice || itm.avgPurchasePrice || 0
          : itm.avgPurchasePrice || itm.lastPurchasePrice || 0;
    inventoryValue += qty * unitVal;
    inventorySaleValue += qty * (itm.salePrice || 0);
  }

  const safesTotal = db.safes.reduce((s, sf) => s + (sf.balance || 0), 0);

  let receivablesTotal = 0;
  let receivablesAccountsCount = 0;
  let payablesTotal = 0;
  let payablesAccountsCount = 0;
  for (const acc of db.accounts) {
    const netDebit = (acc.debit || 0) - (acc.credit || 0);
    if (netDebit > 0.005) {
      receivablesTotal += netDebit;
      receivablesAccountsCount += 1;
    } else if (netDebit < -0.005) {
      payablesTotal += Math.abs(netDebit);
      payablesAccountsCount += 1;
    }
  }

  const installmentsReceivableTotal = (db.installments || []).reduce(
    (s, c) => s + Math.max(0, c.remainingPrincipal || 0),
    0
  );

  const valuationAdjustment = Number(db.settings.partnerValuationAdjustment) || 0;

  const netAssetValuation =
    inventoryValue +
    safesTotal +
    receivablesTotal +
    installmentsReceivableTotal -
    payablesTotal +
    valuationAdjustment;

  return {
    inventoryValue: Number(inventoryValue.toFixed(2)),
    inventorySaleValue: Number(inventorySaleValue.toFixed(2)),
    inventoryItemsCount,
    inventoryTotalUnits: Number(inventoryTotalUnits.toFixed(2)),
    safesTotal: Number(safesTotal.toFixed(2)),
    receivablesTotal: Number(receivablesTotal.toFixed(2)),
    receivablesAccountsCount,
    installmentsReceivableTotal: Number(installmentsReceivableTotal.toFixed(2)),
    payablesTotal: Number(payablesTotal.toFixed(2)),
    payablesAccountsCount,
    valuationAdjustment: Number(valuationAdjustment.toFixed(2)),
    inventoryBasis,
    netAssetValuation: Number(netAssetValuation.toFixed(2)),
  };
}

export function getValuationBeforeTx(
  db: SahlDatabase,
  targetDate: string,
  excludeTxId?: string
): ValuationBeforeTx {
  const initialSharePrice =
    db.settings.initialSharePrice && db.settings.initialSharePrice > 0
      ? db.settings.initialSharePrice
      : 100;

  const txs = sortPartnerTransactions(db.partnerTransactions || []).filter(
    (t) => t.id !== excludeTxId && t.date <= targetDate
  );

  let netCapitalBefore = 0;
  let totalSharesBefore = 0;
  let profitWithdrawnBefore = 0;

  for (const tx of txs) {
    if (tx.type === 'capital_deposit') {
      netCapitalBefore += tx.amount;
      totalSharesBefore += tx.sharesDelta;
    } else if (tx.type === 'capital_withdrawal') {
      netCapitalBefore -= tx.amount;
      totalSharesBefore += tx.sharesDelta; // negative
    } else if (tx.type === 'profit_withdrawal') {
      profitWithdrawnBefore += tx.amount;
    }
  }

  const dayBefore = addUtcDays(targetDate, -1);
  const cumulativeProfitBefore =
    totalSharesBefore > 0
      ? computeOperationalProfit(db, '1970-01-01', dayBefore).netProfit
      : 0;

  const equityBefore = Math.max(
    0,
    netCapitalBefore + cumulativeProfitBefore - profitWithdrawnBefore
  );
  const sharePriceBefore =
    totalSharesBefore > 0.00001
      ? Math.max(0.01, Number((equityBefore / totalSharesBefore).toFixed(4)))
      : initialSharePrice;

  const assetValuation = computeCurrentAssetValuation(db);
  const assetSharePriceBefore =
    totalSharesBefore > 0.00001 && assetValuation.netAssetValuation > 0
      ? Math.max(
          0.01,
          Number((assetValuation.netAssetValuation / totalSharesBefore).toFixed(4))
        )
      : initialSharePrice;

  return {
    netCapitalBefore: Number(netCapitalBefore.toFixed(2)),
    cumulativeProfitBefore: Number(cumulativeProfitBefore.toFixed(2)),
    profitWithdrawnBefore: Number(profitWithdrawnBefore.toFixed(2)),
    equityBefore: Number(equityBefore.toFixed(2)),
    totalSharesBefore: Number(totalSharesBefore.toFixed(4)),
    sharePriceBefore,
    assetSharePriceBefore,
    initialSharePrice,
    assetValuation,
  };
}

function allocateProfitsOverRange(
  db: SahlDatabase,
  fromDate: string,
  toDate: string,
  method: 'time_weighted' | 'end_of_period' = 'time_weighted'
): {
  subPeriods: SubPeriodBreakdown[];
  earnedByPartner: Record<string, number>;
  unallocatedProfit: number;
  allocatedProfit: number;
} {
  const partners = db.partners || [];
  const txs = sortPartnerTransactions(db.partnerTransactions || []);
  const earnedByPartner: Record<string, number> = {};
  for (const p of partners) earnedByPartner[p.id] = 0;

  if (fromDate > toDate) {
    return { subPeriods: [], earnedByPartner, unallocatedProfit: 0, allocatedProfit: 0 };
  }

  const fromMoment = `${fromDate}T00:00:00.000Z`;
  const toEndMoment = `${toDate}T99:99:99.999Z`;

  const getSharesAsOfMoment = (asOfMoment: string): Record<string, number> => {
    const map: Record<string, number> = {};
    for (const p of partners) map[p.id] = 0;
    const lastDepositMoment: Record<string, string> = {};
    for (const tx of txs) {
      if (tx.type !== 'capital_deposit' && tx.type !== 'capital_withdrawal') continue;
      const m = getPartnerTxMoment(tx);
      if (m > asOfMoment) continue;
      map[tx.partnerId] = (map[tx.partnerId] || 0) + tx.sharesDelta;
      if (tx.type === 'capital_deposit') {
        lastDepositMoment[tx.partnerId] = m;
      }
    }
    for (const p of partners) {
      if (p.exitDate) {
        const exitEndMoment = `${p.exitDate}T23:59:59.999Z`;
        const reEnteredAfterExit =
          lastDepositMoment[p.id] && lastDepositMoment[p.id] > exitEndMoment;
        if (!reEnteredAfterExit && asOfMoment > exitEndMoment) {
          map[p.id] = 0;
        }
      }
    }
    return map;
  };

  interface MomentSlice {
    startMoment: string;
    endMoment: string;
    inclusiveEnd: boolean;
  }

  const slices: MomentSlice[] = [];
  if (method === 'end_of_period') {
    slices.push({
      startMoment: fromMoment,
      endMoment: toEndMoment,
      inclusiveEnd: true,
    });
  } else {
    const rawChangeMoments = txs
      .filter((t) => {
        if (t.type !== 'capital_deposit' && t.type !== 'capital_withdrawal') return false;
        if (t.sharesDelta === 0) return false;
        const m = getPartnerTxMoment(t);
        return m > fromMoment && m <= toEndMoment;
      })
      .map((t) => getPartnerTxMoment(t));

    for (const p of partners) {
      if (p.exitDate) {
        const postExitMoment = `${addUtcDays(p.exitDate, 1)}T00:00:00.000Z`;
        if (postExitMoment > fromMoment && postExitMoment <= toEndMoment) {
          rawChangeMoments.push(postExitMoment);
        }
      }
    }

    const changeMoments = Array.from(new Set(rawChangeMoments)).sort();

    let cursor = fromMoment;
    for (const cm of changeMoments) {
      if (cursor < cm) {
        slices.push({
          startMoment: cursor,
          endMoment: cm,
          inclusiveEnd: false,
        });
      }
      cursor = cm;
    }
    if (cursor <= toEndMoment) {
      slices.push({
        startMoment: cursor,
        endMoment: toEndMoment,
        inclusiveEnd: true,
      });
    }
  }

  const subPeriods: SubPeriodBreakdown[] = [];
  let unallocatedProfit = 0;
  let allocatedProfit = 0;

  for (const slice of slices) {
    const sharesMoment = method === 'end_of_period' ? toEndMoment : slice.startMoment;
    const shareMap = getSharesAsOfMoment(sharesMoment);
    const totalShares = Object.values(shareMap).reduce((s, v) => s + Math.max(0, v), 0);
    const profitInfo = computeOperationalProfitBetweenMoments(
      db,
      slice.startMoment,
      slice.endMoment,
      slice.inclusiveEnd
    );

    const startDatePart = slice.startMoment.slice(0, 10);
    const rawEndDatePart = slice.endMoment.slice(0, 10);
    const endDatePart = slice.inclusiveEnd
      ? rawEndDatePart
      : rawEndDatePart === startDatePart
        ? startDatePart
        : addUtcDays(rawEndDatePart, -1);

    const hasIntradayBoundary =
      startDatePart === endDatePart &&
      (slice.startMoment !== `${startDatePart}T00:00:00.000Z` || !slice.inclusiveEnd);
    const timeLabel = hasIntradayBoundary
      ? `${slice.startMoment === `${startDatePart}T00:00:00.000Z` ? 'بداية اليوم' : formatIsoTimeShort(slice.startMoment)} ← ${slice.inclusiveEnd ? 'نهاية اليوم' : formatIsoTimeShort(slice.endMoment)}`
      : undefined;

    if (totalShares <= 0.00001) {
      unallocatedProfit += profitInfo.netProfit;
      subPeriods.push({
        fromDate: startDatePart,
        toDate: endDatePart,
        timeLabel,
        totalShares: 0,
        sharePriceStart: db.settings.initialSharePrice || 100,
        netProfit: profitInfo.netProfit,
        eps: 0,
        partnerAllocations: [],
      });
      continue;
    }

    allocatedProfit += profitInfo.netProfit;
    const eps = profitInfo.netProfit / totalShares;
    const valStart = getValuationBeforeTx(db, startDatePart);

    const partnerAllocations = partners
      .filter((p) => (shareMap[p.id] || 0) > 0.00001)
      .map((p) => {
        const pShares = Math.max(0, shareMap[p.id] || 0);
        const pct = (pShares / totalShares) * 100;
        const pProfit = Number(((pShares / totalShares) * profitInfo.netProfit).toFixed(2));
        earnedByPartner[p.id] = Number(((earnedByPartner[p.id] || 0) + pProfit).toFixed(2));
        return {
          partnerId: p.id,
          partnerName: p.name,
          shares: Number(pShares.toFixed(4)),
          ownershipPercent: Number(pct.toFixed(2)),
          profitAllocated: pProfit,
        };
      });

    subPeriods.push({
      fromDate: startDatePart,
      toDate: endDatePart,
      timeLabel,
      totalShares: Number(totalShares.toFixed(4)),
      sharePriceStart: valStart.sharePriceBefore,
      netProfit: profitInfo.netProfit,
      eps: Number(eps.toFixed(4)),
      partnerAllocations,
    });
  }

  return {
    subPeriods,
    earnedByPartner,
    unallocatedProfit: Number(unallocatedProfit.toFixed(2)),
    allocatedProfit: Number(allocatedProfit.toFixed(2)),
  };
}

export function computePartnersSummaryAtDate(
  db: SahlDatabase,
  asOfDate: string
): {
  rows: PartnerSnapshotRow[];
  totalInvestedCapital: number;
  totalNetCapital: number;
  totalShares: number;
  currentSharePrice: number;
  bookSharePrice: number;
  assetSharePrice: number;
  initialSharePrice: number;
  cumulativeProfit: number;
  totalProfitWithdrawn: number;
  totalAvailableProfit: number;
  totalEquity: number;
  assetValuation: AssetValuationSummary;
} {
  const initialSharePrice =
    db.settings.initialSharePrice && db.settings.initialSharePrice > 0
      ? db.settings.initialSharePrice
      : 100;
  const partners = db.partners || [];
  const txs = sortPartnerTransactions(db.partnerTransactions || []).filter(
    (t) => t.date <= asOfDate
  );

  const firstTxDate = txs.length > 0 ? txs[0].date : asOfDate;
  const profitAlloc = allocateProfitsOverRange(db, firstTxDate, asOfDate, 'time_weighted');

  let totalInvestedCapital = 0;
  let totalNetCapital = 0;
  let totalShares = 0;
  let totalProfitWithdrawn = 0;

  const perPartnerStats: Record<
    string,
    {
      invested: number;
      capWithdrawn: number;
      shares: number;
      profitWithdrawn: number;
      firstEntryDate?: string;
    }
  > = {};
  for (const p of partners) {
    perPartnerStats[p.id] = { invested: 0, capWithdrawn: 0, shares: 0, profitWithdrawn: 0 };
  }

  for (const tx of txs) {
    if (!perPartnerStats[tx.partnerId]) {
      perPartnerStats[tx.partnerId] = { invested: 0, capWithdrawn: 0, shares: 0, profitWithdrawn: 0 };
    }
    const st = perPartnerStats[tx.partnerId];
    if (tx.type === 'capital_deposit') {
      if (!st.firstEntryDate || tx.date < st.firstEntryDate) {
        st.firstEntryDate = tx.date;
      }
      st.invested += tx.amount;
      st.shares += tx.sharesDelta;
      totalInvestedCapital += tx.amount;
      totalNetCapital += tx.amount;
      totalShares += tx.sharesDelta;
    } else if (tx.type === 'capital_withdrawal') {
      st.capWithdrawn += tx.amount;
      st.shares += tx.sharesDelta; // negative
      totalNetCapital -= tx.amount;
      totalShares += tx.sharesDelta;
    } else if (tx.type === 'profit_withdrawal') {
      st.profitWithdrawn += tx.amount;
      totalProfitWithdrawn += tx.amount;
    }
  }

  const assetValuation = computeCurrentAssetValuation(db);
  const cumulativeProfit = profitAlloc.allocatedProfit;
  const sharePoolEquity = totalNetCapital + cumulativeProfit;

  const bookSharePrice =
    totalShares > 0.00001
      ? Math.max(
          0.01,
          Number(((sharePoolEquity - totalProfitWithdrawn) / totalShares).toFixed(4))
        )
      : initialSharePrice;

  const assetSharePrice =
    totalShares > 0.00001 && assetValuation.netAssetValuation > 0
      ? Math.max(0.01, Number((assetValuation.netAssetValuation / totalShares).toFixed(4)))
      : initialSharePrice;

  const currentSharePrice =
    totalShares > 0.00001 && assetValuation.netAssetValuation > 0
      ? assetSharePrice
      : bookSharePrice;

  const rows: PartnerSnapshotRow[] = partners.map((partner) => {
    const st = perPartnerStats[partner.id] || {
      invested: 0,
      capWithdrawn: 0,
      shares: 0,
      profitWithdrawn: 0,
    };
    const netCap = Math.max(0, st.invested - st.capWithdrawn);
    const shares = Math.max(0, Number(st.shares.toFixed(4)));
    const ownershipPercent = totalShares > 0.00001 ? (shares / totalShares) * 100 : 0;
    const avgEntrySharePrice = shares > 0.00001 ? netCap / shares : currentSharePrice;
    const earnedProfitToDate = profitAlloc.earnedByPartner[partner.id] || 0;
    const availableProfit = earnedProfitToDate - st.profitWithdrawn;
    const bookStakeValue = Number((netCap + earnedProfitToDate - st.profitWithdrawn).toFixed(2));
    const currentStakeValue =
      totalShares > 0.00001 && assetValuation.netAssetValuation > 0
        ? Number(((shares / totalShares) * assetValuation.netAssetValuation).toFixed(2))
        : bookStakeValue;
    const roiToDatePercent = netCap > 0 ? (earnedProfitToDate / netCap) * 100 : 0;

    return {
      partner,
      firstEntryDate: st.firstEntryDate || partner.joinDate,
      investedCapital: Number(st.invested.toFixed(2)),
      capitalWithdrawn: Number(st.capWithdrawn.toFixed(2)),
      netCapital: Number(netCap.toFixed(2)),
      shares,
      avgEntrySharePrice: Number(avgEntrySharePrice.toFixed(2)),
      ownershipPercent: Number(ownershipPercent.toFixed(2)),
      earnedProfitToDate: Number(earnedProfitToDate.toFixed(2)),
      profitWithdrawnToDate: Number(st.profitWithdrawn.toFixed(2)),
      availableProfit: Number(availableProfit.toFixed(2)),
      currentStakeValue,
      bookStakeValue,
      roiToDatePercent: Number(roiToDatePercent.toFixed(2)),
    };
  });

  const totalAvailableProfit = rows.reduce((s, r) => s + r.availableProfit, 0);
  const totalEquity =
    totalShares > 0.00001 && assetValuation.netAssetValuation > 0
      ? assetValuation.netAssetValuation
      : sharePoolEquity - totalProfitWithdrawn;

  return {
    rows,
    totalInvestedCapital: Number(totalInvestedCapital.toFixed(2)),
    totalNetCapital: Number(totalNetCapital.toFixed(2)),
    totalShares: Number(totalShares.toFixed(4)),
    currentSharePrice,
    bookSharePrice,
    assetSharePrice,
    initialSharePrice,
    cumulativeProfit: Number(cumulativeProfit.toFixed(2)),
    totalProfitWithdrawn: Number(totalProfitWithdrawn.toFixed(2)),
    totalAvailableProfit: Number(totalAvailableProfit.toFixed(2)),
    totalEquity: Number(totalEquity.toFixed(2)),
    assetValuation,
  };
}

export function computePartnersPeriodReport(
  db: SahlDatabase,
  fromDate: string,
  toDate: string,
  method: 'time_weighted' | 'end_of_period' = 'time_weighted'
): PartnersPeriodReportResult {
  const initialSharePrice =
    db.settings.initialSharePrice && db.settings.initialSharePrice > 0
      ? db.settings.initialSharePrice
      : 100;
  const partners = db.partners || [];
  const allTxs = sortPartnerTransactions(db.partnerTransactions || []);
  const firstTxDate = allTxs.length > 0 ? allTxs[0].date : fromDate;

  const dayBeforeFrom = addUtcDays(fromDate, -1);

  const preAlloc =
    firstTxDate <= dayBeforeFrom
      ? allocateProfitsOverRange(db, firstTxDate, dayBeforeFrom, 'time_weighted')
      : {
          subPeriods: [],
          earnedByPartner: {},
          unallocatedProfit: 0,
          allocatedProfit: 0,
        };

  const periodAlloc = allocateProfitsOverRange(db, fromDate, toDate, method);
  const profitBreakdown = computeOperationalProfit(db, fromDate, toDate);
  const assetValuation = computeCurrentAssetValuation(db);

  const stats: Record<
    string,
    {
      openCap: number;
      addCap: number;
      withCap: number;
      openShares: number;
      addShares: number;
      withShares: number;
      profitWithdrawnBefore: number;
      profitWithdrawnInPeriod: number;
      firstEntryDate?: string;
    }
  > = {};

  for (const p of partners) {
    stats[p.id] = {
      openCap: 0,
      addCap: 0,
      withCap: 0,
      openShares: 0,
      addShares: 0,
      withShares: 0,
      profitWithdrawnBefore: 0,
      profitWithdrawnInPeriod: 0,
    };
  }

  const transactionsInPeriod: PartnerTransaction[] = [];

  for (const tx of allTxs) {
    if (tx.date > toDate) break;
    if (!stats[tx.partnerId]) {
      stats[tx.partnerId] = {
        openCap: 0,
        addCap: 0,
        withCap: 0,
        openShares: 0,
        addShares: 0,
        withShares: 0,
        profitWithdrawnBefore: 0,
        profitWithdrawnInPeriod: 0,
      };
    }
    const st = stats[tx.partnerId];
    if (tx.type === 'capital_deposit' && (!st.firstEntryDate || tx.date < st.firstEntryDate)) {
      st.firstEntryDate = tx.date;
    }

    const isBefore = tx.date < fromDate;

    if (isBefore) {
      if (tx.type === 'capital_deposit') {
        st.openCap += tx.amount;
        st.openShares += tx.sharesDelta;
      } else if (tx.type === 'capital_withdrawal') {
        st.openCap -= tx.amount;
        st.openShares += tx.sharesDelta;
      } else if (tx.type === 'profit_withdrawal') {
        st.profitWithdrawnBefore += tx.amount;
      }
    } else {
      transactionsInPeriod.push(tx);
      if (tx.type === 'capital_deposit') {
        st.addCap += tx.amount;
        st.addShares += tx.sharesDelta;
      } else if (tx.type === 'capital_withdrawal') {
        st.withCap += tx.amount;
        st.withShares += Math.abs(tx.sharesDelta);
      } else if (tx.type === 'profit_withdrawal') {
        st.profitWithdrawnInPeriod += tx.amount;
      }
    }
  }

  const totalOpeningShares = Object.values(stats).reduce((s, st) => s + Math.max(0, st.openShares), 0);
  const totalOpeningCap = Object.values(stats).reduce((s, st) => s + Math.max(0, st.openCap), 0);
  const totalClosingShares = Object.values(stats).reduce(
    (s, st) => s + Math.max(0, st.openShares + st.addShares - st.withShares),
    0
  );
  const totalAddedCapital = Object.values(stats).reduce((s, st) => s + st.addCap, 0);
  const totalClosingCapital = Object.values(stats).reduce(
    (s, st) => s + Math.max(0, st.openCap + st.addCap - st.withCap),
    0
  );
  const totalProfitWithdrawnInPeriod = Object.values(stats).reduce(
    (s, st) => s + st.profitWithdrawnInPeriod,
    0
  );
  const totalProfitWithdrawnBefore = Object.values(stats).reduce(
    (s, st) => s + st.profitWithdrawnBefore,
    0
  );
  const totalProfitWithdrawnCumulative = totalProfitWithdrawnBefore + totalProfitWithdrawnInPeriod;

  const startSharePrice =
    totalOpeningShares > 0.00001
      ? Math.max(
          0.01,
          Number(
            ((totalOpeningCap + preAlloc.allocatedProfit - totalProfitWithdrawnBefore) /
              totalOpeningShares).toFixed(4)
          )
        )
      : initialSharePrice;

  const endPoolEquity =
    totalClosingCapital +
    preAlloc.allocatedProfit +
    periodAlloc.allocatedProfit -
    totalProfitWithdrawnCumulative;
  const endSharePrice =
    totalClosingShares > 0.00001
      ? Math.max(0.01, Number((endPoolEquity / totalClosingShares).toFixed(4)))
      : initialSharePrice;

  const assetSharePrice =
    totalClosingShares > 0.00001 && assetValuation.netAssetValuation > 0
      ? Math.max(0.01, Number((assetValuation.netAssetValuation / totalClosingShares).toFixed(4)))
      : initialSharePrice;

  const sharePriceChangePct =
    startSharePrice > 0 ? ((endSharePrice - startSharePrice) / startSharePrice) * 100 : 0;

  const totalAllocatedForPct = periodAlloc.allocatedProfit;

  const partnerRows: PartnerPeriodReportRow[] = partners.map((partner) => {
    const st = stats[partner.id];
    const entryDate = st.firstEntryDate || partner.joinDate;
    const joinedMidPeriod = entryDate > fromDate && entryDate <= toDate;
    const accountedFromDate = entryDate > fromDate ? entryDate : fromDate;

    const openingCapital = Math.max(0, st.openCap);
    const closingCapital = Math.max(0, st.openCap + st.addCap - st.withCap);
    const openingShares = Math.max(0, st.openShares);
    const closingShares = Math.max(0, st.openShares + st.addShares - st.withShares);

    const ownershipPercent =
      totalClosingShares > 0.00001 ? (closingShares / totalClosingShares) * 100 : 0;
    const avgEntrySharePrice =
      closingShares > 0.00001 ? closingCapital / closingShares : endSharePrice;

    const periodProfit = periodAlloc.earnedByPartner[partner.id] || 0;
    const preProfit = preAlloc.earnedByPartner[partner.id] || 0;
    const cumulativeEarnedProfit = preProfit + periodProfit;
    const cumulativeProfitWithdrawn = st.profitWithdrawnBefore + st.profitWithdrawnInPeriod;
    const availableProfitBalance = cumulativeEarnedProfit - cumulativeProfitWithdrawn;

    const profitSharePercent =
      Math.abs(totalAllocatedForPct) > 0.001
        ? (periodProfit / totalAllocatedForPct) * 100
        : ownershipPercent;

    const roiBase = closingCapital > 0 ? closingCapital : st.addCap;
    const periodRoiPercent = roiBase > 0 ? (periodProfit / roiBase) * 100 : 0;
    const currentStakeValue =
      totalClosingShares > 0.00001 && assetValuation.netAssetValuation > 0
        ? (closingShares / totalClosingShares) * assetValuation.netAssetValuation
        : closingCapital + cumulativeEarnedProfit - cumulativeProfitWithdrawn;

    return {
      partner,
      entryDate,
      accountedFromDate,
      joinedMidPeriod,
      openingCapital: Number(openingCapital.toFixed(2)),
      addedCapitalInPeriod: Number(st.addCap.toFixed(2)),
      withdrawnCapitalInPeriod: Number(st.withCap.toFixed(2)),
      closingCapital: Number(closingCapital.toFixed(2)),
      openingShares: Number(openingShares.toFixed(4)),
      addedSharesInPeriod: Number(st.addShares.toFixed(4)),
      withdrawnSharesInPeriod: Number(st.withShares.toFixed(4)),
      closingShares: Number(closingShares.toFixed(4)),
      avgEntrySharePrice: Number(avgEntrySharePrice.toFixed(2)),
      ownershipPercent: Number(ownershipPercent.toFixed(2)),
      periodProfit: Number(periodProfit.toFixed(2)),
      profitSharePercent: Number(profitSharePercent.toFixed(2)),
      periodRoiPercent: Number(periodRoiPercent.toFixed(2)),
      profitWithdrawnInPeriod: Number(st.profitWithdrawnInPeriod.toFixed(2)),
      cumulativeEarnedProfit: Number(cumulativeEarnedProfit.toFixed(2)),
      cumulativeProfitWithdrawn: Number(cumulativeProfitWithdrawn.toFixed(2)),
      availableProfitBalance: Number(availableProfitBalance.toFixed(2)),
      currentStakeValue: Number(currentStakeValue.toFixed(2)),
    };
  });

  const totalAvailableProfit = partnerRows.reduce((s, r) => s + r.availableProfitBalance, 0);
  const totalEquityEnd =
    totalClosingShares > 0.00001 && assetValuation.netAssetValuation > 0
      ? assetValuation.netAssetValuation
      : endPoolEquity;

  return {
    fromDate,
    toDate,
    method,
    profitBreakdown,
    unallocatedPrePartnerProfit: periodAlloc.unallocatedProfit,
    allocatedPeriodProfit: periodAlloc.allocatedProfit,
    startSharePrice,
    endSharePrice,
    assetSharePrice,
    assetValuation,
    sharePriceChangePct: Number(sharePriceChangePct.toFixed(2)),
    totalOpeningShares: Number(totalOpeningShares.toFixed(4)),
    totalClosingShares: Number(totalClosingShares.toFixed(4)),
    totalAddedCapital: Number(totalAddedCapital.toFixed(2)),
    totalClosingCapital: Number(totalClosingCapital.toFixed(2)),
    totalProfitWithdrawnInPeriod: Number(totalProfitWithdrawnInPeriod.toFixed(2)),
    totalAvailableProfit: Number(totalAvailableProfit.toFixed(2)),
    totalEquityEnd: Number(totalEquityEnd.toFixed(2)),
    subPeriods: periodAlloc.subPeriods,
    partnerRows,
    transactionsInPeriod,
  };
}

export interface PartnerInvestmentSliceItem {
  fromDate: string;
  toDate: string;
  timeLabel?: string;
  shares: number;
  ownershipPercent: number;
  sliceTotalProfit: number;
  partnerProfit: number;
}

export interface PartnerInvestmentStatusRow {
  partner: Partner;
  status: 'active' | 'exited' | 'pending';
  entryDate: string;
  exitDate: string | null;
  activeDays: number;
  investedCapital: number;
  capitalWithdrawn: number;
  netCapital: number;
  currentShares: number;
  peakShares: number;
  avgEntrySharePrice: number;
  currentOwnershipPercent: number;
  earnedProfit: number;
  distributedProfit: number;
  remainingProfit: number;
  currentInvestmentValue: number;
  netGainLoss: number;
  roiPercent: number;
  transactions: PartnerTransaction[];
  profitSlices: PartnerInvestmentSliceItem[];
}

export interface PartnersInvestmentStatusResult {
  asOfDate: string;
  totalInvestedCapital: number;
  totalCapitalWithdrawn: number;
  totalActiveCapital: number;
  totalEarnedProfit: number;
  totalDistributedProfit: number;
  totalUndistributedProfit: number;
  totalActiveShares: number;
  currentSharePrice: number;
  bookSharePrice: number;
  initialSharePrice: number;
  totalCurrentEquityValue: number;
  overallRoiPercent: number;
  activePartnersCount: number;
  exitedPartnersCount: number;
  notJoinedYetCount: number;
  assetValuation: AssetValuationSummary;
  partnerRows: PartnerInvestmentStatusRow[];
}

function diffUtcDaysInclusive(startIso: string, endIso: string): number {
  const sp = startIso.split('-').map(Number);
  const ep = endIso.split('-').map(Number);
  if (sp.length !== 3 || ep.length !== 3) return 0;
  const sMs = Date.UTC(sp[0], sp[1] - 1, sp[2]);
  const eMs = Date.UTC(ep[0], ep[1] - 1, ep[2]);
  if (Number.isNaN(sMs) || Number.isNaN(eMs) || eMs < sMs) return 0;
  return Math.floor((eMs - sMs) / (1000 * 60 * 60 * 24)) + 1;
}

export function computePartnersInvestmentStatusReport(
  db: SahlDatabase,
  asOfDate: string
): PartnersInvestmentStatusResult {
  const initialSharePrice =
    db.settings.initialSharePrice && db.settings.initialSharePrice > 0
      ? db.settings.initialSharePrice
      : 100;
  const partners = db.partners || [];
  const allTxs = sortPartnerTransactions(db.partnerTransactions || []).filter(
    (t) => t.date <= asOfDate
  );

  const firstTxDate = allTxs.length > 0 ? allTxs[0].date : asOfDate;
  const alloc = allocateProfitsOverRange(db, firstTxDate, asOfDate, 'time_weighted');
  const assetValuation = computeCurrentAssetValuation(db);

  interface AccStat {
    invested: number;
    capWithdrawn: number;
    distributedProfit: number;
    runningShares: number;
    peakShares: number;
    firstEntryDate?: string;
    lastDepositDate?: string;
    lastFullExitDate?: string;
    txs: PartnerTransaction[];
  }

  const stats: Record<string, AccStat> = {};
  for (const p of partners) {
    stats[p.id] = {
      invested: 0,
      capWithdrawn: 0,
      distributedProfit: 0,
      runningShares: 0,
      peakShares: 0,
      txs: [],
    };
  }

  for (const tx of allTxs) {
    if (!stats[tx.partnerId]) {
      stats[tx.partnerId] = {
        invested: 0,
        capWithdrawn: 0,
        distributedProfit: 0,
        runningShares: 0,
        peakShares: 0,
        txs: [],
      };
    }
    const st = stats[tx.partnerId];
    st.txs.push(tx);
    if (tx.type === 'capital_deposit') {
      if (!st.firstEntryDate || tx.date < st.firstEntryDate) {
        st.firstEntryDate = tx.date;
      }
      st.lastDepositDate = tx.date;
      st.invested += tx.amount;
      st.runningShares += tx.sharesDelta;
      if (st.runningShares > st.peakShares) {
        st.peakShares = st.runningShares;
      }
      st.lastFullExitDate = undefined;
    } else if (tx.type === 'capital_withdrawal') {
      st.capWithdrawn += tx.amount;
      st.runningShares = Math.max(0, st.runningShares + tx.sharesDelta);
      if (st.runningShares <= 0.0001 && st.peakShares > 0.0001) {
        st.runningShares = 0;
        st.lastFullExitDate = tx.date;
      }
    } else if (tx.type === 'profit_withdrawal') {
      st.distributedProfit += tx.amount;
    }
  }

  // Determine each partner's status, effective entry/exit dates, and active shares
  const provisional = partners.map((partner) => {
    const st = stats[partner.id];
    const entryDate = st.firstEntryDate || partner.joinDate;
    const explicitExit =
      partner.exitDate &&
      partner.exitDate <= asOfDate &&
      (!st.lastDepositDate || st.lastDepositDate <= partner.exitDate)
        ? partner.exitDate
        : null;
    const exitDate = explicitExit || st.lastFullExitDate || null;

    let status: 'active' | 'exited' | 'pending' = 'active';
    if (entryDate > asOfDate && st.txs.length === 0) {
      status = 'pending';
    } else if (exitDate && exitDate <= asOfDate) {
      status = 'exited';
    } else if (!partner.isActive && st.runningShares <= 0.0001) {
      status = 'exited';
    }

    const currentShares = status === 'active' ? Math.max(0, Number(st.runningShares.toFixed(4))) : 0;
    return { partner, st, entryDate, exitDate, status, currentShares };
  });

  const totalActiveShares = provisional.reduce((s, x) => s + x.currentShares, 0);
  const totalInvestedCapital = provisional.reduce((s, x) => s + x.st.invested, 0);
  const totalCapitalWithdrawn = provisional.reduce((s, x) => s + x.st.capWithdrawn, 0);
  const totalActiveCapital = provisional.reduce(
    (s, x) => s + (x.status === 'active' ? Math.max(0, x.st.invested - x.st.capWithdrawn) : 0),
    0
  );
  const totalDistributedProfit = provisional.reduce((s, x) => s + x.st.distributedProfit, 0);
  const totalEarnedProfit = alloc.allocatedProfit;

  const bookSharePrice =
    totalActiveShares > 0.00001
      ? Math.max(
          0.01,
          Number(
            ((totalActiveCapital + totalEarnedProfit - totalDistributedProfit) /
              totalActiveShares).toFixed(4)
          )
        )
      : initialSharePrice;

  const currentSharePrice =
    totalActiveShares > 0.00001 && assetValuation.netAssetValuation > 0
      ? Math.max(0.01, Number((assetValuation.netAssetValuation / totalActiveShares).toFixed(4)))
      : bookSharePrice;

  const totalCurrentEquityValue =
    totalActiveShares > 0.00001 && assetValuation.netAssetValuation > 0
      ? assetValuation.netAssetValuation
      : Math.max(0, totalActiveCapital + totalEarnedProfit - totalDistributedProfit);

  const partnerRows: PartnerInvestmentStatusRow[] = provisional.map(
    ({ partner, st, entryDate, exitDate, status, currentShares }) => {
      const netCapital =
        status === 'active' ? Math.max(0, st.invested - st.capWithdrawn) : 0;
      const currentOwnershipPercent =
        status === 'active' && totalActiveShares > 0.00001
          ? (currentShares / totalActiveShares) * 100
          : 0;
      const avgEntrySharePrice =
        currentShares > 0.00001
          ? netCapital / currentShares
          : st.peakShares > 0.00001
            ? st.invested / st.peakShares
            : currentSharePrice;

      const earnedProfit = alloc.earnedByPartner[partner.id] || 0;
      const remainingProfit = earnedProfit - st.distributedProfit;
      const currentInvestmentValue =
        status === 'active' && totalActiveShares > 0.00001
          ? (currentShares / totalActiveShares) * totalCurrentEquityValue
          : 0;

      const netGainLoss =
        status === 'exited'
          ? st.capWithdrawn + st.distributedProfit - st.invested
          : currentInvestmentValue + st.distributedProfit - st.invested;

      const roiPercent = st.invested > 0 ? (earnedProfit / st.invested) * 100 : 0;

      const endForDays = exitDate || asOfDate;
      const activeDays =
        status === 'pending' || entryDate > endForDays
          ? 0
          : diffUtcDaysInclusive(entryDate, endForDays);

      const profitSlices: PartnerInvestmentSliceItem[] = [];
      for (const sp of alloc.subPeriods) {
        const pa = sp.partnerAllocations.find((a) => a.partnerId === partner.id);
        if (pa) {
          profitSlices.push({
            fromDate: sp.fromDate,
            toDate: sp.toDate,
            timeLabel: sp.timeLabel,
            shares: pa.shares,
            ownershipPercent: pa.ownershipPercent,
            sliceTotalProfit: sp.netProfit,
            partnerProfit: pa.profitAllocated,
          });
        }
      }

      return {
        partner,
        status,
        entryDate,
        exitDate,
        activeDays,
        investedCapital: Number(st.invested.toFixed(2)),
        capitalWithdrawn: Number(st.capWithdrawn.toFixed(2)),
        netCapital: Number(netCapital.toFixed(2)),
        currentShares,
        peakShares: Number(st.peakShares.toFixed(4)),
        avgEntrySharePrice: Number(avgEntrySharePrice.toFixed(2)),
        currentOwnershipPercent: Number(currentOwnershipPercent.toFixed(2)),
        earnedProfit: Number(earnedProfit.toFixed(2)),
        distributedProfit: Number(st.distributedProfit.toFixed(2)),
        remainingProfit: Number(remainingProfit.toFixed(2)),
        currentInvestmentValue: Number(currentInvestmentValue.toFixed(2)),
        netGainLoss: Number(netGainLoss.toFixed(2)),
        roiPercent: Number(roiPercent.toFixed(2)),
        transactions: st.txs,
        profitSlices,
      };
    }
  );

  const totalUndistributedProfit = partnerRows.reduce((s, r) => s + r.remainingProfit, 0);
  const activePartnersCount = partnerRows.filter((r) => r.status === 'active').length;
  const exitedPartnersCount = partnerRows.filter((r) => r.status === 'exited').length;
  const notJoinedYetCount = partnerRows.filter((r) => r.status === 'pending').length;
  const overallRoiPercent =
    totalInvestedCapital > 0 ? (totalEarnedProfit / totalInvestedCapital) * 100 : 0;

  return {
    asOfDate,
    totalInvestedCapital: Number(totalInvestedCapital.toFixed(2)),
    totalCapitalWithdrawn: Number(totalCapitalWithdrawn.toFixed(2)),
    totalActiveCapital: Number(totalActiveCapital.toFixed(2)),
    totalEarnedProfit: Number(totalEarnedProfit.toFixed(2)),
    totalDistributedProfit: Number(totalDistributedProfit.toFixed(2)),
    totalUndistributedProfit: Number(totalUndistributedProfit.toFixed(2)),
    totalActiveShares: Number(totalActiveShares.toFixed(4)),
    currentSharePrice,
    bookSharePrice,
    initialSharePrice,
    totalCurrentEquityValue: Number(totalCurrentEquityValue.toFixed(2)),
    overallRoiPercent: Number(overallRoiPercent.toFixed(2)),
    activePartnersCount,
    exitedPartnersCount,
    notJoinedYetCount,
    assetValuation,
    partnerRows,
  };
}
