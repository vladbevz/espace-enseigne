// Перевірка: відкриває сайт у Edge 1512×945, проходить усі 6 секцій вниз і вгору,
// робить скриншоти на початку/в середині/в кінці кожної, збирає консоль і fps.
// Запуск: node scripts/shoot.mjs [url] [--headed] [--only=2]
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const url = process.argv.find((a) => a.startsWith('http')) || 'http://127.0.0.1:5188/site/?fps';
const headed = process.argv.includes('--headed');
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').split('=')[1];
const out = 'shots';
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  channel: 'msedge',
  headless: !headed,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader=false', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1512, height: 945 } });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));
await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('#loader.is-done', { timeout: 120000 });
await page.waitForTimeout(3500);

const gl = await page.evaluate(() => {
  const c = document.createElement('canvas').getContext('webgl2');
  const d = c && c.getExtension('WEBGL_debug_renderer_info');
  return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown';
});
console.log('GPU:', gl);

const ranges = await page.evaluate(() => {
  const secs = [...document.querySelectorAll('.sec')];
  const vh = innerHeight;
  const ends = secs.map((s) => s.offsetTop + s.offsetHeight - vh);
  return secs.map((s, k) => [k === 0 ? 0 : ends[k - 1], ends[k]]);
});

async function go(y, wait = 1800) {
  await page.evaluate((yy) => window.__lenis.scrollTo(yy, { immediate: true, force: true }), y);
  await page.waitForTimeout(wait);
}
const fpsSamples = [];
const points = [['start', 0.02], ['mid', 0.5], ['end', 0.97]];
for (let k = 0; k < ranges.length; k++) {
  if (only && String(k + 1) !== only) continue;
  const [a, b] = ranges[k];
  for (const [nm, p] of points) {
    await go(a + (b - a) * p, k === 0 && nm === 'start' ? 2500 : 1900);
    await page.screenshot({ path: `${out}/s${k + 1}-${nm}.png` });
    fpsSamples.push([`s${k + 1}-${nm}`, await page.evaluate(() => window.__fps())]);
  }
}
// назад угору — перевірка реверсу
if (!only) {
  for (let k = ranges.length - 1; k >= 0; k--) {
    const [a, b] = ranges[k];
    await go(a + (b - a) * 0.5, 1500);
    await page.screenshot({ path: `${out}/rev-s${k + 1}.png` });
  }
}
console.log('fps:', JSON.stringify(fpsSamples));
console.log('console:\n' + logs.join('\n'));
await browser.close();
