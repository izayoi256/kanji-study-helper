// 公開データと data-manual/ の手作りデータから、アプリが読む JSON を作る。
// 使い方: npm run data            （.cache/ にある元データを使う）
//         npm run data:update     （元データを取り直す。月1回の更新用）
import fs from 'node:fs';
import zlib from 'node:zlib';

const C = '.cache';
const OUT = 'public/data';
const read = (p) => fs.readFileSync(p, 'utf8');
const gunzip = (p) => zlib.gunzipSync(fs.readFileSync(p)).toString('utf8');
const json = (p) => JSON.parse(read(p));
const lines = (p) => read(p).split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));

if (process.argv.includes('--fetch')) await fetchSources();

async function fetchSources() {
  // 配布元につながらないことがあるので、間を空けてやり直す
  const get = async (url, read) => {
    for (const wait of [10, 30, 60, 120, 0]) {
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`${r.status} ${url}`);
        return await read(r);
      } catch (e) {
        if (!wait) throw e;
        console.log(`取得できず（${e.cause?.code ?? e.message}）。${wait}秒後にやり直す`);
        await new Promise((ok) => setTimeout(ok, wait * 1000));
      }
    }
  };
  const save = async (url, file) => {
    const body = Buffer.from(await get(url, (r) => r.arrayBuffer()));
    fs.mkdirSync(file.slice(0, file.lastIndexOf('/')), { recursive: true });
    fs.writeFileSync(file, body);
    console.log('取得', file);
  };
  const asset = async (repo, re) => {
    const { assets } = await get(`https://api.github.com/repos/${repo}/releases/latest`, (r) => r.json());
    const a = assets.find((x) => re.test(x.name));
    if (!a) throw new Error(`${repo} に目当てのファイルがない`);
    return a.browser_download_url;
  };
  await save(await asset('KanjiVG/kanjivg', /^kanjivg-\d+\.xml\.gz$/), `${C}/kanjivg/kanjivg.xml.gz`);
  await save(await asset('Doublevil/JmdictFurigana', /^JmdictFurigana\.txt$/), `${C}/furigana/JmdictFurigana.txt`);
  await save('https://www.edrdg.org/pub/Nihongo/JMdict_e.gz', `${C}/jmdict/JMdict_e.gz`);
  await save('https://www.edrdg.org/kanjidic/kanjidic2.xml.gz', `${C}/kanjidic/kanjidic2.xml.gz`);
  for (const f of ['KleeOne-SemiBold.ttf', 'OFL.txt']) await save(`https://raw.githubusercontent.com/google/fonts/main/ofl/kleeone/${f}`, `${C}/font/${f}`);
}

const isKanji = (c) => /[\p{Script=Han}々]/u.test(c) && c !== '〇';
const toHira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

// ---------- 漢字 ----------
const school = json('data-manual/school-readings.json');
const fixes = json('data-manual/reading-fixes.json');
const overrides = json('data-manual/stroke-overrides.json');

const kd = {};
for (const c of gunzip(`${C}/kanjidic/kanjidic2.xml.gz`).split('<character>').slice(1)) {
  const k = c.match(/<literal>(.)/u)?.[1];
  if (!school[k]) continue;
  kd[k] = {
    grade: +(c.match(/<grade>(\d+)/)?.[1] ?? 0),
    strokes: +c.match(/<stroke_count>(\d+)/)[1],
    kun: [...c.matchAll(/r_type="ja_kun"[^>]*>([^<]+)/g)].map((a) => a[1].replaceAll('-', '')),
  };
}

const vg = gunzip(`${C}/kanjivg/kanjivg.xml.gz`);
const strokes = {};
const kanji = {};
const errors = [];
for (const [k, [grade, ...rs]] of Object.entries(school)) {
  const hex = k.codePointAt(0).toString(16).padStart(5, '0');
  const at = vg.indexOf(`id="kvg:kanji_${hex}"`);
  const body = at < 0 ? '' : vg.slice(at, vg.indexOf('</kanji>', at));
  let ds = [...body.matchAll(/<path [^>]*\bd="([^"]+)"/g)].map((m) => m[1]);
  if (overrides[k]) {
    if ([...overrides[k]].sort((a, b) => a - b).join() !== ds.map((_, i) => i + 1).join()) errors.push(`書き順の修正がおかしい: ${k}`);
    ds = overrides[k].map((i) => ds[i - 1]);
  }
  if (!ds.length) errors.push(`書き順がない: ${k}`);
  if (ds.length !== kd[k]?.strokes) errors.push(`画数が合わない: ${k} ${ds.length}/${kd[k]?.strokes}`);
  if (grade !== kd[k]?.grade) errors.push(`学年が合わない: ${k}`);
  strokes[k] = ds;

  const drop = fixes.remove[k] ?? [];
  const rd = rs.filter((r) => r[0] === 's').map((r) => r.slice(1)).filter((r) => !drop.includes(r));
  rd.push(...(fixes.add[k] ?? []));
  const on = rd.filter((r) => /^[ァ-ヶー]+$/.test(r));
  // 訓読みは送りがなの切れ目に「-」を入れる（たの-しい）
  const kun = rd.filter((r) => !on.includes(r)).map((r) => {
    const m = kd[k].kun.find((q) => q.replace('.', '') === r);
    return m ? m.replace('.', '-') : r;
  });
  if (!on.length && !kun.length) errors.push(`読みがない: ${k}`);
  kanji[k] = [grade, on, kun];
}

// ---------- 言葉 ----------
const furi = new Map();
for (const l of read(`${C}/furigana/JmdictFurigana.txt`).split(/\r?\n/)) {
  const [t, r, f] = l.replace(/^\uFEFF/, '').split('|');
  if (f) furi.set(`${t}|${r}`, f);
}

/** "0:たの" + 楽しい → "[楽|たの]しい" */
function ruby(text, reading) {
  const f = furi.get(`${text}|${reading}`);
  if (!f) return null;
  const chars = [...text];
  const at = new Map();
  for (const seg of f.split(';')) {
    const [range, rt] = seg.split(':');
    const [a, b = a] = range.split('-').map(Number);
    at.set(a, [b, rt]);
  }
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const s = at.get(i);
    if (s) {
      out += `[${chars.slice(i, s[0] + 1).join('')}|${toHira(s[1])}]`;
      i = s[0];
    } else {
      if (isKanji(chars[i])) return null;
      out += chars[i];
    }
  }
  return out;
}

const CONJ = [
  [/^adj-i$|^adj-ix$/, 'i'], [/^v1/, '1'], [/^v5k-s$/, 'K'], [/^v5(.)$/, null], [/^v5r-i$/, 'r'], [/^v5u-s$/, 'u'],
  [/^v5aru$/, 'r'], [/^vk$/, 'C'], [/^vs$/, 'S'], [/^adj-na$/, 'N'],
];
function conjOf(pos) {
  const cls = new Set();
  for (const p of pos) {
    for (const [re, c] of CONJ) {
      const m = p.match(re);
      if (m) { cls.add(c ?? m[1]); break; }
    }
  }
  return [...cls].join('');
}

const BAD_MISC = /^(arch|obs|rare|vulg|X|sl|derog|net-sl|m-sl|poet|dated|sens|hist|euph)$/;
const BAD_GLOSS = /\b(sex|sexual|sexually|prostitut\w*|porn\w*|masturbat\w*|genital\w*|penis|vagina\w*|vulva|erotic\w*|brothel|orgasm|ejaculat\w*|semen|intercourse|rape|rapist|suicide|adultery|mistress|concubine|nude|striptease|condom|breasts?|geisha|harlot|whore|lewd\w*|obscen\w*|incest\w*|sodomy|testic\w*|menstru\w*|narcotic\w*|heroin|cocaine|lust\w*|extramarital|love hotel|castrat\w*)\b/i;
const exclude = new Set(lines('data-manual/word-exclude.txt'));
const allow = new Set(lines('data-manual/word-allow.txt'));
const words = new Map(); // "text|reading" → [ruby, conj, rank]
const skipped = { noFuri: 0, bad: [], uk: [], noFuriCommon: [] };

for (const e of gunzip(`${C}/jmdict/JMdict_e.gz`).split('<entry>').slice(1)) {
  if (!e.includes('<keb>')) continue;
  const ks = [...e.matchAll(/<k_ele>([\s\S]*?)<\/k_ele>/g)].map((m) => ({
    t: m[1].match(/<keb>([^<]+)/)[1],
    pri: [...m[1].matchAll(/<ke_pri>([^<]+)/g)].map((a) => a[1]),
    inf: [...m[1].matchAll(/<ke_inf>&([^;]+)/g)].map((a) => a[1]),
  })).filter((k) => !k.inf.some((i) => /^(sK|iK|oK|rK)$/.test(i)));
  const rs = [...e.matchAll(/<r_ele>([\s\S]*?)<\/r_ele>/g)].map((m) => ({
    r: m[1].match(/<reb>([^<]+)/)[1],
    restr: [...m[1].matchAll(/<re_restr>([^<]+)/g)].map((a) => a[1]),
    pri: [...m[1].matchAll(/<re_pri>([^<]+)/g)].map((a) => a[1]),
    inf: [...m[1].matchAll(/<re_inf>&([^;]+)/g)].map((a) => a[1]),
    nok: m[1].includes('<re_nokanji'),
  })).filter((r) => !r.nok && !r.inf.some((i) => /^(sk|ok|ik|rk)$/.test(i)));
  const senses = [...e.matchAll(/<sense>([\s\S]*?)<\/sense>/g)].map((m) => ({
    pos: [...m[1].matchAll(/<pos>&([^;]+)/g)].map((a) => a[1]),
    misc: [...m[1].matchAll(/<misc>&([^;]+)/g)].map((a) => a[1]),
    gloss: [...m[1].matchAll(/<gloss[^>]*>([^<]+)/g)].map((a) => a[1]).join('; '),
  }));
  const seq = e.match(/<ent_seq>(\d+)/)[1];
  const uk = senses[0].misc.includes('uk');
  const badAll = senses.every((s) => s.misc.some((x) => BAD_MISC.test(x)));
  const badGloss = BAD_GLOSS.test(senses[0].gloss) || senses.some((s) => s.misc.some((x) => /^(vulg|X)$/.test(x)));
  const pos = senses.flatMap((s) => s.pos);
  const conj = conjOf(pos);
  ks.forEach((k, ki) => {
    const common = k.pri.length > 0;
    if (!common && ki > 0) return;
    const chars = [...k.t].filter(isKanji);
    if (!chars.length) return;
    if (badAll) return;
    if (uk) { if (common && chars.every((c) => school[c]?.[0] <= 3)) skipped.uk.push(k.t); return; }
    if (!common) {
      if (!chars.every((c) => school[c])) return;
      if ([...k.t].length > 5 || pos.every((p) => p === 'exp') || /[A-Za-zＡ-Ｚａ-ｚ0-9０-９・]/.test(k.t)) return;
    }
    if (badGloss && !allow.has(k.t)) { skipped.bad.push(k.t); return; }
    if (exclude.has(k.t) || /[0-9０-９]/.test(k.t)) return;
    const okR = rs.filter((r) => !r.restr.length || r.restr.includes(k.t));
    okR.forEach((r, ri) => {
      // よく使う読みの印があるときは、印のない読みを後ろに回す
      const anyPri = okR.some((x) => x.pri.length);
      const useful = r.pri.length > 0 || (!anyPri && ri === 0);
      if (!useful && !common) return;
      const rb = ruby(k.t, r.r);
      if (!rb) { skipped.noFuri++; if (common) skipped.noFuriCommon.push(`${k.t}|${r.r}`); return; }
      const nf = k.pri.map((p) => p.match(/^nf(\d+)/)?.[1]).filter(Boolean).map(Number)[0];
      let rank = 99;
      if (common) {
        rank = nf ?? 40;
        if (k.pri.includes('ichi1')) rank = Math.max(1, rank - 15);
        if (!useful) rank = 90;
      }
      const key = `${k.t}|${toHira(r.r)}`;
      const old = words.get(key);
      if (old) { old[1] = [...new Set(old[1] + conj)].join(''); old[2] = Math.min(old[2], rank); } else words.set(key, [rb, conj, rank, seq]);
    });
  });
}

// 書き方の揺れ（入口/入り口、答/答え、友だち/友達）は1つにまとめる。残すのは、漢字が多く、送りがなが長いほう
{
  const by = new Map();
  for (const [key, w] of words) {
    const [t, r] = key.split('|');
    if (!by.has(r)) by.set(r, []);
    by.get(r).push({ key, t, w, han: [...t].filter(isKanji).join('') });
  }
  const covers = (a, b) => { let i = 0; for (const c of a) if (c === b[i]) i++; return i === b.length; };
  for (const list of by.values()) {
    for (const a of list) {
      const b = list.find((x) => x !== a && words.has(x.key) && x.w[3] === a.w[3]
        && (x.han === a.han ? x.t.length > a.t.length : x.han.length > a.han.length && covers(x.han, a.han)));
      if (!b) continue;
      b.w[2] = Math.min(a.w[2], b.w[2]);
      b.w[1] ||= a.w[1];
      words.delete(a.key);
    }
  }
}

const plain = (rb) => rb.replace(/\[([^|\]]+)\|([^\]]+)\]/g, '$1');
const kana = (rb) => toHira(rb.replace(/\[([^|\]]+)\|([^\]]+)\]/g, '$2'));
for (const l of lines('data-manual/word-add.tsv')) {
  const [rb, conj = ''] = l.split('\t');
  const key = `${plain(rb)}|${kana(rb)}`;
  const old = words.get(key);
  if (old) old[2] = Math.min(old[2], 20); else words.set(key, [rb, conj, 20]);
}

// ---------- 使い分けヒント ----------
const hints = {};
if (fs.existsSync('data-manual/hints.tsv')) {
  for (const l of lines('data-manual/hints.tsv')) {
    const [t, r, h] = l.split('\t');
    if (!h) { errors.push(`ヒントの形がおかしい: ${l}`); continue; }
    if (!words.has(`${t}|${r}`)) errors.push(`ヒントの言葉が索引にない: ${t}|${r}`);
    hints[`${t}|${r}`] = h;
  }
}

const all = [...words].sort((a, b) => a[1][2] - b[1][2] || (a[0] < b[0] ? -1 : 1));
const pack = (list) => list.map(([key, [rb, conj, rank]]) => {
  const row = [rb, rank, conj, hints[key] ?? ''];
  while (row.at(-1) === '') row.pop();
  return row;
});
fs.mkdirSync(OUT, { recursive: true });
const write = (name, data) => {
  const s = JSON.stringify(data);
  fs.writeFileSync(`${OUT}/${name}`, s);
  console.log(name, `${(s.length / 1024).toFixed(0)}K文字`, `gzip ${(zlib.gzipSync(s).length / 1024).toFixed(0)}KB`);
};
write('kanji.json', kanji);
write('strokes.json', strokes);
write('words.json', pack(all.filter(([, w]) => w[2] < 90)));
write('words-more.json', pack(all.filter(([, w]) => w[2] >= 90)));
console.log('漢字', Object.keys(kanji).length, '言葉', all.length, 'よく使う', all.filter(([, w]) => w[2] < 90).length, 'ヒント', Object.keys(hints).length);
console.log('ふりがな対応なしで外した数', skipped.noFuri, '内容で外した数', skipped.bad.length);
if (process.env.SHOW_BAD) console.log('内容:', skipped.bad.join(' '), '\nかな書き:', skipped.uk.join(' '), '\nふりがななし:', skipped.noFuriCommon.join(' '));
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
