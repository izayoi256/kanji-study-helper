import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { judge, length, type Pt } from '../src/trace.ts';
import { flatten } from './svgpath.ts';

const raw: Record<string, string[]> = JSON.parse(fs.readFileSync('public/data/strokes.json', 'utf8'));
const all = Object.entries(raw).map(([k, ds]) => [k, ds.map(flatten)] as const);
const wobble = (p: Pt[], dx: number, dy: number, a = 1.5) => p.map((q, i) => ({ x: q.x + dx + Math.sin(i) * a, y: q.y + dy + Math.cos(i * 1.3) * a }));
const get = (k: string) => raw[k].map(flatten);

test('お手本どおり、少しずれた線は、全部の字の全部の画で合格', () => {
  const bad: string[] = [];
  let total = 0;
  for (const [k, refs] of all) refs.forEach((r, i) => {
    for (const [dx, dy] of [[0, 0], [4, 0], [0, 4], [-3, -3]]) {
      total++;
      const v = judge(wobble(r, dx, dy), refs, i);
      if (v !== 'ok') bad.push(`${k}${i + 1}(${dx},${dy})${v}`);
    }
  });
  console.log(`不合格 ${bad.length}/${total}`, bad.slice(0, 30).join(' '));
  assert.ok(bad.length / total < 0.005);
});
test('逆向きは通さない', () => {
  let bad = 0, n = 0; const ex: string[] = [];
  for (const [k, refs] of all) refs.forEach((r, i) => {
    if (length(r) < 14) return;
    n++;
    if (judge([...r].reverse(), refs, i) === 'ok') { bad++; ex.push(k + (i + 1)); }
  });
  console.log(`逆向きで合格 ${bad}/${n}`, ex.slice(0, 20).join(' '));
  assert.equal(bad, 0);
});
test('1つ先の画を書いたら通さない', () => {
  let bad = 0, n = 0; const ex: string[] = [];
  for (const [k, refs] of all) refs.forEach((_, i) => {
    if (i + 1 >= refs.length) return;
    n++;
    if (judge(refs[i + 1], refs, i) === 'ok') { bad++; ex.push(k + (i + 1)); }
  });
  console.log(`先の画で合格 ${bad}/${n}`, ex.slice(0, 40).join(' '));
  assert.ok(bad / n < 0.01);
});
test('折れの途中で離したら「つづけて」', () => {
  const refs = get('口');
  const r = refs[1];
  assert.equal(judge(r.slice(0, Math.floor(r.length * 0.5)), refs, 1), 'lifted');
});
test('点を打っただけでは進まない', () => {
  const refs = get('三');
  assert.equal(judge([refs[0][0]], refs, 0), 'tap');
  assert.equal(judge(refs[2], refs, 0) === 'ok', false);
});
