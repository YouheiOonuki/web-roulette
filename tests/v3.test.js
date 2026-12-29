'use strict';
// 見た目 v3（yorozu-plans D2013・D2370・Q-2778）: 頭・脚の枠、皮の css の順、画面は墨の面 1 つ、読み物の形のページは面を持たない、矢印つきのリンクが無い、紙の字は皮に引きずられない
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const PAGES = [
  ['index.html', './', 'style.css', 'v3-sheet'], ['amida/index.html', '../', 'kit.css', 'v3-sheet'],
  ['guide.html', './', 'style.css', 'v3-read'], ['amida/guide.html', '../', 'kit.css', 'v3-read'], ['odai/index.html', '../', 'style.css', 'v3-read'],
];
for (const [f, rel, own, kind] of PAGES) {
  test(`v3 の枠: ${f}`, () => {
    const html = read(f), main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    const css = [own, 'skin-v3.css', ...(kind === 'v3-sheet' ? ['sheet-v3.css'] : [])].map((s) => html.indexOf(`<link rel="stylesheet" href="${rel}${s}">`));
    assert.ok(css.every((v, i) => v > (i ? css[i - 1] : 0)), `皮の順 ${css}`);
    assert.match(html, /<header class="v3-head">\s*<a class="v3-logo"/);
    assert.match(html, /<div class="yt-search" role="search" data-base="\/" data-lazy>/);
    assert.ok(html.includes(`<script src="${rel}screen-v3.js"></script>`), '探す窓の script');
    assert.match(html, /<footer class="v3-foot/);
    assert.match(main, kind === 'v3-sheet' ? /^<main class="v3-sheet">\s*<div class="v3-out">\s*<h1>/ : /^<main class="v3-read">\s*<h1>/);
    assert.equal((html.match(/<h1\b/g) || []).length, 1);
    assert.equal((html.match(/class="v3-out"/g) || []).length, kind === 'v3-sheet' ? 1 : 0);
    assert.doesNotMatch(html, /app-header|app-main|app-footer|data-field/);
    assert.doesNotMatch(main, /<a[^>]*>\s*[▶→]|→\s*<\/a>/);
    for (const m of main.matchAll(/<a href="#([^"]+)"/g)) assert.ok(main.includes(` id="${m[1]}"`), `目次の先 #${m[1]}`);
  });
}

test('あみだくじの紙は、字体と行の高さを自分で持つ', () => {
  const css = read('kit.css'), p = css.slice(css.indexOf('@page'));
  assert.match(p, /body\.has-print \.print-area \{[^}]*font: 400 16px\/1\.7 [^}]*word-break: normal/);
});
