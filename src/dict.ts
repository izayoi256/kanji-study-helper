import { KURU, MASU, SUFFIX } from './conj.ts';

export type KanjiInfo = [grade: number, on: string[], kun: string[]];
export type WordRow = [ruby: string, rank: number, conj?: string, hint?: string];
/** 漢字のまとまりと読み。t が空なら、かなだけの部分 */
export interface Part { t: string; r: string }
export interface Word { ruby: string; kana: string; rank: number; conj: string; hint: string }
export interface Hit { word: Word; ruby: string; tier: number }
/** 今の学年での書き方が同じ言葉をまとめたもの */
export interface Group { written: Part[]; level: Level; hits: Hit[]; tier: number }
/** all: ぜんぶ漢字で書ける / some: 一部だけ / none: ひらがなで書く */
export type Level = 'all' | 'some' | 'none';

export const toHira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

export function parseRuby(ruby: string): Part[] {
  const out: Part[] = [];
  for (const m of ruby.matchAll(/\[([^|]+)\|([^\]]+)\]|([^[]+)/g)) {
    out.push(m[3] ? { t: '', r: m[3] } : { t: m[1], r: m[2] });
  }
  return out;
}
export const rubyKana = (ruby: string) => toHira(ruby.replace(/\[[^|]+\|([^\]]+)\]/g, '$1'));
export const rubyText = (ruby: string) => ruby.replace(/\[([^|]+)\|[^\]]+\]/g, '$1');

export class Dict {
  kanji: Record<string, KanjiInfo>;
  private common: Word[] = [];
  private more: Word[] = [];
  private byKana = new Map<string, Word[]>();
  private byStem = new Map<string, Word[]>();
  private byReading = new Map<string, string[]>();

  constructor(kanji: Record<string, KanjiInfo>, rows: WordRow[]) {
    this.kanji = kanji;
    for (const [k, [, on, kun]] of Object.entries(kanji)) {
      for (const r of new Set([...on.map(toHira), ...kun.map((x) => x.replace('-', ''))])) push(this.byReading, r, k);
    }
    this.common = this.index(rows);
  }

  /** ふだん使わない言葉。あとから読み込む */
  addMore(rows: WordRow[]) { this.more = this.index(rows); }

  private index(rows: WordRow[]): Word[] {
    return rows.map(([ruby, rank, conj = '', hint = '']) => {
      const w: Word = { ruby, kana: rubyKana(ruby), rank, conj, hint };
      push(this.byKana, w.kana, w);
      if (rank < 90) {
        for (const c of conj) push(this.byStem, c === 'S' || c === 'N' ? w.kana + '|' : w.kana.slice(0, -1), w);
      }
      return w;
    });
  }

  grade(ch: string) { return this.kanji[ch]?.[0] ?? 7; }

  /** 今の学年での書き方。習っていない字が入ったまとまりは、ひらがなにする */
  write(ruby: string, grade: number): { parts: Part[]; level: Level } {
    let yes = 0, no = 0;
    const parts = parseRuby(ruby).map((p) => {
      if (!p.t) return p;
      if ([...p.t].every((c) => c === '々' || this.grade(c) <= grade)) { yes++; return p; }
      no++;
      return { t: '', r: p.r };
    });
    return { parts, level: no === 0 ? 'all' : yes ? 'some' : 'none' };
  }

  private exact(q: string, rare: boolean): Hit[] {
    return (this.byKana.get(q) ?? []).filter((w) => (w.rank >= 90) === rare).map((word) => ({ word, ruby: word.ruby, tier: 0 }));
  }

  private inflected(q: string): Hit[] {
    const hits: Hit[] = [];
    const seen = new Set<string>();
    const add = (word: Word, ruby: string, tier: number) => {
      if (!seen.has(ruby)) { seen.add(ruby); hits.push({ word, ruby, tier }); }
    };
    for (let i = 1; i < q.length; i++) {
      const stem = q.slice(0, i), rest = q.slice(i);
      for (const word of this.byStem.get(stem) ?? []) {
        for (const c of word.conj) {
          if (c === 'S' || c === 'N' || c === 'C' || !SUFFIX[c]) continue;
          if (SUFFIX[c].includes(rest)) add(word, word.ruby.slice(0, -1) + rest, 1);
          else if (MASU[c] === rest) add(word, word.ruby.slice(0, -1) + rest, 2);
          else if (SUFFIX[c].some((s) => s.startsWith(rest))) add(word, word.ruby, 2);
        }
      }
      for (const word of this.byStem.get(stem + '|') ?? []) {
        for (const c of word.conj) {
          if (c !== 'S' && c !== 'N') continue;
          if (SUFFIX[c].includes(rest)) add(word, word.ruby + rest, 1);
          else if (SUFFIX[c].some((s) => s.startsWith(rest))) add(word, word.ruby, 2);
        }
      }
    }
    const kuru = KURU[q] && this.byKana.get('くる')?.find((w) => w.ruby.startsWith('[来'));
    if (kuru) add(kuru, KURU[q], 1);
    return hits;
  }

  /** 読みで言葉を探す。matched は実際に当たった読み（入力より短いことがある） */
  search(input: string, grade: number, limit = 12): { groups: Group[]; matched: string } {
    const q = toHira(input);
    if (!q) return { groups: [], matched: '' };
    let hits = [...this.exact(q, false), ...this.inflected(q)];
    const learned = (h: Hit) => this.write(h.ruby, grade).level !== 'none';
    // ふだん使わない言葉は、ほかに当たりがなく、習った字で書けるときだけ
    if (!hits.some((h) => h.tier < 2)) hits.push(...this.exact(q, true).filter(learned));
    const prefix = (list: Word[]) => list
      .filter((w) => w.kana.length > q.length && w.kana.startsWith(q))
      .map((word) => ({ word, ruby: word.ruby, tier: 3 }));
    hits.push(...prefix(this.common));
    if (q.length >= 3 && hits.length < 4) hits.push(...prefix(this.more).filter(learned));

    if (!hits.length) {
      for (let n = q.length - 1; n >= 2; n--) {
        const part = q.slice(0, n);
        const h = [...this.exact(part, false), ...this.inflected(part).filter((x) => x.tier === 1)];
        if (h.length) return { groups: this.group(h, grade, limit, part.length), matched: part };
      }
      return { groups: [], matched: '' };
    }
    return { groups: this.group(hits, grade, limit, q.length), matched: q };
  }

  private group(hits: Hit[], grade: number, limit: number, qlen: number): Group[] {
    const scored = hits.map((h) => {
      const w = this.write(h.ruby, grade);
      const lv = { all: 0, some: 1, none: 2 }[w.level];
      const score = h.tier < 2
        ? h.tier * 1000 + lv * 200 + h.word.rank
        : h.tier * 1000 + lv * 25 + h.word.rank + (h.word.kana.length - qlen) * 6;
      return { h, w, score };
    }).sort((a, b) => a.score - b.score);
    const map = new Map<string, Group>();
    for (const { h, w } of scored) {
      const key = w.parts.map((p) => `${p.t}|${p.r}`).join('/');
      const g = map.get(key);
      if (g) g.hits.push(h);
      else if (map.size < limit) map.set(key, { written: w.parts, level: w.level, hits: [h], tier: h.tier });
    }
    return [...map.values()];
  }

  /** その読みを持つ漢字（「がく」→ 学・楽・額） */
  kanjiByReading(input: string, limit = 12): string[] {
    return [...(this.byReading.get(toHira(input)) ?? [])].sort((a, b) => this.grade(a) - this.grade(b)).slice(0, limit);
  }

  /** その漢字を使う言葉。今の学年までの字だけで書けるものを先に */
  examples(ch: string, grade: number, limit = 6): Word[] {
    const g = Math.max(grade, this.grade(ch));
    const out: { w: Word; s: number }[] = [];
    for (const w of this.common) {
      if (w.rank > 48 || !w.ruby.includes(ch)) continue;
      const text = rubyText(w.ruby);
      if (!text.includes(ch) || [...text].length > 5) continue;
      const over = [...text].filter((c) => this.isKanji(c) && this.grade(c) > g).length;
      if (over) continue;
      out.push({ w, s: w.rank + (w.hint ? -5 : 0) + [...text].filter((c) => this.grade(c) > grade && this.isKanji(c) && c !== ch).length * 20 });
    }
    return out.sort((a, b) => a.s - b.s).slice(0, limit).map((o) => o.w);
  }

  isKanji(c: string) { return /\p{Script=Han}/u.test(c); }

  list(grade: number): { ch: string; kana: string }[] {
    return Object.entries(this.kanji).filter(([, v]) => v[0] === grade)
      .map(([ch, [, on, kun]]) => ({ ch, kana: toHira(on[0] ?? kun[0].replace('-', '')) }))
      .sort((a, b) => a.kana.localeCompare(b.kana, 'ja'));
  }
}

function push<K, V>(m: Map<K, V[]>, k: K, v: V) {
  const a = m.get(k);
  if (a) a.push(v); else m.set(k, [v]);
}

// ---------- かな入力 ----------
const DAKU = 'かがきぎくぐけげこごさざしじすずせぜそぞただちぢつづてでとどはばひびふぶへべほぼうゔ';
const HANDAKU = 'はぱひぴふぷへぺほぽ';
const SMALL = 'あぁいぃうぅえぇおぉつっやゃゆゅよょわゎ';
const base = (c: string) => {
  for (const t of [DAKU, HANDAKU, SMALL]) { const i = t.indexOf(c); if (i >= 0 && i % 2 === 1) return t[i - 1]; }
  return c;
};
/** 最後の1字に ゛ ゜ 小さい字 をつける。もう一度押すと外れる。つけられなければ null */
export function modify(s: string, kind: 'daku' | 'handaku' | 'small'): string | null {
  const last = s.slice(-1);
  if (!last) return null;
  const t = { daku: DAKU, handaku: HANDAKU, small: SMALL }[kind];
  const b = base(last);
  const i = t.indexOf(b);
  if (i < 0 || i % 2 === 1) return null;
  return s.slice(0, -1) + (last === t[i + 1] ? b : t[i + 1]);
}
