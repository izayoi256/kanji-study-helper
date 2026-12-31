// なぞりの判定。座標は書き順データと同じ 109×109 のます目。
export interface Pt { x: number; y: number }
export type Verdict = 'ok' | 'reverse' | 'order' | 'lifted' | 'start' | 'shape' | 'tap';

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export const length = (p: Pt[]) => p.reduce((s, q, i) => (i ? s + dist(p[i - 1], q) : 0), 0);

export function resample(pts: Pt[], n = 24): Pt[] {
  if (pts.length === 1) return Array.from({ length: n }, () => pts[0]);
  const total = length(pts);
  if (total === 0) return Array.from({ length: n }, () => pts[0]);
  const out: Pt[] = [pts[0]];
  const step = total / (n - 1);
  let acc = 0, need = step;
  for (let i = 1; i < pts.length && out.length < n; i++) {
    const d = dist(pts[i - 1], pts[i]);
    while (d > 0 && acc + d >= need - 1e-9 && out.length < n) {
      const t = (need - acc) / d;
      out.push({ x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t });
      need += step;
    }
    acc += d;
  }
  while (out.length < n) out.push(pts[pts.length - 1]);
  return out;
}

/** 細かい手ぶれを落とす。落とさないと、短い画で線の長さが実際より長く出る */
export function smooth(pts: Pt[], gap = 3): Pt[] {
  const out = [pts[0]];
  for (const p of pts) if (dist(p, out[out.length - 1]) >= gap) out.push(p);
  const last = pts[pts.length - 1];
  if (out.length > 1 && dist(last, out[out.length - 1]) > 0) out.push(last);
  return out;
}

const mean = (a: Pt[], b: Pt[]) => a.reduce((s, p, i) => s + dist(p, b[i]), 0) / a.length;

/** 甘めの基準。数字を大きくするほど、ずれを許す */
export const TOL = { start: 20, end: 23, mean: 13 };

function fits(user: Pt[], ref: Pt[]) {
  return dist(user[0], ref[0]) <= TOL.start && dist(user[23], ref[23]) <= TOL.end && mean(user, ref) <= TOL.mean;
}

/**
 * @param raw 指でなぞった線
 * @param refs その字の全部の画（それぞれ細かい点の列）
 * @param index 今書くべき画
 */
export function judge(raw: Pt[], refs: Pt[][], index: number): Verdict {
  const user = smooth(raw);
  const ref = resample(refs[index]);
  const refLen = length(refs[index]);
  const userLen = length(user);
  if (userLen < Math.min(4, refLen * 0.3)) return 'tap';
  const u = resample(user);

  const m = mean(u, ref);
  const back = [...u].reverse();
  // 逆向き。短い点では手ぶれと区別しにくいので、はっきり逆のときだけ
  if (mean(back, ref) < m * 0.7 && mean(back, ref) <= TOL.mean) return 'reverse';

  // まだ書いていない別の画のほうに、ずっと近いなら順番違い
  for (let i = index + 1; i < refs.length; i++) {
    const r = resample(refs[i]);
    if (!fits(u, r) && !fits(back, r)) continue;
    if (Math.min(mean(u, r), mean(back, r)) < m * 0.55 && m > 5) return 'order';
  }

  if (fits(u, ref) && userLen < refLen * 2 + 20) return 'ok';
  if (dist(u[0], ref[0]) > TOL.start) return 'start';

  // 始まりは合っていて、道筋の途中で指が離れた
  if (userLen < refLen * 0.85) {
    const part: Pt[] = [];
    let acc = 0;
    for (let i = 0; i < refs[index].length && acc <= userLen; i++) {
      if (i) acc += dist(refs[index][i - 1], refs[index][i]);
      part.push(refs[index][i]);
    }
    if (part.length > 1 && mean(u, resample(part)) <= TOL.mean * 0.8) return 'lifted';
  }
  return 'shape';
}
