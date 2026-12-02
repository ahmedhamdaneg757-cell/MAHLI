import express from 'express';
import fs from 'fs';
import path from 'path';
import { createSeedDatabase } from '../data/seedData';
import type { SahlDatabase } from '../types/sahl';
import {
  EngineError,
  assertDeviceAuthorized,
  assertLicenseActive,
  engineActivateDevice,
  engineAddItemCategory,
  engineBulkUpdatePrices,
  engineDeleteAccount,
  engineDeleteInvoice,
  engineDeleteItem,
  engineDeletePartner,
  engineDeletePartnerDistributionBatch,
  engineDeletePartnerTransaction,
  engineDeleteSafe,
  engineDeleteTreasuryTx,
  engineDeleteUser,
  engineDeleteWarehouse,
  engineGenerateDeviceActivationCode,
  engineImportItems,
  engineLogin,
  enginePayInstallmentEntry,
  engineReorderEntities,
  engineResetDemo,
  engineRestoreBackup,
  engineRevokeAuthorizedDevice,
  engineSaveAccount,
  engineSaveInstallmentContract,
  engineSaveInvoice,
  engineSaveItem,
  engineSavePartner,
  engineSavePartnerDistributionBatch,
  engineSavePartnerTransaction,
  engineSaveSafe,
  engineSaveStockOperation,
  engineSaveTreasuryTx,
  engineSaveUser,
  engineSaveWarehouse,
  engineUpdateInvoiceDueDate,
  engineUpdateInvoiceTender,
  engineUpdateOwnerLicense,
  engineUpdateSettings,
  engineVerifyOwnerLicense,
  normalizeDb,
} from '../shared/sahlEngine';
import {
  getDeviceProtectionStatus,
  normalizeDeviceId,
  sanitizeAppLicenseForClient,
} from '../shared/licenseUtils';
import { getServerHostInfo, signDeviceReceipt } from './hostIdentity';
import {
  buildWindowsInstallerZip,
  buildWindowsSetupExe,
  getDesktopArtifactsStatus,
  hasNsisCompiler,
} from './desktopPackager';

const INSTANCE_ID = `inst-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const SEED_DATA_DIR = process.env.SAHL_DATA_DIR
  ? path.resolve(process.env.SAHL_DATA_DIR)
  : path.resolve(process.cwd(), 'data');
const SEED_DB_FILE = path.join(SEED_DATA_DIR, 'sahl-db.json');
const TMP_DB_FILE = path.join('/tmp', 'sahl-db.json');

function detectEphemeralStorage(): boolean {
  if (
    process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.NOW_REGION
  ) {
    return true;
  }
  try {
    if (!fs.existsSync(SEED_DATA_DIR)) {
      fs.mkdirSync(SEED_DATA_DIR, { recursive: true });
    }
    fs.accessSync(SEED_DATA_DIR, fs.constants.W_OK);
    return false;
  } catch {
    return true;
  }
}

const IS_EPHEMERAL = detectEphemeralStorage();
const STORAGE_MODE: 'disk' | 'ephemeral' = IS_EPHEMERAL ? 'ephemeral' : 'disk';
const ACTIVE_DB_FILE = IS_EPHEMERAL ? TMP_DB_FILE : SEED_DB_FILE;
let memoryDb: SahlDatabase | null = null;

function saveDb(db: SahlDatabase): void {
  if (IS_EPHEMERAL) {
    memoryDb = db;
  }
  try {
    const dir = path.dirname(ACTIVE_DB_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpFile = `${ACTIVE_DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
    fs.renameSync(tmpFile, ACTIVE_DB_FILE);
  } catch (err) {
    if (!IS_EPHEMERAL) {
      throw err;
    }
  }
}

function ensureDb(): SahlDatabase {
  if (IS_EPHEMERAL && memoryDb) {
    return memoryDb;
  }

  if (!IS_EPHEMERAL && !fs.existsSync(SEED_DATA_DIR)) {
    fs.mkdirSync(SEED_DATA_DIR, { recursive: true });
  }

  if (fs.existsSync(ACTIVE_DB_FILE)) {
    try {
      const raw = fs.readFileSync(ACTIVE_DB_FILE, 'utf-8');
      const parsed = normalizeDb(JSON.parse(raw) as SahlDatabase);
      if (IS_EPHEMERAL) memoryDb = parsed;
      return parsed;
    } catch {
      // Fall through to seed
    }
  }

  if (IS_EPHEMERAL && fs.existsSync(SEED_DB_FILE)) {
    try {
      const rawSeed = fs.readFileSync(SEED_DB_FILE, 'utf-8');
      const parsedSeed = normalizeDb(JSON.parse(rawSeed) as SahlDatabase);
      saveDb(parsedSeed);
      return parsedSeed;
    } catch {
      // Fall through to createSeedDatabase
    }
  }

  const seed = normalizeDb(createSeedDatabase());
  saveDb(seed);
  return seed;
}

function handleError(res: express.Response, err: unknown) {
  if (err instanceof EngineError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  res.status(500).json({ error: err instanceof Error ? err.message : 'حدث خطأ في الخادم' });
}

function sanitizeDbForClient(db: SahlDatabase): SahlDatabase {
  return {
    ...db,
    settings: {
      ...db.settings,
      appLicense: sanitizeAppLicenseForClient(db.settings.appLicense),
    },
  };
}

function sanitizeJsonPayload(payload: unknown): unknown {
  if (!payload || typeof payload !== 'object') return payload;
  const obj = payload as Record<string, unknown>;
  if ('settings' in obj && 'items' in obj && obj.settings && typeof obj.settings === 'object') {
    return sanitizeDbForClient(obj as unknown as SahlDatabase);
  }
  const cloned: Record<string, unknown> = { ...obj };
  if (obj.db && typeof obj.db === 'object' && 'settings' in (obj.db as Record<string, unknown>)) {
    cloned.db = sanitizeDbForClient(obj.db as SahlDatabase);
  }
  if (obj.license && typeof obj.license === 'object') {
    cloned.license = sanitizeAppLicenseForClient(obj.license as SahlDatabase['settings']['appLicense']);
  }
  return cloned;
}

function getRequestDeviceContext(req: express.Request) {
  const deviceId = normalizeDeviceId(req.header('X-Sahl-Device-Id'));
  let label = '';
  let platform = '';
  try {
    label = decodeURIComponent(req.header('X-Sahl-Device-Label') || '');
  } catch {
    label = req.header('X-Sahl-Device-Label') || '';
  }
  try {
    platform = decodeURIComponent(req.header('X-Sahl-Device-Platform') || '');
  } catch {
    platform = req.header('X-Sahl-Device-Platform') || '';
  }
  return {
    deviceId,
    label: label.trim() || 'جهاز غير مسمى',
    platform: platform.trim() || 'كمبيوتر / آيباد',
  };
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  app.use('/api', (req, res, next) => {
    const serverHost = getServerHostInfo();
    const clientDevice = getRequestDeviceContext(req);
    const currentDb = ensureDb();
    const deviceStatus = getDeviceProtectionStatus(
      currentDb.settings,
      clientDevice.deviceId,
      serverHost.hostHash,
      { isEphemeralHost: IS_EPHEMERAL }
    );

    res.setHeader('X-Sahl-Storage', STORAGE_MODE);
    res.setHeader('X-Sahl-Instance-Id', INSTANCE_ID);
    res.setHeader('X-Sahl-Host-Matched', deviceStatus.hostMatched ? '1' : '0');
    res.setHeader('X-Sahl-Device-Authorized', deviceStatus.isAuthorized ? '1' : '0');
    res.setHeader('X-Sahl-Host-Label', encodeURIComponent(serverHost.hostLabel));

    const originalJson = res.json.bind(res);
    res.json = ((body?: unknown) => originalJson(sanitizeJsonPayload(body))) as express.Response['json'];

    if (
      IS_EPHEMERAL &&
      req.method !== 'GET' &&
      req.path !== '/backup/restore' &&
      req.path !== '/reset-demo' &&
      req.path !== '/print-view' &&
      !req.path.startsWith('/desktop/') &&
      !req.path.startsWith('/owner/')
    ) {
      const expectedInstance = req.header('X-Sahl-Expected-Instance');
      if (expectedInstance && expectedInstance !== INSTANCE_ID) {
        res.status(409).json({
          code: 'INSTANCE_RESET',
          instanceId: INSTANCE_ID,
          error: 'تمت إعادة مزامنة الخادم، جاري حفظ التعديلات...',
        });
        return;
      }
    }

    if (
      req.method !== 'GET' &&
      req.path !== '/print-view' &&
      !req.path.startsWith('/owner/') &&
      !(IS_EPHEMERAL && req.path === '/backup/restore' && req.header('X-Sahl-Sync') === 'ephemeral')
    ) {
      try {
        assertLicenseActive(currentDb);
        assertDeviceAuthorized(currentDb, clientDevice.deviceId, serverHost.hostHash, {
          isEphemeralHost: IS_EPHEMERAL,
        });
      } catch (err) {
        handleError(res, err);
        return;
      }
    }

    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, storage: STORAGE_MODE, instanceId: INSTANCE_ID });
  });

  const stripUnsafeHtml = (raw: string): string =>
    String(raw || '')
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript:/gi, '');

  app.post('/api/print-view', (req, res) => {
    const rawTitle = String((req.body as Record<string, unknown>)?.title || 'طباعة مستند');
    const safeTitle = rawTitle.replace(/[<>&"]/g, (ch) =>
      ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '&' ? '&amp;' : '&quot;'
    );
    const safeStyles = stripUnsafeHtml(String((req.body as Record<string, unknown>)?.styles || ''));
    const safeHtml = stripUnsafeHtml(String((req.body as Record<string, unknown>)?.html || ''));

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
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
      <button type="button" id="sahlPrintNowBtn" class="sahl-print-btn">طباعة الآن</button>
      <button type="button" id="sahlCloseTabBtn" class="sahl-print-btn-close">إغلاق</button>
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

  app.get('/api/db', (req, res) => {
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
      const lockedShell: SahlDatabase = {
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
        partnerTransactions: [],
      };
      res.json(lockedShell);
      return;
    }

    res.json(db);
  });

  app.get('/api/device/status', (req, res) => {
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
      isEphemeralHost: IS_EPHEMERAL,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    try {
      const db = ensureDb();
      const serverHost = getServerHostInfo();
      const clientDevice = getRequestDeviceContext(req);
      assertDeviceAuthorized(db, clientDevice.deviceId, serverHost.hostHash, {
        isEphemeralHost: IS_EPHEMERAL,
      });
      const { userId, password } = req.body as { userId: string; password: string };
      const user = engineLogin(db, userId, password);
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/owner/license/verify', (req, res) => {
    try {
      const { ownerKey } = (req.body || {}) as { ownerKey?: string };
      const serverHost = getServerHostInfo();
      const clientDevice = getRequestDeviceContext(req);
      const db = ensureDb();
      const result = engineVerifyOwnerLicense(
        db,
        ownerKey || '',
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
        isEphemeralHost: IS_EPHEMERAL,
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/owner/license', (req, res) => {
    try {
      const serverHost = getServerHostInfo();
      const clientDevice = getRequestDeviceContext(req);
      const body = (req.body || {}) as Record<string, unknown>;
      const result = engineUpdateOwnerLicense(
        ensureDb(),
        {
          ...(body as unknown as Parameters<typeof engineUpdateOwnerLicense>[1]),
          currentDeviceId: String(body.currentDeviceId || clientDevice.deviceId || ''),
          currentDeviceLabel: String(body.currentDeviceLabel || clientDevice.label || ''),
          currentDevicePlatform: String(body.currentDevicePlatform || clientDevice.platform || ''),
          currentHostHash: serverHost.hostHash,
          currentHostLabel: serverHost.hostLabel,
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
      const receipt = deviceStatus.isAuthorized && clientDevice.deviceId
        ? signDeviceReceipt(clientDevice.deviceId, serverHost.hostHash)
        : null;
      res.json({
        ...result,
        deviceStatus,
        deviceReceipt: receipt,
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/owner/device/activate', (req, res) => {
    try {
      const serverHost = getServerHostInfo();
      const clientDevice = getRequestDeviceContext(req);
      const body = (req.body || {}) as Record<string, unknown>;
      const targetDeviceId = String(body.deviceId || clientDevice.deviceId || '');
      const result = engineActivateDevice(
        ensureDb(),
        {
          deviceId: targetDeviceId,
          label: String(body.label || clientDevice.label || ''),
          platform: String(body.platform || clientDevice.platform || ''),
          ownerKey: body.ownerKey ? String(body.ownerKey) : undefined,
          activationCode: body.activationCode ? String(body.activationCode) : undefined,
          rebindHost: body.rebindHost !== false,
          currentHostHash: serverHost.hostHash,
          currentHostLabel: serverHost.hostLabel,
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
        deviceReceipt: receipt,
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/owner/device/generate-code', (req, res) => {
    try {
      const body = (req.body || {}) as {
        ownerKey?: string;
        targetDeviceId?: string;
        label?: string;
        preApprove?: boolean;
      };
      const result = engineGenerateDeviceActivationCode(
        ensureDb(),
        {
          ownerKey: body.ownerKey || '',
          targetDeviceId: body.targetDeviceId || '',
          label: body.label,
          preApprove: body.preApprove,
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

  app.post('/api/owner/device/revoke', (req, res) => {
    try {
      const body = (req.body || {}) as { ownerKey?: string; targetDeviceId?: string };
      const result = engineRevokeAuthorizedDevice(
        ensureDb(),
        {
          ownerKey: body.ownerKey || '',
          targetDeviceId: body.targetDeviceId || '',
        },
        process.env.SAHL_OWNER_MASTER_KEY
      );
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.put('/api/settings', (req, res) => {
    try {
      const db = engineUpdateSettings(ensureDb(), req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/item-categories', (req, res) => {
    try {
      const db = engineAddItemCategory(ensureDb(), (req.body as { name?: string })?.name);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/warehouses', (req, res) => {
    try {
      const db = engineSaveWarehouse(ensureDb(), req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/warehouses/:id', (req, res) => {
    try {
      const db = engineDeleteWarehouse(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/safes', (req, res) => {
    try {
      const db = engineSaveSafe(ensureDb(), req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/safes/:id', (req, res) => {
    try {
      const db = engineDeleteSafe(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/settings/reorder', (req, res) => {
    try {
      const { kind, orderedIds } = req.body;
      const db = engineReorderEntities(ensureDb(), kind, orderedIds);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/users', (req, res) => {
    try {
      const db = engineSaveUser(ensureDb(), req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/users/:id', (req, res) => {
    try {
      const db = engineDeleteUser(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/items', (req, res) => {
    try {
      const db = engineSaveItem(ensureDb(), req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/items/import', (req, res) => {
    try {
      const result = engineImportItems(ensureDb(), req.body);
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/items/bulk-prices', (req, res) => {
    try {
      const { updates } = req.body;
      const db = engineBulkUpdatePrices(ensureDb(), updates);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/items/:id', (req, res) => {
    try {
      const db = engineDeleteItem(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/accounts', (req, res) => {
    try {
      const db = engineSaveAccount(ensureDb(), req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/accounts/:id', (req, res) => {
    try {
      const db = engineDeleteAccount(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/invoices', (req, res) => {
    try {
      const result = engineSaveInvoice(ensureDb(), req.body);
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.patch('/api/invoices/:id/tender', (req, res) => {
    try {
      const result = engineUpdateInvoiceTender(ensureDb(), req.params.id, req.body);
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.patch('/api/invoices/:id/due-date', (req, res) => {
    try {
      const result = engineUpdateInvoiceDueDate(
        ensureDb(),
        req.params.id,
        (req.body as { dueDate?: string | null } | undefined)?.dueDate
      );
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/invoices/:id', (req, res) => {
    try {
      const db = engineDeleteInvoice(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/treasury', (req, res) => {
    try {
      const result = engineSaveTreasuryTx(ensureDb(), req.body);
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/treasury/:id', (req, res) => {
    try {
      const db = engineDeleteTreasuryTx(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/stock-operations', (req, res) => {
    try {
      const db = engineSaveStockOperation(ensureDb(), req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/installments', (req, res) => {
    try {
      const db = engineSaveInstallmentContract(ensureDb(), req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/installments/:contractId/pay', (req, res) => {
    try {
      const db = enginePayInstallmentEntry(ensureDb(), req.params.contractId, req.body);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/partners', (req, res) => {
    try {
      const result = engineSavePartner(ensureDb(), req.body);
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/partners/:id', (req, res) => {
    try {
      const db = engineDeletePartner(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/partners/transactions', (req, res) => {
    try {
      const result = engineSavePartnerTransaction(ensureDb(), req.body);
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/partners/transactions/:id', (req, res) => {
    try {
      const db = engineDeletePartnerTransaction(ensureDb(), req.params.id);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/partners/distributions', (req, res) => {
    try {
      const result = engineSavePartnerDistributionBatch(ensureDb(), req.body);
      saveDb(result.db);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/partners/distributions/:batchId', (req, res) => {
    try {
      const db = engineDeletePartnerDistributionBatch(ensureDb(), req.params.batchId);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/backup/restore', (req, res) => {
    try {
      const isEphemeralSync = IS_EPHEMERAL && req.header('X-Sahl-Sync') === 'ephemeral';
      const currentDb = isEphemeralSync ? null : ensureDb();
      const db = engineRestoreBackup(req.body, currentDb);
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/reset-demo', (_req, res) => {
    try {
      const db = engineResetDemo(ensureDb());
      saveDb(db);
      res.json(db);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.get('/api/desktop/info', (_req, res) => {
    const status = getDesktopArtifactsStatus();
    res.json({
      ok: true,
      appVersion: '1.1.0',
      windowsInstallerReady: status.ready,
      exeInstallerAvailable: status.exeInstallerAvailable,
      distReady: status.distReady,
      serverBundleReady: status.serverBundleReady,
      isEphemeralHost: IS_EPHEMERAL,
    });
  });

  const handleDesktopDownload = async (req: express.Request, res: express.Response) => {
    try {
      const serverHost = getServerHostInfo();
      const clientDevice = getRequestDeviceContext(req);
      const currentDb = ensureDb();
      assertLicenseActive(currentDb);
      assertDeviceAuthorized(currentDb, clientDevice.deviceId, serverHost.hostHash, {
        isEphemeralHost: IS_EPHEMERAL,
      });

      const body = (req.body || {}) as {
        includeCurrentData?: boolean;
        format?: 'exe' | 'zip';
        dbSnapshot?: SahlDatabase;
        logoPngBase64?: string;
        brandingSnapshot?: Partial<SahlDatabase['settings']>;
      };
      const includeCurrentData =
        req.method === 'GET'
          ? req.query.includeData !== '0'
          : body.includeCurrentData !== false;

      const requestedFormat =
        req.method === 'GET' ? String(req.query.format || '') : String(body.format || '');
      const useExe = requestedFormat !== 'zip' && hasNsisCompiler();

      let dbForBundle = currentDb;
      if (includeCurrentData && body.dbSnapshot && body.dbSnapshot.settings && Array.isArray(body.dbSnapshot.items)) {
        const normalizedSnapshot = normalizeDb(body.dbSnapshot);
        dbForBundle = {
          ...normalizedSnapshot,
          settings: {
            ...normalizedSnapshot.settings,
            appLicense: currentDb.settings.appLicense
              ? {
                  ...currentDb.settings.appLicense,
                }
              : normalizedSnapshot.settings.appLicense,
          },
        };
      } else if (body.brandingSnapshot) {
        const b = body.brandingSnapshot;
        dbForBundle = {
          ...currentDb,
          settings: {
            ...currentDb.settings,
            ...(b.appName !== undefined ? { appName: String(b.appName || '').trim() } : {}),
            ...(b.appShortName !== undefined ? { appShortName: String(b.appShortName || '').trim() } : {}),
            ...(b.appSubtitle !== undefined ? { appSubtitle: String(b.appSubtitle || '').trim() } : {}),
            ...(b.showLogoLabel !== undefined ? { showLogoLabel: Boolean(b.showLogoLabel) } : {}),
            ...(b.appLogoImage !== undefined ? { appLogoImage: String(b.appLogoImage || '') } : {}),
            ...(b.appLogoIcon !== undefined ? { appLogoIcon: b.appLogoIcon } : {}),
            ...(b.appLogoBgColor !== undefined ? { appLogoBgColor: b.appLogoBgColor } : {}),
          },
        };
      }

      const logoPngBase64 = typeof body.logoPngBase64 === 'string' ? body.logoPngBase64 : undefined;

      if (useExe) {
        const { buffer, filename, asciiFilename } = await buildWindowsSetupExe({
          db: dbForBundle,
          includeCurrentData,
          logoPngBase64,
        });
        res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(filename)}`
        );
        res.setHeader('X-Installer-Filename', encodeURIComponent(filename));
        res.setHeader('Content-Length', String(buffer.length));
        res.send(buffer);
        return;
      }

      const { buffer, filename, asciiFilename } = await buildWindowsInstallerZip({
        db: dbForBundle,
        includeCurrentData,
        logoPngBase64,
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(filename)}`
      );
      res.setHeader('X-Installer-Filename', encodeURIComponent(filename));
      res.setHeader('Content-Length', String(buffer.length));
      res.send(buffer);
    } catch (err) {
      handleError(res, err);
    }
  };

  app.get('/api/desktop/download-windows', handleDesktopDownload);
  app.post('/api/desktop/download-windows', handleDesktopDownload);

  return app;
}
