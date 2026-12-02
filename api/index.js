// src/server/createApp.ts
import express from "express";
import fs2 from "fs";
import path2 from "path";

// src/shared/licenseUtils.ts
var LICENSE_SALT = "SAHL_ERP_OWNER_GATE_V1::";
var REDACTED_OWNER_HASH = "__REDACTED__";
var K = new Uint32Array([
  1116352408,
  1899447441,
  3049323471,
  3921009573,
  961987163,
  1508970993,
  2453635748,
  2870763221,
  3624381080,
  310598401,
  607225278,
  1426881987,
  1925078388,
  2162078206,
  2614888103,
  3248222580,
  3835390401,
  4022224774,
  264347078,
  604807628,
  770255983,
  1249150122,
  1555081692,
  1996064986,
  2554220882,
  2821834349,
  2952996808,
  3210313671,
  3336571891,
  3584528711,
  113926993,
  338241895,
  666307205,
  773529912,
  1294757372,
  1396182291,
  1695183700,
  1986661051,
  2177026350,
  2456956037,
  2730485921,
  2820302411,
  3259730800,
  3345764771,
  3516065817,
  3600352804,
  4094571909,
  275423344,
  430227734,
  506948616,
  659060556,
  883997877,
  958139571,
  1322822218,
  1537002063,
  1747873779,
  1955562222,
  2024104815,
  2227730452,
  2361852424,
  2428436474,
  2756734187,
  3204031479,
  3329325298
]);
function rotr(value, bits) {
  return value >>> bits | value << 32 - bits;
}
function sha256Hex(input) {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 128;
  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 4294967296);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);
  let h0 = 1779033703;
  let h1 = 3144134277;
  let h2 = 1013904242;
  let h3 = 2773480762;
  let h4 = 1359893119;
  let h5 = 2600822924;
  let h6 = 528734635;
  let h7 = 1541459225;
  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ w[i - 15] >>> 3;
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ w[i - 2] >>> 10;
      w[i] = w[i - 16] + s0 + w[i - 7] + s1 >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = e & f ^ ~e & g;
      const temp1 = h + S1 + ch + K[i] + w[i] >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = a & b ^ a & c ^ b & c;
      const temp2 = S0 + maj >>> 0;
      h = g;
      g = f;
      f = e;
      e = d + temp1 >>> 0;
      d = c;
      c = b;
      b = a;
      a = temp1 + temp2 >>> 0;
    }
    h0 = h0 + a >>> 0;
    h1 = h1 + b >>> 0;
    h2 = h2 + c >>> 0;
    h3 = h3 + d >>> 0;
    h4 = h4 + e >>> 0;
    h5 = h5 + f >>> 0;
    h6 = h6 + g >>> 0;
    h7 = h7 + h >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, "0")).join("");
}
function hashOwnerSecret(secret) {
  return sha256Hex(`${LICENSE_SALT}${secret.trim()}`);
}
var DEFAULT_OWNER_KEY_HASH = "b8a0c6fa8fbb2b3135f3691e298d1c36bb9584341af79e5d428aadd1406697e6";
var DEFAULT_LOCK_MESSAGE = "\u0627\u0646\u062A\u0647\u062A \u0645\u062F\u0629 \u0635\u0644\u0627\u062D\u064A\u0629 \u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u062A\u0637\u0628\u064A\u0642. \u064A\u0631\u062C\u0649 \u0627\u0644\u062A\u0648\u0627\u0635\u0644 \u0645\u0639 \u0645\u0627\u0644\u0643 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u0644\u062A\u062C\u062F\u064A\u062F \u0648\u062A\u0645\u062F\u064A\u062F \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629.";
var DEFAULT_DEVICE_LOCK_MESSAGE = "\u0647\u0630\u0627 \u0627\u0644\u062C\u0647\u0627\u0632 \u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0644\u0647 \u0628\u062A\u0634\u063A\u064A\u0644 \u0646\u0633\u062E\u0629 \u0627\u0644\u0628\u0631\u0646\u0627\u0645\u062C. \u0644\u0627 \u064A\u0645\u0643\u0646 \u0646\u0633\u062E \u0623\u0648 \u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u0639\u0644\u0649 \u0623\u064A \u062C\u0647\u0627\u0632 \u0643\u0645\u0628\u064A\u0648\u062A\u0631 \u0623\u0648 \u0622\u064A\u0628\u0627\u062F \u0625\u0644\u0627 \u0628\u0645\u0648\u0627\u0641\u0642\u0629 \u0648\u062A\u0641\u0639\u064A\u0644 \u0635\u0627\u062D\u0628 \u0627\u0644\u062A\u0637\u0628\u064A\u0642.";
function normalizeDeviceId(deviceId) {
  return String(deviceId || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
}
function normalizeActivationCode(code) {
  return String(code || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
}
function computeDeviceActivationCode(ownerKeyHash, deviceId) {
  const cleanDeviceId = normalizeDeviceId(deviceId);
  if (!ownerKeyHash || ownerKeyHash === REDACTED_OWNER_HASH || !cleanDeviceId) {
    return "";
  }
  const digest = sha256Hex(`SAHL_DEVICE_ACT_V1::${ownerKeyHash}::${cleanDeviceId}`).toUpperCase();
  return `ACT-${digest.slice(0, 4)}-${digest.slice(4, 8)}-${digest.slice(8, 12)}`;
}
function createDefaultAppLicense() {
  return {
    enabled: false,
    expiresAt: null,
    forceLocked: false,
    lockMessage: DEFAULT_LOCK_MESSAGE,
    ownerPhone: "",
    showRemainingToUsers: true,
    ownerKeyHash: DEFAULT_OWNER_KEY_HASH,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    deviceLockEnabled: false,
    hostBindingEnabled: false,
    boundHostHash: null,
    boundHostLabel: null,
    maxDevices: 0,
    authorizedDevices: []
  };
}
function normalizeAuthorizedDevices(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = /* @__PURE__ */ new Set();
  const list = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item;
    const deviceId = normalizeDeviceId(obj.deviceId);
    if (!deviceId || seen.has(deviceId)) continue;
    seen.add(deviceId);
    list.push({
      deviceId,
      label: String(obj.label || "\u062C\u0647\u0627\u0632 \u0645\u0639\u062A\u0645\u062F").trim() || "\u062C\u0647\u0627\u0632 \u0645\u0639\u062A\u0645\u062F",
      platform: String(obj.platform || "\u0643\u0645\u0628\u064A\u0648\u062A\u0631 / \u0622\u064A\u0628\u0627\u062F").trim() || "\u0643\u0645\u0628\u064A\u0648\u062A\u0631 / \u0622\u064A\u0628\u0627\u062F",
      approvedAt: obj.approvedAt ? String(obj.approvedAt) : (/* @__PURE__ */ new Date()).toISOString(),
      lastSeenAt: obj.lastSeenAt ? String(obj.lastSeenAt) : void 0,
      hostHash: obj.hostHash ? String(obj.hostHash) : void 0
    });
  }
  return list;
}
function ensureAppLicense(settings) {
  const base = createDefaultAppLicense();
  const current = settings.appLicense;
  if (!current) {
    settings.appLicense = base;
    return settings.appLicense;
  }
  const normalized = {
    enabled: Boolean(current.enabled),
    expiresAt: current.expiresAt ? String(current.expiresAt) : null,
    forceLocked: Boolean(current.forceLocked),
    lockMessage: String(current.lockMessage || "").trim() || DEFAULT_LOCK_MESSAGE,
    ownerPhone: String(current.ownerPhone || "").trim(),
    showRemainingToUsers: current.showRemainingToUsers !== false,
    ownerKeyHash: current.ownerKeyHash === REDACTED_OWNER_HASH ? REDACTED_OWNER_HASH : current.ownerKeyHash && /^[0-9a-f]{64}$/i.test(current.ownerKeyHash) ? current.ownerKeyHash : DEFAULT_OWNER_KEY_HASH,
    updatedAt: current.updatedAt || base.updatedAt,
    deviceLockEnabled: Boolean(current.deviceLockEnabled),
    hostBindingEnabled: Boolean(current.hostBindingEnabled),
    boundHostHash: current.boundHostHash ? String(current.boundHostHash) : null,
    boundHostLabel: current.boundHostLabel ? String(current.boundHostLabel) : null,
    maxDevices: Math.max(0, Math.floor(Number(current.maxDevices) || 0)),
    authorizedDevices: normalizeAuthorizedDevices(current.authorizedDevices)
  };
  settings.appLicense = normalized;
  return normalized;
}
function sanitizeAppLicenseForClient(lic) {
  if (!lic) return void 0;
  return {
    ...lic,
    ownerKeyHash: REDACTED_OWNER_HASH,
    boundHostHash: lic.boundHostHash ? "BOUND" : null,
    authorizedDevices: (lic.authorizedDevices || []).map((d) => ({
      deviceId: d.deviceId,
      label: d.label,
      platform: d.platform,
      approvedAt: d.approvedAt,
      lastSeenAt: d.lastSeenAt
    }))
  };
}
function verifyOwnerSecret(settings, candidateKey, envMasterKey) {
  const trimmed = String(candidateKey || "").trim();
  if (!trimmed) return false;
  if (envMasterKey && envMasterKey.trim() && trimmed === envMasterKey.trim()) {
    return true;
  }
  const lic = ensureAppLicense(settings);
  if (lic.ownerKeyHash === REDACTED_OWNER_HASH) {
    return false;
  }
  return hashOwnerSecret(trimmed) === lic.ownerKeyHash;
}
function getDeviceProtectionStatus(settings, clientDeviceId, serverHostHash, options) {
  if (!settings || !settings.appLicense) {
    return {
      isAuthorized: true,
      reason: "ok",
      deviceLockEnabled: false,
      hostBindingEnabled: false,
      hostMatched: true,
      deviceMatched: true,
      authorizedDevicesCount: 0,
      maxDevices: 0,
      boundHostLabel: null,
      message: ""
    };
  }
  const lic = settings.appLicense;
  const deviceLockEnabled = Boolean(lic.deviceLockEnabled);
  const hostBindingEnabled = Boolean(lic.hostBindingEnabled);
  const authorizedDevices = normalizeAuthorizedDevices(lic.authorizedDevices);
  const maxDevices = Math.max(0, Math.floor(Number(lic.maxDevices) || 0));
  const cleanDeviceId = normalizeDeviceId(clientDeviceId);
  const boundHostLabel = lic.boundHostLabel || null;
  let hostMatched = true;
  if (hostBindingEnabled && !options?.isEphemeralHost && lic.boundHostHash && lic.boundHostHash !== "BOUND" && serverHostHash) {
    hostMatched = lic.boundHostHash === serverHostHash;
  }
  if (!hostMatched) {
    return {
      isAuthorized: false,
      reason: "host_mismatch",
      deviceLockEnabled,
      hostBindingEnabled,
      hostMatched: false,
      deviceMatched: false,
      authorizedDevicesCount: authorizedDevices.length,
      maxDevices,
      boundHostLabel,
      message: "\u062A\u0645 \u0627\u0643\u062A\u0634\u0627\u0641 \u0646\u0642\u0644 \u0623\u0648 \u0646\u0633\u062E \u0627\u0644\u0628\u0631\u0646\u0627\u0645\u062C \u0625\u0644\u0649 \u062C\u0647\u0627\u0632 \u0643\u0645\u0628\u064A\u0648\u062A\u0631 \u0645\u062E\u062A\u0644\u0641 \u0639\u0646 \u0627\u0644\u062C\u0647\u0627\u0632 \u0627\u0644\u0645\u0631\u062E\u0635 \u0644\u0647. \u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0634\u063A\u064A\u0644 \u0647\u0630\u0647 \u0627\u0644\u0646\u0633\u062E\u0629 \u0625\u0644\u0627 \u0628\u062A\u0641\u0639\u064A\u0644 \u0635\u0627\u062D\u0628 \u0627\u0644\u062A\u0637\u0628\u064A\u0642."
    };
  }
  if (!deviceLockEnabled) {
    return {
      isAuthorized: true,
      reason: "ok",
      deviceLockEnabled: false,
      hostBindingEnabled,
      hostMatched: true,
      deviceMatched: true,
      authorizedDevicesCount: authorizedDevices.length,
      maxDevices,
      boundHostLabel,
      message: ""
    };
  }
  const deviceMatched = Boolean(
    cleanDeviceId && authorizedDevices.some((d) => d.deviceId === cleanDeviceId)
  );
  if (!deviceMatched) {
    const atLimit = maxDevices > 0 && authorizedDevices.length >= maxDevices;
    return {
      isAuthorized: false,
      reason: atLimit ? "max_devices_reached" : "device_not_authorized",
      deviceLockEnabled: true,
      hostBindingEnabled,
      hostMatched: true,
      deviceMatched: false,
      authorizedDevicesCount: authorizedDevices.length,
      maxDevices,
      boundHostLabel,
      message: atLimit ? `\u062A\u0645 \u0627\u0644\u0648\u0635\u0648\u0644 \u0644\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0644\u0644\u0623\u062C\u0647\u0632\u0629 \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0628\u0647\u0627 (${maxDevices}). \u062A\u0648\u0627\u0635\u0644 \u0645\u0639 \u0635\u0627\u062D\u0628 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u0644\u062A\u0641\u0639\u064A\u0644 \u0647\u0630\u0627 \u0627\u0644\u062C\u0647\u0627\u0632.` : DEFAULT_DEVICE_LOCK_MESSAGE
    };
  }
  return {
    isAuthorized: true,
    reason: "ok",
    deviceLockEnabled: true,
    hostBindingEnabled,
    hostMatched: true,
    deviceMatched: true,
    authorizedDevicesCount: authorizedDevices.length,
    maxDevices,
    boundHostLabel,
    message: ""
  };
}
function getLicenseStatus(settings, nowMs = Date.now()) {
  if (!settings || !settings.appLicense) {
    return {
      isLocked: false,
      reason: "unlimited",
      enabled: false,
      forceLocked: false,
      expiresAt: null,
      remainingMs: 0,
      lockMessage: DEFAULT_LOCK_MESSAGE,
      ownerPhone: "",
      showRemainingToUsers: true
    };
  }
  const lic = settings.appLicense;
  const lockMessage = String(lic.lockMessage || "").trim() || DEFAULT_LOCK_MESSAGE;
  const ownerPhone = String(lic.ownerPhone || "").trim();
  const showRemainingToUsers = lic.showRemainingToUsers !== false;
  if (lic.forceLocked) {
    return {
      isLocked: true,
      reason: "force_locked",
      enabled: Boolean(lic.enabled),
      forceLocked: true,
      expiresAt: lic.expiresAt || null,
      remainingMs: 0,
      lockMessage,
      ownerPhone,
      showRemainingToUsers
    };
  }
  if (!lic.enabled) {
    return {
      isLocked: false,
      reason: "unlimited",
      enabled: false,
      forceLocked: false,
      expiresAt: lic.expiresAt || null,
      remainingMs: 0,
      lockMessage,
      ownerPhone,
      showRemainingToUsers
    };
  }
  if (!lic.expiresAt) {
    return {
      isLocked: true,
      reason: "expired",
      enabled: true,
      forceLocked: false,
      expiresAt: null,
      remainingMs: 0,
      lockMessage,
      ownerPhone,
      showRemainingToUsers
    };
  }
  const expiryMs = Date.parse(lic.expiresAt);
  if (!Number.isFinite(expiryMs) || nowMs >= expiryMs) {
    return {
      isLocked: true,
      reason: "expired",
      enabled: true,
      forceLocked: false,
      expiresAt: lic.expiresAt,
      remainingMs: 0,
      lockMessage,
      ownerPhone,
      showRemainingToUsers
    };
  }
  return {
    isLocked: false,
    reason: "active",
    enabled: true,
    forceLocked: false,
    expiresAt: lic.expiresAt,
    remainingMs: Math.max(0, expiryMs - nowMs),
    lockMessage,
    ownerPhone,
    showRemainingToUsers
  };
}

// src/data/seedData.ts
function deriveGranularPermissions(perms) {
  if (perms.granular) return structuredClone(perms.granular);
  return {
    sales: {
      view: perms.invoices.canSell,
      add: perms.invoices.canSell,
      edit: perms.invoices.canSell,
      delete: perms.invoices.canDeleteInvoice,
      editPrices: perms.invoices.canEditPrice,
      sellBelowCost: perms.general.manageProgram,
      addDiscount: perms.invoices.canGiveDiscount,
      showProfit: perms.general.advancedReports,
      trackDelivery: perms.invoices.canSell,
      returns: perms.invoices.canReturn
    },
    purchases: {
      view: perms.invoices.canBuy,
      add: perms.invoices.canBuy,
      edit: perms.invoices.canBuy,
      delete: perms.invoices.canDeleteInvoice,
      returns: perms.invoices.canBuy && perms.invoices.canReturn
    },
    stockCount: {
      view: perms.items.canAdjustStock,
      add: perms.items.canAdjustStock,
      edit: perms.items.canAdjustStock,
      delete: perms.general.manageProgram
    },
    transfers: {
      view: perms.items.canAdjustStock,
      add: perms.items.canAdjustStock,
      edit: perms.items.canAdjustStock,
      delete: perms.general.manageProgram
    },
    adjustments: {
      view: perms.items.canAdjustStock,
      add: perms.items.canAdjustStock,
      edit: perms.items.canAdjustStock,
      delete: perms.general.manageProgram
    },
    expenses: {
      view: perms.treasury.canPay || perms.treasury.canViewLedger,
      add: perms.treasury.canPay,
      edit: perms.general.manageProgram,
      delete: perms.general.manageProgram
    },
    receipts: {
      view: perms.treasury.canReceive || perms.treasury.canViewLedger,
      add: perms.treasury.canReceive,
      edit: perms.general.manageProgram,
      delete: perms.general.manageProgram
    },
    allowSkipSafeInVoucher: false,
    itemsMatrix: {
      view: true,
      add: perms.items.canAdd,
      edit: perms.items.canEdit,
      delete: perms.items.canDelete,
      itemMovementReport: perms.general.advancedReports,
      warehouseStockReport: true,
      inOutReport: perms.general.advancedReports,
      shipmentReport: true,
      viewCost: perms.items.canViewPurchaseCost,
      sellUnavailableStock: perms.general.manageProgram,
      printBarcodeLabels: true
    },
    accountsMatrix: {
      view: perms.accounts.canView,
      viewBalance: perms.accounts.canView,
      add: perms.accounts.canAddEdit,
      edit: perms.accounts.canAddEdit,
      delete: perms.accounts.canDelete,
      statement: perms.accounts.canViewStatement
    },
    treasuryMatrix: {
      viewLedger: perms.treasury.canViewLedger,
      receiptsAnalysis: perms.general.advancedReports,
      expensesAnalysis: perms.general.advancedReports
    },
    installmentsMatrix: {
      viewContracts: perms.installments.canManage || perms.installments.canCollect,
      add: perms.installments.canManage,
      edit: perms.installments.canManage,
      delete: perms.general.manageProgram,
      collectPayment: perms.installments.canCollect,
      dueAndOverdue: perms.installments.canManage || perms.installments.canCollect
    }
  };
}
var fullAdminPermissions = {
  general: {
    manageProgram: true,
    createBackup: true,
    restoreBackup: true,
    advancedReports: true,
    warehouseScopeId: "all",
    safeScopeId: "all"
  },
  invoices: {
    canSell: true,
    canBuy: true,
    canReturn: true,
    canEditPrice: true,
    canGiveDiscount: true,
    canDeleteInvoice: true
  },
  items: {
    canAdd: true,
    canEdit: true,
    canDelete: true,
    canViewPurchaseCost: true,
    canAdjustStock: true
  },
  accounts: {
    canView: true,
    canAddEdit: true,
    canDelete: true,
    canViewStatement: true
  },
  treasury: {
    canReceive: true,
    canPay: true,
    canViewLedger: true
  },
  installments: {
    canManage: true,
    canCollect: true
  }
};
fullAdminPermissions.granular = deriveGranularPermissions(fullAdminPermissions);
var cashierPermissions = {
  general: {
    manageProgram: false,
    createBackup: true,
    restoreBackup: false,
    advancedReports: false,
    warehouseScopeId: "wh-1",
    safeScopeId: "safe-1"
  },
  invoices: {
    canSell: true,
    canBuy: false,
    canReturn: true,
    canEditPrice: false,
    canGiveDiscount: true,
    canDeleteInvoice: false
  },
  items: {
    canAdd: false,
    canEdit: false,
    canDelete: false,
    canViewPurchaseCost: false,
    canAdjustStock: false
  },
  accounts: {
    canView: true,
    canAddEdit: true,
    canDelete: false,
    canViewStatement: true
  },
  treasury: {
    canReceive: true,
    canPay: false,
    canViewLedger: true
  },
  installments: {
    canManage: false,
    canCollect: true
  }
};
cashierPermissions.granular = deriveGranularPermissions(cashierPermissions);
var defaultBarcodeDesign = {
  topMarginMm: 0,
  leftMarginMm: 6,
  barcodeHeightMm: 19,
  labelWidthMm: 30,
  showCompanyName: true,
  showItemName: true,
  showItemCode: true,
  showPrice: true,
  fontFamily: "Tahoma",
  codeSource: "codeNumber",
  companyFontSize: 6,
  itemNameFontSize: 7,
  priceFontSize: 6,
  isDoubleLabel: false,
  doubleLabelGapMm: 1,
  printerName: "HP LaserJet Professional P 1102w"
};
function createSeedDatabase() {
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  return {
    settings: {
      projectName: "\u0627\u0644\u0646\u0634\u0627\u0637 \u0627\u0644\u062A\u062C\u0627\u0631\u0649",
      contactLines: ["25 \u0634 \u0627\u0644\u0646\u0635\u0631 - \u0645\u062F\u064A\u0646\u0629 \u0646\u0635\u0631", "\u0627\u0644\u0642\u0627\u0647\u0631\u0629", "01002021384"],
      priceListNames: ["\u0633\u0639\u0631 \u0627\u0644\u0628\u064A\u0639", "\u0633\u0639\u0631 \u0627\u0644\u062C\u0645\u0644\u0629", "\u0633\u0639\u0631 \u062E\u0627\u0635"],
      showSerialInInvoice: false,
      showShipmentInInvoice: false,
      autoShowItemDetailsAfterAdd: false,
      showChangeCalculatorAfterSale: true,
      usePreviousCustomerPrice: false,
      extraCategoryLabels: ["\u0627\u0644\u0645\u0627\u0631\u0643\u0629", "\u0627\u0644\u0645\u0635\u0646\u0639", "\u0627\u0644\u0645\u0648\u0633\u0645"],
      salesPrintCopies: 1,
      startTheme: "dark",
      barcodeDesign: structuredClone(defaultBarcodeDesign),
      selectedPrintTemplates: {
        sale: "Basic",
        sale_return: "Basic",
        quote: "Template 01",
        purchase: "Basic",
        purchase_return: "Basic",
        payment: "Small Receipt",
        receipt: "Small Receipt",
        stock_count: "Basic",
        transfer: "Basic",
        stock_adjust: "Basic"
      },
      customPrintTemplates: [],
      defaultPrinterName: "HP LaserJet Professional P 1102w",
      initialSharePrice: 100,
      autoApplyCategoryMargin: true,
      categoryProfitMargins: {},
      defaultProfitMargin: {
        marginPercent: 20,
        minMarginPercent: 10,
        rounding: "none",
        enabled: false
      },
      appLicense: createDefaultAppLicense()
    },
    warehouses: [
      { id: "wh-1", name: "\u0627\u0644\u0645\u062E\u0632\u0646" },
      { id: "wh-2", name: "\u0627\u0644\u0645\u0639\u0631\u0636" }
    ],
    safes: [
      { id: "safe-1", name: "\u0627\u0644\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u0639\u0627\u0645\u0629", balance: 48500 },
      { id: "safe-2", name: "\u0627\u0644\u0645\u0639\u0631\u0636", balance: 12300 }
    ],
    users: [
      {
        id: "usr-admin",
        username: "\u0645\u062F\u064A\u0631 \u0627\u0644\u0646\u0638\u0627\u0645",
        password: "",
        permissions: structuredClone(fullAdminPermissions)
      },
      {
        id: "usr-cashier",
        username: "\u0643\u0627\u0634\u064A\u0631",
        password: "123",
        permissions: structuredClone(cashierPermissions)
      }
    ],
    itemCategories: ["\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u062A", "\u0647\u064A\u0627\u062A", "\u0648\u0631\u0642\u064A\u0627\u062A", "\u0645\u0646\u0638\u0641\u0627\u062A", "\u0639\u0637\u0648\u0631 \u0648\u062A\u062C\u0645\u064A\u0644"],
    expenseCategories: ["\u0625\u064A\u062C\u0627\u0631 \u0627\u0644\u0645\u0639\u0631\u0636", "\u0643\u0647\u0631\u0628\u0627\u0621 \u0648\u0645\u064A\u0627\u0647", "\u0645\u0631\u062A\u0628\u0627\u062A", "\u0646\u0642\u0644 \u0648\u0634\u062D\u0646", "\u0635\u064A\u0627\u0646\u0629", "\u0645\u0635\u0631\u0648\u0641\u0627\u062A \u0646\u062B\u0631\u064A\u0629"],
    revenueCategories: ["\u0633\u062F\u0627\u062F \u0639\u0645\u0644\u0627\u0621", "\u0625\u064A\u0631\u0627\u062F\u0627\u062A \u0623\u062E\u0631\u0649", "\u0623\u0631\u0628\u0627\u062D \u0628\u0646\u0643\u064A\u0629"],
    items: [
      {
        id: "itm-1",
        codeNumber: 17,
        name: "\u062D\u0641\u0627\u0636\u0627\u062A-\u0627\u0637\u0641\u0627\u0644 \u0628\u064A\u064A\u0645 3",
        salePrice: 54,
        salePrice2: 53,
        salePrice3: 52,
        discountPercent: 0,
        minPrice: 50,
        category: "\u0647\u064A\u0627\u062A",
        brand: "\u0628\u064A\u064A\u0645",
        manufacturer: "\u0647\u064A\u0627\u062A",
        barcode: "6221000000171",
        itemCode1: "\u0628-3",
        itemCode2: "",
        minQuantity: 10,
        showInTouchMenu: true,
        isService: false,
        isUnused: false,
        baseUnit: "\u0628\u0627\u0644\u0629",
        units: [
          { id: "u-1", name: "\u0628\u0627\u0644\u0629", ratioToBase: 1, salePrice: 54 },
          { id: "u-2", name: "\u0634\u0646\u0637\u0629", ratioToBase: 0.25, salePrice: 15 }
        ],
        stockByWarehouse: { "wh-1": 43, "wh-2": 12 },
        reservedByWarehouse: { "wh-1": 0, "wh-2": 0 },
        avgPurchasePrice: 52,
        lastPurchasePrice: 52,
        purchaseHistory: [
          { date: today, supplierName: "\u0634\u0631\u0643\u0629 \u0627\u0644\u0646\u0648\u0631 \u0644\u0644\u062A\u0648\u0632\u064A\u0639", unit: "\u0628\u0627\u0644\u0629", price: 52 },
          { date: "2026-10-15", supplierName: "\u0647\u064A\u0627\u062A \u0645\u0635\u0631", unit: "\u0628\u0627\u0644\u0629", price: 51.5 }
        ],
        serialNumbers: []
      },
      {
        id: "itm-2",
        codeNumber: 18,
        name: "\u062D\u0641\u0627\u0636\u0627\u062A-\u0627\u0637\u0641\u0627\u0644 \u0628\u064A\u064A\u0645 4",
        salePrice: 54,
        salePrice2: 53,
        salePrice3: 52,
        discountPercent: 0,
        minPrice: 50,
        category: "\u0647\u064A\u0627\u062A",
        brand: "\u0628\u064A\u064A\u0645",
        manufacturer: "\u0647\u064A\u0627\u062A",
        barcode: "6221000000188",
        itemCode1: "\u0628-4",
        itemCode2: "",
        minQuantity: 10,
        showInTouchMenu: true,
        isService: false,
        isUnused: false,
        baseUnit: "\u0628\u0627\u0644\u0629",
        units: [{ id: "u-3", name: "\u0628\u0627\u0644\u0629", ratioToBase: 1, salePrice: 54 }],
        stockByWarehouse: { "wh-1": 32, "wh-2": 8 },
        reservedByWarehouse: { "wh-1": 0, "wh-2": 0 },
        avgPurchasePrice: 52,
        lastPurchasePrice: 52,
        purchaseHistory: [{ date: today, supplierName: "\u0647\u064A\u0627\u062A \u0645\u0635\u0631", unit: "\u0628\u0627\u0644\u0629", price: 52 }],
        serialNumbers: []
      },
      {
        id: "itm-3",
        codeNumber: 33,
        name: "\u062D\u0641\u0627\u0636\u0627\u062A-\u0627\u0637\u0641\u0627\u0644 \u062F\u0648\u0644\u064A\u0629 2",
        salePrice: 63,
        salePrice2: 61,
        salePrice3: 60,
        discountPercent: 0,
        minPrice: 58,
        category: "\u0647\u064A\u0627\u062A",
        brand: "\u062F\u0648\u0644\u064A\u0629",
        manufacturer: "\u062F\u0648\u0644\u064A\u0629",
        barcode: "6221000000331",
        itemCode1: "\u062F-2",
        itemCode2: "",
        minQuantity: 5,
        showInTouchMenu: true,
        isService: false,
        isUnused: false,
        baseUnit: "\u0628\u0627\u0644\u0629",
        units: [
          { id: "u-4", name: "\u0628\u0627\u0644\u0629", ratioToBase: 1, salePrice: 63 },
          { id: "u-5", name: "\u0634\u0646\u0637\u0629", ratioToBase: 0.25, salePrice: 17 }
        ],
        stockByWarehouse: { "wh-1": 24, "wh-2": 6 },
        reservedByWarehouse: { "wh-1": 0, "wh-2": 0 },
        avgPurchasePrice: 60.75,
        lastPurchasePrice: 60.75,
        purchaseHistory: [{ date: "2026-11-10", supplierName: "\u0627\u0644\u0634\u0631\u0643\u0629 \u0627\u0644\u0642\u0648\u0645\u064A\u0629 \u0644\u0644\u0627\u0633\u062A\u064A\u0631\u0627\u062F", unit: "\u0628\u0627\u0644\u0629", price: 60.75 }],
        serialNumbers: []
      },
      {
        id: "itm-4",
        codeNumber: 66,
        name: "\u0635\u0627\u0628\u0648\u0646 \u0633\u0627\u0641\u0627\u0646\u0627 \u0627\u0633\u0648\u062F / \u0627\u0644\u0648\u0627\u0646 125 \u062C\u0645",
        salePrice: 47.5,
        salePrice2: 46,
        salePrice3: 45,
        discountPercent: 0,
        minPrice: 44,
        category: "\u0645\u0646\u0638\u0641\u0627\u062A",
        brand: "\u0633\u0627\u0641\u0627\u0646\u0627",
        manufacturer: "\u0623\u0631\u0645\u0627",
        barcode: "6221000000669",
        itemCode1: "\u0633-125",
        itemCode2: "",
        minQuantity: 15,
        showInTouchMenu: true,
        isService: false,
        isUnused: false,
        baseUnit: "\u0643\u0631\u062A\u0648\u0646(48)",
        units: [
          { id: "u-6", name: "\u0643\u0631\u062A\u0648\u0646(48)", ratioToBase: 1, salePrice: 47.5 },
          { id: "u-7", name: "\u0642\u0637\u0639\u0629", ratioToBase: 0.025, salePrice: 1.5 }
        ],
        stockByWarehouse: { "wh-1": 60, "wh-2": 15 },
        reservedByWarehouse: { "wh-1": 0, "wh-2": 0 },
        avgPurchasePrice: 43,
        lastPurchasePrice: 43,
        purchaseHistory: [{ date: "2026-11-12", supplierName: "\u0627\u0644\u0634\u0631\u0643\u0629 \u0627\u0644\u0642\u0648\u0645\u064A\u0629 \u0644\u0644\u0627\u0633\u062A\u064A\u0631\u0627\u062F", unit: "\u0643\u0631\u062A\u0648\u0646(48)", price: 43 }],
        serialNumbers: []
      },
      {
        id: "itm-5",
        codeNumber: 263,
        name: "\u0635\u0627\u0628\u0648\u0646 \u0643\u0627\u0645\u064A\u0647 125\u062C\u0645",
        salePrice: 35,
        salePrice2: 34,
        salePrice3: 33,
        discountPercent: 0,
        minPrice: 32,
        category: "\u0645\u0646\u0638\u0641\u0627\u062A",
        brand: "\u0643\u0627\u0645\u064A\u0647",
        manufacturer: "\u0628\u0631\u0648\u0643\u062A\u0631",
        barcode: "6221000002632",
        itemCode1: "\u0643-125",
        itemCode2: "",
        minQuantity: 10,
        showInTouchMenu: true,
        isService: false,
        isUnused: false,
        baseUnit: "\u062F\u0633\u062A\u0629",
        units: [{ id: "u-8", name: "\u062F\u0633\u062A\u0629", ratioToBase: 1, salePrice: 35 }],
        stockByWarehouse: { "wh-1": 45, "wh-2": 10 },
        reservedByWarehouse: { "wh-1": 0, "wh-2": 0 },
        avgPurchasePrice: 31,
        lastPurchasePrice: 31,
        purchaseHistory: [],
        serialNumbers: []
      },
      {
        id: "itm-6",
        codeNumber: 300,
        name: "\u0644\u0648\u0643\u0633 125\u062C\u0645",
        salePrice: 47,
        salePrice2: 45,
        salePrice3: 44,
        discountPercent: 0,
        minPrice: 42,
        category: "\u0645\u0646\u0638\u0641\u0627\u062A",
        brand: "\u0644\u0648\u0643\u0633",
        manufacturer: "\u064A\u0648\u0646\u064A\u0644\u064A\u0641\u0631",
        barcode: "6221000003004",
        itemCode1: "\u0644-125",
        itemCode2: "",
        minQuantity: 10,
        showInTouchMenu: true,
        isService: false,
        isUnused: false,
        baseUnit: "\u062F\u0633\u062A\u0629",
        units: [{ id: "u-9", name: "\u062F\u0633\u062A\u0629", ratioToBase: 1, salePrice: 47 }],
        stockByWarehouse: { "wh-1": 38, "wh-2": 12 },
        reservedByWarehouse: { "wh-1": 0, "wh-2": 0 },
        avgPurchasePrice: 42,
        lastPurchasePrice: 42,
        purchaseHistory: [],
        serialNumbers: []
      },
      {
        id: "itm-7",
        codeNumber: 310,
        name: "\u0641\u0627\u064A\u0646 \u0645\u0637\u0628\u062E 1*6",
        salePrice: 78,
        salePrice2: 75,
        salePrice3: 72,
        discountPercent: 0,
        minPrice: 70,
        category: "\u0648\u0631\u0642\u064A\u0627\u062A",
        brand: "\u0641\u0627\u064A\u0646",
        manufacturer: "\u0641\u0627\u064A\u0646",
        barcode: "6221000003103",
        itemCode1: "\u0641-6",
        itemCode2: "",
        minQuantity: 8,
        showInTouchMenu: true,
        isService: false,
        isUnused: false,
        baseUnit: "\u0628\u0627\u0643\u062A",
        units: [{ id: "u-10", name: "\u0628\u0627\u0643\u062A", ratioToBase: 1, salePrice: 78 }],
        stockByWarehouse: { "wh-1": 28, "wh-2": 14 },
        reservedByWarehouse: { "wh-1": 0, "wh-2": 0 },
        avgPurchasePrice: 68,
        lastPurchasePrice: 68,
        purchaseHistory: [],
        serialNumbers: []
      },
      {
        id: "itm-8",
        codeNumber: 350,
        name: "\u0633\u0648\u0646\u064A \u0627\u0643\u0633\u0628\u0631\u064A\u0627 Z",
        salePrice: 3800,
        salePrice2: 3750,
        salePrice3: 3700,
        discountPercent: 0,
        minPrice: 3500,
        category: "\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u062A",
        brand: "\u0633\u0648\u0646\u064A",
        manufacturer: "Sony",
        barcode: "6221000003509",
        itemCode1: "SN-Z",
        itemCode2: "",
        minQuantity: 5,
        showInTouchMenu: false,
        isService: false,
        isUnused: false,
        baseUnit: "\u062C\u0647\u0627\u0632",
        units: [{ id: "u-11", name: "\u062C\u0647\u0627\u0632", ratioToBase: 1, salePrice: 3800 }],
        stockByWarehouse: { "wh-1": 9, "wh-2": 2 },
        reservedByWarehouse: { "wh-1": 0, "wh-2": 0 },
        avgPurchasePrice: 3450,
        lastPurchasePrice: 3450,
        purchaseHistory: [{ date: today, supplierName: "\u0627\u0644\u0634\u0631\u0643\u0629 \u0627\u0644\u0642\u0648\u0645\u064A\u0629 \u0644\u0644\u0627\u0633\u062A\u064A\u0631\u0627\u062F", unit: "\u062C\u0647\u0627\u0632", price: 3450 }],
        serialNumbers: ["SN-Z-1001", "SN-Z-1002", "SN-Z-1003"]
      },
      {
        id: "itm-9",
        codeNumber: 351,
        name: "\u0627\u0643\u0633\u0628\u0631\u064A\u0627 C",
        salePrice: 1950,
        salePrice2: 1900,
        salePrice3: 1850,
        discountPercent: 0,
        minPrice: 1800,
        category: "\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u062A",
        brand: "\u0633\u0648\u0646\u064A",
        manufacturer: "Sony",
        barcode: "6221000003516",
        itemCode1: "SN-C",
        itemCode2: "",
        minQuantity: 3,
        showInTouchMenu: false,
        isService: false,
        isUnused: false,
        baseUnit: "\u062C\u0647\u0627\u0632",
        units: [{ id: "u-12", name: "\u062C\u0647\u0627\u0632", ratioToBase: 1, salePrice: 1950 }],
        stockByWarehouse: { "wh-1": 7, "wh-2": 0 },
        reservedByWarehouse: { "wh-1": 0, "wh-2": 0 },
        avgPurchasePrice: 1750,
        lastPurchasePrice: 1750,
        purchaseHistory: [],
        serialNumbers: []
      },
      {
        id: "itm-10",
        codeNumber: 352,
        name: "\u0633\u0627\u0645\u0633\u0648\u0646\u062C S6",
        salePrice: 5650,
        salePrice2: 5550,
        salePrice3: 5500,
        discountPercent: 0,
        minPrice: 5300,
        category: "\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u062A",
        brand: "\u0633\u0627\u0645\u0633\u0648\u0646\u062C",
        manufacturer: "Samsung",
        barcode: "6221000003523",
        itemCode1: "SM-S6",
        itemCode2: "",
        minQuantity: 4,
        showInTouchMenu: true,
        isService: false,
        isUnused: false,
        baseUnit: "\u062C\u0647\u0627\u0632",
        units: [{ id: "u-13", name: "\u062C\u0647\u0627\u0632", ratioToBase: 1, salePrice: 5650 }],
        stockByWarehouse: { "wh-1": 15, "wh-2": 4 },
        reservedByWarehouse: { "wh-1": 0, "wh-2": 0 },
        avgPurchasePrice: 5200,
        lastPurchasePrice: 5200,
        purchaseHistory: [],
        serialNumbers: []
      }
    ],
    accounts: [
      {
        id: "acc-1",
        accountNumber: 1,
        name: "\u0627\u0628\u0648 \u0645\u062D\u0645\u0648\u062F",
        type: "\u0639\u0645\u064A\u0644",
        code: "C-01",
        category: "\u0639\u0645\u0644\u0627\u0621 \u0627\u0644\u062C\u0645\u0644\u0629",
        mobile: "01012345678",
        email: "abomahmoud@mail.com",
        address: "\u0645\u062F\u064A\u0646\u0629 \u0646\u0635\u0631 - \u0627\u0644\u0642\u0627\u0647\u0631\u0629",
        notes: "\u0639\u0645\u064A\u0644 \u0645\u0646\u062A\u0638\u0645",
        openingCredit: 0,
        openingDebit: 0,
        balanceDate: today,
        credit: 0,
        debit: 224,
        needsReview: false
      },
      {
        id: "acc-2",
        accountNumber: 2,
        name: "\u0645\u0639\u0631\u0636 \u062E\u062F\u0645\u0627\u062A \u0627\u0644\u0645\u0648\u0628\u0627\u064A\u0644",
        type: "\u0639\u0645\u064A\u0644",
        code: "C-02",
        category: "\u0645\u062D\u0644\u0627\u062A",
        mobile: "01122334455",
        email: "",
        address: "\u0634\u0627\u0631\u0639 \u0639\u0628\u062F \u0627\u0644\u0639\u0632\u064A\u0632",
        notes: "",
        openingCredit: 0,
        openingDebit: 5e3,
        balanceDate: today,
        credit: 0,
        debit: 5e3,
        needsReview: false
      },
      {
        id: "acc-3",
        accountNumber: 3,
        name: "\u0627\u0644\u0634\u0631\u0643\u0629 \u0627\u0644\u0642\u0648\u0645\u064A\u0629 \u0644\u0644\u0627\u0633\u062A\u064A\u0631\u0627\u062F",
        type: "\u0645\u0648\u0631\u062F",
        code: "S-01",
        category: "\u0645\u0648\u0631\u062F\u064A\u0646 \u0631\u0626\u064A\u0633\u064A\u064A\u0646",
        mobile: "01234567890",
        email: "supply@qawmia.com",
        address: "\u0627\u0644\u0639\u0628\u0648\u0631 - \u0627\u0644\u0645\u0646\u0637\u0642\u0629 \u0627\u0644\u0635\u0646\u0627\u0639\u064A\u0629",
        notes: "",
        openingCredit: 45e3,
        openingDebit: 0,
        balanceDate: today,
        credit: 45e3,
        debit: 0,
        needsReview: false
      },
      {
        id: "acc-4",
        accountNumber: 4,
        name: "\u0625\u0633\u0644\u0627\u0645 \u0633\u064A\u062F",
        type: "\u0639\u0645\u064A\u0644",
        code: "C-03",
        category: "\u0639\u0645\u0644\u0627\u0621 \u0627\u0644\u062A\u062C\u0632\u0626\u0629",
        mobile: "01099887766",
        email: "",
        address: "\u0645\u0635\u0631 \u0627\u0644\u062C\u062F\u064A\u062F\u0629",
        notes: "",
        openingCredit: 0,
        openingDebit: 1200,
        balanceDate: today,
        credit: 0,
        debit: 1200,
        needsReview: true
      },
      {
        id: "acc-5",
        accountNumber: 5,
        name: "\u062D\u0633\u0646",
        type: "\u0645\u0646\u062F\u0648\u0628 \u0628\u064A\u0639",
        code: "R-01",
        category: "\u0645\u0646\u062F\u0648\u0628\u064A\u0646",
        mobile: "01055443322",
        email: "",
        address: "\u0627\u0644\u0642\u0627\u0647\u0631\u0629",
        notes: "",
        openingCredit: 0,
        openingDebit: 0,
        balanceDate: today,
        credit: 0,
        debit: 0,
        needsReview: false
      },
      {
        id: "acc-6",
        accountNumber: 6,
        name: "\u0645. \u0634\u0647\u0627\u0628",
        type: "\u0645\u0646\u062F\u0648\u0628 \u0628\u064A\u0639",
        code: "R-02",
        category: "\u0645\u0646\u062F\u0648\u0628\u064A\u0646",
        mobile: "01066778899",
        email: "",
        address: "\u0627\u0644\u062C\u064A\u0632\u0629",
        notes: "",
        openingCredit: 0,
        openingDebit: 0,
        balanceDate: today,
        credit: 0,
        debit: 0,
        needsReview: false
      }
    ],
    invoices: [
      {
        id: "inv-3200",
        invoiceNumber: 3200,
        type: "sale",
        date: today,
        createdAt: (/* @__PURE__ */ new Date()).toISOString(),
        accountId: "acc-1",
        accountName: "\u0627\u0628\u0648 \u0645\u062D\u0645\u0648\u062F",
        paymentMethod: "credit",
        warehouseId: "wh-1",
        warehouseName: "\u0627\u0644\u0645\u062E\u0632\u0646",
        safeId: "safe-1",
        safeName: "\u0627\u0644\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u0639\u0627\u0645\u0629",
        priceListIndex: 0,
        salesRepId: "acc-5",
        salesRepName: "\u062D\u0633\u0646",
        reference: "",
        notes: "\u0641\u0627\u062A\u0648\u0631\u0629 \u0645\u0628\u064A\u0639\u0627\u062A \u0622\u062C\u0644",
        dueDate: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10),
        lines: [
          {
            id: "ln-1",
            itemId: "itm-4",
            itemCodeNumber: 66,
            itemName: "\u0635\u0627\u0628\u0648\u0646 \u0633\u0627\u0641\u0627\u0646\u0627 \u0627\u0633\u0648\u062F / \u0627\u0644\u0648\u0627\u0646 125 \u062C\u0645",
            unitName: "\u0643\u0631\u062A\u0648\u0646(48)",
            unitRatio: 1,
            availableQty: 60,
            quantity: 2,
            price: 47.5,
            costAtSale: 43,
            discountPercent: 0,
            discountAmount: 0,
            total: 95,
            serials: [],
            shipmentCode: ""
          },
          {
            id: "ln-2",
            itemId: "itm-6",
            itemCodeNumber: 300,
            itemName: "\u0644\u0648\u0643\u0633 125\u062C\u0645",
            unitName: "\u062F\u0633\u062A\u0629",
            unitRatio: 1,
            availableQty: 38,
            quantity: 2,
            price: 47,
            costAtSale: 42,
            discountPercent: 0,
            discountAmount: 0,
            total: 94,
            serials: [],
            shipmentCode: ""
          },
          {
            id: "ln-3",
            itemId: "itm-5",
            itemCodeNumber: 263,
            itemName: "\u0635\u0627\u0628\u0648\u0646 \u0643\u0627\u0645\u064A\u0647 125\u062C\u0645",
            unitName: "\u062F\u0633\u062A\u0629",
            unitRatio: 1,
            availableQty: 45,
            quantity: 1,
            price: 35,
            costAtSale: 31,
            discountPercent: 0,
            discountAmount: 0,
            total: 35,
            serials: [],
            shipmentCode: ""
          }
        ],
        subtotal: 224,
        discountAmount: 0,
        discountPercent: 0,
        netTotal: 224,
        paidAmount: 0,
        previousBalance: 0,
        currentBalance: 224,
        username: "\u0645\u062F\u064A\u0631 \u0627\u0644\u0646\u0638\u0627\u0645"
      },
      {
        id: "inv-quote-1",
        invoiceNumber: 1,
        type: "quote",
        date: today,
        createdAt: (/* @__PURE__ */ new Date()).toISOString(),
        accountId: "acc-2",
        accountName: "\u0645\u0639\u0631\u0636 \u062E\u062F\u0645\u0627\u062A \u0627\u0644\u0645\u0648\u0628\u0627\u064A\u0644",
        paymentMethod: "cash",
        warehouseId: "wh-1",
        warehouseName: "\u0627\u0644\u0645\u062E\u0632\u0646",
        safeId: "safe-1",
        safeName: "\u0627\u0644\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u0639\u0627\u0645\u0629",
        priceListIndex: 1,
        salesRepId: "acc-5",
        salesRepName: "\u062D\u0633\u0646",
        reference: "QT-101",
        notes: "\u0639\u0631\u0636 \u0623\u0633\u0639\u0627\u0631 \u062C\u0645\u0644\u0629 \u0623\u062C\u0647\u0632\u0629 \u0645\u0648\u0628\u0627\u064A\u0644 \u0633\u0627\u0631\u0649 \u0644\u0645\u062F\u0629 7 \u0623\u064A\u0627\u0645",
        validUntil: "2026-12-07",
        lines: [
          {
            id: "ln-q1",
            itemId: "itm-8",
            itemCodeNumber: 350,
            itemName: "\u0633\u0648\u0646\u064A \u0627\u0643\u0633\u0628\u0631\u064A\u0627 Z",
            unitName: "\u062C\u0647\u0627\u0632",
            unitRatio: 1,
            availableQty: 9,
            quantity: 2,
            price: 3750,
            costAtSale: 3450,
            discountPercent: 0,
            discountAmount: 0,
            total: 7500,
            serials: [],
            shipmentCode: ""
          },
          {
            id: "ln-q2",
            itemId: "itm-10",
            itemCodeNumber: 352,
            itemName: "\u0633\u0627\u0645\u0633\u0648\u0646\u062C S6",
            unitName: "\u062C\u0647\u0627\u0632",
            unitRatio: 1,
            availableQty: 15,
            quantity: 1,
            price: 5550,
            costAtSale: 5200,
            discountPercent: 0,
            discountAmount: 0,
            total: 5550,
            serials: [],
            shipmentCode: ""
          }
        ],
        subtotal: 13050,
        discountAmount: 250,
        discountPercent: 1.92,
        netTotal: 12800,
        paidAmount: 0,
        previousBalance: 5e3,
        currentBalance: 5e3,
        username: "\u0645\u062F\u064A\u0631 \u0627\u0644\u0646\u0638\u0627\u0645"
      }
    ],
    treasuryTransactions: [
      {
        id: "tr-1",
        movementNumber: 1,
        type: "payment",
        amount: 4500,
        accountId: null,
        accountName: "",
        category: "\u0625\u064A\u062C\u0627\u0631 \u0627\u0644\u0645\u0639\u0631\u0636",
        notes: "\u0625\u064A\u062C\u0627\u0631 \u0634\u0647\u0631 \u0646\u0648\u0641\u0645\u0628\u0631",
        safeId: "safe-1",
        safeName: "\u0627\u0644\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u0639\u0627\u0645\u0629",
        reference: "EXP-01",
        date: today,
        time: "01:30:05 \u0645",
        username: "\u0645\u062F\u064A\u0631 \u0627\u0644\u0646\u0638\u0627\u0645"
      },
      {
        id: "tr-2",
        movementNumber: 2,
        type: "receipt",
        amount: 1500,
        accountId: "acc-4",
        accountName: "\u0625\u0633\u0644\u0627\u0645 \u0633\u064A\u062F",
        category: "\u0633\u062F\u0627\u062F \u0639\u0645\u0644\u0627\u0621",
        notes: "\u062F\u0641\u0639\u0629 \u0645\u0646 \u0627\u0644\u062D\u0633\u0627\u0628",
        safeId: "safe-1",
        safeName: "\u0627\u0644\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u0639\u0627\u0645\u0629",
        reference: "REC-01",
        date: today,
        time: "04:13:20 \u0645",
        username: "\u0645\u062F\u064A\u0631 \u0627\u0644\u0646\u0638\u0627\u0645"
      }
    ],
    stockOperations: [],
    installments: [
      {
        id: "inst-1",
        contractNumber: 101,
        accountId: "acc-4",
        accountName: "\u0625\u0633\u0644\u0627\u0645 \u0633\u064A\u062F",
        totalAmount: 5650,
        downPayment: 1650,
        remainingPrincipal: 4e3,
        monthsCount: 4,
        startDate: today,
        notes: "\u0642\u0633\u0637 \u062C\u0647\u0627\u0632 \u0633\u0627\u0645\u0633\u0648\u0646\u062C S6",
        installments: [
          { id: "ie-1", number: 1, dueDate: "2026-12-26", amount: 1e3, paidAmount: 0, status: "pending" },
          { id: "ie-2", number: 2, dueDate: "2027-01-26", amount: 1e3, paidAmount: 0, status: "pending" },
          { id: "ie-3", number: 3, dueDate: "2027-02-26", amount: 1e3, paidAmount: 0, status: "pending" },
          { id: "ie-4", number: 4, dueDate: "2027-03-26", amount: 1e3, paidAmount: 0, status: "pending" }
        ]
      }
    ],
    partners: [],
    partnerTransactions: []
  };
}

// src/utils/sahlHelpers.ts
function calculateSafeCommission(safe, amount) {
  if (!safe || !amount || amount <= 0) return 0;
  const pct = Math.max(0, Number(safe.commissionPercent) || 0);
  const minComm = Math.max(0, Number(safe.minCommission) || 0);
  const fixedComm = Math.max(0, Number(safe.fixedCommission) || 0);
  if (pct === 0 && fixedComm === 0 && minComm === 0) return 0;
  let pctFee = amount * pct / 100;
  if (pct > 0 && minComm > 0) {
    pctFee = Math.max(pctFee, minComm);
  } else if (pct === 0 && fixedComm === 0 && minComm > 0) {
    pctFee = minComm;
  }
  const totalFee = Number((pctFee + fixedComm).toFixed(2));
  return Math.min(amount, Math.max(0, totalFee));
}

// src/utils/profitMarginPolicy.ts
function applyMarginRounding(price, rounding = "none") {
  if (!Number.isFinite(price) || price <= 0) return 0;
  switch (rounding) {
    case "nearest_0_5":
      return Number((Math.round(price * 2) / 2).toFixed(2));
    case "nearest_1":
      return Math.round(price);
    case "nearest_5":
      return Math.round(price / 5) * 5;
    case "none":
    default:
      return Number(price.toFixed(2));
  }
}
function resolveCategoryMarginRule(settings, category, options) {
  if (!settings) return null;
  if (!options?.ignoreAutoToggle && settings.autoApplyCategoryMargin === false) {
    return null;
  }
  const trimmed = (category || "").trim();
  const map = settings.categoryProfitMargins || {};
  if (trimmed) {
    let matchedKey;
    if (Object.prototype.hasOwnProperty.call(map, trimmed)) {
      matchedKey = trimmed;
    } else {
      const normalized = trimmed.toLowerCase();
      matchedKey = Object.keys(map).find(
        (k) => k.trim().toLowerCase() === normalized
      );
    }
    if (matchedKey) {
      const catRule = map[matchedKey];
      if (!catRule || !catRule.enabled) {
        return null;
      }
      return {
        rule: catRule,
        source: "category",
        label: matchedKey
      };
    }
  }
  if (settings.defaultProfitMargin?.enabled) {
    return {
      rule: settings.defaultProfitMargin,
      source: "default",
      label: "\u0627\u0644\u0633\u064A\u0627\u0633\u0629 \u0627\u0644\u0627\u0641\u062A\u0631\u0627\u0636\u064A\u0629"
    };
  }
  return null;
}
function calculatePricesFromMargin(purchaseCost, rule) {
  const cost = Number(purchaseCost);
  if (!Number.isFinite(cost) || cost <= 0) {
    return { salePrice: 0 };
  }
  const rounding = rule.rounding || "none";
  const marginPct = Math.max(0, Number(rule.marginPercent) || 0);
  const salePrice = applyMarginRounding(cost * (1 + marginPct / 100), rounding);
  const minPct = Number(rule.minMarginPercent);
  const minPrice = Number.isFinite(minPct) && minPct > 0 ? applyMarginRounding(cost * (1 + minPct / 100), rounding) : void 0;
  return { salePrice, minPrice };
}

// src/shared/sahlEngine.ts
var EngineError = class extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
};
function assertLicenseActive(db, nowMs = Date.now()) {
  const status = getLicenseStatus(db.settings, nowMs);
  if (status.isLocked) {
    throw new EngineError(403, status.lockMessage, "LICENSE_EXPIRED");
  }
}
function assertDeviceAuthorized(db, clientDeviceId, serverHostHash, options) {
  const deviceStatus = getDeviceProtectionStatus(
    db.settings,
    clientDeviceId,
    serverHostHash,
    options
  );
  if (!deviceStatus.isAuthorized) {
    throw new EngineError(403, deviceStatus.message, "DEVICE_NOT_AUTHORIZED");
  }
}
function normalizeDb(parsed) {
  if (!Array.isArray(parsed.partners)) parsed.partners = [];
  if (!Array.isArray(parsed.partnerTransactions)) parsed.partnerTransactions = [];
  if (!parsed.settings.initialSharePrice || parsed.settings.initialSharePrice <= 0) {
    parsed.settings.initialSharePrice = 100;
  }
  if (parsed.settings.autoApplyCategoryMargin === void 0) {
    parsed.settings.autoApplyCategoryMargin = true;
  }
  if (!parsed.settings.categoryProfitMargins) {
    parsed.settings.categoryProfitMargins = {};
  }
  ensureAppLicense(parsed.settings);
  return parsed;
}
function adjustAccountBalance(account, deltaDebit) {
  const net = account.debit - account.credit + deltaDebit;
  if (net >= 0) {
    account.debit = Number(net.toFixed(2));
    account.credit = 0;
  } else {
    account.debit = 0;
    account.credit = Number(Math.abs(net).toFixed(2));
  }
}
function applyInvoiceEffects(db, invoice, reverse = false) {
  const dir = reverse ? -1 : 1;
  if (invoice.type === "quote") {
    return;
  }
  if (invoice.type === "transfer") {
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
  if (invoice.type === "stock_count") {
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
    if (invoice.type === "sale" || invoice.type === "purchase_return") {
      stockDelta = -baseQty * dir;
    } else if (invoice.type === "purchase" || invoice.type === "sale_return") {
      stockDelta = baseQty * dir;
    }
    const prevQty = item.stockByWarehouse[invoice.warehouseId] ?? 0;
    item.stockByWarehouse[invoice.warehouseId] = Number((prevQty + stockDelta).toFixed(4));
    if (Array.isArray(line.serials) && line.serials.length > 0) {
      const cleanedSerials = line.serials.map((s) => String(s).trim()).filter(Boolean);
      const isIncoming = invoice.type === "purchase" || invoice.type === "sale_return";
      const shouldAddSerials = isIncoming ? !reverse : reverse;
      const existingSet = new Set(item.serialNumbers || []);
      if (shouldAddSerials) {
        for (const sn of cleanedSerials) existingSet.add(sn);
      } else {
        for (const sn of cleanedSerials) existingSet.delete(sn);
      }
      item.serialNumbers = Array.from(existingSet);
    }
    if (!reverse && invoice.type === "purchase" && line.price > 0) {
      const unitPurchaseBasePrice = line.price / (line.unitRatio || 1);
      item.lastPurchasePrice = Number(unitPurchaseBasePrice.toFixed(2));
      const totalExistingQty = Object.values(item.stockByWarehouse).reduce((a, b) => a + Math.max(0, b), 0);
      if (totalExistingQty > 0) {
        const oldQty = Math.max(0, totalExistingQty - baseQty);
        const weighted = (oldQty * item.avgPurchasePrice + baseQty * unitPurchaseBasePrice) / Math.max(1, oldQty + baseQty);
        item.avgPurchasePrice = Number(weighted.toFixed(2));
      } else {
        item.avgPurchasePrice = item.lastPurchasePrice;
      }
      item.purchaseHistory.unshift({
        date: invoice.date,
        supplierName: invoice.accountName || "\u0645\u0648\u0631\u062F \u0646\u0642\u062F\u0649",
        unit: line.unitName,
        price: line.price
      });
      item.purchaseHistory = item.purchaseHistory.slice(0, 20);
    }
  }
  if (invoice.paymentMethod === "cash") {
    const safe = db.safes.find((s) => s.id === invoice.safeId);
    if (safe) {
      let safeDelta = 0;
      if (invoice.type === "sale") {
        const effectivePaid = invoice.accountId && invoice.tenderedAmount !== void 0 ? Math.max(0, Math.min(invoice.netTotal, invoice.tenderedAmount)) : invoice.netTotal;
        if (!reverse) {
          invoice.safeCommission = calculateSafeCommission(safe, effectivePaid);
        }
        const comm = invoice.safeCommission || 0;
        safeDelta = (effectivePaid - comm) * dir;
      } else if (invoice.type === "purchase_return") {
        safeDelta = invoice.netTotal * dir;
      } else if (invoice.type === "purchase" || invoice.type === "sale_return") {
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
      if (invoice.paymentMethod === "credit") {
        if (invoice.type === "sale" || invoice.type === "purchase_return") {
          debitDelta = invoice.netTotal * dir;
        } else if (invoice.type === "purchase" || invoice.type === "sale_return") {
          debitDelta = -invoice.netTotal * dir;
        }
      } else if (invoice.paymentMethod === "cash" && invoice.type === "sale" && invoice.tenderedAmount !== void 0 && invoice.tenderedAmount < invoice.netTotal) {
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
function applyTreasuryEffects(db, tx, reverse = false) {
  const dir = reverse ? -1 : 1;
  const safe = db.safes.find((s) => s.id === tx.safeId);
  if (safe) {
    if (tx.type === "receipt") {
      if (!reverse) {
        tx.safeCommission = calculateSafeCommission(safe, tx.amount);
      }
      const comm = tx.safeCommission || 0;
      safe.balance = Number((safe.balance + (tx.amount - comm) * dir).toFixed(2));
    } else if (tx.type === "payment" || tx.type === "transfer") {
      safe.balance = Number((safe.balance - tx.amount * dir).toFixed(2));
    }
  } else if (!reverse) {
    tx.safeCommission = 0;
  }
  if (tx.type === "transfer" && tx.toSafeId) {
    const toSafe = db.safes.find((s) => s.id === tx.toSafeId);
    if (toSafe) {
      toSafe.balance = Number((toSafe.balance + tx.amount * dir).toFixed(2));
    }
  }
  if (tx.accountId) {
    const account = db.accounts.find((a) => a.id === tx.accountId);
    if (account) {
      if (tx.type === "receipt") {
        adjustAccountBalance(account, -tx.amount * dir);
      } else if (tx.type === "payment") {
        adjustAccountBalance(account, tx.amount * dir);
      }
    }
  }
}
function engineLogin(db, userId, password) {
  assertLicenseActive(db);
  const user = db.users.find((u) => u.id === userId);
  if (!user) throw new EngineError(404, "\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F");
  if (user.isActive === false) throw new EngineError(403, "\u0647\u0630\u0627 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u063A\u064A\u0631 \u0646\u0634\u0637");
  if ((user.password || "") !== (password || "")) {
    throw new EngineError(401, "\u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629");
  }
  return user;
}
function engineUpdateSettings(db, partial) {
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
function engineVerifyOwnerLicense(db, ownerKey, envMasterKey) {
  if (!verifyOwnerSecret(db.settings, ownerKey, envMasterKey)) {
    throw new EngineError(401, "\u0643\u0644\u0645\u0629 \u0633\u0631 \u0645\u0627\u0644\u0643 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629");
  }
  const license = ensureAppLicense(db.settings);
  return { ok: true, license, status: getLicenseStatus(db.settings) };
}
function upsertAuthorizedDevice(db, deviceIdRaw, labelRaw, platformRaw, hostHash) {
  const lic = ensureAppLicense(db.settings);
  const deviceId = normalizeDeviceId(deviceIdRaw);
  if (!deviceId) return;
  const list = Array.isArray(lic.authorizedDevices) ? [...lic.authorizedDevices] : [];
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const idx = list.findIndex((d) => d.deviceId === deviceId);
  const label = String(labelRaw || "").trim() || (idx >= 0 ? list[idx].label : "\u062C\u0647\u0627\u0632 \u0645\u0639\u062A\u0645\u062F");
  const platform = String(platformRaw || "").trim() || (idx >= 0 ? list[idx].platform : "\u0643\u0645\u0628\u064A\u0648\u062A\u0631 / \u0622\u064A\u0628\u0627\u062F");
  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      label,
      platform,
      lastSeenAt: nowIso,
      hostHash: hostHash || list[idx].hostHash
    };
  } else {
    list.push({
      deviceId,
      label,
      platform,
      approvedAt: nowIso,
      lastSeenAt: nowIso,
      hostHash
    });
  }
  lic.authorizedDevices = list;
}
function safeEqualStrings(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
function engineUpdateOwnerLicense(db, payload, envMasterKey) {
  if (!verifyOwnerSecret(db.settings, payload.ownerKey, envMasterKey)) {
    throw new EngineError(401, "\u0643\u0644\u0645\u0629 \u0633\u0631 \u0645\u0627\u0644\u0643 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629");
  }
  const lic = ensureAppLicense(db.settings);
  const nextEnabled = payload.enabled !== void 0 ? Boolean(payload.enabled) : lic.enabled;
  const nextForceLocked = payload.forceLocked !== void 0 ? Boolean(payload.forceLocked) : Boolean(lic.forceLocked);
  let nextExpiresAt = lic.expiresAt;
  if (payload.expiresAt !== void 0) {
    if (!payload.expiresAt) {
      nextExpiresAt = null;
    } else {
      const parsed = new Date(payload.expiresAt);
      if (Number.isNaN(parsed.getTime())) {
        throw new EngineError(400, "\u062A\u0627\u0631\u064A\u062E \u0623\u0648 \u0648\u0642\u062A \u0627\u0646\u062A\u0647\u0627\u0621 \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D");
      }
      nextExpiresAt = parsed.toISOString();
    }
  }
  if (nextEnabled && !nextForceLocked && !nextExpiresAt) {
    throw new EngineError(400, "\u064A\u0631\u062C\u0649 \u062A\u062D\u062F\u064A\u062F \u062A\u0627\u0631\u064A\u062E \u0648\u0648\u0642\u062A \u0627\u0646\u062A\u0647\u0627\u0621 \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629");
  }
  if (payload.newOwnerKey !== void 0 && payload.newOwnerKey.trim() !== "") {
    const cleanedKey = payload.newOwnerKey.trim();
    if (cleanedKey.length < 4) {
      throw new EngineError(400, "\u064A\u062C\u0628 \u0623\u0646 \u062A\u062A\u0643\u0648\u0646 \u0643\u0644\u0645\u0629 \u0633\u0631 \u0627\u0644\u0645\u0627\u0644\u0643 \u0627\u0644\u062C\u062F\u064A\u062F\u0629 \u0645\u0646 4 \u0623\u062D\u0631\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644");
    }
    lic.ownerKeyHash = hashOwnerSecret(cleanedKey);
  }
  lic.enabled = nextEnabled;
  lic.expiresAt = nextExpiresAt;
  lic.forceLocked = nextForceLocked;
  if (payload.lockMessage !== void 0) {
    lic.lockMessage = String(payload.lockMessage || "").trim() || "\u0627\u0646\u062A\u0647\u062A \u0645\u062F\u0629 \u0635\u0644\u0627\u062D\u064A\u0629 \u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u062A\u0637\u0628\u064A\u0642. \u064A\u0631\u062C\u0649 \u0627\u0644\u062A\u0648\u0627\u0635\u0644 \u0645\u0639 \u0645\u0627\u0644\u0643 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u0644\u062A\u062C\u062F\u064A\u062F \u0648\u062A\u0645\u062F\u064A\u062F \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629.";
  }
  if (payload.ownerPhone !== void 0) {
    lic.ownerPhone = String(payload.ownerPhone || "").trim();
  }
  if (payload.showRemainingToUsers !== void 0) {
    lic.showRemainingToUsers = Boolean(payload.showRemainingToUsers);
  }
  if (payload.deviceLockEnabled !== void 0) {
    lic.deviceLockEnabled = Boolean(payload.deviceLockEnabled);
  }
  if (payload.hostBindingEnabled !== void 0) {
    lic.hostBindingEnabled = Boolean(payload.hostBindingEnabled);
    if (!lic.hostBindingEnabled) {
      lic.boundHostHash = null;
      lic.boundHostLabel = null;
    }
  }
  if (payload.maxDevices !== void 0) {
    lic.maxDevices = Math.max(0, Math.floor(Number(payload.maxDevices) || 0));
  }
  if (payload.bindToCurrentHost && payload.currentHostHash) {
    lic.hostBindingEnabled = true;
    lic.boundHostHash = payload.currentHostHash;
    lic.boundHostLabel = payload.currentHostLabel || lic.boundHostLabel || "\u0627\u0644\u062C\u0647\u0627\u0632 \u0627\u0644\u0631\u0626\u064A\u0633\u064A";
  } else if (lic.hostBindingEnabled && !lic.boundHostHash && payload.currentHostHash) {
    lic.boundHostHash = payload.currentHostHash;
    lic.boundHostLabel = payload.currentHostLabel || "\u0627\u0644\u062C\u0647\u0627\u0632 \u0627\u0644\u0631\u0626\u064A\u0633\u064A";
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
  lic.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  db.settings.appLicense = lic;
  if (payload.branding) {
    const b = payload.branding;
    if (b.appName !== void 0) {
      db.settings.appName = String(b.appName || "").trim();
    }
    if (b.appShortName !== void 0) {
      db.settings.appShortName = String(b.appShortName || "").trim();
    }
    if (b.appSubtitle !== void 0) {
      db.settings.appSubtitle = String(b.appSubtitle || "").trim();
    }
    if (b.showLogoLabel !== void 0) {
      db.settings.showLogoLabel = Boolean(b.showLogoLabel);
    }
    if (b.appLogoImage !== void 0) {
      db.settings.appLogoImage = String(b.appLogoImage || "");
    }
    if (b.appLogoIcon !== void 0) {
      db.settings.appLogoIcon = b.appLogoIcon;
    }
    if (b.appLogoBgColor !== void 0) {
      db.settings.appLogoBgColor = b.appLogoBgColor;
    }
  }
  if (payload.supportInfo) {
    const base = db.settings.supportInfo || {
      bannerText: '\u0625\u0630\u0627 \u0648\u0627\u062C\u0647\u062A\u0643 \u0623\u0649 \u0645\u0634\u0643\u0644\u0629 \u0627\u0636\u063A\u0637 "\u062A\u0634\u063A\u064A\u0644 \u0628\u0631\u0646\u0627\u0645\u062C \u0627\u0644\u062F\u0639\u0645 \u0627\u0644\u0641\u0646\u0649 \u0639\u0628\u0631 \u0627\u0644\u0625\u0646\u062A\u0631\u0646\u062A" \u060C \u062B\u0645 \u0642\u0645 \u0628\u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u0646\u0627 \u0644\u0645\u0633\u0627\u0639\u062F\u062A\u0643',
      steps: [
        "\u062A\u0623\u0643\u062F \u0645\u0646 \u0627\u062A\u0635\u0627\u0644 \u0627\u0644\u0627\u0646\u062A\u0631\u0646\u062A \u0623\u0648\u0644\u0627 .. \u0628\u062F\u0648\u0646 \u0627\u0646\u062A\u0631\u0646\u062A \u0644\u0627 \u064A\u0639\u0645\u0644 \u0627\u0644\u062F\u0639\u0645 \u0627\u0644\u0641\u0646\u0649",
        "\u0627\u0636\u063A\u0637 \u0632\u0631 \u062A\u0634\u063A\u064A\u0644 \u0628\u0631\u0646\u0627\u0645\u062C \u0627\u0644\u062F\u0639\u0645 \u0627\u0644\u0641\u0646\u0649",
        "\u0627\u062E\u062A\u0631 Yes \u0623\u0648 \u0645\u0648\u0627\u0641\u0642",
        "\u0627\u0646\u062A\u0638\u0631 \u0642\u0644\u064A\u0644\u0627 \u062D\u062A\u0649 \u064A\u062A\u0635\u0644 \u0627\u0644\u0628\u0631\u0646\u0627\u0645\u062C",
        "\u0627\u0631\u0633\u0644 \u0644\u0646\u0627 \u0631\u0642\u0645 \u0627\u0644\u0647\u0648\u064A\u0629 \u0648\u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631 \u0627\u0644\u0630\u0627\u0646 \u064A\u0638\u0647\u0631\u0627\u0646 \u0623\u0645\u0627\u0645\u0643"
      ],
      remoteButtonText: "\u062A\u0634\u063A\u064A\u0644 \u0628\u0631\u0646\u0627\u0645\u062C \u0627\u0644\u062F\u0639\u0645 \u0627\u0644\u0641\u0646\u0649",
      teamViewerId: "535 436 524",
      teamViewerPassword: "2583",
      website: "www.getSAHL.com",
      email: "contact@getSAHL.com",
      phone: "+2 0100 2021 384",
      whatsapp: "+2 0100 2021 384",
      viber: "+2 0100 2021 384",
      chatStatusText: "Online",
      chatGreeting: "\u0623\u0647\u0644\u0627\u064B \u0628\u0643 \u0641\u064A \u062E\u062F\u0645\u0629 \u0627\u0644\u0639\u0645\u0644\u0627\u0621\u060C \u0643\u064A\u0641 \u064A\u0645\u0643\u0646\u0646\u0627 \u0645\u0633\u0627\u0639\u062F\u062A\u0643 \u0627\u0644\u064A\u0648\u0645\u061F",
      chatAutoReply: "\u062A\u0645 \u0627\u0633\u062A\u0644\u0627\u0645 \u0631\u0633\u0627\u0644\u062A\u0643 \u0648\u0633\u064A\u0642\u0648\u0645 \u0623\u062D\u062F \u0645\u0645\u062B\u0644\u0649 \u0627\u0644\u062F\u0639\u0645 \u0627\u0644\u0641\u0646\u0649 \u0628\u0627\u0644\u0631\u062F \u0639\u0644\u064A\u0643 \u0641\u0648\u0631\u0627\u064B."
    };
    const nextSup = payload.supportInfo;
    db.settings.supportInfo = {
      ...base,
      ...nextSup.bannerText !== void 0 ? { bannerText: String(nextSup.bannerText || "").trim() } : {},
      ...Array.isArray(nextSup.steps) ? { steps: nextSup.steps.map((s) => String(s || "").trim()).filter(Boolean) } : {},
      ...nextSup.remoteButtonText !== void 0 ? { remoteButtonText: String(nextSup.remoteButtonText || "").trim() } : {},
      ...nextSup.teamViewerId !== void 0 ? { teamViewerId: String(nextSup.teamViewerId || "").trim() } : {},
      ...nextSup.teamViewerPassword !== void 0 ? { teamViewerPassword: String(nextSup.teamViewerPassword || "").trim() } : {},
      ...nextSup.website !== void 0 ? { website: String(nextSup.website || "").trim() } : {},
      ...nextSup.email !== void 0 ? { email: String(nextSup.email || "").trim() } : {},
      ...nextSup.phone !== void 0 ? { phone: String(nextSup.phone || "").trim() } : {},
      ...nextSup.whatsapp !== void 0 ? { whatsapp: String(nextSup.whatsapp || "").trim() } : {},
      ...nextSup.viber !== void 0 ? { viber: String(nextSup.viber || "").trim() } : {},
      ...nextSup.chatStatusText !== void 0 ? { chatStatusText: String(nextSup.chatStatusText || "").trim() } : {},
      ...nextSup.chatGreeting !== void 0 ? { chatGreeting: String(nextSup.chatGreeting || "").trim() } : {},
      ...nextSup.chatAutoReply !== void 0 ? { chatAutoReply: String(nextSup.chatAutoReply || "").trim() } : {}
    };
  }
  return {
    db,
    license: lic,
    status: getLicenseStatus(db.settings)
  };
}
function engineActivateDevice(db, payload, envMasterKey) {
  const lic = ensureAppLicense(db.settings);
  const cleanDeviceId = normalizeDeviceId(payload.deviceId);
  if (!cleanDeviceId || cleanDeviceId.length < 6) {
    throw new EngineError(400, "\u0645\u0639\u0631\u0641 \u0627\u0644\u062C\u0647\u0627\u0632 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D");
  }
  const hasOwnerKey = Boolean(payload.ownerKey && payload.ownerKey.trim());
  const hasCode = Boolean(payload.activationCode && payload.activationCode.trim());
  if (!hasOwnerKey && !hasCode) {
    throw new EngineError(400, "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0643\u0644\u0645\u0629 \u0633\u0631 \u0627\u0644\u0645\u0627\u0644\u0643 \u0623\u0648 \u0643\u0648\u062F \u062A\u0641\u0639\u064A\u0644 \u0627\u0644\u062C\u0647\u0627\u0632");
  }
  let authenticatedAsOwner = false;
  if (hasOwnerKey) {
    if (!verifyOwnerSecret(db.settings, payload.ownerKey || "", envMasterKey)) {
      throw new EngineError(401, "\u0643\u0644\u0645\u0629 \u0633\u0631 \u0645\u0627\u0644\u0643 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629");
    }
    authenticatedAsOwner = true;
  } else {
    const expectedCode = computeDeviceActivationCode(lic.ownerKeyHash, cleanDeviceId);
    const candidateCode = normalizeActivationCode(payload.activationCode);
    if (!expectedCode || !safeEqualStrings(expectedCode, candidateCode)) {
      throw new EngineError(401, "\u0643\u0648\u062F \u0627\u0644\u062A\u0641\u0639\u064A\u0644 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D \u0623\u0648 \u063A\u064A\u0631 \u0645\u062E\u0635\u0635 \u0644\u0647\u0630\u0627 \u0627\u0644\u062C\u0647\u0627\u0632");
    }
  }
  const existing = (lic.authorizedDevices || []).some((d) => d.deviceId === cleanDeviceId);
  const maxDevices = Math.max(0, Math.floor(Number(lic.maxDevices) || 0));
  if (!existing && maxDevices > 0 && (lic.authorizedDevices || []).length >= maxDevices) {
    if (!authenticatedAsOwner) {
      throw new EngineError(
        403,
        `\u062A\u0645 \u0627\u0644\u0648\u0635\u0648\u0644 \u0644\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0644\u0644\u0623\u062C\u0647\u0632\u0629 \u0627\u0644\u0645\u0635\u0631\u062D \u0628\u0647\u0627 (${maxDevices}). \u062A\u0648\u0627\u0635\u0644 \u0645\u0639 \u0635\u0627\u062D\u0628 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u0644\u0632\u064A\u0627\u062F\u0629 \u0627\u0644\u062D\u062F \u0623\u0648 \u0627\u0633\u062A\u0628\u062F\u0627\u0644 \u062C\u0647\u0627\u0632 \u0642\u062F\u064A\u0645.`
      );
    }
    lic.maxDevices = (lic.authorizedDevices || []).length + 1;
  }
  if (authenticatedAsOwner && payload.rebindHost && payload.currentHostHash) {
    lic.boundHostHash = payload.currentHostHash;
    lic.boundHostLabel = payload.currentHostLabel || lic.boundHostLabel || "\u062C\u0647\u0627\u0632 \u0645\u0639\u062A\u0645\u062F";
  }
  upsertAuthorizedDevice(
    db,
    cleanDeviceId,
    payload.label,
    payload.platform,
    payload.currentHostHash
  );
  lic.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  db.settings.appLicense = lic;
  return {
    db,
    license: lic,
    status: getLicenseStatus(db.settings)
  };
}
function engineGenerateDeviceActivationCode(db, payload, envMasterKey) {
  if (!verifyOwnerSecret(db.settings, payload.ownerKey, envMasterKey)) {
    throw new EngineError(401, "\u0643\u0644\u0645\u0629 \u0633\u0631 \u0645\u0627\u0644\u0643 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629");
  }
  const lic = ensureAppLicense(db.settings);
  const cleanTarget = normalizeDeviceId(payload.targetDeviceId);
  if (!cleanTarget || cleanTarget.length < 6) {
    throw new EngineError(400, "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0645\u0639\u0631\u0641 \u0627\u0644\u062C\u0647\u0627\u0632 \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u062A\u0641\u0639\u064A\u0644\u0647 \u0628\u0634\u0643\u0644 \u0635\u062D\u064A\u062D");
  }
  const activationCode = computeDeviceActivationCode(lic.ownerKeyHash, cleanTarget);
  if (!activationCode) {
    throw new EngineError(500, "\u062A\u0639\u0630\u0631 \u062A\u0648\u0644\u064A\u062F \u0643\u0648\u062F \u0627\u0644\u062A\u0641\u0639\u064A\u0644 \u0644\u0647\u0630\u0627 \u0627\u0644\u062C\u0647\u0627\u0632");
  }
  if (payload.preApprove) {
    upsertAuthorizedDevice(db, cleanTarget, payload.label || "\u062C\u0647\u0627\u0632 \u0645\u0636\u0627\u0641 \u0645\u0646 \u0627\u0644\u0645\u0627\u0644\u0643", "\u0643\u0645\u0628\u064A\u0648\u062A\u0631 / \u0622\u064A\u0628\u0627\u062F");
    lic.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    db.settings.appLicense = lic;
  }
  return {
    db,
    targetDeviceId: cleanTarget,
    activationCode
  };
}
function engineRevokeAuthorizedDevice(db, payload, envMasterKey) {
  if (!verifyOwnerSecret(db.settings, payload.ownerKey, envMasterKey)) {
    throw new EngineError(401, "\u0643\u0644\u0645\u0629 \u0633\u0631 \u0645\u0627\u0644\u0643 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629");
  }
  const lic = ensureAppLicense(db.settings);
  const cleanTarget = normalizeDeviceId(payload.targetDeviceId);
  lic.authorizedDevices = (lic.authorizedDevices || []).filter((d) => d.deviceId !== cleanTarget);
  lic.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  db.settings.appLicense = lic;
  return { db, license: lic };
}
function engineAddItemCategory(db, rawName) {
  const name = String(rawName || "").trim();
  if (!name) throw new EngineError(400, "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0627\u0644\u062A\u0635\u0646\u064A\u0641");
  if (!db.itemCategories.some((c) => c.trim().toLowerCase() === name.toLowerCase())) {
    db.itemCategories.push(name);
  }
  return db;
}
function engineSaveWarehouse(db, payload) {
  const { id, name, isActive } = payload;
  if (id) {
    const existing = db.warehouses.find((w) => w.id === id);
    if (existing) {
      if (name !== void 0 && name.trim()) existing.name = name.trim();
      if (isActive !== void 0) existing.isActive = isActive;
    }
  } else {
    if (!name?.trim()) throw new EngineError(400, "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0627\u0644\u0645\u062E\u0632\u0646");
    const newId = `wh-${Date.now()}`;
    db.warehouses.push({ id: newId, name: name.trim(), isActive: isActive ?? true });
    for (const item of db.items) {
      item.stockByWarehouse[newId] = 0;
      item.reservedByWarehouse[newId] = 0;
    }
  }
  return db;
}
function engineDeleteWarehouse(db, id) {
  if (db.warehouses.length <= 1) throw new EngineError(400, "\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0630\u0641 \u0622\u062E\u0631 \u0645\u062E\u0632\u0646");
  db.warehouses = db.warehouses.filter((w) => w.id !== id);
  return db;
}
function engineSaveSafe(db, payload) {
  const { id, name, balance, commissionPercent, minCommission, fixedCommission, isActive } = payload;
  if (id) {
    const existing = db.safes.find((s) => s.id === id);
    if (existing) {
      if (name !== void 0 && name.trim()) existing.name = name.trim();
      if (commissionPercent !== void 0) existing.commissionPercent = Math.max(0, Number(commissionPercent) || 0);
      if (minCommission !== void 0) existing.minCommission = Math.max(0, Number(minCommission) || 0);
      if (fixedCommission !== void 0) existing.fixedCommission = Math.max(0, Number(fixedCommission) || 0);
      if (isActive !== void 0) existing.isActive = isActive;
    }
  } else {
    if (!name?.trim()) throw new EngineError(400, "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0627\u0644\u062E\u0632\u064A\u0646\u0629");
    db.safes.push({
      id: `safe-${Date.now()}`,
      name: name.trim(),
      balance: Number(balance) || 0,
      commissionPercent: Math.max(0, Number(commissionPercent) || 0),
      minCommission: Math.max(0, Number(minCommission) || 0),
      fixedCommission: Math.max(0, Number(fixedCommission) || 0),
      isActive: isActive ?? true
    });
  }
  return db;
}
function engineDeleteSafe(db, id) {
  if (db.safes.length <= 1) throw new EngineError(400, "\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0630\u0641 \u0622\u062E\u0631 \u062E\u0632\u064A\u0646\u0629");
  db.safes = db.safes.filter((s) => s.id !== id);
  return db;
}
function engineReorderEntities(db, kind, orderedIds) {
  if (!Array.isArray(orderedIds)) throw new EngineError(400, "\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u062A\u0631\u062A\u064A\u0628 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629");
  const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));
  const sortByOrder = (arr) => [...arr].sort((a, b) => (orderMap.get(a.id) ?? 9999) - (orderMap.get(b.id) ?? 9999));
  if (kind === "warehouses") db.warehouses = sortByOrder(db.warehouses);
  else if (kind === "safes") db.safes = sortByOrder(db.safes);
  else if (kind === "users") db.users = sortByOrder(db.users);
  return db;
}
function engineSaveUser(db, userPayload) {
  if (!userPayload.username?.trim()) throw new EngineError(400, "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645");
  const existingIdx = db.users.findIndex((u) => u.id === userPayload.id);
  if (existingIdx >= 0) {
    db.users[existingIdx] = userPayload;
  } else {
    db.users.push({ ...userPayload, id: `usr-${Date.now()}` });
  }
  return db;
}
function engineDeleteUser(db, id) {
  if (db.users.length <= 1 || id === "usr-admin") {
    throw new EngineError(400, "\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0630\u0641 \u0645\u062F\u064A\u0631 \u0627\u0644\u0646\u0638\u0627\u0645 \u0627\u0644\u0623\u0633\u0627\u0633\u064A");
  }
  db.users = db.users.filter((u) => u.id !== id);
  return db;
}
function engineSaveItem(db, item) {
  if (!item.name?.trim()) throw new EngineError(400, "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0627\u0644\u0635\u0646\u0641");
  const normalizedItem = {
    ...item,
    name: item.name.trim(),
    locationColumn: (item.locationColumn || "").trim(),
    locationShelf: (item.locationShelf || "").trim()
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
      codeNumber: normalizedItem.codeNumber || maxCode + 1
    });
  }
  return db;
}
function engineImportItems(db, payload) {
  const { items: incomingItems, warehouseId, duplicateMode = "skip", updateStockOnMatch = false } = payload;
  if (!Array.isArray(incomingItems) || incomingItems.length === 0) {
    throw new EngineError(400, "\u0644\u0627 \u062A\u0648\u062C\u062F \u0623\u0635\u0646\u0627\u0641 \u0635\u0627\u0644\u062D\u0629 \u0644\u0644\u0627\u0633\u062A\u064A\u0631\u0627\u062F");
  }
  const targetWhId = warehouseId && db.warehouses.some((w) => w.id === warehouseId) ? warehouseId : db.warehouses[0]?.id || "wh-1";
  let maxCode = db.items.reduce((m, i) => Math.max(m, i.codeNumber || 0), 0);
  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  for (let idx = 0; idx < incomingItems.length; idx++) {
    const raw = incomingItems[idx];
    const name = String(raw.name || "").trim();
    if (!name) {
      skippedCount += 1;
      continue;
    }
    const codeNumber = Number(raw.codeNumber) > 0 ? Math.floor(Number(raw.codeNumber)) : 0;
    const barcode = String(raw.barcode || "").trim();
    const itemCode1 = String(raw.itemCode1 || "").trim();
    const itemCode2 = String(raw.itemCode2 || "").trim();
    const category = String(raw.category || "").trim();
    const brand = String(raw.brand || "").trim();
    const manufacturer = String(raw.manufacturer || "").trim();
    const locationColumn = String(raw.locationColumn || "").trim();
    const locationShelf = String(raw.locationShelf || "").trim();
    const baseUnit = String(raw.baseUnit || "").trim() || "\u0642\u0637\u0639\u0629";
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
        if (minPrice === 0 && calc.minPrice !== void 0) {
          minPrice = calc.minPrice;
        }
      }
    }
    if (category && !db.itemCategories.includes(category)) {
      db.itemCategories.push(category);
    }
    const existing = duplicateMode === "create_new" ? void 0 : db.items.find(
      (existingItem) => codeNumber > 0 && existingItem.codeNumber === codeNumber || barcode !== "" && existingItem.barcode === barcode || itemCode1 !== "" && existingItem.itemCode1 === itemCode1 || existingItem.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      if (duplicateMode === "skip") {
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
      if (raw.salePrice !== void 0) {
        existing.salePrice = salePrice;
        if (existing.units[0]) existing.units[0].salePrice = salePrice;
      }
      if (raw.salePrice2 !== void 0) existing.salePrice2 = salePrice2;
      if (raw.salePrice3 !== void 0) existing.salePrice3 = salePrice3;
      if (raw.minPrice !== void 0) existing.minPrice = minPrice;
      if (raw.discountPercent !== void 0) existing.discountPercent = discountPercent;
      if (raw.minQuantity !== void 0) existing.minQuantity = minQuantity;
      if (raw.avgPurchasePrice !== void 0) {
        existing.avgPurchasePrice = avgPurchasePrice;
        existing.lastPurchasePrice = lastPurchasePrice;
      }
      if (updateStockOnMatch && raw.initialStock !== void 0) {
        existing.stockByWarehouse[targetWhId] = initialStock;
      }
      updatedCount += 1;
    } else {
      const assignedCode = codeNumber > 0 && !db.items.some((x) => x.codeNumber === codeNumber) ? codeNumber : ++maxCode;
      if (assignedCode > maxCode) maxCode = assignedCode;
      const stockByWarehouse = {};
      const reservedByWarehouse = {};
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
        extraCat4: "",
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
            salePrice
          }
        ],
        stockByWarehouse,
        reservedByWarehouse,
        avgPurchasePrice,
        lastPurchasePrice,
        purchaseHistory: [],
        serialNumbers: []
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
      totalProcessed: incomingItems.length
    }
  };
}
function engineBulkUpdatePrices(db, updates) {
  for (const upd of updates) {
    const itm = db.items.find((i) => i.id === upd.id);
    if (itm) {
      if (upd.salePrice !== void 0 && !Number.isNaN(Number(upd.salePrice))) {
        itm.salePrice = Number(upd.salePrice);
      }
      if (upd.salePrice2 !== void 0 && !Number.isNaN(Number(upd.salePrice2))) {
        itm.salePrice2 = Number(upd.salePrice2);
      }
      if (upd.salePrice3 !== void 0 && !Number.isNaN(Number(upd.salePrice3))) {
        itm.salePrice3 = Number(upd.salePrice3);
      }
      if (upd.minPrice !== void 0 && !Number.isNaN(Number(upd.minPrice))) {
        itm.minPrice = Number(upd.minPrice);
      }
      if (upd.discountPercent !== void 0 && !Number.isNaN(Number(upd.discountPercent))) {
        itm.discountPercent = Number(upd.discountPercent);
      }
      if (itm.units[0]) itm.units[0].salePrice = itm.salePrice;
    }
  }
  return db;
}
function engineDeleteItem(db, id) {
  db.items = db.items.filter((i) => i.id !== id);
  return db;
}
function engineSaveAccount(db, acc) {
  if (!acc.name?.trim()) throw new EngineError(400, "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0627\u0644\u062D\u0633\u0627\u0628");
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
      debit: acc.openingDebit || 0
    });
  }
  return db;
}
function engineDeleteAccount(db, id) {
  db.accounts = db.accounts.filter((a) => a.id !== id);
  return db;
}
function engineSaveInvoice(db, invoice) {
  if (!invoice.lines || invoice.lines.length === 0) {
    throw new EngineError(400, "\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0641\u0638 \u0641\u0627\u062A\u0648\u0631\u0629 \u0641\u0627\u0631\u063A\u0629");
  }
  if (invoice.type === "transfer" && (!invoice.toWarehouseId || invoice.warehouseId === invoice.toWarehouseId)) {
    throw new EngineError(400, "\u064A\u0631\u062C\u0649 \u0627\u062E\u062A\u064A\u0627\u0631 \u0645\u062E\u0632\u0646 \u0645\u062D\u0648\u0644 \u0625\u0644\u064A\u0647 \u0645\u062E\u062A\u0644\u0641 \u0639\u0646 \u0627\u0644\u0645\u062E\u0632\u0646 \u0627\u0644\u0645\u0635\u062F\u0631");
  }
  const existingIdx = db.invoices.findIndex((inv) => inv.id === invoice.id);
  if (existingIdx >= 0) {
    applyInvoiceEffects(db, db.invoices[existingIdx], true);
    const accountBeforeEdit = invoice.accountId ? db.accounts.find((a) => a.id === invoice.accountId) : null;
    invoice.previousBalance = accountBeforeEdit ? Number((accountBeforeEdit.debit - accountBeforeEdit.credit).toFixed(2)) : 0;
    if (invoice.type === "sale" && invoice.paymentMethod === "cash" && invoice.tenderedAmount !== void 0) {
      const effectivePaid = Math.max(0, Math.min(invoice.netTotal, invoice.tenderedAmount));
      invoice.paidAmount = invoice.accountId ? effectivePaid : invoice.netTotal;
    }
    applyInvoiceEffects(db, invoice, false);
    const accountAfterEdit = invoice.accountId ? db.accounts.find((a) => a.id === invoice.accountId) : null;
    if (accountAfterEdit) {
      invoice.currentBalance = Number((accountAfterEdit.debit - accountAfterEdit.credit).toFixed(2));
    } else if (invoice.type === "sale" && invoice.paymentMethod === "cash" && invoice.tenderedAmount !== void 0 && invoice.tenderedAmount < invoice.netTotal) {
      invoice.currentBalance = Number(
        (invoice.netTotal - Math.max(0, invoice.tenderedAmount)).toFixed(2)
      );
    } else {
      invoice.currentBalance = invoice.previousBalance;
    }
    db.invoices[existingIdx] = invoice;
    return { db, savedInvoice: invoice };
  }
  const sameTypeMax = db.invoices.filter((i) => i.type === invoice.type).reduce((m, i) => Math.max(m, i.invoiceNumber), invoice.type === "sale" ? 3200 : 0);
  const accountBefore = invoice.accountId ? db.accounts.find((a) => a.id === invoice.accountId) : null;
  const previousBalance = accountBefore ? accountBefore.debit - accountBefore.credit : 0;
  const savedInvoice = {
    ...invoice,
    id: `inv-${Date.now()}`,
    invoiceNumber: invoice.invoiceNumber || sameTypeMax + 1,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    previousBalance,
    lines: invoice.type === "stock_count" ? invoice.lines.map((l) => {
      const item = db.items.find((i) => i.id === l.itemId);
      return {
        ...l,
        availableQty: item ? item.stockByWarehouse[invoice.warehouseId] ?? 0 : l.availableQty
      };
    }) : invoice.lines
  };
  applyInvoiceEffects(db, savedInvoice, false);
  const accountAfter = savedInvoice.accountId ? db.accounts.find((a) => a.id === savedInvoice.accountId) : null;
  savedInvoice.currentBalance = accountAfter ? accountAfter.debit - accountAfter.credit : 0;
  db.invoices.push(savedInvoice);
  return { db, savedInvoice };
}
function engineUpdateInvoiceTender(db, invoiceId, payload) {
  const inv = db.invoices.find((i) => i.id === invoiceId);
  if (!inv) throw new EngineError(404, "\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629");
  const { tenderedAmount, changeAmount } = payload;
  applyInvoiceEffects(db, inv, true);
  if (typeof tenderedAmount === "number" && !Number.isNaN(tenderedAmount)) {
    inv.tenderedAmount = Number(tenderedAmount.toFixed(2));
  }
  if (typeof changeAmount === "number" && !Number.isNaN(changeAmount)) {
    inv.changeAmount = Number(changeAmount.toFixed(2));
  }
  if (inv.type === "sale" && inv.paymentMethod === "cash" && inv.tenderedAmount !== void 0) {
    const effectivePaid = Math.max(0, Math.min(inv.netTotal, inv.tenderedAmount));
    inv.paidAmount = inv.accountId ? effectivePaid : inv.netTotal;
  }
  applyInvoiceEffects(db, inv, false);
  if (inv.accountId) {
    const accountAfter = db.accounts.find((a) => a.id === inv.accountId);
    if (accountAfter) {
      inv.currentBalance = Number((accountAfter.debit - accountAfter.credit).toFixed(2));
    }
  } else if (inv.type === "sale" && inv.paymentMethod === "cash" && inv.tenderedAmount !== void 0 && inv.tenderedAmount < inv.netTotal) {
    const unpaidRemainder = Number((inv.netTotal - Math.max(0, inv.tenderedAmount)).toFixed(2));
    inv.currentBalance = Number(((inv.previousBalance || 0) + unpaidRemainder).toFixed(2));
  } else {
    inv.currentBalance = inv.previousBalance || 0;
  }
  return { db, savedInvoice: inv };
}
function engineUpdateInvoiceDueDate(db, invoiceId, dueDate) {
  const inv = db.invoices.find((i) => i.id === invoiceId);
  if (!inv) throw new EngineError(404, "\u0627\u0644\u0641\u0627\u062A\u0648\u0631\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629");
  const cleaned = typeof dueDate === "string" ? dueDate.trim() : "";
  if (cleaned && !/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    throw new EngineError(400, "\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0627\u0633\u062A\u062D\u0642\u0627\u0642 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D");
  }
  inv.dueDate = cleaned || void 0;
  return { db, savedInvoice: inv };
}
function engineDeleteInvoice(db, id) {
  const idx = db.invoices.findIndex((i) => i.id === id);
  if (idx >= 0) {
    applyInvoiceEffects(db, db.invoices[idx], true);
    db.invoices.splice(idx, 1);
  }
  return db;
}
function engineSaveTreasuryTx(db, tx) {
  if (!tx.amount || tx.amount <= 0) throw new EngineError(400, "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0645\u0628\u0644\u063A \u0635\u062D\u064A\u062D");
  if (tx.type === "payment" && tx.category && !db.expenseCategories.includes(tx.category)) {
    db.expenseCategories.push(tx.category);
  }
  if (tx.type === "receipt" && tx.category && !db.revenueCategories.includes(tx.category)) {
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
  const savedTx = {
    ...tx,
    id: `tr-${Date.now()}`,
    movementNumber: tx.movementNumber || maxNum + 1,
    createdAt: tx.createdAt || (/* @__PURE__ */ new Date()).toISOString()
  };
  applyTreasuryEffects(db, savedTx, false);
  db.treasuryTransactions.push(savedTx);
  return { db, savedTx };
}
function engineDeleteTreasuryTx(db, id) {
  const idx = db.treasuryTransactions.findIndex((t) => t.id === id);
  if (idx >= 0) {
    applyTreasuryEffects(db, db.treasuryTransactions[idx], true);
    db.treasuryTransactions.splice(idx, 1);
  }
  return db;
}
function engineSaveStockOperation(db, op) {
  const maxNum = db.stockOperations.reduce((m, o) => Math.max(m, o.operationNumber), 0);
  const savedOp = {
    ...op,
    id: `sop-${Date.now()}`,
    operationNumber: maxNum + 1
  };
  for (const line of savedOp.lines) {
    const item = db.items.find((i) => i.id === line.itemId);
    if (!item) continue;
    if (savedOp.type === "transfer" && savedOp.toWarehouseId) {
      const fromQty = item.stockByWarehouse[savedOp.fromWarehouseId] ?? 0;
      const toQty = item.stockByWarehouse[savedOp.toWarehouseId] ?? 0;
      item.stockByWarehouse[savedOp.fromWarehouseId] = Number((fromQty - line.actualOrChangeQty).toFixed(4));
      item.stockByWarehouse[savedOp.toWarehouseId] = Number((toQty + line.actualOrChangeQty).toFixed(4));
    } else if (savedOp.type === "count") {
      item.stockByWarehouse[savedOp.fromWarehouseId] = Number(line.actualOrChangeQty.toFixed(4));
    } else if (savedOp.type === "adjust") {
      const fromQty = item.stockByWarehouse[savedOp.fromWarehouseId] ?? 0;
      item.stockByWarehouse[savedOp.fromWarehouseId] = Number((fromQty + line.actualOrChangeQty).toFixed(4));
    }
  }
  db.stockOperations.push(savedOp);
  return db;
}
function engineSaveInstallmentContract(db, contract) {
  const maxNum = db.installments.reduce((m, c) => Math.max(m, c.contractNumber), 100);
  const saved = {
    ...contract,
    id: `inst-${Date.now()}`,
    contractNumber: maxNum + 1
  };
  db.installments.push(saved);
  return db;
}
function enginePayInstallmentEntry(db, contractId, payload) {
  const { entryId, amount, safeId, username } = payload;
  const contract = db.installments.find((c) => c.id === contractId);
  if (!contract) throw new EngineError(404, "\u0627\u0644\u0639\u0642\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F");
  const entry = contract.installments.find((e) => e.id === entryId);
  if (!entry) throw new EngineError(404, "\u0627\u0644\u0642\u0633\u0637 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F");
  const payAmount = Number(amount);
  entry.paidAmount = Number((entry.paidAmount + payAmount).toFixed(2));
  entry.status = entry.paidAmount >= entry.amount ? "paid" : "partial";
  entry.paidDate = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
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
    type: "receipt",
    amount: payAmount,
    safeCommission: commission,
    accountId: contract.accountId,
    accountName: contract.accountName,
    category: "\u0633\u062F\u0627\u062F \u0623\u0642\u0633\u0627\u0637",
    notes: `\u0633\u062F\u0627\u062F \u0642\u0633\u0637 \u0631\u0642\u0645 ${entry.number} - \u0639\u0642\u062F #${contract.contractNumber}`,
    safeId,
    safeName: safe?.name || "\u0627\u0644\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u0639\u0627\u0645\u0629",
    reference: `INST-${contract.contractNumber}`,
    date: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
    time: (/* @__PURE__ */ new Date()).toLocaleTimeString("ar-EG"),
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    username
  });
  return db;
}
function engineSavePartner(db, partner) {
  const name = String(partner.name || "").trim();
  if (!name) throw new EngineError(400, "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0627\u0644\u0634\u0631\u064A\u0643");
  db.partners = db.partners || [];
  db.partnerTransactions = db.partnerTransactions || [];
  const existingIdx = partner.id ? db.partners.findIndex((p) => p.id === partner.id) : -1;
  if (existingIdx >= 0) {
    const cleanExitDate2 = partner.exitDate ? String(partner.exitDate).trim() : void 0;
    const updated = {
      ...db.partners[existingIdx],
      name,
      phone: String(partner.phone || "").trim(),
      email: String(partner.email || "").trim(),
      notes: String(partner.notes || "").trim(),
      joinDate: partner.joinDate || db.partners[existingIdx].joinDate,
      exitDate: cleanExitDate2 || void 0,
      isActive: partner.isActive !== void 0 ? Boolean(partner.isActive) : cleanExitDate2 ? false : true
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
  const cleanExitDate = partner.exitDate ? String(partner.exitDate).trim() : void 0;
  const savedPartner = {
    id: `prt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    codeNumber: maxCode + 1,
    name,
    phone: String(partner.phone || "").trim(),
    email: String(partner.email || "").trim(),
    notes: String(partner.notes || "").trim(),
    joinDate: partner.joinDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
    exitDate: cleanExitDate || void 0,
    isActive: partner.isActive !== void 0 ? Boolean(partner.isActive) : cleanExitDate ? false : true
  };
  db.partners.push(savedPartner);
  return { db, savedPartner };
}
function engineDeletePartner(db, id) {
  db.partners = db.partners || [];
  db.partnerTransactions = db.partnerTransactions || [];
  const hasTx = db.partnerTransactions.some((t) => t.partnerId === id);
  if (hasTx) {
    throw new EngineError(400, "\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0630\u0641 \u0634\u0631\u064A\u0643 \u0644\u062F\u064A\u0647 \u062D\u0631\u0643\u0627\u062A \u0631\u0623\u0633 \u0645\u0627\u0644 \u0623\u0648 \u0623\u0631\u0628\u0627\u062D \u0645\u0633\u062C\u0644\u0629");
  }
  db.partners = db.partners.filter((p) => p.id !== id);
  return db;
}
function engineSavePartnerTransaction(db, payload) {
  db.partners = db.partners || [];
  db.partnerTransactions = db.partnerTransactions || [];
  const partner = db.partners.find((p) => p.id === payload.partnerId);
  if (!partner) throw new EngineError(404, "\u0627\u0644\u0634\u0631\u064A\u0643 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F");
  const amount = Number(payload.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new EngineError(400, "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0645\u0628\u0644\u063A \u0635\u062D\u064A\u062D \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631");
  }
  const txType = payload.type || "capital_deposit";
  const date = String(payload.date || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10));
  let sharePriceAtTx = Number(payload.sharePriceAtTx) || 0;
  let sharesDelta = 0;
  if (txType === "capital_deposit" || txType === "capital_withdrawal") {
    if (!Number.isFinite(sharePriceAtTx) || sharePriceAtTx <= 0) {
      throw new EngineError(400, "\u064A\u0631\u062C\u0649 \u062A\u062D\u062F\u064A\u062F \u0633\u0639\u0631 \u0627\u0644\u0633\u0647\u0645 \u0648\u0642\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u0628\u0634\u0643\u0644 \u0635\u062D\u064A\u062D");
    }
    const computedShares = Number((amount / sharePriceAtTx).toFixed(4));
    if (txType === "capital_withdrawal") {
      const currentShares = db.partnerTransactions.filter((t) => t.partnerId === partner.id).reduce((s, t) => s + t.sharesDelta, 0);
      if (computedShares > currentShares + 1e-3) {
        throw new EngineError(400, "\u0639\u062F\u062F \u0627\u0644\u0623\u0633\u0647\u0645 \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u0633\u062D\u0628\u0647\u0627 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0631\u0635\u064A\u062F \u0623\u0633\u0647\u0645 \u0627\u0644\u0634\u0631\u064A\u0643 \u0627\u0644\u062D\u0627\u0644\u064A");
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
  let treasuryTxId;
  let safeName = "";
  let safeId;
  if (payload.postToSafe && payload.safeId) {
    const safe = db.safes.find((s) => s.id === payload.safeId);
    if (!safe) throw new EngineError(404, "\u0627\u0644\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629");
    safeId = safe.id;
    safeName = safe.name;
    const maxMove = db.treasuryTransactions.reduce((m, t) => Math.max(m, t.movementNumber), 0);
    const isDeposit = txType === "capital_deposit";
    const category = isDeposit ? "\u0625\u064A\u062F\u0627\u0639 \u0631\u0623\u0633 \u0645\u0627\u0644 \u0634\u0631\u064A\u0643" : txType === "capital_withdrawal" ? "\u062A\u062E\u0627\u0631\u062C \u0634\u0631\u064A\u0643" : "\u062A\u0648\u0632\u064A\u0639 \u0623\u0631\u0628\u0627\u062D / \u0645\u0633\u062D\u0648\u0628\u0627\u062A \u0634\u0631\u064A\u0643";
    const treasuryTx = {
      id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      movementNumber: maxMove + 1,
      type: isDeposit ? "receipt" : "payment",
      amount: Number(amount.toFixed(2)),
      accountId: null,
      accountName: partner.name,
      category,
      notes: String(payload.notes || "").trim() || `${category} - ${partner.name}`,
      safeId: safe.id,
      safeName: safe.name,
      reference: `PRT-${txNum}`,
      date,
      time: (/* @__PURE__ */ new Date()).toLocaleTimeString("ar-EG"),
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      username: String(payload.username || "\u0645\u062F\u064A\u0631 \u0627\u0644\u0646\u0638\u0627\u0645")
    };
    applyTreasuryEffects(db, treasuryTx, false);
    db.treasuryTransactions.push(treasuryTx);
    treasuryTxId = treasuryTx.id;
  }
  const hasPriorDeposit = db.partnerTransactions.some(
    (t) => t.partnerId === partner.id && t.type === "capital_deposit"
  );
  if (!hasPriorDeposit && txType === "capital_deposit" && date) {
    partner.joinDate = date;
  }
  if (txType === "capital_deposit") {
    partner.isActive = true;
    if (partner.exitDate && date >= partner.exitDate) {
      partner.exitDate = void 0;
    }
  } else if (txType === "capital_withdrawal") {
    const sharesAfter = db.partnerTransactions.filter((t) => t.partnerId === partner.id).reduce((s, t) => s + t.sharesDelta, 0) + sharesDelta;
    if (sharesAfter <= 1e-4) {
      partner.isActive = false;
      partner.exitDate = date;
    }
  }
  const savedTx = {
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
    notes: String(payload.notes || "").trim(),
    username: String(payload.username || "\u0645\u062F\u064A\u0631 \u0627\u0644\u0646\u0638\u0627\u0645"),
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.partnerTransactions.push(savedTx);
  return { db, savedTx };
}
function engineDeletePartnerTransaction(db, id) {
  db.partnerTransactions = db.partnerTransactions || [];
  const idx = db.partnerTransactions.findIndex((t) => t.id === id);
  if (idx < 0) throw new EngineError(404, "\u0627\u0644\u062D\u0631\u0643\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629");
  const target = db.partnerTransactions[idx];
  if (target.treasuryTxId) {
    const trIdx = db.treasuryTransactions.findIndex((t) => t.id === target.treasuryTxId);
    if (trIdx >= 0) {
      applyTreasuryEffects(db, db.treasuryTransactions[trIdx], true);
      db.treasuryTransactions.splice(trIdx, 1);
    }
  }
  db.partnerTransactions.splice(idx, 1);
  if (target.type === "capital_withdrawal") {
    const partnerObj = (db.partners || []).find((p) => p.id === target.partnerId);
    if (partnerObj) {
      const remainingShares = db.partnerTransactions.filter((t) => t.partnerId === target.partnerId).reduce((s, t) => s + t.sharesDelta, 0);
      if (remainingShares > 1e-4 && partnerObj.exitDate === target.date) {
        partnerObj.isActive = true;
        partnerObj.exitDate = void 0;
      }
    }
  }
  return db;
}
function engineSavePartnerDistributionBatch(db, payload) {
  db.partners = db.partners || [];
  db.partnerTransactions = db.partnerTransactions || [];
  const date = String(payload.date || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10));
  const batchTitle = String(payload.batchTitle || "").trim() || `\u062A\u0648\u0632\u064A\u0639 \u0623\u0631\u0628\u0627\u062D ${date}`;
  const validItems = (payload.items || []).filter((it) => Number(it.amount) > 0);
  if (validItems.length === 0) {
    throw new EngineError(400, "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0645\u0628\u0644\u063A \u062A\u0648\u0632\u064A\u0639 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631 \u0644\u0634\u0631\u064A\u0643 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644");
  }
  let safe = null;
  if (payload.postToSafe && payload.safeId) {
    safe = db.safes.find((s) => s.id === payload.safeId) || null;
    if (!safe) throw new EngineError(404, "\u0627\u0644\u062E\u0632\u064A\u0646\u0629 \u0627\u0644\u0645\u062E\u062A\u0627\u0631\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629");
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
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const createdTxs = [];
  for (const entry of validItems) {
    const partner = db.partners.find((p) => p.id === entry.partnerId);
    if (!partner) throw new EngineError(404, `\u0627\u0644\u0634\u0631\u064A\u0643 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F (${entry.partnerId})`);
    const amount = Number(Number(entry.amount).toFixed(2));
    nextTxNum += 1;
    let treasuryTxId;
    if (safe) {
      nextMoveNum += 1;
      const treasuryTx = {
        id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        movementNumber: nextMoveNum,
        type: "payment",
        amount,
        accountId: null,
        accountName: partner.name,
        category: "\u062A\u0648\u0632\u064A\u0639 \u0623\u0631\u0628\u0627\u062D / \u0645\u0633\u062D\u0648\u0628\u0627\u062A \u0634\u0631\u064A\u0643",
        notes: String(payload.notes || "").trim() || `${batchTitle} - ${partner.name}`,
        safeId: safe.id,
        safeName: safe.name,
        reference: `PRT-${nextTxNum}`,
        date,
        time: (/* @__PURE__ */ new Date()).toLocaleTimeString("ar-EG"),
        createdAt: nowIso,
        username: String(payload.username || "\u0645\u062F\u064A\u0631 \u0627\u0644\u0646\u0638\u0627\u0645")
      };
      applyTreasuryEffects(db, treasuryTx, false);
      db.treasuryTransactions.push(treasuryTx);
      treasuryTxId = treasuryTx.id;
    }
    const ptx = {
      id: `ptx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      transactionNumber: nextTxNum,
      partnerId: partner.id,
      partnerName: partner.name,
      type: "profit_withdrawal",
      date,
      amount,
      equityBeforeTx: 0,
      totalSharesBeforeTx: 0,
      sharePriceAtTx: 0,
      sharesDelta: 0,
      safeId: safe ? safe.id : void 0,
      safeName: safe ? safe.name : "",
      treasuryTxId,
      batchId,
      batchTitle,
      expectedSharePercent: entry.expectedSharePercent !== void 0 ? Number(Number(entry.expectedSharePercent).toFixed(2)) : void 0,
      expectedAmount: entry.expectedAmount !== void 0 ? Number(Number(entry.expectedAmount).toFixed(2)) : void 0,
      notes: String(payload.notes || "").trim() || batchTitle,
      username: String(payload.username || "\u0645\u062F\u064A\u0631 \u0627\u0644\u0646\u0638\u0627\u0645"),
      createdAt: nowIso
    };
    db.partnerTransactions.push(ptx);
    createdTxs.push(ptx);
  }
  return { db, batchId, createdTxs };
}
function engineDeletePartnerDistributionBatch(db, batchId) {
  db.partnerTransactions = db.partnerTransactions || [];
  const targets = db.partnerTransactions.filter((t) => t.batchId === batchId);
  if (targets.length === 0) throw new EngineError(404, "\u062F\u0641\u0639\u0629 \u0627\u0644\u062A\u0648\u0632\u064A\u0639 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629");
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
function engineRestoreBackup(payload, preserveLicenseFrom) {
  if (!payload || !payload.settings || !Array.isArray(payload.items)) {
    throw new EngineError(400, "\u0645\u0644\u0641 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D");
  }
  const normalized = normalizeDb(payload);
  if (preserveLicenseFrom?.settings?.appLicense) {
    normalized.settings.appLicense = structuredClone(preserveLicenseFrom.settings.appLicense);
  }
  return normalized;
}
function engineResetDemo(preserveLicenseFrom) {
  const fresh = normalizeDb(createSeedDatabase());
  if (preserveLicenseFrom?.settings?.appLicense) {
    fresh.settings.appLicense = structuredClone(preserveLicenseFrom.settings.appLicense);
  }
  return fresh;
}

// src/server/hostIdentity.ts
import os from "os";
import crypto from "crypto";
function getServerHostInfo() {
  const hostname = os.hostname() || "unknown-host";
  const platform = os.platform();
  const arch = os.arch();
  const nets = os.networkInterfaces();
  const macs = [];
  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const info of entries) {
      if (!info.internal && info.mac && info.mac !== "00:00:00:00:00:00") {
        macs.push(info.mac.toLowerCase());
      }
    }
  }
  const uniqueMacs = Array.from(new Set(macs)).sort();
  const rawSignature = [
    process.env.SAHL_HOST_ID || "",
    hostname,
    platform,
    arch,
    uniqueMacs.join(",")
  ].join("|");
  const hostHash = sha256Hex(`SAHL_HOST_BIND_V1::${rawSignature}`);
  const platformName = platform === "win32" ? "Windows" : platform === "darwin" ? "macOS" : platform === "linux" ? "Linux" : platform;
  const hostLabel = `${hostname} (${platformName} ${arch})`;
  return { hostHash, hostLabel };
}
var RUNTIME_SIGNING_SECRET = process.env.SAHL_LICENSE_SIGNING_SECRET || crypto.randomBytes(32).toString("hex");
function signDeviceReceipt(deviceId, hostHash) {
  const payload = `${deviceId}::${hostHash}::SAHL_VERIFIED_DEVICE`;
  return crypto.createHmac("sha256", RUNTIME_SIGNING_SECRET).update(payload).digest("hex");
}

// src/server/desktopPackager.ts
import fs from "fs";
import os2 from "os";
import path from "path";
import { execFileSync, execSync } from "child_process";
import JSZip from "jszip";

// src/utils/appBranding.ts
function resolveAppBranding(settings) {
  const rawName = settings?.appName?.trim() || "";
  const rawShort = settings?.appShortName?.trim() || "";
  const logoLabel = rawShort || rawName || "\u0645\u062D\u0644\u0649";
  const appShortName = rawShort || rawName || "\u0645\u062D\u0644\u0649";
  const appName = rawName || rawShort || "\u0645\u062D\u0644\u0649 \u0644\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0623\u0639\u0645\u0627\u0644";
  const appSubtitle = settings?.appSubtitle?.trim() || "\u0628\u0631\u0646\u0627\u0645\u062C \u0645\u062A\u0643\u0627\u0645\u0644 \u0644\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u062E\u0627\u0632\u0646 \u0648\u0627\u0644\u0645\u062D\u0644\u0627\u062A \u0648\u0627\u0644\u0645\u0628\u064A\u0639\u0627\u062A \u0648\u0627\u0644\u062D\u0633\u0627\u0628\u0627\u062A";
  const logoColorKey = settings?.appLogoBgColor || "emerald";
  return {
    appName,
    appShortName,
    logoLabel,
    appSubtitle,
    logoColorKey
  };
}
var APP_LOGO_HEX_MAP = {
  emerald: "#0E8F4B",
  blue: "#0284C7",
  slate: "#1E293B",
  rose: "#BE123C",
  amber: "#D97706",
  purple: "#7C3AED",
  teal: "#0D9488",
  orange: "#EA580C"
};
function sanitizeInstallerFileBase(name) {
  const cleaned = String(name || "\u0645\u062D\u0644\u0649").replace(/[<>:"/\\|?*]/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || "\u0645\u062D\u0644\u0649";
}
function getInstallerFilenames(settings) {
  const branding = resolveAppBranding(settings);
  const base = sanitizeInstallerFileBase(branding.appShortName || branding.appName);
  const asciiSafe = base.replace(/[^\x20-\x7E]/g, "").trim().replace(/\s+/g, "-");
  const asciiBase = asciiSafe || "Sahl";
  return {
    base,
    asciiBase,
    exeFilename: `${base}-Setup.exe`,
    asciiExeFilename: `${asciiBase}-Setup.exe`,
    zipFilename: `${base}-Desktop-Windows-Installer.zip`,
    asciiZipFilename: `${asciiBase}-Desktop-Windows-Installer.zip`
  };
}
function escapeXml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function getPresetIconMarkup(iconPreset, colorHex) {
  switch (iconPreset) {
    case "store":
      return `<g transform="translate(68 38) scale(5)" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/>
        <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
        <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/>
        <path d="M2 7h20"/>
        <path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>
      </g>`;
    case "warehouse":
      return `<g transform="translate(68 38) scale(5)" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/>
        <path d="M6 18h12"/>
        <path d="M6 14h12"/>
        <rect width="12" height="12" x="6" y="10"/>
      </g>`;
    case "shopping":
      return `<g transform="translate(68 38) scale(5)" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/>
        <path d="M3 6h18"/>
        <path d="M16 10a4 4 0 0 1-8 0"/>
      </g>`;
    case "briefcase":
      return `<g transform="translate(68 38) scale(5)" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
        <rect width="20" height="14" x="2" y="6" rx="2"/>
      </g>`;
    case "gem":
      return `<g transform="translate(68 38) scale(5)" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M6 3h12l4 6-10 13L2 9Z"/>
        <path d="M11 3 8 9l4 13 4-13-3-6"/>
        <path d="M2 9h20"/>
      </g>`;
    case "calculator":
      return `<g transform="translate(68 38) scale(5)" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <rect width="16" height="20" x="4" y="2" rx="2"/>
        <line x1="8" x2="16" y1="6" y2="6"/>
        <line x1="16" x2="16" y1="14" y2="18"/>
        <path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/>
        <path d="M12 14h.01"/><path d="M8 14h.01"/>
        <path d="M12 18h.01"/><path d="M8 18h.01"/>
      </g>`;
    case "rocket":
      return `<g transform="translate(68 38) scale(5)" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">
        <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/>
        <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/>
        <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/>
        <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>
      </g>`;
    case "default":
    default:
      return `<g transform="translate(46 28) scale(2.55)">
        <path d="M12 6H20L24 38L52 33" stroke="white" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <circle cx="24" cy="43" r="5" fill="white"/>
        <circle cx="24" cy="43" r="2" fill="${colorHex}"/>
        <g transform="rotate(-8 34 24)">
          <rect x="26" y="13" width="11" height="11" rx="1" fill="white"/>
          <path d="M29 18.5H34M31.5 16V21" stroke="${colorHex}" stroke-width="1.8" stroke-linecap="round"/>
          <rect x="38" y="13" width="11" height="11" rx="1" fill="white"/>
          <path d="M41 18.5H46" stroke="${colorHex}" stroke-width="1.8" stroke-linecap="round"/>
          <rect x="26" y="25" width="11" height="11" rx="1" fill="white"/>
          <path d="M29 30.5H34" stroke="${colorHex}" stroke-width="1.8" stroke-linecap="round"/>
          <circle cx="31.5" cy="27.8" r="0.9" fill="${colorHex}"/>
          <circle cx="31.5" cy="33.2" r="0.9" fill="${colorHex}"/>
          <rect x="38" y="25" width="11" height="11" rx="1" fill="white"/>
          <path d="M41.3 28.3L45.7 32.7M45.7 28.3L41.3 32.7" stroke="${colorHex}" stroke-width="1.8" stroke-linecap="round"/>
        </g>
      </g>`;
  }
}
function buildPresetLogoSvg(settings, options) {
  const branding = resolveAppBranding(settings);
  const colorHex = APP_LOGO_HEX_MAP[branding.logoColorKey] || APP_LOGO_HEX_MAP.emerald;
  const iconPreset = settings?.appLogoIcon || "default";
  const showLabel = options?.includeText !== false && settings?.showLogoLabel !== false;
  const labelText = escapeXml(branding.logoLabel.slice(0, 14));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <rect x="8" y="8" width="240" height="240" rx="44" fill="${colorHex}"/>
  <path d="M8 170 H248 V204 A44 44 0 0 1 204 248 H52 A44 44 0 0 1 8 204 Z" fill="rgba(0,0,0,0.12)"/>
  ${getPresetIconMarkup(iconPreset, colorHex)}
  ${showLabel && labelText ? `<text x="128" y="218" text-anchor="middle" fill="white" font-family="Cairo, Tahoma, Arial, sans-serif" font-size="34" font-weight="700">${labelText}</text>` : ""}
</svg>`;
}

// src/server/desktopPackager.ts
var UTF8_BOM = "\uFEFF";
var NSIS_INSTALL_ICON = "/usr/share/nsis/Contrib/Graphics/Icons/modern-install-colorful.ico";
var NSIS_UNINSTALL_ICON = "/usr/share/nsis/Contrib/Graphics/Icons/modern-uninstall-colorful.ico";
function withBomCrlf(content) {
  const normalized = content.replace(/\r?\n/g, "\r\n");
  return Buffer.from(UTF8_BOM + normalized, "utf8");
}
function toCrlfAscii(content) {
  return Buffer.from(content.replace(/\r?\n/g, "\r\n"), "utf8");
}
function buildIcoFromPng(pngBuffer) {
  let width = 192;
  let height = 192;
  if (pngBuffer.length > 24 && pngBuffer[0] === 137 && pngBuffer[1] === 80 && pngBuffer[2] === 78 && pngBuffer[3] === 71) {
    const w = pngBuffer.readUInt32BE(16);
    const h = pngBuffer.readUInt32BE(20);
    if (w > 0 && w <= 256) width = w === 256 ? 0 : w;
    if (h > 0 && h <= 256) height = h === 256 ? 0 : h;
  }
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  const entry = Buffer.alloc(16);
  entry.writeUInt8(width & 255, 0);
  entry.writeUInt8(height & 255, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(pngBuffer.length, 8);
  entry.writeUInt32LE(22, 12);
  return Buffer.concat([header, entry, pngBuffer]);
}
function decodeDataUrlImage(dataUrl) {
  const match = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const rawType = match[1].toLowerCase();
  const ext = rawType.includes("svg") ? "svg" : rawType === "jpeg" ? "jpg" : rawType.replace(/[^a-z0-9]/g, "") || "png";
  try {
    return { ext, buffer: Buffer.from(match[2], "base64") };
  } catch {
    return null;
  }
}
function resolveLogoAssets(db, rootDir, logoPngBase64) {
  let sourceExt = "png";
  let sourceBuffer = null;
  if (logoPngBase64 && typeof logoPngBase64 === "string") {
    const cleaned = logoPngBase64.replace(/^data:image\/png;base64,/, "").trim();
    if (cleaned) {
      try {
        const buf = Buffer.from(cleaned, "base64");
        if (buf.length > 64) {
          sourceExt = "png";
          sourceBuffer = buf;
        }
      } catch {
      }
    }
  }
  if (!sourceBuffer && db.settings?.appLogoImage) {
    const decoded = decodeDataUrlImage(db.settings.appLogoImage);
    if (decoded && decoded.buffer.length > 32) {
      sourceExt = decoded.ext;
      sourceBuffer = decoded.buffer;
    }
  }
  if (!sourceBuffer) {
    const s = db.settings;
    const hasCustomBranding = Boolean(
      s?.appName?.trim() || s?.appShortName?.trim() || s?.appLogoIcon && s.appLogoIcon !== "default" || s?.appLogoBgColor && s.appLogoBgColor !== "emerald"
    );
    if (hasCustomBranding) {
      sourceExt = "svg";
      sourceBuffer = Buffer.from(buildPresetLogoSvg(s), "utf8");
    }
  }
  if (!sourceBuffer) {
    const candidates = [
      path.join(rootDir, "public", "pwa-192x192.png"),
      path.join(rootDir, "dist", "pwa-192x192.png"),
      path.join(rootDir, "public", "apple-touch-icon.png")
    ];
    for (const file of candidates) {
      if (fs.existsSync(file)) {
        sourceExt = "png";
        sourceBuffer = fs.readFileSync(file);
        break;
      }
    }
  }
  if (!sourceBuffer) {
    return { pngBuffer: null, icoBuffer: null };
  }
  const iconTmp = fs.mkdtempSync(path.join(os2.tmpdir(), "sahl-ico-"));
  try {
    const inputPath = path.join(iconTmp, `input.${sourceExt}`);
    const normalizedPngPath = path.join(iconTmp, "normalized.png");
    const outIcoPath = path.join(iconTmp, "app.ico");
    fs.writeFileSync(inputPath, sourceBuffer);
    try {
      execFileSync(
        "convert",
        [
          inputPath,
          "-background",
          "none",
          "-resize",
          "256x256",
          "-gravity",
          "center",
          "-extent",
          "256x256",
          normalizedPngPath
        ],
        { stdio: "pipe" }
      );
      execFileSync(
        "convert",
        [
          normalizedPngPath,
          "-background",
          "none",
          "-define",
          "icon:auto-resize=256,48,32,16",
          outIcoPath
        ],
        { stdio: "pipe" }
      );
      const pngBuffer = fs.existsSync(normalizedPngPath) ? fs.readFileSync(normalizedPngPath) : sourceExt === "png" ? sourceBuffer : null;
      const icoBuffer = fs.existsSync(outIcoPath) ? fs.readFileSync(outIcoPath) : pngBuffer ? buildIcoFromPng(pngBuffer) : null;
      return { pngBuffer, icoBuffer };
    } catch {
      const pngFallback = sourceExt === "png" ? sourceBuffer : null;
      return {
        pngBuffer: pngFallback,
        icoBuffer: pngFallback ? buildIcoFromPng(pngFallback) : null
      };
    }
  } finally {
    fs.rmSync(iconTmp, { recursive: true, force: true });
  }
}
function buildBrandedHtmlAndManifest(indexHtmlRaw, manifestRaw, settings) {
  const branding = resolveAppBranding(settings);
  const themeHex = APP_LOGO_HEX_MAP[branding.logoColorKey] || APP_LOGO_HEX_MAP.emerald;
  let indexHtml = indexHtmlRaw;
  if (indexHtml) {
    const safeTitle = `${branding.appName} \u2014 \u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u062E\u0627\u0632\u0646 \u0648\u0627\u0644\u0645\u062D\u0644\u0627\u062A`;
    indexHtml = indexHtml.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`).replace(
      /(<meta[^>]+name=["']apple-mobile-web-app-title["'][^>]+content=["'])[^"']*(["'][^>]*>)/i,
      `$1${branding.appShortName}$2`
    ).replace(
      /(<meta[^>]+name=["']theme-color["'][^>]+content=["'])[^"']*(["'][^>]*>)/i,
      `$1${themeHex}$2`
    );
  }
  let manifest = manifestRaw;
  if (manifest) {
    try {
      const parsed = JSON.parse(manifest);
      parsed.name = branding.appName;
      parsed.short_name = branding.appShortName;
      parsed.description = branding.appSubtitle;
      parsed.theme_color = themeHex;
      manifest = JSON.stringify(parsed);
    } catch {
    }
  }
  return { indexHtml, manifest };
}
function patchDistBranding(distTargetDir, settings, pngBuffer) {
  if (pngBuffer) {
    for (const iconName of ["pwa-192x192.png", "pwa-512x512.png", "apple-touch-icon.png"]) {
      const p = path.join(distTargetDir, iconName);
      if (fs.existsSync(p) || iconName === "pwa-192x192.png") {
        fs.writeFileSync(p, pngBuffer);
      }
    }
  }
  const indexPath = path.join(distTargetDir, "index.html");
  const manifestPath = path.join(distTargetDir, "manifest.webmanifest");
  const { indexHtml, manifest } = buildBrandedHtmlAndManifest(
    fs.existsSync(indexPath) ? fs.readFileSync(indexPath, "utf8") : null,
    fs.existsSync(manifestPath) ? fs.readFileSync(manifestPath, "utf8") : null,
    settings
  );
  if (indexHtml) fs.writeFileSync(indexPath, indexHtml, "utf8");
  if (manifest) fs.writeFileSync(manifestPath, manifest, "utf8");
}
var cachedMakensisAvailable = null;
function hasNsisCompiler() {
  if (cachedMakensisAvailable !== null) return cachedMakensisAvailable;
  try {
    execFileSync("makensis", ["-VERSION"], { stdio: "ignore" });
    cachedMakensisAvailable = true;
  } catch {
    cachedMakensisAvailable = false;
  }
  return cachedMakensisAvailable;
}
function getMaxMtimeMs(targetPath) {
  if (!fs.existsSync(targetPath)) return 0;
  let stat;
  try {
    stat = fs.statSync(targetPath);
  } catch {
    return 0;
  }
  if (!stat.isDirectory()) {
    return stat.mtimeMs;
  }
  let maxMtime = stat.mtimeMs;
  let entries;
  try {
    entries = fs.readdirSync(targetPath, { withFileTypes: true });
  } catch {
    return maxMtime;
  }
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === "aistudio") continue;
    const childMtime = getMaxMtimeMs(path.join(targetPath, entry.name));
    if (childMtime > maxMtime) maxMtime = childMtime;
  }
  return maxMtime;
}
function getLatestSourceMtimeMs(rootDir) {
  const watchedPaths = [
    path.join(rootDir, "src"),
    path.join(rootDir, "public"),
    path.join(rootDir, "electron"),
    path.join(rootDir, "electron-builder.yml"),
    path.join(rootDir, "index.html"),
    path.join(rootDir, "vite.config.ts"),
    path.join(rootDir, "package.json"),
    path.join(rootDir, "tsconfig.json")
  ];
  let maxMtime = 0;
  for (const p of watchedPaths) {
    const m = getMaxMtimeMs(p);
    if (m > maxMtime) maxMtime = m;
  }
  return maxMtime;
}
function getDesktopArtifactsStatus(rootDir = process.cwd()) {
  const distIndex = path.join(rootDir, "dist", "index.html");
  const serverBundle = path.join(rootDir, "dist-desktop", "sahl-server.cjs");
  const distExists = fs.existsSync(distIndex);
  const serverExists = fs.existsSync(serverBundle);
  const hasSourceForBuild = fs.existsSync(path.join(rootDir, "src", "server", "desktopServer.ts")) && fs.existsSync(path.join(rootDir, "vite.config.ts"));
  let isStale = false;
  if (hasSourceForBuild) {
    if (!distExists || !serverExists) {
      isStale = true;
    } else {
      const oldestArtifactMtime = Math.min(
        fs.statSync(distIndex).mtimeMs,
        fs.statSync(serverBundle).mtimeMs
      );
      const latestSourceMtime = getLatestSourceMtimeMs(rootDir);
      isStale = latestSourceMtime > oldestArtifactMtime;
    }
  }
  return {
    distReady: distExists && !isStale,
    serverBundleReady: serverExists && !isStale,
    isStale,
    canBuildOnDemand: hasSourceForBuild,
    exeInstallerAvailable: hasNsisCompiler(),
    ready: distExists && serverExists || hasSourceForBuild
  };
}
var activeBuildPromise = null;
async function ensureDesktopBundleBuilt(rootDir = process.cwd()) {
  const status = getDesktopArtifactsStatus(rootDir);
  if (status.distReady && status.serverBundleReady) {
    return;
  }
  if (!status.canBuildOnDemand) {
    const distExists = fs.existsSync(path.join(rootDir, "dist", "index.html"));
    const serverExists = fs.existsSync(path.join(rootDir, "dist-desktop", "sahl-server.cjs"));
    if (distExists && serverExists) {
      return;
    }
    throw new Error("\u0645\u0644\u0641\u0627\u062A \u062D\u0632\u0645\u0629 \u0633\u0637\u062D \u0627\u0644\u0645\u0643\u062A\u0628 \u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631\u0629 \u0641\u064A \u0628\u064A\u0626\u0629 \u0627\u0644\u0627\u0633\u062A\u0636\u0627\u0641\u0629 \u0627\u0644\u062D\u0627\u0644\u064A\u0629.");
  }
  if (!activeBuildPromise) {
    activeBuildPromise = Promise.resolve().then(() => {
      execSync("npm run build:desktop", {
        cwd: rootDir,
        stdio: "pipe",
        env: { ...process.env, NODE_ENV: "production" }
      });
    }).finally(() => {
      activeBuildPromise = null;
    });
  }
  await activeBuildPromise;
}
function addDirectoryToZip(zip, diskDir, zipPrefix, skipRelativePrefixes = []) {
  if (!fs.existsSync(diskDir)) return;
  const entries = fs.readdirSync(diskDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(diskDir, entry.name);
    const relZipPath = zipPrefix ? `${zipPrefix}/${entry.name}` : entry.name;
    const normalizedRel = relZipPath.replace(/\\/g, "/");
    if (skipRelativePrefixes.some((prefix) => normalizedRel.startsWith(prefix))) {
      continue;
    }
    if (entry.isDirectory()) {
      addDirectoryToZip(zip, fullPath, normalizedRel, skipRelativePrefixes);
    } else if (entry.isFile()) {
      zip.file(normalizedRel, fs.readFileSync(fullPath));
    }
  }
}
function copyDirectoryFiltered(srcDir, destDir, skipSubpaths = []) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    const normalizedSrc = srcPath.replace(/\\/g, "/");
    if (skipSubpaths.some((skip) => normalizedSrc.endsWith(skip) || normalizedSrc.includes(`/${skip}/`))) {
      continue;
    }
    if (entry.isDirectory()) {
      copyDirectoryFiltered(srcPath, destPath, skipSubpaths);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}
function sanitizeShortcutName(name) {
  const cleaned = String(name || "\u0645\u062D\u0644\u0649 \u0644\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0623\u0639\u0645\u0627\u0644").replace(/[<>:"/\\|?*]/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || "\u0645\u062D\u0644\u0649 \u0644\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0623\u0639\u0645\u0627\u0644";
}
function createInstallBat() {
  return `@echo off
setlocal
title Sahl ERP Desktop Installer
cd /d "%~dp0"
echo Starting Sahl Desktop Installer...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0_installer\\install.ps1"
if errorlevel 1 (
  echo.
  echo Installation encountered an error. Press any key to close.
  pause >nul
)
endlocal
`;
}
function createUninstallBat() {
  return `@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall.ps1"
endlocal
`;
}
function createBuildExeBat() {
  return `@echo off
setlocal
title Build Sahl Setup EXE (Electron)
cd /d "%~dp0app"
echo Installing Electron builder dependencies...
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo Failed to install dependencies. Make sure Node.js and internet are available.
  pause
  exit /b 1
)
call npm run build:exe
if errorlevel 1 (
  echo Failed to build EXE.
  pause
  exit /b 1
)
echo.
echo Done! Check the "release" folder inside %~dp0app\\release
explorer "%~dp0app\\release"
pause
endlocal
`;
}
function createLaunchVbs() {
  return `Option Explicit
Dim fso, baseDir, shell, psCmd
Set fso = CreateObject("Scripting.FileSystemObject")
baseDir = fso.GetParentFolderName(WScript.ScriptFullName)
Set shell = CreateObject("WScript.Shell")
psCmd = "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & baseDir & "\\launch.ps1"""
shell.Run psCmd, 0, False
`;
}
function createLaunchPs1(appDisplayName) {
  const safeTitle = sanitizeShortcutName(appDisplayName).replace(/"/g, "");
  return `$ErrorActionPreference = "Stop"
$BaseDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$AppDir = Join-Path $BaseDir "app"
$DataDir = Join-Path $BaseDir "data"
$RuntimeNode = Join-Path $BaseDir "runtime\\node.exe"
$PortFile = Join-Path $DataDir "runtime-url.txt"
$PidFile = Join-Path $DataDir "server.pid"

New-Item -ItemType Directory -Force -Path $DataDir | Out-Null

function Test-ServerAlive([string]$Url) {
  if ([string]::IsNullOrWhiteSpace($Url)) { return $false }
  try {
    $resp = Invoke-RestMethod -Uri "$Url/api/health" -TimeoutSec 2 -ErrorAction Stop
    return ($resp.ok -eq $true)
  } catch {
    return $false
  }
}

$TargetUrl = ""
if (Test-Path $PortFile) {
  $ExistingUrl = (Get-Content -Path $PortFile -Raw -ErrorAction SilentlyContinue).Trim()
  if (Test-ServerAlive $ExistingUrl) {
    $TargetUrl = $ExistingUrl
  }
}

if ([string]::IsNullOrWhiteSpace($TargetUrl)) {
  if (Test-Path $PortFile) { Remove-Item -Force $PortFile -ErrorAction SilentlyContinue }

  $NodeExe = $null
  if (Test-Path $RuntimeNode) {
    $NodeExe = $RuntimeNode
  } else {
    $cmd = Get-Command node -ErrorAction SilentlyContinue
    if ($cmd) { $NodeExe = $cmd.Source }
  }

  if (-not $NodeExe) {
    Add-Type -AssemblyName PresentationFramework
    [System.Windows.MessageBox]::Show(
      "\u0644\u0645 \u064A\u062A\u0645 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u0628\u064A\u0626\u0629 \u062A\u0634\u063A\u064A\u0644 Node.js \u0627\u0644\u0645\u062D\u0644\u064A\u0629. \u064A\u0631\u062C\u0649 \u0625\u0639\u0627\u062F\u0629 \u062A\u0634\u063A\u064A\u0644 \u0645\u0644\u0641 \u0627\u0644\u062A\u062B\u0628\u064A\u062A \u0644\u0625\u0643\u0645\u0627\u0644 \u0627\u0644\u0625\u0639\u062F\u0627\u062F.",
      "${safeTitle}",
      "OK",
      "Error"
    ) | Out-Null
    exit 1
  }

  $env:SAHL_DATA_DIR = $DataDir
  $env:SAHL_DIST_DIR = (Join-Path $AppDir "dist")
  $env:SAHL_PORT_FILE = $PortFile
  $env:PORT = "43120"

  $ServerScript = Join-Path $AppDir "sahl-server.cjs"
  $proc = Start-Process -FilePath $NodeExe -ArgumentList """$ServerScript""" -WorkingDirectory $AppDir -WindowStyle Hidden -PassThru
  Set-Content -Path $PidFile -Value $proc.Id -Encoding ASCII

  for ($i = 0; $i < 50; $i++) {
    Start-Sleep -Milliseconds 150
    if (Test-Path $PortFile) {
      $Candidate = (Get-Content -Path $PortFile -Raw -ErrorAction SilentlyContinue).Trim()
      if (Test-ServerAlive $Candidate) {
        $TargetUrl = $Candidate
        break
      }
    }
  }
}

if ([string]::IsNullOrWhiteSpace($TargetUrl)) {
  Add-Type -AssemblyName PresentationFramework
  [System.Windows.MessageBox]::Show(
    "\u062A\u0639\u0630\u0631 \u0628\u062F\u0621 \u062E\u0627\u062F\u0645 \u0627\u0644\u0628\u0631\u0646\u0627\u0645\u062C \u0627\u0644\u0645\u062D\u0644\u064A. \u064A\u0631\u062C\u0649 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629.",
    "${safeTitle}",
    "OK",
    "Error"
  ) | Out-Null
  exit 1
}

$BrowserProfile = Join-Path $BaseDir "browser-profile"
New-Item -ItemType Directory -Force -Path $BrowserProfile | Out-Null

$BrowserCandidates = @(
  "$env:ProgramFiles(x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "$env:ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe",
  "$env:LOCALAPPDATA\\Microsoft\\Edge\\Application\\msedge.exe",
  "$env:ProgramFiles\\Google\\Chrome\\Application\\chrome.exe",
  "$env:ProgramFiles(x86)\\Google\\Chrome\\Application\\chrome.exe",
  "$env:LOCALAPPDATA\\Google\\Chrome\\Application\\chrome.exe"
)

$AppBrowser = $BrowserCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($AppBrowser) {
  $args = @(
    "--app=$TargetUrl",
    "--user-data-dir=""$BrowserProfile""",
    "--no-first-run",
    "--no-default-browser-check",
    "--class=SahlERP"
  )
  Start-Process -FilePath $AppBrowser -ArgumentList $args | Out-Null
} else {
  Start-Process $TargetUrl | Out-Null
}
`;
}
function createEnsureRuntimePs1() {
  return `$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$SetupDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$InstallDir = Split-Path -Parent $SetupDir
$RuntimeDir = Join-Path $InstallDir "runtime"
$RuntimeNode = Join-Path $RuntimeDir "node.exe"
$DataDir = Join-Path $InstallDir "data"
$PidFile = Join-Path $DataDir "server.pid"

if (Test-Path $PidFile) {
  $oldPid = (Get-Content -Path $PidFile -Raw -ErrorAction SilentlyContinue).Trim()
  if ($oldPid -match '^\\d+$') {
    Stop-Process -Id ([int]$oldPid) -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 300
  }
}

New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null
New-Item -ItemType Directory -Force -Path $DataDir | Out-Null

if ((Test-Path $RuntimeNode) -or (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Runtime ready."
  exit 0
}

Write-Host "Preparing portable local runtime..."
$Arch = if ([Environment]::Is64BitOperatingSystem) { "x64" } else { "x86" }
$NodeVer = "v22.14.0"
$NodeZipUrl = "https://nodejs.org/dist/$NodeVer/node-$NodeVer-win-$Arch.zip"
$TempZip = Join-Path $env:TEMP "sahl-node-runtime.zip"
$TempExtract = Join-Path $env:TEMP "sahl-node-extract"

try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  Invoke-WebRequest -Uri $NodeZipUrl -OutFile $TempZip -UseBasicParsing
  if (Test-Path $TempExtract) { Remove-Item -Recurse -Force $TempExtract }
  Expand-Archive -Path $TempZip -DestinationPath $TempExtract -Force
  $ExtractedNode = Get-ChildItem -Path $TempExtract -Filter "node.exe" -Recurse | Select-Object -First 1
  if ($ExtractedNode) {
    Copy-Item -Path $ExtractedNode.FullName -Destination $RuntimeNode -Force
  }
  Remove-Item -Force $TempZip -ErrorAction SilentlyContinue
  Remove-Item -Recurse -Force $TempExtract -ErrorAction SilentlyContinue
} catch {
  $Winget = Get-Command winget -ErrorAction SilentlyContinue
  if ($Winget) {
    & winget install -e --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
  }
}

if ((Test-Path $RuntimeNode) -or (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Runtime installed successfully."
  exit 0
}
exit 1
`;
}
function createStopServerPs1() {
  return `$ErrorActionPreference = "SilentlyContinue"
$SetupDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$InstallDir = Split-Path -Parent $SetupDir
$DataDir = Join-Path $InstallDir "data"
$PidFile = Join-Path $DataDir "server.pid"
$PortFile = Join-Path $DataDir "runtime-url.txt"

if (Test-Path $PidFile) {
  $oldPid = (Get-Content -Path $PidFile -Raw).Trim()
  if ($oldPid -match '^\\d+$') {
    Stop-Process -Id ([int]$oldPid) -Force -ErrorAction SilentlyContinue
  }
  Remove-Item -Force $PidFile -ErrorAction SilentlyContinue
}

try {
  $runningServers = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object {
    $_.CommandLine -and ($_.CommandLine -like "*sahl-server.cjs*" -or $_.CommandLine -like "*SahlERP*")
  }
  foreach ($proc in $runningServers) {
    Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
  }
  $runningBrowsers = Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" -ErrorAction SilentlyContinue | Where-Object {
    $_.CommandLine -and ($_.CommandLine -like "*SahlERP*browser-profile*" -or $_.CommandLine -like "*--class=SahlERP*")
  }
  foreach ($bproc in $runningBrowsers) {
    Stop-Process -Id $bproc.ProcessId -Force -ErrorAction SilentlyContinue
  }
} catch {
  # Ignore WMI/CIM errors on older systems
}

if (Test-Path $PortFile) {
  Remove-Item -Force $PortFile -ErrorAction SilentlyContinue
}
Start-Sleep -Milliseconds 400
`;
}
function createInstallPs1(appDisplayName) {
  const safeDisplayName = sanitizeShortcutName(appDisplayName);
  return `$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$AppName = "${safeDisplayName.replace(/"/g, "")}"
$AppVersion = "1.1.0"
$SourceRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$SourceAppDir = Join-Path $SourceRoot "app"
$InstallDir = Join-Path $env:LOCALAPPDATA "Programs\\SahlERP"
$TargetAppDir = Join-Path $InstallDir "app"
$TargetDataDir = Join-Path $InstallDir "data"
$TargetRuntimeDir = Join-Path $InstallDir "runtime"

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "   Desktop Installer - $AppName (v$AppVersion)" -ForegroundColor White
Write-Host "==========================================================" -ForegroundColor Green
Write-Host ""
Write-Host "[1/5] Preparing installation folder: $InstallDir" -ForegroundColor Yellow

$PidFile = Join-Path $TargetDataDir "server.pid"
$PortFile = Join-Path $TargetDataDir "runtime-url.txt"
if (Test-Path $PidFile) {
  $oldPid = (Get-Content -Path $PidFile -Raw -ErrorAction SilentlyContinue).Trim()
  if ($oldPid -match '^\\d+$') {
    Stop-Process -Id ([int]$oldPid) -Force -ErrorAction SilentlyContinue
  }
  Remove-Item -Force $PidFile -ErrorAction SilentlyContinue
}
try {
  $runningServers = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object {
    $_.CommandLine -and ($_.CommandLine -like "*sahl-server.cjs*" -or $_.CommandLine -like "*SahlERP*")
  }
  foreach ($proc in $runningServers) {
    Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
  }
  $runningBrowsers = Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" -ErrorAction SilentlyContinue | Where-Object {
    $_.CommandLine -and ($_.CommandLine -like "*SahlERP*browser-profile*" -or $_.CommandLine -like "*--class=SahlERP*")
  }
  foreach ($bproc in $runningBrowsers) {
    Stop-Process -Id $bproc.ProcessId -Force -ErrorAction SilentlyContinue
  }
} catch {
  # Ignore
}
if (Test-Path $PortFile) {
  Remove-Item -Force $PortFile -ErrorAction SilentlyContinue
}
Start-Sleep -Milliseconds 450

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
New-Item -ItemType Directory -Force -Path $TargetAppDir | Out-Null
New-Item -ItemType Directory -Force -Path $TargetDataDir | Out-Null
New-Item -ItemType Directory -Force -Path $TargetRuntimeDir | Out-Null

Write-Host "[2/5] Copying program files..." -ForegroundColor Yellow
if (Test-Path (Join-Path $TargetAppDir "dist")) {
  Remove-Item -Recurse -Force (Join-Path $TargetAppDir "dist")
}
foreach ($cacheSub in @("Default\\Service Worker", "Default\\Cache", "Default\\Code Cache")) {
  $cachePath = Join-Path (Join-Path $InstallDir "browser-profile") $cacheSub
  if (Test-Path $cachePath) {
    Remove-Item -Recurse -Force $cachePath -ErrorAction SilentlyContinue
  }
}
Copy-Item -Path (Join-Path $SourceAppDir "dist") -Destination (Join-Path $TargetAppDir "dist") -Recurse -Force
Copy-Item -Path (Join-Path $SourceAppDir "sahl-server.cjs") -Destination (Join-Path $TargetAppDir "sahl-server.cjs") -Force
Copy-Item -Path (Join-Path $SourceAppDir "sahl.ico") -Destination (Join-Path $TargetAppDir "sahl.ico") -Force
if (Test-Path (Join-Path $SourceAppDir "electron")) {
  Copy-Item -Path (Join-Path $SourceAppDir "electron") -Destination (Join-Path $TargetAppDir "electron") -Recurse -Force
}
if (Test-Path (Join-Path $SourceAppDir "package.json")) {
  Copy-Item -Path (Join-Path $SourceAppDir "package.json") -Destination (Join-Path $TargetAppDir "package.json") -Force
}
if (Test-Path (Join-Path $SourceAppDir "electron-builder.yml")) {
  Copy-Item -Path (Join-Path $SourceAppDir "electron-builder.yml") -Destination (Join-Path $TargetAppDir "electron-builder.yml") -Force
}

$SourceDb = Join-Path $SourceAppDir "data\\sahl-db.json"
$TargetDb = Join-Path $TargetDataDir "sahl-db.json"
if (Test-Path $SourceDb) {
  if (-not (Test-Path $TargetDb)) {
    Copy-Item -Path $SourceDb -Destination $TargetDb -Force
  } else {
    Copy-Item -Path $SourceDb -Destination (Join-Path $TargetDataDir "sahl-db.latest-seed.json") -Force
  }
}

Write-Host "[3/5] Checking local Node.js runtime..." -ForegroundColor Yellow
$RuntimeNode = Join-Path $TargetRuntimeDir "node.exe"
$SystemNode = Get-Command node -ErrorAction SilentlyContinue
if (-not (Test-Path $RuntimeNode) -and -not $SystemNode) {
  $Arch = if ([Environment]::Is64BitOperatingSystem) { "x64" } else { "x86" }
  $NodeVer = "v22.14.0"
  $NodeZipUrl = "https://nodejs.org/dist/$NodeVer/node-$NodeVer-win-$Arch.zip"
  $TempZip = Join-Path $env:TEMP "sahl-node-runtime.zip"
  $TempExtract = Join-Path $env:TEMP "sahl-node-extract"
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri $NodeZipUrl -OutFile $TempZip -UseBasicParsing
    if (Test-Path $TempExtract) { Remove-Item -Recurse -Force $TempExtract }
    Expand-Archive -Path $TempZip -DestinationPath $TempExtract -Force
    $ExtractedNode = Get-ChildItem -Path $TempExtract -Filter "node.exe" -Recurse | Select-Object -First 1
    if ($ExtractedNode) {
      Copy-Item -Path $ExtractedNode.FullName -Destination $RuntimeNode -Force
    }
    Remove-Item -Force $TempZip -ErrorAction SilentlyContinue
    Remove-Item -Recurse -Force $TempExtract -ErrorAction SilentlyContinue
  } catch {
    $Winget = Get-Command winget -ErrorAction SilentlyContinue
    if ($Winget) {
      & winget install -e --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
    }
    if (-not (Test-Path $RuntimeNode) -and -not (Get-Command node -ErrorAction SilentlyContinue)) {
      Write-Host "Could not auto-install Node.js. Please install Node.js LTS from https://nodejs.org and re-run." -ForegroundColor Red
      exit 1
    }
  }
}

Write-Host "[4/5] Installing launcher & Windows shortcuts..." -ForegroundColor Yellow
Copy-Item -Path (Join-Path $SourceRoot "_installer\\launch.ps1") -Destination (Join-Path $InstallDir "launch.ps1") -Force
Copy-Item -Path (Join-Path $SourceRoot "_installer\\Launch-Sahl.vbs") -Destination (Join-Path $InstallDir "Launch-Sahl.vbs") -Force
Copy-Item -Path (Join-Path $SourceRoot "_installer\\uninstall.ps1") -Destination (Join-Path $InstallDir "uninstall.ps1") -Force
Copy-Item -Path (Join-Path $SourceRoot "_installer\\Uninstall-Sahl.bat") -Destination (Join-Path $InstallDir "Uninstall-Sahl.bat") -Force

$WshShell = New-Object -ComObject WScript.Shell
$DesktopDir = [Environment]::GetFolderPath("Desktop")
$StartMenuBase = Join-Path ([Environment]::GetFolderPath("Programs")) $AppName
New-Item -ItemType Directory -Force -Path $StartMenuBase | Out-Null

$IconPath = Join-Path $TargetAppDir "sahl.ico"
$VbsPath = Join-Path $InstallDir "Launch-Sahl.vbs"
$UninstallBat = Join-Path $InstallDir "Uninstall-Sahl.bat"

$DesktopShortcut = $WshShell.CreateShortcut((Join-Path $DesktopDir "$AppName.lnk"))
$DesktopShortcut.TargetPath = "$env:SystemRoot\\System32\\wscript.exe"
$DesktopShortcut.Arguments = """$VbsPath"""
$DesktopShortcut.WorkingDirectory = $InstallDir
$DesktopShortcut.IconLocation = "$IconPath,0"
$DesktopShortcut.Description = $AppName
$DesktopShortcut.Save()

$StartShortcut = $WshShell.CreateShortcut((Join-Path $StartMenuBase "$AppName.lnk"))
$StartShortcut.TargetPath = "$env:SystemRoot\\System32\\wscript.exe"
$StartShortcut.Arguments = """$VbsPath"""
$StartShortcut.WorkingDirectory = $InstallDir
$StartShortcut.IconLocation = "$IconPath,0"
$StartShortcut.Description = $AppName
$StartShortcut.Save()

$UninstallShortcut = $WshShell.CreateShortcut((Join-Path $StartMenuBase "Uninstall $AppName.lnk"))
$UninstallShortcut.TargetPath = $UninstallBat
$UninstallShortcut.WorkingDirectory = $InstallDir
$UninstallShortcut.IconLocation = "$IconPath,0"
$UninstallShortcut.Save()

Write-Host "[5/5] Registering in Windows Installed Apps..." -ForegroundColor Yellow
$RegPath = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP"
New-Item -Path $RegPath -Force | Out-Null
Set-ItemProperty -Path $RegPath -Name "DisplayName" -Value $AppName
Set-ItemProperty -Path $RegPath -Name "DisplayVersion" -Value $AppVersion
Set-ItemProperty -Path $RegPath -Name "Publisher" -Value $AppName
Set-ItemProperty -Path $RegPath -Name "DisplayIcon" -Value $IconPath
Set-ItemProperty -Path $RegPath -Name "InstallLocation" -Value $InstallDir
Set-ItemProperty -Path $RegPath -Name "UninstallString" -Value """$UninstallBat"""
Set-ItemProperty -Path $RegPath -Name "NoModify" -Value 1 -Type DWord
Set-ItemProperty -Path $RegPath -Name "NoRepair" -Value 1 -Type DWord

Start-Process -FilePath "$env:SystemRoot\\System32\\wscript.exe" -ArgumentList """$VbsPath"""
Start-Sleep -Seconds 2
`;
}
function createUninstallPs1(appDisplayName) {
  const safeDisplayName = sanitizeShortcutName(appDisplayName);
  return `$ErrorActionPreference = "SilentlyContinue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$AppName = "${safeDisplayName.replace(/"/g, "")}"
$InstallDir = Join-Path $env:LOCALAPPDATA "Programs\\SahlERP"

Add-Type -AssemblyName PresentationFramework
$confirm = [System.Windows.MessageBox]::Show(
  "\u0647\u0644 \u062A\u0631\u064A\u062F \u0625\u0644\u063A\u0627\u0621 \u062A\u062B\u0628\u064A\u062A \u0628\u0631\u0646\u0627\u0645\u062C $AppName \u0645\u0646 \u0627\u0644\u0643\u0645\u0628\u064A\u0648\u062A\u0631\u061F" + [Environment]::NewLine + "(\u0645\u0644\u0627\u062D\u0638\u0629: \u064A\u0645\u0643\u0646\u0643 \u0639\u0645\u0644 \u0646\u0633\u062E\u0629 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0645\u0646 \u0628\u064A\u0627\u0646\u0627\u062A\u0643 \u0642\u0628\u0644 \u0627\u0644\u062D\u0630\u0641)",
  "\u0625\u0644\u063A\u0627\u0621 \u062A\u062B\u0628\u064A\u062A $AppName",
  "YesNo",
  "Question"
)
if ($confirm -ne "Yes") { exit 0 }

$PidFile = Join-Path $InstallDir "data\\server.pid"
if (Test-Path $PidFile) {
  $oldPid = (Get-Content -Path $PidFile -Raw).Trim()
  if ($oldPid -match '^\\d+$') {
    Stop-Process -Id ([int]$oldPid) -Force -ErrorAction SilentlyContinue
  }
}

$DesktopDir = [Environment]::GetFolderPath("Desktop")
Remove-Item -Force (Join-Path $DesktopDir "$AppName.lnk") -ErrorAction SilentlyContinue

$StartMenuBase = Join-Path ([Environment]::GetFolderPath("Programs")) $AppName
Remove-Item -Recurse -Force $StartMenuBase -ErrorAction SilentlyContinue

Remove-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" -Recurse -Force -ErrorAction SilentlyContinue

$Cmd = "timeout /t 2 /nobreak >nul & rmdir /s /q ""$InstallDir"""
Start-Process -FilePath "cmd.exe" -ArgumentList "/c $Cmd" -WindowStyle Hidden
`;
}
function createElectronPackageJson(appDisplayName) {
  const safeDisplayName = sanitizeShortcutName(appDisplayName);
  return JSON.stringify(
    {
      name: "sahl-erp-desktop",
      version: "1.1.0",
      private: true,
      description: safeDisplayName,
      main: "electron/main.cjs",
      scripts: {
        start: "electron .",
        "build:exe": "electron-builder --win nsis portable"
      },
      devDependencies: {
        electron: "^33.2.0",
        "electron-builder": "^25.1.8"
      }
    },
    null,
    2
  );
}
function createReadmeTxt(appDisplayName) {
  return `====================================================================
${appDisplayName} - \u0646\u0633\u062E\u0629 \u0633\u0637\u062D \u0627\u0644\u0645\u0643\u062A\u0628 \u0627\u0644\u0643\u0627\u0645\u0644\u0629 \u0644\u0644\u0643\u0645\u0628\u064A\u0648\u062A\u0631 (Windows)
====================================================================

\u0637\u0631\u064A\u0642\u0629 \u0627\u0644\u062A\u062B\u0628\u064A\u062A \u0639\u0644\u0649 \u062C\u0647\u0627\u0632\u0643 (\u062E\u0637\u0648\u0629 \u0648\u0627\u062D\u062F\u0629):
1. \u062A\u0623\u0643\u062F \u0645\u0646 \u0641\u0643 \u0636\u063A\u0637 \u0647\u0630\u0627 \u0627\u0644\u0645\u0644\u0641 \u0628\u0627\u0644\u0643\u0627\u0645\u0644 (Extract All) \u062F\u0627\u062E\u0644 \u0623\u064A \u0645\u062C\u0644\u062F.
2. \u0627\u0636\u063A\u0637 \u0645\u0631\u062A\u064A\u0646 \u0639\u0644\u0649 \u0627\u0644\u0645\u0644\u0641:
   Install-Sahl-Windows.bat
3. \u0633\u064A\u062A\u0648\u0644\u0649 \u0627\u0644\u0645\u0639\u0627\u0644\u062C \u062A\u062B\u0628\u064A\u062A \u0627\u0644\u0628\u0631\u0646\u0627\u0645\u062C \u062A\u0644\u0642\u0627\u0626\u064A\u0627\u064B \u0641\u064A \u062C\u0647\u0627\u0632\u0643\u060C \u0648\u0625\u0646\u0634\u0627\u0621 \u0623\u064A\u0642\u0648\u0646\u0629 \u0639\u0644\u0649 \u0633\u0637\u062D \u0627\u0644\u0645\u0643\u062A\u0628
   \u0648\u0642\u0627\u0626\u0645\u0629 \u0627\u0628\u062F\u0623\u060C \u0648\u0625\u0636\u0627\u0641\u062A\u0647 \u0641\u064A \u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0628\u0631\u0627\u0645\u062C \u0627\u0644\u0645\u062B\u0628\u062A\u0629 \u0641\u064A \u0648\u064A\u0646\u062F\u0648\u0632\u060C \u0648\u062A\u0634\u063A\u064A\u0644\u0647 \u0641\u064A \u0646\u0627\u0641\u0630\u0629 \u0645\u0633\u062A\u0642\u0644\u0629.
`;
}
function createNsisInstallerScript(opts) {
  const safeName = sanitizeShortcutName(opts.appDisplayName).replace(/"/g, "");
  const customIco = opts.appIcoPath && fs.existsSync(opts.appIcoPath) ? opts.appIcoPath : "";
  const installIcon = customIco || (fs.existsSync(NSIS_INSTALL_ICON) ? NSIS_INSTALL_ICON : "");
  const uninstallIcon = customIco || (fs.existsSync(NSIS_UNINSTALL_ICON) ? NSIS_UNINSTALL_ICON : installIcon);
  return `Unicode true
SetCompressor /SOLID zlib

!include "MUI2.nsh"
!include "LogicLib.nsh"

Name "${safeName}"
OutFile "${opts.outExePath}"
InstallDir "$LOCALAPPDATA\\Programs\\SahlERP"
InstallDirRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "InstallLocation"
RequestExecutionLevel user
ShowInstDetails show
ShowUninstDetails show

VIProductVersion "1.1.0.0"
VIAddVersionKey /LANG=1033 "ProductName" "${safeName}"
VIAddVersionKey /LANG=1033 "CompanyName" "${safeName}"
VIAddVersionKey /LANG=1033 "FileDescription" "${safeName} Setup"
VIAddVersionKey /LANG=1033 "FileVersion" "1.1.0.0"
VIAddVersionKey /LANG=1033 "ProductVersion" "1.1.0.0"

!define MUI_ABORTWARNING
${installIcon ? `!define MUI_ICON "${installIcon}"` : ""}
${uninstallIcon ? `!define MUI_UNICON "${uninstallIcon}"` : ""}
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION "LaunchSahlOnFinish"
!define MUI_FINISHPAGE_RUN_TEXT "\u062A\u0634\u063A\u064A\u0644 ${safeName} \u0627\u0644\u0622\u0646"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Arabic"

Function LaunchSahlOnFinish
  ExecShell "open" "$SYSDIR\\wscript.exe" '"$INSTDIR\\Launch-Sahl.vbs"'
FunctionEnd

Section "Install"
  SetOutPath "$INSTDIR"

  ; Stop previously running background instance if updating
  \${If} \${FileExists} "$INSTDIR\\_setup\\stop-server.ps1"
    nsExec::ExecToStack 'powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "$INSTDIR\\_setup\\stop-server.ps1"'
    Pop $0
    Pop $1
  \${EndIf}

  ; Install setup helper scripts and runtime checker
  SetOutPath "$INSTDIR\\_setup"
  File "${path.join(opts.stageDir, "_setup", "ensure-runtime.ps1")}"
  File "${path.join(opts.stageDir, "_setup", "stop-server.ps1")}"

  DetailPrint "\u062C\u0627\u0631\u064A \u062A\u062C\u0647\u064A\u0632 \u0628\u064A\u0626\u0629 \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u0627\u0644\u0645\u062D\u0644\u064A\u0629..."
  nsExec::ExecToLog 'powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "$INSTDIR\\_setup\\ensure-runtime.ps1"'
  Pop $0
  \${If} $0 != 0
    MessageBox MB_ICONEXCLAMATION|MB_OK "\u0644\u0645 \u064A\u062A\u0645\u0643\u0646 \u0627\u0644\u0645\u062B\u0628\u0651\u062A \u0645\u0646 \u062A\u0646\u0632\u064A\u0644 \u0628\u064A\u0626\u0629 Node.js \u062A\u0644\u0642\u0627\u0626\u064A\u0627\u064B (\u0642\u062F \u064A\u0643\u0648\u0646 \u0627\u0644\u062C\u0647\u0627\u0632 \u063A\u064A\u0631 \u0645\u062A\u0635\u0644 \u0628\u0627\u0644\u0625\u0646\u062A\u0631\u0646\u062A). \u064A\u0631\u062C\u0649 \u062A\u062B\u0628\u064A\u062A Node.js LTS \u0645\u0646 nodejs.org \u0644\u064A\u062A\u0645\u0643\u0646 \u0627\u0644\u0628\u0631\u0646\u0627\u0645\u062C \u0645\u0646 \u0627\u0644\u0639\u0645\u0644."
  \${EndIf}

  ; Install launcher files
  SetOutPath "$INSTDIR"
  File "${path.join(opts.stageDir, "launch.ps1")}"
  File "${path.join(opts.stageDir, "Launch-Sahl.vbs")}"

  ; Clean old frontend dist, server bundle, and browser SW/HTTP cache before copying updated assets
  RMDir /r "$INSTDIR\\app\\dist"
  RMDir /r "$INSTDIR\\app\\electron"
  Delete "$INSTDIR\\app\\sahl-server.cjs"
  Delete "$INSTDIR\\data\\runtime-url.txt"
  Delete "$INSTDIR\\data\\server.pid"
  RMDir /r "$INSTDIR\\browser-profile\\Default\\Service Worker"
  RMDir /r "$INSTDIR\\browser-profile\\Default\\Cache"
  RMDir /r "$INSTDIR\\browser-profile\\Default\\Code Cache"
  SetOutPath "$INSTDIR\\app"
  File /r "${path.join(opts.stageDir, "app", "*")}"

  ; Seed local database only if not already installed
  CreateDirectory "$INSTDIR\\data"
${opts.hasSeedDb ? `  \${If} \${FileExists} "$INSTDIR\\data\\sahl-db.json"
    CopyFiles /SILENT "$INSTDIR\\app\\data-seed\\sahl-db.json" "$INSTDIR\\data\\sahl-db.latest-seed.json"
  \${Else}
    CopyFiles /SILENT "$INSTDIR\\app\\data-seed\\sahl-db.json" "$INSTDIR\\data\\sahl-db.json"
  \${EndIf}` : ""}

  ; Create Uninstaller & Windows Shortcuts
  WriteUninstaller "$INSTDIR\\Uninstall.exe"

  SetOutPath "$INSTDIR"
  CreateShortCut "$DESKTOP\\${safeName}.lnk" "$SYSDIR\\wscript.exe" '"$INSTDIR\\Launch-Sahl.vbs"' "$INSTDIR\\app\\sahl.ico" 0
  CreateDirectory "$SMPROGRAMS\\${safeName}"
  CreateShortCut "$SMPROGRAMS\\${safeName}\\${safeName}.lnk" "$SYSDIR\\wscript.exe" '"$INSTDIR\\Launch-Sahl.vbs"' "$INSTDIR\\app\\sahl.ico" 0
  CreateShortCut "$SMPROGRAMS\\${safeName}\\\u0625\u0644\u063A\u0627\u0621 \u062A\u062B\u0628\u064A\u062A ${safeName}.lnk" "$INSTDIR\\Uninstall.exe" "" "${uninstallIcon ? "$INSTDIR\\Uninstall.exe" : "$INSTDIR\\app\\sahl.ico"}" 0

  ; Register in Windows Installed Apps (Programs & Features)
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "DisplayName" "${safeName}"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "DisplayVersion" "1.1.0"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "Publisher" "${safeName}"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "DisplayIcon" "$INSTDIR\\app\\sahl.ico"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "UninstallString" '"$INSTDIR\\Uninstall.exe"'
  WriteRegDWORD HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "NoModify" 1
  WriteRegDWORD HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "NoRepair" 1
SectionEnd

Section "Uninstall"
  \${If} \${FileExists} "$INSTDIR\\_setup\\stop-server.ps1"
    nsExec::ExecToStack 'powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "$INSTDIR\\_setup\\stop-server.ps1"'
    Pop $0
    Pop $1
  \${EndIf}

  Delete "$DESKTOP\\${safeName}.lnk"
  RMDir /r "$SMPROGRAMS\\${safeName}"
  DeleteRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP"

  RMDir /r "$INSTDIR\\app"
  RMDir /r "$INSTDIR\\runtime"
  RMDir /r "$INSTDIR\\_setup"
  RMDir /r "$INSTDIR\\browser-profile"
  Delete "$INSTDIR\\launch.ps1"
  Delete "$INSTDIR\\Launch-Sahl.vbs"
  Delete "$INSTDIR\\Uninstall.exe"

  MessageBox MB_ICONQUESTION|MB_YESNO "\u0647\u0644 \u062A\u0631\u064A\u062F \u062D\u0630\u0641 \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u062D\u0644\u064A\u0629 \u0627\u0644\u0645\u062D\u0641\u0648\u0638\u0629 \u0623\u064A\u0636\u0627\u064B\u061F (\u0627\u062E\u062A\u0631 \u0644\u0627 \u0644\u0644\u0627\u062D\u062A\u0641\u0627\u0638 \u0628\u0628\u064A\u0627\u0646\u0627\u062A\u0643)" IDNO skip_data_delete
    RMDir /r "$INSTDIR\\data"
  skip_data_delete:

  RMDir "$INSTDIR"
SectionEnd
`;
}
async function buildWindowsSetupExe(options) {
  if (!hasNsisCompiler()) {
    throw new Error("\u0623\u062F\u0627\u0629 \u0628\u0646\u0627\u0621 \u0645\u0644\u0641 \u0627\u0644\u062A\u062B\u0628\u064A\u062A EXE \u063A\u064A\u0631 \u0645\u062A\u0627\u062D\u0629 \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u062E\u0627\u062F\u0645.");
  }
  const rootDir = options.rootDir || process.cwd();
  await ensureDesktopBundleBuilt(rootDir);
  const distDir = path.join(rootDir, "dist");
  const serverBundlePath = path.join(rootDir, "dist-desktop", "sahl-server.cjs");
  const electronMainPath = path.join(rootDir, "electron", "main.cjs");
  const electronPreloadPath = path.join(rootDir, "electron", "preload.cjs");
  const electronBuilderYmlPath = path.join(rootDir, "electron-builder.yml");
  if (!fs.existsSync(path.join(distDir, "index.html")) || !fs.existsSync(serverBundlePath)) {
    throw new Error("\u062A\u0639\u0630\u0631 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u0645\u0644\u0641\u0627\u062A \u0627\u0644\u0628\u0646\u0627\u0621 \u0644\u062A\u062C\u0647\u064A\u0632 \u0645\u0644\u0641 \u0627\u0644\u062A\u062B\u0628\u064A\u062A.");
  }
  const { appName } = resolveAppBranding(options.db.settings);
  const { exeFilename, asciiExeFilename } = getInstallerFilenames(options.db.settings);
  const tmpDir = fs.mkdtempSync(path.join(os2.tmpdir(), "sahl-nsis-"));
  try {
    const setupDir = path.join(tmpDir, "_setup");
    const appDir = path.join(tmpDir, "app");
    fs.mkdirSync(setupDir, { recursive: true });
    fs.mkdirSync(appDir, { recursive: true });
    fs.writeFileSync(path.join(setupDir, "ensure-runtime.ps1"), withBomCrlf(createEnsureRuntimePs1()));
    fs.writeFileSync(path.join(setupDir, "stop-server.ps1"), withBomCrlf(createStopServerPs1()));
    fs.writeFileSync(path.join(tmpDir, "launch.ps1"), withBomCrlf(createLaunchPs1(appName)));
    fs.writeFileSync(path.join(tmpDir, "Launch-Sahl.vbs"), toCrlfAscii(createLaunchVbs()));
    const { pngBuffer, icoBuffer } = resolveLogoAssets(
      options.db,
      rootDir,
      options.logoPngBase64
    );
    const stagedDistDir = path.join(appDir, "dist");
    copyDirectoryFiltered(distDir, stagedDistDir, ["assets/aistudio"]);
    patchDistBranding(stagedDistDir, options.db.settings, pngBuffer);
    fs.copyFileSync(serverBundlePath, path.join(appDir, "sahl-server.cjs"));
    const appIcoPath = path.join(appDir, "sahl.ico");
    if (icoBuffer) {
      fs.writeFileSync(appIcoPath, icoBuffer);
    } else if (fs.existsSync(NSIS_INSTALL_ICON)) {
      fs.copyFileSync(NSIS_INSTALL_ICON, appIcoPath);
    }
    if (fs.existsSync(electronMainPath)) {
      fs.mkdirSync(path.join(appDir, "electron"), { recursive: true });
      fs.copyFileSync(electronMainPath, path.join(appDir, "electron", "main.cjs"));
      if (fs.existsSync(electronPreloadPath)) {
        fs.copyFileSync(electronPreloadPath, path.join(appDir, "electron", "preload.cjs"));
      }
    }
    if (fs.existsSync(electronBuilderYmlPath)) {
      fs.copyFileSync(electronBuilderYmlPath, path.join(appDir, "electron-builder.yml"));
    }
    fs.writeFileSync(path.join(appDir, "package.json"), createElectronPackageJson(appName), "utf8");
    const hasSeedDb = options.includeCurrentData !== false;
    if (hasSeedDb) {
      fs.mkdirSync(path.join(appDir, "data-seed"), { recursive: true });
      fs.writeFileSync(
        path.join(appDir, "data-seed", "sahl-db.json"),
        JSON.stringify(options.db, null, 2),
        "utf8"
      );
    }
    const outExePath = path.join(tmpDir, "Setup.exe");
    const nsiScript = createNsisInstallerScript({
      appDisplayName: appName,
      stageDir: tmpDir,
      outExePath,
      hasSeedDb,
      appIcoPath
    });
    const nsiPath = path.join(tmpDir, "installer.nsi");
    fs.writeFileSync(nsiPath, UTF8_BOM + nsiScript, "utf8");
    execFileSync("makensis", ["-V2", nsiPath], { stdio: "pipe" });
    const buffer = fs.readFileSync(outExePath);
    return {
      buffer,
      filename: exeFilename,
      asciiFilename: asciiExeFilename
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
async function buildWindowsInstallerZip(options) {
  const rootDir = options.rootDir || process.cwd();
  await ensureDesktopBundleBuilt(rootDir);
  const distDir = path.join(rootDir, "dist");
  const serverBundlePath = path.join(rootDir, "dist-desktop", "sahl-server.cjs");
  const electronMainPath = path.join(rootDir, "electron", "main.cjs");
  const electronPreloadPath = path.join(rootDir, "electron", "preload.cjs");
  const electronBuilderYmlPath = path.join(rootDir, "electron-builder.yml");
  if (!fs.existsSync(path.join(distDir, "index.html")) || !fs.existsSync(serverBundlePath)) {
    throw new Error("\u062A\u0639\u0630\u0631 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u0645\u0644\u0641\u0627\u062A \u0627\u0644\u0628\u0646\u0627\u0621 \u0644\u062A\u062C\u0647\u064A\u0632 \u0646\u0633\u062E\u0629 \u0627\u0644\u0643\u0645\u0628\u064A\u0648\u062A\u0631.");
  }
  const { appName } = resolveAppBranding(options.db.settings);
  const { zipFilename, asciiZipFilename } = getInstallerFilenames(options.db.settings);
  const { pngBuffer, icoBuffer } = resolveLogoAssets(
    options.db,
    rootDir,
    options.logoPngBase64
  );
  const zip = new JSZip();
  zip.file("Install-Sahl-Windows.bat", toCrlfAscii(createInstallBat()));
  zip.file("Build-Setup-EXE.bat", toCrlfAscii(createBuildExeBat()));
  zip.file("README.txt", withBomCrlf(createReadmeTxt(appName)));
  zip.file("_installer/install.ps1", withBomCrlf(createInstallPs1(appName)));
  zip.file("_installer/launch.ps1", withBomCrlf(createLaunchPs1(appName)));
  zip.file("_installer/Launch-Sahl.vbs", toCrlfAscii(createLaunchVbs()));
  zip.file("_installer/uninstall.ps1", withBomCrlf(createUninstallPs1(appName)));
  zip.file("_installer/Uninstall-Sahl.bat", toCrlfAscii(createUninstallBat()));
  addDirectoryToZip(zip, distDir, "app/dist", ["app/dist/assets/aistudio"]);
  if (pngBuffer) {
    zip.file("app/dist/pwa-192x192.png", pngBuffer);
    zip.file("app/dist/pwa-512x512.png", pngBuffer);
    zip.file("app/dist/apple-touch-icon.png", pngBuffer);
  }
  const indexHtmlPath = path.join(distDir, "index.html");
  const manifestPath = path.join(distDir, "manifest.webmanifest");
  const { indexHtml, manifest } = buildBrandedHtmlAndManifest(
    fs.existsSync(indexHtmlPath) ? fs.readFileSync(indexHtmlPath, "utf8") : null,
    fs.existsSync(manifestPath) ? fs.readFileSync(manifestPath, "utf8") : null,
    options.db.settings
  );
  if (indexHtml) zip.file("app/dist/index.html", indexHtml);
  if (manifest) zip.file("app/dist/manifest.webmanifest", manifest);
  zip.file("app/sahl-server.cjs", fs.readFileSync(serverBundlePath));
  if (icoBuffer) {
    zip.file("app/sahl.ico", icoBuffer);
  }
  if (fs.existsSync(electronMainPath)) {
    zip.file("app/electron/main.cjs", fs.readFileSync(electronMainPath));
  }
  if (fs.existsSync(electronPreloadPath)) {
    zip.file("app/electron/preload.cjs", fs.readFileSync(electronPreloadPath));
  }
  if (fs.existsSync(electronBuilderYmlPath)) {
    zip.file("app/electron-builder.yml", fs.readFileSync(electronBuilderYmlPath));
  }
  zip.file("app/package.json", createElectronPackageJson(appName));
  if (options.includeCurrentData !== false) {
    zip.file("app/data/sahl-db.json", JSON.stringify(options.db, null, 2));
  }
  const buffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
    platform: "DOS"
  });
  return {
    buffer,
    filename: zipFilename,
    asciiFilename: asciiZipFilename
  };
}

// src/server/createApp.ts
var INSTANCE_ID = `inst-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
var SEED_DATA_DIR = process.env.SAHL_DATA_DIR ? path2.resolve(process.env.SAHL_DATA_DIR) : path2.resolve(process.cwd(), "data");
var SEED_DB_FILE = path2.join(SEED_DATA_DIR, "sahl-db.json");
var TMP_DB_FILE = path2.join("/tmp", "sahl-db.json");
function detectEphemeralStorage() {
  if (process.env.VERCEL || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NOW_REGION) {
    return true;
  }
  try {
    if (!fs2.existsSync(SEED_DATA_DIR)) {
      fs2.mkdirSync(SEED_DATA_DIR, { recursive: true });
    }
    fs2.accessSync(SEED_DATA_DIR, fs2.constants.W_OK);
    return false;
  } catch {
    return true;
  }
}
var IS_EPHEMERAL = detectEphemeralStorage();
var STORAGE_MODE = IS_EPHEMERAL ? "ephemeral" : "disk";
var ACTIVE_DB_FILE = IS_EPHEMERAL ? TMP_DB_FILE : SEED_DB_FILE;
var memoryDb = null;
function saveDb(db) {
  if (IS_EPHEMERAL) {
    memoryDb = db;
  }
  try {
    const dir = path2.dirname(ACTIVE_DB_FILE);
    if (!fs2.existsSync(dir)) {
      fs2.mkdirSync(dir, { recursive: true });
    }
    const tmpFile = `${ACTIVE_DB_FILE}.tmp`;
    fs2.writeFileSync(tmpFile, JSON.stringify(db, null, 2), "utf-8");
    fs2.renameSync(tmpFile, ACTIVE_DB_FILE);
  } catch (err) {
    if (!IS_EPHEMERAL) {
      throw err;
    }
  }
}
function ensureDb() {
  if (IS_EPHEMERAL && memoryDb) {
    return memoryDb;
  }
  if (!IS_EPHEMERAL && !fs2.existsSync(SEED_DATA_DIR)) {
    fs2.mkdirSync(SEED_DATA_DIR, { recursive: true });
  }
  if (fs2.existsSync(ACTIVE_DB_FILE)) {
    try {
      const raw = fs2.readFileSync(ACTIVE_DB_FILE, "utf-8");
      const parsed = normalizeDb(JSON.parse(raw));
      if (IS_EPHEMERAL) memoryDb = parsed;
      return parsed;
    } catch {
    }
  }
  if (IS_EPHEMERAL && fs2.existsSync(SEED_DB_FILE)) {
    try {
      const rawSeed = fs2.readFileSync(SEED_DB_FILE, "utf-8");
      const parsedSeed = normalizeDb(JSON.parse(rawSeed));
      saveDb(parsedSeed);
      return parsedSeed;
    } catch {
    }
  }
  const seed = normalizeDb(createSeedDatabase());
  saveDb(seed);
  return seed;
}
function handleError(res, err) {
  if (err instanceof EngineError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  res.status(500).json({ error: err instanceof Error ? err.message : "\u062D\u062F\u062B \u062E\u0637\u0623 \u0641\u064A \u0627\u0644\u062E\u0627\u062F\u0645" });
}
function sanitizeDbForClient(db) {
  return {
    ...db,
    settings: {
      ...db.settings,
      appLicense: sanitizeAppLicenseForClient(db.settings.appLicense)
    }
  };
}
function sanitizeJsonPayload(payload) {
  if (!payload || typeof payload !== "object") return payload;
  const obj = payload;
  if ("settings" in obj && "items" in obj && obj.settings && typeof obj.settings === "object") {
    return sanitizeDbForClient(obj);
  }
  const cloned = { ...obj };
  if (obj.db && typeof obj.db === "object" && "settings" in obj.db) {
    cloned.db = sanitizeDbForClient(obj.db);
  }
  if (obj.license && typeof obj.license === "object") {
    cloned.license = sanitizeAppLicenseForClient(obj.license);
  }
  return cloned;
}
function getRequestDeviceContext(req) {
  const deviceId = normalizeDeviceId(req.header("X-Sahl-Device-Id"));
  let label = "";
  let platform = "";
  try {
    label = decodeURIComponent(req.header("X-Sahl-Device-Label") || "");
  } catch {
    label = req.header("X-Sahl-Device-Label") || "";
  }
  try {
    platform = decodeURIComponent(req.header("X-Sahl-Device-Platform") || "");
  } catch {
    platform = req.header("X-Sahl-Device-Platform") || "";
  }
  return {
    deviceId,
    label: label.trim() || "\u062C\u0647\u0627\u0632 \u063A\u064A\u0631 \u0645\u0633\u0645\u0649",
    platform: platform.trim() || "\u0643\u0645\u0628\u064A\u0648\u062A\u0631 / \u0622\u064A\u0628\u0627\u062F"
  };
}
function createApp() {
  const app2 = express();
  app2.use(express.json({ limit: "10mb" }));
  app2.use(express.urlencoded({ extended: true, limit: "10mb" }));
  app2.use("/api", (req, res, next) => {
    const serverHost = getServerHostInfo();
    const clientDevice = getRequestDeviceContext(req);
    const currentDb = ensureDb();
    const deviceStatus = getDeviceProtectionStatus(
      currentDb.settings,
      clientDevice.deviceId,
      serverHost.hostHash,
      { isEphemeralHost: IS_EPHEMERAL }
    );
    res.setHeader("X-Sahl-Storage", STORAGE_MODE);
    res.setHeader("X-Sahl-Instance-Id", INSTANCE_ID);
    res.setHeader("X-Sahl-Host-Matched", deviceStatus.hostMatched ? "1" : "0");
    res.setHeader("X-Sahl-Device-Authorized", deviceStatus.isAuthorized ? "1" : "0");
    res.setHeader("X-Sahl-Host-Label", encodeURIComponent(serverHost.hostLabel));
    const originalJson = res.json.bind(res);
    res.json = ((body) => originalJson(sanitizeJsonPayload(body)));
    if (IS_EPHEMERAL && req.method !== "GET" && req.path !== "/backup/restore" && req.path !== "/reset-demo" && req.path !== "/print-view" && !req.path.startsWith("/desktop/") && !req.path.startsWith("/owner/")) {
      const expectedInstance = req.header("X-Sahl-Expected-Instance");
      if (expectedInstance && expectedInstance !== INSTANCE_ID) {
        res.status(409).json({
          code: "INSTANCE_RESET",
          instanceId: INSTANCE_ID,
          error: "\u062A\u0645\u062A \u0625\u0639\u0627\u062F\u0629 \u0645\u0632\u0627\u0645\u0646\u0629 \u0627\u0644\u062E\u0627\u062F\u0645\u060C \u062C\u0627\u0631\u064A \u062D\u0641\u0638 \u0627\u0644\u062A\u0639\u062F\u064A\u0644\u0627\u062A..."
        });
        return;
      }
    }
    if (req.method !== "GET" && req.path !== "/print-view" && !req.path.startsWith("/owner/") && !(IS_EPHEMERAL && req.path === "/backup/restore" && req.header("X-Sahl-Sync") === "ephemeral")) {
      try {
        assertLicenseActive(currentDb);
        assertDeviceAuthorized(currentDb, clientDevice.deviceId, serverHost.hostHash, {
          isEphemeralHost: IS_EPHEMERAL
        });
      } catch (err) {
        handleError(res, err);
        return;
      }
    }
    next();
  });
  app2.get("/api/health", (_req, res) => {
    res.json({ ok: true, storage: STORAGE_MODE, instanceId: INSTANCE_ID });
  });
  const stripUnsafeHtml = (raw) => String(raw || "").replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "").replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "").replace(/javascript:/gi, "");
  app2.post("/api/print-view", (req, res) => {
    const rawTitle = String(req.body?.title || "\u0637\u0628\u0627\u0639\u0629 \u0645\u0633\u062A\u0646\u062F");
    const safeTitle = rawTitle.replace(
      /[<>&"]/g,
      (ch) => ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === "&" ? "&amp;" : "&quot;"
    );
    const safeStyles = stripUnsafeHtml(String(req.body?.styles || ""));
    const safeHtml = stripUnsafeHtml(String(req.body?.html || ""));
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(`<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  ${safeStyles}
  <style>
    html, body {
      height: auto !important;
      overflow: visible !important;
      background: #e5e7eb !important;
      margin: 0;
      padding: 0;
      direction: rtl;
    }
    .sahl-print-topbar {
      position: sticky;
      top: 0;
      z-index: 100;
      background: #12A154;
      color: #ffffff;
      padding: 10px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-family: "Cairo", "Segoe UI", Tahoma, sans-serif;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.16);
    }
    .sahl-print-topbar-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .sahl-print-btn {
      background: #ffffff;
      color: #0f172a;
      border: 1px solid #cbd5e1;
      padding: 6px 18px;
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
    }
    .sahl-print-btn-close {
      background: rgba(255, 255, 255, 0.15);
      color: #ffffff;
      border: 1px solid rgba(255, 255, 255, 0.4);
      padding: 6px 14px;
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
    }
    .sahl-print-sheet-wrap {
      padding: 20px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
    }
    .sahl-print-copies-extra {
      display: block !important;
    }
    .sahl-print-page-break {
      page-break-after: always;
      break-after: page;
    }
    .overflow-auto, .overflow-y-auto, .overflow-hidden {
      overflow: visible !important;
      max-height: none !important;
      height: auto !important;
    }
    @media print {
      html, body {
        background: #ffffff !important;
      }
      .sahl-print-topbar {
        display: none !important;
      }
      .sahl-print-sheet-wrap {
        padding: 0 !important;
        display: block !important;
      }
    }
  </style>
</head>
<body>
  <div class="sahl-print-topbar">
    <div style="font-weight:700;font-size:14px;">${safeTitle}</div>
    <div class="sahl-print-topbar-actions">
      <button type="button" id="sahlPrintNowBtn" class="sahl-print-btn">\u0637\u0628\u0627\u0639\u0629 \u0627\u0644\u0622\u0646</button>
      <button type="button" id="sahlCloseTabBtn" class="sahl-print-btn-close">\u0625\u063A\u0644\u0627\u0642</button>
    </div>
  </div>
  <div class="sahl-print-sheet-wrap">
    ${safeHtml}
  </div>
  <script>
    document.getElementById('sahlPrintNowBtn').addEventListener('click', function () {
      window.print();
    });
    document.getElementById('sahlCloseTabBtn').addEventListener('click', function () {
      window.close();
    });
    window.addEventListener('load', function () {
      setTimeout(function () {
        window.print();
      }, 180);
    });
  </script>
</body>
</html>`);
  });
  app2.get("/api/db", (req, res) => {
    const db = ensureDb();
    const serverHost = getServerHostInfo();
    const clientDevice = getRequestDeviceContext(req);
    const deviceStatus = getDeviceProtectionStatus(
      db.settings,
      clientDevice.deviceId,
      serverHost.hostHash,
      { isEphemeralHost: IS_EPHEMERAL }
    );
    if (!deviceStatus.isAuthorized) {
      const lockedShell = {
        settings: db.settings,
        warehouses: [],
        safes: [],
        users: [],
        itemCategories: [],
        expenseCategories: [],
        revenueCategories: [],
        items: [],
        accounts: [],
        invoices: [],
        treasuryTransactions: [],
        stockOperations: [],
        installments: [],
        partners: [],
        partnerTransactions: []
      };
      res.json(lockedShell);
      return;
    }
    res.json(db);
  });
  app2.get("/api/device/status", (req, res) => {
    const db = ensureDb();
    const serverHost = getServerHostInfo();
    const clientDevice = getRequestDeviceContext(req);
    const deviceStatus = getDeviceProtectionStatus(
      db.settings,
      clientDevice.deviceId,
      serverHost.hostHash,
      { isEphemeralHost: IS_EPHEMERAL }
    );
    res.json({
      ...deviceStatus,
      currentDeviceId: clientDevice.deviceId,
      currentHostLabel: serverHost.hostLabel,
      isEphemeralHost: IS_EPHEMERAL
    });
  });
  app2.post("/api/auth/login", (req, res) => {
    try {
      const db = ensureDb();
      const serverHost = getServerHostInfo();
      const clientDevice = getRequestDeviceContext(req);
      assertDeviceAuthorized(db, clientDevice.deviceId, serverHost.hostHash, {
        isEphemeralHost: IS_EPHEMERAL
      });
      const { userId, password } = req.body;
      const user = engineLogin(db, userId, password);
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/owner/license/verify", (req, res) => {
    try {
      const { ownerKey } = req.body || {};
      const serverHost = getServerHostInfo();
      const clientDevice = getRequestDeviceContext(req);
      const db = ensureDb();
      const result = engineVerifyOwnerLicense(
        db,
        ownerKey || "",
        process.env.SAHL_OWNER_MASTER_KEY
      );
      const deviceStatus = getDeviceProtectionStatus(
        db.settings,
        clientDevice.deviceId,
        serverHost.hostHash,
        { isEphemeralHost: IS_EPHEMERAL }
      );
      res.json({
        ...result,
        deviceStatus,
        currentHostLabel: serverHost.hostLabel,
        isEphemeralHost: IS_EPHEMERAL
      });
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/owner/license", (req, res) => {
    try {
      const serverHost = getServerHostInfo();
      const clientDevice = getRequestDeviceContext(req);
      const body = req.body || {};
      const result = engineUpdateOwnerLicense(
        ensureDb(),
        {
          ...body,
          currentDeviceId: String(body.currentDeviceId || clientDevice.deviceId || ""),
          currentDeviceLabel: String(body.currentDeviceLabel || clientDevice.label || ""),
          currentDevicePlatform: String(body.currentDevicePlatform || clientDevice.platform || ""),
          currentHostHash: serverHost.hostHash,
          currentHostLabel: serverHost.hostLabel
        },
        process.env.SAHL_OWNER_MASTER_KEY
      );
      saveDb(result.db);
      const deviceStatus = getDeviceProtectionStatus(
        result.db.settings,
        clientDevice.deviceId,
        serverHost.hostHash,
        { isEphemeralHost: IS_EPHEMERAL }
      );
      const receipt = deviceStatus.isAuthorized && clientDevice.deviceId ? signDeviceReceipt(clientDevice.deviceId, serverHost.hostHash) : null;
      res.json({
        ...result,
        deviceStatus,
        deviceReceipt: receipt
      });
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/owner/device/activate", (req, res) => {
    try {
      const serverHost = getServerHostInfo();
      const clientDevice = getRequestDeviceContext(req);
      const body = req.body || {};
      const targetDeviceId = String(body.deviceId || clientDevice.deviceId || "");
      const result = engineActivateDevice(
        ensureDb(),
        {
          deviceId: targetDeviceId,
          label: String(body.label || clientDevice.label || ""),
          platform: String(body.platform || clientDevice.platform || ""),
          ownerKey: body.ownerKey ? String(body.ownerKey) : void 0,
          activationCode: body.activationCode ? String(body.activationCode) : void 0,
          rebindHost: body.rebindHost !== false,
          currentHostHash: serverHost.hostHash,
          currentHostLabel: serverHost.hostLabel
        },
        process.env.SAHL_OWNER_MASTER_KEY
      );
      saveDb(result.db);
      const deviceStatus = getDeviceProtectionStatus(
        result.db.settings,
        targetDeviceId,
        serverHost.hostHash,
        { isEphemeralHost: IS_EPHEMERAL }
      );
      const receipt = signDeviceReceipt(targetDeviceId, serverHost.hostHash);
      res.json({
        ...result,
        deviceStatus,
        deviceReceipt: receipt
      });
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/owner/device/generate-code", (req, res) => {
    try {
      const body = req.body || {};
      const result = engineGenerateDeviceActivationCode(
        ensureDb(),
        {
          ownerKey: body.ownerKey || "",
          targetDeviceId: body.targetDeviceId || "",
          label: body.label,
          preApprove: body.preApprove
        },
        process.env.SAHL_OWNER_MASTER_KEY
      );
      if (body.preApprove) {
        saveDb(result.db);
      }
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/owner/device/revoke", (req, res) => {
    try {
      const body = req.body || {};
      const result = engineRevokeAuthorizedDevice(
        ensureDb(),
        {
          ownerKey: body.ownerKey || "",
          targetDeviceId: body.targetDeviceId || ""
        },
        process.env.SAHL_OWNER_MASTER_KEY
      );
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.put("/api/settings", (req, res) => {
    try {
      const db = engineUpdateSettings(ensureDb(), req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/item-categories", (req, res) => {
    try {
      const db = engineAddItemCategory(ensureDb(), req.body?.name);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/warehouses", (req, res) => {
    try {
      const db = engineSaveWarehouse(ensureDb(), req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.delete("/api/warehouses/:id", (req, res) => {
    try {
      const db = engineDeleteWarehouse(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/safes", (req, res) => {
    try {
      const db = engineSaveSafe(ensureDb(), req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.delete("/api/safes/:id", (req, res) => {
    try {
      const db = engineDeleteSafe(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/settings/reorder", (req, res) => {
    try {
      const { kind, orderedIds } = req.body;
      const db = engineReorderEntities(ensureDb(), kind, orderedIds);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/users", (req, res) => {
    try {
      const db = engineSaveUser(ensureDb(), req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.delete("/api/users/:id", (req, res) => {
    try {
      const db = engineDeleteUser(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/items", (req, res) => {
    try {
      const db = engineSaveItem(ensureDb(), req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/items/import", (req, res) => {
    try {
      const result = engineImportItems(ensureDb(), req.body);
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/items/bulk-prices", (req, res) => {
    try {
      const { updates } = req.body;
      const db = engineBulkUpdatePrices(ensureDb(), updates);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.delete("/api/items/:id", (req, res) => {
    try {
      const db = engineDeleteItem(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/accounts", (req, res) => {
    try {
      const db = engineSaveAccount(ensureDb(), req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.delete("/api/accounts/:id", (req, res) => {
    try {
      const db = engineDeleteAccount(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/invoices", (req, res) => {
    try {
      const result = engineSaveInvoice(ensureDb(), req.body);
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.patch("/api/invoices/:id/tender", (req, res) => {
    try {
      const result = engineUpdateInvoiceTender(ensureDb(), req.params.id, req.body);
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.patch("/api/invoices/:id/due-date", (req, res) => {
    try {
      const result = engineUpdateInvoiceDueDate(
        ensureDb(),
        req.params.id,
        req.body?.dueDate
      );
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.delete("/api/invoices/:id", (req, res) => {
    try {
      const db = engineDeleteInvoice(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/treasury", (req, res) => {
    try {
      const result = engineSaveTreasuryTx(ensureDb(), req.body);
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.delete("/api/treasury/:id", (req, res) => {
    try {
      const db = engineDeleteTreasuryTx(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/stock-operations", (req, res) => {
    try {
      const db = engineSaveStockOperation(ensureDb(), req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/installments", (req, res) => {
    try {
      const db = engineSaveInstallmentContract(ensureDb(), req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/installments/:contractId/pay", (req, res) => {
    try {
      const db = enginePayInstallmentEntry(ensureDb(), req.params.contractId, req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/partners", (req, res) => {
    try {
      const result = engineSavePartner(ensureDb(), req.body);
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.delete("/api/partners/:id", (req, res) => {
    try {
      const db = engineDeletePartner(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/partners/transactions", (req, res) => {
    try {
      const result = engineSavePartnerTransaction(ensureDb(), req.body);
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.delete("/api/partners/transactions/:id", (req, res) => {
    try {
      const db = engineDeletePartnerTransaction(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/partners/distributions", (req, res) => {
    try {
      const result = engineSavePartnerDistributionBatch(ensureDb(), req.body);
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.delete("/api/partners/distributions/:batchId", (req, res) => {
    try {
      const db = engineDeletePartnerDistributionBatch(ensureDb(), req.params.batchId);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/backup/restore", (req, res) => {
    try {
      const isEphemeralSync = IS_EPHEMERAL && req.header("X-Sahl-Sync") === "ephemeral";
      const currentDb = isEphemeralSync ? null : ensureDb();
      const db = engineRestoreBackup(req.body, currentDb);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.post("/api/reset-demo", (_req, res) => {
    try {
      const db = engineResetDemo(ensureDb());
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });
  app2.get("/api/desktop/info", (_req, res) => {
    const status = getDesktopArtifactsStatus();
    res.json({
      ok: true,
      appVersion: "1.1.0",
      windowsInstallerReady: status.ready,
      exeInstallerAvailable: status.exeInstallerAvailable,
      distReady: status.distReady,
      serverBundleReady: status.serverBundleReady,
      isEphemeralHost: IS_EPHEMERAL
    });
  });
  const handleDesktopDownload = async (req, res) => {
    try {
      const serverHost = getServerHostInfo();
      const clientDevice = getRequestDeviceContext(req);
      const currentDb = ensureDb();
      assertLicenseActive(currentDb);
      assertDeviceAuthorized(currentDb, clientDevice.deviceId, serverHost.hostHash, {
        isEphemeralHost: IS_EPHEMERAL
      });
      const body = req.body || {};
      const includeCurrentData = req.method === "GET" ? req.query.includeData !== "0" : body.includeCurrentData !== false;
      const requestedFormat = req.method === "GET" ? String(req.query.format || "") : String(body.format || "");
      const useExe = requestedFormat !== "zip" && hasNsisCompiler();
      let dbForBundle = currentDb;
      if (includeCurrentData && body.dbSnapshot && body.dbSnapshot.settings && Array.isArray(body.dbSnapshot.items)) {
        const normalizedSnapshot = normalizeDb(body.dbSnapshot);
        dbForBundle = {
          ...normalizedSnapshot,
          settings: {
            ...normalizedSnapshot.settings,
            appLicense: currentDb.settings.appLicense ? {
              ...currentDb.settings.appLicense
            } : normalizedSnapshot.settings.appLicense
          }
        };
      } else if (body.brandingSnapshot) {
        const b = body.brandingSnapshot;
        dbForBundle = {
          ...currentDb,
          settings: {
            ...currentDb.settings,
            ...b.appName !== void 0 ? { appName: String(b.appName || "").trim() } : {},
            ...b.appShortName !== void 0 ? { appShortName: String(b.appShortName || "").trim() } : {},
            ...b.appSubtitle !== void 0 ? { appSubtitle: String(b.appSubtitle || "").trim() } : {},
            ...b.showLogoLabel !== void 0 ? { showLogoLabel: Boolean(b.showLogoLabel) } : {},
            ...b.appLogoImage !== void 0 ? { appLogoImage: String(b.appLogoImage || "") } : {},
            ...b.appLogoIcon !== void 0 ? { appLogoIcon: b.appLogoIcon } : {},
            ...b.appLogoBgColor !== void 0 ? { appLogoBgColor: b.appLogoBgColor } : {}
          }
        };
      }
      const logoPngBase64 = typeof body.logoPngBase64 === "string" ? body.logoPngBase64 : void 0;
      if (useExe) {
        const { buffer: buffer2, filename: filename2, asciiFilename: asciiFilename2 } = await buildWindowsSetupExe({
          db: dbForBundle,
          includeCurrentData,
          logoPngBase64
        });
        res.setHeader("Content-Type", "application/vnd.microsoft.portable-executable");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="${asciiFilename2}"; filename*=UTF-8''${encodeURIComponent(filename2)}`
        );
        res.setHeader("X-Installer-Filename", encodeURIComponent(filename2));
        res.setHeader("Content-Length", String(buffer2.length));
        res.send(buffer2);
        return;
      }
      const { buffer, filename, asciiFilename } = await buildWindowsInstallerZip({
        db: dbForBundle,
        includeCurrentData,
        logoPngBase64
      });
      res.setHeader("Content-Type", "application/zip");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(filename)}`
      );
      res.setHeader("X-Installer-Filename", encodeURIComponent(filename));
      res.setHeader("Content-Length", String(buffer.length));
      res.send(buffer);
    } catch (err) {
      handleError(res, err);
    }
  };
  app2.get("/api/desktop/download-windows", handleDesktopDownload);
  app2.post("/api/desktop/download-windows", handleDesktopDownload);
  return app2;
}

// src/server/vercelEntry.ts
var app = createApp();
function vercelHandler(req, res) {
  try {
    const rawUrl = req.url || "/api";
    const parsed = new URL(rawUrl, "http://localhost");
    const sahlPath = parsed.searchParams.get("__sahl_path");
    if (sahlPath !== null) {
      parsed.searchParams.delete("__sahl_path");
      const cleanSubpath = sahlPath.replace(/^\/+/, "");
      const qs = parsed.searchParams.toString();
      req.url = `/api${cleanSubpath ? `/${cleanSubpath}` : ""}${qs ? `?${qs}` : ""}`;
    }
  } catch {
  }
  return app(req, res);
}
export {
  vercelHandler as default
};
