// Процедурні текстури (canvas): вапняк, тиньк, бруківка, тротуарні плити, жалюзі віконниць,
// черепиця, смугасте полотно маркізи, маска калюж. Жодних стокових зображень.
import * as THREE from 'three';

// ---------- шум ----------
function hash(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}
function vnoise(x, y, s, period) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const P = period || 1e9;
  const a = hash(((xi % P) + P) % P, ((yi % P) + P) % P, s);
  const b = hash((((xi + 1) % P) + P) % P, ((yi % P) + P) % P, s);
  const c = hash(((xi % P) + P) % P, (((yi + 1) % P) + P) % P, s);
  const d = hash((((xi + 1) % P) + P) % P, (((yi + 1) % P) + P) % P, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// fBm, що тайлиться з періодом base (у клітинках найнижчої октави)
function fbm(x, y, s, base, oct = 4) {
  let sum = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(x * f, y * f, s + i * 17, base * f);
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function tex(c, { srgb = true, repeat = 1, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// Карта нормалей з карти висот (оператор Собеля), з тайлінгом
function normalFromHeight(hgt, w, h, strength = 2) {
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const H = (x, y) => hgt[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x - 1, y) - H(x - 1, y + 1)) * strength;
      const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1) - H(x - 1, y - 1) - 2 * H(x, y - 1) - H(x + 1, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      img.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// ---------- вапняк: кладка з блоків, тайл 4 × 4 м ----------
export function limestone() {
  const S = 512, M = S / 4; // 128 px = 1 м
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  const hgt = new Float32Array(S * S);
  // ряди блоків
  const rows = [];
  let y = 0, r = 0;
  while (y < S) {
    const hh = Math.round(M * (0.44 + hash(r, 1, 5) * 0.1));
    rows.push([y, Math.min(S, y + hh), r]);
    y += hh;
    r++;
  }
  rows[rows.length - 1][1] = S;
  for (const [y0, y1, ri] of rows) {
    // межі блоків у ряду; останній блок закінчується рівно на S, щоб текстура тайлилась
    let x = -Math.round(hash(ri, 2, 9) * M * 0.6);
    const starts = [];
    let k = 0;
    while (x < S) {
      starts.push(x);
      x += Math.round(M * (0.75 + hash(ri, k++, 3) * 0.6));
    }
    while (starts.length > 1 && starts[starts.length - 1] > S + starts[0] - M * 0.3) starts.pop();
    starts.push(S + starts[0], S * 2);
    for (let yy = y0; yy < y1; yy++) {
      let bi = 0;
      for (let xx = 0; xx < S; xx++) {
        while (xx >= starts[bi + 1]) bi++;
        const bx0 = starts[bi];
        const lx = xx - bx0;
        const ly = yy - y0;
        const bw = starts[bi + 1] - bx0;
        const joint = Math.min(lx, bw - lx, ly, y1 - y0 - ly);
        const j = joint < 1.6 ? 0 : joint < 3 ? 0.6 : 1;
        const tint = 0.94 + hash(ri, bi, 11) * 0.1;
        const n = fbm(xx / 32, yy / 32, 4, S / 32, 4);
        const pit = hash(xx, yy, 21) > 0.985 ? 0.82 : 1;
        const v = (0.8 + n * 0.22) * tint * pit * (j === 0 ? 0.8 : j < 1 ? 0.92 : 1);
        const i = (yy * S + xx) * 4;
        img.data[i] = Math.min(255, v * 238);
        img.data[i + 1] = Math.min(255, v * 228);
        img.data[i + 2] = Math.min(255, v * 210);
        img.data[i + 3] = 255;
        hgt[yy * S + xx] = j === 0 ? 0 : j < 1 ? 0.5 : 0.8 + n * 0.2;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = tex(c);
  map.repeat.set(0.25, 0.25);
  const nrm = tex(normalFromHeight(hgt, S, S, 1.6), { srgb: false });
  nrm.repeat.set(0.25, 0.25);
  return { map, normalMap: nrm };
}

// ---------- тиньк: плями, патьоки, тайл 4 × 4 м ----------
export function plaster() {
  const S = 256;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n = fbm(x / 32, y / 32, 7, S / 32, 5);
      const streak = fbm(x / 6, y / 64, 13, S / 6, 2);
      const v = 0.8 + n * 0.3 - Math.max(0, streak - 0.62) * 0.5;
      const i = (y * S + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.min(255, v * 235);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = tex(c);
  map.repeat.set(0.25, 0.25);
  return { map };
}

// ---------- бруківка (pavés): тайл 2 × 2 м ----------
export function cobbles() {
  const S = 512, M = S / 2;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  const rc = canvas(S, S);
  const rctx = rc.getContext('2d');
  const rimg = rctx.createImageData(S, S);
  const hgt = new Float32Array(S * S);
  const rowH = M * 0.125;
  for (let y = 0; y < S; y++) {
    const row = Math.floor(y / rowH);
    const ly = y - row * rowH;
    const off = hash(row, 0, 3) * M * 0.2;
    for (let x = 0; x < S; x++) {
      const sx = (x + off + S) % S;
      const colW = M * 0.16;
      const col = Math.floor(sx / colW);
      const lx = sx - col * colW;
      const ex = Math.min(lx, colW - lx) / (colW * 0.5);
      const ey = Math.min(ly, rowH - ly) / (rowH * 0.5);
      const e = Math.min(ex, ey);
      const dome = Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.min(1, e * 2.2), 2)));
      const n = fbm(x / 16, y / 16, 31, S / 16, 3);
      const tint = 0.75 + hash(row, col, 41) * 0.5;
      const joint = e < 0.12;
      const v = joint ? 0.25 + n * 0.1 : (0.55 + n * 0.35) * tint * (0.8 + dome * 0.2);
      const i = (y * S + x) * 4;
      img.data[i] = Math.min(255, v * 120);
      img.data[i + 1] = Math.min(255, v * 112);
      img.data[i + 2] = Math.min(255, v * 104);
      img.data[i + 3] = 255;
      const r = joint ? 0.95 : 0.28 + n * 0.3; // мокрий камінь гладенький, шви шорсткі
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = r * 255;
      rimg.data[i + 3] = 255;
      hgt[y * S + x] = joint ? 0 : dome * 0.9 + n * 0.1;
    }
  }
  ctx.putImageData(img, 0, 0);
  rctx.putImageData(rimg, 0, 0);
  const map = tex(c, { aniso: 8 });
  const roughnessMap = tex(rc, { srgb: false, aniso: 8 });
  const normalMap = tex(normalFromHeight(hgt, S, S, 3), { srgb: false, aniso: 8 });
  for (const t of [map, roughnessMap, normalMap]) t.repeat.set(0.5, 0.5);
  return { map, roughnessMap, normalMap };
}

// ---------- тротуарні плити 0,6 × 0,4 м: тайл 2,4 × 2,4 м ----------
export function slabs() {
  const S = 256, M = S / 2.4;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const cx = x / (M * 0.6), cy = y / (M * 0.4);
      const fx = cx - Math.floor(cx), fy = cy - Math.floor(cy);
      const j = Math.min(fx, 1 - fx) * M * 0.6 < 1 || Math.min(fy, 1 - fy) * M * 0.4 < 1;
      const n = fbm(x / 24, y / 24, 51, S / 24, 4);
      const t = 0.85 + hash(Math.floor(cx), Math.floor(cy), 52) * 0.2;
      const v = j ? 0.45 : (0.75 + n * 0.3) * t;
      const i = (y * S + x) * 4;
      img.data[i] = Math.min(255, v * 220);
      img.data[i + 1] = Math.min(255, v * 210);
      img.data[i + 2] = Math.min(255, v * 196);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = tex(c);
  map.repeat.set(1 / 2.4, 1 / 2.4);
  return { map };
}

// ---------- жалюзі віконниць: горизонтальні ламелі, крок 6 см ----------
export function louvres() {
  const S = 128;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, S / 8);
  g.addColorStop(0, '#5a5a5a');
  g.addColorStop(0.15, '#ffffff');
  g.addColorStop(0.75, '#cfcfcf');
  g.addColorStop(1, '#3c3c3c');
  ctx.fillStyle = g;
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.translate(0, (i * S) / 8);
    ctx.fillRect(0, 0, S, S / 8);
    ctx.restore();
  }
  // легкі потертості фарби
  const img = ctx.getImageData(0, 0, S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = fbm(x / 16, y / 16, 61, S / 16, 3);
    const i = (y * S + x) * 4;
    const k = 0.85 + n * 0.25;
    img.data[i] *= k; img.data[i + 1] *= k; img.data[i + 2] *= k;
  }
  ctx.putImageData(img, 0, 0);
  const map = tex(c);
  map.repeat.set(2.1, 2.1); // 1 м / 8 ламелей ≈ 6 см
  return { map };
}

// ---------- черепиця «canal» ----------
export function tiles() {
  const S = 128;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x / S) * 5;
    const fu = u - Math.floor(u);
    const ridge = Math.sin(fu * Math.PI);
    const course = ((y / S) * 3) % 1;
    const lip = course > 0.9 ? 0.6 : 1;
    const n = fbm(x / 12, y / 12, 71, S / 12, 3);
    const t = 0.8 + hash(Math.floor(u), Math.floor((y / S) * 3), 72) * 0.3;
    const v = (0.45 + ridge * 0.55) * lip * t * (0.85 + n * 0.3);
    const i = (y * S + x) * 4;
    img.data[i] = Math.min(255, v * 235);
    img.data[i + 1] = Math.min(255, v * 205);
    img.data[i + 2] = Math.min(255, v * 185);
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const map = tex(c);
  map.repeat.set(1, 1);
  return { map };
}

// ---------- смугасте полотно маркізи (червоний / кремовий) ----------
export function awningStripes() {
  const c = canvas(128, 16);
  const ctx = c.getContext('2d');
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#efe4cf' : '#ffffff';
    ctx.fillRect(i * 32, 0, 32, 16);
  }
  const map = tex(c);
  map.repeat.set(1 / 0.9, 1); // смуга 22,5 см
  return { map };
}

// ---------- освітлене вікно: тепле світло, фіранка, силует меблів ----------
export function litWindow() {
  const c = canvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 40, 4, 64, 64, 90);
  g.addColorStop(0, '#fff1d6');
  g.addColorStop(0.5, '#c98d52');
  g.addColorStop(1, '#3a2416');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  // напівпрозора фіранка з м'якими складками
  for (let i = 0; i < 128; i++) {
    const a = 0.12 + 0.1 * Math.sin(i * 0.35);
    ctx.fillStyle = `rgba(60,34,18,${a})`;
    ctx.fillRect(i, 0, 1, 128);
  }
  ctx.fillStyle = 'rgba(20,12,8,0.8)';
  ctx.fillRect(10, 96, 50, 32);
  ctx.fillRect(80, 70, 6, 58);
  const map = tex(c);
  return { map };
}

// ---------- маска калюж (R), плюс шум для брижів (G, B) ----------
export function puddleMask() {
  const S = 256;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = fbm(x / 40, y / 40, 81, S / 40, 5);
    const i = (y * S + x) * 4;
    img.data[i] = Math.max(0, Math.min(255, (n - 0.38) * 3.2 * 255));
    img.data[i + 1] = fbm(x / 6, y / 6, 82, S / 6, 2) * 255;
    img.data[i + 2] = fbm(x / 6, y / 6, 83, S / 6, 2) * 255;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = tex(c, { srgb: false });
  return t;
}
