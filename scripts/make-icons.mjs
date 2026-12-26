/**
 * Draws the Android artwork the brand kit has no ready-made sizes for: the
 * adaptive icon layers, the notification icon and the launch screens.
 * Run it after changing the mark:  npm run icons
 *
 * Copied from the brand kit, not drawn here: the PWA icons in public/icons/,
 * and ic_launcher.png and ic_launcher_round.png in the mipmap folders.
 *
 * Needs Playwright's Chromium (`npx playwright install chromium` if missing).
 * It is a one-off design tool, so it is not a project dependency.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const INK = '#12302E';
const DAWN = '#F2F5F1';
const SUNRISE = '#F2B632';

/** The sun in a 100 box, the same drawing as src/components/brand/SunMark.tsx. */
const mark = ({ lit = 4, base = DAWN } = {}) =>
  Array.from({ length: 12 }, (_, i) => {
    const outer = i < lit ? 47 : 42;
    return `<rect x="45.5" y="${50 - outer}" width="9" height="${outer - 27}" rx="1.6" fill="${i < lit ? SUNRISE : base}" transform="rotate(${30 * i} 50 50)"/>`;
  }).join('');

/** Adaptive icon layer: 108dp, with the mark inside the 66dp safe zone, placed as in the brand kit. */
const layer = (rays) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 432 432"><g transform="translate(82.72 82.72) scale(2.6655)">${rays}</g></svg>`;

/** Notification icon: one flat colour on transparent, as Android requires. */
const notification = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="5 5 90 90">${mark({ lit: 0, base: '#fff' })}</svg>`;

/** The brand kit's stacked logo (mark above the name), drawn in a 190.2 x 158.4 box. */
const lockup = readFileSync(new URL('./lockup-stacked-ondark.svg', import.meta.url), 'utf8')
  .replace(/^<svg[^>]*>|<\/svg>\s*$/g, '');

const splash = (w, h) => {
  const scale = (Math.min(w, h) * 0.5) / 190.2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="${INK}"/>
    <g transform="translate(${(w - 190.2 * scale) / 2} ${(h - 158.4 * scale) / 2}) scale(${scale})">${lockup}</g>
  </svg>`;
};

const RES = 'android/app/src/main/res';
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const jobs = [];
for (const [d, k] of Object.entries(densities)) {
  jobs.push([`${RES}/mipmap-${d}/ic_launcher_foreground.png`, 108 * k, layer(mark())]);
  // Android 13+ "themed icons" colour this layer themselves.
  jobs.push([`${RES}/mipmap-${d}/ic_launcher_monochrome.png`, 108 * k, layer(mark({ lit: 0, base: '#000' }))]);
  jobs.push([`${RES}/drawable-${d}/ic_stat_memorise.png`, 24 * k, notification]);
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
  const [w, h] = Array.isArray(size) ? size : [size, size];
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${w}px;height:${h}px}</style>${svg}`);
  await page.screenshot({ path: file, omitBackground: true });
}
await browser.close();
console.log(`Wrote ${jobs.length} icons.`);
