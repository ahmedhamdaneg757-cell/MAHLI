import os from 'os';
import crypto from 'crypto';
import { sha256Hex } from '../shared/licenseUtils';

export interface ServerHostInfo {
  hostHash: string;
  hostLabel: string;
}

export function getServerHostInfo(): ServerHostInfo {
  const hostname = os.hostname() || 'unknown-host';
  const platform = os.platform();
  const arch = os.arch();
  const nets = os.networkInterfaces();
  const macs: string[] = [];

  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const info of entries) {
      if (!info.internal && info.mac && info.mac !== '00:00:00:00:00:00') {
        macs.push(info.mac.toLowerCase());
      }
    }
  }
  const uniqueMacs = Array.from(new Set(macs)).sort();
  const rawSignature = [
    process.env.SAHL_HOST_ID || '',
    hostname,
    platform,
    arch,
    uniqueMacs.join(','),
  ].join('|');

  const hostHash = sha256Hex(`SAHL_HOST_BIND_V1::${rawSignature}`);
  const platformName =
    platform === 'win32'
      ? 'Windows'
      : platform === 'darwin'
        ? 'macOS'
        : platform === 'linux'
          ? 'Linux'
          : platform;
  const hostLabel = `${hostname} (${platformName} ${arch})`;
  return { hostHash, hostLabel };
}

const RUNTIME_SIGNING_SECRET =
  process.env.SAHL_LICENSE_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

export function signDeviceReceipt(deviceId: string, hostHash: string): string {
  const payload = `${deviceId}::${hostHash}::SAHL_VERIFIED_DEVICE`;
  return crypto.createHmac('sha256', RUNTIME_SIGNING_SECRET).update(payload).digest('hex');
}
