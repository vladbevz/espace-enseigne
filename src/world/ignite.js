// Часові «обвідні» ввімкнення вивісок. Скрол лише каже «увімкнено/вимкнено»;
// сама анімація йде за часом, тож не прискорюється при швидкому скролі.
// Безпека: у кожному патерні щонайбільше 3 спалахи за секунду (інтервал між спалахами ≥ 0,333 с).

export const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Патерни як списки [початок, кінець, рівень] у секундах; після останнього — рівне світло
const PATTERNS = {
  // неон: два короткі спалахи, потім стабільне світло
  neon: [[0, 0.1, 0.9], [0.1, 0.42, 0.05], [0.42, 0.52, 1], [0.52, 0.86, 0.15]],
  // люмінесцентний короб: тьмяний старт, пауза, впевнене світло
  tube: [[0, 0.08, 0.5], [0.08, 0.4, 0], [0.4, 0.5, 0.85], [0.5, 0.75, 0.3]],
  // логотип при завантаженні: коротке мерехтіння й рівне світло
  logo: [[0, 0.09, 1], [0.09, 0.36, 0.08], [0.36, 0.44, 0.7], [0.44, 0.78, 0.12], [0.78, 0.86, 1], [0.86, 1.12, 0.3]],
  // реле: майже миттєво
  relay: [[0, 0.05, 0.6]],
};

export function patternEnd(name) {
  const p = PATTERNS[name];
  return p[p.length - 1][1];
}

export function envelope(name, age) {
  if (age < 0) return 0;
  if (RM) return Math.min(1, age / 0.45); // без мерехтіння: плавне наростання
  const p = PATTERNS[name];
  for (const [a, b, v] of p) if (age >= a && age < b) return v;
  // після патерну — швидкий вихід на повну яскравість
  const end = p[p.length - 1][1];
  return Math.min(1, 0.6 + (age - end) * 6);
}

// Стан однієї вивіски: on/off ціль + час перемикання
export class Switch {
  constructor(pattern = 'relay') {
    this.pattern = pattern;
    this.on = false;
    this.t0 = -10;
    this.offFrom = 0;
    this.value = 0;
    this.onChange = null;
  }
  set(on, now) {
    if (on === this.on) return;
    this.on = on;
    this.offFrom = this.value;
    this.t0 = now;
    if (this.onChange) this.onChange(on);
  }
  update(now) {
    const age = now - this.t0;
    if (this.on) this.value = envelope(this.pattern, age);
    else this.value = Math.max(0, this.offFrom * (1 - age / 0.22));
    return this.value;
  }
  age(now) { return now - this.t0; }
}
