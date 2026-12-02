import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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
  TabScreenType,
  TreasuryTransaction,
  UserAccount,
  WorkspaceTab,
} from '../types/sahl';
import { createSeedDatabase } from '../data/seedData';
import {
  EngineError,
  executeLocalApiMutation,
  type UpdateOwnerLicensePayload,
} from '../shared/sahlEngine';
import {
  getDeviceProtectionStatus,
  getLicenseStatus,
  type DeviceProtectionStatusInfo,
  type LicenseStatusInfo,
} from '../shared/licenseUtils';
import { getReorderAlerts, type ReorderAlertItem } from '../utils/reorderAlerts';
import {
  getClientDeviceInfo,
  getDeviceHeaders,
  saveCachedDeviceReceipt,
  type ClientDeviceInfo,
} from '../utils/deviceIdentity';

const EPHEMERAL_DB_STORAGE_KEY = 'sahl_ephemeral_db_v1';

function readEphemeralDbFromStorage(): SahlDatabase | null {
  try {
    const raw = window.localStorage.getItem(EPHEMERAL_DB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SahlDatabase;
    if (parsed && parsed.settings && Array.isArray(parsed.items)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeEphemeralDbToStorage(nextDb: SahlDatabase): void {
  try {
    window.localStorage.setItem(EPHEMERAL_DB_STORAGE_KEY, JSON.stringify(nextDb));
  } catch {
    // Ignore storage quota errors
  }
}

function clearEphemeralDbFromStorage(): void {
  try {
    window.localStorage.removeItem(EPHEMERAL_DB_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

interface ToastMessage {
  id: number;
  text: string;
  variant: 'success' | 'error' | 'info' | 'warning';
}

interface SahlContextValue {
  db: SahlDatabase | null;
  loading: boolean;
  currentUser: UserAccount | null;
  tabs: WorkspaceTab[];
  activeTabId: string;
  toast: ToastMessage | null;
  showQuickTour: boolean;
  setShowQuickTour: (show: boolean) => void;
  showToast: (text: string, variant?: 'success' | 'error' | 'info' | 'warning') => void;
  reorderAlerts: ReorderAlertItem[];
  activeReorderAlerts: ReorderAlertItem[];
  dismissedAlertCount: number;
  autoOpenAlertsToken: number;
  alertTriggerSource: 'login' | 'stock_change' | null;
  dismissReorderAlert: (itemId: string, currentQty: number) => void;
  resetDismissedReorderAlerts: () => void;
  login: (userId: string, password: string) => Promise<boolean>;
  logout: () => void;
  refreshDb: () => Promise<void>;
  licenseStatus: LicenseStatusInfo;
  deviceStatus: DeviceProtectionStatusInfo;
  currentDeviceInfo: ClientDeviceInfo;
  serverHostLabel: string | null;
  verifyOwnerLicenseKey: (ownerKey: string) => Promise<{ ok: boolean; error?: string }>;
  updateOwnerLicense: (
    payload: UpdateOwnerLicensePayload,
    successMessage?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  activateCurrentDevice: (payload: {
    ownerKey?: string;
    activationCode?: string;
    label?: string;
    rebindHost?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  generateDeviceActivationCode: (payload: {
    ownerKey: string;
    targetDeviceId: string;
    label?: string;
    preApprove?: boolean;
  }) => Promise<{ ok: boolean; activationCode?: string; targetDeviceId?: string; error?: string }>;
  revokeAuthorizedDevice: (payload: {
    ownerKey: string;
    targetDeviceId: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  openTab: (
    screen: TabScreenType,
    title: string,
    payload?: WorkspaceTab['payload'],
    reuseIfSameScreen?: boolean
  ) => void;
  closeTab: (tabId: string) => void;
  setActiveTabId: (tabId: string) => void;
  updateTabTitle: (tabId: string, title: string, payload?: WorkspaceTab['payload']) => void;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  addItemCategory: (name: string) => Promise<void>;
  saveWarehouse: (name: string | undefined, id?: string, isActive?: boolean) => Promise<void>;
  deleteWarehouse: (id: string) => Promise<void>;
  saveSafe: (payload: {
    id?: string;
    name?: string;
    balance?: number;
    commissionPercent?: number;
    minCommission?: number;
    fixedCommission?: number;
    isActive?: boolean;
  }) => Promise<void>;
  deleteSafe: (id: string) => Promise<void>;
  reorderEntities: (kind: 'warehouses' | 'safes' | 'users', orderedIds: string[]) => Promise<void>;
  saveUser: (user: UserAccount) => Promise<void>;
  deleteUser: (id: string) => Promise<void>;
  saveItem: (item: Item) => Promise<void>;
  bulkUpdatePrices: (
    updates: Array<{
      id: string;
      salePrice: number;
      salePrice2?: number;
      salePrice3?: number;
      minPrice?: number;
      discountPercent?: number;
    }>
  ) => Promise<void>;
  importItems: (payload: {
    items: Array<Partial<Item> & { name: string; initialStock?: number }>;
    warehouseId: string;
    duplicateMode: 'skip' | 'update' | 'create_new';
    updateStockOnMatch: boolean;
  }) => Promise<{ addedCount: number; updatedCount: number; skippedCount: number; totalProcessed: number }>;
  deleteItem: (id: string) => Promise<void>;
  saveAccount: (account: Account) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  saveInvoice: (invoice: Invoice) => Promise<Invoice | null>;
  updateInvoiceTender: (invoiceId: string, tenderedAmount: number, changeAmount: number) => Promise<Invoice | null>;
  updateInvoiceDueDate: (invoiceId: string, dueDate: string | null) => Promise<Invoice | null>;
  deleteInvoice: (id: string) => Promise<void>;
  saveTreasuryTx: (tx: TreasuryTransaction) => Promise<TreasuryTransaction | null>;
  deleteTreasuryTx: (id: string) => Promise<void>;
  saveStockOperation: (op: StockOperation) => Promise<void>;
  saveInstallmentContract: (contract: InstallmentContract) => Promise<void>;
  payInstallmentEntry: (contractId: string, entryId: string, amount: number, safeId: string) => Promise<void>;
  savePartner: (partner: Partial<Partner>) => Promise<Partner>;
  deletePartner: (id: string) => Promise<void>;
  savePartnerTransaction: (payload: {
    partnerId: string;
    type: PartnerTransactionType;
    date: string;
    amount: number;
    equityBeforeTx: number;
    totalSharesBeforeTx: number;
    sharePriceAtTx: number;
    safeId?: string;
    postToSafe?: boolean;
    notes?: string;
  }) => Promise<PartnerTransaction>;
  deletePartnerTransaction: (id: string) => Promise<void>;
  savePartnerDistributionBatch: (payload: {
    date: string;
    batchTitle: string;
    safeId?: string;
    postToSafe?: boolean;
    notes?: string;
    items: Array<{
      partnerId: string;
      amount: number;
      expectedSharePercent?: number;
      expectedAmount?: number;
    }>;
  }) => Promise<string>;
  deletePartnerDistributionBatch: (batchId: string) => Promise<void>;
  restoreBackup: (backup: SahlDatabase) => Promise<void>;
  resetDemoData: () => Promise<void>;
}

const SahlContext = createContext<SahlContextValue | null>(null);

const INITIAL_START_TAB: WorkspaceTab = {
  id: 'tab-start',
  title: 'ابدأ',
  screen: 'start',
  closable: false,
};

export function SahlProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<SahlDatabase | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [tabs, setTabs] = useState<WorkspaceTab[]>([INITIAL_START_TAB]);
  const [activeTabId, setActiveTabId] = useState<string>('tab-start');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [showQuickTour, setShowQuickTour] = useState(false);
  const [dismissedAlerts, setDismissedAlerts] = useState<Record<string, number>>({});
  const [autoOpenAlertsToken, setAutoOpenAlertsToken] = useState(0);
  const [alertTriggerSource, setAlertTriggerSource] = useState<'login' | 'stock_change' | null>(null);
  const storageModeRef = useRef<'disk' | 'ephemeral' | 'offline'>('disk');
  const serverInstanceIdRef = useRef<string | null>(null);
  const dbRef = useRef<SahlDatabase | null>(null);
  const [currentDeviceInfo] = useState<ClientDeviceInfo>(() => getClientDeviceInfo());
  const [serverHostMatched, setServerHostMatched] = useState<boolean>(true);
  const [serverHostLabel, setServerHostLabel] = useState<string | null>(null);

  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  const updateServerHeaders = useCallback((res: Response) => {
    const mode = res.headers.get('X-Sahl-Storage');
    if (mode === 'ephemeral' || mode === 'disk') {
      storageModeRef.current = mode;
    }
    const instId = res.headers.get('X-Sahl-Instance-Id');
    if (instId) {
      serverInstanceIdRef.current = instId;
    }
    const hostMatchedHeader = res.headers.get('X-Sahl-Host-Matched');
    if (hostMatchedHeader === '0' || hostMatchedHeader === '1') {
      setServerHostMatched(hostMatchedHeader === '1');
    }
    const hostLabelHeader = res.headers.get('X-Sahl-Host-Label');
    if (hostLabelHeader) {
      try {
        setServerHostLabel(decodeURIComponent(hostLabelHeader));
      } catch {
        setServerHostLabel(hostLabelHeader);
      }
    }
  }, []);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const licenseStatus = useMemo(
    () => getLicenseStatus(db?.settings, nowMs),
    [db?.settings, nowMs]
  );

  const deviceStatus = useMemo<DeviceProtectionStatusInfo>(() => {
    const base = getDeviceProtectionStatus(db?.settings, currentDeviceInfo.deviceId);
    if (!serverHostMatched && db?.settings?.appLicense?.hostBindingEnabled) {
      return {
        ...base,
        isAuthorized: false,
        reason: 'host_mismatch',
        hostMatched: false,
        deviceMatched: false,
        message:
          'تم اكتشاف نقل أو نسخ البرنامج إلى جهاز كمبيوتر مختلف عن الجهاز المرخص له. لا يمكن تشغيل هذه النسخة إلا بتفعيل صاحب التطبيق.',
      };
    }
    return base;
  }, [db?.settings, currentDeviceInfo.deviceId, serverHostMatched]);

  useEffect(() => {
    const lic = db?.settings?.appLicense;
    if (!lic?.enabled || lic.forceLocked || !lic.expiresAt) return;
    const expiryMs = Date.parse(lic.expiresAt);
    const remaining = expiryMs - Date.now();
    const intervalMs = remaining <= 120_000 ? 1000 : 15_000;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);
    const onWake = () => setNowMs(Date.now());
    window.addEventListener('focus', onWake);
    document.addEventListener('visibilitychange', onWake);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onWake);
      document.removeEventListener('visibilitychange', onWake);
    };
  }, [db?.settings?.appLicense]);

  useEffect(() => {
    if (currentUser && (licenseStatus.isLocked || !deviceStatus.isAuthorized)) {
      setCurrentUser(null);
      setAlertTriggerSource(null);
      setAutoOpenAlertsToken(0);
      setTabs([INITIAL_START_TAB]);
      setActiveTabId('tab-start');
      setToast({
        id: Date.now(),
        text: !deviceStatus.isAuthorized ? deviceStatus.message : licenseStatus.lockMessage,
        variant: 'error',
      });
    }
  }, [
    currentUser,
    licenseStatus.isLocked,
    licenseStatus.lockMessage,
    deviceStatus.isAuthorized,
    deviceStatus.message,
  ]);

  const syncEphemeralToServer = useCallback(
    async (snapshot: SahlDatabase): Promise<boolean> => {
      try {
        const restoreRes = await fetch('/api/backup/restore', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Sahl-Sync': 'ephemeral',
            ...getDeviceHeaders(),
          },
          body: JSON.stringify(snapshot),
        });
        updateServerHeaders(restoreRes);
        return restoreRes.ok;
      } catch {
        return false;
      }
    },
    [updateServerHeaders]
  );

  const showToast = useCallback(
    (text: string, variant: 'success' | 'error' | 'info' | 'warning' = 'success') => {
      const id = Date.now();
      setToast({ id, text, variant });
      setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, variant === 'warning' ? 4500 : 3200);
    },
    []
  );

  const reorderAlerts = useMemo(
    () => getReorderAlerts(db, currentUser),
    [db, currentUser]
  );

  const activeReorderAlerts = useMemo(
    () =>
      reorderAlerts.filter((al) => {
        const dismissedAtQty = dismissedAlerts[al.item.id];
        if (dismissedAtQty === undefined) return true;
        // Auto-wake alert if stock dropped further since dismissal
        return al.totalQty < dismissedAtQty;
      }),
    [reorderAlerts, dismissedAlerts]
  );

  const dismissedAlertCount = Math.max(0, reorderAlerts.length - activeReorderAlerts.length);

  const dismissReorderAlert = useCallback((itemId: string, currentQty: number) => {
    setDismissedAlerts((prev) => ({ ...prev, [itemId]: currentQty }));
  }, []);

  const resetDismissedReorderAlerts = useCallback(() => {
    setDismissedAlerts({});
  }, []);

  const refreshDb = useCallback(async () => {
    try {
      const res = await fetch('/api/db', {
        headers: getDeviceHeaders(),
      });
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || !ct.includes('application/json')) {
        throw new Error('Failed to load database');
      }
      updateServerHeaders(res);
      const data = (await res.json()) as SahlDatabase;

      const serverAuthorized = res.headers.get('X-Sahl-Device-Authorized') !== '0';
      if (storageModeRef.current === 'ephemeral' && serverAuthorized) {
        const localSnapshot = readEphemeralDbFromStorage();
        if (localSnapshot) {
          setDb(localSnapshot);
          await syncEphemeralToServer(localSnapshot);
          return;
        }
      }
      setDb(data);
    } catch {
      storageModeRef.current = 'offline';
      const localSnapshot = readEphemeralDbFromStorage();
      if (localSnapshot) {
        setDb(localSnapshot);
      } else {
        const seed = createSeedDatabase();
        writeEphemeralDbToStorage(seed);
        setDb((prev) => prev || seed);
      }
    } finally {
      setLoading(false);
    }
  }, [syncEphemeralToServer, updateServerHeaders]);

  useEffect(() => {
    refreshDb();
  }, [refreshDb]);

  const login = useCallback(
    async (userId: string, password: string) => {
      const finishLogin = (loggedUser: UserAccount) => {
        setDismissedAlerts({});
        setCurrentUser(loggedUser);
        setTabs([INITIAL_START_TAB]);
        setActiveTabId('tab-start');

        const activeDb = dbRef.current || db;
        const loginAlerts = getReorderAlerts(activeDb, loggedUser);
        const autoShow = activeDb?.settings.showReorderAlertOnLogin !== false;
        if (loginAlerts.length > 0 && autoShow) {
          setAlertTriggerSource('login');
          setAutoOpenAlertsToken(Date.now());
          const loginAlertMsg =
            loginAlerts.length === 1
              ? `تنبيه حد الطلب عند تسجيل الدخول: الصنف "${loginAlerts[0].item.name}" وصل رصيده إلى ${loginAlerts[0].totalQty} (حد الطلب: ${loginAlerts[0].minQuantity})`
              : `تنبيه حد الطلب عند تسجيل الدخول: يوجد ${loginAlerts.length} أصناف وصلت إلى حد الطلب وتحتاج إعادة تعبئة`;
          showToast(loginAlertMsg, 'warning');
        } else {
          setAlertTriggerSource(null);
        }
        return true;
      };

      const tryLocalFallbackLogin = (): boolean => {
        const activeDb = dbRef.current || db;
        if (!activeDb) return false;
        const currentLicense = getLicenseStatus(activeDb.settings);
        if (currentLicense.isLocked) {
          showToast(currentLicense.lockMessage, 'error');
          return false;
        }
        const localUser = activeDb.users.find((u) => u.id === userId);
        if (!localUser) {
          showToast('المستخدم غير موجود', 'error');
          return false;
        }
        if (localUser.isActive === false) {
          showToast('هذا المستخدم غير نشط', 'error');
          return false;
        }
        if ((localUser.password || '') !== (password || '')) {
          showToast('كلمة السر غير صحيحة', 'error');
          return false;
        }
        storageModeRef.current = 'offline';
        return finishLogin(localUser);
      };

      if (storageModeRef.current === 'offline') {
        return tryLocalFallbackLogin();
      }

      try {
        const doLoginRequest = () => {
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            ...getDeviceHeaders(),
          };
          if (storageModeRef.current === 'ephemeral' && serverInstanceIdRef.current) {
            headers['X-Sahl-Expected-Instance'] = serverInstanceIdRef.current;
          }
          return fetch('/api/auth/login', {
            method: 'POST',
            headers,
            body: JSON.stringify({ userId, password }),
          });
        };

        const safeJson = async (response: Response) => {
          const ct = response.headers.get('content-type') || '';
          if (!ct.includes('application/json')) return null;
          try {
            return await response.json();
          } catch {
            return null;
          }
        };

        let res = await doLoginRequest();
        updateServerHeaders(res);
        let data = await safeJson(res);

        if (res.status === 409 && data?.code === 'INSTANCE_RESET') {
          const snapshot = dbRef.current || readEphemeralDbFromStorage();
          if (snapshot) {
            await syncEphemeralToServer(snapshot);
            res = await doLoginRequest();
            updateServerHeaders(res);
            data = await safeJson(res);
          }
        }

        const hasServerHeader = Boolean(res.headers.get('X-Sahl-Storage'));
        if (res.status >= 500 || res.status === 409 || (!hasServerHeader && res.status === 404) || !data) {
          if (tryLocalFallbackLogin()) return true;
          showToast('تعذر الاتصال بالخادم لتسجيل الدخول', 'error');
          return false;
        }

        if (!res.ok) {
          showToast(data.error || 'فشل تسجيل الدخول', 'error');
          return false;
        }

        return finishLogin(data.user);
      } catch {
        if (tryLocalFallbackLogin()) return true;
        showToast('تعذر تسجيل الدخول', 'error');
        return false;
      }
    },
    [db, showToast, syncEphemeralToServer, updateServerHeaders]
  );

  const logout = useCallback(() => {
    setCurrentUser(null);
    setAlertTriggerSource(null);
    setAutoOpenAlertsToken(0);
    setTabs([INITIAL_START_TAB]);
    setActiveTabId('tab-start');
  }, []);

  const openTab = useCallback(
    (
      screen: TabScreenType,
      title: string,
      payload?: WorkspaceTab['payload'],
      reuseIfSameScreen = false
    ) => {
      setTabs((prev) => {
        if (reuseIfSameScreen) {
          const existing = prev.find(
            (t) =>
              t.screen === screen &&
              (!payload?.reportType || t.payload?.reportType === payload.reportType) &&
              (!payload?.stockOpType || t.payload?.stockOpType === payload.stockOpType)
          );
          if (existing) {
            setActiveTabId(existing.id);
            if (payload) {
              return prev.map((t) =>
                t.id === existing.id
                  ? { ...t, payload: { ...t.payload, ...payload } }
                  : t
              );
            }
            return prev;
          }
        }
        const newTab: WorkspaceTab = {
          id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title,
          screen,
          closable: screen !== 'start',
          payload,
        };
        setActiveTabId(newTab.id);
        return [...prev, newTab];
      });
    },
    []
  );

  const closeTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        const target = prev.find((t) => t.id === tabId);
        if (!target || !target.closable) return prev;
        const idx = prev.findIndex((t) => t.id === tabId);
        const nextTabs = prev.filter((t) => t.id !== tabId);
        if (activeTabId === tabId) {
          const fallback = nextTabs[Math.max(0, idx - 1)] || nextTabs[0];
          if (fallback) setActiveTabId(fallback.id);
        }
        return nextTabs;
      });
    },
    [activeTabId]
  );

  const updateTabTitle = useCallback((tabId: string, title: string, payload?: WorkspaceTab['payload']) => {
    setTabs((prev) =>
      prev.map((t) => (t.id === tabId ? { ...t, title, payload: payload ? { ...t.payload, ...payload } : t.payload } : t))
    );
  }, []);

  const apiMutate = useCallback(
    async (url: string, method: string, body?: unknown, successMsg?: string): Promise<any> => {
      const activeDb = dbRef.current || db;
      const prevAlerts = getReorderAlerts(activeDb, currentUser);
      const prevAlertMap = new Map(prevAlerts.map((a) => [a.item.id, a]));

      const finalizeSuccess = (data: Record<string, unknown> | SahlDatabase, isLocalMode: boolean) => {
        const nextDb = ((data as { db?: SahlDatabase }).db ? (data as { db: SahlDatabase }).db : data) as SahlDatabase;
        dbRef.current = nextDb;
        setDb(nextDb);

        if (isLocalMode || storageModeRef.current === 'ephemeral' || storageModeRef.current === 'offline') {
          if (url === '/api/reset-demo') {
            clearEphemeralDbFromStorage();
            if (storageModeRef.current === 'offline') {
              writeEphemeralDbToStorage(nextDb);
            }
          } else {
            writeEphemeralDbToStorage(nextDb);
          }
        }

        const shouldCheckStockAlerts =
          url.startsWith('/api/invoices') ||
          url.startsWith('/api/stock-operations') ||
          url.startsWith('/api/items');

        if (shouldCheckStockAlerts) {
          const nextAlerts = getReorderAlerts(nextDb, currentUser);
          const newlyTriggered = nextAlerts.filter((al) => {
            const prev = prevAlertMap.get(al.item.id);
            if (!prev) return true;
            return al.totalQty < prev.totalQty;
          });

          if (newlyTriggered.length > 0) {
            setAlertTriggerSource('stock_change');
            setAutoOpenAlertsToken(Date.now());
            const alertMsg =
              newlyTriggered.length === 1
                ? `تنبيه حد الطلب: الصنف "${newlyTriggered[0].item.name}" وصل رصيده إلى ${newlyTriggered[0].totalQty} (حد الطلب: ${newlyTriggered[0].minQuantity})`
                : `تنبيه حد الطلب: ${newlyTriggered.length} أصناف وصلت إلى حد الطلب وتحتاج إعادة تعبئة`;
            if (successMsg) {
              showToast(`${successMsg} — ${alertMsg}`, 'warning');
            } else {
              showToast(alertMsg, 'warning');
            }
            return data;
          }
        }

        if (successMsg) showToast(successMsg, 'success');
        return data;
      };

      const runLocalFallback = () => {
        const baseDb = activeDb || readEphemeralDbFromStorage() || createSeedDatabase();
        try {
          const result = executeLocalApiMutation(baseDb, url, method, body);
          return finalizeSuccess(result as Record<string, unknown> | SahlDatabase, true);
        } catch (err) {
          const msg = err instanceof EngineError ? err.message : 'حدث خطأ أثناء الحفظ';
          showToast(msg, 'error');
          throw err;
        }
      };

      if (storageModeRef.current === 'offline') {
        return runLocalFallback();
      }

      const executeRequest = () => {
        const headers: Record<string, string> = {
          ...getDeviceHeaders(),
        };
        if (body) headers['Content-Type'] = 'application/json';
        if (
          storageModeRef.current === 'ephemeral' &&
          serverInstanceIdRef.current &&
          url !== '/api/backup/restore' &&
          url !== '/api/reset-demo'
        ) {
          headers['X-Sahl-Expected-Instance'] = serverInstanceIdRef.current;
        }
        return fetch(url, {
          method,
          headers,
          body: body ? JSON.stringify(body) : undefined,
        });
      };

      const safeJson = async (response: Response) => {
        const ct = response.headers.get('content-type') || '';
        if (!ct.includes('application/json')) return null;
        try {
          return await response.json();
        } catch {
          return null;
        }
      };

      let res: Response;
      let data: Record<string, unknown> | null;
      try {
        res = await executeRequest();
        updateServerHeaders(res);
        data = await safeJson(res);

        if (res.status === 409 && data?.code === 'INSTANCE_RESET') {
          const snapshot = dbRef.current || readEphemeralDbFromStorage();
          if (snapshot) {
            await syncEphemeralToServer(snapshot);
            res = await executeRequest();
            updateServerHeaders(res);
            data = await safeJson(res);
          }
        }
      } catch {
        storageModeRef.current = 'offline';
        return runLocalFallback();
      }

      const hasServerHeader = Boolean(res.headers.get('X-Sahl-Storage'));
      if (res.status >= 500 || res.status === 409 || (!hasServerHeader && res.status === 404) || !data) {
        storageModeRef.current = 'offline';
        return runLocalFallback();
      }

      if (!res.ok) {
        const errMsg = String(data.error || 'حدث خطأ أثناء الحفظ');
        showToast(errMsg, 'error');
        throw new Error(errMsg);
      }

      return finalizeSuccess(data, false);
    },
    [db, currentUser, showToast, syncEphemeralToServer, updateServerHeaders]
  );

  const updateSettings = useCallback(
    async (partial: Partial<AppSettings>) => {
      await apiMutate('/api/settings', 'PUT', partial, 'تم الحفظ');
    },
    [apiMutate]
  );

  const addItemCategory = useCallback(
    async (name: string) => {
      await apiMutate('/api/item-categories', 'POST', { name }, 'تمت إضافة التصنيف');
    },
    [apiMutate]
  );

  const saveWarehouse = useCallback(
    async (name: string | undefined, id?: string, isActive?: boolean) => {
      await apiMutate('/api/warehouses', 'POST', { id, name, isActive }, 'تم حفظ المخزن');
    },
    [apiMutate]
  );

  const deleteWarehouse = useCallback(
    async (id: string) => {
      await apiMutate(`/api/warehouses/${id}`, 'DELETE', undefined, 'تم حذف المخزن');
    },
    [apiMutate]
  );

  const saveSafe = useCallback(
    async (payload: {
      id?: string;
      name?: string;
      balance?: number;
      commissionPercent?: number;
      minCommission?: number;
      fixedCommission?: number;
      isActive?: boolean;
    }) => {
      await apiMutate('/api/safes', 'POST', payload, 'تم حفظ طريقة السداد / الخزينة');
    },
    [apiMutate]
  );

  const deleteSafe = useCallback(
    async (id: string) => {
      await apiMutate(`/api/safes/${id}`, 'DELETE', undefined, 'تم حذف الخزينة');
    },
    [apiMutate]
  );

  const reorderEntities = useCallback(
    async (kind: 'warehouses' | 'safes' | 'users', orderedIds: string[]) => {
      await apiMutate('/api/settings/reorder', 'POST', { kind, orderedIds });
    },
    [apiMutate]
  );

  const saveUser = useCallback(
    async (user: UserAccount) => {
      const nextDb = (await apiMutate('/api/users', 'POST', user, 'تم حفظ بيانات المستخدم')) as SahlDatabase;
      if (currentUser && currentUser.id === user.id) {
        const updated = nextDb.users.find((u) => u.id === user.id);
        if (updated) setCurrentUser(updated);
      }
    },
    [apiMutate, currentUser]
  );

  const deleteUser = useCallback(
    async (id: string) => {
      await apiMutate(`/api/users/${id}`, 'DELETE', undefined, 'تم حذف المستخدم');
    },
    [apiMutate]
  );

  const saveItem = useCallback(
    async (item: Item) => {
      await apiMutate('/api/items', 'POST', item, 'تم حفظ الصنف');
    },
    [apiMutate]
  );

  const bulkUpdatePrices = useCallback(
    async (
      updates: Array<{
        id: string;
        salePrice: number;
        salePrice2?: number;
        salePrice3?: number;
        minPrice?: number;
        discountPercent?: number;
      }>
    ) => {
      await apiMutate('/api/items/bulk-prices', 'POST', { updates }, 'تم تعديل الأسعار بنجاح');
    },
    [apiMutate]
  );

  const importItems = useCallback(
    async (payload: {
      items: Array<Partial<Item> & { name: string; initialStock?: number }>;
      warehouseId: string;
      duplicateMode: 'skip' | 'update' | 'create_new';
      updateStockOnMatch: boolean;
    }) => {
      const res = await apiMutate('/api/items/import', 'POST', payload);
      return res.summary as {
        addedCount: number;
        updatedCount: number;
        skippedCount: number;
        totalProcessed: number;
      };
    },
    [apiMutate]
  );

  const deleteItem = useCallback(
    async (id: string) => {
      await apiMutate(`/api/items/${id}`, 'DELETE', undefined, 'تم حذف الصنف');
    },
    [apiMutate]
  );

  const saveAccount = useCallback(
    async (account: Account) => {
      await apiMutate('/api/accounts', 'POST', account, 'تم حفظ الحساب');
    },
    [apiMutate]
  );

  const deleteAccount = useCallback(
    async (id: string) => {
      await apiMutate(`/api/accounts/${id}`, 'DELETE', undefined, 'تم حذف الحساب');
    },
    [apiMutate]
  );

  const saveInvoice = useCallback(
    async (invoice: Invoice): Promise<Invoice | null> => {
      try {
        const res = await apiMutate('/api/invoices', 'POST', invoice, 'تم الحفظ');
        return res.savedInvoice as Invoice;
      } catch {
        return null;
      }
    },
    [apiMutate]
  );

  const updateInvoiceTender = useCallback(
    async (invoiceId: string, tenderedAmount: number, changeAmount: number): Promise<Invoice | null> => {
      try {
        const res = await apiMutate(`/api/invoices/${invoiceId}/tender`, 'PATCH', {
          tenderedAmount,
          changeAmount,
        });
        return res.savedInvoice as Invoice;
      } catch {
        return null;
      }
    },
    [apiMutate]
  );

  const updateInvoiceDueDate = useCallback(
    async (invoiceId: string, dueDate: string | null): Promise<Invoice | null> => {
      try {
        const res = await apiMutate(
          `/api/invoices/${invoiceId}/due-date`,
          'PATCH',
          { dueDate },
          'تم تحديث موعد الاستحقاق'
        );
        return res.savedInvoice as Invoice;
      } catch {
        return null;
      }
    },
    [apiMutate]
  );

  const deleteInvoice = useCallback(
    async (id: string) => {
      await apiMutate(`/api/invoices/${id}`, 'DELETE', undefined, 'تم حذف الفاتورة');
    },
    [apiMutate]
  );

  const saveTreasuryTx = useCallback(
    async (tx: TreasuryTransaction): Promise<TreasuryTransaction | null> => {
      try {
        const res = await apiMutate('/api/treasury', 'POST', tx, 'تم الحفظ');
        return res.savedTx as TreasuryTransaction;
      } catch {
        return null;
      }
    },
    [apiMutate]
  );

  const deleteTreasuryTx = useCallback(
    async (id: string) => {
      await apiMutate(`/api/treasury/${id}`, 'DELETE', undefined, 'تم حذف الحركة');
    },
    [apiMutate]
  );

  const saveStockOperation = useCallback(
    async (op: StockOperation) => {
      await apiMutate('/api/stock-operations', 'POST', op, 'تم تنفيذ العملية المخزنية بنجاح');
    },
    [apiMutate]
  );

  const saveInstallmentContract = useCallback(
    async (contract: InstallmentContract) => {
      await apiMutate('/api/installments', 'POST', contract, 'تم حفظ عقد التقسيط');
    },
    [apiMutate]
  );

  const payInstallmentEntry = useCallback(
    async (contractId: string, entryId: string, amount: number, safeId: string) => {
      await apiMutate(
        `/api/installments/${contractId}/pay`,
        'POST',
        { entryId, amount, safeId, username: currentUser?.username || 'مدير النظام' },
        'تم تحصيل القسط وإضافته للخزينة'
      );
    },
    [apiMutate, currentUser]
  );

  const savePartner = useCallback(
    async (partner: Partial<Partner>): Promise<Partner> => {
      const res = await apiMutate('/api/partners', 'POST', partner, 'تم حفظ بيانات الشريك');
      return res.savedPartner as Partner;
    },
    [apiMutate]
  );

  const deletePartner = useCallback(
    async (id: string) => {
      await apiMutate(`/api/partners/${id}`, 'DELETE', undefined, 'تم حذف الشريك');
    },
    [apiMutate]
  );

  const savePartnerTransaction = useCallback(
    async (payload: {
      partnerId: string;
      type: PartnerTransactionType;
      date: string;
      amount: number;
      equityBeforeTx: number;
      totalSharesBeforeTx: number;
      sharePriceAtTx: number;
      safeId?: string;
      postToSafe?: boolean;
      notes?: string;
    }): Promise<PartnerTransaction> => {
      const res = await apiMutate(
        '/api/partners/transactions',
        'POST',
        { ...payload, username: currentUser?.username || 'مدير النظام' },
        'تم تسجيل حركة الشريك بنجاح'
      );
      return res.savedTx as PartnerTransaction;
    },
    [apiMutate, currentUser]
  );

  const deletePartnerTransaction = useCallback(
    async (id: string) => {
      await apiMutate(`/api/partners/transactions/${id}`, 'DELETE', undefined, 'تم حذف الحركة');
    },
    [apiMutate]
  );

  const savePartnerDistributionBatch = useCallback(
    async (payload: {
      date: string;
      batchTitle: string;
      safeId?: string;
      postToSafe?: boolean;
      notes?: string;
      items: Array<{
        partnerId: string;
        amount: number;
        expectedSharePercent?: number;
        expectedAmount?: number;
      }>;
    }): Promise<string> => {
      const res = await apiMutate(
        '/api/partners/distributions',
        'POST',
        { ...payload, username: currentUser?.username || 'مدير النظام' },
        'تم تسجيل دفعة توزيع الأرباح بنجاح'
      );
      return String(res.batchId || '');
    },
    [apiMutate, currentUser]
  );

  const deletePartnerDistributionBatch = useCallback(
    async (batchId: string) => {
      await apiMutate(
        `/api/partners/distributions/${batchId}`,
        'DELETE',
        undefined,
        'تم حذف دفعة التوزيع وعكس أثرها على الخزينة'
      );
    },
    [apiMutate]
  );

  const restoreBackup = useCallback(
    async (backup: SahlDatabase) => {
      await apiMutate('/api/backup/restore', 'POST', backup, 'تم استرجاع النسخة الاحتياطية بنجاح');
    },
    [apiMutate]
  );

  const resetDemoData = useCallback(async () => {
    await apiMutate('/api/reset-demo', 'POST', undefined, 'تمت استعادة البيانات الافتراضية');
  }, [apiMutate]);

  const verifyOwnerLicenseKey = useCallback(
    async (ownerKey: string): Promise<{ ok: boolean; error?: string }> => {
      const baseDb = dbRef.current || db || readEphemeralDbFromStorage() || createSeedDatabase();
      const runLocal = () => {
        try {
          executeLocalApiMutation(baseDb, '/api/owner/license/verify', 'POST', { ownerKey });
          return { ok: true };
        } catch (err) {
          return {
            ok: false,
            error: err instanceof EngineError ? err.message : 'كلمة سر مالك التطبيق غير صحيحة',
          };
        }
      };

      if (storageModeRef.current === 'offline') {
        return runLocal();
      }

      try {
        const res = await fetch('/api/owner/license/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getDeviceHeaders() },
          body: JSON.stringify({ ownerKey }),
        });
        updateServerHeaders(res);
        const ct = res.headers.get('content-type') || '';
        const data = ct.includes('application/json') ? await res.json() : null;
        const hasServerHeader = Boolean(res.headers.get('X-Sahl-Storage'));
        if (res.status >= 500 || (!hasServerHeader && res.status === 404) || !data) {
          storageModeRef.current = 'offline';
          return runLocal();
        }
        if (!res.ok) {
          return { ok: false, error: String(data.error || 'كلمة سر مالك التطبيق غير صحيحة') };
        }
        return { ok: true };
      } catch {
        storageModeRef.current = 'offline';
        return runLocal();
      }
    },
    [db, updateServerHeaders]
  );

  const updateOwnerLicense = useCallback(
    async (
      payload: UpdateOwnerLicensePayload,
      successMessage = 'تم تحديث صلاحية التطبيق وحماية النسخ بنجاح'
    ): Promise<{ ok: boolean; error?: string }> => {
      try {
        const data = await apiMutate('/api/owner/license', 'POST', payload, successMessage);
        if (data?.deviceReceipt) {
          saveCachedDeviceReceipt(String(data.deviceReceipt));
        }
        setServerHostMatched(true);
        setNowMs(Date.now());
        await refreshDb();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'تعذر تحديث صلاحية التطبيق',
        };
      }
    },
    [apiMutate, refreshDb]
  );

  const activateCurrentDevice = useCallback(
    async (payload: {
      ownerKey?: string;
      activationCode?: string;
      label?: string;
      rebindHost?: boolean;
    }): Promise<{ ok: boolean; error?: string }> => {
      try {
        const data = await apiMutate(
          '/api/owner/device/activate',
          'POST',
          {
            deviceId: currentDeviceInfo.deviceId,
            label: payload.label || currentDeviceInfo.defaultLabel,
            platform: currentDeviceInfo.platform,
            ownerKey: payload.ownerKey,
            activationCode: payload.activationCode,
            rebindHost: payload.rebindHost !== false,
          },
          'تم تفعيل هذا الجهاز بنجاح'
        );
        if (data?.deviceReceipt) {
          saveCachedDeviceReceipt(String(data.deviceReceipt));
        }
        setServerHostMatched(true);
        await refreshDb();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'تعذر تفعيل الجهاز',
        };
      }
    },
    [apiMutate, currentDeviceInfo, refreshDb]
  );

  const generateDeviceActivationCode = useCallback(
    async (payload: {
      ownerKey: string;
      targetDeviceId: string;
      label?: string;
      preApprove?: boolean;
    }): Promise<{ ok: boolean; activationCode?: string; targetDeviceId?: string; error?: string }> => {
      try {
        const data = await apiMutate(
          '/api/owner/device/generate-code',
          'POST',
          payload,
          'تم توليد كود تفعيل الجهاز بنجاح'
        );
        return {
          ok: true,
          activationCode: String(data?.activationCode || ''),
          targetDeviceId: String(data?.targetDeviceId || payload.targetDeviceId),
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'تعذر توليد كود التفعيل',
        };
      }
    },
    [apiMutate]
  );

  const revokeAuthorizedDevice = useCallback(
    async (payload: { ownerKey: string; targetDeviceId: string }): Promise<{ ok: boolean; error?: string }> => {
      try {
        await apiMutate('/api/owner/device/revoke', 'POST', payload, 'تم إلغاء صلاحية الجهاز');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'تعذر إلغاء صلاحية الجهاز',
        };
      }
    },
    [apiMutate]
  );

  return (
    <SahlContext.Provider
      value={{
        db,
        loading,
        currentUser,
        tabs,
        activeTabId,
        toast,
        showQuickTour,
        setShowQuickTour,
        showToast,
        reorderAlerts,
        activeReorderAlerts,
        dismissedAlertCount,
        autoOpenAlertsToken,
        alertTriggerSource,
        dismissReorderAlert,
        resetDismissedReorderAlerts,
        login,
        logout,
        refreshDb,
        licenseStatus,
        deviceStatus,
        currentDeviceInfo,
        serverHostLabel,
        verifyOwnerLicenseKey,
        updateOwnerLicense,
        activateCurrentDevice,
        generateDeviceActivationCode,
        revokeAuthorizedDevice,
        openTab,
        closeTab,
        setActiveTabId,
        updateTabTitle,
        updateSettings,
        addItemCategory,
        saveWarehouse,
        deleteWarehouse,
        saveSafe,
        deleteSafe,
        reorderEntities,
        saveUser,
        deleteUser,
        saveItem,
        bulkUpdatePrices,
        importItems,
        deleteItem,
        saveAccount,
        deleteAccount,
        saveInvoice,
        updateInvoiceTender,
        updateInvoiceDueDate,
        deleteInvoice,
        saveTreasuryTx,
        deleteTreasuryTx,
        saveStockOperation,
        saveInstallmentContract,
        payInstallmentEntry,
        savePartner,
        deletePartner,
        savePartnerTransaction,
        deletePartnerTransaction,
        savePartnerDistributionBatch,
        deletePartnerDistributionBatch,
        restoreBackup,
        resetDemoData,
      }}
    >
      {children}
    </SahlContext.Provider>
  );
}

export function useSahl() {
  const ctx = useContext(SahlContext);
  if (!ctx) throw new Error('useSahl must be used inside SahlProvider');
  return ctx;
}
