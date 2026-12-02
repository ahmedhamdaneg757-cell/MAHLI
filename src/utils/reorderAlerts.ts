import type { Invoice, InvoiceLine, Item, SahlDatabase, UserAccount } from '../types/sahl';
import { getVisibleWarehouses } from './sahlHelpers';

export interface ReorderAlertItem {
  item: Item;
  totalQty: number;
  minQuantity: number;
  deficit: number;
  suggestedOrderQty: number;
  severity: 'critical' | 'warning';
  warehouseBreakdown: Array<{
    warehouseId: string;
    warehouseName: string;
    qty: number;
  }>;
}

export function getReorderAlerts(
  db: SahlDatabase | null,
  currentUser?: UserAccount | null
): ReorderAlertItem[] {
  if (!db) return [];

  const visibleWarehouses = currentUser ? getVisibleWarehouses(db, currentUser) : db.warehouses;
  const warehousesToCheck = visibleWarehouses.length > 0 ? visibleWarehouses : db.warehouses;

  const alerts: ReorderAlertItem[] = [];

  for (const item of db.items) {
    if (item.isService || item.isUnused) continue;
    const minQty = Number(item.minQuantity) || 0;
    if (minQty <= 0) continue;

    const warehouseBreakdown = warehousesToCheck.map((wh) => ({
      warehouseId: wh.id,
      warehouseName: wh.name,
      qty: Number((item.stockByWarehouse[wh.id] ?? 0).toFixed(2)),
    }));

    const totalQty = Number(
      warehouseBreakdown.reduce((sum, w) => sum + w.qty, 0).toFixed(2)
    );

    if (totalQty <= minQty) {
      const deficit = Math.max(0, Number((minQty - totalQty).toFixed(2)));
      // Suggest restoring inventory up to 2x reorder point (at least 1 unit)
      const targetStock = Math.max(minQty * 2, minQty + 1);
      const suggestedOrderQty = Math.max(1, Math.ceil(targetStock - Math.max(0, totalQty)));

      alerts.push({
        item,
        totalQty,
        minQuantity: minQty,
        deficit,
        suggestedOrderQty,
        severity: totalQty <= 0 ? 'critical' : 'warning',
        warehouseBreakdown,
      });
    }
  }

  return alerts.sort((a, b) => {
    if (a.severity !== b.severity) {
      return a.severity === 'critical' ? -1 : 1;
    }
    const ratioA = a.minQuantity > 0 ? a.totalQty / a.minQuantity : 0;
    const ratioB = b.minQuantity > 0 ? b.totalQty / b.minQuantity : 0;
    if (ratioA !== ratioB) return ratioA - ratioB;
    return a.item.name.localeCompare(b.item.name, 'ar');
  });
}

export function buildPurchasePrefillFromAlerts(
  db: SahlDatabase,
  alerts: ReorderAlertItem[],
  preferredWarehouseId?: string
): Partial<Invoice> {
  const whId =
    preferredWarehouseId && db.warehouses.some((w) => w.id === preferredWarehouseId)
      ? preferredWarehouseId
      : db.warehouses[0]?.id || 'wh-1';

  const lines: InvoiceLine[] = alerts.map((al, idx) => {
    const unitCost = Number((al.item.lastPurchasePrice || al.item.avgPurchasePrice || 0).toFixed(2));
    const qty = al.suggestedOrderQty;
    const total = Number((qty * unitCost).toFixed(2));
    return {
      id: `ln-reorder-${Date.now()}-${idx}`,
      itemId: al.item.id,
      itemCodeNumber: al.item.codeNumber,
      itemName: al.item.name,
      unitName: al.item.baseUnit || al.item.units[0]?.name || 'قطعة',
      unitRatio: 1,
      availableQty: Number((al.item.stockByWarehouse[whId] ?? 0).toFixed(2)),
      quantity: qty,
      price: unitCost,
      costAtSale: unitCost,
      discountPercent: 0,
      discountAmount: 0,
      total,
      serials: [],
      shipmentCode: '',
    };
  });

  const subtotal = Number(lines.reduce((s, l) => s + l.total, 0).toFixed(2));

  return {
    type: 'purchase',
    warehouseId: whId,
    notes:
      alerts.length === 1
        ? `طلب شراء تعويضي للصنف (${alerts[0].item.name}) - وصل إلى حد الطلب`
        : `طلب شراء تعويضي تلقائي لعدد ${alerts.length} أصناف وصلت إلى حد الطلب`,
    lines,
    subtotal,
    discountAmount: 0,
    discountPercent: 0,
    netTotal: subtotal,
  };
}
