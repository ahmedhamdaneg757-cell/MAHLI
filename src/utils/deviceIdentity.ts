const DEVICE_ID_STORAGE_KEY = 'sahl_device_id_v1';
const DEVICE_RECEIPT_STORAGE_KEY = 'sahl_device_receipt_v1';
const IDB_NAME = 'sahl_device_vault';
const IDB_STORE = 'identity';

export interface ClientDeviceInfo {
  deviceId: string;
  platform: string;
  defaultLabel: string;
}

function detectDevicePlatform(): { code: string; platform: string; defaultLabel: string } {
  if (typeof navigator === 'undefined') {
    return { code: 'PC', platform: 'كمبيوتر', defaultLabel: 'جهاز كمبيوتر' };
  }
  const ua = navigator.userAgent || '';
  const isIPad =
    /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIPad) {
    return { code: 'IPAD', platform: 'آيباد (iPadOS)', defaultLabel: 'جهاز آيباد' };
  }
  if (/iPhone|iPod/i.test(ua)) {
    return { code: 'IOS', platform: 'آيفون (iOS)', defaultLabel: 'جهاز iOS' };
  }
  if (/Android/i.test(ua)) {
    const isTablet = !/Mobile/i.test(ua);
    return {
      code: isTablet ? 'TAB' : 'AND',
      platform: isTablet ? 'تابلت أندرويد' : 'أندرويد',
      defaultLabel: isTablet ? 'تابلت أندرويد' : 'جهاز أندرويد',
    };
  }
  if (/Windows/i.test(ua)) {
    return { code: 'PC', platform: 'كمبيوتر Windows', defaultLabel: 'كمبيوتر Windows' };
  }
  if (/Macintosh/i.test(ua)) {
    return { code: 'MAC', platform: 'كمبيوتر Mac', defaultLabel: 'كمبيوتر Mac' };
  }
  return { code: 'PC', platform: 'كمبيوتر', defaultLabel: 'جهاز كمبيوتر' };
}

function generateDeviceId(prefix: string): string {
  const randomBytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(randomBytes);
  } else {
    for (let i = 0; i < 6; i++) randomBytes[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(randomBytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `${prefix}-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

function writeIdbDeviceId(deviceId: string): void {
  if (typeof indexedDB === 'undefined') return;
  try {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      try {
        const tx = req.result.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(deviceId, DEVICE_ID_STORAGE_KEY);
      } catch {
        // Ignore IDB errors
      }
    };
  } catch {
    // Ignore IDB errors
  }
}

export async function restoreDeviceIdFromVault(): Promise<string> {
  const current = getClientDeviceInfo().deviceId;
  if (typeof indexedDB === 'undefined') return current;
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        try {
          const tx = req.result.transaction(IDB_STORE, 'readonly');
          const getReq = tx.objectStore(IDB_STORE).get(DEVICE_ID_STORAGE_KEY);
          getReq.onsuccess = () => {
            const stored = typeof getReq.result === 'string' ? getReq.result.trim() : '';
            if (stored && stored !== current) {
              try {
                window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, stored);
              } catch {
                // Ignore
              }
              resolve(stored);
            } else {
              writeIdbDeviceId(current);
              resolve(current);
            }
          };
          getReq.onerror = () => resolve(current);
        } catch {
          resolve(current);
        }
      };
      req.onerror = () => resolve(current);
    } catch {
      resolve(current);
    }
  });
}

export function getClientDeviceInfo(): ClientDeviceInfo {
  const { code, platform, defaultLabel } = detectDevicePlatform();
  let deviceId = '';
  try {
    deviceId = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY) || '';
  } catch {
    deviceId = '';
  }
  if (!deviceId || !/^[A-Z0-9-]{8,40}$/.test(deviceId)) {
    deviceId = generateDeviceId(code);
    try {
      window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId);
    } catch {
      // Ignore storage error
    }
    writeIdbDeviceId(deviceId);
  }
  return { deviceId, platform, defaultLabel };
}

export function getDeviceHeaders(): Record<string, string> {
  const info = getClientDeviceInfo();
  const safeLabel = encodeURIComponent(info.defaultLabel);
  const safePlatform = encodeURIComponent(info.platform);
  return {
    'X-Sahl-Device-Id': info.deviceId,
    'X-Sahl-Device-Label': safeLabel,
    'X-Sahl-Device-Platform': safePlatform,
  };
}

export function saveCachedDeviceReceipt(receipt: string | null): void {
  try {
    if (!receipt) {
      window.localStorage.removeItem(DEVICE_RECEIPT_STORAGE_KEY);
    } else {
      window.localStorage.setItem(DEVICE_RECEIPT_STORAGE_KEY, receipt);
    }
  } catch {
    // Ignore
  }
}

export function getCachedDeviceReceipt(): string | null {
  try {
    return window.localStorage.getItem(DEVICE_RECEIPT_STORAGE_KEY);
  } catch {
    return null;
  }
}
