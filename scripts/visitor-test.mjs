// Тест вивіски відвідувача: node scripts/visitor-test.mjs
// Вводить контрольні назви в усіх трьох стилях і знімає кадр фасаду.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1512, height: 945 } });
const logs = [];
p.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
p.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await p.goto('http://127.0.0.1:5188/site/?fps', { waitUntil: 'load' });
await p.waitForSelector('#loader.is-done', { timeout: 120000 });
await p.waitForTimeout(1200);
await p.evaluate(() => window.__lenis.scrollTo(document.documentElement.scrollHeight, { immediate: true, force: true }));
await p.waitForTimeout(2500);

const cases = [
  ['chez-zoe', 'Chez Zoé', 'boitiers'],
  ['oeuf', "L'Œuf & Co", 'neon'],
  ['long', 'Boulangerie Gérôme', 'caisson'],          // 18 символів
  ['toolong', 'Pâtisserie Françoise & fils', 'boitiers'], // має обрізатися до 18
  ['empty', '', 'neon'],
];
for (const [id, text, style] of cases) {
  await p.click(`.tour [data-style="${style}"]`);
  await p.fill('#shopname', '');
  if (text) await p.type('#shopname', text, { delay: 15 });
  else await p.dispatchEvent('#shopname', 'input');
  await p.waitForTimeout(2600);
  const v = await p.evaluate(() => ({ value: document.querySelector('#shopname').value, count: document.querySelector('#count').textContent }));
  console.log(id, style, JSON.stringify(v));
  await p.screenshot({ path: `shots/visitor-${id}.png` });
}
console.log(logs.filter((l) => !l.includes('vite')).join('\n'));
await b.close();
