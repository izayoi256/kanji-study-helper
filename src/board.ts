import { s } from './dom.ts';
import { judge, type Pt } from './trace.ts';

const NUM = 6.2; // 番号の丸の半径

/** 大きなます。「みる」と「なぞる」を受け持つ */
export class Board {
  readonly svg: SVGSVGElement;
  private paths: SVGPathElement[];
  private refs: Pt[][] = [];
  private guide = s('g');
  private inkLayer = s('g');
  private demo = s('circle', { r: 3.4, class: 'demo', visibility: 'hidden' });
  private raf = 0;
  private timer = 0;
  private pointer: { id: number; type: string; pts: Pt[]; line: SVGPolylineElement } | null = null;
  mode: 'watch' | 'trace' = 'watch';
  /** ここまでの画が書けている */
  done = 0;
  playing = false;

  constructor(private ds: string[], private on: { change: () => void; say: (m: string, tone?: 'good' | 'hint') => void }) {
    this.svg = s('svg', { viewBox: '0 0 109 109', class: 'board', role: 'img' });
    this.svg.append(s('path', { d: 'M54.5 3V106M3 54.5H106', class: 'cross' }));
    for (const d of ds) this.svg.append(s('path', { d, class: 'ghost' }));
    this.svg.append(this.guide);
    this.paths = ds.map((d) => { const p = s('path', { d, class: 'ink' }); this.svg.append(p); return p; });
    this.svg.append(this.demo, this.inkLayer);
    this.svg.addEventListener('pointerdown', (e) => this.down(e));
    this.svg.addEventListener('pointermove', (e) => this.move(e));
    this.svg.addEventListener('pointerup', (e) => this.up(e));
    this.svg.addEventListener('pointercancel', (e) => this.cancel(e));
    this.show(0);
  }

  /** 画面に出してから呼ぶ（線の長さは、置いたあとでないと測れない） */
  mount() {
    this.refs = this.paths.map((p) => {
      const L = p.getTotalLength();
      const n = Math.max(8, Math.ceil(L / 2));
      return Array.from({ length: n + 1 }, (_, i) => { const q = p.getPointAtLength((L * i) / n); return { x: q.x, y: q.y }; });
    });
  }

  destroy() { this.halt(); }

  private halt() {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.timer);
    this.playing = false;
    this.demo.setAttribute('visibility', 'hidden');
  }

  private show(n: number) {
    this.done = n;
    this.paths.forEach((p, i) => {
      p.style.strokeDasharray = '';
      p.style.visibility = i < n ? 'visible' : 'hidden';
      p.classList.remove('now');
    });
  }

  // ---------- みる ----------
  play(from = 0) {
    this.halt();
    this.setMode('watch');
    this.show(from);
    this.playing = true;
    this.on.change();
    this.drawNext(true);
  }

  /** 1画だけ動かして見せる */
  step(to: number) {
    this.halt();
    this.setMode('watch');
    const n = Math.max(0, Math.min(this.ds.length, to));
    if (n === 0) { this.show(0); this.on.change(); return; }
    this.show(n - 1);
    this.drawNext(false);
  }

  pause() { this.halt(); this.show(this.done); this.on.change(); }

  private drawNext(go: boolean) {
    const i = this.done;
    const p = this.paths[i];
    if (!p) { this.playing = false; this.on.change(); return; }
    const L = p.getTotalLength();
    const ms = 380 + L * 11;
    p.style.strokeDasharray = `0 ${L + 5}`;
    p.style.visibility = 'visible';
    p.classList.add('now');
    let t0 = 0;
    const tick = (t: number) => {
      t0 ||= t;
      const k = Math.min(1, (t - t0) / ms);
      p.style.strokeDasharray = `${L * k} ${L + 5}`;
      if (k < 1) { this.raf = requestAnimationFrame(tick); return; }
      p.style.strokeDasharray = '';
      this.done = i + 1;
      this.on.change();
      if (!go) return;
      this.timer = window.setTimeout(() => { p.classList.remove('now'); this.drawNext(true); }, 280);
    };
    this.raf = requestAnimationFrame(tick);
    this.on.change();
  }

  // ---------- なぞる ----------
  private setMode(m: 'watch' | 'trace') {
    this.mode = m;
    this.svg.classList.toggle('tracing', m === 'trace');
    this.guide.replaceChildren();
    this.inkLayer.replaceChildren();
    this.pointer = null;
  }

  trace() {
    this.halt();
    this.setMode('trace');
    this.show(0);
    this.next();
    this.on.say('1の まるから、やじるしの ほうへ なぞってね');
    this.on.change();
  }

  private next() {
    this.guide.replaceChildren();
    const i = this.done;
    if (i >= this.ds.length) {
      this.on.say('できた！', 'good');
      return;
    }
    const r = this.refs[i];
    const a = r[0], b = r[Math.min(3, r.length - 1)];
    const e = r[r.length - 1], f = r[Math.max(0, r.length - 4)];
    const deg = (Math.atan2(e.y - f.y, e.x - f.x) * 180) / Math.PI;
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    // 番号は始点の手前に置き、線の出だしを隠さない
    const clamp = (v: number) => Math.max(NUM + 1, Math.min(108 - NUM, v));
    const nx = clamp(a.x - ((b.x - a.x) / d) * (NUM + 3)), ny = clamp(a.y - ((b.y - a.y) / d) * (NUM + 3));
    this.guide.append(
      s('path', { d: this.ds[i], class: 'band' }),
      s('path', { d: this.ds[i], class: 'rail' }),
      s('path', { d: 'M-5 -4.6L2.4 0L-5 4.6Z', class: 'arrow', transform: `translate(${e.x} ${e.y}) rotate(${deg})` }),
      s('circle', { cx: a.x, cy: a.y, r: 3.2, class: 'start' }),
      s('g', { class: 'num', transform: `translate(${nx} ${ny})` },
        s('circle', { r: NUM }), s('text', { y: 0.4 }, String(i + 1))),
    );
    this.idle();
  }

  /** しばらく動きがなければ、点が道筋を動いて見せる */
  private idle(wait = 1600) {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.timer);
    this.demo.setAttribute('visibility', 'hidden');
    const p = this.paths[this.done];
    if (!p || this.mode !== 'trace') return;
    this.timer = window.setTimeout(() => {
      const L = p.getTotalLength(), ms = 700 + L * 14;
      let t0 = 0;
      const tick = (t: number) => {
        t0 ||= t;
        const k = (t - t0) / ms;
        if (k > 1.15) { this.idle(1200); return; }
        const q = p.getPointAtLength(L * Math.min(1, k));
        this.demo.setAttribute('cx', String(q.x));
        this.demo.setAttribute('cy', String(q.y));
        this.demo.setAttribute('visibility', 'visible');
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    }, wait);
  }

  private at(e: PointerEvent): Pt {
    const m = this.svg.getScreenCTM()!.inverse();
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return { x: q.x, y: q.y };
  }

  private down(e: PointerEvent) {
    if (this.mode !== 'trace' || this.done >= this.ds.length || e.button > 0) return;
    e.preventDefault();
    const pt = this.at(e);
    const cur = this.pointer;
    if (cur) {
      // 手のひらが先に触れていて、あとから正しい場所に指やペンが来たら、そちらを使う
      const s0 = this.refs[this.done][0];
      const far = (p: Pt) => Math.hypot(p.x - s0.x, p.y - s0.y);
      const better = (e.pointerType === 'pen' && cur.type !== 'pen') || (far(cur.pts[0]) > 25 && far(pt) <= 20);
      if (!better) return;
    }
    clearTimeout(this.timer);
    cancelAnimationFrame(this.raf);
    this.demo.setAttribute('visibility', 'hidden');
    const line = s('polyline', { class: 'finger' });
    this.inkLayer.replaceChildren(line);
    this.pointer = { id: e.pointerId, type: e.pointerType, pts: [pt], line };
    try { this.svg.setPointerCapture(e.pointerId); } catch { /* 取れなくても書ける */ }
  }

  private move(e: PointerEvent) {
    const p = this.pointer;
    if (!p || p.id !== e.pointerId) return;
    const evs = e.getCoalescedEvents?.() ?? [];
    for (const ev of evs.length ? evs : [e]) p.pts.push(this.at(ev));
    p.line.setAttribute('points', p.pts.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' '));
  }

  private cancel(e: PointerEvent) {
    if (this.pointer?.id !== e.pointerId) return;
    this.pointer = null;
    this.inkLayer.replaceChildren();
    this.idle();
  }

  private up(e: PointerEvent) {
    const p = this.pointer;
    if (!p || p.id !== e.pointerId) return;
    this.pointer = null;
    this.inkLayer.replaceChildren();
    const v = judge(p.pts, this.refs, this.done);
    if (v === 'ok') {
      this.show(this.done + 1);
      this.next();
      if (this.done < this.ds.length) this.on.say(`つぎは ${this.done + 1}かくめ`);
      this.on.change();
      return;
    }
    const n = this.done + 1;
    this.on.say({
      tap: `${n}の まるから、ゆびを はなさずに なぞってね`,
      reverse: `むきが はんたいだよ。${n}の まるから はじめるよ`,
      order: `その せんは もっと あと。つぎは ${n}の まるからだよ`,
      start: `${n}の まるから はじめるよ`,
      lifted: 'おしい！ とちゅうで はなさずに、つづけて かくよ',
      shape: 'オレンジの みちを、やじるしまで なぞってね',
    }[v], 'hint');
    // もう一度、始点と道筋を見せる
    const num = this.guide.querySelector('.num');
    num?.classList.remove('call');
    void (num as SVGGElement | null)?.getBoundingClientRect();
    num?.classList.add('call');
    this.idle(350);
  }
}

/** コマ図の1コマ */
export function frame(ds: string[], n: number): SVGSVGElement {
  const svg = s('svg', { viewBox: '0 0 109 109', 'aria-hidden': 'true' });
  ds.forEach((d, i) => { if (i < n) svg.append(s('path', { d, class: i === n - 1 ? 'ink now' : 'ink' })); });
  const p = svg.lastElementChild as SVGPathElement;
  const m = ds[n - 1].match(/^[Mm]\s*(-?[\d.]+)[ ,]?(-?[\d.]+)/);
  if (p && m) svg.append(s('circle', { cx: m[1], cy: m[2], r: 5.5, class: 'start' }));
  return svg;
}
