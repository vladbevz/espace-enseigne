// Вулиця: завантаження GLB з Blender, процедурні матеріали, шість вивісок, світло,
// мокра бруківка з відбиттями і вивіска-логотип Espace Enseigne.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from './textures.js';
import { Switch, RM } from './ignite.js';
import { VLight } from './lights.js';
import {
  CrossDisplay, BannerDisplay, ScreenDisplay, cafeCaissonTexture, cafeDrapeauTexture, vitroTexture, fleurFasciaTexture,
} from './displays.js';

const C = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

export class Street {
  constructor(engine, audio, pool) {
    this.engine = engine;
    this.pool = pool;
    this.audio = audio;
    this.group = new THREE.Group();
    this.group.name = 'street';
    engine.scene.add(this.group);
    this.signs = [];          // контролери шести вивісок
    this.hitList = [];        // меші для наведення/кліку
    this.night = 0;           // 0 — сутінки, 1 — ніч
    this.isolate = 0;         // 1 — вулиця згасла (секція хреста)
    this.lanternsOn = 0;
  }

  async load(url, onProgress) {
    const gltf = await new GLTFLoader().loadAsync(url, (e) => onProgress && e.total && onProgress(e.loaded / e.total));
    this.root = gltf.scene;
    this.group.add(this.root);
    this.buildMaterials();
    this.mergeStatic();
    this.buildSigns();
    this.buildLights();
    this.buildReflection();
  }

  // ---------- матеріали ----------
  buildMaterials() {
    const lime = T.limestone();
    const plas = T.plaster();
    const cob = T.cobbles();
    const slab = T.slabs();
    const louv = T.louvres();
    const tile = T.tiles();
    const awn = T.awningStripes();
    const win = T.litWindow();
    this.shared = {};
    const cache = new Map();
    const interiors = (this.interiors = {});

    const make = (src) => {
      const n = src.name;
      const col = src.color ? src.color.clone() : new THREE.Color(0.5, 0.5, 0.5);
      if (/^M_Stone/.test(n)) return new THREE.MeshLambertMaterial({ name: n, color: col.multiplyScalar(1.25), map: lime.map, normalMap: lime.normalMap, normalScale: new THREE.Vector2(0.6, 0.6) });
      if (/^M_Plaster/.test(n)) return new THREE.MeshLambertMaterial({ name: n, color: col.multiplyScalar(1.15), map: plas.map });
      if (/^M_Shutter/.test(n)) return new THREE.MeshLambertMaterial({ name: n, color: col.multiplyScalar(1.3), map: louv.map });
      if (/^M_Wood/.test(n)) return new THREE.MeshStandardMaterial({ name: n, color: col.multiplyScalar(1.2), roughness: 0.5, metalness: 0.0 });
      if (n === 'M_Iron') return new THREE.MeshStandardMaterial({ name: n, color: 0x0b0a0a, roughness: 0.55, metalness: 0.6 });
      if (n === 'M_Alu') return new THREE.MeshStandardMaterial({ name: n, color: 0x9c9a96, roughness: 0.35, metalness: 0.9 });
      if (n === 'M_Glass') return new THREE.MeshStandardMaterial({ name: n, color: 0x0b1010, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.3, depthWrite: false });
      if (n === 'M_WinLit') {
        const m = new THREE.MeshLambertMaterial({ name: n, color: 0x140c07, emissive: 0xffc98f, emissiveMap: win.map, emissiveIntensity: 0.4 });
        this.shared.winLit = m;
        return m;
      }
      if (n === 'M_WinDark') return new THREE.MeshBasicMaterial({ name: n, color: 0x070605 });
      if (n === 'M_Roof') return new THREE.MeshLambertMaterial({ name: n, color: col.multiplyScalar(1.2), map: tile.map });
      if (n === 'M_Genoise') return new THREE.MeshLambertMaterial({ name: n, color: col.multiplyScalar(1.2), map: tile.map });
      if (n === 'M_Cobble') {
        const m = new THREE.MeshStandardMaterial({ name: n, color: 0xb8aa98, map: cob.map, roughnessMap: cob.roughnessMap, roughness: 1, normalMap: cob.normalMap, normalScale: new THREE.Vector2(1.2, 1.2), metalness: 0.05 });
        return m;
      }
      if (n === 'M_Sidewalk') return new THREE.MeshStandardMaterial({ name: n, color: 0x9a8f82, map: slab.map, roughness: 0.45 });
      if (n === 'M_Curb') return new THREE.MeshLambertMaterial({ name: n, color: 0xa89c8c, map: lime.map });
      if (n === 'M_Awning_Stripe') return new THREE.MeshLambertMaterial({ name: n, color: 0x8a1c12, map: awn.map, side: THREE.DoubleSide });
      if (n === 'M_Awning_Green') return new THREE.MeshLambertMaterial({ name: n, color: 0x23402c, map: plas.map, side: THREE.DoubleSide });
      if (n === 'M_Lantern') {
        const m = new THREE.MeshStandardMaterial({ name: n, color: 0x2a2014, emissive: 0xffb060, emissiveIntensity: 0, roughness: 0.4 });
        this.shared.lantern = m;
        return m;
      }
      if (n === 'M_Silhouette') {
        const m = new THREE.MeshBasicMaterial({ name: n, color: 0x0d0a09 });
        this.shared.silhouette = m;
        return m;
      }
      if (n === 'M_Interior_Votre') return new THREE.MeshBasicMaterial({ name: n, color: 0x050404 });
      if (/^M_InteriorLight_/.test(n)) {
        const key = n.replace('M_InteriorLight_', '');
        const m = new THREE.MeshBasicMaterial({ name: n, color: C(0xffe2b8, 0) });
        (interiors[key] ||= {}).light = m;
        return m;
      }
      if (/^M_Interior_/.test(n)) {
        const key = n.replace('M_Interior_', '');
        const m = new THREE.MeshLambertMaterial({ name: n, color: 0x3a2c20, emissive: 0xffc27a, emissiveIntensity: 0 });
        (interiors[key] ||= {}).wall = m;
        return m;
      }
      return null; // матеріали вивісок налаштовують контролери
    };

    this.root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const out = mats.map((m) => {
        if (!cache.has(m.name)) cache.set(m.name, make(m) || m);
        return cache.get(m.name);
      });
      o.material = Array.isArray(o.material) ? out : out[0];
    });
  }

  // Статичну геометрію (фасади, земля, ліхтарі) зливаємо за матеріалом: у рази менше draw calls,
  // що важливо, бо відбиття рендерить сцену вдруге
  mergeStatic() {
    this.root.updateMatrixWorld(true);
    const groups = new Map();
    const remove = [];
    this.root.traverse((o) => {
      if (!o.isMesh) return;
      for (let p = o; p; p = p.parent) if (p.name && p.name.startsWith('SIGN_')) return;
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
      const key = o.material.uuid;
      if (!groups.has(key)) groups.set(key, { mat: o.material, geos: [] });
      groups.get(key).geos.push(g);
      remove.push(o);
    });
    remove.forEach((o) => o.parent.remove(o));
    let n = 0;
    for (const { mat, geos } of groups.values()) {
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const m = new THREE.Mesh(merged, mat);
      m.name = 'MERGED_' + (mat.name || n);
      m.matrixAutoUpdate = false;
      this.root.add(m);
      n++;
    }
    this.mergedCount = n;
  }

  find(prefix) {
    const out = [];
    this.root.traverse((o) => { if (o.name && o.name.startsWith(prefix)) out.push(o); });
    return out;
  }
  // Blender (x, y, z) -> Three (x, z, -y): позиції якорів читаємо зі сцени
  pos(name) {
    const o = this.root.getObjectByName(name);
    const v = new THREE.Vector3();
    if (o) o.getWorldPosition(v);
    return v;
  }

  meshesOf(obj) {
    const out = [];
    obj.traverse((o) => o.isMesh && out.push(o));
    return out;
  }

  // ---------- вивіски ----------
  buildSigns() {
    const add = (sign) => {
      this.signs.push(sign);
      // мультиматеріальні меші з GLB — це групи: позначаємо всіх нащадків
      sign.meshes.forEach((m) => { m.traverse((c) => (c.userData.sign = sign)); this.hitList.push(m); });
      sign.sw.onChange = (on) => this.audio && this.audio.relay(on, sign.kind === 'neon');
      return sign;
    };
    const mkSign = (id, kind, pattern, color, lightPos, extra = {}) => ({
      id, kind, sw: new Switch(pattern), user: true, hover: 0, hoverT: 0, color: new THREE.Color(color), lightPos, meshes: [], ...extra,
    });

    // 1. Boulangerie — lettres boîtiers: кожна літера окремо, загоряються по черзі
    const letters = this.find('SIGN_boul_L').filter((o) => /^SIGN_boul_L\d\d$/.test(o.name)).sort((a, b) => a.name.localeCompare(b.name));
    const boul = mkSign('boulangerie', 'letters', 'relay', 0xffb45a, null);
    boul.letters = letters.map((o) => {
      const meshes = this.meshesOf(o);
      const faces = [];
      meshes.forEach((m) => {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        const nm = mats.map((mm) => {
          if (mm.name === 'M_SignFace_Boul') {
            const f = new THREE.MeshStandardMaterial({ color: 0x3a2610, emissive: 0xffb45a, emissiveIntensity: 0, roughness: 0.4 });
            faces.push(f);
            return f;
          }
          return (this._boulSide ||= new THREE.MeshStandardMaterial({ color: 0xb08a52, roughness: 0.32, metalness: 0.95 }));
        });
        m.material = Array.isArray(m.material) ? nm : nm[0];
      });
      boul.meshes.push(...meshes);
      return { obj: o, faces };
    });
    const bpos = new THREE.Box3();
    letters.forEach((l) => bpos.expandByObject(l));
    boul.bounds = bpos;
    boul.lightPos = bpos.getCenter(new THREE.Vector3()).add(new THREE.Vector3(0, -0.4, 1.4));
    this.boulFirst = letters[0];
    add(boul);

    // 2. Café — caisson lumineux + drapeau
    const caisson = this.root.getObjectByName('SIGN_cafe_caisson');
    const drapeau = this.root.getObjectByName('SIGN_cafe_drapeau');
    const cafe = mkSign('cafe', 'tube', 'tube', 0xffe6c0, null);
    const cafeFace = new THREE.MeshBasicMaterial({ map: cafeCaissonTexture(), color: C(0xffffff, 0) });
    const drapFace = new THREE.MeshBasicMaterial({ map: cafeDrapeauTexture(), color: C(0xffffff, 0) });
    const body = new THREE.MeshStandardMaterial({ color: 0x0d1410, roughness: 0.45, metalness: 0.6 });
    const setMats = (obj, map) => this.meshesOf(obj).forEach((m) => {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const nm = mats.map((mm) => map[mm.name] || (mm.name === 'M_Iron' ? mm : body));
      m.material = Array.isArray(m.material) ? nm : nm[0];
      cafe.meshes.push(m);
    });
    setMats(caisson, { M_Caisson_Cafe: cafeFace });
    setMats(drapeau, { M_Drapeau_Cafe: drapFace });
    cafe.faces = [cafeFace, drapFace];
    cafe.lightPos = caisson.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(-0.4, -0.3, 1.4));
    add(cafe);

    // 3. Pharmacie — LED-хрест + літери
    const crossObj = this.root.getObjectByName('SIGN_pharma_cross');
    this.cross = new CrossDisplay();
    const crossBody = new THREE.MeshStandardMaterial({ color: 0x111414, roughness: 0.35, metalness: 0.8 });
    const pharma = mkSign('pharmacie', 'cross', 'relay', 0x30ff70, null);
    this.meshesOf(crossObj).forEach((m) => {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const nm = mats.map((mm) => (mm.name === 'M_Cross_LED' ? this.cross.material : crossBody));
      m.material = Array.isArray(m.material) ? nm : nm[0];
      pharma.meshes.push(m);
    });
    this.crossObj = crossObj;
    this.crossHome = crossObj.quaternion.clone();
    const pl = this.root.getObjectByName('SIGN_pharma_letters') || this.find('SIGN_pharma_letters')[0];
    const pFace = new THREE.MeshStandardMaterial({ color: 0x223322, emissive: 0xd8ffe6, emissiveIntensity: 0, roughness: 0.4 });
    const alu = new THREE.MeshStandardMaterial({ color: 0x9c9a96, roughness: 0.35, metalness: 0.9 });
    this.meshesOf(pl).forEach((m) => {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const nm = mats.map((mm) => (mm.name === 'M_SignFace_Pharma' ? pFace : alu));
      m.material = Array.isArray(m.material) ? nm : nm[0];
      pharma.meshes.push(m);
    });
    pharma.faces = [pFace];
    pharma.boot = 0;
    pharma.lightPos = crossObj.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0.6, -0.6, 0.6));
    add(pharma);

    // 4. Optique — неон
    const neonObj = this.find('SIGN_optique_neon')[0];
    const neonMat = new THREE.MeshStandardMaterial({ color: 0x401010, emissive: 0xff5a5f, emissiveIntensity: 0, roughness: 0.25 });
    const optique = mkSign('optique', 'neon', 'neon', 0xff5a5f, null);
    this.meshesOf(neonObj).forEach((m) => { m.material = neonMat; optique.meshes.push(m); });
    const plate = this.root.getObjectByName('SIGN_optique_plate');
    this.meshesOf(plate).forEach((m) => {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const nm = mats.map((mm) => (mm.name === 'M_Neon_Backplate'
        ? new THREE.MeshStandardMaterial({ color: 0x8fa3a3, transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false })
        : alu));
      m.material = Array.isArray(m.material) ? nm : nm[0];
      optique.meshes.push(m); // тонкі трубки важко влучити курсором — наводимо й на пластину
    });
    optique.faces = [neonMat];
    optique.lightPos = neonObj.getWorldPosition(new THREE.Vector3());
    const nb = new THREE.Box3().setFromObject(neonObj);
    optique.lightPos = nb.getCenter(new THREE.Vector3()).add(new THREE.Vector3(0, -0.3, 1.2));
    add(optique);

    // 5. Restaurant — affichage dynamique: банер і екран
    this.banner = new BannerDisplay();
    this.screen = new ScreenDisplay();
    const resto = mkSign('restaurant', 'screen', 'relay', 0xffa64a, null);
    const bObj = this.root.getObjectByName('SIGN_resto_banner');
    const sObj = this.root.getObjectByName('SIGN_resto_screen');
    const housing = new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.5, metalness: 0.5 });
    const setScreen = (obj, key, mat) => this.meshesOf(obj).forEach((m) => {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const nm = mats.map((mm) => (mm.name === key ? mat : mm.name === 'M_Iron' ? mm : housing));
      m.material = Array.isArray(m.material) ? nm : nm[0];
      resto.meshes.push(m);
    });
    setScreen(bObj, 'M_Banner_Resto', this.banner.material);
    setScreen(sObj, 'M_Screen_Resto', this.screen.material);
    resto.lightPos = bObj.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, -0.4, 1.4));
    add(resto);

    // 6. Fleuriste — vitrophanie (світиться від освітленого інтер'єру) + adhésif на фризі
    const vObj = this.root.getObjectByName('SIGN_fleur_vitro');
    const fObj = this.root.getObjectByName('SIGN_fleur_fascia');
    const vt = vitroTexture();
    const vMat = new THREE.MeshStandardMaterial({ map: vt, emissiveMap: vt, emissive: 0xfff0dd, emissiveIntensity: 0, transparent: true, roughness: 0.6, depthWrite: false, side: THREE.DoubleSide });
    const fMat = new THREE.MeshStandardMaterial({ map: fleurFasciaTexture(), transparent: true, roughness: 0.35, metalness: 0.6, emissive: 0xe8c98e, emissiveIntensity: 0, depthWrite: false });
    fMat.emissiveMap = fMat.map;
    const fleur = mkSign('fleuriste', 'tube', 'tube', 0xffe2c0, null);
    this.meshesOf(vObj).forEach((m) => { m.material = vMat; fleur.meshes.push(m); });
    this.meshesOf(fObj).forEach((m) => { m.material = fMat; fleur.meshes.push(m); });
    fleur.faces = [vMat];
    fleur.fascia = fMat;
    fleur.lightPos = vObj.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.2, 1.6));
    add(fleur);

    // Логотип Espace Enseigne (не з шести вивісок): спалахує при завантаженні
    const lObj = this.root.getObjectByName('SIGN_logo');
    const logoTex = new THREE.TextureLoader().load('/brand/logo-white.png');
    logoTex.colorSpace = THREE.SRGBColorSpace;
    logoTex.flipY = false;
    logoTex.anisotropy = 8;
    this.logoMat = new THREE.MeshBasicMaterial({ map: logoTex, transparent: true, color: C(0xfff1dc, 0), depthWrite: false });
    this.meshesOf(lObj).forEach((m) => {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const nm = mats.map((mm) => (mm.name === 'M_Logo' ? this.logoMat : mm));
      m.material = Array.isArray(m.material) ? nm : nm[0];
    });
    this.logo = { sw: new Switch('logo'), pos: lObj.getWorldPosition(new THREE.Vector3()) };

    // якір для вивіски відвідувача
    this.votreAnchor = this.pos('ANCHOR_votre');
    this.shopPos = {};
    ['filler_l', 'boulangerie', 'cafe', 'pharmacie', 'votre', 'optique', 'restaurant', 'fleuriste', 'filler_r']
      .forEach((k) => (this.shopPos[k] = this.pos('SHOP_' + k)));
  }

  // ---------- світло ----------
  buildLights() {
    const s = this.engine.scene;
    this.hemi = new THREE.HemisphereLight(0xd9a77a, 0x1a120c, 0.9);
    s.add(this.hemi);
    this.moon = new THREE.DirectionalLight(0xffd2a8, 0.6);
    this.moon.position.set(-20, 30, 40);
    s.add(this.moon);
    // по одному точковому світлу на вивіску: реально лягає на фасад, тротуар і в калюжі
    for (const sign of this.signs) {
      const L = new VLight(sign.color, 0, sign.kind === 'cross' ? 6 : 11, 1.6);
      // зелений хреста — найнасиченіший; у світлі на фасаді розбавляємо його теплим білим
      if (sign.kind === 'cross') L.color.lerp(new THREE.Color(0xfff0dc), 0.4);
      L.position.copy(sign.lightPos);
      this.group.add(L);
      sign.light = L;
      this.pool && this.pool.add(L);
    }
    this.logoLight = new VLight(0xfff0dc, 0, 10, 1.8);
    this.logoLight.position.copy(this.logo.pos).add(new THREE.Vector3(0, -0.5, 1.6));
    this.group.add(this.logoLight);
    this.pool && this.pool.add(this.logoLight);
  }

  // ---------- мокра бруківка: дзеркало низької роздільності + маска калюж ----------
  buildReflection() {
    const mask = T.puddleMask();
    const shader = {
      name: 'WetReflector',
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        tMask: { value: mask },
        uWet: { value: 1 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix;
        varying vec4 vUv; varying vec3 vW;
        void main(){
          vUv = textureMatrix * vec4(position, 1.0);
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse; uniform sampler2D tMask; uniform float uWet; uniform float uTime;
        varying vec4 vUv; varying vec3 vW;
        void main(){
          vec2 p = vW.xz;
          float pud = texture2D(tMask, p * vec2(0.045, 0.09)).r;
          float wet = mix(0.22, 1.0, smoothstep(0.35, 0.65, pud));
          vec2 rip = texture2D(tMask, p * 0.7 + vec2(uTime * 0.015, 0.0)).gb - 0.5;
          vec4 uv = vUv;
          uv.xy += rip * 0.06 * uv.w * (1.15 - wet);
          // розмиття вздовж вертикалі: характерні «смуги» відбиттів на мокрому
          vec3 c = vec3(0.0);
          float spread = mix(0.018, 0.004, wet) * uv.w;
          for (int i = -3; i <= 3; i++) {
            vec4 u2 = uv; u2.y += float(i) * spread;
            c += texture2DProj(tDiffuse, u2).rgb;
          }
          c /= 7.0;
          vec3 V = normalize(cameraPosition - vW);
          float fres = 0.12 + 0.88 * pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0);
          gl_FragColor = vec4(c * wet * fres * uWet, 1.0);
        }`,
    };
    const w = 170, d = 8.9;
    const geo = new THREE.PlaneGeometry(w, d);
    const scale = 0.28;
    this.reflector = new Reflector(geo, {
      shader, clipBias: 0.003,
      textureWidth: Math.round(innerWidth * scale), textureHeight: Math.round(innerHeight * scale),
    });
    this.reflector.rotation.x = -Math.PI / 2;
    this.reflector.position.set(0, 0.004, 2.6 + d / 2);
    const m = this.reflector.material;
    m.transparent = true;
    m.blending = THREE.AdditiveBlending;
    m.depthWrite = false;
    this.reflector.renderOrder = 1;
    this.group.add(this.reflector);
    // Оновлюємо дзеркало через кадр: відбиття — найдорожчий прохід; зсув на 1 кадр непомітний
    const orig = this.reflector.onBeforeRender;
    this.reflFrame = 0;
    this.reflector.onBeforeRender = (...args) => {
      if (this.reflEvery <= 1 || (this.reflFrame++ % this.reflEvery) === 0) orig.apply(this.reflector, args);
    };
    this.reflEvery = 2;
  }

  setReflectionQuality(q) {
    const s = q === 'low' ? 0.2 : 0.32;
    this.reflector.getRenderTarget().setSize(Math.round(innerWidth * s), Math.round(innerHeight * s));
  }

  // ---------- взаємодія ----------
  hover(sign) {
    for (const s of this.signs) s.hoverT = s === sign ? 1 : 0;
  }
  toggle(sign, now) {
    sign.user = !sign.user;
    if (this.audio) this.audio.click();
  }
  resetUser() { this.signs.forEach((s) => (s.user = true)); }

  // ---------- кадр ----------
  update(now, dt, S) {
    const iso = this.isolate;
    // небо, туман, амбієнт
    const sky = this.engine.sky.material.uniforms;
    sky.uNight.value = this.night;
    sky.uDark.value = iso * 0.9;
    const fog = this.engine.scene.fog;
    fog.color.setRGB(0.09, 0.06, 0.04).lerp(new THREE.Color(0.025, 0.018, 0.013), this.night).multiplyScalar(1 - iso * 0.8);
    fog.density = 0.011 + iso * 0.035;
    this.hemi.intensity = THREE.MathUtils.lerp(0.5, 0.26, this.night) * (1 - iso * 0.95);
    this.hemi.color.setRGB(0.85, 0.62, 0.45).lerp(new THREE.Color(0.5, 0.4, 0.35), this.night);
    this.moon.intensity = THREE.MathUtils.lerp(0.35, 0.1, this.night) * (1 - iso);
    if (this.shared.winLit) this.shared.winLit.emissiveIntensity = THREE.MathUtils.lerp(0.05, 0.48, this.night) * (1 - iso);
    if (this.shared.lantern) this.shared.lantern.emissiveIntensity = this.lanternsOn * 3.2 * (1 - iso);
    if (this.shared.silhouette) this.shared.silhouette.color.setRGB(0.05, 0.04, 0.035).multiplyScalar(1 - this.night * 0.6 - iso * 0.4);

    // логотип
    const lv = this.logo.sw.update(now) * (1 - iso);
    this.logoMat.color.setRGB(1.0, 0.94, 0.86).multiplyScalar(0.25 + lv * 2.6);
    this.logoMat.opacity = 0.35 + lv * 0.65;
    this.logoLight.intensity = lv * 5;

    for (const s of this.signs) {
      s.hover += (s.hoverT - s.hover) * Math.min(1, dt * 8);
      const target = S.signs[s.id] > 0.5 && s.user && iso < 0.5;
      // хрест у секції 5 керується окремо
      const want = s.id === 'pharmacie' ? (target || S.crossLevel > 0.5) : target;
      s.sw.set(want, now);
      const v = s.sw.update(now);
      const boost = 1 + s.hover * 0.6;
      s.value = v;
      this.applySign(s, v, boost, now);
      const inter = this.interiors[s.id];
      if (inter) {
        if (inter.wall) inter.wall.emissiveIntensity = v * 0.1;
        if (inter.light) inter.light.color.setRGB(1, 0.88, 0.72).multiplyScalar(v * 1.3);
      }
      // хрест — найнасиченіший колір: слабше світло, а в секції 5 (вулиця згасла) майже нуль,
      // щоб хрест обертався в темряві, а не на зеленому фасаді
      const k = s.kind === 'cross' ? 1.8 * (1 - iso * 0.92) : s.kind === 'neon' ? 6 : 7;
      s.light.intensity = v * boost * k;
    }
    this.reflector.material.uniforms.uTime.value = now;
  }

  applySign(s, v, boost, now) {
    switch (s.kind) {
      case 'letters': {
        // літери загоряються по черзі (час, а не скрол)
        const age = s.sw.age(now);
        const n = s.letters.length;
        s.letters.forEach((l, i) => {
          let lv;
          if (s.sw.on) lv = RM ? Math.min(1, age / 0.5) : THREE.MathUtils.clamp((age - i * 0.085) / 0.06, 0, 1);
          else lv = THREE.MathUtils.clamp(1 - (age - (n - 1 - i) * 0.03) / 0.08, 0, 1) * (s.sw.offFrom > 0 ? 1 : 0);
          l.faces.forEach((f) => (f.emissiveIntensity = lv * 2.3 * boost));
        });
        break;
      }
      case 'tube':
        if (s.id === 'cafe') s.faces.forEach((f) => f.color.setRGB(1, 1, 1).multiplyScalar(0.08 * (1 - this.isolate) + v * 1.55 * boost));
        else {
          s.faces.forEach((f) => (f.emissiveIntensity = v * 1.3 * boost));
          s.fascia.emissiveIntensity = 0.06 + v * 0.35;
        }
        break;
      case 'cross': {
        // матриця «оживає» рядками
        const age = s.sw.age(now);
        const boot = s.sw.on ? (RM ? 1 : Math.min(1, age / 0.9)) : 1;
        this.cross.material.uniforms.uLevel.value = v * boost;
        this.cross.material.uniforms.uBoot.value = boot;
        s.faces.forEach((f) => (f.emissiveIntensity = v * 1.6 * boost));
        break;
      }
      case 'neon': {
        const hum = RM ? 1 : 0.97 + Math.sin(now * 31) * 0.015 + Math.sin(now * 7.3) * 0.015;
        s.faces.forEach((f) => (f.emissiveIntensity = v * 3.2 * boost * hum));
        break;
      }
      case 'screen': {
        const age = s.sw.age(now);
        const boot = s.sw.on ? (RM ? 1 : Math.min(1, age / 1.1)) : 1;
        for (const d of [this.banner, this.screen]) {
          d.material.uniforms.uLevel.value = v * boost;
          d.material.uniforms.uBoot.value = boot;
        }
        break;
      }
    }
  }

  paintDisplays(now, crossActive) {
    if (this.signs[2].value > 0.01 || crossActive) this.cross.paint(now);
    if (this.signs[4].value > 0.01) { this.banner.paint(now); this.screen.paint(now); }
  }
}
