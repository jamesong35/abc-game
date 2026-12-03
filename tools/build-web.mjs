// Copies the game's files into www/ for the iOS app (Capacitor's webDir).
// Leaves out the dev-only folders (tools/, voice-samples/) and the service
// worker, which the app doesn't use.
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'www');
const items = ['index.html', 'manifest.webmanifest', 'css', 'js', 'audio', 'icons', 'fonts'];

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const item of items) {
  const src = join(root, item);
  if (!existsSync(src)) throw new Error(`Missing ${item}`);
  cpSync(src, join(out, item), { recursive: true, filter: (p) => !p.endsWith('.DS_Store') });
}
console.log(`Copied ${items.join(', ')} to www/`);
