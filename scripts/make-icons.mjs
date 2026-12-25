/**
 * Draws the app icon once (as SVG) and renders every size the PWA and the
 * Android app need. Run it after changing the icon:  npm run icons
 *
 * Needs Playwright's Chromium (`npx playwright install chromium` if missing).
 * It is a one-off design tool, so it is not a project dependency.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const TEAL = '#12302E';
const GOLD = '#F2B632';
const GOLD_LIGHT = '#F7CF70';

/** The mark: an open book with two sound arcs, drawn in a 512 box. */
const mark = (color1 = GOLD, color2 = GOLD_LIGHT) => `
  <path d="M256 196 C214 168 158 160 112 170 V352 C158 342 214 350 256 378 Z" fill="${color1}"/>
  <path d="M256 196 C298 168 354 160 400 170 V352 C354 342 298 350 256 378 Z" fill="${color2}"/>
  <path d="M222 132 a48 48 0 0 1 68 0" fill="none" stroke="${color1}" stroke-width="16" stroke-linecap="round"/>
  <path d="M196 104 a84 84 0 0 1 120 0" fill="none" stroke="${color1}" stroke-width="16" stroke-linecap="round" opacity=".6"/>`;

/** scale < 1 leaves padding around the mark (maskable / adaptive icons crop the edges). */
const icon = ({ bg = TEAL, radius = 0, scale = 1, color1, color2 } = {}) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  ${bg ? `<rect width="512" height="512" rx="${radius}" fill="${bg}"/>` : ''}
  <g transform="translate(256 256) scale(${scale}) translate(-256 -246)">${mark(color1, color2)}</g>
</svg>`;

const splash = (w, h) => {
  const size = Math.min(w, h) * 0.32;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="${TEAL}"/>
    <g transform="translate(${(w - size) / 2} ${(h - size) / 2}) scale(${size / 512})">${mark()}</g>
  </svg>`;
};

const RES = 'android/app/src/main/res';
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const jobs = [
  ['public/icons/icon.svg', null, icon({ radius: 112 })],
  ['public/icons/icon-192.png', 192, icon({ radius: 42 })],
  ['public/icons/icon-512.png', 512, icon({ radius: 112 })],
  ['public/icons/icon-maskable-512.png', 512, icon({ scale: 0.72 })],
  ['public/icons/apple-touch-icon.png', 180, icon({ scale: 0.85 })],
];
for (const [d, k] of Object.entries(densities)) {
  jobs.push([`${RES}/mipmap-${d}/ic_launcher.png`, 48 * k, icon({ radius: 96, scale: 0.85 })]);
  jobs.push([`${RES}/mipmap-${d}/ic_launcher_round.png`, 48 * k, icon({ radius: 256, scale: 0.78 })]);
  // Adaptive icon foreground: 108dp, with the mark inside the 66dp safe zone.
  jobs.push([`${RES}/mipmap-${d}/ic_launcher_foreground.png`, 108 * k, icon({ bg: null, scale: 0.55 })]);
  // Notification icon: white on transparent, as Android requires.
  jobs.push([`${RES}/drawable-${d}/ic_stat_memorise.png`, 24 * k, icon({ bg: null, scale: 1.1, color1: '#fff', color2: '#fff' })]);
}
const splashSizes = {
  mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920],
};
for (const [d, [w, h]] of Object.entries(splashSizes)) {
  jobs.push([`${RES}/drawable-port-${d}/splash.png`, [w, h], splash(w, h)]);
  jobs.push([`${RES}/drawable-land-${d}/splash.png`, [h, w], splash(h, w)]);
}
jobs.push([`${RES}/drawable/splash.png`, [480, 320], splash(480, 320)]);

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, size, svg] of jobs) {
  mkdirSync(dirname(file), { recursive: true });
  if (!size) { writeFileSync(file, svg.trim() + '\n'); continue; }
  const [w, h] = Array.isArray(size) ? size : [size, size];
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${w}px;height:${h}px}</style>${svg}`);
  await page.screenshot({ path: file, omitBackground: true });
}
await browser.close();
console.log(`Wrote ${jobs.length} icons.`);
