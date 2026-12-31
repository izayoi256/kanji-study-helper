// dist/ を1つの HTML にまとめる。GitHub が開けない端末に、ファイルのまま渡せるようにするため
import fs from 'node:fs';

let html = fs.readFileSync('dist/index.html', 'utf8');
const names = ['kanji', 'words', 'words-more', 'strokes'];
const data = `window.__KANJI_DATA__={${names.map((n) => `${JSON.stringify(n)}:${fs.readFileSync(`dist/data/${n}.json`, 'utf8')}`).join(',')}}`.replaceAll('</', '<\\/');
html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/, (_, f) => {
  const css = fs.readFileSync(`dist/${f}`, 'utf8').replace(/url\(([^)]*?([^/)"']+\.woff2))["']?\)/g, (__, ___, name) =>
    `url(data:font/woff2;base64,${fs.readFileSync(`dist/assets/${name}`).toString('base64')})`);
  return `<style>${css}</style>`;
});
let js = '';
html = html.replace(/<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/, (_, f) => { js = fs.readFileSync(`dist/${f}`, 'utf8').replaceAll('</script', '<\\/script'); return ''; });
html = html.replace('</body>', () => `<script>${data}</script>\n<script type="module">${js}</script>\n</body>`);
if (!js || /(?:src|href)="\.\//.test(html)) throw new Error('まとめきれていない部品がある');
fs.mkdirSync('dist-single', { recursive: true });
fs.writeFileSync('dist-single/kanji-otasuke.html', html);
console.log('1ファイル版', (Buffer.byteLength(html) / 1024 / 1024).toFixed(1), 'MB');
