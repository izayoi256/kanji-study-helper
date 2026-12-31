// 使い分けヒントが要る言葉（同じ読みで書き方が分かれるもの）を書き出す
// 使い方: node scripts/list-homophones.mjs 2   （2年生までの字を含む言葉）
import fs from 'node:fs';
import { Dict, rubyText } from '../src/dict.ts';
const load = (n) => JSON.parse(fs.readFileSync(`public/data/${n}.json`, 'utf8'));
const G = +(process.argv[2] ?? 2);
const d = new Dict(load('kanji'), load('words'));
const by = new Map();
for (const [ruby, rank, , hint] of load('words')) {
  const k = ruby.replace(/\[[^|]+\|([^\]]+)\]/g, '$1');
  (by.get(k) ?? by.set(k, []).get(k)).push({ ruby, rank, hint });
}
let n = 0, miss = 0;
for (const [k, ws] of [...by].sort()) {
  const keys = new Set(ws.map((w) => d.write(w.ruby, G).parts.map((p) => p.t || p.r).join('')));
  const ok = ws.filter((w) => d.write(w.ruby, G).level !== 'none');
  if (keys.size < 2 || !ok.length) continue;
  n += ok.length;
  const need = ws.filter((w) => !w.hint && d.write(w.ruby, G).level === 'all');
  miss += need.length;
  if (process.argv[3] !== 'count') console.log(k + '\t' + ws.map((w) => (w.hint ? '✓' : '') + rubyText(w.ruby) + (d.write(w.ruby, G).level === 'all' ? '*' : '') + w.rank).join(' '));
}
console.error('対象', n, 'ぜんぶ書けてヒントなし', miss);
