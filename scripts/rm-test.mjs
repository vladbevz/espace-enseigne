import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1512, height: 945 }, reducedMotion: 'reduce' });
const p = await ctx.newPage(); const logs=[];
p.on('console', m => logs.push(m.type()+': '+m.text())); p.on('pageerror', e => logs.push('pageerror: '+e.message));
await p.goto('http://127.0.0.1:5188/site/', { waitUntil: 'load' });
await p.waitForSelector('#loader.is-done', { timeout: 120000 });
// семплуємо яскравість логотипу 3 с: при RM не має бути мерехтіння (значення монотонні)
const vals = [];
for (let i = 0; i < 30; i++) { vals.push(await p.evaluate(() => +window.__dbg.street.logo.sw.update(performance.now()/1000).toFixed(2))); await p.waitForTimeout(100); }
console.log('logo', vals.join(' '));
await p.evaluate(() => window.__lenis.scrollTo(document.documentElement.scrollHeight * 0.3, { immediate: true, force: true }));
await p.waitForTimeout(1500);
await p.screenshot({ path: 'shots/rm-30.png' });
console.log(logs.filter(l => !l.includes('vite')).join('\n'));
await b.close();
