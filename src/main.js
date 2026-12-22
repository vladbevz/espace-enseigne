// Точка входу: одна постійна WebGL-сцена на весь сайт. Скрол (Lenis + ScrollTrigger,
// синхронізовані з gsap.ticker) керує камерою, часом доби та станом кожної вивіски.
// Усі зміни зібрані в ОДНОМУ майстер-таймлайні з fromTo-твінами: так анімації коректно
// працюють у зворотному напрямку і при швидкому скролі (немає конфліктів між секціями).
import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { Engine } from './world/engine.js';
import { Street } from './world/street.js';
import { Anatomy, ANAT_ORIGIN } from './world/anatomy.js';
import { AtelierVideo, Sparks } from './world/atelier.js';
import { VisitorSign, DEFAULT_NAME, sanitize } from './world/visitor.js';
import { RM } from './world/ignite.js';
import { Audio } from './audio.js';
import { LightPool } from './world/lights.js';

gsap.registerPlugin(ScrollTrigger);

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

// ---------- спільний стан, яким керує скрол ----------
const S = {
  cam: { x: 11, y: 8.2, z: 27.5, tx: 14.5, ty: 6.6, tz: 0, fov: 38 },
  parallax: 1,
  night: 0,
  lanterns: 0,
  signs: { boulangerie: 0, cafe: 0, pharmacie: 0, optique: 0, restaurant: 0, fleuriste: 0 },
  caption: -1,
  flash: 0,
  anat: 0,
  explode: 0,
  anatYaw: 0,
  letterGlow: 1,
  lay: 0,
  labels: 0,
  benchLight: 0,
  videoReveal: 0,
  videoTime: 0,
  videoBurn: 0,
  fact: -1,
  sparks: 0,
  sparkAlpha: 1,
  isolate: 0,
  crossLevel: 0,
  crossMode: 0,
  count1: 0,
  count2: 0,
  crossSpin: 0,
  visitor: 0,
};
const SIGN_IDS = Object.keys(S.signs);
const CROSS_MODES = [
  ['pattern', 'Motif lumineux'],
  ['count1', 'Plus de 1 200 croix installées'],
  ['count2', 'Plus de 10 ans d’expérience'],
  ['time', 'Heure'],
  ['temp', 'Température'],
  ['garde', 'Pharmacie de garde'],
  ['spiral', 'Animation'],
];

// ---------- ініціалізація ----------
const Q = new URLSearchParams(location.search);
const engine = new Engine($('#gl'));
if (Q.get('dpr')) engine.setScale(Number(Q.get('dpr')));
const audio = new Audio();
const pool = new LightPool(engine.scene, 6);
const street = new Street(engine, audio, pool);
const anatomy = new Anatomy(engine, pool);
const video = new AtelierVideo(engine, '/video/atelier.mp4');
// хрест у кадрі зміщений праворуч (ліворуч — текст), іскри летять у ту ж точку
const CROSS_DIST = 2.5, CROSS_OFF = 0.46;
const sparks = new Sparks(engine, CROSS_DIST, 1.0, CROSS_OFF);
let visitor;
window.__dbg = { S, street, engine, THREE };

const loadbar = $('#loadbar');
let loaded = 0;
const bump = (k) => { loaded += k; loadbar.style.transform = `scaleX(${Math.min(1, loaded)})`; };

async function boot() {
  await Promise.all([
    document.fonts.load('760 100px "Bricolage Display"'),
    document.fonts.load('400 17px "Instrument Sans"'),
  ]).catch(() => {});
  bump(0.1);
  await street.load('/models/street.glb', (p) => (loadbar.style.transform = `scaleX(${0.1 + p * 0.5})`));
  bump(0.5);
  if (Q.has('noreflect')) street.reflector.visible = false;
  if (Q.has('nobloom')) engine.bloom.intensity = 0;
  await anatomy.load('/models/letter.glb');
  bump(0.15);
  visitor = new VisitorSign(engine, street.votreAnchor, audio, pool);
  await visitor.load('/fonts/BricolageDisplay.ttf');
  bump(0.15);

  // попередня компіляція шейдерів, щоб не було фризів при першій появі об'єктів
  anatomy.group.visible = true;
  video.quad.visible = true;
  sparks.points.visible = true;
  engine.renderer.compile(engine.scene, engine.camera);
  anatomy.group.visible = false;
  video.quad.visible = false;
  sparks.points.visible = false;
  bump(0.1);

  setupScroll();
  setupUI();
  setupPointer();
  gsap.ticker.add(tick);
  $('#loader').classList.add('is-done');
  intro();
}

// ---------- поява hero: спалахує лише назва Espace Enseigne ----------
function intro() {
  const now = performance.now() / 1000;
  setTimeout(() => street.logo.sw.set(true, performance.now() / 1000), RM ? 0 : 500);
  const lines = $$('.h1 .line');
  if (RM) return;
  gsap.from(lines, { yPercent: 40, opacity: 0, duration: 1.3, ease: 'expo.out', stagger: 0.12, delay: 1.5 });
  gsap.from(['.lede', '.hero .btn', '.scrollcue'], { y: 18, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: 0.1, delay: 1.9 });
  void now;
}

// ---------- камери ----------
function poses() {
  const P = {};
  P.hero = { x: 11, y: 8.2, z: 27.5, tx: 14.5, ty: 6.6, tz: 0, fov: 38 };
  const shop = street.shopPos;
  const crossP = street.crossObj.getWorldPosition(new THREE.Vector3());
  const beatX = {
    boulangerie: shop.boulangerie.x,
    cafe: shop.cafe.x - 0.6,
    pharmacie: (shop.pharmacie.x + crossP.x) / 2,
    optique: shop.optique.x,
    restaurant: shop.restaurant.x,
    fleuriste: shop.fleuriste.x,
  };
  P.beats = SIGN_IDS.map((id) => {
    const X = beatX[id];
    const up = id === 'pharmacie' ? 0.6 : 0;
    return { x: X - 4.2, y: 1.85 + up * 0.3, z: 10.2, tx: X + 0.9, ty: 3.9 + up, tz: 0, fov: 42 };
  });
  P.reveal = { x: 0, y: 7.2, z: 33, tx: 0, ty: 5.4, tz: 0, fov: 40 };
  // влітання в першу літеру BOULANGERIE
  const bb = new THREE.Box3().setFromObject(street.boulFirst);
  const B = bb.getCenter(new THREE.Vector3());
  P.bNear = { x: B.x + 0.7, y: B.y - 0.15, z: 2.4, tx: B.x, ty: B.y, tz: bb.max.z, fov: 34 };
  P.bIn = { x: B.x, y: B.y + 0.02, z: bb.max.z + 0.05, tx: B.x, ty: B.y + 0.02, tz: bb.max.z - 1, fov: 30 };
  // анатомія
  const A = ANAT_ORIGIN;
  P.aIn = { x: A.x, y: A.y + 1.45, z: 0.14, tx: A.x, ty: A.y + 1.45, tz: -1, fov: 30 };
  P.aFront = { x: A.x + 0.25, y: A.y + 1.55, z: 2.6, tx: A.x, ty: A.y + 1.42, tz: 0, fov: 34 };
  // зсув уздовж «правого» вектора камери: розкладена літера праворуч від заголовка
  P.aExplode = { x: A.x + 1.05, y: A.y + 1.95, z: 3.55, tx: A.x - 0.55, ty: A.y + 1.36, tz: 0.3, fov: 36 };
  P.aBench = { x: A.x + 0.95, y: A.y + 2.15, z: 1.55, tx: A.x, ty: A.y + 0.95, tz: 0, fov: 38 };
  // хрест: камера перпендикулярно до площини хреста; зсув по z кладе хрест у праву частину кадру
  P.cross = { x: crossP.x + CROSS_DIST, y: crossP.y, z: crossP.z + CROSS_OFF, tx: crossP.x, ty: crossP.y, tz: crossP.z + CROSS_OFF, fov: 35 };
  P.crossMid = { x: crossP.x + 5.5, y: 4.6, z: 8.5, tx: crossP.x + 1.5, ty: 4.2, tz: 0, fov: 38 };
  P.final = { x: -3.3, y: 2.9, z: 14.2, tx: -3.3, ty: 3.9, tz: 0, fov: 42 };
  return P;
}

// ---------- майстер-таймлайн ----------
let master;
function setupScroll() {
  const lenis = new Lenis({ duration: 1.15, smoothWheel: true, wheelMultiplier: 0.85 });
  window.__lenis = lenis;
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  build();
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(build, 200); });
}

function build() {
  if (master) { master.scrollTrigger.kill(); master.kill(); }
  const P = poses();
  const secs = $$('.sec');
  const vh = innerHeight;
  const ends = secs.map((s) => s.offsetTop + s.offsetHeight - vh);
  const R = secs.map((s, k) => [k === 0 ? 0 : ends[k - 1], ends[k]]);
  const total = ends[ends.length - 1];
  const tl = (master = gsap.timeline({ paused: true, defaults: { ease: 'none', immediateRender: false } }));
  tl.set({}, {}, total); // повна довжина = довжина скролу в px
  const at = (k, p) => R[k][0] + (R[k][1] - R[k][0]) * p;
  const len = (k, dp) => (R[k][1] - R[k][0]) * dp;
  const camEase = RM ? 'steps(1)' : 'power2.inOut';
  const cam = (k, from, to, p0, p1, ease = camEase) =>
    tl.fromTo(S.cam, { ...from }, { ...to, duration: len(k, p1 - p0), ease }, at(k, p0));
  const val = (k, obj, from, to, p0, p1, ease = 'none') =>
    tl.fromTo(obj, from, { ...to, duration: Math.max(0.001, len(k, p1 - p0)), ease }, at(k, p0));
  const set = (k, obj, v, p) => tl.set(obj, v, at(k, p));

  // ===== 1. Hero: сутінки -> ніч, камера опускається до тротуару =====
  val(0, S, { night: 0 }, { night: 1 }, 0.18, 0.95, 'power1.inOut');
  val(0, S, { lanterns: 0 }, { lanterns: 1 }, 0.55, 0.85);
  val(0, S, { parallax: 1 }, { parallax: 0 }, 0.3, 0.7);
  cam(0, P.hero, P.beats[0], 0.38, 1.0);
  tl.fromTo('.hero', { y: 0, opacity: 1 }, { y: -120, opacity: 0, duration: len(0, 0.3), ease: 'power2.in' }, at(0, 0.2));
  tl.fromTo('.scrollcue', { opacity: 1 }, { opacity: 0, duration: len(0, 0.1) }, at(0, 0.12));

  // ===== 2. La rue s’allume: шість вивісок =====
  const beat = (i) => 0.08 + i * 0.112;
  SIGN_IDS.forEach((id, i) => {
    if (i > 0) cam(1, P.beats[i - 1], P.beats[i], beat(i) - 0.075, beat(i) + 0.01);
    set(1, S.signs, { [id]: 0 }, beat(i) - 0.02);
    set(1, S.signs, { [id]: 1 }, beat(i) + 0.012);
    set(1, S, { caption: i - 1 }, beat(i) - 0.04);
    set(1, S, { caption: i }, beat(i) - 0.039);
  });
  tl.fromTo('.street-head', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: len(1, 0.04) }, at(1, 0.0));
  tl.fromTo('.street-head', { opacity: 1 }, { opacity: 0, duration: len(1, 0.04) }, at(1, 0.16));
  const last = beat(5);
  set(1, S, { caption: 5 }, last + 0.08);
  set(1, S, { caption: -1 }, last + 0.081);
  cam(1, P.beats[5], P.reveal, last + 0.06, last + 0.16);              // вся вулиця світиться
  cam(1, P.reveal, P.bNear, last + 0.2, last + 0.29, RM ? 'steps(1)' : 'power3.inOut'); // проліт до «B»
  cam(1, P.bNear, P.bIn, last + 0.29, 1.0, RM ? 'steps(1)' : 'power2.in');
  val(1, S, { flash: 0 }, { flash: 1 }, 0.955, 1.0, 'power2.in');       // літера заповнює екран світлом

  // ===== 3. Anatomie: літера зсередини =====
  set(2, S, { anat: 0 }, 0.0);
  set(2, S, { anat: 1 }, 0.001);
  cam(2, P.aIn, P.aFront, 0.0, 0.14, RM ? 'steps(1)' : 'power2.out');
  val(2, S, { flash: 1 }, { flash: 0 }, 0.0, 0.06, 'power2.out');
  val(2, S, { letterGlow: 1 }, { letterGlow: 1 }, 0.0, 0.01);
  val(2, S, { explode: 0, anatYaw: 0 }, { explode: 1, anatYaw: -0.55 }, 0.16, 0.38, RM ? 'steps(1)' : 'power2.inOut');
  cam(2, P.aFront, P.aExplode, 0.16, 0.38);
  val(2, S, { labels: 0 }, { labels: 1 }, 0.3, 0.38);
  val(2, S, { labels: 1 }, { labels: 0 }, 0.68, 0.72);
  val(2, S, { explode: 1, anatYaw: -0.55 }, { explode: 0, anatYaw: 0 }, 0.7, 0.84, RM ? 'steps(1)' : 'power2.inOut');
  val(2, S, { letterGlow: 1 }, { letterGlow: 0 }, 0.8, 0.88);
  val(2, S, { lay: 0 }, { lay: 1 }, 0.84, 0.98, RM ? 'steps(1)' : 'power2.inOut');
  val(2, S, { benchLight: 0 }, { benchLight: 1 }, 0.8, 0.95);
  cam(2, P.aExplode, P.aBench, 0.8, 1.0);
  // текст з'являється після засвіту і йде разом з укладанням літери на верстак
  tl.fromTo('.anat', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: len(2, 0.07), ease: 'power2.out' }, at(2, 0.05));
  tl.fromTo('.anat', { opacity: 1, y: 0 }, { opacity: 0, y: -40, duration: len(2, 0.06), ease: 'power2.in' }, at(2, 0.92));

  // ===== 4. L’atelier: відео, прив'язане до скролу =====
  val(3, S, { videoReveal: 0 }, { videoReveal: 1 }, 0.0, 0.08, 'power1.inOut');
  val(3, S, { videoTime: 0 }, { videoTime: 1 }, 0.08, 0.84);
  // факти синхронно з планами ролика (час / 10,5 с)
  const vt = (sec) => 0.08 + (sec / 10.5) * 0.76;
  set(3, S, { fact: -1 }, 0.02); set(3, S, { fact: 0 }, 0.021);
  set(3, S, { fact: 1 }, vt(1.5));
  set(3, S, { fact: 2 }, vt(4.0));
  set(3, S, { fact: -1 }, vt(5.9));
  set(3, S, { fact: 3 }, vt(7.7));
  set(3, S, { fact: -1 }, 0.86);
  // вихід: іскри зварювання пропалюють кадр і летять у LED-сітку хреста
  set(3, S, { anat: 1, isolate: 0 }, 0.849);
  set(3, S, { anat: 0, isolate: 1 }, 0.85);
  cam(3, P.aBench, P.cross, 0.85, 0.8501, 'none');
  val(3, S, { videoBurn: 0 }, { videoBurn: 1 }, 0.86, 0.97, 'power1.in');
  val(3, S, { sparks: 0 }, { sparks: 0.5 }, 0.86, 1.0);
  tl.fromTo('.atelier, .steps, .render-note', { opacity: 1 }, { opacity: 0, duration: len(3, 0.06) }, at(3, 0.86));

  // ===== 5. La croix =====
  val(4, S, { sparks: 0.5 }, { sparks: 1 }, 0.0, 0.09);
  set(4, S, { crossLevel: 0 }, 0.07);
  set(4, S, { crossLevel: 1 }, 0.071);
  val(4, S, { sparkAlpha: 1 }, { sparkAlpha: 0 }, 0.085, 0.12);
  tl.fromTo('.croix', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: len(4, 0.05), ease: 'power2.out' }, at(4, 0.07));
  const modeAt = [0.0, 0.12, 0.3, 0.44, 0.55, 0.65, 0.77];
  modeAt.forEach((p, i) => { set(4, S, { crossMode: Math.max(0, i - 1) }, p); set(4, S, { crossMode: i }, p + 0.0005); });
  val(4, S, { count1: 0 }, { count1: 1200 }, 0.13, 0.26, 'power2.out');
  val(4, S, { count2: 0 }, { count2: 10 }, 0.31, 0.4, 'power1.out');
  val(4, S, { crossSpin: 0 }, { crossSpin: Math.PI * 2 }, 0.1, 0.88, 'power1.inOut');
  // хрест віддаляється й стає однією з вивісок вулиці, вулиця повністю освітлена
  cam(4, P.cross, P.crossMid, 0.86, 0.95, RM ? 'steps(1)' : 'power2.in');
  val(4, S, { isolate: 1 }, { isolate: 0 }, 0.9, 0.98);
  tl.fromTo('.croix', { opacity: 1, y: 0 }, { opacity: 0, y: -40, duration: len(4, 0.06), ease: 'power2.in' }, at(4, 0.86));
  set(4, S, { crossLevel: 1 }, 0.995);
  set(4, S, { crossLevel: 0 }, 0.996);

  // ===== 6. À votre tour =====
  cam(5, P.crossMid, P.final, 0.0, 0.42, RM ? 'steps(1)' : 'power2.out');
  set(5, S, { visitor: 0 }, 0.2);
  set(5, S, { visitor: 1 }, 0.201);
  tl.fromTo('.tour', { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: len(5, 0.2), ease: 'power2.out' }, at(5, 0.25));
  tl.fromTo('.foot', { opacity: 0 }, { opacity: 1, duration: len(5, 0.2) }, at(5, 0.4));

  ScrollTrigger.create({
    trigger: '#main', start: 0, end: total, scrub: true, animation: master,
    onUpdate: (st) => ($('#progress').style.transform = `scaleX(${st.progress})`),
  });
  master.progress(0);
  ScrollTrigger.refresh();
}

// ---------- UI ----------
function setupUI() {
  const btn = $('#sound');
  btn.addEventListener('click', () => {
    const on = audio.toggle();
    btn.setAttribute('aria-pressed', String(on));
    btn.querySelector('.sound__label').textContent = on ? 'Son activé' : 'Son coupé';
  });
  // перемикач світла літери
  $$('.anat .switch button').forEach((b) => b.addEventListener('click', () => {
    $$('.anat .switch button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    anatomy.setLight(b.dataset.light);
    audio.click(0.7);
  }));
  // вивіска відвідувача
  const input = $('#shopname');
  const count = $('#count');
  let style = 'boitiers';
  let deb;
  const refresh = () => {
    const raw = sanitize(input.value);
    if (raw !== input.value) {
      const pos = input.selectionStart;
      input.value = raw;
      input.setSelectionRange(pos, pos);
    }
    count.textContent = `${[...input.value].length} / 18`;
    clearTimeout(deb);
    deb = setTimeout(() => visitor.set(input.value || DEFAULT_NAME, style), 110);
  };
  input.addEventListener('input', refresh);
  input.addEventListener('focus', () => { if (input.value === DEFAULT_NAME) input.select(); });
  $$('#styles button').forEach((b) => b.addEventListener('click', () => {
    $$('#styles button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    style = b.dataset.style;
    visitor.set(input.value || DEFAULT_NAME, style);
  }));
  refresh();
}

// ---------- курсор: паралакс, наведення, клік, слід на хресті ----------
const pointer = { x: 0, y: 0, sx: 0, sy: 0, px: -1, py: -1, moved: false, inside: false };
const ray = new THREE.Raycaster();
let hovered = null;
function setupPointer() {
  addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / innerHeight) * 2 + 1;
    pointer.moved = true;
    pointer.inside = true;
  });
  document.addEventListener('pointerleave', () => (pointer.inside = false));
  addEventListener('click', (e) => {
    if (e.target.closest('a, button, input, label')) return;
    if (hovered && street.group.visible) street.toggle(hovered, performance.now() / 1000);
  });
}

function pick(now) {
  if (!pointer.moved) return;
  pointer.moved = false;
  ray.setFromCamera({ x: pointer.x, y: pointer.y }, engine.camera);
  // наведення на вивіски (вулиця видима й не згасла)
  let h = null;
  if (street.group.visible && S.isolate < 0.5 && !S.anat) {
    const hit = ray.intersectObjects(street.hitList, true)[0];
    if (hit) h = hit.object.userData.sign;
  }
  if (h !== hovered) {
    hovered = h;
    street.hover(h);
    document.body.style.cursor = h ? 'pointer' : '';
  }
  // слід світла на LED-матриці хреста (секція 5)
  if (S.crossLevel > 0.5 && S.isolate > 0.5) {
    const hit = ray.intersectObject(street.crossObj, true)[0];
    if (hit && hit.uv) street.cross.stamp(hit.uv.x, hit.uv.y);
  }
}

// ---------- кадр ----------
const tmp = new THREE.Vector3();
const fps = { frames: 0, t: 0, value: 60, low: 0, quality: 'high' };
window.__fps = () => fps.value;
window.__scale = () => engine.scale;
const fpsEl = location.search.includes('fps') ? Object.assign(document.body.appendChild(document.createElement('div')), {
  style: 'position:fixed;right:12px;bottom:12px;z-index:99;font:12px monospace;color:#9f9;background:rgba(0,0,0,.5);padding:4px 6px',
}) : null;

let lastVisitor = 0;
const prof = { js: 0, n: 0 };
window.__prof = () => ({ js: +(prof.js / Math.max(1, prof.n)).toFixed(2), merged: street.mergedCount });
function tick(time, deltaMS) {
  const _t0 = performance.now();
  const dt = Math.min(0.1, deltaMS / 1000);
  const now = performance.now() / 1000;

  // fps і адаптивна якість: спершу спрощуємо відбиття й постобробку
  fps.frames++; fps.t += dt;
  if (fps.t >= 1) {
    fps.value = Math.round(fps.frames / fps.t);
    fps.frames = 0; fps.t = 0;
    if (fpsEl) fpsEl.textContent = `${fps.value} fps · ${fps.quality} · ×${engine.scale}`;
    // адаптивна роздільність рендера (0.6–1.0) з гістерезисом
    if (!Q.get('dpr') && !document.hidden) {
      if (fps.value < 54 && engine.scale > 0.6) { engine.setScale(Math.max(0.6, +(engine.scale - 0.1).toFixed(2))); fps.high = 0; }
      else if (fps.value >= 59) { fps.high = (fps.high || 0) + 1; if (fps.high >= 4 && engine.scale < 1) { engine.setScale(Math.min(1, +(engine.scale + 0.05).toFixed(2))); fps.high = 0; } }
      // якщо навіть 0.6 не дає 50 fps — спрощуємо відбиття й постобробку
      fps.low = fps.value < 50 && engine.scale <= 0.6 ? fps.low + 1 : 0;
      if (fps.low >= 3 && fps.quality === 'high') {
        fps.quality = 'low';
        engine.setQuality('low');
        street.setReflectionQuality('low');
        street.reflEvery = 3;
      }
    }
  }

  // камера + легкий паралакс за курсором (лише в hero; без нього при reduced motion)
  pointer.sx += (pointer.x - pointer.sx) * Math.min(1, dt * 3);
  pointer.sy += (pointer.y - pointer.sy) * Math.min(1, dt * 3);
  const par = RM ? 0 : S.parallax;
  const c = S.cam;
  engine.camera.position.set(c.x + pointer.sx * 0.9 * par, c.y + pointer.sy * 0.45 * par, c.z);
  if (engine.camera.fov !== c.fov) { engine.camera.fov = c.fov; engine.camera.updateProjectionMatrix(); }
  engine.camera.lookAt(tmp.set(c.tx + pointer.sx * 0.4 * par, c.ty + pointer.sy * 0.2 * par, c.tz));

  // які частини сцени видимі
  const videoFull = S.videoReveal >= 0.999 && S.videoBurn <= 0.001;
  anatomy.group.visible = !!S.anat && !videoFull;
  street.group.visible = !S.anat && !videoFull;
  engine.sky.visible = street.group.visible;
  anatomy.interactive = !!S.anat && S.explode > 0.6 && S.lay < 0.05;

  // вулиця
  street.night = S.night;
  street.isolate = S.isolate;
  street.lanternsOn = S.lanterns;
  // у фіналі вулиця повністю освітлена; у секції хреста — згасла
  const allOn = S.visitor > 0.5 || (S.isolate < 0.5 && S.crossLevel > 0.5);
  const sig = allOn ? Object.fromEntries(SIGN_IDS.map((k) => [k, 1])) : S.signs;
  if (S.visitor > 0.5 && !lastVisitor) street.resetUser();
  street.update(now, dt, { signs: sig, crossLevel: S.crossLevel });

  // хрест: режим матриці, обертання на кронштейні
  const cross = street.cross;
  cross.mode = S.isolate > 0.5 ? CROSS_MODES[S.crossMode][0] : 'pattern';
  cross.count = cross.mode === 'count1' ? S.count1 : S.count2;
  street.crossObj.quaternion.copy(street.crossHome).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), S.crossSpin + (S.isolate > 0.5 && !RM ? Math.sin(now * 0.6) * 0.06 : 0)));
  street.paintDisplays(now, S.isolate > 0.5);

  // анатомія, відео, іскри, вивіска відвідувача
  anatomy.update(now, dt, S);
  video.update(now, S);
  sparks.update(S);
  if (visitor) {
    visitor.setOn(S.visitor > 0.5);
    visitor.group.visible = street.group.visible && S.visitor > 0.5; // фасад темний до фіналу
    visitor.update(now, dt);
  }
  lastVisitor = S.visitor > 0.5 ? 1 : 0;

  // засвіт при вході в літеру
  engine.fill.uniforms.get('amount').value = S.flash;

  // звук: гудіння від неону та люмінесцентних коробів
  const humSrc = street.signs.filter((s) => s.kind === 'neon' || s.kind === 'tube').reduce((a, s) => a + s.value, 0)
    + (visitor && visitor.style === 'neon' ? visitor.sw.value : 0);
  audio.setHum(street.group.visible ? humSrc : 0);

  pool.update(engine.camera);
  pick(now);
  updateDOM();
  engine.render(dt);
  prof.js += performance.now() - _t0; prof.n++;
  if (prof.n > 120) { prof.js /= 2; prof.n /= 2; }
}

// ---------- текстові стани, залежні від скролу ----------
const signLis = $$('#signlist li');
const factLis = $$('#facts li');
const stepLis = $$('#steps li');
const STEP_T = [0, 1.5, 4.0, 5.83, 7.67, 9.0, 10.5];
let lastCaption = -2, lastFact = -2, lastMode = -1;
function updateDOM() {
  if (S.caption !== lastCaption) {
    signLis.forEach((li, i) => li.classList.toggle('is-on', i === S.caption));
    $('#hint2').style.opacity = S.caption >= 0 ? 1 : 0;
    lastCaption = S.caption;
  }
  if (S.fact !== lastFact) {
    factLis.forEach((li, i) => li.classList.toggle('is-on', i === S.fact));
    lastFact = S.fact;
  }
  const tsec = S.videoTime * 10.5;
  stepLis.forEach((li, i) => {
    const p = THREE.MathUtils.clamp((tsec - STEP_T[i]) / (STEP_T[i + 1] - STEP_T[i]), 0, 1);
    li.style.setProperty('--p', p);
    li.classList.toggle('is-on', p > 0);
  });
  if (S.crossMode !== lastMode) {
    $('#crossmode').textContent = CROSS_MODES[S.crossMode][1];
    $('#cf1').classList.toggle('is-on', S.crossMode >= 1);
    $('#cf2').classList.toggle('is-on', S.crossMode >= 2);
    lastMode = S.crossMode;
  }
}

boot().catch((e) => {
  console.error(e);
  $('.loader__txt').textContent = 'Impossible de charger la scène 3D.';
});
