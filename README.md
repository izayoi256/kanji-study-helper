# 漢字おたすけ

https://izayoi256.github.io/kanji-study-helper/

練習帳やプリントの横に開いておく、小学生向けの漢字引きです。

- ひらがなで言葉を入れると、今の学年での書き方が出ます（2年生で「がっき」なら「楽き」）。
- 小学校で習う1026字の書き順を見て、指でなぞれます。
- 点数や学習の記録はありません。入れた言葉はどこにも送りません。選んだ学年だけを端末の中に保存します。

くわしい要件は [docs/requirements.md](docs/requirements.md) にあります。

## 動かす

Node.js 24 が必要です。

| コマンド | すること |
|---|---|
| `npm ci` | 部品を入れる（最初に1回） |
| `npm run dev` | 手元で開く |
| `npm test` | 確認する |
| `npm run build` | `dist/`（公開用）と `dist-single/`（1つのHTMLファイル版）を作る |
| `npm run data:update` | 元データを取り直して作り直す |
| `npm run review` | 使い分けヒントと2年生の書き順の一覧を `review/` に作る |

手で直す表は `data-manual/` にあります。書き順がドリルと違うときは `stroke-overrides.json`、使い分けのヒントは `hints.tsv` を直します。直したあとは `npm run data` で反映します（初回は `npm run data:update`）。

## 公開と更新

`main` に変更が入ると、GitHub Actions が確認と組み立てをして GitHub Pages に公開します。月に1回、元データを取り直して公開し直します。

長く動きがないと、GitHub が月1回の更新を止めることがあります。そのときは、Actions の「公開」を開いて「Enable workflow」を押し、「Run workflow」で一度動かしてください。

## データの出典とライセンス

| 用途 | 出典 | ライセンス |
|---|---|---|
| 書き順 | [KanjiVG](https://kanjivg.tagaini.net/) © Ulrich Apel | CC BY-SA 3.0 |
| 言葉、漢字の確認 | [JMdict](https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project)、[KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project)（[EDRDG](https://www.edrdg.org/) の財産） | [EDRDGのライセンス](https://www.edrdg.org/edrdg/licence.html)（CC BY-SA 4.0） |
| ふりがなの区切り | [JmdictFurigana](https://github.com/Doublevil/JmdictFurigana) | CC BY-SA |
| 学年と読み | [文部科学省 音訓の割り振り表](https://www.mext.go.jp/a_menu/shotou/new-cs/1385768.htm)を加工して作成 | 文部科学省の利用規約 |
| 文字 | [Klee One](https://github.com/fontworks-fonts/Klee) © The Klee Project Authors | SIL Open Font License 1.1 |

`public/data/` の書き順データは CC BY-SA 3.0、そのほかのデータは CC BY-SA 4.0 で再利用できます。
