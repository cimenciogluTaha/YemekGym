// Bardak ve makro kaplarının yüzey benzetimi: yaylı sütunlar + düşen damlalar. Çizimden bağımsızdır (test edilebilsin diye).

export interface Drop { x: number; y: number; vy: number; r: number; share: number; delay: number }
export interface Spray { x: number; y: number; vx: number; vy: number; r: number }

const COLS = 44;
const STIFF = 0.022, DAMP = 0.045, SPREAD = 0.22;
const GRAVITY = 0.42;

export class LiquidSim {
  h = new Float32Array(COLS);
  v = new Float32Array(COLS);
  drops: Drop[] = [];
  spray: Spray[] = [];
  /** Ekranda görünen ve bardağa inmiş doluluk (0–1) */
  level: number;
  landed: number;

  constructor(level: number, private width: number, private surfaceY: (level: number) => number, private scale = 1) {
    this.level = this.landed = level;
  }

  /** Su eklendi: doluluk, damlalar indikçe artar */
  pour(to: number, ml: number) {
    const pending = this.drops.reduce((a, d) => a + d.share, 0);
    const gain = to - this.landed - pending;
    const n = Math.max(3, Math.min(12, Math.round(ml / 50)));
    const start = this.drops.length ? Math.max(...this.drops.map((d) => d.delay)) + 3 : 0;
    for (let i = 0; i < n; i++) {
      this.drops.push({
        x: this.width / 2 + Math.sin(i * 1.9) * 5 * this.scale, y: -12, vy: 3,
        r: (3.2 + (i % 3) * 0.9) * this.scale, share: gain / n, delay: start + i * 3.4,
      });
    }
  }

  /** Su azaltıldı ya da gün değişti: damla olmadan iner */
  drain(to: number) {
    this.drops = [];
    this.landed = to;
    for (let i = 0; i < COLS; i++) this.v[i] += Math.sin((i / (COLS - 1)) * Math.PI * 2) * 0.9;
  }

  jump(to: number) {
    this.drops = []; this.spray = [];
    this.h.fill(0); this.v.fill(0);
    this.level = this.landed = to;
  }

  /** Yüzeye dokunuş: x (piksel) çevresinde çukur açar */
  touch(x: number, force: number) {
    const c = (x / this.width) * (COLS - 1);
    for (let i = 0; i < COLS; i++) {
      const d = (i - c) / 2.6;
      this.v[i] += force * Math.exp(-d * d);
    }
  }

  heightAt(x: number) {
    const p = Math.max(0, Math.min(COLS - 1.001, (x / this.width) * (COLS - 1)));
    const i = Math.floor(p);
    return this.h[i] + (this.h[i + 1] - this.h[i]) * (p - i);
  }

  step() {
    for (const d of this.drops) {
      if (d.delay > 0) { d.delay--; continue; }
      d.vy += GRAVITY; d.y += d.vy;
    }
    const y = this.surfaceY(this.level);
    // Sığ suda çukur tabanı geçmesin: damla en geç tabanda iner, dalga da derinlik kadar olur
    const floor = this.surfaceY(0) - 3, depth = Math.min(1, 0.2 + (this.surfaceY(0) - y) / 60) * this.scale;
    const hit = this.drops.filter((d) => d.delay <= 0 && d.y >= Math.min(floor, y + this.heightAt(d.x)));
    if (hit.length) {
      this.drops = this.drops.filter((d) => !hit.includes(d));
      for (const d of hit) {
        this.landed += d.share;
        this.touch(d.x, Math.min(5, d.vy * 0.3) * depth);
        for (let k = -1; k <= 1; k += 2) {
          this.spray.push({ x: d.x + k * 4, y: y - 2, vx: k * (0.7 + d.r * 0.16), vy: -(1.6 + d.vy * 0.13), r: d.r * 0.36 });
        }
      }
    }
    for (const s of this.spray) { s.vy += GRAVITY * 0.55; s.x += s.vx; s.y += s.vy; }
    this.spray = this.spray.filter((s) => s.y < y + 2);

    for (let i = 0; i < COLS; i++) this.v[i] += -STIFF * this.h[i] - DAMP * this.v[i];
    for (let i = 0; i < COLS; i++) {
      const l = this.h[Math.max(0, i - 1)], r = this.h[Math.min(COLS - 1, i + 1)];
      this.v[i] += SPREAD * (l + r - 2 * this.h[i]);
    }
    for (let i = 0; i < COLS; i++) this.h[i] += this.v[i];
    this.level += (this.landed - this.level) * 0.09;
  }

  /** Hareket bitti mi (çizim döngüsü durabilir) */
  get still() {
    if (this.drops.length || this.spray.length || Math.abs(this.landed - this.level) > 0.0008) return false;
    for (let i = 0; i < COLS; i++) if (Math.abs(this.h[i]) > 0.12 || Math.abs(this.v[i]) > 0.04) return false;
    return true;
  }
}
