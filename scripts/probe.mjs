// Діагностика стану сцени в конкретній точці скролу: node scripts/probe.mjs <секція 1-6> <частка 0-1> "<js>"
import { chromium } from 'playwright-core';
const [sec, frac, code, shot] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'msedge', headless: !process.env.HEADED, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.env.DGPU ? ['--force_high_performance_gpu'] : [])] });
const p = await b.newPage({ viewport: { width: 1512, height: 945 } });
const logs = [];
p.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
p.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await p.goto('http://127.0.0.1:5188/site/?fps&hq' + (process.env.Q || ''), { waitUntil: 'load' });
await p.waitForSelector('#loader.is-done', { timeout: 120000 });
await p.waitForTimeout(1500);
await p.evaluate(([k, f]) => {
  const secs = [...document.querySelectorAll('.sec')]; const vh = innerHeight;
  const ends = secs.map((s) => s.offsetTop + s.offsetHeight - vh);
  const a = k === 0 ? 0 : ends[k - 1], bb = ends[k];
  window.__lenis.scrollTo(a + (bb - a) * f, { immediate: true, force: true });
}, [Number(sec) - 1, Number(frac)]);
await p.waitForTimeout(2200);
if (code) console.log(await p.evaluate(code));
if (shot) await p.screenshot({ path: shot });
console.log(logs.filter((l) => !l.includes('vite')).join('\n'));
await b.close();
