// テスト用: 書き順データ（M と C だけ）の線を点の列にする
import type { Pt } from '../src/trace.ts';
export function flatten(d: string): Pt[] {
  const tok = d.match(/[a-zA-Z]|-?(?:\d+\.\d*|\.\d+|\d+)/g)!;
  let i = 0, x = 0, y = 0, cx = 0, cy = 0, cmd = '';
  const out: Pt[] = [];
  const n = () => parseFloat(tok[i++]);
  while (i < tok.length) {
    if (/[a-zA-Z]/.test(tok[i])) cmd = tok[i++];
    const rel = cmd === cmd.toLowerCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    if (/m/i.test(cmd)) { x = ox + n(); y = oy + n(); cx = x; cy = y; out.push({ x, y }); continue; }
    let x1: number, y1: number;
    if (/c/i.test(cmd)) { x1 = ox + n(); y1 = oy + n(); }
    else if (/s/i.test(cmd)) { x1 = 2 * x - cx; y1 = 2 * y - cy; }
    else throw new Error(`知らない命令 ${cmd}`);
    const x2 = ox + n(), y2 = oy + n(), x3 = ox + n(), y3 = oy + n();
    for (let k = 1; k <= 12; k++) {
      const t = k / 12, u = 1 - t;
      out.push({
        x: u ** 3 * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3,
        y: u ** 3 * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3,
      });
    }
    cx = x2; cy = y2; x = x3; y = y3;
  }
  return out;
}
