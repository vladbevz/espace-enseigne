// Секція 4: відео цеху на весь екран усередині тієї самої WebGL-сцени,
// прив'язане до скролу. Вхід — світлова «шторка» (смуга світла лампи), вихід — пропалювання
// іскрами зварювання. Плюс частинки-іскри, що збираються в LED-сітку хреста.
import * as THREE from 'three';
import { RM } from './ignite.js';

export class AtelierVideo {
  constructor(engine, src) {
    this.engine = engine;
    const v = (this.video = document.createElement('video'));
    v.src = src;
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.crossOrigin = 'anonymous';
    this.duration = 10.5;
    v.addEventListener('loadedmetadata', () => (this.duration = v.duration || 10.5));
    v.addEventListener('seeked', () => (this.tex.needsUpdate = true));
    this.tex = new THREE.VideoTexture(v);
    this.tex.colorSpace = THREE.NoColorSpace; // декодуємо sRGB у шейдері вручну (pow 2.2)
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true,
      uniforms: {
        tVideo: { value: this.tex },
        uReveal: { value: 0 },
        uBurn: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D tVideo; uniform float uReveal; uniform float uBurn; uniform float uTime;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec3 c = texture2D(tVideo, vUv).rgb;
          // кольори відео лінійні для HDR-ланцюжка
          c = pow(c, vec3(2.2));
          // притінення під текстом: заголовок і факти зліва, шапка й примітка вгорі, етапи внизу
          c *= 0.82 * mix(0.42, 1.0, smoothstep(0.02, 0.55, vUv.x))
                    * mix(1.0, 0.45, smoothstep(0.72, 1.0, vUv.y))
                    * mix(0.5, 1.0, smoothstep(0.0, 0.22, vUv.y));
          // 1) світлова шторка зліва направо
          float edge = uReveal * 1.3 - 0.15;
          float a = smoothstep(edge, edge - 0.04, vUv.x);
          float band = exp(-abs(vUv.x - edge) * 38.0) * step(0.001, uReveal) * step(uReveal, 0.999);
          // 2) пропалювання: шум-поріг з гарячою кромкою
          float nn = n(vUv * vec2(9.0, 6.0)) * 0.7 + n(vUv * 31.0) * 0.3;
          float d = length((vUv - 0.5) * vec2(1.6, 1.0));
          float th = uBurn * 1.25 - 0.1;
          float burnt = smoothstep(th - 0.02, th + 0.02, nn + (1.0 - d) * 0.35);
          float rim = (1.0 - smoothstep(0.0, 0.05, abs(nn + (1.0 - d) * 0.35 - th))) * step(0.001, uBurn);
          vec3 col = c * a * burnt;
          col += vec3(1.0, 0.72, 0.42) * band * 3.0;
          col += vec3(1.0, 0.45, 0.12) * rim * 4.0 * a;
          float alpha = max(a * burnt, max(band, rim * a));
          gl_FragColor = vec4(col, alpha);
        }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.quad.renderOrder = 1000;
    this.quad.visible = false;
    engine.camera.add(this.quad);
    this.lastSet = -1;
  }

  setTime(p) {
    const t = Math.min(this.duration - 0.05, Math.max(0, p * this.duration));
    if (Math.abs(t - this.lastSet) > 0.02 && this.video.readyState >= 1) {
      // fastSeek неточний; currentTime дає точний кадр, відео закодоване з частими ключовими кадрами
      this.video.currentTime = t;
      this.lastSet = t;
    }
  }

  update(now, S) {
    const on = S.videoReveal > 0.001 && S.videoBurn < 0.999;
    this.quad.visible = on;
    this.mat.uniforms.uReveal.value = S.videoReveal;
    this.mat.uniforms.uBurn.value = S.videoBurn;
    this.mat.uniforms.uTime.value = now;
    if (on) this.setTime(S.videoTime);
  }
}

// Іскри: спершу балістичні помаранчеві траєкторії, потім політ у вузли LED-сітки хреста
export class Sparks {
  constructor(engine, crossDist = 2.2, crossSize = 1.0, offX = 0) {
    this.engine = engine;
    const G = 40; // сітка хреста
    const targets = [];
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const u = (i + 0.5) / G - 0.5, v = (j + 0.5) / G - 0.5;
      if (Math.abs(u) < 1 / 6 || Math.abs(v) < 1 / 6) targets.push([u * crossSize + offX, v * crossSize]);
    }
    const extra = 380; // «вільні» іскри, що згасають, не долітаючи
    const N = targets.length + extra;
    const aTarget = new Float32Array(N * 3);
    const aVel = new Float32Array(N * 3);
    const aRand = new Float32Array(N * 2);
    for (let k = 0; k < N; k++) {
      const t = targets[k];
      if (t) { aTarget[k * 3] = t[0]; aTarget[k * 3 + 1] = t[1]; aTarget[k * 3 + 2] = -crossDist; }
      else { aTarget[k * 3 + 2] = 99; }
      const ang = Math.random() * Math.PI * 2;
      const up = 0.4 + Math.random() * 1.3;
      const sp = 0.4 + Math.random() * 1.4;
      aVel[k * 3] = Math.cos(ang) * sp;
      aVel[k * 3 + 1] = up;
      aVel[k * 3 + 2] = Math.sin(ang) * sp * 0.4;
      aRand[k * 2] = Math.random();
      aRand[k * 2 + 1] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('aTarget', new THREE.BufferAttribute(aTarget, 3));
    g.setAttribute('aVel', new THREE.BufferAttribute(aVel, 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(aRand, 2));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uAlpha: { value: 1 }, uPx: { value: innerHeight }, uDist: { value: crossDist }, uOff: { value: offX } },
      vertexShader: /* glsl */ `
        attribute vec3 aTarget; attribute vec3 aVel; attribute vec2 aRand;
        uniform float uT; uniform float uPx; uniform float uDist; uniform float uOff;
        varying vec3 vCol; varying float vA;
        void main(){
          float t1 = clamp(uT / 0.45, 0.0, 1.0);             // фаза 1: розліт
          float t2 = clamp((uT - 0.4 - aRand.x * 0.12) / 0.5, 0.0, 1.0); // фаза 2: збір у сітку
          float tt = t1 * 0.9;
          vec3 origin = vec3(uOff, -0.05, -uDist);
          vec3 ballistic = origin + aVel * tt + vec3(0.0, -2.2, 0.0) * tt * tt * 0.5;
          float free = step(50.0, aTarget.z);
          float e = t2 * t2 * (3.0 - 2.0 * t2);
          vec3 p = mix(ballistic, aTarget, e * (1.0 - free));
          vec4 mv = vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          vec3 hot = vec3(1.0, 0.62, 0.22) * 4.0;
          vec3 led = vec3(0.15, 1.0, 0.42) * 3.0;
          vCol = mix(hot, led, e);
          vA = step(0.001, uT) * (free > 0.5 ? (1.0 - t1) * (0.6 + aRand.y * 0.4) : 1.0);
          float size = mix(2.0 + aRand.y * 2.5, 5.5, e);
          gl_PointSize = size * uPx / 945.0;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol; varying float vA; uniform float uAlpha;
        void main(){
          vec2 d = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.1, length(d));
          gl_FragColor = vec4(vCol * a * vA * uAlpha, 1.0);
        }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 1001;
    this.points.visible = false;
    engine.camera.add(this.points);
  }

  update(S) {
    const t = S.sparks;
    this.points.visible = t > 0.001 && S.sparkAlpha > 0.001 && !RM;
    this.mat.uniforms.uT.value = t;
    this.mat.uniforms.uAlpha.value = S.sparkAlpha;
    this.mat.uniforms.uPx.value = innerHeight;
  }
}
