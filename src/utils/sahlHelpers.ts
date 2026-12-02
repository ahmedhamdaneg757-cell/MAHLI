import type { Safe, SahlDatabase, UserAccount, Warehouse } from '../types/sahl';

export function hasSafeCommission(safe: Safe | undefined | null): boolean {
  if (!safe) return false;
  return (
    (safe.commissionPercent ?? 0) > 0 ||
    (safe.fixedCommission ?? 0) > 0 ||
    (safe.minCommission ?? 0) > 0
  );
}

export function calculateSafeCommission(safe: Safe | undefined | null, amount: number): number {
  if (!safe || !amount || amount <= 0) return 0;
  const pct = Math.max(0, Number(safe.commissionPercent) || 0);
  const minComm = Math.max(0, Number(safe.minCommission) || 0);
  const fixedComm = Math.max(0, Number(safe.fixedCommission) || 0);

  if (pct === 0 && fixedComm === 0 && minComm === 0) return 0;

  let pctFee = (amount * pct) / 100;
  if (pct > 0 && minComm > 0) {
    pctFee = Math.max(pctFee, minComm);
  } else if (pct === 0 && fixedComm === 0 && minComm > 0) {
    pctFee = minComm;
  }

  const totalFee = Number((pctFee + fixedComm).toFixed(2));
  return Math.min(amount, Math.max(0, totalFee));
}

export function getAllowedWarehouseIds(db: SahlDatabase, user: UserAccount | null): string[] {
  const allIds = db.warehouses.map((w) => w.id);
  if (!user) return allIds;
  const { allowedWarehouseIds, warehouseScopeId } = user.permissions.general;
  if (Array.isArray(allowedWarehouseIds)) {
    return allowedWarehouseIds.filter((id) => allIds.includes(id));
  }
  if (!warehouseScopeId || warehouseScopeId === 'all') {
    return allIds;
  }
  return allIds.includes(warehouseScopeId) ? [warehouseScopeId] : allIds;
}

export function getAllowedSafeIds(db: SahlDatabase, user: UserAccount | null): string[] {
  const allIds = db.safes.map((s) => s.id);
  if (!user) return allIds;
  const { allowedSafeIds, safeScopeId } = user.permissions.general;
  if (Array.isArray(allowedSafeIds)) {
    return allowedSafeIds.filter((id) => allIds.includes(id));
  }
  if (!safeScopeId || safeScopeId === 'all') {
    return allIds;
  }
  return allIds.includes(safeScopeId) ? [safeScopeId] : allIds;
}

export function getVisibleWarehouses(
  db: SahlDatabase,
  user: UserAccount | null,
  includeId?: string
): Warehouse[] {
  const allowed = new Set(getAllowedWarehouseIds(db, user));
  const filtered = db.warehouses.filter(
    (w) => (w.isActive !== false && allowed.has(w.id)) || (includeId && w.id === includeId)
  );
  if (filtered.length > 0) return filtered;
  const activeFallback = db.warehouses.filter((w) => w.isActive !== false);
  return activeFallback.length > 0 ? activeFallback : db.warehouses;
}

export function getVisibleSafes(
  db: SahlDatabase,
  user: UserAccount | null,
  includeId?: string
): Safe[] {
  const allowed = new Set(getAllowedSafeIds(db, user));
  const filtered = db.safes.filter(
    (s) => (s.isActive !== false && allowed.has(s.id)) || (includeId && s.id === includeId)
  );
  if (filtered.length > 0) return filtered;
  const activeFallback = db.safes.filter((s) => s.isActive !== false);
  return activeFallback.length > 0 ? activeFallback : db.safes;
}
