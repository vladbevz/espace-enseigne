// Секція 6: вивіска відвідувача, згенерована в Three.js у реальному часі зі шрифту
// Bricolage (TTF) у трьох стилях: «Lettres boîtiers», «Néon», «Caisson».
import * as THREE from 'three';
import { TTFLoader } from '../vendor/TTFLoader.js'; // локальна копія: оригінал тягне opentype.js з CDN
import { Font } from 'three/addons/loaders/FontLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Switch, RM } from './ignite.js';
import { FONT } from './displays.js';
import { VLight } from './lights.js';

export const DEFAULT_NAME = 'Votre nom ici';
const MAX_W = 4.9;   // ширина фриза мінус поля, м
const MAX_H = 0.6;   // висота великої літери, м

export function sanitize(raw) {
  // прямий апостроф -> типографський; лише символи, що є в шрифті
  return raw.replace(/'/g, '’').replace(/\s+/g, ' ').slice(0, 18);
}

export class VisitorSign {
  constructor(engine, anchor, audio, pool) {
    this.engine = engine;
    this.audio = audio;
    this.group = new THREE.Group();
    this.group.position.copy(anchor);
    engine.scene.add(this.group);
    this.sw = new Switch('neon');
    this.reveal = 1;
    this.style = 'boitiers';
    this.text = DEFAULT_NAME;
    this.light = new VLight(0xffd29a, 0, 10, 1.5);
    if (pool) pool.add(this.light);
    this.light.position.set(0, -0.3, 1.5);
    this.group.add(this.light);
    this.mats = {
      face: new THREE.MeshStandardMaterial({ color: 0x2a2116, emissive: 0xfff0dc, emissiveIntensity: 0, roughness: 0.35 }),
      side: new THREE.MeshStandardMaterial({ color: 0xa9a59e, roughness: 0.3, metalness: 0.95 }),
      neon: new THREE.MeshStandardMaterial({ color: 0x3a0d10, emissive: 0xff6a5a, emissiveIntensity: 0, roughness: 0.25 }),
      plate: new THREE.MeshStandardMaterial({ color: 0x9fb0b0, roughness: 0.3, transparent: true, opacity: 0.14, depthWrite: false }),
      box: new THREE.MeshStandardMaterial({ color: 0x14100c, roughness: 0.45, metalness: 0.6 }),
      caisson: new THREE.MeshBasicMaterial({ color: 0x000000 }),
    };
    // розкриття зліва направо для «boîtiers» (світло біжить по літерах)
    this.uReveal = { value: 1 };
    this.uX = { value: new THREE.Vector2(-3, 3) };
    this.mats.face.onBeforeCompile = (sh) => {
      sh.uniforms.uReveal = this.uReveal;
      sh.uniforms.uX = this.uX;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vX;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvX = position.x;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vX; uniform float uReveal; uniform vec2 uX;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat rx = (vX - uX.x) / max(0.001, uX.y - uX.x);\ntotalEmissiveRadiance *= smoothstep(rx - 0.02, rx + 0.06, uReveal * 1.08);');
    };
    this.mesh = null;
  }

  async load(url) {
    const json = await new Promise((res, rej) => new TTFLoader().load(url, res, undefined, rej));
    this.font = new Font(json);
    this.glyphs = json.glyphs;
    this.build();
  }

  clean(text) {
    const t = sanitize(text).trim();
    const ok = [...t].filter((ch) => ch === ' ' || this.glyphs[ch]).join('');
    return ok.length ? ok : DEFAULT_NAME;
  }

  set(text, style) {
    const t = this.clean(text);
    const styleChanged = style && style !== this.style;
    if (t === this.text && !styleChanged) return;
    this.text = t;
    if (style) this.style = style;
    this.build();
    const now = performance.now() / 1000;
    if (styleChanged) {
      // новий стиль — повне ввімкнення з характерним світлом
      this.sw.pattern = this.style === 'neon' ? 'neon' : this.style === 'caisson' ? 'tube' : 'relay';
      this.sw.on = false;
      this.sw.set(true, now);
    } else {
      this.revealT0 = now;
    }
  }

  measure(text) {
    const shapes = this.font.generateShapes(text, 1);
    const g = new THREE.ShapeGeometry(shapes, 2);
    g.computeBoundingBox();
    const b = g.boundingBox;
    g.dispose();
    return { w: b.max.x - b.min.x, minX: b.min.x };
  }

  build() {
    if (!this.font) return;
    if (this.mesh) {
      this.group.remove(this.mesh);
      this.mesh.traverse((o) => o.geometry && o.geometry.dispose());
    }
    const text = this.text;
    // кегль: висота великої літери ~0.72 кегля у Bricolage
    const m1 = this.measure(text);
    const size = Math.min(MAX_H / 0.72, MAX_W / m1.w);
    const w = m1.w * size;
    const x0 = -w / 2 - m1.minX * size;
    const yBase = -size * 0.36;
    const g = new THREE.Group();
    if (this.style === 'boitiers') {
      const shapes = this.font.generateShapes(text, size);
      const geo = new THREE.ExtrudeGeometry(shapes, { depth: 0.1, bevelEnabled: false, curveSegments: 6 });
      geo.translate(x0, yBase, 0.05);
      const mesh = new THREE.Mesh(geo, [this.mats.face, this.mats.side]);
      g.add(mesh);
      this.uX.value.set(-w / 2, w / 2);
    } else if (this.style === 'neon') {
      const shapes = this.font.generateShapes(text, size);
      const geos = [];
      const tube = (pts) => {
        if (pts.length < 3) return;
        const p3 = pts.map((p) => new THREE.Vector3(p.x + x0, p.y + yBase, 0.11));
        const curve = new THREE.CatmullRomCurve3(p3, true, 'centripetal');
        geos.push(new THREE.TubeGeometry(curve, Math.min(220, p3.length * 3), 0.017, 6, true));
      };
      for (const s of shapes) {
        tube(s.getSpacedPoints(Math.max(24, Math.round(s.getLength() * 26))));
        for (const h of s.holes) tube(h.getSpacedPoints(Math.max(16, Math.round(h.getLength() * 26))));
      }
      const merged = mergeGeometries(geos, false);
      geos.forEach((q) => q.dispose());
      g.add(new THREE.Mesh(merged, this.mats.neon));
      const plate = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, size * 0.95 + 0.3, 0.02), this.mats.plate);
      plate.position.set(0, yBase + size * 0.32, 0.07);
      g.add(plate);
    } else {
      // caisson: короб із тиснутим полотном (canvas), підсвічений зсередини
      const bw = Math.min(5.3, w + 0.6), bh = 0.82;
      const box = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.2), this.mats.box);
      box.position.set(0, 0, 0.1);
      g.add(box);
      const c = document.createElement('canvas');
      const ppm = 220;
      c.width = Math.round(bw * ppm);
      c.height = Math.round(bh * ppm);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff4e2';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = '#0d2a1c';
      let fs = c.height * 0.62;
      ctx.font = `760 ${fs}px ${FONT}`;
      const tw = ctx.measureText(text).width;
      if (tw > c.width * 0.9) { fs *= (c.width * 0.9) / tw; ctx.font = `760 ${fs}px ${FONT}`; }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, c.width / 2, c.height * 0.54);
      ctx.strokeStyle = '#123524';
      ctx.lineWidth = 6;
      ctx.strokeRect(14, 14, c.width - 28, c.height - 28);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      if (this.mats.caisson.map) this.mats.caisson.map.dispose();
      this.mats.caisson.map = t;
      this.mats.caisson.needsUpdate = true;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(bw - 0.06, bh - 0.06), this.mats.caisson);
      face.position.set(0, 0, 0.201);
      g.add(face);
    }
    this.mesh = g;
    this.group.add(g);
  }

  setOn(on) {
    this.sw.set(on, performance.now() / 1000);
  }

  update(now, dt) {
    const v = this.sw.update(now);
    const rv = this.revealT0 ? Math.min(1, (now - this.revealT0) / (RM ? 0.01 : 0.45)) : 1;
    // для boîtiers при першому ввімкненні світло біжить по літерах
    this.uReveal.value = this.style === 'boitiers' ? Math.min(rv, this.sw.on ? (RM ? 1 : Math.min(1, this.sw.age(now) / 0.7)) : 1) : 1;
    this.mats.face.emissiveIntensity = v * 2.1;
    const hum = RM ? 1 : 0.97 + Math.sin(now * 29) * 0.02;
    this.mats.neon.emissiveIntensity = v * 3.4 * hum * (0.4 + 0.6 * rv);
    this.mats.caisson.color.setRGB(1, 1, 1).multiplyScalar(0.06 + v * 0.98 * (0.5 + 0.5 * rv)); // ≤1: біле полотно не розмиває bloom-ом темний текст
    const col = this.style === 'neon' ? 0xff6a5a : this.style === 'caisson' ? 0xfff0dc : 0xffd29a;
    this.light.color.set(col);
    this.light.intensity = v * 7;
    return v;
  }
}
