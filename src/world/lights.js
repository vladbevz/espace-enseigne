// Пул реальних точкових джерел. Кожна вивіска/літера має «віртуальне» світло (VLight),
// а пул щокадру віддає N справжніх PointLight найвагомішим із них (яскравість × близькість до камери).
// Кількість світла в шейдерах стала, тож немає перекомпіляцій, а фрагментний шейдер удвічі дешевший.
import * as THREE from 'three';

export class VLight extends THREE.Object3D {
  constructor(color = 0xffffff, intensity = 0, distance = 10, decay = 1.6) {
    super();
    this.color = new THREE.Color(color);
    this.intensity = intensity;
    this.distance = distance;
    this.decay = decay;
    this.isVLight = true;
  }
}

export class LightPool {
  constructor(scene, n = 6) {
    this.lights = [];
    for (let i = 0; i < n; i++) {
      const L = new THREE.PointLight(0xffffff, 0, 10, 1.6);
      scene.add(L);
      this.lights.push(L);
    }
    this.sources = [];
    this.tmp = new THREE.Vector3();
  }

  add(v) { this.sources.push(v); return v; }

  update(camera) {
    const cam = camera.position;
    const fwd = camera.getWorldDirection(new THREE.Vector3());
    const scored = [];
    for (const s of this.sources) {
      if (s.intensity <= 0.001 || !s.parent || !isVisible(s)) continue;
      s.getWorldPosition(this.tmp);
      const d = this.tmp.distanceTo(cam);
      const toS = this.tmp.clone().sub(cam).normalize();
      const front = 0.35 + 0.65 * Math.max(0, toS.dot(fwd));
      const score = (s.intensity * front) / (1 + (d * d) / (s.distance * s.distance * 4));
      scored.push({ s, score, pos: this.tmp.clone() });
    }
    scored.sort((a, b) => b.score - a.score);
    this.lights.forEach((L, i) => {
      const e = scored[i];
      if (!e) { L.intensity = 0; return; }
      L.position.copy(e.pos);
      L.color.copy(e.s.color);
      L.intensity = e.s.intensity;
      L.distance = e.s.distance;
      L.decay = e.s.decay;
    });
  }
}

function isVisible(o) {
  for (let p = o; p; p = p.parent) if (p.visible === false) return false;
  return true;
}
