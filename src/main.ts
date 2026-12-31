import './style.css';
import { Board, frame } from './board.ts';
import { Dict, modify, parseRuby, rubyText, type Group, type KanjiInfo, type Part, type WordRow } from './dict.ts';
import { h } from './dom.ts';

const app = document.getElementById('app')!;
const KEY = 'kanji-otasuke.grade';
const state = { grade: 0, input: '', listGrade: 0 };
let dict: Dict;
let strokes: Record<string, string[]>;
let board: Board | null = null;

// ---------- 読み込みと保存 ----------
const bundled = (window as any).__KANJI_DATA__ as Record<string, unknown> | undefined;
async function load<T>(name: string): Promise<T> {
  if (bundled) return bundled[name] as T; // 1ファイル版
  const r = await fetch(`data/${name}.json`);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r.json();
}
// 保存できない設定の端末でも動くようにする
const saveGrade = (g: number) => { state.grade = g; try { localStorage.setItem(KEY, String(g)); } catch { /* なくても困らない */ } };
function readGrade() {
  try { const g = Number(localStorage.getItem(KEY)); return g >= 1 && g <= 6 ? g : 0; } catch { return 0; }
}

// ---------- 部品 ----------
const go = (hash: string) => { location.hash = hash; };
const kanjiUrl = (ch: string, ruby?: string) => `#/k/${encodeURIComponent(ch)}${ruby ? `/${encodeURIComponent(ruby)}` : ''}`;
const isHan = (c: string) => /\p{Script=Han}/u.test(c) && c !== '々';

function rubyEl(parts: Part[], cls = '') {
  return h('span', { class: `word ${cls}` }, ...parts.map((p) => p.t ? h('ruby', {}, p.t, h('rt', {}, p.r)) : h('span', {}, p.r)));
}
/** 前の学年 / 今の学年 / 上の学年 */
const when = (g: number) => (g < state.grade ? 'past' : g === state.grade ? 'now' : 'later');
const gradeName = (g: number) => (g > 6 ? '中学から' : `${g}年生`);

function chip(ch: string, ruby?: string) {
  const g = dict.grade(ch);
  const body = [h('b', {}, ch), h('small', {}, gradeName(g))];
  return g > 6
    ? h('span', { class: 'chip later' }, ...body)
    : h('button', { class: `chip ${when(g)}`, 'aria-label': `${ch} ${gradeName(g)}`, click: () => go(kanjiUrl(ch, ruby)) }, ...body);
}

function top(...right: (Node | null)[]) {
  return h('header', { class: 'top' },
    h('button', { class: 'grade', click: () => go('#/grade') }, h('b', {}, `${state.grade}年生`), h('small', {}, 'かえる')),
    ...right);
}
const foot = () => h('footer', {}, h('a', { href: '#/about' }, 'おうちの人へ'), h('span', {}, '書き順: KanjiVG ／ 言葉: JMdict (EDRDG)'));

function screen(cls: string, ...kids: (Node | null)[]) {
  app.className = cls;
  app.replaceChildren(...kids.filter((k): k is Node => !!k), foot());
}

// ---------- 学年えらび ----------
function gradeScreen() {
  screen('s-grade', h('main', {},
    h('h1', {}, 'なん年生ですか？'),
    h('div', { class: 'grades' }, ...[1, 2, 3, 4, 5, 6].map((g) =>
      h('button', { class: g === state.grade ? 'on' : '', click: () => { saveGrade(g); state.listGrade = g; go('#/'); if (location.hash === '#/') render(); } },
        h('b', {}, String(g)), h('span', {}, '年生')))),
    h('p', {}, 'あとから いつでも かえられます。')));
}

// ---------- さがす ----------
const ROWS = ['わらやまはなたさかあ', '　り　みひにちしきい', 'をるゆむふぬつすくう', '　れ　めへねてせけえ', 'んろよもほのとそこお'];

function searchScreen() {
  const box = h('output', { class: 'typed', 'aria-live': 'polite' });
  const results = h('section', { class: 'results' });
  const keys: Partial<Record<string, HTMLButtonElement>> = {};

  const update = () => {
    const q = state.input;
    box.replaceChildren(q ? h('span', {}, q) : h('span', { class: 'ph' }, 'ことばを いれてね'), h('i', {}));
    for (const k of ['daku', 'handaku', 'small'] as const) keys[k]!.disabled = modify(q, k) === null;
    for (const k of ['bar', 'back', 'clear']) keys[k]!.disabled = !q;
    results.replaceChildren(...resultCards(q));
    results.scrollTop = 0;
  };
  const type = (c: string) => { if (state.input.length < 14) { state.input += c; update(); } };
  const edit = (f: (s: string) => string | null) => { const v = f(state.input); if (v !== null) { state.input = v; update(); } };
  const btn = (id: string, label: string, name: string, f: () => void, cls = '') =>
    (keys[id] = h('button', { class: `${cls} k-${id}`, 'aria-label': name, click: f }, label));

  const pad = h('section', { class: 'pad', 'aria-label': 'ひらがなの ボタン' },
    h('div', { class: 'kana' }, ...ROWS.flatMap((r) => [...r].map((c) => c === '　' ? h('span', {}) : h('button', { click: () => type(c) }, c)))),
    h('div', { class: 'mods' },
      btn('daku', '゛', 'てんてん', () => edit((v) => modify(v, 'daku'))),
      btn('handaku', '゜', 'まる', () => edit((v) => modify(v, 'handaku'))),
      btn('small', '小さい字', 'ちいさい じ', () => edit((v) => modify(v, 'small'))),
      btn('bar', 'ー', 'のばす ぼう', () => type('ー'))));

  screen('s-search',
    top(h('button', { class: 'link', click: () => { state.listGrade = state.grade; go('#/list'); } }, 'かんじの いちらん')),
    h('div', { class: 'entry' }, box,
      btn('back', '1字 けす', '1字 けす', () => edit((v) => v.slice(0, -1))),
      btn('clear', 'ぜんぶ けす', 'ぜんぶ けす', () => edit(() => ''))),
    h('main', {}, results, pad));
  onKey = (e) => { if (e.key === 'Backspace') edit((v) => v.slice(0, -1)); };
  update();
}

function resultCards(q: string): Node[] {
  if (!q) {
    return [h('div', { class: 'howto' },
      h('p', {}, 'たとえば「楽」なら'),
      h('div', {}, ...[['おんがく', '[音|おん][楽|がく]'], ['たのしい', '[楽|たの]しい']].map(([k, r]) =>
        h('button', { class: 'eg', click: () => { state.input = k; render(); } }, k, h('i', {}, '→'), rubyEl(parseRuby(r))))))];
  }
  const { groups, matched } = dict.search(q, state.grade);
  const singles = dict.kanjiByReading(q);
  const out: Node[] = [];
  if (groups.length && matched !== q) out.push(h('p', { class: 'note' }, `「${matched}」で さがしたよ`));
  const sharp = groups.filter((g) => g.tier < 2);
  const loose = groups.filter((g) => g.tier >= 2 && (g.level !== 'none' || !sharp.length)).slice(0, sharp.length ? 6 : 10);
  out.push(...sharp.map((g) => card(g, true)));
  if (singles.length) {
    out.push(h('div', { class: 'singles' }, h('h2', {}, `「${q}」と よむ かんじ`), h('div', { class: 'chips' }, ...singles.map((c) => chip(c)))));
  }
  if (loose.length) {
    if (out.length) out.push(h('h2', {}, `「${matched}」で はじまる ことば`));
    out.push(...loose.map((g) => card(g, false)));
  }
  if (!out.length) out.push(h('p', { class: 'note' }, 'みつからなかったよ。', h('br'), 'みじかく してみてね。'));
  return out;
}

function card(g: Group, big: boolean) {
  const el = h('article', { class: `card ${big ? 'big' : ''} ${g.level}` });
  el.append(rubyEl(g.written));
  if (big && g.level !== 'all') {
    const later = [...new Set([...rubyText(g.hits[0].ruby)].filter((c) => isHan(c) && dict.grade(c) > state.grade))];
    el.append(h('p', { class: 'ok' }, g.level === 'none' ? 'ひらがなで いいよ' : `「${later.join('・')}」は まだ ならわないよ。ひらがなで いいよ`));
  }
  // 同じ書き方になる言葉を、意味ごとに並べる
  for (const hit of g.hits.slice(0, big ? 4 : 1)) {
    const chars = [...new Set([...rubyText(hit.ruby)].filter(isHan))];
    el.append(h('div', { class: 'line' },
      hit.word.hint ? h('p', { class: 'hint' }, hit.word.hint) : null,
      h('div', { class: 'chips' }, ...chars.map((c) => chip(c, hit.ruby)))));
  }
  return el;
}

// ---------- 漢字のページ ----------
function kanjiScreen(ch: string, ruby?: string) {
  const info = dict.kanji[ch];
  if (!info) { go('#/'); return; }
  const [g, on, kun] = info;
  const ds = strokes[ch];
  const say = h('p', { class: 'say', 'aria-live': 'polite' });
  const speak = (m: string, tone = '') => { say.textContent = m; say.className = `say ${tone}`; };
  const frames = ds.map((_, i) => h('button', { 'aria-label': `${i + 1}かくめ`, click: () => { peek(false); speak(`${i + 1}かくめ`); board!.step(i + 1); } },
    frame(ds, i + 1), h('small', {}, String(i + 1))));
  const watch = h('button', { class: 'main', click: () => {
    peek(false);
    if (board!.playing) { board!.pause(); return; }
    speak('');
    board!.play(board!.mode === 'watch' && board!.done < ds.length ? board!.done : 0);
  } });
  const trace = h('button', { class: 'main trace', click: () => { peek(false); board!.trace(); } });

  const change = () => {
    const b = board!;
    const watching = b.mode === 'watch';
    watch.textContent = b.playing ? 'とめる' : watching && b.done > 0 && b.done < ds.length ? 'つづきを みる' : 'みる';
    trace.textContent = watching ? 'なぞる' : b.done >= ds.length ? 'もういちど' : 'はじめから';
    watch.classList.toggle('on', watching);
    trace.classList.toggle('on', !watching);
    frames.forEach((f, i) => f.classList.toggle('on', i === (watching ? b.done - 1 : b.done)));
  };
  board = new Board(ds, { change, say: speak });
  board.svg.setAttribute('aria-label', `${ch} の かきじゅん`);

  const siblings = ruby ? [...new Set([...rubyText(ruby)].filter((c) => dict.kanji[c]))] : [];
  const words = dict.examples(ch, state.grade);
  const w = when(g);
  const written = (x: string) => rubyEl(dict.write(x, Math.max(state.grade, g)).parts);

  // 調べていた言葉を見出しにする。長すぎる言葉のときは、その字だけにする
  const len = ruby ? dict.write(ruby, Math.max(state.grade, g)).parts.reduce((n, p) => n + (p.t || p.r).length, 0) : 0;
  const head = h('h1', { class: len > 3 && len < 6 ? 'long' : '' }, len && len < 6 ? written(ruby!) : ch);

  // 読み方と言葉は、書くときには要らないので、ボタンで書くマスの上に重ねて出す
  const more = h('div', { class: 'more', hidden: true },
    h('h2', {}, 'よみかた'),
    h('dl', {}, ...[...on, ...kun].map((r) => h('dd', {}, ...(r.includes('-') ? [h('b', {}, r.split('-')[0]), r.split('-')[1]] : [h('b', {}, r)])))),
    words.length ? h('h2', {}, 'ことば') : null,
    words.length ? h('div', { class: 'examples' }, ...words.map((x) => written(x.ruby))) : null);
  const moreBtn = h('button', { class: 'link', click: () => peek(!!more.hidden) });
  const peek = (open: boolean) => {
    more.hidden = !open;
    moreBtn.textContent = open ? 'とじる' : 'よみ・ことば';
    moreBtn.setAttribute('aria-expanded', String(open));
    if (open) board?.pause();
  };
  peek(false);

  const strip = h('div', { class: 'frames', 'aria-label': 'かきじゅん' }, ...frames);
  screen(ds.length > 13 ? 's-kanji many' : 's-kanji',
    h('header', { class: 'top' },
      h('button', { class: 'link', click: () => { if (history.length > 1) history.back(); else go('#/'); } }, '← もどる'),
      h('nav', { class: 'chips' }, ...(siblings.length > 1 ? siblings : []).map((c) => {
        const b = chip(c, ruby);
        if (c === ch) b.setAttribute('aria-current', 'true');
        return b;
      })),
      h('button', { class: 'link', click: () => { state.input = ''; go('#/'); } }, 'さがす')),
    h('main', {},
      h('div', { class: 'title' }, head,
        h('p', {}, h('span', { class: `tag ${w}` }, `${g}年生で ならう`), ' ', h('span', { class: 'count' }, `${ds.length}かく`),
          w === 'later' ? h('span', { class: 'ok' }, 'ひらがなで いいよ') : null),
        moreBtn),
      h('div', { class: 'square' }, board.svg, more),
      say,
      h('div', { class: 'controls' }, watch, trace),
      strip));
  fitFrames(strip, ds.length);
  board.mount();
  change();
  board.play();
}

/** コマ図が全部見える、いちばん大きいコマの幅を選ぶ */
function fitFrames(strip: HTMLElement, n: number) {
  const GAP = 5, NUM = 17; // すきまと、数字の行の高さ
  const fit = () => {
    const { clientWidth: W, clientHeight: H } = strip;
    let best = 26;
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      best = Math.max(best, Math.min(84, (W - GAP * (cols - 1)) / cols, (H - GAP * (rows - 1)) / rows - NUM));
    }
    strip.style.setProperty('--cell', `${Math.floor(best)}px`);
  };
  new ResizeObserver(fit).observe(strip); // 画面を切り替えて要素が捨てられれば、監視も終わる
  fit();
}

// ---------- 一覧 ----------
function listScreen() {
  const g = state.listGrade || state.grade;
  const items = dict.list(g);
  const HEAD = ['あいうえお', 'かきくけこがぎぐげご', 'さしすせそざじずぜぞ', 'たちつてとだぢづでど', 'なにぬねの', 'はひふへほばびぶべぼぱぴぷぺぽ', 'まみむめも', 'やゆよ', 'らりるれろ', 'わゐゑを'];
  const groups = HEAD.map((r) => ({ r, items: items.filter((i) => r.includes(i.kana[0])) })).filter((x) => x.items.length);
  const secs = groups.map((x) => h('section', {}, h('h2', {}, x.r[0]),
    h('div', { class: 'tiles' }, ...x.items.map((i) => h('button', { class: when(g), click: () => go(kanjiUrl(i.ch)) }, h('b', {}, i.ch), h('small', {}, i.kana))))));
  screen('s-list',
    top(h('button', { class: 'link', click: () => go('#/') }, '← ことばで さがす')),
    h('nav', { class: 'tabs' }, ...[1, 2, 3, 4, 5, 6].map((n) => h('button', { class: n === g ? 'on' : '', 'aria-pressed': String(n === g), click: () => { state.listGrade = n; listScreen(); } }, `${n}年生`))),
    h('nav', { class: 'jump' }, ...groups.map((x, i) => h('button', { click: () => secs[i].scrollIntoView({ behavior: 'smooth', block: 'start' }) }, x.r[0]))),
    h('main', {}, ...secs));
}

// ---------- おうちの人へ ----------
function aboutScreen() {
  const a = (href: string, t: string) => h('a', { href, target: '_blank', rel: 'noopener' }, t);
  screen('s-about',
    top(h('button', { class: 'link', click: () => go('#/') }, '← もどる')),
    h('main', {},
      h('h1', {}, 'おうちの人へ'),
      h('p', {}, '練習帳やプリントの横に開いておき、漢字が分からないときや書き順を確かめたいときに使う漢字引きです。点数や学習の記録はありません。'),
      h('h2', {}, '使い方'),
      h('ul', {},
        h('li', {}, '言葉をひらがなで入れると、今の学年での書き方が出ます。まだ習わない字は、ひらがなのまま出します。'),
        h('li', {}, '書き順だけを確かめたいときは「かんじの いちらん」から字を選ぶのが早道です。'),
        h('li', {}, '「なぞる」は順番と向きを見ます。字の形のきれいさや、とめ・はね・はらいは見ていません。')),
      h('h2', {}, '学年と書き順について'),
      h('p', {}, '学年は文部科学省の学年別漢字配当表に合わせています。今の学年の字でも、授業でまだ出ていないことがあります。書き順は、旧文部省『筆順指導の手びき』（1958年）を基準にしたデータです。学校のドリルと違うときは、ドリルを優先してください。'),
      h('h2', {}, '保存するもの'),
      h('p', {}, '選んだ学年だけを、この端末の中に保存します。入れた言葉はどこにも送りません。'),
      h('h2', {}, 'データの出典'),
      h('ul', {},
        h('li', {}, '書き順: ', a('https://kanjivg.tagaini.net/', 'KanjiVG'), ' © Ulrich Apel、', a('https://creativecommons.org/licenses/by-sa/3.0/deed.ja', 'CC BY-SA 3.0'), '。必要な字だけを取り出して使用。'),
        h('li', {}, '言葉: ', a('https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project', 'JMdict'), '。漢字の確認: ', a('https://www.edrdg.org/wiki/index.php/KANJIDIC_Project', 'KANJIDIC'), '。どちらも ', a('https://www.edrdg.org/', 'EDRDG'), ' の財産で、', a('https://www.edrdg.org/edrdg/licence.html', '同グループのライセンス'), '（CC BY-SA 4.0）に従って使用。'),
        h('li', {}, 'ふりがなの区切り: ', a('https://github.com/Doublevil/JmdictFurigana', 'JmdictFurigana'), '（CC BY-SA）。'),
        h('li', {}, '学年と読み: 文部科学省 ', a('https://www.mext.go.jp/a_menu/shotou/new-cs/1385768.htm', '音訓の小・中・高等学校段階別割り振り表（平成29年3月）'), 'を加工して作成。'),
        h('li', {}, '文字: ', a('https://github.com/fontworks-fonts/Klee', 'Klee One'), ' © The Klee Project Authors、', a('./klee-OFL.txt', 'SIL Open Font License 1.1'), '。')),
      h('p', {}, 'このアプリの索引データは CC BY-SA 4.0、書き順データは CC BY-SA 3.0 で再利用できます。')));
}

// ---------- 画面の切り替え ----------
let onKey: ((e: KeyboardEvent) => void) | null = null;
addEventListener('keydown', (e) => onKey?.(e));

function render() {
  board?.destroy();
  board = null;
  onKey = null;
  scrollTo(0, 0);
  const [, page, a, b] = location.hash.split('/');
  if (page === 'about' && state.grade) return aboutScreen();
  if (!state.grade || page === 'grade') return gradeScreen();
  if (page === 'k') {
    try { return kanjiScreen(decodeURIComponent(a), b && decodeURIComponent(b)); } catch { return go('#/'); }
  }
  if (page === 'list') return listScreen();
  return searchScreen();
}

async function start() {
  try {
    const [k, w, st] = await Promise.all([load<Record<string, KanjiInfo>>('kanji'), load<WordRow[]>('words'), load<Record<string, string[]>>('strokes')]);
    dict = new Dict(k, w);
    strokes = st;
  } catch (e) {
    console.error(e);
    app.replaceChildren(h('div', { class: 'loading' }, h('p', {}, 'よみこめませんでした。'), h('button', { click: () => location.reload() }, 'もういちど')));
    return;
  }
  state.grade = readGrade();
  addEventListener('hashchange', render);
  render();
  load<WordRow[]>('words-more').then((m) => dict.addMore(m)).catch(console.error); // なくても使える
}
start();
