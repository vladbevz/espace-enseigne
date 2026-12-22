// Тест наведення/кліку по вивісці: node scripts/click-test.mjs
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1512, height: 945 } });
await p.goto('http://127.0.0.1:5188/site/', { waitUntil: 'load' });
await p.waitForSelector('#loader.is-done', { timeout: 120000 });
await p.waitForTimeout(1000);
await p.evaluate(() => { const s=[...document.querySelectorAll('.sec')]; const vh=innerHeight; const e=s.map(x=>x.offsetTop+x.offsetHeight-vh); window.__lenis.scrollTo(e[0]+(e[1]-e[0])*0.5,{immediate:true,force:true}); });
await p.waitForTimeout(2500);
const st = () => p.evaluate(() => window.__dbg.street.signs.filter(s=>s.id==='optique').map(s=>({hover:+s.hover.toFixed(2),user:s.user,value:+s.value.toFixed(2)}))[0]);
console.log('before', JSON.stringify(await st()));
await p.mouse.move(200, 480); await p.mouse.move(215, 470); await p.waitForTimeout(800);
console.log('hover ', JSON.stringify(await st()), await p.evaluate(()=>document.body.style.cursor));
await p.mouse.click(215, 470); await p.waitForTimeout(800);
console.log('click ', JSON.stringify(await st()));
await p.mouse.click(215, 470); await p.waitForTimeout(1500);
console.log('click2', JSON.stringify(await st()));
await b.close();
