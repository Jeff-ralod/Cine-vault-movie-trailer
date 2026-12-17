const fs = require('node:fs/promises');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'public');
const target = path.join(root, 'www');
async function main() {
  let siteUrl = process.env.CINEVAULT_PUBLIC_URL || '';
  if (!siteUrl) {
    try {
      const envText = await fs.readFile(path.join(root, '.env'), 'utf8');
      siteUrl = envText.match(/^\s*CINEVAULT_PUBLIC_URL\s*=\s*['"]?([^'"\r\n#]+)['"]?\s*$/m)?.[1]?.trim() || '';
    } catch {}
  }
  if (!siteUrl) throw new Error('Set CINEVAULT_PUBLIC_URL in .env or your shell to the deployed HTTPS CineVault address before preparing a native app.');
  const parsed = new URL(siteUrl);
  if (parsed.protocol !== 'https:') throw new Error('CINEVAULT_PUBLIC_URL must use HTTPS.');

  await fs.rm(target, { recursive: true, force: true });
  await fs.cp(source, target, { recursive: true });
  await fs.writeFile(path.join(target, 'app-runtime.js'), `window.CV_API_BASE = ${JSON.stringify(`${parsed.origin}/api`)};\n`, 'utf8');
  console.log(`Prepared the shared CineVault mobile bundle for ${parsed.origin}.`);
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
