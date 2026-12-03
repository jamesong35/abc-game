// Makes the source images for the iOS app icon and splash screen in assets/,
// from icons/icon-full.svg. Then `npm run assets` makes every size Xcode needs.
import sharp from 'sharp';
import { readFileSync } from 'node:fs';

const full = readFileSync('icons/icon-full.svg');
const rounded = readFileSync('icons/icon.svg');
const BG = '#fff7e6';

// App Store icons must be square with no transparency.
await sharp(full, { density: 300 }).resize(1024, 1024).flatten({ background: '#ffb703' })
  .removeAlpha().png().toFile('assets/icon-only.png');

// Splash: the rounded icon centred on the game's background colour.
const logo = await sharp(rounded, { density: 300 }).resize(640, 640).png().toBuffer();
for (const name of ['splash.png', 'splash-dark.png']) {
  await sharp({ create: { width: 2732, height: 2732, channels: 3, background: BG } })
    .composite([{ input: logo, gravity: 'center' }]).png().toFile(`assets/${name}`);
}
console.log('Wrote assets/icon-only.png, splash.png, splash-dark.png');
