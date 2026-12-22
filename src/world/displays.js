// LED-матриці: шейдер, що перетворює canvas на сітку світлодіодів, і вміст для
// аптечного хреста, LED-банера та вертикального екрана ресторану.
import * as THREE from 'three';

export const FONT = '"Bricolage Display", "Bricolage", sans-serif';

// ---------- матеріал «сітка світлодіодів» ----------
// uCells — кількість LED по X/Y; uBoot — частка рядків, що вже «ожили» (згори донизу);
// uLevel — загальна яскравість; uTrail — слід курсора (для хреста).
export function ledMaterial({ cells, tex, trail = null, mono = null, gain = 3.2 }) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: tex },
      uTrail: { value: trail },
      uHasTrail: { value: trail ? 1 : 0 },
      uCells: { value: new THREE.Vector2(cells[0], cells[1]) },
      uLevel: { value: 0 },
      uBoot: { value: 0 },
      uMono: { value: mono ? new THREE.Color(mono) : new THREE.Color(1, 1, 1) },
      uIsMono: { value: mono ? 1 : 0 },
      uGain: { value: gain },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D uTex; uniform sampler2D uTrail; uniform float uHasTrail;
      uniform vec2 uCells; uniform float uLevel; uniform float uBoot; uniform vec3 uMono; uniform float uIsMono; uniform float uGain;
      void main(){
        vec2 g = vUv * uCells;
        vec2 cell = floor(g);
        vec2 f = fract(g) - 0.5;
        vec2 cuv = (cell + 0.5) / uCells;
        vec3 src = texture2D(uTex, cuv).rgb;
        if (uIsMono > 0.5) src = uMono * max(src.r, max(src.g, src.b));
        if (uHasTrail > 0.5) src += uMono * texture2D(uTrail, cuv).r * 1.2;
        // рядки «оживають» згори донизу
        float row = cuv.y; // glTF: v=0 — верх панелі
        float boot = smoothstep(row - 0.02, row, uBoot * 1.04);
        float d = length(f);
        float led = smoothstep(0.46, 0.2, d);
        float halo = smoothstep(0.75, 0.0, d) * 0.18;
        vec3 off = vec3(0.012, 0.014, 0.013) * led;              // вимкнений світлодіод
        vec3 col = off + src * (led + halo) * uLevel * boot * uGain;
        // скан-лінія під час завантаження
        col += uMono * smoothstep(0.03, 0.0, abs(row - uBoot)) * step(uBoot, 0.999) * 0.8 * uLevel * led;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.flipY = false; // UV з glTF: v=0 угорі, тому canvas не перевертаємо
  return { c, ctx: c.getContext('2d'), t };
}

// ---------- аптечний хрест ----------
export class CrossDisplay {
  constructor() {
    this.N = 64; // світлодіодів по стороні
    const S = 128;
    this.S = S;
    const a = mkCanvas(S, S);
    this.c = a.c; this.ctx = a.ctx; this.tex = a.t;
    const tr = mkCanvas(64, 64);
    this.trail = tr;
    this.trail.ctx.fillStyle = '#000';
    this.trail.ctx.fillRect(0, 0, 64, 64);
    this.trail.t.colorSpace = THREE.NoColorSpace;
    this.material = ledMaterial({ cells: [this.N, this.N], tex: this.tex, trail: this.trail.t, mono: 0x26ff6a, gain: 3.4 });
    this.mode = 'pattern';
    this.count = 0;
    this.lastMode = '';
  }

  // Маска форми хреста (плечі шириною 1/3)
  clipCross(ctx) {
    const S = this.S, a = S / 3;
    ctx.beginPath();
    ctx.rect(a, 0, a, S);
    ctx.rect(0, a, S, a);
    ctx.clip();
  }

  paint(t) {
    const { ctx, S } = this;
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, S, S);
    this.clipCross(ctx);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const a = S / 3;
    switch (this.mode) {
      case 'count1': {
        const n = Math.round(this.count);
        const txt = n >= 1000 ? `${Math.floor(n / 1000)} ${String(n % 1000).padStart(3, '0')}` : String(n);
        ctx.font = `760 34px ${FONT}`;
        ctx.fillText(txt, S / 2, S / 2 + 2);
        ctx.font = `760 20px ${FONT}`;
        ctx.fillText('+ de', S / 2, a / 2 + 4);
        ctx.font = `760 17px ${FONT}`;
        ctx.fillText('croix', S / 2, S - a / 2 - 2);
        break;
      }
      case 'count2': {
        ctx.font = `760 40px ${FONT}`;
        ctx.fillText(String(Math.round(this.count)), S / 2, S / 2 + 2);
        ctx.font = `760 20px ${FONT}`;
        ctx.fillText('+ de', S / 2, a / 2 + 4);
        ctx.fillText('ans', S / 2, S - a / 2 - 2);
        break;
      }
      case 'time': {
        const d = new Date();
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        ctx.font = `760 36px ${FONT}`;
        ctx.fillText(Math.floor(t * 1.5) % 2 ? `${hh}:${mm}` : `${hh} ${mm}`, S / 2, S / 2 + 2);
        break;
      }
      case 'temp': {
        ctx.font = `760 40px ${FONT}`;
        ctx.fillText('17°C', S / 2, S / 2 + 2);
        break;
      }
      case 'garde': {
        ctx.font = `760 34px ${FONT}`;
        ctx.textAlign = 'left';
        const msg = 'Pharmacie de garde   ·   ';
        const w = ctx.measureText(msg).width;
        const x = -((t * 46) % w);
        ctx.fillText(msg + msg + msg, x, S / 2 + 2);
        // хрест-«плюс» угорі та внизу
        ctx.fillRect(S / 2 - 3, 8, 6, 26);
        ctx.fillRect(S / 2 - 13, 18, 26, 6);
        ctx.fillRect(S / 2 - 3, S - 34, 6, 26);
        ctx.fillRect(S / 2 - 13, S - 24, 26, 6);
        break;
      }
      case 'pattern':
      default: {
        // хвилі, що розходяться від центру, і рамка по контуру
        for (let r = 0; r < 6; r++) {
          const rad = ((t * 40 + r * 24) % 140);
          ctx.globalAlpha = Math.max(0, 1 - rad / 140);
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(S / 2, S / 2, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.lineWidth = 5;
        ctx.strokeRect(a + 2.5, 2.5, a - 5, S - 5);
        ctx.strokeRect(2.5, a + 2.5, S - 5, a - 5);
        break;
      }
      case 'spiral': {
        ctx.translate(S / 2, S / 2);
        ctx.rotate(t * 1.2);
        for (let i = 0; i < 6; i++) {
          ctx.rotate(Math.PI / 3);
          ctx.fillRect(0, -4, 90, 8);
        }
        break;
      }
    }
    ctx.restore();
    this.tex.needsUpdate = true;
    // слід курсора поступово згасає
    const tc = this.trail.ctx;
    tc.globalCompositeOperation = 'source-over';
    tc.fillStyle = 'rgba(0,0,0,0.06)';
    tc.fillRect(0, 0, 64, 64);
    this.trail.t.needsUpdate = true;
  }

  stamp(u, v) {
    const tc = this.trail.ctx;
    const x = u * 64, y = v * 64;
    const g = tc.createRadialGradient(x, y, 0, x, y, 5);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    tc.fillStyle = g;
    tc.fillRect(x - 6, y - 6, 12, 12);
  }
}

// ---------- LED-банер ресторану (біжучий рядок) ----------
export class BannerDisplay {
  constructor() {
    const a = mkCanvas(480, 72);
    Object.assign(this, a);
    this.material = ledMaterial({ cells: [168, 24], tex: this.t, gain: 2.4 });
  }
  paint(t) {
    const { ctx, c } = this;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.font = `760 50px ${FONT}`;
    ctx.textBaseline = 'middle';
    const msg = 'Restaurant  ·  Menu du jour  ·  Ouvert ce soir  ·  ';
    const w = ctx.measureText(msg).width;
    const x = -((t * 70) % w);
    const g = ctx.createLinearGradient(0, 0, 0, c.height);
    g.addColorStop(0, '#ffd9a0');
    g.addColorStop(1, '#ff9a3c');
    ctx.fillStyle = g;
    ctx.fillText(msg + msg, x, c.height / 2 + 3);
    this.t.needsUpdate = true;
  }
}

// ---------- вертикальний екран у вітрині ----------
export class ScreenDisplay {
  constructor() {
    const a = mkCanvas(120, 210);
    Object.assign(this, a);
    this.material = ledMaterial({ cells: [48, 84], tex: this.t, gain: 2.0 });
  }
  paint(t) {
    const { ctx, c } = this;
    const W = c.width, H = c.height;
    ctx.fillStyle = '#120a06';
    ctx.fillRect(0, 0, W, H);
    const phase = Math.floor(t / 4) % 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffcf8a';
    if (phase === 0) {
      ctx.font = `760 22px ${FONT}`;
      ctx.fillText('Plat', W / 2, 40);
      ctx.fillText('du jour', W / 2, 64);
      // тарілка з парою
      ctx.strokeStyle = '#ffe7c4';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(W / 2, 138, 40, 14, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ff8f3a';
      ctx.beginPath(); ctx.ellipse(W / 2, 132, 24, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,231,196,0.8)';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        for (let y = 0; y < 30; y++) ctx.lineTo(W / 2 + i * 14 + Math.sin(y * 0.35 + t * 3 + i) * 4, 112 - y);
        ctx.stroke();
      }
    } else {
      ctx.font = `760 20px ${FONT}`;
      ctx.fillText('Ce soir', W / 2, 48);
      ctx.fillStyle = '#ffe7c4';
      ctx.font = `600 15px ${FONT}`;
      ['Entrée', 'Plat', 'Dessert'].forEach((s, i) => ctx.fillText(s, W / 2, 96 + i * 34));
      ctx.fillStyle = '#ff8f3a';
      ctx.fillRect(W / 2 - 30, 190, 60, 4);
    }
    this.t.needsUpdate = true;
  }
}

// ---------- статичні canvas-полотна (кафе, флорист) ----------
export function cafeCaissonTexture() {
  const { c, ctx, t } = mkCanvas(1024, 224);
  ctx.fillStyle = '#fff3df';
  ctx.fillRect(0, 0, 1024, 224);
  const g = ctx.createLinearGradient(0, 0, 0, 224);
  g.addColorStop(0, 'rgba(255,255,255,0.0)');
  g.addColorStop(1, 'rgba(160,110,60,0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 224);
  ctx.fillStyle = '#7a1a12';
  ctx.font = `760 150px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Café', 512, 122);
  ctx.fillRect(90, 108, 140, 8);
  ctx.fillRect(794, 108, 140, 8);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export function cafeDrapeauTexture() {
  const { ctx, t } = mkCanvas(256, 256);
  ctx.fillStyle = '#7a1a12';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#fff3df';
  ctx.beginPath(); ctx.arc(128, 128, 112, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a1a12';
  ctx.font = `760 72px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CAFÉ', 128, 150);
  // чашка
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#7a1a12';
  ctx.beginPath(); ctx.moveTo(100, 64); ctx.lineTo(108, 104); ctx.lineTo(148, 104); ctx.lineTo(156, 64); ctx.stroke();
  ctx.beginPath(); ctx.arc(162, 80, 10, -Math.PI / 2, Math.PI / 2); ctx.stroke();
  return t;
}

export function vitroTexture() {
  // вітрофанія: матова смуга з квітковими вирізами і напис
  const { ctx, t } = mkCanvas(1024, 512);
  ctx.clearRect(0, 0, 1024, 512);
  ctx.fillStyle = 'rgba(255,255,255,0.0)';
  ctx.fillRect(0, 0, 1024, 512);
  // матова нижня смуга
  ctx.fillStyle = 'rgba(244,238,226,0.85)';
  ctx.fillRect(0, 380, 1024, 132);
  // гілки й квіти
  const flower = (x, y, r, petals, col) => {
    ctx.fillStyle = col;
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9, r * 0.85, r * 0.42, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,214,120,0.95)';
    ctx.beginPath(); ctx.arc(x, y, r * 0.38, 0, Math.PI * 2); ctx.fill();
  };
  ctx.strokeStyle = 'rgba(210,225,190,0.9)';
  ctx.lineWidth = 6;
  const stems = [[80, 380, 150, 140], [210, 380, 230, 200], [820, 380, 880, 150], [930, 380, 960, 230], [700, 380, 690, 250]];
  for (const [x0, y0, x1, y1] of stems) {
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 - 30, (y0 + y1) / 2, x1, y1); ctx.stroke();
  }
  flower(150, 140, 34, 6, 'rgba(255,150,140,0.95)');
  flower(230, 200, 26, 5, 'rgba(255,236,224,0.95)');
  flower(880, 150, 38, 7, 'rgba(255,176,150,0.95)');
  flower(960, 230, 24, 5, 'rgba(255,236,224,0.95)');
  flower(690, 250, 22, 6, 'rgba(255,150,140,0.95)');
  // вирізаний напис у смузі
  ctx.globalCompositeOperation = 'destination-out';
  ctx.font = `760 96px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Fleuriste', 512, 452);
  ctx.globalCompositeOperation = 'source-over';
  return t;
}

export function fleurFasciaTexture() {
  const { ctx, t } = mkCanvas(1024, 140);
  ctx.clearRect(0, 0, 1024, 140);
  ctx.fillStyle = '#e8c98e';
  ctx.font = `760 100px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Fleuriste', 512, 76);
  ctx.fillRect(160, 68, 90, 5);
  ctx.fillRect(774, 68, 90, 5);
  return t;
}
