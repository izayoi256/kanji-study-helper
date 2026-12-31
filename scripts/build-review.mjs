// 公開前に大人が目を通すための一覧を作る: 使い分けヒントと、2年生の160字の書き順
import fs from 'node:fs';

const json = (n) => JSON.parse(fs.readFileSync(`public/data/${n}.json`, 'utf8'));
const kanji = json('kanji'), strokes = json('strokes');
const GRADE = 2;

const by = new Map();
for (const l of fs.readFileSync('data-manual/hints.tsv', 'utf8').split(/\r?\n/)) {
  if (!l.trim() || l.startsWith('#')) continue;
  const [t, r, h] = l.split('\t');
  if (!by.has(r)) by.set(r, []);
  by.get(r).push([t, h]);
}
const hints = [...by].sort((a, b) => a[0].localeCompare(b[0], 'ja'))
  .map(([r, ws]) => `<tr><th>${r}</th><td>${ws.map(([t, h]) => `<p><b>${t}</b> ${h}</p>`).join('')}</td></tr>`).join('\n');

const num = (d) => { const [, x, y] = d.match(/^M\s*(-?[\d.]+)[\s,]*(-?[\d.]+)/i); return [+x, +y]; };
const chars = Object.keys(kanji).filter((k) => kanji[k][0] === GRADE);
const order = chars.map((k) => `<figure><svg viewBox="-6 -6 121 121">${strokes[k].map((d) => `<path d="${d}"/>`).join('')}${strokes[k].map((d, i) => { const [x, y] = num(d); return `<text x="${x - 5}" y="${y + 1}">${i + 1}</text>`; }).join('')}</svg><figcaption>${k} ${strokes[k].length}画</figcaption></figure>`).join('\n');

fs.mkdirSync('review', { recursive: true });
fs.writeFileSync('review/kakunin.html', `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>公開前の見直し</title>
<style>body{font:16px/1.6 sans-serif;margin:16px;max-width:1000px;color:#1d2b33}table{border-collapse:collapse;width:100%}th,td{border-top:1px solid #ccd6da;padding:6px 8px;text-align:left;vertical-align:top}th{width:6em}p{margin:0}b{font-size:1.15em;margin-right:.5em}
.o{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}figure{margin:0;border:1px solid #ccd6da;border-radius:8px;padding:4px;text-align:center;break-inside:avoid}svg{width:100%}path{fill:none;stroke:#8fa3ad;stroke-width:3.5;stroke-linecap:round;stroke-linejoin:round}text{font:bold 9px sans-serif;fill:#c2410c;stroke:#fff;stroke-width:2;paint-order:stroke}</style>
<h1>公開前の見直し</h1><p><a href="#h">使い分けヒント</a> ／ <a href="#o">${GRADE}年生の書き順</a></p>
<h2 id="o">${GRADE}年生の書き順（${chars.length}字）</h2><p>数字は、その画の書き始めに付いています。</p><div class="o">${order}</div>
<h2 id="h">使い分けヒント（${[...by.values()].flat().length}件）</h2><table>${hints}</table></html>`);
console.log('review/kakunin.html', chars.length, '字', by.size, '読み');
