import { createSeedDatabase } from '../data/seedData';
import { calculateSafeCommission } from '../utils/sahlHelpers';
import { calculatePricesFromMargin, resolveCategoryMarginRule } from '../utils/profitMarginPolicy';
import {
  computeDeviceActivationCode,
  ensureAppLicense,
  getDeviceProtectionStatus,
  getLicenseStatus,
  hashOwnerSecret,
  normalizeActivationCode,
  normalizeDeviceId,
  verifyOwnerSecret,
} from './licenseUtils';
import type {
  Account,
  AppSettings,
  InstallmentContract,
  Invoice,
  Item,
  Partner,
  PartnerTransaction,
  PartnerTransactionType,
  SahlDatabase,
  StockOperation,
  TreasuryTransaction,
  UserAccount,
} from '../types/sahl';

export class EngineError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function assertLicenseActive(db: SahlDatabase, nowMs: number = Date.now()): void {
  const status = getLicenseStatus(db.settings, nowMs);
  if (status.isLocked) {
    throw new EngineError(403, status.lockMessage, 'LICENSE_EXPIRED');
  }
}

export function assertDeviceAuthorized(
  db: SahlDatabase,
  clientDeviceId: string | null | undefined,
  serverHostHash?: string | null,
  options?: { isEphemeralHost?: boolean }
): void {
  const deviceStatus = getDeviceProtectionStatus(
    db.settings,
    clientDeviceId,
    serverHostHash,
    options
  );
  if (!deviceStatus.isAuthorized) {
    throw new EngineError(403, deviceStatus.message, 'DEVICE_NOT_AUTHORIZED');
  }
}

export function normalizeDb(parsed: SahlDatabase): SahlDatabase {
  if (!Array.isArray(parsed.partners)) parsed.partners = [];
  if (!Array.isArray(parsed.partnerTransactions)) parsed.partnerTransactions = [];
  if (!parsed.settings.initialSharePrice || parsed.settings.initialSharePrice <= 0) {
    parsed.settings.initialSharePrice = 100;
  }
  if (parsed.settings.autoApplyCategoryMargin === undefined) {
    parsed.settings.autoApplyCategoryMargin = true;
  }
  if (!parsed.settings.categoryProfitMargins) {
    parsed.settings.categoryProfitMargins = {};
  }
  ensureAppLicense(parsed.settings);
  return parsed;
}

export function adjustAccountBalance(account: Account, deltaDebit: number): void {
  const net = account.debit - account.credit + deltaDebit;
  if (net >= 0) {
    account.debit = Number(net.toFixed(2));
    account.credit = 0;
  } else {
    account.debit = 0;
    account.credit = Number(Math.abs(net).toFixed(2));
  }
}

export function applyInvoiceEffects(db: SahlDatabase, invoice: Invoice, reverse = false): void {
  const dir = reverse ? -1 : 1;
  if (invoice.type === 'quote') {
    return;
  }

  if (invoice.type === 'transfer') {
    for (const line of invoice.lines) {
      const item = db.items.find((i) => i.id === line.itemId);
      if (!item || item.isService) continue;
      const baseQty = line.quantity * (line.unitRatio || 1);
      const prevFrom = item.stockByWarehouse[invoice.warehouseId] ?? 0;
      item.stockByWarehouse[invoice.warehouseId] = Number((prevFrom - baseQty * dir).toFixed(4));
      if (invoice.toWarehouseId) {
        const prevTo = item.stockByWarehouse[invoice.toWarehouseId] ?? 0;
        item.stockByWarehouse[invoice.toWarehouseId] = Number((prevTo + baseQty * dir).toFixed(4));
      }
    }
    return;
  }

  if (invoice.type === 'stock_count') {
    for (const line of invoice.lines) {
      const item = db.items.find((i) => i.id === line.itemId);
      if (!item || item.isService) continue;
      const countedBaseQty = line.quantity * (line.unitRatio || 1);
      const diff = countedBaseQty - (line.availableQty ?? 0);
      const prevQty = item.stockByWarehouse[invoice.warehouseId] ?? 0;
      item.stockByWarehouse[invoice.warehouseId] = Number((prevQty + diff * dir).toFixed(4));
      if (!reverse && line.price > 0) {
        const unitCost = Number((line.price / (line.unitRatio || 1)).toFixed(2));
        if (item.avgPurchasePrice === 0) {
          item.avgPurchasePrice = unitCost;
        }
        item.lastPurchasePrice = unitCost;
      }
    }
    return;
  }

  for (const line of invoice.lines) {
    const item = db.items.find((i) => i.id === line.itemId);
    if (!item || item.isService) continue;

    const baseQty = line.quantity * (line.unitRatio || 1);
    let stockDelta = 0;
    if (invoice.type === 'sale' || invoice.type === 'purchase_return') {
      stockDelta = -baseQty * dir;
    } else if (invoice.type === 'purchase' || invoice.type === 'sale_return') {
      stockDelta = baseQty * dir;
    }

    const prevQty = item.stockByWarehouse[invoice.warehouseId] ?? 0;
    item.stockByWarehouse[invoice.warehouseId] = Number((prevQty + stockDelta).toFixed(4));

    if (Array.isArray(line.serials) && line.serials.length > 0) {
      const cleanedSerials = line.serials.map((s) => String(s).trim()).filter(Boolean);
      const isIncoming = invoice.type === 'purchase' || invoice.type === 'sale_return';
      const shouldAddSerials = isIncoming ? !reverse : reverse;
      const existingSet = new Set(item.serialNumbers || []);
      if (shouldAddSerials) {
        for (const sn of cleanedSerials) existingSet.add(sn);
      } else {
        for (const sn of cleanedSerials) existingSet.delete(sn);
      }
      item.serialNumbers = Array.from(existingSet);
    }

    if (!reverse && invoice.type === 'purchase' && line.price > 0) {
      const unitPurchaseBasePrice = line.price / (line.unitRatio || 1);
      item.lastPurchasePrice = Number(unitPurchaseBasePrice.toFixed(2));
      const totalExistingQty = Object.values(item.stockByWarehouse).reduce((a, b) => a + Math.max(0, b), 0);
      if (totalExistingQty > 0) {
        const oldQty = Math.max(0, totalExistingQty - baseQty);
        const weighted =
          (oldQty * item.avgPurchasePrice + baseQty * unitPurchaseBasePrice) /
          Math.max(1, oldQty + baseQty);
        item.avgPurchasePrice = Number(weighted.toFixed(2));
      } else {
        item.avgPurchasePrice = item.lastPurchasePrice;
      }
      item.purchaseHistory.unshift({
        date: invoice.date,
        supplierName: invoice.accountName || 'مورد نقدى',
        unit: line.unitName,
        price: line.price,
      });
      item.purchaseHistory = item.purchaseHistory.slice(0, 20);
    }
  }

  if (invoice.paymentMethod === 'cash') {
    const safe = db.safes.find((s) => s.id === invoice.safeId);
    if (safe) {
      let safeDelta = 0;
      if (invoice.type === 'sale') {
        const effectivePaid =
          invoice.accountId && invoice.tenderedAmount !== undefined
            ? Math.max(0, Math.min(invoice.netTotal, invoice.tenderedAmount))
            : invoice.netTotal;
        if (!reverse) {
          invoice.safeCommission = calculateSafeCommission(safe, effectivePaid);
        }
        const comm = invoice.safeCommission || 0;
        safeDelta = (effectivePaid - comm) * dir;
      } else if (invoice.type === 'purchase_return') {
        safeDelta = invoice.netTotal * dir;
      } else if (invoice.type === 'purchase' || invoice.type === 'sale_return') {
        safeDelta = -invoice.netTotal * dir;
      }
      safe.balance = Number((safe.balance + safeDelta).toFixed(2));
    }
  } else if (!reverse) {
    invoice.safeCommission = 0;
  }

  if (invoice.accountId) {
    const account = db.accounts.find((a) => a.id === invoice.accountId);
    if (account) {
      let debitDelta = 0;
      if (invoice.paymentMethod === 'credit') {
        if (invoice.type === 'sale' || invoice.type === 'purchase_return') {
          debitDelta = invoice.netTotal * dir;
        } else if (invoice.type === 'purchase' || invoice.type === 'sale_return') {
          debitDelta = -invoice.netTotal * dir;
        }
      } else if (
        invoice.paymentMethod === 'cash' &&
        invoice.type === 'sale' &&
        invoice.tenderedAmount !== undefined &&
        invoice.tenderedAmount < invoice.netTotal
      ) {
        const effectivePaid = Math.max(0, invoice.tenderedAmount);
        const unpaidRemainder = Number((invoice.netTotal - effectivePaid).toFixed(2));
        debitDelta = unpaidRemainder * dir;
      }
      if (debitDelta !== 0) {
        adjustAccountBalance(account, debitDelta);
      }
    }
  }
}

export function applyTreasuryEffects(db: SahlDatabase, tx: TreasuryTransaction, reverse = false): void {
  const dir = reverse ? -1 : 1;
  const safe = db.safes.find((s) => s.id === tx.safeId);
  if (safe) {
    if (tx.type === 'receipt') {
      if (!reverse) {
        tx.safeCommission = calculateSafeCommission(safe, tx.amount);
      }
      const comm = tx.safeCommission || 0;
      safe.balance = Number((safe.balance + (tx.amount - comm) * dir).toFixed(2));
    } else if (tx.type === 'payment' || tx.type === 'transfer') {
      safe.balance = Number((safe.balance - tx.amount * dir).toFixed(2));
    }
  } else if (!reverse) {
    tx.safeCommission = 0;
  }

  if (tx.type === 'transfer' && tx.toSafeId) {
    const toSafe = db.safes.find((s) => s.id === tx.toSafeId);
    if (toSafe) {
      toSafe.balance = Number((toSafe.balance + tx.amount * dir).toFixed(2));
    }
  }

  if (tx.accountId) {
    const account = db.accounts.find((a) => a.id === tx.accountId);
    if (account) {
      if (tx.type === 'receipt') {
        adjustAccountBalance(account, -tx.amount * dir);
      } else if (tx.type === 'payment') {
        adjustAccountBalance(account, tx.amount * dir);
      }
    }
  }
}

export function engineLogin(db: SahlDatabase, userId: string, password: string): UserAccount {
  assertLicenseActive(db);
  const user = db.users.find((u) => u.id === userId);
  if (!user) throw new EngineError(404, 'المستخدم غير موجود');
  if (user.isActive === false) throw new EngineError(403, 'هذا المستخدم غير نشط');
  if ((user.password || '') !== (password || '')) {
    throw new EngineError(401, 'كلمة السر غير صحيحة');
  }
  return user;
}

export function engineUpdateSettings(db: SahlDatabase, partial: Partial<AppSettings>): SahlDatabase {
  const safePartial = { ...partial };
  delete safePartial.appLicense;
  delete safePartial.appName;
  delete safePartial.appShortName;
  delete safePartial.appSubtitle;
  delete safePartial.showLogoLabel;
  delete safePartial.appLogoImage;
  delete safePartial.appLogoIcon;
  delete safePartial.appLogoBgColor;
  delete safePartial.supportInfo;
  db.settings = { ...db.settings, ...safePartial };
  ensureAppLicense(db.settings);
  return db;
}

export function engineVerifyOwnerLicense(
  db: SahlDatabase,
  ownerKey: string,
  envMasterKey?: string
) {
  if (!verifyOwnerSecret(db.settings, ownerKey, envMasterKey)) {
    throw new EngineError(401, 'كلمة سر مالك التطبيق غير صحيحة');
  }
  const license = ensureAppLicense(db.settings);
  return { ok: true, license, status: getLicenseStatus(db.settings) };
}

export interface OwnerBrandingPayload {
  appName?: string;
  appShortName?: string;
  appSubtitle?: string;
  showLogoLabel?: boolean;
  appLogoImage?: string;
  appLogoIcon?: AppSettings['appLogoIcon'];
  appLogoBgColor?: AppSettings['appLogoBgColor'];
}

export interface UpdateOwnerLicensePayload {
  ownerKey: string;
  enabled?: boolean;
  expiresAt?: string | null;
  forceLocked?: boolean;
  lockMessage?: string;
  ownerPhone?: string;
  showRemainingToUsers?: boolean;
  newOwnerKey?: string;
  deviceLockEnabled?: boolean;
  hostBindingEnabled?: boolean;
  bindToCurrentHost?: boolean;
  maxDevices?: number;
  approveCurrentDevice?: boolean;
  revokeDeviceId?: string;
  currentDeviceId?: string;
  currentDeviceLabel?: string;
  currentDevicePlatform?: string;
  currentHostHash?: string;
  currentHostLabel?: string;
  branding?: OwnerBrandingPayload;
  supportInfo?: Partial<NonNullable<AppSettings['supportInfo']>>;
}

function upsertAuthorizedDevice(
  db: SahlDatabase,
  deviceIdRaw: string,
  labelRaw?: string,
  platformRaw?: string,
  hostHash?: string
): void {
  const lic = ensureAppLicense(db.settings);
  const deviceId = normalizeDeviceId(deviceIdRaw);
  if (!deviceId) return;
  const list = Array.isArray(lic.authorizedDevices) ? [...lic.authorizedDevices] : [];
  const nowIso = new Date().toISOString();
  const idx = list.findIndex((d) => d.deviceId === deviceId);
  const label = String(labelRaw || '').trim() || (idx >= 0 ? list[idx].label : 'جهاز معتمد');
  const platform =
    String(platformRaw || '').trim() || (idx >= 0 ? list[idx].platform : 'كمبيوتر / آيباد');

  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      label,
      platform,
      lastSeenAt: nowIso,
      hostHash: hostHash || list[idx].hostHash,
    };
  } else {
    list.push({
      deviceId,
      label,
      platform,
      approvedAt: nowIso,
      lastSeenAt: nowIso,
      hostHash,
    });
  }
  lic.authorizedDevices = list;
}

function safeEqualStrings(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function engineUpdateOwnerLicense(
  db: SahlDatabase,
  payload: UpdateOwnerLicensePayload,
  envMasterKey?: string
) {
  if (!verifyOwnerSecret(db.settings, payload.ownerKey, envMasterKey)) {
    throw new EngineError(401, 'كلمة سر مالك التطبيق غير صحيحة');
  }

  const lic = ensureAppLicense(db.settings);
  const nextEnabled = payload.enabled !== undefined ? Boolean(payload.enabled) : lic.enabled;
  const nextForceLocked =
    payload.forceLocked !== undefined ? Boolean(payload.forceLocked) : Boolean(lic.forceLocked);

  let nextExpiresAt = lic.expiresAt;
  if (payload.expiresAt !== undefined) {
    if (!payload.expiresAt) {
      nextExpiresAt = null;
    } else {
      const parsed = new Date(payload.expiresAt);
      if (Number.isNaN(parsed.getTime())) {
        throw new EngineError(400, 'تاريخ أو وقت انتهاء الصلاحية غير صالح');
      }
      nextExpiresAt = parsed.toISOString();
    }
  }

  if (nextEnabled && !nextForceLocked && !nextExpiresAt) {
    throw new EngineError(400, 'يرجى تحديد تاريخ ووقت انتهاء الصلاحية');
  }

  if (payload.newOwnerKey !== undefined && payload.newOwnerKey.trim() !== '') {
    const cleanedKey = payload.newOwnerKey.trim();
    if (cleanedKey.length < 4) {
      throw new EngineError(400, 'يجب أن تتكون كلمة سر المالك الجديدة من 4 أحرف على الأقل');
    }
    lic.ownerKeyHash = hashOwnerSecret(cleanedKey);
  }

  lic.enabled = nextEnabled;
  lic.expiresAt = nextExpiresAt;
  lic.forceLocked = nextForceLocked;
  if (payload.lockMessage !== undefined) {
    lic.lockMessage =
      String(payload.lockMessage || '').trim() ||
      'انتهت مدة صلاحية تشغيل التطبيق. يرجى التواصل مع مالك التطبيق لتجديد وتمديد الصلاحية.';
  }
  if (payload.ownerPhone !== undefined) {
    lic.ownerPhone = String(payload.ownerPhone || '').trim();
  }
  if (payload.showRemainingToUsers !== undefined) {
    lic.showRemainingToUsers = Boolean(payload.showRemainingToUsers);
  }

  if (payload.deviceLockEnabled !== undefined) {
    lic.deviceLockEnabled = Boolean(payload.deviceLockEnabled);
  }
  if (payload.hostBindingEnabled !== undefined) {
    lic.hostBindingEnabled = Boolean(payload.hostBindingEnabled);
    if (!lic.hostBindingEnabled) {
      lic.boundHostHash = null;
      lic.boundHostLabel = null;
    }
  }
  if (payload.maxDevices !== undefined) {
    lic.maxDevices = Math.max(0, Math.floor(Number(payload.maxDevices) || 0));
  }
  if (payload.bindToCurrentHost && payload.currentHostHash) {
    lic.hostBindingEnabled = true;
    lic.boundHostHash = payload.currentHostHash;
    lic.boundHostLabel = payload.currentHostLabel || lic.boundHostLabel || 'الجهاز الرئيسي';
  } else if (lic.hostBindingEnabled && !lic.boundHostHash && payload.currentHostHash) {
    lic.boundHostHash = payload.currentHostHash;
    lic.boundHostLabel = payload.currentHostLabel || 'الجهاز الرئيسي';
  }
  if (payload.approveCurrentDevice && payload.currentDeviceId) {
    upsertAuthorizedDevice(
      db,
      payload.currentDeviceId,
      payload.currentDeviceLabel,
      payload.currentDevicePlatform,
      payload.currentHostHash
    );
  } else if (lic.deviceLockEnabled && (lic.authorizedDevices || []).length === 0 && payload.currentDeviceId) {
    // Auto-enroll current owner device when enabling device lock for the first time
    upsertAuthorizedDevice(
      db,
      payload.currentDeviceId,
      payload.currentDeviceLabel,
      payload.currentDevicePlatform,
      payload.currentHostHash
    );
  }
  if (payload.revokeDeviceId) {
    const cleanRevoke = normalizeDeviceId(payload.revokeDeviceId);
    lic.authorizedDevices = (lic.authorizedDevices || []).filter(
      (d) => d.deviceId !== cleanRevoke
    );
  }

  lic.updatedAt = new Date().toISOString();
  db.settings.appLicense = lic;

  if (payload.branding) {
    const b = payload.branding;
    if (b.appName !== undefined) {
      db.settings.appName = String(b.appName || '').trim();
    }
    if (b.appShortName !== undefined) {
      db.settings.appShortName = String(b.appShortName || '').trim();
    }
    if (b.appSubtitle !== undefined) {
      db.settings.appSubtitle = String(b.appSubtitle || '').trim();
    }
    if (b.showLogoLabel !== undefined) {
      db.settings.showLogoLabel = Boolean(b.showLogoLabel);
    }
    if (b.appLogoImage !== undefined) {
      db.settings.appLogoImage = String(b.appLogoImage || '');
    }
    if (b.appLogoIcon !== undefined) {
      db.settings.appLogoIcon = b.appLogoIcon;
    }
    if (b.appLogoBgColor !== undefined) {
      db.settings.appLogoBgColor = b.appLogoBgColor;
    }
  }

  if (payload.supportInfo) {
    const base = db.settings.supportInfo || {
      bannerText:
        'إذا واجهتك أى مشكلة اضغط "تشغيل برنامج الدعم الفنى عبر الإنترنت" ، ثم قم بالاتصال بنا لمساعدتك',
      steps: [
        'تأكد من اتصال الانترنت أولا .. بدون انترنت لا يعمل الدعم الفنى',
        'اضغط زر تشغيل برنامج الدعم الفنى',
        'اختر Yes أو موافق',
        'انتظر قليلا حتى يتصل البرنامج',
        'ارسل لنا رقم الهوية وكلمة السر الذان يظهران أمامك',
      ],
      remoteButtonText: 'تشغيل برنامج الدعم الفنى',
      teamViewerId: '535 436 524',
      teamViewerPassword: '2583',
      website: 'www.getSAHL.com',
      email: 'contact@getSAHL.com',
      phone: '+2 0100 2021 384',
      whatsapp: '+2 0100 2021 384',
      viber: '+2 0100 2021 384',
      chatStatusText: 'Online',
      chatGreeting: 'أهلاً بك في خدمة العملاء، كيف يمكننا مساعدتك اليوم؟',
      chatAutoReply: 'تم استلام رسالتك وسيقوم أحد ممثلى الدعم الفنى بالرد عليك فوراً.',
    };
    const nextSup = payload.supportInfo;
    db.settings.supportInfo = {
      ...base,
      ...(nextSup.bannerText !== undefined ? { bannerText: String(nextSup.bannerText || '').trim() } : {}),
      ...(Array.isArray(nextSup.steps) ? { steps: nextSup.steps.map((s) => String(s || '').trim()).filter(Boolean) } : {}),
      ...(nextSup.remoteButtonText !== undefined ? { remoteButtonText: String(nextSup.remoteButtonText || '').trim() } : {}),
      ...(nextSup.teamViewerId !== undefined ? { teamViewerId: String(nextSup.teamViewerId || '').trim() } : {}),
      ...(nextSup.teamViewerPassword !== undefined ? { teamViewerPassword: String(nextSup.teamViewerPassword || '').trim() } : {}),
      ...(nextSup.website !== undefined ? { website: String(nextSup.website || '').trim() } : {}),
      ...(nextSup.email !== undefined ? { email: String(nextSup.email || '').trim() } : {}),
      ...(nextSup.phone !== undefined ? { phone: String(nextSup.phone || '').trim() } : {}),
      ...(nextSup.whatsapp !== undefined ? { whatsapp: String(nextSup.whatsapp || '').trim() } : {}),
      ...(nextSup.viber !== undefined ? { viber: String(nextSup.viber || '').trim() } : {}),
      ...(nextSup.chatStatusText !== undefined ? { chatStatusText: String(nextSup.chatStatusText || '').trim() } : {}),
      ...(nextSup.chatGreeting !== undefined ? { chatGreeting: String(nextSup.chatGreeting || '').trim() } : {}),
      ...(nextSup.chatAutoReply !== undefined ? { chatAutoReply: String(nextSup.chatAutoReply || '').trim() } : {}),
    };
  }

  return {
    db,
    license: lic,
    status: getLicenseStatus(db.settings),
  };
}

export interface ActivateDevicePayload {
  deviceId: string;
  label?: string;
  platform?: string;
  ownerKey?: string;
  activationCode?: string;
  rebindHost?: boolean;
  currentHostHash?: string;
  currentHostLabel?: string;
}

export function engineActivateDevice(
  db: SahlDatabase,
  payload: ActivateDevicePayload,
  envMasterKey?: string
) {
  const lic = ensureAppLicense(db.settings);
  const cleanDeviceId = normalizeDeviceId(payload.deviceId);
  if (!cleanDeviceId || cleanDeviceId.length < 6) {
    throw new EngineError(400, 'معرف الجهاز غير صالح');
  }

  const hasOwnerKey = Boolean(payload.ownerKey && payload.ownerKey.trim());
  const hasCode = Boolean(payload.activationCode && payload.activationCode.trim());
  if (!hasOwnerKey && !hasCode) {
    throw new EngineError(400, 'يرجى إدخال كلمة سر المالك أو كود تفعيل الجهاز');
  }

  let authenticatedAsOwner = false;
  if (hasOwnerKey) {
    if (!verifyOwnerSecret(db.settings, payload.ownerKey || '', envMasterKey)) {
      throw new EngineError(401, 'كلمة سر مالك التطبيق غير صحيحة');
    }
    authenticatedAsOwner = true;
  } else {
    const expectedCode = computeDeviceActivationCode(lic.ownerKeyHash, cleanDeviceId);
    const candidateCode = normalizeActivationCode(payload.activationCode);
    if (!expectedCode || !safeEqualStrings(expectedCode, candidateCode)) {
      throw new EngineError(401, 'كود التفعيل غير صحيح أو غير مخصص لهذا الجهاز');
    }
  }

  const existing = (lic.authorizedDevices || []).some((d) => d.deviceId === cleanDeviceId);
  const maxDevices = Math.max(0, Math.floor(Number(lic.maxDevices) || 0));
  if (!existing && maxDevices > 0 && (lic.authorizedDevices || []).length >= maxDevices) {
    if (!authenticatedAsOwner) {
      throw new EngineError(
        403,
        `تم الوصول للحد الأقصى للأجهزة المصرح بها (${maxDevices}). تواصل مع صاحب التطبيق لزيادة الحد أو استبدال جهاز قديم.`
      );
    }
    // Expand limit automatically when owner directly unlocks a new device
    lic.maxDevices = (lic.authorizedDevices || []).length + 1;
  }

  if (authenticatedAsOwner && payload.rebindHost && payload.currentHostHash) {
    lic.boundHostHash = payload.currentHostHash;
    lic.boundHostLabel = payload.currentHostLabel || lic.boundHostLabel || 'جهاز معتمد';
  }

  upsertAuthorizedDevice(
    db,
    cleanDeviceId,
    payload.label,
    payload.platform,
    payload.currentHostHash
  );
  lic.updatedAt = new Date().toISOString();
  db.settings.appLicense = lic;

  return {
    db,
    license: lic,
    status: getLicenseStatus(db.settings),
  };
}

export function engineGenerateDeviceActivationCode(
  db: SahlDatabase,
  payload: { ownerKey: string; targetDeviceId: string; label?: string; preApprove?: boolean },
  envMasterKey?: string
) {
  if (!verifyOwnerSecret(db.settings, payload.ownerKey, envMasterKey)) {
    throw new EngineError(401, 'كلمة سر مالك التطبيق غير صحيحة');
  }
  const lic = ensureAppLicense(db.settings);
  const cleanTarget = normalizeDeviceId(payload.targetDeviceId);
  if (!cleanTarget || cleanTarget.length < 6) {
    throw new EngineError(400, 'يرجى إدخال معرف الجهاز المطلوب تفعيله بشكل صحيح');
  }
  const activationCode = computeDeviceActivationCode(lic.ownerKeyHash, cleanTarget);
  if (!activationCode) {
    throw new EngineError(500, 'تعذر توليد كود التفعيل لهذا الجهاز');
  }
  if (payload.preApprove) {
    upsertAuthorizedDevice(db, cleanTarget, payload.label || 'جهاز مضاف من المالك', 'كمبيوتر / آيباد');
    lic.updatedAt = new Date().toISOString();
    db.settings.appLicense = lic;
  }
  return {
    db,
    targetDeviceId: cleanTarget,
    activationCode,
  };
}

export function engineRevokeAuthorizedDevice(
  db: SahlDatabase,
  payload: { ownerKey: string; targetDeviceId: string },
  envMasterKey?: string
) {
  if (!verifyOwnerSecret(db.settings, payload.ownerKey, envMasterKey)) {
    throw new EngineError(401, 'كلمة سر مالك التطبيق غير صحيحة');
  }
  const lic = ensureAppLicense(db.settings);
  const cleanTarget = normalizeDeviceId(payload.targetDeviceId);
  lic.authorizedDevices = (lic.authorizedDevices || []).filter((d) => d.deviceId !== cleanTarget);
  lic.updatedAt = new Date().toISOString();
  db.settings.appLicense = lic;
  return { db, license: lic };
}

export function engineAddItemCategory(db: SahlDatabase, rawName?: string): SahlDatabase {
  const name = String(rawName || '').trim();
  if (!name) throw new EngineError(400, 'يرجى إدخال اسم التصنيف');
  if (!db.itemCategories.some((c) => c.trim().toLowerCase() === name.toLowerCase())) {
    db.itemCategories.push(name);
  }
  return db;
}

export function engineSaveWarehouse(
  db: SahlDatabase,
  payload: { id?: string; name?: string; isActive?: boolean }
): SahlDatabase {
  const { id, name, isActive } = payload;
  if (id) {
    const existing = db.warehouses.find((w) => w.id === id);
    if (existing) {
      if (name !== undefined && name.trim()) existing.name = name.trim();
      if (isActive !== undefined) existing.isActive = isActive;
    }
  } else {
    if (!name?.trim()) throw new EngineError(400, 'يرجى إدخال اسم المخزن');
    const newId = `wh-${Date.now()}`;
    db.warehouses.push({ id: newId, name: name.trim(), isActive: isActive ?? true });
    for (const item of db.items) {
      item.stockByWarehouse[newId] = 0;
      item.reservedByWarehouse[newId] = 0;
    }
  }
  return db;
}

export function engineDeleteWarehouse(db: SahlDatabase, id: string): SahlDatabase {
  if (db.warehouses.length <= 1) throw new EngineError(400, 'لا يمكن حذف آخر مخزن');
  db.warehouses = db.warehouses.filter((w) => w.id !== id);
  return db;
}

export function engineSaveSafe(
  db: SahlDatabase,
  payload: {
    id?: string;
    name?: string;
    balance?: number;
    commissionPercent?: number;
    minCommission?: number;
    fixedCommission?: number;
    isActive?: boolean;
  }
): SahlDatabase {
  const { id, name, balance, commissionPercent, minCommission, fixedCommission, isActive } = payload;
  if (id) {
    const existing = db.safes.find((s) => s.id === id);
    if (existing) {
      if (name !== undefined && name.trim()) existing.name = name.trim();
      if (commissionPercent !== undefined) existing.commissionPercent = Math.max(0, Number(commissionPercent) || 0);
      if (minCommission !== undefined) existing.minCommission = Math.max(0, Number(minCommission) || 0);
      if (fixedCommission !== undefined) existing.fixedCommission = Math.max(0, Number(fixedCommission) || 0);
      if (isActive !== undefined) existing.isActive = isActive;
    }
  } else {
    if (!name?.trim()) throw new EngineError(400, 'يرجى إدخال اسم الخزينة');
    db.safes.push({
      id: `safe-${Date.now()}`,
      name: name.trim(),
      balance: Number(balance) || 0,
      commissionPercent: Math.max(0, Number(commissionPercent) || 0),
      minCommission: Math.max(0, Number(minCommission) || 0),
      fixedCommission: Math.max(0, Number(fixedCommission) || 0),
      isActive: isActive ?? true,
    });
  }
  return db;
}

export function engineDeleteSafe(db: SahlDatabase, id: string): SahlDatabase {
  if (db.safes.length <= 1) throw new EngineError(400, 'لا يمكن حذف آخر خزينة');
  db.safes = db.safes.filter((s) => s.id !== id);
  return db;
}

export function engineReorderEntities(
  db: SahlDatabase,
  kind: 'warehouses' | 'safes' | 'users',
  orderedIds: string[]
): SahlDatabase {
  if (!Array.isArray(orderedIds)) throw new EngineError(400, 'بيانات الترتيب غير صالحة');
  const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));
  const sortByOrder = <T extends { id: string }>(arr: T[]) =>
    [...arr].sort((a, b) => (orderMap.get(a.id) ?? 9999) - (orderMap.get(b.id) ?? 9999));

  if (kind === 'warehouses') db.warehouses = sortByOrder(db.warehouses);
  else if (kind === 'safes') db.safes = sortByOrder(db.safes);
  else if (kind === 'users') db.users = sortByOrder(db.users);
  return db;
}

export function engineSaveUser(db: SahlDatabase, userPayload: UserAccount): SahlDatabase {
  if (!userPayload.username?.trim()) throw new EngineError(400, 'يرجى إدخال اسم المستخدم');
  const existingIdx = db.users.findIndex((u) => u.id === userPayload.id);
  if (existingIdx >= 0) {
    db.users[existingIdx] = userPayload;
  } else {
    db.users.push({ ...userPayload, id: `usr-${Date.now()}` });
  }
  return db;
}

export function engineDeleteUser(db: SahlDatabase, id: string): SahlDatabase {
  if (db.users.length <= 1 || id === 'usr-admin') {
    throw new EngineError(400, 'لا يمكن حذف مدير النظام الأساسي');
  }
  db.users = db.users.filter((u) => u.id !== id);
  return db;
}

export function engineSaveItem(db: SahlDatabase, item: Item): SahlDatabase {
  if (!item.name?.trim()) throw new EngineError(400, 'يرجى إدخال اسم الصنف');
  const normalizedItem: Item = {
    ...item,
    name: item.name.trim(),
    locationColumn: (item.locationColumn || '').trim(),
    locationShelf: (item.locationShelf || '').trim(),
  };
  if (normalizedItem.category && !db.itemCategories.includes(normalizedItem.category)) {
    db.itemCategories.push(normalizedItem.category);
  }
  const existingIdx = db.items.findIndex((i) => i.id === normalizedItem.id);
  if (existingIdx >= 0) {
    db.items[existingIdx] = normalizedItem;
  } else {
    const maxCode = db.items.reduce((m, i) => Math.max(m, i.codeNumber), 0);
    db.items.push({
      ...normalizedItem,
      id: `itm-${Date.now()}`,
      codeNumber: normalizedItem.codeNumber || maxCode + 1,
    });
  }
  return db;
}

export function engineImportItems(
  db: SahlDatabase,
  payload: {
    items: Array<Partial<Item> & { name: string; initialStock?: number }>;
    warehouseId?: string;
    duplicateMode?: 'skip' | 'update' | 'create_new';
    updateStockOnMatch?: boolean;
  }
) {
  const { items: incomingItems, warehouseId, duplicateMode = 'skip', updateStockOnMatch = false } = payload;
  if (!Array.isArray(incomingItems) || incomingItems.length === 0) {
    throw new EngineError(400, 'لا توجد أصناف صالحة للاستيراد');
  }

  const targetWhId =
    warehouseId && db.warehouses.some((w) => w.id === warehouseId)
      ? warehouseId
      : db.warehouses[0]?.id || 'wh-1';

  let maxCode = db.items.reduce((m, i) => Math.max(m, i.codeNumber || 0), 0);
  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (let idx = 0; idx < incomingItems.length; idx++) {
    const raw = incomingItems[idx];
    const name = String(raw.name || '').trim();
    if (!name) {
      skippedCount += 1;
      continue;
    }

    const codeNumber = Number(raw.codeNumber) > 0 ? Math.floor(Number(raw.codeNumber)) : 0;
    const barcode = String(raw.barcode || '').trim();
    const itemCode1 = String(raw.itemCode1 || '').trim();
    const itemCode2 = String(raw.itemCode2 || '').trim();
    const category = String(raw.category || '').trim();
    const brand = String(raw.brand || '').trim();
    const manufacturer = String(raw.manufacturer || '').trim();
    const locationColumn = String(raw.locationColumn || '').trim();
    const locationShelf = String(raw.locationShelf || '').trim();
    const baseUnit = String(raw.baseUnit || '').trim() || 'قطعة';
    let salePrice = Math.max(0, Number(raw.salePrice) || 0);
    const salePrice2 = Math.max(0, Number(raw.salePrice2) || 0);
    const salePrice3 = Math.max(0, Number(raw.salePrice3) || 0);
    let minPrice = Math.max(0, Number(raw.minPrice) || 0);
    const discountPercent = Math.max(0, Math.min(100, Number(raw.discountPercent) || 0));
    const minQuantity = Math.max(0, Number(raw.minQuantity) || 0);
    const avgPurchasePrice = Math.max(0, Number(raw.avgPurchasePrice) || 0);
    const lastPurchasePrice = Math.max(0, Number(raw.lastPurchasePrice) || avgPurchasePrice);
    const initialStock = Number.isFinite(Number(raw.initialStock)) ? Number(raw.initialStock) : 0;

    if (salePrice === 0 && avgPurchasePrice > 0) {
      const resolved = resolveCategoryMarginRule(db.settings, category);
      if (resolved) {
        const calc = calculatePricesFromMargin(avgPurchasePrice, resolved.rule);
        salePrice = calc.salePrice;
        if (minPrice === 0 && calc.minPrice !== undefined) {
          minPrice = calc.minPrice;
        }
      }
    }

    if (category && !db.itemCategories.includes(category)) {
      db.itemCategories.push(category);
    }

    const existing =
      duplicateMode === 'create_new'
        ? undefined
        : db.items.find(
            (existingItem) =>
              (codeNumber > 0 && existingItem.codeNumber === codeNumber) ||
              (barcode !== '' && existingItem.barcode === barcode) ||
              (itemCode1 !== '' && existingItem.itemCode1 === itemCode1) ||
              existingItem.name.trim().toLowerCase() === name.toLowerCase()
          );

    if (existing) {
      if (duplicateMode === 'skip') {
        skippedCount += 1;
        continue;
      }
      existing.name = name;
      if (category) existing.category = category;
      if (brand) existing.brand = brand;
      if (manufacturer) existing.manufacturer = manufacturer;
      if (locationColumn) existing.locationColumn = locationColumn;
      if (locationShelf) existing.locationShelf = locationShelf;
      if (barcode) existing.barcode = barcode;
      if (itemCode1) existing.itemCode1 = itemCode1;
      if (itemCode2) existing.itemCode2 = itemCode2;
      if (baseUnit) {
        existing.baseUnit = baseUnit;
        if (existing.units[0]) {
          existing.units[0].name = baseUnit;
        }
      }
      if (raw.salePrice !== undefined) {
        existing.salePrice = salePrice;
        if (existing.units[0]) existing.units[0].salePrice = salePrice;
      }
      if (raw.salePrice2 !== undefined) existing.salePrice2 = salePrice2;
      if (raw.salePrice3 !== undefined) existing.salePrice3 = salePrice3;
      if (raw.minPrice !== undefined) existing.minPrice = minPrice;
      if (raw.discountPercent !== undefined) existing.discountPercent = discountPercent;
      if (raw.minQuantity !== undefined) existing.minQuantity = minQuantity;
      if (raw.avgPurchasePrice !== undefined) {
        existing.avgPurchasePrice = avgPurchasePrice;
        existing.lastPurchasePrice = lastPurchasePrice;
      }
      if (updateStockOnMatch && raw.initialStock !== undefined) {
        existing.stockByWarehouse[targetWhId] = initialStock;
      }
      updatedCount += 1;
    } else {
      const assignedCode =
        codeNumber > 0 && !db.items.some((x) => x.codeNumber === codeNumber)
          ? codeNumber
          : ++maxCode;
      if (assignedCode > maxCode) maxCode = assignedCode;

      const stockByWarehouse: Record<string, number> = {};
      const reservedByWarehouse: Record<string, number> = {};
      for (const wh of db.warehouses) {
        stockByWarehouse[wh.id] = wh.id === targetWhId ? initialStock : 0;
        reservedByWarehouse[wh.id] = 0;
      }

      const newId = `itm-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
      db.items.push({
        id: newId,
        codeNumber: assignedCode,
        name,
        salePrice,
        salePrice2,
        salePrice3,
        discountPercent,
        minPrice,
        category,
        brand,
        manufacturer,
        extraCat4: '',
        locationColumn,
        locationShelf,
        barcode,
        itemCode1,
        itemCode2,
        minQuantity,
        showInTouchMenu: false,
        isService: Boolean(raw.isService),
        isUnused: false,
        baseUnit,
        units: [
          {
            id: `u-${Date.now()}-${idx}`,
            name: baseUnit,
            ratioToBase: 1,
            salePrice,
          },
        ],
        stockByWarehouse,
        reservedByWarehouse,
        avgPurchasePrice,
        lastPurchasePrice,
        purchaseHistory: [],
        serialNumbers: [],
      });
      addedCount += 1;
    }
  }

  return {
    db,
    summary: {
      addedCount,
      updatedCount,
      skippedCount,
      totalProcessed: incomingItems.length,
    },
  };
}

export function engineBulkUpdatePrices(
  db: SahlDatabase,
  updates: Array<{
    id: string;
    salePrice: number;
    salePrice2?: number;
    salePrice3?: number;
    minPrice?: number;
    discountPercent?: number;
  }>
): SahlDatabase {
  for (const upd of updates) {
    const itm = db.items.find((i) => i.id === upd.id);
    if (itm) {
      if (upd.salePrice !== undefined && !Number.isNaN(Number(upd.salePrice))) {
        itm.salePrice = Number(upd.salePrice);
      }
      if (upd.salePrice2 !== undefined && !Number.isNaN(Number(upd.salePrice2))) {
        itm.salePrice2 = Number(upd.salePrice2);
      }
      if (upd.salePrice3 !== undefined && !Number.isNaN(Number(upd.salePrice3))) {
        itm.salePrice3 = Number(upd.salePrice3);
      }
      if (upd.minPrice !== undefined && !Number.isNaN(Number(upd.minPrice))) {
        itm.minPrice = Number(upd.minPrice);
      }
      if (upd.discountPercent !== undefined && !Number.isNaN(Number(upd.discountPercent))) {
        itm.discountPercent = Number(upd.discountPercent);
      }
      if (itm.units[0]) itm.units[0].salePrice = itm.salePrice;
    }
  }
  return db;
}

export function engineDeleteItem(db: SahlDatabase, id: string): SahlDatabase {
  db.items = db.items.filter((i) => i.id !== id);
  return db;
}

export function engineSaveAccount(db: SahlDatabase, acc: Account): SahlDatabase {
  if (!acc.name?.trim()) throw new EngineError(400, 'يرجى إدخال اسم الحساب');
  const existingIdx = db.accounts.findIndex((a) => a.id === acc.id);
  if (existingIdx >= 0) {
    db.accounts[existingIdx] = acc;
  } else {
    const maxNum = db.accounts.reduce((m, a) => Math.max(m, a.accountNumber), 0);
    db.accounts.push({
      ...acc,
      id: `acc-${Date.now()}`,
      accountNumber: acc.accountNumber || maxNum + 1,
      credit: acc.openingCredit || 0,
      debit: acc.openingDebit || 0,
    });
  }
  return db;
}

export function engineDeleteAccount(db: SahlDatabase, id: string): SahlDatabase {
  db.accounts = db.accounts.filter((a) => a.id !== id);
  return db;
}

export function engineSaveInvoice(db: SahlDatabase, invoice: Invoice) {
  if (!invoice.lines || invoice.lines.length === 0) {
    throw new EngineError(400, 'لا يمكن حفظ فاتورة فارغة');
  }
  if (invoice.type === 'transfer' && (!invoice.toWarehouseId || invoice.warehouseId === invoice.toWarehouseId)) {
    throw new EngineError(400, 'يرجى اختيار مخزن محول إليه مختلف عن المخزن المصدر');
  }

  const existingIdx = db.invoices.findIndex((inv) => inv.id === invoice.id);
  if (existingIdx >= 0) {
    applyInvoiceEffects(db, db.invoices[existingIdx], true);
    const accountBeforeEdit = invoice.accountId ? db.accounts.find((a) => a.id === invoice.accountId) : null;
    invoice.previousBalance = accountBeforeEdit
      ? Number((accountBeforeEdit.debit - accountBeforeEdit.credit).toFixed(2))
      : 0;
    if (
      invoice.type === 'sale' &&
      invoice.paymentMethod === 'cash' &&
      invoice.tenderedAmount !== undefined
    ) {
      const effectivePaid = Math.max(0, Math.min(invoice.netTotal, invoice.tenderedAmount));
      invoice.paidAmount = invoice.accountId ? effectivePaid : invoice.netTotal;
    }
    applyInvoiceEffects(db, invoice, false);
    const accountAfterEdit = invoice.accountId ? db.accounts.find((a) => a.id === invoice.accountId) : null;
    if (accountAfterEdit) {
      invoice.currentBalance = Number((accountAfterEdit.debit - accountAfterEdit.credit).toFixed(2));
    } else if (
      invoice.type === 'sale' &&
      invoice.paymentMethod === 'cash' &&
      invoice.tenderedAmount !== undefined &&
      invoice.tenderedAmount < invoice.netTotal
    ) {
      invoice.currentBalance = Number(
        (invoice.netTotal - Math.max(0, invoice.tenderedAmount)).toFixed(2)
      );
    } else {
      invoice.currentBalance = invoice.previousBalance;
    }
    db.invoices[existingIdx] = invoice;
    return { db, savedInvoice: invoice };
  }

  const sameTypeMax = db.invoices
    .filter((i) => i.type === invoice.type)
    .reduce((m, i) => Math.max(m, i.invoiceNumber), invoice.type === 'sale' ? 3200 : 0);

  const accountBefore = invoice.accountId ? db.accounts.find((a) => a.id === invoice.accountId) : null;
  const previousBalance = accountBefore ? accountBefore.debit - accountBefore.credit : 0;

  const savedInvoice: Invoice = {
    ...invoice,
    id: `inv-${Date.now()}`,
    invoiceNumber: invoice.invoiceNumber || sameTypeMax + 1,
    createdAt: new Date().toISOString(),
    previousBalance,
    lines:
      invoice.type === 'stock_count'
        ? invoice.lines.map((l) => {
            const item = db.items.find((i) => i.id === l.itemId);
            return {
              ...l,
              availableQty: item ? item.stockByWarehouse[invoice.warehouseId] ?? 0 : l.availableQty,
            };
          })
        : invoice.lines,
  };

  applyInvoiceEffects(db, savedInvoice, false);

  const accountAfter = savedInvoice.accountId ? db.accounts.find((a) => a.id === savedInvoice.accountId) : null;
  savedInvoice.currentBalance = accountAfter ? accountAfter.debit - accountAfter.credit : 0;

  db.invoices.push(savedInvoice);
  return { db, savedInvoice };
}

export function engineUpdateInvoiceTender(
  db: SahlDatabase,
  invoiceId: string,
  payload: { tenderedAmount?: number; changeAmount?: number }
) {
  const inv = db.invoices.find((i) => i.id === invoiceId);
  if (!inv) throw new EngineError(404, 'الفاتورة غير موجودة');

  const { tenderedAmount, changeAmount } = payload;
  applyInvoiceEffects(db, inv, true);

  if (typeof tenderedAmount === 'number' && !Number.isNaN(tenderedAmount)) {
    inv.tenderedAmount = Number(tenderedAmount.toFixed(2));
  }
  if (typeof changeAmount === 'number' && !Number.isNaN(changeAmount)) {
    inv.changeAmount = Number(changeAmount.toFixed(2));
  }

  if (inv.type === 'sale' && inv.paymentMethod === 'cash' && inv.tenderedAmount !== undefined) {
    const effectivePaid = Math.max(0, Math.min(inv.netTotal, inv.tenderedAmount));
    inv.paidAmount = inv.accountId ? effectivePaid : inv.netTotal;
  }

  applyInvoiceEffects(db, inv, false);

  if (inv.accountId) {
    const accountAfter = db.accounts.find((a) => a.id === inv.accountId);
    if (accountAfter) {
      inv.currentBalance = Number((accountAfter.debit - accountAfter.credit).toFixed(2));
    }
  } else if (
    inv.type === 'sale' &&
    inv.paymentMethod === 'cash' &&
    inv.tenderedAmount !== undefined &&
    inv.tenderedAmount < inv.netTotal
  ) {
    const unpaidRemainder = Number((inv.netTotal - Math.max(0, inv.tenderedAmount)).toFixed(2));
    inv.currentBalance = Number(((inv.previousBalance || 0) + unpaidRemainder).toFixed(2));
  } else {
    inv.currentBalance = inv.previousBalance || 0;
  }

  return { db, savedInvoice: inv };
}

export function engineUpdateInvoiceDueDate(
  db: SahlDatabase,
  invoiceId: string,
  dueDate?: string | null
) {
  const inv = db.invoices.find((i) => i.id === invoiceId);
  if (!inv) throw new EngineError(404, 'الفاتورة غير موجودة');
  const cleaned = typeof dueDate === 'string' ? dueDate.trim() : '';
  if (cleaned && !/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    throw new EngineError(400, 'تاريخ الاستحقاق غير صالح');
  }
  inv.dueDate = cleaned || undefined;
  return { db, savedInvoice: inv };
}

export function engineDeleteInvoice(db: SahlDatabase, id: string): SahlDatabase {
  const idx = db.invoices.findIndex((i) => i.id === id);
  if (idx >= 0) {
    applyInvoiceEffects(db, db.invoices[idx], true);
    db.invoices.splice(idx, 1);
  }
  return db;
}

export function engineSaveTreasuryTx(db: SahlDatabase, tx: TreasuryTransaction) {
  if (!tx.amount || tx.amount <= 0) throw new EngineError(400, 'يرجى إدخال مبلغ صحيح');

  if (tx.type === 'payment' && tx.category && !db.expenseCategories.includes(tx.category)) {
    db.expenseCategories.push(tx.category);
  }
  if (tx.type === 'receipt' && tx.category && !db.revenueCategories.includes(tx.category)) {
    db.revenueCategories.push(tx.category);
  }

  const existingIdx = tx.id ? db.treasuryTransactions.findIndex((t) => t.id === tx.id) : -1;
  if (existingIdx >= 0) {
    applyTreasuryEffects(db, db.treasuryTransactions[existingIdx], true);
    applyTreasuryEffects(db, tx, false);
    db.treasuryTransactions[existingIdx] = tx;
    return { db, savedTx: tx };
  }

  const maxNum = db.treasuryTransactions.reduce((m, t) => Math.max(m, t.movementNumber), 0);
  const savedTx: TreasuryTransaction = {
    ...tx,
    id: `tr-${Date.now()}`,
    movementNumber: tx.movementNumber || maxNum + 1,
    createdAt: tx.createdAt || new Date().toISOString(),
  };

  applyTreasuryEffects(db, savedTx, false);
  db.treasuryTransactions.push(savedTx);
  return { db, savedTx };
}

export function engineDeleteTreasuryTx(db: SahlDatabase, id: string): SahlDatabase {
  const idx = db.treasuryTransactions.findIndex((t) => t.id === id);
  if (idx >= 0) {
    applyTreasuryEffects(db, db.treasuryTransactions[idx], true);
    db.treasuryTransactions.splice(idx, 1);
  }
  return db;
}

export function engineSaveStockOperation(db: SahlDatabase, op: StockOperation): SahlDatabase {
  const maxNum = db.stockOperations.reduce((m, o) => Math.max(m, o.operationNumber), 0);
  const savedOp: StockOperation = {
    ...op,
    id: `sop-${Date.now()}`,
    operationNumber: maxNum + 1,
  };

  for (const line of savedOp.lines) {
    const item = db.items.find((i) => i.id === line.itemId);
    if (!item) continue;

    if (savedOp.type === 'transfer' && savedOp.toWarehouseId) {
      const fromQty = item.stockByWarehouse[savedOp.fromWarehouseId] ?? 0;
      const toQty = item.stockByWarehouse[savedOp.toWarehouseId] ?? 0;
      item.stockByWarehouse[savedOp.fromWarehouseId] = Number((fromQty - line.actualOrChangeQty).toFixed(4));
      item.stockByWarehouse[savedOp.toWarehouseId] = Number((toQty + line.actualOrChangeQty).toFixed(4));
    } else if (savedOp.type === 'count') {
      item.stockByWarehouse[savedOp.fromWarehouseId] = Number(line.actualOrChangeQty.toFixed(4));
    } else if (savedOp.type === 'adjust') {
      const fromQty = item.stockByWarehouse[savedOp.fromWarehouseId] ?? 0;
      item.stockByWarehouse[savedOp.fromWarehouseId] = Number((fromQty + line.actualOrChangeQty).toFixed(4));
    }
  }

  db.stockOperations.push(savedOp);
  return db;
}

export function engineSaveInstallmentContract(db: SahlDatabase, contract: InstallmentContract): SahlDatabase {
  const maxNum = db.installments.reduce((m, c) => Math.max(m, c.contractNumber), 100);
  const saved: InstallmentContract = {
    ...contract,
    id: `inst-${Date.now()}`,
    contractNumber: maxNum + 1,
  };
  db.installments.push(saved);
  return db;
}

export function enginePayInstallmentEntry(
  db: SahlDatabase,
  contractId: string,
  payload: { entryId: string; amount: number; safeId: string; username: string }
): SahlDatabase {
  const { entryId, amount, safeId, username } = payload;
  const contract = db.installments.find((c) => c.id === contractId);
  if (!contract) throw new EngineError(404, 'العقد غير موجود');
  const entry = contract.installments.find((e) => e.id === entryId);
  if (!entry) throw new EngineError(404, 'القسط غير موجود');

  const payAmount = Number(amount);
  entry.paidAmount = Number((entry.paidAmount + payAmount).toFixed(2));
  entry.status = entry.paidAmount >= entry.amount ? 'paid' : 'partial';
  entry.paidDate = new Date().toISOString().slice(0, 10);
  contract.remainingPrincipal = Math.max(0, Number((contract.remainingPrincipal - payAmount).toFixed(2)));

  const safe = db.safes.find((s) => s.id === safeId);
  const commission = calculateSafeCommission(safe, payAmount);
  if (safe) {
    safe.balance = Number((safe.balance + (payAmount - commission)).toFixed(2));
  }

  const maxMove = db.treasuryTransactions.reduce((m, t) => Math.max(m, t.movementNumber), 0);
  db.treasuryTransactions.push({
    id: `tr-${Date.now()}`,
    movementNumber: maxMove + 1,
    type: 'receipt',
    amount: payAmount,
    safeCommission: commission,
    accountId: contract.accountId,
    accountName: contract.accountName,
    category: 'سداد أقساط',
    notes: `سداد قسط رقم ${entry.number} - عقد #${contract.contractNumber}`,
    safeId,
    safeName: safe?.name || 'الخزينة العامة',
    reference: `INST-${contract.contractNumber}`,
    date: new Date().toISOString().slice(0, 10),
    time: new Date().toLocaleTimeString('ar-EG'),
    createdAt: new Date().toISOString(),
    username,
  });

  return db;
}

export function engineSavePartner(db: SahlDatabase, partner: Partial<Partner>) {
  const name = String(partner.name || '').trim();
  if (!name) throw new EngineError(400, 'يرجى إدخال اسم الشريك');

  db.partners = db.partners || [];
  db.partnerTransactions = db.partnerTransactions || [];

  const existingIdx = partner.id ? db.partners.findIndex((p) => p.id === partner.id) : -1;
  if (existingIdx >= 0) {
    const cleanExitDate = partner.exitDate ? String(partner.exitDate).trim() : undefined;
    const updated: Partner = {
      ...db.partners[existingIdx],
      name,
      phone: String(partner.phone || '').trim(),
      email: String(partner.email || '').trim(),
      notes: String(partner.notes || '').trim(),
      joinDate: partner.joinDate || db.partners[existingIdx].joinDate,
      exitDate: cleanExitDate || undefined,
      isActive:
        partner.isActive !== undefined
          ? Boolean(partner.isActive)
          : cleanExitDate
            ? false
            : true,
    };
    db.partners[existingIdx] = updated;
    for (const tx of db.partnerTransactions) {
      if (tx.partnerId === updated.id) {
        tx.partnerName = updated.name;
      }
    }
    return { db, savedPartner: updated };
  }

  const maxCode = db.partners.reduce((m, p) => Math.max(m, p.codeNumber || 0), 0);
  const cleanExitDate = partner.exitDate ? String(partner.exitDate).trim() : undefined;
  const savedPartner: Partner = {
    id: `prt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    codeNumber: maxCode + 1,
    name,
    phone: String(partner.phone || '').trim(),
    email: String(partner.email || '').trim(),
    notes: String(partner.notes || '').trim(),
    joinDate: partner.joinDate || new Date().toISOString().slice(0, 10),
    exitDate: cleanExitDate || undefined,
    isActive:
      partner.isActive !== undefined
        ? Boolean(partner.isActive)
        : cleanExitDate
          ? false
          : true,
  };
  db.partners.push(savedPartner);
  return { db, savedPartner };
}

export function engineDeletePartner(db: SahlDatabase, id: string): SahlDatabase {
  db.partners = db.partners || [];
  db.partnerTransactions = db.partnerTransactions || [];

  const hasTx = db.partnerTransactions.some((t) => t.partnerId === id);
  if (hasTx) {
    throw new EngineError(400, 'لا يمكن حذف شريك لديه حركات رأس مال أو أرباح مسجلة');
  }

  db.partners = db.partners.filter((p) => p.id !== id);
  return db;
}

export function engineSavePartnerTransaction(
  db: SahlDatabase,
  payload: Partial<PartnerTransaction> & {
    postToSafe?: boolean;
    type?: PartnerTransactionType;
  }
) {
  db.partners = db.partners || [];
  db.partnerTransactions = db.partnerTransactions || [];

  const partner = db.partners.find((p) => p.id === payload.partnerId);
  if (!partner) throw new EngineError(404, 'الشريك غير موجود');

  const amount = Number(payload.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new EngineError(400, 'يرجى إدخال مبلغ صحيح أكبر من صفر');
  }

  const txType = payload.type || 'capital_deposit';
  const date = String(payload.date || new Date().toISOString().slice(0, 10));

  let sharePriceAtTx = Number(payload.sharePriceAtTx) || 0;
  let sharesDelta = 0;

  if (txType === 'capital_deposit' || txType === 'capital_withdrawal') {
    if (!Number.isFinite(sharePriceAtTx) || sharePriceAtTx <= 0) {
      throw new EngineError(400, 'يرجى تحديد سعر السهم وقت العملية بشكل صحيح');
    }
    const computedShares = Number((amount / sharePriceAtTx).toFixed(4));
    if (txType === 'capital_withdrawal') {
      const currentShares = db.partnerTransactions
        .filter((t) => t.partnerId === partner.id)
        .reduce((s, t) => s + t.sharesDelta, 0);
      if (computedShares > currentShares + 0.001) {
        throw new EngineError(400, 'عدد الأسهم المطلوب سحبها أكبر من رصيد أسهم الشريك الحالي');
      }
      sharesDelta = -computedShares;
    } else {
      sharesDelta = computedShares;
    }
  } else {
    sharePriceAtTx = 0;
    sharesDelta = 0;
  }

  const maxNum = db.partnerTransactions.reduce((m, t) => Math.max(m, t.transactionNumber || 0), 0);
  const txNum = maxNum + 1;

  let treasuryTxId: string | undefined;
  let safeName = '';
  let safeId: string | undefined;

  if (payload.postToSafe && payload.safeId) {
    const safe = db.safes.find((s) => s.id === payload.safeId);
    if (!safe) throw new EngineError(404, 'الخزينة المختارة غير موجودة');
    safeId = safe.id;
    safeName = safe.name;
    const maxMove = db.treasuryTransactions.reduce((m, t) => Math.max(m, t.movementNumber), 0);
    const isDeposit = txType === 'capital_deposit';
    const category = isDeposit
      ? 'إيداع رأس مال شريك'
      : txType === 'capital_withdrawal'
        ? 'تخارج شريك'
        : 'توزيع أرباح / مسحوبات شريك';
    const treasuryTx: TreasuryTransaction = {
      id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      movementNumber: maxMove + 1,
      type: isDeposit ? 'receipt' : 'payment',
      amount: Number(amount.toFixed(2)),
      accountId: null,
      accountName: partner.name,
      category,
      notes: String(payload.notes || '').trim() || `${category} - ${partner.name}`,
      safeId: safe.id,
      safeName: safe.name,
      reference: `PRT-${txNum}`,
      date,
      time: new Date().toLocaleTimeString('ar-EG'),
      createdAt: new Date().toISOString(),
      username: String(payload.username || 'مدير النظام'),
    };
    applyTreasuryEffects(db, treasuryTx, false);
    db.treasuryTransactions.push(treasuryTx);
    treasuryTxId = treasuryTx.id;
  }

  const hasPriorDeposit = db.partnerTransactions.some(
    (t) => t.partnerId === partner.id && t.type === 'capital_deposit'
  );
  if (!hasPriorDeposit && txType === 'capital_deposit' && date) {
    partner.joinDate = date;
  }
  if (txType === 'capital_deposit') {
    partner.isActive = true;
    if (partner.exitDate && date >= partner.exitDate) {
      partner.exitDate = undefined;
    }
  } else if (txType === 'capital_withdrawal') {
    const sharesAfter =
      db.partnerTransactions
        .filter((t) => t.partnerId === partner.id)
        .reduce((s, t) => s + t.sharesDelta, 0) + sharesDelta;
    if (sharesAfter <= 0.0001) {
      partner.isActive = false;
      partner.exitDate = date;
    }
  }

  const savedTx: PartnerTransaction = {
    id: `ptx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    transactionNumber: txNum,
    partnerId: partner.id,
    partnerName: partner.name,
    type: txType,
    date,
    amount: Number(amount.toFixed(2)),
    equityBeforeTx: Number(payload.equityBeforeTx) || 0,
    totalSharesBeforeTx: Number(payload.totalSharesBeforeTx) || 0,
    sharePriceAtTx: Number(sharePriceAtTx.toFixed(4)),
    sharesDelta,
    safeId,
    safeName,
    treasuryTxId,
    notes: String(payload.notes || '').trim(),
    username: String(payload.username || 'مدير النظام'),
    createdAt: new Date().toISOString(),
  };

  db.partnerTransactions.push(savedTx);
  return { db, savedTx };
}

export function engineDeletePartnerTransaction(db: SahlDatabase, id: string): SahlDatabase {
  db.partnerTransactions = db.partnerTransactions || [];
  const idx = db.partnerTransactions.findIndex((t) => t.id === id);
  if (idx < 0) throw new EngineError(404, 'الحركة غير موجودة');

  const target = db.partnerTransactions[idx];
  if (target.treasuryTxId) {
    const trIdx = db.treasuryTransactions.findIndex((t) => t.id === target.treasuryTxId);
    if (trIdx >= 0) {
      applyTreasuryEffects(db, db.treasuryTransactions[trIdx], true);
      db.treasuryTransactions.splice(trIdx, 1);
    }
  }

  db.partnerTransactions.splice(idx, 1);

  if (target.type === 'capital_withdrawal') {
    const partnerObj = (db.partners || []).find((p) => p.id === target.partnerId);
    if (partnerObj) {
      const remainingShares = db.partnerTransactions
        .filter((t) => t.partnerId === target.partnerId)
        .reduce((s, t) => s + t.sharesDelta, 0);
      if (remainingShares > 0.0001 && partnerObj.exitDate === target.date) {
        partnerObj.isActive = true;
        partnerObj.exitDate = undefined;
      }
    }
  }

  return db;
}

export function engineSavePartnerDistributionBatch(
  db: SahlDatabase,
  payload: {
    date?: string;
    batchTitle?: string;
    safeId?: string;
    postToSafe?: boolean;
    notes?: string;
    username?: string;
    items?: Array<{
      partnerId: string;
      amount: number;
      expectedSharePercent?: number;
      expectedAmount?: number;
    }>;
  }
) {
  db.partners = db.partners || [];
  db.partnerTransactions = db.partnerTransactions || [];

  const date = String(payload.date || new Date().toISOString().slice(0, 10));
  const batchTitle = String(payload.batchTitle || '').trim() || `توزيع أرباح ${date}`;
  const validItems = (payload.items || []).filter((it) => Number(it.amount) > 0);
  if (validItems.length === 0) {
    throw new EngineError(400, 'يرجى إدخال مبلغ توزيع أكبر من صفر لشريك واحد على الأقل');
  }

  let safe = null;
  if (payload.postToSafe && payload.safeId) {
    safe = db.safes.find((s) => s.id === payload.safeId) || null;
    if (!safe) throw new EngineError(404, 'الخزينة المختارة غير موجودة');
  }

  const batchId = `pdist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  let nextTxNum = db.partnerTransactions.reduce(
    (m, t) => Math.max(m, t.transactionNumber || 0),
    0
  );
  let nextMoveNum = db.treasuryTransactions.reduce(
    (m, t) => Math.max(m, t.movementNumber || 0),
    0
  );
  const nowIso = new Date().toISOString();
  const createdTxs: PartnerTransaction[] = [];

  for (const entry of validItems) {
    const partner = db.partners.find((p) => p.id === entry.partnerId);
    if (!partner) throw new EngineError(404, `الشريك غير موجود (${entry.partnerId})`);
    const amount = Number(Number(entry.amount).toFixed(2));
    nextTxNum += 1;

    let treasuryTxId: string | undefined;
    if (safe) {
      nextMoveNum += 1;
      const treasuryTx: TreasuryTransaction = {
        id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        movementNumber: nextMoveNum,
        type: 'payment',
        amount,
        accountId: null,
        accountName: partner.name,
        category: 'توزيع أرباح / مسحوبات شريك',
        notes: String(payload.notes || '').trim() || `${batchTitle} - ${partner.name}`,
        safeId: safe.id,
        safeName: safe.name,
        reference: `PRT-${nextTxNum}`,
        date,
        time: new Date().toLocaleTimeString('ar-EG'),
        createdAt: nowIso,
        username: String(payload.username || 'مدير النظام'),
      };
      applyTreasuryEffects(db, treasuryTx, false);
      db.treasuryTransactions.push(treasuryTx);
      treasuryTxId = treasuryTx.id;
    }

    const ptx: PartnerTransaction = {
      id: `ptx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      transactionNumber: nextTxNum,
      partnerId: partner.id,
      partnerName: partner.name,
      type: 'profit_withdrawal',
      date,
      amount,
      equityBeforeTx: 0,
      totalSharesBeforeTx: 0,
      sharePriceAtTx: 0,
      sharesDelta: 0,
      safeId: safe ? safe.id : undefined,
      safeName: safe ? safe.name : '',
      treasuryTxId,
      batchId,
      batchTitle,
      expectedSharePercent:
        entry.expectedSharePercent !== undefined
          ? Number(Number(entry.expectedSharePercent).toFixed(2))
          : undefined,
      expectedAmount:
        entry.expectedAmount !== undefined
          ? Number(Number(entry.expectedAmount).toFixed(2))
          : undefined,
      notes: String(payload.notes || '').trim() || batchTitle,
      username: String(payload.username || 'مدير النظام'),
      createdAt: nowIso,
    };
    db.partnerTransactions.push(ptx);
    createdTxs.push(ptx);
  }

  return { db, batchId, createdTxs };
}

export function engineDeletePartnerDistributionBatch(db: SahlDatabase, batchId: string): SahlDatabase {
  db.partnerTransactions = db.partnerTransactions || [];
  const targets = db.partnerTransactions.filter((t) => t.batchId === batchId);
  if (targets.length === 0) throw new EngineError(404, 'دفعة التوزيع غير موجودة');

  for (const target of targets) {
    if (target.treasuryTxId) {
      const trIdx = db.treasuryTransactions.findIndex((t) => t.id === target.treasuryTxId);
      if (trIdx >= 0) {
        applyTreasuryEffects(db, db.treasuryTransactions[trIdx], true);
        db.treasuryTransactions.splice(trIdx, 1);
      }
    }
  }

  db.partnerTransactions = db.partnerTransactions.filter((t) => t.batchId !== batchId);
  return db;
}

export function engineRestoreBackup(
  payload: SahlDatabase,
  preserveLicenseFrom?: SahlDatabase | null
): SahlDatabase {
  if (!payload || !payload.settings || !Array.isArray(payload.items)) {
    throw new EngineError(400, 'ملف النسخة الاحتياطية غير صالح');
  }
  const normalized = normalizeDb(payload);
  if (preserveLicenseFrom?.settings?.appLicense) {
    normalized.settings.appLicense = structuredClone(preserveLicenseFrom.settings.appLicense);
  }
  return normalized;
}

export function engineResetDemo(preserveLicenseFrom?: SahlDatabase | null): SahlDatabase {
  const fresh = normalizeDb(createSeedDatabase());
  if (preserveLicenseFrom?.settings?.appLicense) {
    fresh.settings.appLicense = structuredClone(preserveLicenseFrom.settings.appLicense);
  }
  return fresh;
}

/**
 * Executes any `/api/*` mutation locally on a cloned database when the backend
 * is unreachable (e.g. offline or static deployment fallback).
 */
export function executeLocalApiMutation(
  currentDb: SahlDatabase,
  url: string,
  method: string,
  body?: unknown
): unknown {
  const db = structuredClone(currentDb);
  ensureAppLicense(db.settings);

  if (url === '/api/owner/license/verify' && method === 'POST') {
    const { ownerKey } = (body || {}) as { ownerKey?: string };
    return engineVerifyOwnerLicense(db, ownerKey || '');
  }
  if (url === '/api/owner/license' && method === 'POST') {
    return engineUpdateOwnerLicense(db, (body || {}) as UpdateOwnerLicensePayload);
  }
  if (url === '/api/owner/device/activate' && method === 'POST') {
    return engineActivateDevice(db, (body || {}) as ActivateDevicePayload);
  }
  if (url === '/api/owner/device/generate-code' && method === 'POST') {
    return engineGenerateDeviceActivationCode(
      db,
      (body || {}) as { ownerKey: string; targetDeviceId: string; label?: string; preApprove?: boolean }
    );
  }
  if (url === '/api/owner/device/revoke' && method === 'POST') {
    return engineRevokeAuthorizedDevice(
      db,
      (body || {}) as { ownerKey: string; targetDeviceId: string }
    );
  }

  assertLicenseActive(db);

  if (url === '/api/settings' && method === 'PUT') {
    return engineUpdateSettings(db, (body || {}) as Partial<AppSettings>);
  }
  if (url === '/api/item-categories' && method === 'POST') {
    return engineAddItemCategory(db, (body as { name?: string })?.name);
  }
  if (url === '/api/warehouses' && method === 'POST') {
    return engineSaveWarehouse(db, (body || {}) as { id?: string; name?: string; isActive?: boolean });
  }
  if (url.startsWith('/api/warehouses/') && method === 'DELETE') {
    return engineDeleteWarehouse(db, decodeURIComponent(url.slice('/api/warehouses/'.length)));
  }
  if (url === '/api/safes' && method === 'POST') {
    return engineSaveSafe(
      db,
      (body || {}) as {
        id?: string;
        name?: string;
        balance?: number;
        commissionPercent?: number;
        minCommission?: number;
        fixedCommission?: number;
        isActive?: boolean;
      }
    );
  }
  if (url.startsWith('/api/safes/') && method === 'DELETE') {
    return engineDeleteSafe(db, decodeURIComponent(url.slice('/api/safes/'.length)));
  }
  if (url === '/api/settings/reorder' && method === 'POST') {
    const { kind, orderedIds } = (body || {}) as {
      kind: 'warehouses' | 'safes' | 'users';
      orderedIds: string[];
    };
    return engineReorderEntities(db, kind, orderedIds);
  }
  if (url === '/api/users' && method === 'POST') {
    return engineSaveUser(db, body as UserAccount);
  }
  if (url.startsWith('/api/users/') && method === 'DELETE') {
    return engineDeleteUser(db, decodeURIComponent(url.slice('/api/users/'.length)));
  }
  if (url === '/api/items/import' && method === 'POST') {
    return engineImportItems(
      db,
      body as {
        items: Array<Partial<Item> & { name: string; initialStock?: number }>;
        warehouseId?: string;
        duplicateMode?: 'skip' | 'update' | 'create_new';
        updateStockOnMatch?: boolean;
      }
    );
  }
  if (url === '/api/items/bulk-prices' && method === 'POST') {
    const { updates } = (body || {}) as {
      updates: Array<{
        id: string;
        salePrice: number;
        salePrice2?: number;
        salePrice3?: number;
        minPrice?: number;
        discountPercent?: number;
      }>;
    };
    return engineBulkUpdatePrices(db, updates || []);
  }
  if (url === '/api/items' && method === 'POST') {
    return engineSaveItem(db, body as Item);
  }
  if (url.startsWith('/api/items/') && method === 'DELETE') {
    return engineDeleteItem(db, decodeURIComponent(url.slice('/api/items/'.length)));
  }
  if (url === '/api/accounts' && method === 'POST') {
    return engineSaveAccount(db, body as Account);
  }
  if (url.startsWith('/api/accounts/') && method === 'DELETE') {
    return engineDeleteAccount(db, decodeURIComponent(url.slice('/api/accounts/'.length)));
  }
  if (url === '/api/invoices' && method === 'POST') {
    return engineSaveInvoice(db, body as Invoice);
  }
  const tenderMatch = url.match(/^\/api\/invoices\/([^/]+)\/tender$/);
  if (tenderMatch && method === 'PATCH') {
    return engineUpdateInvoiceTender(
      db,
      decodeURIComponent(tenderMatch[1]),
      (body || {}) as { tenderedAmount?: number; changeAmount?: number }
    );
  }
  const dueDateMatch = url.match(/^\/api\/invoices\/([^/]+)\/due-date$/);
  if (dueDateMatch && method === 'PATCH') {
    return engineUpdateInvoiceDueDate(
      db,
      decodeURIComponent(dueDateMatch[1]),
      (body as { dueDate?: string | null } | undefined)?.dueDate
    );
  }
  if (url.startsWith('/api/invoices/') && method === 'DELETE') {
    return engineDeleteInvoice(db, decodeURIComponent(url.slice('/api/invoices/'.length)));
  }
  if (url === '/api/treasury' && method === 'POST') {
    return engineSaveTreasuryTx(db, body as TreasuryTransaction);
  }
  if (url.startsWith('/api/treasury/') && method === 'DELETE') {
    return engineDeleteTreasuryTx(db, decodeURIComponent(url.slice('/api/treasury/'.length)));
  }
  if (url === '/api/stock-operations' && method === 'POST') {
    return engineSaveStockOperation(db, body as StockOperation);
  }
  if (url === '/api/installments' && method === 'POST') {
    return engineSaveInstallmentContract(db, body as InstallmentContract);
  }
  const instPayMatch = url.match(/^\/api\/installments\/([^/]+)\/pay$/);
  if (instPayMatch && method === 'POST') {
    return enginePayInstallmentEntry(
      db,
      decodeURIComponent(instPayMatch[1]),
      body as { entryId: string; amount: number; safeId: string; username: string }
    );
  }
  if (url === '/api/partners/transactions' && method === 'POST') {
    return engineSavePartnerTransaction(
      db,
      body as Partial<PartnerTransaction> & { postToSafe?: boolean }
    );
  }
  if (url.startsWith('/api/partners/transactions/') && method === 'DELETE') {
    return engineDeletePartnerTransaction(
      db,
      decodeURIComponent(url.slice('/api/partners/transactions/'.length))
    );
  }
  if (url === '/api/partners/distributions' && method === 'POST') {
    return engineSavePartnerDistributionBatch(
      db,
      body as {
        date?: string;
        batchTitle?: string;
        safeId?: string;
        postToSafe?: boolean;
        notes?: string;
        username?: string;
        items?: Array<{
          partnerId: string;
          amount: number;
          expectedSharePercent?: number;
          expectedAmount?: number;
        }>;
      }
    );
  }
  if (url.startsWith('/api/partners/distributions/') && method === 'DELETE') {
    return engineDeletePartnerDistributionBatch(
      db,
      decodeURIComponent(url.slice('/api/partners/distributions/'.length))
    );
  }
  if (url === '/api/partners' && method === 'POST') {
    return engineSavePartner(db, (body || {}) as Partial<Partner>);
  }
  if (url.startsWith('/api/partners/') && method === 'DELETE') {
    return engineDeletePartner(db, decodeURIComponent(url.slice('/api/partners/'.length)));
  }
  if (url === '/api/backup/restore' && method === 'POST') {
    return engineRestoreBackup(body as SahlDatabase, db);
  }
  if (url === '/api/reset-demo' && method === 'POST') {
    return engineResetDemo(db);
  }

  throw new EngineError(404, `مسار غير معروف: ${url}`);
}
