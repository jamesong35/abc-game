// Makes every app icon from one design: "ABC" above two of the game's pets
// on a glowing yellow background. The pets are drawn by the game's own art
// code (js/creature-art.js), so they always match what kids see in the app.
//
// Writes icons/icon.svg and icons/icon-full.svg, the web icons in icons/, and
// the iOS sources in assets/. Then `npm run assets` makes every size Xcode needs.
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
import { creatureSVG } from '../js/creature-art.js';
import { LETTER_SET } from '../js/creatures.js';

const BG = '#fff7e6';      // the game's background, for the splash screen
const EDGE = '#ffc300';    // the icon's outer yellow, also its flat fallback

// A pet from the game, centred on (x, y), `size` wide, tilted `rot` degrees.
function pet(id, x, y, size, rot) {
  const svg = creatureSVG(LETTER_SET.byId(id))
    .replace('<svg ', `<svg x="${-size / 2}" y="${-size / 2}" width="${size}" height="${size}" `);
  return `<g transform="translate(${x} ${y}) rotate(${rot})">${svg}</g>`;
}

// "ABC" in the home screen's colours, with a white outline and soft shadow.
const LETTERS = [['A', '#ef476f', 122, -8], ['B', '#219ebc', 256, 0], ['C', '#fb8500', 390, 8]];
const letters = `<g font-family="Arial Rounded MT Bold, Arial, sans-serif" font-weight="900" font-size="200" text-anchor="middle">${
  LETTERS.map(([L, fill, x, rot]) => {
    const turn = `rotate(${rot} ${x} 165)`;
    return `<text x="${x}" y="223" fill="#000" fill-opacity="0.13" transform="${turn}">${L}</text>`
      + `<text x="${x}" y="215" fill="${fill}" stroke="#fff" stroke-width="10" paint-order="stroke" stroke-linejoin="round" transform="${turn}">${L}</text>`;
  }).join('')}</g>`;

const art = letters + pet('embit', 150, 350, 280, -6) + pet('twinklet', 366, 356, 270, 8);

// rx rounds the corners (for browsers); scale shrinks the art (for maskable icons).
function iconSVG({ rx = 0, scale = 1 } = {}) {
  const fit = scale === 1 ? art : `<g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${art}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><radialGradient id="bg" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="#fff176"/><stop offset="1" stop-color="${EDGE}"/></radialGradient></defs>
<rect width="512" height="512"${rx ? ` rx="${rx}"` : ''} fill="url(#bg)"/>
${fit}
</svg>
`;
}

const full = iconSVG();
const rounded = iconSVG({ rx: 112 });
writeFileSync('icons/icon-full.svg', full);
writeFileSync('icons/icon.svg', rounded);

const render = (svg, size) => sharp(Buffer.from(svg), { density: 300 }).resize(size, size);

// App Store and Apple touch icons must be square with no transparency.
await render(full, 1024).flatten({ background: EDGE }).removeAlpha().png().toFile('assets/icon-only.png');
await render(full, 180).flatten({ background: EDGE }).removeAlpha().png().toFile('icons/apple-touch-icon.png');

// Web icons: rounded ones, and a maskable one with the art inside the safe zone.
await render(rounded, 192).png().toFile('icons/icon-192.png');
await render(rounded, 512).png().toFile('icons/icon-512.png');
await render(iconSVG({ scale: 0.8 }), 512).flatten({ background: EDGE }).removeAlpha().png().toFile('icons/icon-maskable-512.png');

// Splash: the rounded icon centred on the game's background colour.
const logo = await render(rounded, 640).png().toBuffer();
for (const name of ['splash.png', 'splash-dark.png']) {
  await sharp({ create: { width: 2732, height: 2732, channels: 3, background: BG } })
    .composite([{ input: logo, gravity: 'center' }]).png().toFile(`assets/${name}`);
}
console.log('Wrote icons/icon.svg, icon-full.svg, the web PNGs, and assets/icon-only.png, splash.png, splash-dark.png');
