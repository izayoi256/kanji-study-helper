// アプリで使う字だけを Klee One から抜き出す
import fs from 'node:fs';
import subsetFont from 'subset-font';

let text = 'ぁあぃいぅうぇえぉおかがきぎくぐけげこごさざしじすずせぜそぞただちぢっつづてでとどなにぬねのはばぱひびぴふぶぷへべぺほぼぽまみむめもゃやゅゆょよらりるれろゎわゐゑをんゔ゛゜';
for (let c = 0x30a1; c <= 0x30fe; c++) text += String.fromCharCode(c);
for (let c = 0x20; c < 0x7f; c++) text += String.fromCharCode(c);
text += Object.keys(JSON.parse(fs.readFileSync('public/data/kanji.json', 'utf8'))).join('');
for (const f of [...fs.readdirSync('src').filter((f) => f.endsWith('.ts')).map((f) => `src/${f}`), 'index.html', 'public/data/words.json', 'public/data/words-more.json']) text += fs.readFileSync(f, 'utf8');

const out = await subsetFont(fs.readFileSync('.cache/font/KleeOne-SemiBold.ttf'), [...new Set(text)].join(''), { targetFormat: 'woff2' });
fs.mkdirSync('src/assets', { recursive: true });
fs.writeFileSync('src/assets/klee-subset.woff2', out);
fs.copyFileSync('.cache/font/OFL.txt', 'public/klee-OFL.txt');
console.log('フォント', new Set(text).size, '字', (out.length / 1024).toFixed(0), 'KB');
