// Секція 3: велика літера «B», що розбирається на шари і збирається назад,
// обертається мишкою, має перемикач світла; у кінці гасне й лягає на верстак.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { VLight } from './lights.js';

export const ANAT_ORIGIN = new THREE.Vector3(400, 0, 0); // окреме «студійне» місце у світі

const LIGHTS = {
  warm: new THREE.Color(1.0, 0.72, 0.42),
  cold: new THREE.Color(0.82, 0.9, 1.0),
  color: new THREE.Color(1.0, 0.22, 0.16),
};

const LABELS = [
  ['LAYER_face', 'Face en Plexiglas'],
  ['LAYER_chant', 'Chant en aluminium'],
  ['LAYER_leds', 'Modules LED'],
  ['LAYER_alim', 'Alimentation'],
  ['LAYER_entretoises', 'Entretoises de fixation'],
];

// 1 — підпис під шаром, −1 — над шаром (чергуються в порядку на екрані)
const FACE_LIT = new THREE.Color(0xf4ead8);
const SIDE = { LAYER_face: 1, LAYER_leds: -1, LAYER_chant: 1, LAYER_alim: -1, LAYER_entretoises: 1 };

export class Anatomy {
  constructor(engine, pool) {
    this.engine = engine;
    this.pool = pool;
    this.group = new THREE.Group();
    this.group.position.copy(ANAT_ORIGIN);
    this.group.visible = false;
    engine.scene.add(this.group);
    this.letter = new THREE.Group();    // pivot літери
    this.spin = new THREE.Group();      // обертання мишкою
    this.spin.add(this.letter);
    this.group.add(this.spin);
    this.layers = {};
    this.color = LIGHTS.warm.clone();
    this.colorT = LIGHTS.warm.clone();
    this.drag = { active: false, yaw: 0, pitch: 0, vy: 0, vp: 0, x: 0, y: 0 };
  }

  async load(url) {
    const gltf = await new GLTFLoader().loadAsync(url);
    const pm = new THREE.PMREMGenerator(this.engine.renderer);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    const metal = (c, r) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 1, envMap: env, envMapIntensity: 0.55 });
    this.mats = {
      face: new THREE.MeshStandardMaterial({ color: 0xf4ead8, roughness: 0.3, transparent: true, opacity: 0.94, emissive: 0xffffff, emissiveIntensity: 0, envMap: env, envMapIntensity: 0.3 }),
      alu: metal(0xb9b7b2, 0.3),
      back: new THREE.MeshStandardMaterial({ color: 0x2a2a2c, roughness: 0.6, metalness: 0.6, envMap: env, envMapIntensity: 0.3 }),
      led: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.3 }),
      pcb: new THREE.MeshStandardMaterial({ color: 0xe8e6df, roughness: 0.55 }),
      wire: new THREE.MeshStandardMaterial({ color: 0x8a1810, roughness: 0.5 }),
      wireB: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.5 }),
      psu: metal(0x9a9b9d, 0.38),
      label: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 }),
      spacer: metal(0xd6d4d0, 0.22),
      benchTop: metal(0x2a2a2a, 0.45),
      benchLeg: new THREE.MeshStandardMaterial({ color: 0x163a2c, roughness: 0.5, metalness: 0.3, envMap: env, envMapIntensity: 0.3 }),
      benchWood: new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.8 }),
      floor: new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.7 }),
    };
    const map = {
      M_L_Face: 'face', M_L_Alu: 'alu', M_L_Back: 'back', M_L_Led: 'led', M_L_Pcb: 'pcb', M_L_Wire: 'wire', M_L_WireB: 'wireB',
      M_L_Psu: 'psu', M_L_PsuLabel: 'label', M_L_Spacer: 'spacer', M_Bench_Top: 'benchTop', M_Bench_Leg: 'benchLeg',
      M_Bench_Wood: 'benchWood', M_Workshop_Floor: 'floor',
    };
    const root = gltf.scene;
    root.traverse((o) => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const nm = mats.map((m) => this.mats[map[m.name]] || m);
      o.material = Array.isArray(o.material) ? nm : nm[0];
    });
    for (const [name] of LABELS) {
      const o = root.getObjectByName(name) || root.children.find((c) => c.name.startsWith(name));
      this.layers[name] = o;
    }
    Object.values(this.layers).forEach((o) => { o.userData.home = o.position.clone(); this.letter.add(o); });
    this.bench = root.getObjectByName('BENCH');
    this.group.add(this.bench);
    this.bench.position.set(0, 0, 0);

    // світло: внутрішнє (колір LED) і ключове тепле — віртуальні джерела для пулу
    const pool = (v) => (this.pool && this.pool.add(v), v);
    this.glow = pool(new VLight(0xffb870, 0, 4, 1.5));
    this.glow.position.set(0, 0, 0.4);
    this.letter.add(this.glow);
    this.key = pool(new VLight(0xffd2a0, 0, 12, 1.2));
    this.key.position.set(-2.2, 2.6, 2.6);
    this.group.add(this.key);
    this.benchLight = pool(new VLight(0xffc790, 0, 8, 1.4));
    this.benchLight.position.set(0.3, 2.4, 0.6);
    this.group.add(this.benchLight);

    // HTML-підписи шарів
    const host = document.getElementById('labels');
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    host.appendChild(this.svg);
    this.labelEls = LABELS.map(([name, text]) => {
      const el = document.createElement('div');
      el.className = 'lbl';
      el.textContent = text;
      host.appendChild(el);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('stroke', 'rgba(242,231,213,0.45)');
      line.setAttribute('stroke-width', '1');
      this.svg.appendChild(line);
      return { name, el, line };
    });
    this.bindDrag();
  }

  setLight(kind) { this.colorT.copy(LIGHTS[kind] || LIGHTS.warm); }

  bindDrag() {
    const d = this.drag;
    const cv = this.engine.canvas;
    addEventListener('pointerdown', (e) => {
      if (!this.interactive || e.target.closest('button, a, input')) return;
      d.active = true; d.x = e.clientX; d.y = e.clientY;
      document.body.style.cursor = 'grabbing';
    });
    addEventListener('pointermove', (e) => {
      if (!d.active) return;
      d.vy = (e.clientX - d.x) * 0.008; d.vp = (e.clientY - d.y) * 0.006;
      d.yaw += d.vy; d.pitch = THREE.MathUtils.clamp(d.pitch + d.vp, -0.7, 0.7);
      d.x = e.clientX; d.y = e.clientY;
    });
    addEventListener('pointerup', () => { d.active = false; document.body.style.cursor = ''; });
  }

  // S.explode 0..1, S.anatYaw, S.letterGlow 0..1, S.lay 0..1 (лягає на верстак), S.labels 0..1
  update(now, dt, S) {
    const vis = this.group.visible;
    const d = this.drag;
    if (!d.active) {
      d.yaw += d.vy; d.vy *= 0.92;
      // поза взаємодією обертання плавно повертається
      if (!this.interactive) { d.yaw *= 0.9; d.pitch *= 0.9; }
    }
    const lay = S.lay;
    const e = S.explode;
    const off = { LAYER_face: 0.95, LAYER_leds: 0.48, LAYER_chant: 0, LAYER_alim: -0.42, LAYER_entretoises: -0.85 };
    for (const [n, o] of Object.entries(this.layers)) o.position.z = o.userData.home.z + off[n] * e;
    // повороти: розбір у 3/4, взаємодія, укладання на стіл
    this.spin.rotation.set(d.pitch * (1 - lay), d.yaw * (1 - lay), 0);
    this.letter.rotation.set(-Math.PI / 2 * lay, S.anatYaw * (1 - lay), 0);
    const ease = lay * lay * (3 - 2 * lay);
    this.spin.position.set(0, THREE.MathUtils.lerp(1.45, 0.9 + 0.08, ease), 0);
    this.color.lerp(this.colorT, Math.min(1, dt * 5));
    const g = S.letterGlow;
    this.mats.face.emissive.copy(this.color);
    this.mats.face.emissiveIntensity = g * 1.25;
    // згасла опалова грань — сірувата, а не сяюча біла
    this.mats.face.color.setRGB(0.42, 0.4, 0.37).lerp(FACE_LIT, g);
    this.mats.led.emissive.copy(this.color);
    this.mats.led.emissiveIntensity = g * 3.5 * (0.35 + e * 0.65);
    this.glow.color.copy(this.color);
    this.glow.intensity = vis ? g * 3.5 : 0;
    this.key.intensity = vis ? 18 * (1 - lay * 0.5) : 0;
    this.benchLight.intensity = vis ? 8 * S.benchLight : 0;
    this.bench.visible = S.benchLight > 0.01 || lay > 0.01;
    this.updateLabels(S.labels * (vis ? 1 : 0));
  }

  updateLabels(a) {
    const cam = this.engine.camera;
    const w = innerWidth, h = innerHeight;
    const v = new THREE.Vector3();
    const box = new THREE.Box3();
    this.labelEls.forEach(({ name, el, line }, i) => {
      const o = this.layers[name];
      if (!o || a <= 0.01) {
        el.style.opacity = 0;
        line.setAttribute('opacity', 0);
        return;
      }
      box.setFromObject(o);
      box.getCenter(v);
      // підпис біля свого шару: по черзі під і над шаром, щоб сусідні не налазили
      const below = SIDE[name] > 0;
      v.y = below ? box.min.y : box.max.y;
      v.project(cam);
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      const lx = x, ly = y + (below ? 46 : -46);
      el.style.transform = `translate(${lx}px, ${ly - 11}px) translateX(-50%)`;
      el.style.opacity = a;
      line.setAttribute('x1', x); line.setAttribute('y1', y + (below ? 6 : -6));
      line.setAttribute('x2', lx); line.setAttribute('y2', ly + (below ? -14 : 14));
      line.setAttribute('opacity', a);
    });
  }
}
