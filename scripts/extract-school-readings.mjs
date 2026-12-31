// 文科省「音訓の小・中・高等学校段階別割り振り表」PDF から、
// 小学校で習う 1026 字の学年と、小学校で習う読みを取り出す。
// 表が改定されたときだけ手で動かす。結果はコミットしておく。
// 使い方: node scripts/extract-school-readings.mjs .cache/mext/onkun.pdf
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const src = process.argv[2] ?? '.cache/mext/onkun.pdf';
const pkgDir = path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
const doc = await pdfjs.getDocument({
  data: new Uint8Array(fs.readFileSync(src)),
  cMapUrl: `${pkgDir.replaceAll('\\', '/')}/cmaps/`,
  cMapPacked: true,
  isEvalSupported: false,
  verbosity: 0,
}).promise;

const COLS = [70.6, 310.8, 551.0];
const LEVEL = [[121.6, 's'], [162, 'j'], [202.4, 'h']];
const out = {};
let problems = 0;
let cur = null; // 読みが次の段・次のページへ続くことがあるので、段をまたいで持ち越す

for (let n = 1; n <= doc.numPages; n++) {
  const page = await doc.getPage(n);
  const items = (await page.getTextContent()).items
    .filter((i) => i.str.trim())
    .map((i) => ({ s: i.str.trim(), x: i.transform[4], y: Math.round(i.transform[5] * 2) / 2 }));
  if (items.some((i) => i.s.startsWith('付表') )) break; // ここから先は付表
  if (!items.some((i) => i.s === '小学校')) continue;
  COLS.forEach((x0) => {
    const rows = new Map();
    for (const i of items) {
      const dx = i.x - x0;
      if (dx < -4 || dx > 222 || i.y > 495) continue; // 495より上は見出し行
      if (!rows.has(i.y)) rows.set(i.y, []);
      rows.get(i.y).push({ s: i.s, dx });
    }

    for (const [, cells] of [...rows].sort((a, b) => b[0] - a[0])) {
      const k = cells.find((c) => c.dx < 15 && /^\p{Script=Han}/u.test(c.s));
      const g = cells.find((c) => c.dx > 15 && c.dx < 40 && /^[1-6]$/.test(c.s));
      const r = cells.find((c) => c.dx > 40 && c.dx < 110 && /^[ぁ-んァ-ヶー　]+$/.test(c.s));
      const o = cells.find((c) => c.s === '○');
      if (k) {
        cur = { k: [...k.s][0], g: g ? +g.s : 0, r: [] };
        if (cur.g) out[cur.k] = { grade: cur.g, readings: cur.r };
      }
      if (!cur || !r) continue;
      if (!o) { problems++; console.warn('印なし', n, cur.k, r.s); continue; }
      const lv = LEVEL.reduce((a, b) => (Math.abs(b[0] - o.dx) < Math.abs(a[0] - o.dx) ? b : a))[1];
      if (cur.g) cur.r.push(lv + r.s.replaceAll('　', ''));
    }
  });
}

const count = {};
for (const v of Object.values(out)) count[v.grade] = (count[v.grade] ?? 0) + 1;
console.log('字数', Object.keys(out).length, count, '印なし', problems);
console.log('小学校の読みがない字', Object.entries(out).filter(([, v]) => !v.readings.some((r) => r[0] === 's')).map(([k]) => k).join(''));
const lines = Object.entries(out).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify([v.grade, ...v.readings])}`);
fs.writeFileSync('data-manual/school-readings.json', `{\n${lines.join(',\n')}\n}\n`);
