import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  FileEdit,
  FileSpreadsheet,
  ClipboardList,
  MapPin,
  Power,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useSahl } from '../context/SahlContext';
import type { InvoiceType } from '../types/sahl';
import {
  exportTableToExcel,
  formatDisplayDate,
  formatItemLocation,
  formatMoney,
  getInvoiceTypeLabel,
} from '../utils/formatters';
import { AnalysisReportView, ReportsHubView } from './AnalysisReportView';
import { PeriodDetailedReportView } from './PeriodDetailedReportView';
import { ItemsPeriodSummaryReportView } from './ItemsPeriodSummaryReportView';
import { PartnersReportView } from './PartnersReportView';
import { PartnersInvestmentStatusReportView } from './PartnersInvestmentStatusReportView';
import { EgyptTaxReportView } from './EgyptTaxReportView';
import { CreditDueReportView } from './CreditDueReportView';
import { InventoryCountReportView } from './InventoryCountReportView';
import { OwnerProfitDashboardView } from './OwnerProfitDashboardView';
import { triggerReliablePrint } from '../utils/printHelper';

export type ReportKind =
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

interface Props {
  tabId: string;
  initialReport: ReportKind;
  initialItemId?: string;
  initialPartnerId?: string;
}

interface MovementEntry {
  key: string;
  date: string;
  sortKey: string;
  actionLabel: string;
  inQty: number;
  outQty: number;
  purchasePrice: number;
  purchaseTotal: number;
  salePrice: number;
  saleTotal: number;
  docNumber: number | string;
  reference: string;
  accountName: string;
  warehouseName: string;
  toWarehouseName?: string;
  paymentLabel: string;
  notes: string;
  shipmentCode: string;
  invoiceId?: string;
  invoiceType?: InvoiceType;
}

export function ReportsScreen({ tabId, initialReport, initialItemId, initialPartnerId }: Props) {
  const { db, currentUser, closeTab, openTab, updateTabTitle, deleteInvoice, showToast } = useSahl();
  const [reportType, setReportType] = useState<ReportKind>(initialReport);

  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 8)}01`;

  // Shared / Daily / Sales Analysis dates
  const [fromDate, setFromDate] = useState(
    initialReport === 'daily' || initialReport === 'in_out' ? today : monthStart
  );
  const [toDate, setToDate] = useState(today);
  const [periodPreset, setPeriodPreset] = useState<'today' | 'month' | 'all' | 'custom'>(
    initialReport === 'daily' || initialReport === 'in_out' ? 'today' : 'month'
  );

  // Stock value & Daily filters
  const [warehouseFilter, setWarehouseFilter] = useState('');
  const [safeFilter, setSafeFilter] = useState('');
  const [asOfDate, setAsOfDate] = useState(today);
  const [catFilter, setCatFilter] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [manufacturerFilter, setManufacturerFilter] = useState('');
  const [costMethod, setCostMethod] = useState<'avg' | 'last'>('avg');
  const [selectedStockItemId, setSelectedStockItemId] = useState('');

  // Daily Report sub-tab & selected row
  const [dailySubTab, setDailySubTab] = useState<
    | 'summary'
    | 'sale'
    | 'sale_return'
    | 'quote'
    | 'purchase'
    | 'purchase_return'
    | 'payment'
    | 'receipt'
    | 'count'
    | 'transfer'
  >('summary');
  const [selectedDailyRowKey, setSelectedDailyRowKey] = useState<string | null>(null);

  // Item movement filters
  const [itemFilterId, setItemFilterId] = useState(initialItemId || db?.items[0]?.id || '');
  const [serialFilter, setSerialFilter] = useState('');
  const [shipmentFilter, setShipmentFilter] = useState('');
  const [selectedMovementKey, setSelectedMovementKey] = useState<string | null>(null);
  const [confirmDeleteInv, setConfirmDeleteInv] = useState<{ id: string; num: number | string } | null>(null);

  // In/Out selection
  const [selectedInOutItemId, setSelectedInOutItemId] = useState('');

  // Render trigger timestamp to honor Sahl's "عرض التقرير" button
  const [, setRefreshNonce] = useState(0);

  useEffect(() => {
    if (initialItemId) {
      setItemFilterId(initialItemId);
    }
  }, [initialItemId]);

  const perms = currentUser?.permissions;

  const uniqueBrands = useMemo(() => {
    if (!db) return [];
    return Array.from(new Set(db.items.map((i) => i.brand || '').filter(Boolean)));
  }, [db]);

  const uniqueManufacturers = useMemo(() => {
    if (!db) return [];
    return Array.from(new Set(db.items.map((i) => i.manufacturer || '').filter(Boolean)));
  }, [db]);

  const applyPeriodPreset = (preset: 'today' | 'month' | 'all' | 'custom') => {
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

  // Daily report data (filtered by date range + optional warehouse & safe)
  const dailyInvoices = useMemo(() => {
    if (!db) return [];
    return db.invoices.filter((i) => {
      if (i.date < fromDate || i.date > toDate) return false;
      if (warehouseFilter && i.warehouseId !== warehouseFilter && i.toWarehouseId !== warehouseFilter) {
        return false;
      }
      if (safeFilter && i.safeId !== safeFilter) return false;
      return true;
    });
  }, [db, fromDate, toDate, warehouseFilter, safeFilter]);

  const dailyTreasury = useMemo(() => {
    if (!db) return [];
    return db.treasuryTransactions.filter((t) => {
      if (t.date < fromDate || t.date > toDate) return false;
      if (safeFilter && t.safeId !== safeFilter && t.toSafeId !== safeFilter) return false;
      return true;
    });
  }, [db, fromDate, toDate, safeFilter]);

  const dailyStockOps = useMemo(() => {
    if (!db) return [];
    return db.stockOperations.filter((op) => {
      if (op.date < fromDate || op.date > toDate) return false;
      if (warehouseFilter && op.fromWarehouseId !== warehouseFilter && op.toWarehouseId !== warehouseFilter) {
        return false;
      }
      return true;
    });
  }, [db, fromDate, toDate, warehouseFilter]);

  // Sales Analysis per item
  const itemProfitRows = useMemo(() => {
    if (!db) return [];
    return db.items.map((itm) => {
      let soldQty = 0;
      let revenue = 0;
      let cogs = 0;
      for (const inv of db.invoices) {
        if (inv.date < fromDate || inv.date > toDate) continue;
        if (inv.type === 'sale') {
          for (const l of inv.lines) {
            if (l.itemId === itm.id) {
              soldQty += l.quantity * l.unitRatio;
              revenue += l.total;
              cogs += l.costAtSale * l.quantity;
            }
          }
        } else if (inv.type === 'sale_return') {
          for (const l of inv.lines) {
            if (l.itemId === itm.id) {
              soldQty -= l.quantity * l.unitRatio;
              revenue -= l.total;
              cogs -= l.costAtSale * l.quantity;
            }
          }
        }
      }
      return {
        id: itm.id,
        name: itm.name,
        soldQty,
        revenue,
        cogs,
        profit: revenue - cogs,
      };
    });
  }, [db, fromDate, toDate]);

  // Stock value rows (تقرير بضاعة مخزن)
  const stockValueRows = useMemo(() => {
    if (!db) return [];
    return db.items
      .filter((i) => {
        if (i.isService) return false;
        if (catFilter && i.category !== catFilter) return false;
        if (brandFilter && (i.brand || '') !== brandFilter) return false;
        if (manufacturerFilter && (i.manufacturer || '') !== manufacturerFilter) return false;
        return true;
      })
      .map((i) => {
        const currentQty = warehouseFilter
          ? i.stockByWarehouse[warehouseFilter] ?? 0
          : Object.values(i.stockByWarehouse).reduce((a, b) => a + b, 0);

        // Adjust back transactions strictly after asOfDate if viewing historical valuation
        let qtyAtDate = currentQty;
        if (asOfDate && asOfDate < today) {
          for (const inv of db.invoices) {
            if (inv.date <= asOfDate) continue;
            if (inv.type === 'transfer') {
              if (!warehouseFilter) continue;
              for (const l of inv.lines) {
                if (l.itemId !== i.id) continue;
                const baseQty = l.quantity * l.unitRatio;
                if (inv.warehouseId === warehouseFilter) qtyAtDate += baseQty;
                if (inv.toWarehouseId === warehouseFilter) qtyAtDate -= baseQty;
              }
              continue;
            }
            if (warehouseFilter && inv.warehouseId !== warehouseFilter) continue;
            for (const l of inv.lines) {
              if (l.itemId !== i.id) continue;
              const baseQty = l.quantity * l.unitRatio;
              if (inv.type === 'stock_count') {
                qtyAtDate -= baseQty - (l.availableQty ?? 0);
              } else {
                if (inv.type === 'purchase' || inv.type === 'sale_return') qtyAtDate -= baseQty;
                if (inv.type === 'sale' || inv.type === 'purchase_return') qtyAtDate += baseQty;
              }
            }
          }
        }

        const unitCost = costMethod === 'last' ? i.lastPurchasePrice : i.avgPurchasePrice;
        return {
          item: i,
          qty: qtyAtDate,
          unitCost,
          totalCost: qtyAtDate * unitCost,
        };
      });
  }, [db, warehouseFilter, catFilter, brandFilter, manufacturerFilter, costMethod, asOfDate, today]);

  // Item Movement computation (تقرير حركة الصنف)
  const selectedItem = useMemo(
    () => db?.items.find((i) => i.id === itemFilterId) || db?.items[0] || null,
    [db, itemFilterId]
  );

  const shipmentOptions = useMemo(() => {
    if (!db || !selectedItem) return [];
    const set = new Set<string>();
    for (const inv of db.invoices) {
      for (const l of inv.lines) {
        if (l.itemId === selectedItem.id && l.shipmentCode) {
          set.add(l.shipmentCode);
        }
      }
    }
    return Array.from(set);
  }, [db, selectedItem]);

  const movementData = useMemo(() => {
    if (!db || !selectedItem) {
      return { priorBalance: 0, rows: [] as Array<MovementEntry & { balance: number }>, totalIn: 0, totalOut: 0, totalPurchase: 0, totalSale: 0, endingBalance: 0 };
    }

    const currentTotalStock = warehouseFilter
      ? selectedItem.stockByWarehouse[warehouseFilter] ?? 0
      : Object.values(selectedItem.stockByWarehouse).reduce((a, b) => a + b, 0);

    const allEntries: MovementEntry[] = [];

    for (const inv of db.invoices) {
      if (inv.type === 'transfer') {
        for (const l of inv.lines) {
          if (l.itemId !== selectedItem.id) continue;
          if (
            serialFilter.trim() &&
            !l.serials.some((s) => s.toLowerCase().includes(serialFilter.trim().toLowerCase()))
          ) {
            continue;
          }
          if (shipmentFilter.trim() && l.shipmentCode !== shipmentFilter.trim()) {
            continue;
          }
          const baseQty = l.quantity * l.unitRatio;
          if (!warehouseFilter || inv.warehouseId === warehouseFilter) {
            allEntries.push({
              key: `inv-tr-out-${inv.id}-${l.id}`,
              date: inv.date,
              sortKey: `${inv.date}-${inv.createdAt || ''}-${String(inv.invoiceNumber).padStart(6, '0')}-1`,
              actionLabel: 'تحويل صادر',
              inQty: 0,
              outQty: baseQty,
              purchasePrice: selectedItem.avgPurchasePrice,
              purchaseTotal: -(baseQty * selectedItem.avgPurchasePrice),
              salePrice: 0,
              saleTotal: 0,
              docNumber: inv.invoiceNumber,
              reference: inv.reference || '',
              accountName: inv.toWarehouseName ? `إلى ${inv.toWarehouseName}` : '',
              warehouseName: inv.warehouseName,
              toWarehouseName: inv.toWarehouseName,
              paymentLabel: '',
              notes: inv.notes || '',
              shipmentCode: l.shipmentCode || '',
              invoiceId: inv.id,
              invoiceType: inv.type,
            });
          }
          if (!warehouseFilter || inv.toWarehouseId === warehouseFilter) {
            allEntries.push({
              key: `inv-tr-in-${inv.id}-${l.id}`,
              date: inv.date,
              sortKey: `${inv.date}-${inv.createdAt || ''}-${String(inv.invoiceNumber).padStart(6, '0')}-2`,
              actionLabel: 'تحويل وارد',
              inQty: baseQty,
              outQty: 0,
              purchasePrice: selectedItem.avgPurchasePrice,
              purchaseTotal: baseQty * selectedItem.avgPurchasePrice,
              salePrice: 0,
              saleTotal: 0,
              docNumber: inv.invoiceNumber,
              reference: inv.reference || '',
              accountName: `من ${inv.warehouseName}`,
              warehouseName: inv.toWarehouseName || inv.warehouseName,
              paymentLabel: '',
              notes: inv.notes || '',
              shipmentCode: l.shipmentCode || '',
              invoiceId: inv.id,
              invoiceType: inv.type,
            });
          }
        }
        continue;
      }

      if (warehouseFilter && inv.warehouseId !== warehouseFilter) continue;
      for (const l of inv.lines) {
        if (l.itemId !== selectedItem.id) continue;
        if (serialFilter.trim() && !l.serials.some((s) => s.toLowerCase().includes(serialFilter.trim().toLowerCase()))) {
          continue;
        }
        if (shipmentFilter.trim() && l.shipmentCode !== shipmentFilter.trim()) {
          continue;
        }
        const baseQty = l.quantity * l.unitRatio;
        if (inv.type === 'stock_count') {
          const diff = baseQty - (l.availableQty ?? 0);
          if (diff === 0) continue;
          const unitCost = l.price > 0 ? l.price / (l.unitRatio || 1) : selectedItem.avgPurchasePrice;
          allEntries.push({
            key: `inv-sc-${inv.id}-${l.id}`,
            date: inv.date,
            sortKey: `${inv.date}-${inv.createdAt || ''}-${String(inv.invoiceNumber).padStart(6, '0')}`,
            actionLabel: 'جرد مخزن',
            inQty: diff > 0 ? diff : 0,
            outQty: diff < 0 ? Math.abs(diff) : 0,
            purchasePrice: unitCost,
            purchaseTotal: diff * unitCost,
            salePrice: 0,
            saleTotal: 0,
            docNumber: inv.invoiceNumber,
            reference: inv.reference || '',
            accountName: inv.notes || inv.warehouseName,
            warehouseName: inv.warehouseName,
            paymentLabel: '',
            notes: inv.notes || '',
            shipmentCode: l.shipmentCode || '',
            invoiceId: inv.id,
            invoiceType: inv.type,
          });
          continue;
        }
        const isIn = inv.type === 'purchase' || inv.type === 'sale_return';
        const isOut = inv.type === 'sale' || inv.type === 'purchase_return';
        if (!isIn && !isOut) continue;

        const costVal = l.costAtSale || selectedItem.avgPurchasePrice;
        allEntries.push({
          key: `inv-${inv.id}-${l.id}`,
          date: inv.date,
          sortKey: `${inv.date}-${inv.createdAt || ''}-${String(inv.invoiceNumber).padStart(6, '0')}`,
          actionLabel: getInvoiceTypeLabel(inv.type),
          inQty: isIn ? baseQty : 0,
          outQty: isOut ? baseQty : 0,
          purchasePrice: inv.type === 'purchase' || inv.type === 'purchase_return' ? l.price : costVal,
          purchaseTotal:
            inv.type === 'purchase'
              ? l.total
              : inv.type === 'purchase_return'
                ? -l.total
                : inv.type === 'sale'
                  ? -(baseQty * costVal)
                  : baseQty * costVal,
          salePrice: inv.type === 'sale' || inv.type === 'sale_return' ? l.price : 0,
          saleTotal: inv.type === 'sale' ? l.total : inv.type === 'sale_return' ? -l.total : 0,
          docNumber: inv.invoiceNumber,
          reference: inv.reference || '',
          accountName: inv.accountName || '',
          warehouseName: inv.warehouseName,
          paymentLabel: inv.paymentMethod === 'cash' ? 'كاش' : 'آجل',
          notes: inv.notes || '',
          shipmentCode: l.shipmentCode || '',
          invoiceId: inv.id,
          invoiceType: inv.type,
        });
      }
    }

    for (const op of db.stockOperations) {
      for (const l of op.lines) {
        if (l.itemId !== selectedItem.id) continue;
        if (op.type === 'transfer') {
          if (!warehouseFilter || op.fromWarehouseId === warehouseFilter) {
            allEntries.push({
              key: `op-out-${op.id}-${l.itemId}`,
              date: op.date,
              sortKey: `${op.date}-op-${String(op.operationNumber).padStart(6, '0')}-1`,
              actionLabel: 'تحويل صادر',
              inQty: 0,
              outQty: Math.abs(l.actualOrChangeQty),
              purchasePrice: selectedItem.avgPurchasePrice,
              purchaseTotal: -(Math.abs(l.actualOrChangeQty) * selectedItem.avgPurchasePrice),
              salePrice: 0,
              saleTotal: 0,
              docNumber: op.operationNumber,
              reference: '',
              accountName: op.toWarehouseName ? `إلى ${op.toWarehouseName}` : '',
              warehouseName: op.fromWarehouseName,
              toWarehouseName: op.toWarehouseName,
              paymentLabel: '',
              notes: op.notes || '',
              shipmentCode: '',
            });
          }
          if (!warehouseFilter || op.toWarehouseId === warehouseFilter) {
            allEntries.push({
              key: `op-in-${op.id}-${l.itemId}`,
              date: op.date,
              sortKey: `${op.date}-op-${String(op.operationNumber).padStart(6, '0')}-2`,
              actionLabel: 'تحويل وارد',
              inQty: Math.abs(l.actualOrChangeQty),
              outQty: 0,
              purchasePrice: selectedItem.avgPurchasePrice,
              purchaseTotal: Math.abs(l.actualOrChangeQty) * selectedItem.avgPurchasePrice,
              salePrice: 0,
              saleTotal: 0,
              docNumber: op.operationNumber,
              reference: '',
              accountName: `من ${op.fromWarehouseName}`,
              warehouseName: op.toWarehouseName || op.fromWarehouseName,
              paymentLabel: '',
              notes: op.notes || '',
              shipmentCode: '',
            });
          }
        } else {
          if (warehouseFilter && op.fromWarehouseId !== warehouseFilter) continue;
          const diff = l.diffQty;
          if (diff === 0) continue;
          allEntries.push({
            key: `op-adj-${op.id}-${l.itemId}`,
            date: op.date,
            sortKey: `${op.date}-op-${String(op.operationNumber).padStart(6, '0')}`,
            actionLabel: op.type === 'count' ? 'جرد مخزن' : 'تسوية مخزن',
            inQty: diff > 0 ? diff : 0,
            outQty: diff < 0 ? Math.abs(diff) : 0,
            purchasePrice: selectedItem.avgPurchasePrice,
            purchaseTotal: diff * selectedItem.avgPurchasePrice,
            salePrice: 0,
            saleTotal: 0,
            docNumber: op.operationNumber,
            reference: '',
            accountName: op.notes || '',
            warehouseName: op.fromWarehouseName,
            paymentLabel: '',
            notes: op.notes || '',
            shipmentCode: '',
          });
        }
      }
    }

    allEntries.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

    // Calculate net changes from fromDate onwards so priorBalance matches actual opening/previous stock
    let netFromStart = 0;
    for (const e of allEntries) {
      if (e.date >= fromDate) {
        netFromStart += e.inQty - e.outQty;
      }
    }
    const priorBalance = serialFilter.trim() || shipmentFilter.trim() ? 0 : currentTotalStock - netFromStart;

    const inPeriod = allEntries.filter((e) => e.date >= fromDate && e.date <= toDate);
    let running = priorBalance;
    const rows = inPeriod.map((e) => {
      running = running + e.inQty - e.outQty;
      return { ...e, balance: running };
    });

    const totalIn = rows.reduce((s, r) => s + r.inQty, 0);
    const totalOut = rows.reduce((s, r) => s + r.outQty, 0);
    const totalPurchase = rows.reduce((s, r) => s + r.purchaseTotal, 0);
    const totalSale = rows.reduce((s, r) => s + r.saleTotal, 0);

    return {
      priorBalance,
      rows,
      totalIn,
      totalOut,
      totalPurchase,
      totalSale,
      endingBalance: running,
    };
  }, [db, selectedItem, warehouseFilter, fromDate, toDate, serialFilter, shipmentFilter]);

  // In/Out summary report rows (تقرير المخزون الوارد والمنصرف)
  const inOutRows = useMemo(() => {
    if (!db) return [];
    return db.items
      .filter((i) => !i.isService)
      .map((itm) => {
        const currentStock = warehouseFilter
          ? itm.stockByWarehouse[warehouseFilter] ?? 0
          : Object.values(itm.stockByWarehouse).reduce((a, b) => a + b, 0);

        let periodIn = 0;
        let periodOut = 0;
        let netFromStartToNow = 0;

        for (const inv of db.invoices) {
          if (inv.type === 'transfer') {
            for (const l of inv.lines) {
              if (l.itemId !== itm.id) continue;
              const qty = l.quantity * l.unitRatio;
              let delta = 0;
              let inDelta = 0;
              let outDelta = 0;
              if (!warehouseFilter) {
                delta = 0;
              } else if (inv.warehouseId === warehouseFilter) {
                outDelta = qty;
                delta = -qty;
              } else if (inv.toWarehouseId === warehouseFilter) {
                inDelta = qty;
                delta = qty;
              }
              if (inv.date >= fromDate) netFromStartToNow += delta;
              if (inv.date >= fromDate && inv.date <= toDate) {
                periodIn += inDelta;
                periodOut += outDelta;
              }
            }
            continue;
          }
          if (warehouseFilter && inv.warehouseId !== warehouseFilter) continue;
          for (const l of inv.lines) {
            if (l.itemId !== itm.id) continue;
            const qty = l.quantity * l.unitRatio;
            if (inv.type === 'stock_count') {
              const delta = qty - (l.availableQty ?? 0);
              if (inv.date >= fromDate) netFromStartToNow += delta;
              if (inv.date >= fromDate && inv.date <= toDate) {
                if (delta > 0) periodIn += delta;
                if (delta < 0) periodOut += Math.abs(delta);
              }
              continue;
            }
            const isIn = inv.type === 'purchase' || inv.type === 'sale_return';
            const isOut = inv.type === 'sale' || inv.type === 'purchase_return';
            if (!isIn && !isOut) continue;

            if (inv.date >= fromDate) {
              netFromStartToNow += isIn ? qty : -qty;
            }
            if (inv.date >= fromDate && inv.date <= toDate) {
              if (isIn) periodIn += qty;
              if (isOut) periodOut += qty;
            }
          }
        }

        for (const op of db.stockOperations) {
          for (const l of op.lines) {
            if (l.itemId !== itm.id) continue;
            let delta = 0;
            let inDelta = 0;
            let outDelta = 0;
            if (op.type === 'transfer') {
              if (!warehouseFilter) {
                delta = 0;
              } else if (op.fromWarehouseId === warehouseFilter) {
                outDelta = Math.abs(l.actualOrChangeQty);
                delta = -outDelta;
              } else if (op.toWarehouseId === warehouseFilter) {
                inDelta = Math.abs(l.actualOrChangeQty);
                delta = inDelta;
              }
            } else {
              if (warehouseFilter && op.fromWarehouseId !== warehouseFilter) continue;
              delta = l.diffQty;
              if (delta > 0) inDelta = delta;
              if (delta < 0) outDelta = Math.abs(delta);
            }

            if (op.date >= fromDate) netFromStartToNow += delta;
            if (op.date >= fromDate && op.date <= toDate) {
              periodIn += inDelta;
              periodOut += outDelta;
            }
          }
        }

        const priorBalance = currentStock - netFromStartToNow;
        const endingBalance = priorBalance + periodIn - periodOut;

        return {
          item: itm,
          priorBalance,
          periodIn,
          periodOut,
          endingBalance,
        };
      });
  }, [db, warehouseFilter, fromDate, toDate]);

  if (!db || !perms) return null;

  if (reportType === 'hub') {
    return <ReportsHubView tabId={tabId} />;
  }

  if (reportType === 'owner_dashboard') {
    return <OwnerProfitDashboardView tabId={tabId} />;
  }

  if (reportType === 'period_detailed') {
    return <PeriodDetailedReportView tabId={tabId} />;
  }

  if (reportType === 'purchase_analysis') {
    return <AnalysisReportView tabId={tabId} mode="purchase" />;
  }

  if (reportType === 'sales_analysis') {
    return <AnalysisReportView tabId={tabId} mode="sales" />;
  }

  if (reportType === 'items_period_summary') {
    return <ItemsPeriodSummaryReportView tabId={tabId} />;
  }

  if (reportType === 'partners_report') {
    return <PartnersReportView tabId={tabId} />;
  }

  if (reportType === 'partners_investment_status') {
    return (
      <PartnersInvestmentStatusReportView
        tabId={tabId}
        initialPartnerId={initialPartnerId}
      />
    );
  }

  if (reportType === 'egypt_taxes') {
    return <EgyptTaxReportView tabId={tabId} />;
  }

  if (reportType === 'credit_due_report') {
    return <CreditDueReportView tabId={tabId} />;
  }

  if (reportType === 'inventory_count') {
    return <InventoryCountReportView tabId={tabId} />;
  }

  const selectedMovementEntry = movementData.rows.find((r) => r.key === selectedMovementKey) || null;
  const activeWarehouseName = warehouseFilter
    ? db.warehouses.find((w) => w.id === warehouseFilter)?.name || ''
    : 'جميع المخازن';

  // ==================== SAHL DAILY ACTIVITY REPORT (`تقرير الحركة اليومية`) ====================
  if (reportType === 'daily') {
    const summarizeInv = (type: InvoiceType, negativeDisplay = false) => {
      const list = dailyInvoices.filter((i) => i.type === type);
      const rawTotal = list.reduce((s, i) => s + i.netTotal, 0);
      const rawCash = list.filter((i) => i.paymentMethod === 'cash').reduce((s, i) => s + i.netTotal, 0);
      const rawCredit = list.filter((i) => i.paymentMethod === 'credit').reduce((s, i) => s + i.netTotal, 0);
      const sign = negativeDisplay ? -1 : 1;
      return {
        count: list.length,
        total: rawTotal ? rawTotal * sign : 0,
        cash: rawCash ? rawCash * sign : 0,
        credit: rawCredit ? rawCredit * sign : 0,
      };
    };

    const saleSummary = summarizeInv('sale', false);
    const saleReturnSummary = summarizeInv('sale_return', true);
    const purchaseSummary = summarizeInv('purchase', false);
    const purchaseReturnSummary = summarizeInv('purchase_return', true);
    const paymentList = dailyTreasury.filter((t) => t.type === 'payment');
    const receiptList = dailyTreasury.filter((t) => t.type === 'receipt');
    const paymentTotal = paymentList.reduce((s, t) => s + t.amount, 0);
    const receiptTotal = receiptList.reduce((s, t) => s + t.amount, 0);

    const summaryRows: Array<{
      label: string;
      count: number;
      total: number;
      cash: number | null;
      credit: number | null;
    }> = [
      { label: 'بيع', ...saleSummary },
      { label: 'مرتجع بيع', ...saleReturnSummary },
      { label: 'شراء', ...purchaseSummary },
      { label: 'مرتجع شراء', ...purchaseReturnSummary },
      { label: 'صرف', count: paymentList.length, total: paymentTotal, cash: null, credit: null },
      { label: 'قبض', count: receiptList.length, total: receiptTotal, cash: null, credit: null },
    ];

    const getInvoiceLinesForTab = (invType: InvoiceType) => {
      const invs = dailyInvoices.filter((i) => i.type === invType);
      const flatLines: Array<{
        key: string;
        invoiceId: string;
        invoiceType: InvoiceType;
        invoiceNumber: number;
        date: string;
        time: string;
        itemCodeNumber: number;
        itemCode1: string;
        itemName: string;
        unitName: string;
        quantity: number;
        price: number;
        discountAmount: number;
        total: number;
        costTotal: number;
        accountName: string;
        warehouseName: string;
        safeName: string;
        cashLabel: string;
        reference: string;
        salesRepName: string;
      }> = [];

      for (const inv of invs) {
        const timeStr = inv.createdAt
          ? new Date(inv.createdAt).toLocaleTimeString('ar-EG', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          : '';
        for (const l of inv.lines) {
          const itemObj = db.items.find((it) => it.id === l.itemId);
          flatLines.push({
            key: `${inv.id}-${l.id}`,
            invoiceId: inv.id,
            invoiceType: inv.type,
            invoiceNumber: inv.invoiceNumber,
            date: inv.date,
            time: timeStr,
            itemCodeNumber: l.itemCodeNumber,
            itemCode1: itemObj?.itemCode1 || '',
            itemName: l.itemName,
            unitName: l.unitName,
            quantity: l.quantity,
            price: l.price,
            discountAmount: l.discountAmount,
            total: l.total,
            costTotal: l.costAtSale * l.quantity,
            accountName: inv.accountName || '',
            warehouseName: inv.warehouseName,
            safeName: inv.safeName,
            cashLabel: inv.type === 'quote' ? 'عرض أسعار' : inv.paymentMethod === 'cash' ? 'نقدية' : 'آجل',
            reference: inv.reference || '',
            salesRepName: inv.salesRepName || '',
          });
        }
      }

      const grossTotal = invs.reduce((s, i) => s + i.subtotal, 0);
      const discountTotal = invs.reduce((s, i) => s + i.discountAmount, 0);
      const netTotal = invs.reduce((s, i) => s + i.netTotal, 0);
      const cogsTotal = flatLines.reduce((s, l) => s + l.costTotal, 0);
      const profitTotal = netTotal - cogsTotal;

      return { flatLines, grossTotal, discountTotal, netTotal, cogsTotal, profitTotal };
    };

    const stockCountRows = [
      ...dailyInvoices
        .filter((inv) => inv.type === 'stock_count')
        .flatMap((inv) =>
          inv.lines.map((l, i) => {
            const actual = l.quantity * (l.unitRatio || 1);
            const sys = l.availableQty ?? 0;
            return {
              key: `inv-${inv.id}-${l.id}-${i}`,
              date: inv.date,
              operationNumber: inv.invoiceNumber,
              warehouseName: inv.warehouseName,
              itemCodeNumber: l.itemCodeNumber,
              itemName: l.itemName,
              systemQty: sys,
              actualQty: actual,
              diffQty: actual - sys,
              notes: inv.notes || '',
              username: inv.username,
              invoiceId: inv.id as string | undefined,
            };
          })
        ),
      ...dailyStockOps
        .filter((op) => op.type === 'count')
        .flatMap((op) =>
          op.lines.map((l, i) => ({
            key: `${op.id}-${l.itemId}-${i}`,
            date: op.date,
            operationNumber: op.operationNumber,
            warehouseName: op.fromWarehouseName,
            itemCodeNumber: db.items.find((it) => it.id === l.itemId)?.codeNumber ?? '',
            itemName: l.itemName,
            systemQty: l.systemQty,
            actualQty: l.actualOrChangeQty,
            diffQty: l.diffQty,
            notes: op.notes || '',
            username: op.username,
            invoiceId: undefined as string | undefined,
          }))
        ),
    ];

    const stockTransferRows = [
      ...dailyInvoices
        .filter((inv) => inv.type === 'transfer')
        .flatMap((inv) =>
          inv.lines.map((l, i) => ({
            key: `inv-${inv.id}-${l.id}-${i}`,
            date: inv.date,
            operationNumber: inv.invoiceNumber,
            fromWarehouseName: inv.warehouseName,
            toWarehouseName: inv.toWarehouseName || '',
            itemCodeNumber: l.itemCodeNumber,
            itemName: l.itemName,
            qty: l.quantity,
            notes: inv.notes || '',
            username: inv.username,
            invoiceId: inv.id,
          }))
        ),
      ...dailyStockOps
        .filter((op) => op.type === 'transfer')
        .flatMap((op) =>
          op.lines.map((l, i) => ({
            key: `${op.id}-${l.itemId}-${i}`,
            date: op.date,
            operationNumber: op.operationNumber,
            fromWarehouseName: op.fromWarehouseName,
            toWarehouseName: op.toWarehouseName || '',
            itemCodeNumber: db.items.find((it) => it.id === l.itemId)?.codeNumber ?? '',
            itemName: l.itemName,
            qty: Math.abs(l.actualOrChangeQty),
            notes: op.notes || '',
            username: op.username,
            invoiceId: undefined as string | undefined,
          }))
        ),
    ];

    const exportDailyReportToExcel = () => {
      const renderInvSection = (title: string, invType: InvoiceType, priceHeader: string) => {
        const data = getInvoiceLinesForTab(invType);
        if (data.flatLines.length === 0) return '';
        const rowsHtml = data.flatLines
          .map(
            (r, i) => `
            <tr>
              <td style="border:1px solid #999;padding:4px;text-align:center;">${i + 1}</td>
              <td style="border:1px solid #999;padding:4px;text-align:center;">${formatDisplayDate(r.date)}</td>
              <td style="border:1px solid #999;padding:4px;text-align:center;">${r.itemCodeNumber}</td>
              <td style="border:1px solid #999;padding:4px;text-align:center;">${r.itemCode1}</td>
              <td style="border:1px solid #999;padding:4px;">${r.itemName}</td>
              <td style="border:1px solid #999;padding:4px;text-align:center;">${r.unitName}</td>
              <td style="border:1px solid #999;padding:4px;text-align:center;">${r.quantity}</td>
              <td style="border:1px solid #999;padding:4px;text-align:center;">${r.price.toFixed(2)}</td>
              <td style="border:1px solid #999;padding:4px;text-align:center;">${r.discountAmount.toFixed(2)}</td>
              <td style="border:1px solid #999;padding:4px;text-align:center;">${r.total.toFixed(2)}</td>
              <td style="border:1px solid #999;padding:4px;text-align:center;">${r.invoiceNumber}</td>
              <td style="border:1px solid #999;padding:4px;text-align:center;">${r.reference}</td>
              <td style="border:1px solid #999;padding:4px;">${r.accountName}</td>
              <td style="border:1px solid #999;padding:4px;">${r.salesRepName}</td>
            </tr>`
          )
          .join('');
        return `
          <tr><td colspan="14" style="height:14px;"></td></tr>
          <tr><td colspan="14" style="font-size:18px;font-weight:bold;">${title}</td></tr>
          <tr style="background:#f3f4f6;font-weight:bold;">
            <th style="border:1px solid #333;padding:5px;">م</th>
            <th style="border:1px solid #333;padding:5px;">التاريخ</th>
            <th style="border:1px solid #333;padding:5px;">رقم الصنف</th>
            <th style="border:1px solid #333;padding:5px;">كود الصنف</th>
            <th style="border:1px solid #333;padding:5px;">اسم الصنف</th>
            <th style="border:1px solid #333;padding:5px;">الوحدة</th>
            <th style="border:1px solid #333;padding:5px;">الكمية</th>
            <th style="border:1px solid #333;padding:5px;">${priceHeader}</th>
            <th style="border:1px solid #333;padding:5px;">خصم</th>
            <th style="border:1px solid #333;padding:5px;">الإجمالى</th>
            <th style="border:1px solid #333;padding:5px;">فاتورة</th>
            <th style="border:1px solid #333;padding:5px;">المرجع</th>
            <th style="border:1px solid #333;padding:5px;">الحساب</th>
            <th style="border:1px solid #333;padding:5px;">المندوب</th>
          </tr>
          ${rowsHtml}
        `;
      };

      const summaryHtml = summaryRows
        .map(
          (r) => `
          <tr>
            <td style="border:1px solid #999;padding:5px;font-weight:bold;">${r.label}</td>
            <td style="border:1px solid #999;padding:5px;text-align:center;">${r.count}</td>
            <td style="border:1px solid #999;padding:5px;text-align:center;">${r.total}</td>
            <td style="border:1px solid #999;padding:5px;text-align:center;">${r.cash ?? ''}</td>
            <td style="border:1px solid #999;padding:5px;text-align:center;">${r.credit ?? ''}</td>
          </tr>`
        )
        .join('');

      const html = `
        <html dir="rtl" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
          <head><meta charset="UTF-8" /></head>
          <body style="font-family:Tahoma,Arial,sans-serif;direction:rtl;">
            <table style="border-collapse:collapse;">
              <tr><td colspan="6" style="font-size:22px;font-weight:bold;">تقرير الحركة اليومية</td></tr>
              <tr>
                <td style="font-weight:bold;">التاريخ</td>
                <td colspan="5">من ${formatDisplayDate(fromDate)} حتى ${formatDisplayDate(toDate)}</td>
              </tr>
              <tr><td colspan="6" style="height:12px;"></td></tr>
              <tr><td colspan="5" style="font-size:18px;font-weight:bold;">ملخص الفترة</td></tr>
              <tr style="background:#f3f4f6;font-weight:bold;">
                <th style="border:1px solid #333;padding:5px;">بيان</th>
                <th style="border:1px solid #333;padding:5px;">عدد الفواتير</th>
                <th style="border:1px solid #333;padding:5px;">الإجمالى</th>
                <th style="border:1px solid #333;padding:5px;">نقدى</th>
                <th style="border:1px solid #333;padding:5px;">آجل</th>
              </tr>
              ${summaryHtml}
              ${renderInvSection('بيع', 'sale', 'سعر البيع')}
              ${renderInvSection('مرتجع بيع', 'sale_return', 'سعر البيع')}
              ${renderInvSection('عرض أسعار', 'quote', 'سعر البيع')}
              ${renderInvSection('شراء', 'purchase', 'سعر الشراء')}
              ${renderInvSection('مرتجع شراء', 'purchase_return', 'سعر الشراء')}
            </table>
          </body>
        </html>
      `;

      const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `تقرير-الحركة-اليومية-${fromDate}.xls`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    };

    const dailyTabs: Array<{
      id: typeof dailySubTab;
      label: string;
    }> = [
      { id: 'summary', label: 'ملخص' },
      { id: 'sale', label: 'بيع' },
      { id: 'sale_return', label: 'مرتجع بيع' },
      { id: 'quote', label: 'عرض أسعار' },
      { id: 'purchase', label: 'شراء' },
      { id: 'purchase_return', label: 'مرتجع شراء' },
      { id: 'payment', label: 'صرف' },
      { id: 'receipt', label: 'قبض' },
      { id: 'count', label: 'جرد مخزن' },
      { id: 'transfer', label: 'تحويل لمخزن' },
    ];

    const isInvTab =
      dailySubTab === 'sale' ||
      dailySubTab === 'sale_return' ||
      dailySubTab === 'quote' ||
      dailySubTab === 'purchase' ||
      dailySubTab === 'purchase_return';

    const invTabData = isInvTab ? getInvoiceLinesForTab(dailySubTab as InvoiceType) : null;
    const isPurchaseTab = dailySubTab === 'purchase' || dailySubTab === 'purchase_return';
    const isSalesSideTab = dailySubTab === 'sale' || dailySubTab === 'sale_return';

    return (
      <div className="flex-1 bg-white flex flex-col overflow-hidden p-4 gap-3">
        {/* Top Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#00A2E8]">تقرير الحركة اليومية</h1>
          <button
            type="button"
            onClick={() => closeTab(tabId)}
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer"
          >
            <Power className="w-4 h-4 text-rose-600" />
            <span>إغلاق</span>
          </button>
        </div>

        {/* Filter Bar matching Screenshot 2_56456e5e.jpg */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start text-xs">
          <div className="lg:col-span-8 space-y-2">
            {/* Row 1: Period + From Date + To Date */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <select
                  value={periodPreset}
                  onChange={(e) => applyPeriodPreset(e.target.value as 'today' | 'month' | 'all' | 'custom')}
                  className="border border-slate-400 px-2.5 py-1 bg-white w-28 font-semibold"
                >
                  <option value="today">اليوم</option>
                  <option value="month">الشهر الحالى</option>
                  <option value="all">كل الفترات</option>
                  <option value="custom">مخصص</option>
                </select>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setPeriodPreset('custom');
                    setFromDate(e.target.value);
                  }}
                  className="border border-slate-400 px-2 py-1 bg-white font-mono-num"
                />
              </div>

              <div className="flex items-center gap-2">
                <label className="font-bold text-slate-700">إلى التاريخ</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setPeriodPreset('custom');
                    setToDate(e.target.value);
                  }}
                  className="border border-slate-400 px-2 py-1 bg-white font-mono-num"
                />
              </div>
            </div>

            {/* Row 2: Warehouse + Safe */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-1.5">
                <label className="font-bold text-slate-700 w-14">المخزن</label>
                <select
                  value={warehouseFilter}
                  onChange={(e) => setWarehouseFilter(e.target.value)}
                  className="border border-slate-400 px-2.5 py-1 bg-white min-w-[170px]"
                >
                  <option value=""></option>
                  {db.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setWarehouseFilter('')}
                  title="مسح اختيار المخزن"
                  className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5 text-slate-600" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <label className="font-bold text-slate-700 w-14">الخزينة</label>
                <select
                  value={safeFilter}
                  onChange={(e) => setSafeFilter(e.target.value)}
                  className="border border-slate-400 px-2.5 py-1 bg-white min-w-[170px]"
                >
                  <option value=""></option>
                  {db.safes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setSafeFilter('')}
                  title="مسح اختيار الخزينة"
                  className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5 text-slate-600" />
                </button>
              </div>
            </div>
          </div>

          {/* Left Controls: Show Report + Print + Excel */}
          <div className="lg:col-span-4 flex flex-col items-start lg:items-end gap-2">
            <button
              type="button"
              onClick={() => setRefreshNonce((n) => n + 1)}
              className="w-full sm:w-[220px] bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-3 text-sm font-bold flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <Search className="w-5 h-5 text-slate-700" />
              <span>عرض التقرير</span>
            </button>
            <div className="w-full sm:w-[220px] grid grid-cols-12 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  showToast('جارى الطباعة', 'info');
                  triggerReliablePrint({
                    title: 'تقرير الحركة اليومية',
                    filename: `daily-report-${new Date().toISOString().slice(0, 10)}.html`,
                    showToast,
                  });
                }}
                className="col-span-8 bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-2 px-3 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-slate-600" />
                <span>طباعة</span>
              </button>
              <button
                type="button"
                onClick={exportDailyReportToExcel}
                title="تصدير لإكسل"
                className="col-span-4 bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-2 flex items-center justify-center cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
              </button>
            </div>
          </div>
        </div>

        {/* 10 Sub-Tabs Strip matching Screenshot 2_56456e5e.jpg */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex flex-wrap items-end gap-1 border-b border-slate-300 px-1">
            {dailyTabs.map((t) => {
              const active = dailySubTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setDailySubTab(t.id);
                    setSelectedDailyRowKey(null);
                  }}
                  className={`px-4 py-1.5 text-xs font-bold border border-b-0 rounded-t-md cursor-pointer transition-colors ${
                    active
                      ? 'bg-white text-slate-900 border-slate-300 -mb-px pb-2 z-10'
                      : 'bg-[#E2E8F0] hover:bg-[#CBD5E1] text-slate-700 border-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 border border-t-0 border-slate-300 bg-white flex flex-col overflow-hidden p-3 gap-2">
            {/* TAB 1: ملخص (Summary Matrix) */}
            {dailySubTab === 'summary' && (
              <div className="flex-1 overflow-auto flex items-start justify-center pt-6">
                <div className="w-full max-w-3xl">
                  <div className="grid grid-cols-5 gap-3 text-center text-sm font-bold mb-3">
                    <div />
                    <div className="bg-[#12A154] text-white py-2">عدد الفواتير</div>
                    <div className="bg-[#12A154] text-white py-2">الإجمالى</div>
                    <div className="bg-[#12A154] text-white py-2">نقدى</div>
                    <div className="bg-[#12A154] text-white py-2">آجل</div>
                  </div>
                  <div className="space-y-2.5">
                    {summaryRows.map((row) => (
                      <div key={row.label} className="grid grid-cols-5 gap-3 items-center text-sm">
                        <div className="text-right font-bold text-[#12A154] pr-2 text-base">{row.label}</div>
                        <div className="bg-[#EFEFEF] py-2 text-center font-mono-num font-bold text-slate-900">
                          {row.count}
                        </div>
                        <div className="bg-[#EFEFEF] py-2 text-center font-mono-num font-bold text-slate-900">
                          {formatMoney(row.total)}
                        </div>
                        {row.cash !== null ? (
                          <div className="bg-[#EFEFEF] py-2 text-center font-mono-num font-bold text-slate-900">
                            {formatMoney(row.cash)}
                          </div>
                        ) : (
                          <div />
                        )}
                        {row.credit !== null ? (
                          <div className="bg-[#EFEFEF] py-2 text-center font-mono-num font-bold text-slate-900">
                            {formatMoney(row.credit)}
                          </div>
                        ) : (
                          <div />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TABS 2..6: بيع / مرتجع بيع / عرض أسعار / شراء / مرتجع شراء */}
            {isInvTab && invTabData && (
              <>
                <div className="flex-1 overflow-auto border border-slate-300">
                  <table className="w-full text-xs border-collapse whitespace-nowrap">
                    <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                      <tr>
                        <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                        <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                        <th className="p-2 border-l border-slate-200 text-center">الوقت</th>
                        <th className="p-2 border-l border-slate-200 text-center">رقم الصنف</th>
                        <th className="p-2 border-l border-slate-200 text-center">كود الصنف</th>
                        <th className="p-2 border-l border-slate-200 text-right min-w-[160px]">اسم الصنف</th>
                        <th className="p-2 border-l border-slate-200 text-center">الوحدة</th>
                        <th className="p-2 border-l border-slate-200 text-center">كمية</th>
                        <th className="p-2 border-l border-slate-200 text-center">
                          {isPurchaseTab ? 'سعر الشراء' : 'سعر البيع'}
                        </th>
                        <th className="p-2 border-l border-slate-200 text-center">الخصم</th>
                        <th className="p-2 border-l border-slate-200 text-center">الإجمالى</th>
                        <th className="p-2 border-l border-slate-200 text-right">الحساب</th>
                        <th className="p-2 border-l border-slate-200 text-center">المخزن</th>
                        <th className="p-2 border-l border-slate-200 text-center">الخزينة</th>
                        <th className="p-2 border-l border-slate-200 text-center">كاش</th>
                        <th className="p-2 border-l border-slate-200 text-center">رقم الفاتورة</th>
                        <th className="p-2 border-l border-slate-200 text-center">المرجع</th>
                        <th className="p-2 text-right">المندوب</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invTabData.flatLines.length === 0 ? (
                        <tr>
                          <td colSpan={18} className="p-10 text-center text-slate-400">
                            لا توجد حركات فى هذه الفترة
                          </td>
                        </tr>
                      ) : (
                        invTabData.flatLines.map((row, idx) => {
                          const isSel = selectedDailyRowKey === row.key;
                          return (
                            <tr
                              key={row.key}
                              onClick={() => setSelectedDailyRowKey(row.key)}
                              onDoubleClick={() =>
                                openTab(
                                  'invoice',
                                  `${getInvoiceTypeLabel(row.invoiceType)} | ${row.invoiceNumber}`,
                                  { invoiceType: row.invoiceType, invoiceId: row.invoiceId },
                                  false
                                )
                              }
                              title="انقر مرتين لفتح الفاتورة"
                              className={`cursor-pointer border-b border-slate-200 ${
                                isSel
                                  ? 'bg-[#1BB161] text-slate-950 font-semibold'
                                  : idx % 2 === 0
                                    ? 'bg-white hover:bg-emerald-50'
                                    : 'bg-slate-50 hover:bg-emerald-50'
                              }`}
                            >
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                                {formatDisplayDate(row.date)}
                              </td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{row.time}</td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                                {row.itemCodeNumber}
                              </td>
                              <td className="p-1.5 border-l border-slate-200 text-center">{row.itemCode1}</td>
                              <td className="p-1.5 border-l border-slate-200 text-right font-semibold">
                                {row.itemName}
                              </td>
                              <td className="p-1.5 border-l border-slate-200 text-center">{row.unitName}</td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                                {formatMoney(row.quantity)}
                              </td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                                {formatMoney(row.price)}
                              </td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                                {formatMoney(row.discountAmount)}
                              </td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold">
                                {formatMoney(row.total)}
                              </td>
                              <td className="p-1.5 border-l border-slate-200 text-right">{row.accountName}</td>
                              <td className="p-1.5 border-l border-slate-200 text-center">{row.warehouseName}</td>
                              <td className="p-1.5 border-l border-slate-200 text-center">{row.safeName}</td>
                              <td className="p-1.5 border-l border-slate-200 text-center">{row.cashLabel}</td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                                {row.invoiceNumber}
                              </td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                                {row.reference}
                              </td>
                              <td className="p-1.5 text-right">{row.salesRepName}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Bottom Footer Totals matching Screenshots 3_fd14f64c.jpg & 4_f5126efd.jpg */}
                <div className="flex flex-wrap items-center justify-start gap-4 pt-1 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-700">الإجمالى</span>
                    <span className="bg-slate-200 border border-slate-300 px-4 py-1 font-mono-num font-bold min-w-[90px] text-center">
                      {formatMoney(invTabData.grossTotal)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-700">الخصم</span>
                    <span className="bg-slate-200 border border-slate-300 px-4 py-1 font-mono-num font-bold min-w-[70px] text-center">
                      {formatMoney(invTabData.discountTotal)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-700">الصافى</span>
                    <span className="bg-slate-200 border border-slate-300 px-4 py-1 font-mono-num font-bold min-w-[90px] text-center">
                      {formatMoney(invTabData.netTotal)}
                    </span>
                  </div>
                  {isSalesSideTab && perms.general.advancedReports && perms.items.canViewPurchaseCost && (
                    <>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-700">تكلفة المبيعات</span>
                        <span className="bg-slate-200 border border-slate-300 px-4 py-1 font-mono-num font-bold min-w-[90px] text-center">
                          {formatMoney(invTabData.cogsTotal)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-700">الربح</span>
                        <span className="bg-slate-200 border border-slate-300 px-4 py-1 font-mono-num font-bold min-w-[90px] text-center">
                          {formatMoney(invTabData.profitTotal)}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </>
            )}

            {/* TABS 7 & 8: صرف / قبض */}
            {(dailySubTab === 'payment' || dailySubTab === 'receipt') && (
              <>
                <div className="flex-1 overflow-auto border border-slate-300">
                  <table className="w-full text-xs border-collapse whitespace-nowrap">
                    <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                      <tr>
                        <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                        <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                        <th className="p-2 border-l border-slate-200 text-center">الوقت</th>
                        <th className="p-2 border-l border-slate-200 text-center">رقم الحركة</th>
                        <th className="p-2 border-l border-slate-200 text-right">الحساب</th>
                        <th className="p-2 border-l border-slate-200 text-center">البند</th>
                        <th className="p-2 border-l border-slate-200 text-center">الخزينة</th>
                        <th className="p-2 border-l border-slate-200 text-center">المبلغ</th>
                        <th className="p-2 border-l border-slate-200 text-center">المرجع</th>
                        <th className="p-2 border-l border-slate-200 text-right">ملاحظات</th>
                        <th className="p-2 text-center">المستخدم</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(dailySubTab === 'payment' ? paymentList : receiptList).length === 0 ? (
                        <tr>
                          <td colSpan={11} className="p-10 text-center text-slate-400">
                            لا توجد حركات فى هذه الفترة
                          </td>
                        </tr>
                      ) : (
                        (dailySubTab === 'payment' ? paymentList : receiptList).map((tr, idx) => {
                          const isSel = selectedDailyRowKey === tr.id;
                          return (
                            <tr
                              key={tr.id}
                              onClick={() => setSelectedDailyRowKey(tr.id)}
                              className={`cursor-pointer border-b border-slate-200 ${
                                isSel
                                  ? 'bg-[#1BB161] text-slate-950 font-semibold'
                                  : idx % 2 === 0
                                    ? 'bg-white hover:bg-emerald-50'
                                    : 'bg-slate-50 hover:bg-emerald-50'
                              }`}
                            >
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                                {formatDisplayDate(tr.date)}
                              </td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{tr.time}</td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                                {tr.movementNumber}
                              </td>
                              <td className="p-1.5 border-l border-slate-200 text-right font-semibold">
                                {tr.accountName || '-'}
                              </td>
                              <td className="p-1.5 border-l border-slate-200 text-center">{tr.category || '-'}</td>
                              <td className="p-1.5 border-l border-slate-200 text-center">{tr.safeName}</td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold">
                                {formatMoney(tr.amount)}
                              </td>
                              <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                                {tr.reference || ''}
                              </td>
                              <td className="p-1.5 border-l border-slate-200 text-right">{tr.notes || ''}</td>
                              <td className="p-1.5 text-center">{tr.username}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-700">الإجمالى</span>
                    <span className="bg-slate-200 border border-slate-300 px-4 py-1 font-mono-num font-bold min-w-[90px] text-center">
                      {formatMoney(dailySubTab === 'payment' ? paymentTotal : receiptTotal)}
                    </span>
                  </div>
                </div>
              </>
            )}

            {/* TAB 9: جرد مخزن */}
            {dailySubTab === 'count' && (
              <div className="flex-1 overflow-auto border border-slate-300">
                <table className="w-full text-xs border-collapse whitespace-nowrap">
                  <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                    <tr>
                      <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                      <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                      <th className="p-2 border-l border-slate-200 text-center">رقم العملية</th>
                      <th className="p-2 border-l border-slate-200 text-center">المخزن</th>
                      <th className="p-2 border-l border-slate-200 text-center">رقم الصنف</th>
                      <th className="p-2 border-l border-slate-200 text-right">اسم الصنف</th>
                      <th className="p-2 border-l border-slate-200 text-center">الرصيد الدفترى</th>
                      <th className="p-2 border-l border-slate-200 text-center">الرصيد الفعلى</th>
                      <th className="p-2 border-l border-slate-200 text-center">الفرق</th>
                      <th className="p-2 border-l border-slate-200 text-right">ملاحظات</th>
                      <th className="p-2 text-center">المستخدم</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stockCountRows.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="p-10 text-center text-slate-400">
                          لا توجد عمليات جرد مخزن فى هذه الفترة
                        </td>
                      </tr>
                    ) : (
                      stockCountRows.map((r, idx) => (
                        <tr
                          key={r.key}
                          onClick={() => setSelectedDailyRowKey(r.key)}
                          onDoubleClick={() =>
                            r.invoiceId &&
                            openTab(
                              'invoice',
                              `جرد مخزن | ${r.operationNumber}`,
                              { invoiceType: 'stock_count', invoiceId: r.invoiceId },
                              false
                            )
                          }
                          className={`cursor-pointer border-b border-slate-200 ${
                            selectedDailyRowKey === r.key
                              ? 'bg-[#1BB161] text-slate-950 font-semibold'
                              : idx % 2 === 0
                                ? 'bg-white hover:bg-emerald-50'
                                : 'bg-slate-50 hover:bg-emerald-50'
                          }`}
                        >
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {formatDisplayDate(r.date)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {r.operationNumber}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center">{r.warehouseName}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {r.itemCodeNumber}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-right font-semibold">{r.itemName}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {formatMoney(r.systemQty)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {formatMoney(r.actualQty)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold">
                            {formatMoney(r.diffQty)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-right">{r.notes}</td>
                          <td className="p-1.5 text-center">{r.username}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* TAB 10: تحويل لمخزن */}
            {dailySubTab === 'transfer' && (
              <div className="flex-1 overflow-auto border border-slate-300">
                <table className="w-full text-xs border-collapse whitespace-nowrap">
                  <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                    <tr>
                      <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                      <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                      <th className="p-2 border-l border-slate-200 text-center">رقم العملية</th>
                      <th className="p-2 border-l border-slate-200 text-center">من مخزن</th>
                      <th className="p-2 border-l border-slate-200 text-center">إلى مخزن</th>
                      <th className="p-2 border-l border-slate-200 text-center">رقم الصنف</th>
                      <th className="p-2 border-l border-slate-200 text-right">اسم الصنف</th>
                      <th className="p-2 border-l border-slate-200 text-center">الكمية المحولة</th>
                      <th className="p-2 border-l border-slate-200 text-right">ملاحظات</th>
                      <th className="p-2 text-center">المستخدم</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stockTransferRows.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="p-10 text-center text-slate-400">
                          لا توجد عمليات تحويل بين المخازن فى هذه الفترة
                        </td>
                      </tr>
                    ) : (
                      stockTransferRows.map((r, idx) => (
                        <tr
                          key={r.key}
                          onClick={() => setSelectedDailyRowKey(r.key)}
                          onDoubleClick={() =>
                            r.invoiceId &&
                            openTab(
                              'invoice',
                              `تحويل لمخزن | ${r.operationNumber}`,
                              { invoiceType: 'transfer', invoiceId: r.invoiceId },
                              false
                            )
                          }
                          className={`cursor-pointer border-b border-slate-200 ${
                            selectedDailyRowKey === r.key
                              ? 'bg-[#1BB161] text-slate-950 font-semibold'
                              : idx % 2 === 0
                                ? 'bg-white hover:bg-emerald-50'
                                : 'bg-slate-50 hover:bg-emerald-50'
                          }`}
                        >
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {formatDisplayDate(r.date)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {r.operationNumber}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center">{r.fromWarehouseName}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center">{r.toWarehouseName}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {r.itemCodeNumber}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-right font-semibold">{r.itemName}</td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold">
                            {formatMoney(r.qty)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-right">{r.notes}</td>
                          <td className="p-1.5 text-center">{r.username}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== SAHL STOCK VALUE REPORT (`تقرير بضاعة مخزن`) ====================
  if (reportType === 'stock_value') {
    const totalQtySum = stockValueRows.reduce((s, r) => s + r.qty, 0);
    const totalCostSum = stockValueRows.reduce((s, r) => s + r.totalCost, 0);
    const selectedStockRow =
      stockValueRows.find((r) => r.item.id === selectedStockItemId) || stockValueRows[0] || null;

    return (
      <div className="flex-1 bg-white flex flex-col overflow-hidden p-4 gap-3">
        {/* Top Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#00A2E8]">تقرير بضاعة مخزن</h1>
          <button
            type="button"
            onClick={() => closeTab(tabId)}
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer"
          >
            <Power className="w-4 h-4 text-rose-600" />
            <span>إغلاق</span>
          </button>
        </div>

        {/* Filter Bar matching Screenshot 6_e6a68584.jpg & 15_80d15865.jpg */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end text-xs">
          <div className="lg:col-span-7 space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <label className="font-bold text-slate-700 w-14">المخزن</label>
                <select
                  value={warehouseFilter}
                  onChange={(e) => setWarehouseFilter(e.target.value)}
                  className="border border-slate-400 px-2.5 py-1 bg-white min-w-[160px]"
                >
                  <option value="">جميع المخازن</option>
                  {db.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setWarehouseFilter('')}
                  title="مسح اختيار المخزن"
                  className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5 text-slate-600" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <label className="font-bold text-slate-700">التاريخ</label>
                <input
                  type="date"
                  value={asOfDate}
                  onChange={(e) => setAsOfDate(e.target.value)}
                  className="border border-slate-400 px-2 py-1 bg-white font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-0.5">التصنيف</label>
                <select
                  value={catFilter}
                  onChange={(e) => setCatFilter(e.target.value)}
                  className="w-full border border-slate-400 px-2 py-1 bg-white"
                >
                  <option value=""></option>
                  {db.itemCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-0.5">الماركة</label>
                <select
                  value={brandFilter}
                  onChange={(e) => setBrandFilter(e.target.value)}
                  className="w-full border border-slate-400 px-2 py-1 bg-white"
                >
                  <option value=""></option>
                  {uniqueBrands.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-0.5">المصنع</label>
                <select
                  value={manufacturerFilter}
                  onChange={(e) => setManufacturerFilter(e.target.value)}
                  className="w-full border border-slate-400 px-2 py-1 bg-white"
                >
                  <option value=""></option>
                  {uniqueManufacturers.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-1">
              <span className="font-bold text-slate-700">استخدم</span>
              <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                <input
                  type="radio"
                  name="stockCostMethod"
                  checked={costMethod === 'avg'}
                  onChange={() => setCostMethod('avg')}
                  className="accent-[#00A2E8]"
                />
                <span>متوسط سعر الشراء</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                <input
                  type="radio"
                  name="stockCostMethod"
                  checked={costMethod === 'last'}
                  onChange={() => setCostMethod('last')}
                  className="accent-[#00A2E8]"
                />
                <span>آخر سعر شراء</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-5 flex justify-start lg:justify-end">
            <button
              type="button"
              onClick={() => setRefreshNonce((n) => n + 1)}
              className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-10 py-4 text-sm font-bold flex items-center gap-2.5 cursor-pointer"
            >
              <Search className="w-5 h-5 text-slate-700" />
              <span>عرض التقرير</span>
            </button>
          </div>
        </div>

        {/* Body: Grid + Left Action Column */}
        <div className="flex-1 flex flex-col lg:flex-row gap-3 overflow-hidden">
          <div className="flex-1 overflow-auto border border-slate-300 bg-white">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                <tr>
                  <th className="p-2 border-l border-slate-200 text-center w-12">م</th>
                  <th className="p-2 border-l border-slate-200 text-center bg-sky-50/70 text-[#0B3C5D]">الاستاند</th>
                  <th className="p-2 border-l border-slate-200 text-center bg-indigo-50/70 text-indigo-950">الرف</th>
                  <th className="p-2 border-l border-slate-200 text-center w-20">رقم الصنف</th>
                  <th className="p-2 border-l border-slate-200 text-right min-w-[200px]">اسم الصنف</th>
                  <th className="p-2 border-l border-slate-200 text-center">التصنيف</th>
                  <th className="p-2 border-l border-slate-200 text-center">الوحدة</th>
                  {perms.items.canViewPurchaseCost && (
                    <th className="p-2 border-l border-slate-200 text-center">سعر الشراء</th>
                  )}
                  <th className="p-2 border-l border-slate-200 text-center">الكمية الحالية</th>
                  {perms.items.canViewPurchaseCost && (
                    <th className="p-2 text-center">إجمالى تكلفة الصنف</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {stockValueRows.map((row, idx) => {
                  const isSel = selectedStockRow?.item.id === row.item.id;
                  const standText = (row.item.locationColumn || '').trim();
                  const shelfText = (row.item.locationShelf || '').trim();
                  return (
                    <tr
                      key={row.item.id}
                      onClick={() => setSelectedStockItemId(row.item.id)}
                      className={`cursor-pointer border-b border-slate-200 ${
                        isSel
                          ? 'bg-[#1BB161] text-slate-950 font-semibold'
                          : idx % 2 === 0
                            ? 'bg-white hover:bg-emerald-50'
                            : 'bg-slate-50 hover:bg-emerald-50'
                      }`}
                    >
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {standText ? (
                          <span className="inline-block bg-sky-50 border border-sky-200 text-[#0B3C5D] px-2 py-0.5 text-[11px] font-bold">
                            {standText}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {shelfText ? (
                          <span className="inline-block bg-indigo-50 border border-indigo-200 text-indigo-900 px-2 py-0.5 text-[11px] font-bold">
                            {shelfText}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {row.item.codeNumber}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 font-semibold">{row.item.name}</td>
                      <td className="p-1.5 border-l border-slate-200 text-center">{row.item.category || ''}</td>
                      <td className="p-1.5 border-l border-slate-200 text-center">{row.item.baseUnit}</td>
                      {perms.items.canViewPurchaseCost && (
                        <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                          {formatMoney(row.unitCost)}
                        </td>
                      )}
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold">
                        {formatMoney(row.qty)}
                      </td>
                      {perms.items.canViewPurchaseCost && (
                        <td className="p-1.5 text-center font-mono-num font-bold">
                          {formatMoney(row.totalCost)}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <aside className="w-full lg:w-[190px] shrink-0 flex flex-col gap-2">
            <div className="grid grid-cols-12 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  exportTableToExcel(
                    `تقرير-بضاعة-مخزن-${activeWarehouseName}`,
                    perms.items.canViewPurchaseCost
                      ? ['م', 'الاستاند', 'الرف', 'رقم الصنف', 'اسم الصنف', 'التصنيف', 'الوحدة', 'سعر الشراء', 'الكمية الحالية', 'إجمالى تكلفة الصنف']
                      : ['م', 'الاستاند', 'الرف', 'رقم الصنف', 'اسم الصنف', 'التصنيف', 'الوحدة', 'الكمية الحالية'],
                    stockValueRows.map((r, idx) =>
                      perms.items.canViewPurchaseCost
                        ? [idx + 1, (r.item.locationColumn || '').trim(), (r.item.locationShelf || '').trim(), r.item.codeNumber, r.item.name, r.item.category || '', r.item.baseUnit, r.unitCost, r.qty, r.totalCost]
                        : [idx + 1, (r.item.locationColumn || '').trim(), (r.item.locationShelf || '').trim(), r.item.codeNumber, r.item.name, r.item.category || '', r.item.baseUnit, r.qty]
                    )
                  )
                }
                title="تصدير لإكسل"
                className="col-span-4 bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-2.5 flex items-center justify-center cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  showToast('جارى الطباعة', 'info');
                  triggerReliablePrint({
                    title: 'تقرير بضاعة مخزن',
                    filename: `stock-value-${new Date().toISOString().slice(0, 10)}.html`,
                    showToast,
                  });
                }}
                className="col-span-8 bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-2.5 px-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-slate-600" />
                <span>طباعة</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!selectedStockRow) return;
                openTab(
                  'reports',
                  `تقرير حركة الصنف | ${selectedStockRow.item.name}`,
                  { reportType: 'item_movement', itemId: selectedStockRow.item.id },
                  false
                );
              }}
              className="w-full bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-2.5 px-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <ClipboardList className="w-4 h-4 text-slate-700" />
              <span>تقرير حركة الصنف</span>
            </button>
          </aside>
        </div>

        {/* Footer Totals */}
        <div className="flex flex-wrap items-center justify-start gap-6 pt-1 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-700">إجمالى الكمية</span>
            <span className="bg-slate-200 border border-slate-300 px-6 py-1.5 font-mono-num font-bold text-slate-900 min-w-[110px] text-center">
              {formatMoney(totalQtySum)}
            </span>
          </div>
          {perms.items.canViewPurchaseCost && (
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-700">إجمالى تكلفة المخزون</span>
              <span className="bg-slate-200 border border-slate-300 px-6 py-1.5 font-mono-num font-bold text-slate-900 min-w-[130px] text-center">
                {formatMoney(totalCostSum)}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== SAHL ITEM MOVEMENT REPORT (`تقرير حركة الصنف`) ====================
  if (reportType === 'item_movement') {
    return (
      <div className="flex-1 bg-white flex flex-col overflow-hidden p-4 gap-3">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-4">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#00A2E8]">تقرير حركة الصنف</h1>
            {selectedItem && (
              <span className="text-xl sm:text-2xl font-bold text-[#7B9E27]">{selectedItem.name}</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => closeTab(tabId)}
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer"
          >
            <Power className="w-4 h-4 text-rose-600" />
            <span>إغلاق</span>
          </button>
        </div>

        {/* Filters Grid matching Screenshot 8_41093535.jpg */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end text-xs">
          <div className="lg:col-span-9 space-y-2">
            {/* Row 1: Item & Warehouse */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <label className="font-bold text-slate-700 w-16">الصنف</label>
                <select
                  value={selectedItem?.id || ''}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setItemFilterId(nextId);
                    const nextItem = db.items.find((i) => i.id === nextId);
                    if (nextItem) {
                      updateTabTitle(tabId, `تقرير حركة الصنف | ${nextItem.name}`, { itemId: nextId });
                    }
                  }}
                  className="border border-slate-400 px-2.5 py-1 bg-[#3399FF]/15 font-semibold min-w-[220px]"
                >
                  {db.items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
                <span className="bg-slate-200 border border-slate-300 px-3 py-1 font-mono-num font-bold min-w-[46px] text-center">
                  {selectedItem?.codeNumber ?? ''}
                </span>
                {selectedItem && formatItemLocation(selectedItem) && (
                  <span className="bg-sky-50 border border-sky-200 text-[#0B3C5D] px-2.5 py-1 font-mono-num font-bold flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#0284C7]" />
                    <span>{formatItemLocation(selectedItem)}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <label className="font-bold text-slate-700">المخزن</label>
                <select
                  value={warehouseFilter}
                  onChange={(e) => setWarehouseFilter(e.target.value)}
                  className="border border-slate-400 px-2.5 py-1 bg-white min-w-[150px]"
                >
                  <option value="">جميع المخازن</option>
                  {db.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setWarehouseFilter('')}
                  className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5 text-slate-600" />
                </button>
              </div>
            </div>

            {/* Row 2: Period + Date Range */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <select
                  value={periodPreset}
                  onChange={(e) => applyPeriodPreset(e.target.value as 'today' | 'month' | 'all' | 'custom')}
                  className="border border-slate-400 px-2.5 py-1 bg-white w-28"
                >
                  <option value="month">الشهر الحالى</option>
                  <option value="today">اليوم</option>
                  <option value="all">كل الفترات</option>
                  <option value="custom">مخصص</option>
                </select>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setPeriodPreset('custom');
                    setFromDate(e.target.value);
                  }}
                  className="border border-slate-400 px-2 py-1 bg-white font-mono-num"
                />
              </div>

              <div className="flex items-center gap-2">
                <label className="font-bold text-slate-700">إلى التاريخ</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setPeriodPreset('custom');
                    setToDate(e.target.value);
                  }}
                  className="border border-slate-400 px-2 py-1 bg-white font-mono-num"
                />
              </div>
            </div>

            {/* Row 3: Serial + Shipment */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <label className="font-bold text-slate-700">السيريال Serial No</label>
                <input
                  type="text"
                  value={serialFilter}
                  onChange={(e) => setSerialFilter(e.target.value)}
                  className="border border-slate-400 px-2.5 py-1 bg-white font-mono-num w-40"
                />
              </div>
              <div className="flex items-center gap-2">
                <label className="font-bold text-slate-700">الشحنة</label>
                <select
                  value={shipmentFilter}
                  onChange={(e) => setShipmentFilter(e.target.value)}
                  className="border border-slate-400 px-2.5 py-1 bg-white min-w-[150px]"
                >
                  <option value=""></option>
                  {shipmentOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="lg:col-span-3 flex justify-start lg:justify-end">
            <button
              type="button"
              onClick={() => setRefreshNonce((n) => n + 1)}
              className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-10 py-4 text-sm font-bold flex items-center gap-2.5 cursor-pointer"
            >
              <Search className="w-5 h-5 text-slate-700" />
              <span>عرض التقرير</span>
            </button>
          </div>
        </div>

        {/* Body: DataGrid + Left Actions */}
        <div className="flex-1 flex flex-col lg:flex-row gap-3 overflow-hidden">
          <div className="flex-1 overflow-auto border border-slate-300 bg-white">
            <table className="w-full text-xs border-collapse min-w-[980px]">
              <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                <tr>
                  <th className="p-2 border-l border-slate-200 text-center w-10">م</th>
                  <th className="p-2 border-l border-slate-200 text-center">التاريخ</th>
                  <th className="p-2 border-l border-slate-200 text-center">الحركة</th>
                  <th className="p-2 border-l border-slate-200 text-center">كمية وارد</th>
                  <th className="p-2 border-l border-slate-200 text-center">كمية صادر</th>
                  <th className="p-2 border-l border-slate-200 text-center">الرصيد</th>
                  {perms.items.canViewPurchaseCost && (
                    <>
                      <th className="p-2 border-l border-slate-200 text-center">سعر الشراء</th>
                      <th className="p-2 border-l border-slate-200 text-center">إجمالى الشراء</th>
                    </>
                  )}
                  <th className="p-2 border-l border-slate-200 text-center">سعر البيع</th>
                  <th className="p-2 border-l border-slate-200 text-center">إجمالى البيع</th>
                  <th className="p-2 border-l border-slate-200 text-center">رقم الفاتورة</th>
                  <th className="p-2 border-l border-slate-200 text-center">المرجع</th>
                  <th className="p-2 text-right">الحساب</th>
                </tr>
              </thead>
              <tbody>
                {/* Prior Balance Row highlighted green like Screenshot 8 */}
                <tr className="bg-[#1BB161] text-slate-950 font-bold border-b border-emerald-600">
                  <td className="p-1.5 border-l border-emerald-600/30 text-center font-mono-num">1</td>
                  <td className="p-1.5 border-l border-emerald-600/30 text-center"></td>
                  <td className="p-1.5 border-l border-emerald-600/30 text-center">رصيد سابق</td>
                  <td className="p-1.5 border-l border-emerald-600/30 text-center font-mono-num">
                    {formatMoney(movementData.priorBalance)}
                  </td>
                  <td className="p-1.5 border-l border-emerald-600/30 text-center font-mono-num">0</td>
                  <td className="p-1.5 border-l border-emerald-600/30 text-center font-mono-num">
                    {formatMoney(movementData.priorBalance)}
                  </td>
                  {perms.items.canViewPurchaseCost && (
                    <>
                      <td className="p-1.5 border-l border-emerald-600/30"></td>
                      <td className="p-1.5 border-l border-emerald-600/30"></td>
                    </>
                  )}
                  <td className="p-1.5 border-l border-emerald-600/30"></td>
                  <td className="p-1.5 border-l border-emerald-600/30"></td>
                  <td className="p-1.5 border-l border-emerald-600/30"></td>
                  <td className="p-1.5 border-l border-emerald-600/30"></td>
                  <td className="p-1.5"></td>
                </tr>

                {movementData.rows.map((m, idx) => {
                  const isSel = selectedMovementKey === m.key;
                  return (
                    <tr
                      key={m.key}
                      onClick={() => setSelectedMovementKey(m.key)}
                      className={`cursor-pointer border-b border-slate-200 ${
                        isSel
                          ? 'bg-sky-100 text-slate-950 font-semibold'
                          : idx % 2 === 0
                            ? 'bg-white hover:bg-slate-50'
                            : 'bg-slate-50 hover:bg-slate-100'
                      }`}
                    >
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{idx + 2}</td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {formatDisplayDate(m.date)}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-bold">{m.actionLabel}</td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {formatMoney(m.inQty)}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {formatMoney(m.outQty)}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold">
                        {formatMoney(m.balance)}
                      </td>
                      {perms.items.canViewPurchaseCost && (
                        <>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {formatMoney(m.purchasePrice)}
                          </td>
                          <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                            {formatMoney(m.purchaseTotal)}
                          </td>
                        </>
                      )}
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {formatMoney(m.salePrice)}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num font-bold">
                        {formatMoney(m.saleTotal)}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {m.docNumber}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center">{m.reference}</td>
                      <td className="p-1.5 text-right">{m.accountName}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Left Action Stack */}
          <aside className="w-full lg:w-[190px] shrink-0 flex flex-col gap-2">
            <div className="grid grid-cols-12 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (!selectedItem) return;
                  exportTableToExcel(
                    `حركة-الصنف-${selectedItem.name}`,
                    [
                      'م',
                      'التاريخ',
                      'الحركة',
                      'كمية وارد',
                      'كمية صادر',
                      'الرصيد',
                      ...(perms.items.canViewPurchaseCost ? ['سعر الشراء', 'إجمالى الشراء'] : []),
                      'سعر البيع',
                      'إجمالى البيع',
                      'رقم الفاتورة',
                      'المرجع',
                      'المخزن',
                      'الحساب',
                      'كاش/آجل',
                      'ملاحظات',
                      'الشحنة',
                    ],
                    [
                      [
                        1,
                        '',
                        'رصيد سابق',
                        movementData.priorBalance,
                        0,
                        movementData.priorBalance,
                        ...(perms.items.canViewPurchaseCost ? ['', ''] : []),
                        '',
                        '',
                        '',
                        '',
                        activeWarehouseName,
                        '',
                        '',
                        '',
                        '',
                      ],
                      ...movementData.rows.map((m, idx) => [
                        idx + 2,
                        formatDisplayDate(m.date),
                        m.actionLabel,
                        m.inQty,
                        m.outQty,
                        m.balance,
                        ...(perms.items.canViewPurchaseCost ? [m.purchasePrice, m.purchaseTotal] : []),
                        m.salePrice,
                        m.saleTotal,
                        m.docNumber,
                        m.reference,
                        m.warehouseName,
                        m.accountName,
                        m.paymentLabel,
                        m.notes,
                        m.shipmentCode,
                      ]),
                    ]
                  );
                }}
                title="تصدير لإكسل"
                className="col-span-4 bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-2.5 flex items-center justify-center cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  showToast('جارى الطباعة', 'info');
                  triggerReliablePrint({
                    title: 'تقرير حركة الصنف',
                    filename: `item-movement-${new Date().toISOString().slice(0, 10)}.html`,
                    showToast,
                  });
                }}
                className="col-span-8 bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-2.5 px-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-slate-600" />
                <span>طباعة</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!selectedMovementEntry?.invoiceId}
                onClick={() => {
                  if (!selectedMovementEntry?.invoiceId || !selectedMovementEntry.invoiceType) {
                    showToast('اختر حركة فاتورة أولاً', 'info');
                    return;
                  }
                  openTab(
                    'invoice',
                    `${getInvoiceTypeLabel(selectedMovementEntry.invoiceType)} #${selectedMovementEntry.docNumber}`,
                    {
                      invoiceType: selectedMovementEntry.invoiceType,
                      invoiceId: selectedMovementEntry.invoiceId,
                    },
                    false
                  );
                }}
                className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-45 border border-slate-300 py-3 px-2 text-xs font-bold flex flex-col items-center gap-1.5 cursor-pointer"
              >
                <FileEdit className="w-4 h-4 text-amber-500" />
                <span>تعديل الفاتورة</span>
              </button>
              <button
                type="button"
                disabled={!selectedMovementEntry?.invoiceId || !perms.invoices.canDeleteInvoice}
                onClick={() => {
                  if (!selectedMovementEntry?.invoiceId) return;
                  setConfirmDeleteInv({
                    id: selectedMovementEntry.invoiceId,
                    num: selectedMovementEntry.docNumber,
                  });
                }}
                className="bg-[#F3F4F6] hover:bg-slate-200 disabled:opacity-45 border border-slate-300 py-3 px-2 text-xs font-bold flex flex-col items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4 text-rose-600" />
                <span>حذف الفاتورة</span>
              </button>
            </div>
          </aside>
        </div>

        {/* Bottom Summary Strip matching Screenshot 8 */}
        <div className="flex flex-wrap items-center justify-start gap-5 pt-1 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-700">كمية وارد</span>
            <span className="bg-slate-200 border border-slate-300 px-4 py-1 font-mono-num font-bold min-w-[70px] text-center">
              {formatMoney(movementData.totalIn + movementData.priorBalance)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-700">كمية صادر</span>
            <span className="bg-slate-200 border border-slate-300 px-4 py-1 font-mono-num font-bold min-w-[70px] text-center">
              {formatMoney(movementData.totalOut)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-700">الرصيد</span>
            <span className="bg-slate-200 border border-slate-300 px-4 py-1 font-mono-num font-bold min-w-[70px] text-center">
              {formatMoney(movementData.endingBalance)}
            </span>
          </div>
          {perms.items.canViewPurchaseCost && (
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-slate-700">إجمالى الشراء</span>
              <span className="bg-slate-200 border border-slate-300 px-4 py-1 font-mono-num font-bold min-w-[90px] text-center">
                {formatMoney(movementData.totalPurchase)}
              </span>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-700">إجمالى البيع</span>
            <span className="bg-slate-200 border border-slate-300 px-4 py-1 font-mono-num font-bold min-w-[90px] text-center">
              {formatMoney(movementData.totalSale)}
            </span>
          </div>
        </div>

        {/* In-App Delete Invoice Confirm Modal */}
        {confirmDeleteInv && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white w-full max-w-sm border border-slate-400 shadow-2xl p-5 space-y-4">
              <h3 className="font-bold text-base text-rose-700">تأكيد حذف الفاتورة</h3>
              <p className="text-sm text-slate-700">
                هل تريد حذف الفاتورة رقم <span className="font-bold font-mono-num">#{confirmDeleteInv.num}</span>؟
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteInv(null)}
                  className="bg-slate-100 border border-slate-300 px-4 py-1.5 text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteInvoice(confirmDeleteInv.id);
                    setConfirmDeleteInv(null);
                    setSelectedMovementKey(null);
                  }}
                  className="bg-rose-600 text-white px-4 py-1.5 text-xs font-bold cursor-pointer"
                >
                  حذف
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== SAHL IN/OUT STOCK REPORT (`تقرير المخزون الوارد والمنصرف`) ====================
  if (reportType === 'in_out') {
    const selectedInOutRow = inOutRows.find((r) => r.item.id === selectedInOutItemId) || inOutRows[0] || null;

    return (
      <div className="flex-1 bg-white flex flex-col overflow-hidden p-4 gap-3">
        {/* Top Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#00A2E8]">تقرير المخزون الوارد والمنصرف</h1>
          <button
            type="button"
            onClick={() => closeTab(tabId)}
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-6 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer"
          >
            <Power className="w-4 h-4 text-rose-600" />
            <span>إغلاق</span>
          </button>
        </div>

        {/* Filters Row matching Screenshot 9_1cfa743d.jpg */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end text-xs">
          <div className="lg:col-span-8 space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={periodPreset}
                onChange={(e) => applyPeriodPreset(e.target.value as 'today' | 'month' | 'all' | 'custom')}
                className="border border-slate-400 px-2.5 py-1 bg-white w-28"
              >
                <option value="today">اليوم</option>
                <option value="month">الشهر الحالى</option>
                <option value="all">كل الفترات</option>
                <option value="custom">مخصص</option>
              </select>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setPeriodPreset('custom');
                  setFromDate(e.target.value);
                }}
                className="border border-slate-400 px-2 py-1 bg-white font-mono-num"
              />
              <label className="font-bold text-slate-700">إلى التاريخ</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setPeriodPreset('custom');
                  setToDate(e.target.value);
                }}
                className="border border-slate-400 px-2 py-1 bg-white font-mono-num"
              />
            </div>

            <div className="flex items-center gap-2">
              <label className="font-bold text-slate-700 w-14">المخزن</label>
              <select
                value={warehouseFilter}
                onChange={(e) => setWarehouseFilter(e.target.value)}
                className="border border-slate-400 px-2.5 py-1 bg-white min-w-[170px]"
              >
                <option value="">جميع المخازن</option>
                {db.warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setWarehouseFilter('')}
                className="bg-slate-200 hover:bg-slate-300 border border-slate-300 p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5 text-slate-600" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 flex justify-start lg:justify-end">
            <button
              type="button"
              onClick={() => setRefreshNonce((n) => n + 1)}
              className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-10 py-3.5 text-sm font-bold flex items-center gap-2.5 cursor-pointer"
            >
              <Search className="w-5 h-5 text-slate-700" />
              <span>عرض التقرير</span>
            </button>
          </div>
        </div>

        {/* Body: DataGrid + Left Action Stack */}
        <div className="flex-1 flex flex-col lg:flex-row gap-3 overflow-hidden">
          <div className="flex-1 overflow-auto border border-slate-300 bg-white">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#F8FAFC] border-b border-slate-300 font-bold text-slate-800 sticky top-0 z-10">
                <tr>
                  <th className="p-2 border-l border-slate-200 text-center w-12">م</th>
                  <th className="p-2 border-l border-slate-200 text-center bg-sky-50/70 text-[#0B3C5D]">الاستاند</th>
                  <th className="p-2 border-l border-slate-200 text-center bg-indigo-50/70 text-indigo-950">الرف</th>
                  <th className="p-2 border-l border-slate-200 text-center w-20">رقم الصنف</th>
                  <th className="p-2 border-l border-slate-200 text-right min-w-[200px]">اسم الصنف</th>
                  <th className="p-2 border-l border-slate-200 text-center">التصنيف</th>
                  <th className="p-2 border-l border-slate-200 text-center">رصيد سابق</th>
                  <th className="p-2 border-l border-slate-200 text-center">كمية وارد</th>
                  <th className="p-2 border-l border-slate-200 text-center">كمية منصرف</th>
                  <th className="p-2 text-center">الرصيد</th>
                </tr>
              </thead>
              <tbody>
                {inOutRows.map((row, idx) => {
                  const isSel = selectedInOutRow?.item.id === row.item.id;
                  const standText = (row.item.locationColumn || '').trim();
                  const shelfText = (row.item.locationShelf || '').trim();
                  return (
                    <tr
                      key={row.item.id}
                      onClick={() => setSelectedInOutItemId(row.item.id)}
                      className={`cursor-pointer border-b border-slate-200 ${
                        isSel
                          ? 'bg-[#1BB161] text-slate-950 font-semibold'
                          : idx % 2 === 0
                            ? 'bg-white hover:bg-emerald-50'
                            : 'bg-slate-50 hover:bg-emerald-50'
                      }`}
                    >
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">{idx + 1}</td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {standText ? (
                          <span className="inline-block bg-sky-50 border border-sky-200 text-[#0B3C5D] px-2 py-0.5 text-[11px] font-bold">
                            {standText}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {shelfText ? (
                          <span className="inline-block bg-indigo-50 border border-indigo-200 text-indigo-900 px-2 py-0.5 text-[11px] font-bold">
                            {shelfText}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {row.item.codeNumber}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 font-semibold">{row.item.name}</td>
                      <td className="p-1.5 border-l border-slate-200 text-center">{row.item.category || ''}</td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {formatMoney(row.priorBalance)}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {formatMoney(row.periodIn)}
                      </td>
                      <td className="p-1.5 border-l border-slate-200 text-center font-mono-num">
                        {formatMoney(row.periodOut)}
                      </td>
                      <td className="p-1.5 text-center font-mono-num font-bold">
                        {formatMoney(row.endingBalance)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <aside className="w-full lg:w-[190px] shrink-0 flex flex-col gap-2">
            <div className="grid grid-cols-12 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  exportTableToExcel(
                    'تقرير-المخزون-الوارد-والمنصرف',
                    ['م', 'الاستاند', 'الرف', 'رقم الصنف', 'اسم الصنف', 'التصنيف', 'رصيد سابق', 'كمية وارد', 'كمية صادر', 'الرصيد'],
                    inOutRows.map((r, idx) => [
                      idx + 1,
                      (r.item.locationColumn || '').trim(),
                      (r.item.locationShelf || '').trim(),
                      r.item.codeNumber,
                      r.item.name,
                      r.item.category || '',
                      r.priorBalance,
                      r.periodIn,
                      r.periodOut,
                      r.endingBalance,
                    ])
                  )
                }
                title="تصدير لإكسل"
                className="col-span-4 bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-2.5 flex items-center justify-center cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#12A154]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  showToast('جارى الطباعة', 'info');
                  triggerReliablePrint({
                    title: 'تقرير المخزون الوارد والمنصرف',
                    filename: `stock-in-out-${new Date().toISOString().slice(0, 10)}.html`,
                    showToast,
                  });
                }}
                className="col-span-8 bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-2.5 px-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-slate-600" />
                <span>طباعة</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!selectedInOutRow) return;
                openTab(
                  'reports',
                  `تقرير حركة الصنف | ${selectedInOutRow.item.name}`,
                  { reportType: 'item_movement', itemId: selectedInOutRow.item.id },
                  false
                );
              }}
              className="w-full bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 py-2.5 px-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <ClipboardList className="w-4 h-4 text-slate-700" />
              <span>تقرير حركة الصنف</span>
            </button>
          </aside>
        </div>
      </div>
    );
  }

  // ==================== DAILY & SALES ANALYSIS REPORTS ====================
  return (
    <div className="flex-1 bg-white flex flex-col overflow-hidden p-4 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <BarChart3 className="w-6 h-6 text-[#0B3C5D]" />
          <div className="flex flex-wrap gap-1 bg-slate-100 p-1 border border-slate-200">
            {[
              { id: 'daily' as const, label: 'الحركة اليومية' },
              {
                id: 'sales_analysis' as const,
                label: 'تحليل المبيعات والأرباح',
                restricted: !perms.general.advancedReports,
              },
              { id: 'stock_value' as const, label: 'تقرير بضاعة مخزن' },
              { id: 'inventory_count' as const, label: 'تقرير جرد الأصناف' },
              { id: 'item_movement' as const, label: 'تقرير حركة الصنف' },
              { id: 'in_out' as const, label: 'تقرير المخزون الوارد والمنصرف' },
            ]
              .filter((r) => !r.restricted)
              .map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReportType(tab.id)}
                  className={`px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                    reportType === tab.id ? 'bg-[#0B3C5D] text-white' : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              showToast('جارى الطباعة', 'info');
              triggerReliablePrint({
                title: 'تقرير النشاط',
                filename: `sahl-report-${new Date().toISOString().slice(0, 10)}.html`,
                showToast,
              });
            }}
            className="bg-white hover:bg-slate-100 border border-slate-300 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            <span>طباعة</span>
          </button>
          <button
            type="button"
            onClick={() => closeTab(tabId)}
            className="bg-[#F3F4F6] hover:bg-slate-200 border border-slate-300 px-4 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Power className="w-4 h-4 text-rose-600" />
            <span>إغلاق</span>
          </button>
        </div>
      </div>

      {/* Filters Row */}
      <div className="flex flex-wrap items-end gap-4 bg-slate-50 p-3 border border-slate-200 text-xs">
        <div>
          <label className="block font-bold mb-1">من تاريخ</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="border border-slate-300 px-2.5 py-1 bg-white font-mono-num"
          />
        </div>
        <div>
          <label className="block font-bold mb-1">إلى تاريخ</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="border border-slate-300 px-2.5 py-1 bg-white font-mono-num"
          />
        </div>
      </div>

      <div className="flex-1 overflow-auto space-y-4">
        {reportType === 'sales_analysis' && (
          <div className="border border-slate-300">
            <div className="bg-[#0B3C5D] text-white px-3 py-2 text-xs font-bold flex items-center justify-between">
              <span>تحليل المبيعات والربحية حسب الصنف</span>
              <button
                type="button"
                onClick={() =>
                  exportTableToExcel(
                    'sahl-sales-analysis',
                    ['الصنف', 'الكمية المباعة', 'قيمة المبيعات', 'تكلفة المبيعات', 'صافى الربح'],
                    itemProfitRows.map((r) => [r.name, r.soldQty, r.revenue, r.cogs, r.profit])
                  )
                }
                className="bg-white text-slate-900 px-2.5 py-0.5 text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#12A154]" />
                <span>تصدير</span>
              </button>
            </div>
            <table className="w-full text-xs border-collapse">
              <thead className="bg-slate-100 border-b border-slate-300 font-bold">
                <tr>
                  <th className="p-2 text-right">الصنف</th>
                  <th className="p-2 text-center">الكمية المباعة</th>
                  <th className="p-2 text-center">إجمالى المبيعات</th>
                  <th className="p-2 text-center">التكلفة</th>
                  <th className="p-2 text-center">مجمل الربح</th>
                </tr>
              </thead>
              <tbody>
                {itemProfitRows.map((r) => (
                  <tr key={r.id} className="border-b border-slate-200">
                    <td className="p-2 text-right font-semibold">{r.name}</td>
                    <td className="p-2 text-center font-mono-num">{formatMoney(r.soldQty)}</td>
                    <td className="p-2 text-center font-mono-num">{formatMoney(r.revenue)}</td>
                    <td className="p-2 text-center font-mono-num">{formatMoney(r.cogs)}</td>
                    <td className="p-2 text-center font-mono-num font-bold text-emerald-700">
                      {formatMoney(r.profit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
