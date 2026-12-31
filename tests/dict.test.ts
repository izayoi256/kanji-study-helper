import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { Dict, modify } from '../src/dict.ts';

const load = (n: string) => JSON.parse(fs.readFileSync(`public/data/${n}.json`, 'utf8'));
const dict = new Dict(load('kanji'), load('words'));
dict.addMore(load('words-more'));
const written = (q: string, g = 2) => dict.search(q, g).groups.map((x) => x.written.map((p) => p.t || p.r).join(''));

test('音からも訓からも同じ字に着く', () => {
  assert.equal(written('おんがく')[0], '音楽');
  assert.equal(written('たのしい')[0], '楽しい');
  assert.ok(dict.kanjiByReading('がく').includes('楽'));
});
test('形が変わった言葉', () => {
  for (const [q, w] of [['たのしかった', '楽しかった'], ['たのしく', '楽しく'], ['きいて', '聞いて'], ['かきました', '書きました'], ['いった', '行った'],
    ['きた', '来た'], ['こない', '来ない'], ['みた', '見た'], ['よんだ', '読んだ'], ['あたらしく', '新しく'], ['げんきな', '元気な'], ['はなした', '話した']]) {
    assert.ok(written(q).slice(0, 3).includes(w), `${q} → ${written(q).slice(0, 4)}`);
  }
});
test('まだ習っていない字は、ひらがなにする', () => {
  assert.equal(written('がっき')[0] === '学き' || written('がっき')[0] === '楽き', true);
  assert.ok(written('がっき').includes('楽き'));
  assert.ok(written('がっき', 4).includes('楽器'));
  assert.equal(written('はし')[0], 'はし');
  assert.equal(written('はし', 3)[0], '橋');
  assert.ok(written('ともだち').includes('友だち'));
});
test('読みがひとまとまりの言葉', () => {
  assert.equal(written('きょう')[0], '今日');
  assert.equal(written('がっこう')[0], '学校');
  assert.equal(written('おとな')[0], '大人');
});
test('同じ読みの言葉を両方出す', () => {
  assert.deepEqual(written('あう').slice(0, 2).sort(), ['会う', '合う']);
});
test('途中まで入れても候補が出る', () => {
  assert.ok(written('おんが').includes('音楽'));
  assert.ok(written('たのしか').includes('楽しい'));
});
test('言葉のうしろに余分がついても、前の部分で探す', () => {
  assert.ok(written('おんがくを').includes('音楽'));
});
test('入力のボタン', () => {
  assert.equal(modify('か', 'daku'), 'が');
  assert.equal(modify('が', 'daku'), 'か');
  assert.equal(modify('ば', 'handaku'), 'ぱ');
  assert.equal(modify('がつ', 'small'), 'がっ');
  assert.equal(modify('な', 'daku'), null);
});
