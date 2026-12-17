import type { CapacitorConfig } from '@capacitor/cli';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let siteUrl = process.env.CINEVAULT_PUBLIC_URL || '';
if (!siteUrl) {
  try { siteUrl = readFileSync(resolve('.env'), 'utf8').match(/^\s*CINEVAULT_PUBLIC_URL\s*=\s*['"]?([^'"\r\n#]+)['"]?\s*$/m)?.[1]?.trim() || ''; } catch {}
}
const parsedUrl = siteUrl ? new URL(siteUrl) : null;
if (parsedUrl && parsedUrl.protocol !== 'https:') {
  throw new Error('CINEVAULT_PUBLIC_URL must use HTTPS.');
}

const config: CapacitorConfig = {
  appId: 'com.cinevault.app',
  appName: 'CineVault',
  webDir: 'www',
  backgroundColor: '#09090d',
  android: { allowMixedContent: false },
  ios: { contentInset: 'automatic' },
  ...(parsedUrl ? { server: { url: parsedUrl.origin, cleartext: false } } : {}),
};

export default config;
