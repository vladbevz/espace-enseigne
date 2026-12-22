// Рендерер, камера, постобробка (помірний bloom, тонмапінг AgX, віньєтка, зерно) і небо.
import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode,
  VignetteEffect, NoiseEffect, BlendFunction, SMAAEffect, SMAAPreset, Effect,
} from 'postprocessing';

// Повноекранний «засвіт» світлом: камера входить у світну площину літери
class LightFillEffect extends Effect {
  constructor() {
    super('LightFill', /* glsl */ `
      uniform float amount;
      uniform vec3 tint;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        outputColor = vec4(mix(inputColor.rgb, tint, amount), inputColor.a);
      }`, {
      uniforms: new Map([
        ['amount', new THREE.Uniform(0)],
        ['tint', new THREE.Uniform(new THREE.Color(1.0, 0.75, 0.42))],
      ]),
    });
  }
}

export class Engine {
  constructor(canvas, { quality = 'high' } = {}) {
    this.canvas = canvas;
    this.quality = quality;
    const r = (this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: false, stencil: false, depth: true, powerPreference: 'high-performance',
    }));
    r.setPixelRatio(0.8); // стартова роздільність рендера; далі адаптується під fps
    this.scale = 0.8;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping; // тонмапінг робить композер (HDR-буфер)
    r.setClearColor(0x0d0a08, 1);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.05, 400);
    this.scene.add(this.camera);

    this.composer = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new BloomEffect({
      mipmapBlur: true, luminanceThreshold: 0.95, luminanceSmoothing: 0.3,
      intensity: 0.85, radius: 0.62, resolutionScale: 0.5,
    });
    this.bloom.mipmapBlurPass.levels = 6;
    this.fill = new LightFillEffect();
    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
    this.vignette = new VignetteEffect({ darkness: 0.5, offset: 0.32 });
    this.noise = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false });
    this.noise.blendMode.opacity.value = 0.06;
    this.smaa = new SMAAEffect({ preset: SMAAPreset.LOW });
    this.composer.addPass(new EffectPass(this.camera, this.bloom, this.fill, this.tone, this.vignette, this.noise));
    this.composer.addPass(new EffectPass(this.camera, this.smaa));

    this.sky = this.makeSky();
    this.scene.add(this.sky);
    this.scene.fog = new THREE.FogExp2(0x15100c, 0.012);

    this.resize();
    addEventListener('resize', () => this.resize());
  }

  // Динамічна роздільність: рендер у меншому буфері, браузер масштабує canvas до вікна
  setScale(k) {
    this.scale = k;
    this.renderer.setPixelRatio(k);
    this.resize();
  }

  setQuality(q) {
    // Спрощення при низькому fps: спершу bloom/постобробка
    this.quality = q;
    this.bloom.resolution.scale = q === 'low' ? 0.35 : 0.5;
    this.noise.blendMode.opacity.value = q === 'low' ? 0 : 0.06;
  }

  makeSky() {
    // Градієнтне небо: сутінки (теплий бурштин біля обрію) -> ніч (майже чорне з теплим заревом міста)
    const g = new THREE.SphereGeometry(300, 32, 16);
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uNight: { value: 0 },
        uDark: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir; uniform float uNight; uniform float uDark;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
        void main(){
          float y = clamp(vDir.y, -0.2, 1.0);
          // сутінки: глибокий оливково-сірий угорі, бурштин і цегла біля обрію
          vec3 duskTop = vec3(0.055, 0.05, 0.06);
          vec3 duskMid = vec3(0.22, 0.12, 0.07);
          vec3 duskHor = vec3(0.62, 0.3, 0.12);
          vec3 nightTop = vec3(0.008, 0.007, 0.009);
          vec3 nightHor = vec3(0.09, 0.045, 0.02);
          vec3 dusk = mix(duskHor, duskMid, smoothstep(0.0, 0.12, y));
          dusk = mix(dusk, duskTop, smoothstep(0.1, 0.5, y));
          vec3 night = mix(nightHor, nightTop, smoothstep(0.0, 0.35, y));
          vec3 col = mix(dusk, night, uNight);
          // рідкі зорі лише вночі
          vec2 st = floor(vDir.xz / max(0.2, vDir.y) * 220.0);
          float s = step(0.9975, h(st)) * smoothstep(0.15, 0.5, y) * uNight;
          col += vec3(0.9, 0.85, 0.75) * s * 0.6;
          col *= (1.0 - uDark);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = -10;
    return mesh;
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render(dt) {
    this.sky.position.copy(this.camera.position);
    this.composer.render(dt);
  }
}
