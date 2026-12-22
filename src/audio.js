// Звук через Web Audio, за замовчуванням вимкнений: тихе гудіння неону (100 Гц — подвоєна
// частота мережі 50 Гц) і клацання реле при перемиканні вивісок. Без аудіофайлів.
export class Audio {
  constructor() {
    this.enabled = false;
    this.ctx = null;
    this.humLevel = 0;
  }

  init() {
    if (this.ctx) return;
    const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    // гудіння: пилка 100 Гц + синус 200 Гц через фільтр
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    lp.Q.value = 0.7;
    this.hum = ctx.createGain();
    this.hum.gain.value = 0;
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 100;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 200;
    const g2 = ctx.createGain(); g2.gain.value = 0.5;
    o1.connect(lp); o2.connect(g2).connect(lp);
    lp.connect(this.hum).connect(this.master);
    o1.start(); o2.start();
    // буфер шуму для клацань
    const len = ctx.sampleRate * 0.08;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }

  toggle() {
    this.init();
    this.enabled = !this.enabled;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(this.enabled ? 0.9 : 0, t, 0.08);
    return this.enabled;
  }

  // інтенсивність гудіння: сума засвічених неонових/люмінесцентних вивісок
  setHum(level) {
    if (!this.ctx || !this.enabled) return;
    this.humLevel += (level - this.humLevel) * 0.1;
    this.hum.gain.setTargetAtTime(Math.min(0.05, this.humLevel * 0.018), this.ctx.currentTime, 0.1);
  }

  click(strength = 1) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22 * strength, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t);
    // глухий «тук» механіки реле
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.05);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.12 * strength, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    o.connect(og).connect(this.master);
    o.start(t);
    o.stop(t + 0.08);
  }

  relay(on) { this.click(on ? 1 : 0.6); }
}
