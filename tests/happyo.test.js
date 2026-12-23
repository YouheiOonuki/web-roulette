// 「演出つきで発表」（happyo/。yorozu-plans 企画書 130 の 2.4・4 章・5 章）のテスト: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const P = require('../pick.js');
const W = require('../wheel.js');
const H = require('../happyo/engine.js');
const R = require('../happyo/roulette.js');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const strip = (js) => js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
const SCRIPT = JSON.parse(read('happyo/roulette.json'));
const scenes = (v) => SCRIPT.variants[v].scenes;
const JS = ['happyo/engine.js', 'happyo/wordart.js', 'happyo/roulette.js', 'happyo/board3d.js', 'stage3d.js', 'coin3d.js', 'dice3d.js', 'hand3d.js'];

test('台本: 3 本とも決まりのとおり。盤はための後・号外と決めの前', () => {
  assert.deepEqual(H.validate(SCRIPT).errors, []);
  assert.deepEqual(Object.keys(SCRIPT.variants), ['gougai', 'uchu', 'rekishi']);
  assert.deepEqual(scenes('gougai').map((s) => s.type), ['drumroll', 'board', 'gougai', 'finale']);
  assert.deepEqual(scenes('uchu').map((s) => s.type), ['drumroll', 'board', 'finale']);
  assert.deepEqual(scenes('rekishi').map((s) => s.type), ['drumroll', 'board', 'gougai', 'finale']);
  assert.deepEqual(Object.values(SCRIPT.variants).map((v) => v.scenes.at(-1).line), ['賞金 5000兆円（支払いは気持ち）', '本日の運勢: 無限です', '全人類が拍手しています']);
});

test('台本を確かめる関数: 長すぎる・点滅が速い・偽の警告・知らない型を落とす', () => {
  const bad = { variants: { x: { scenes: [{ type: 'drumroll', ms: 3500, flashMs: 200 }, { type: 'gougai', ms: 100, head: '今すぐクリックしてください' }, { type: 'gougai', ms: 100 }, { type: 'gougai', ms: 100 }, { type: 'finale', line: 'あ'.repeat(21) }] }, y: { scenes: [{ type: 'fakeError', ms: 100 }] } } };
  const e = H.validate(bad).errors.join(' / ');
  for (const re of [/場面が多い/, /ためが長い/, /点滅が速い/, /偽の警告/, /決めの一言/, /最後は finale/, /型 fakeError/]) assert.match(e, re);
  assert.ok(H.FLASH_MIN_MS >= 334, '1 秒に 3 回まで');
});

test('台本の文に、入れない語（ng-words.json）が無い', () => {
  const ng = Object.values(JSON.parse(read('tests/ng-words.json')).categories).flat();
  for (const v of Object.keys(SCRIPT.variants)) for (const s of scenes(v)) for (const [k, t] of Object.entries(s)) {
    if (k !== 'type' && typeof t === 'string') for (const w of ng) assert.ok(!t.includes(w), `「${t}」に「${w}」`);
  }
});

test('視差効果を減らす設定・「すぐ結果を出す」は、決めの画面だけ', () => {
  for (const v of Object.keys(SCRIPT.variants)) {
    assert.deepEqual(H.plan(SCRIPT, v, { reduced: true }).map((s) => s.type), ['finale']);
    assert.deepEqual(H.plan(R.finaleOnly(SCRIPT, v), v, {}).map((s) => s.type), ['finale']);
    assert.equal(H.plan(SCRIPT, v, {}).length, scenes(v).length);
  }
});

test('館の名前と /hade/ が、共有の画像・URL・台本・画面・頁に残っていない（決めの一言の 5000兆円は残す）', () => {
  assert.equal(R.SHARE_URL, 'https://yorozu-craft.com/web-roulette/?from=share-roulette');
  assert.equal(R.SITE, 'yorozu-craft.com/web-roulette/');
  for (const f of [...JS, 'happyo/roulette.json', 'happyo/happyo.css', 'happyo/vendor/three/README.txt', 'index.html', 'guide.html', 'main.js']) {
    const s = read(f);
    for (const w of ['欲しい館', '/hade/', 'まじめな']) assert.ok(!s.includes(w), `${f} に ${w}`);
  }
});

test('共有: 当たりの名前は選んだ時だけ画像に入る。URL と投稿の文に名前を入れない', () => {
  const f = scenes('gougai').at(-1), wins = ['たろう', 'はなこ'];
  assert.doesNotMatch(JSON.stringify(R.shareLines(f, wins, false)), /たろう|はなこ/);
  assert.deepEqual(R.shareLines(f, wins, true).wins, wins);
  const js = strip(read('happyo/roulette.js'));
  for (const l of js.split('\n').filter((x) => /intent\/post|navigator\.share\(/.test(x))) assert.doesNotMatch(l, /wins|winner|names/);
  assert.match(js, /shareImage\(shareLines\(f, winners, cb\.checked\), note\)/);
  assert.doesNotMatch(js, /cb\.checked = true/);
});

test('3D の盤は、当たりの扇形の真ん中が針の下に来て止まる（重みの有無・1〜100 件）', async () => {
  const { targetAngle, wheelDegree } = await import('../happyo/board3d.js');
  const rand = P.seeded(2239);
  for (const n of [1, 2, 5, 12, 13, 30, 100]) for (const weighted of [false, true]) {
    const list = W.sectors(Array.from({ length: n }, () => ({ weight: 1 + Math.floor(rand() * 3) })), weighted);
    list.forEach((s, i) => {
      const a = targetAngle(s, 7), mid = (s.from + s.to) * Math.PI - Math.PI / 2 + a;
      assert.ok(Math.abs(Math.sin(mid) - 1) < 1e-9, `${i}/${n}`);
      assert.equal(W.indexAt(list, wheelDegree(a)), i, '盤の上に出す名前も同じ');
      assert.ok(a > 6 * Math.PI * 2);
    });
  }
});

test('派手の部品と three.js は、開いた時に読まない。ルーレットの初めの JS にも CSS にも無い', () => {
  assert.doesNotMatch(read('index.html').replace(/id="happyo-toggle"|class="happyo-toggle"/g, ''), /happyo|three|board3d/);
  const main = strip(read('main.js'));
  assert.equal((main.match(/loadHappyo\(\)/g) || []).length, 2, '定義と、派手で回す所だけ');
  assert.equal((main.match(/new Audio\(\)/g) || []).length, 1);
  assert.ok(main.indexOf('new Audio()') > main.indexOf('function spinHappyo'));
  assert.match(main, /if \(settings\.happyo\) spinHappyo\(results, order\);/);
  assert.match(main, /happyo: false,/, '既定はふつう');
  assert.match(read('happyo/engine.js'), /var audio = \{ on: false, ctx: null \};/);
  assert.match(strip(read('happyo/board3d.js')), /from '\.\/vendor\/three\/three\.module\.min\.js'/, '外から読まない');
  const gz = [...JS, 'happyo/vendor/three/three.module.min.js'].reduce((n, f) => n + zlib.gzipSync(fs.readFileSync(path.join(ROOT, f))).length, 0);
  assert.ok(gz < 300 * 1024, String(gz));
});

test('three.js のライセンスを一緒に置く', () => {
  assert.match(read('happyo/vendor/three/LICENSE'), /MIT License[\s\S]*three\.js authors/i);
  assert.match(read('happyo/vendor/three/three.module.min.js').slice(0, 200), /SPDX-License-Identifier: MIT/);
});

test('発表の部品: 抽選を写さない・保存しない・本物の窓や履歴を触らない・入れた字を HTML にしない・外へ読みに行かない', () => {
  for (const f of JS) {
    const js = strip(read(f));
    assert.doesNotMatch(js, /window\.open|beforeunload|history\.|location\.|requestFullscreen/, f);
    assert.doesNotMatch(js, /pickMultiple|16807/, f);
    assert.doesNotMatch(js, /localStorage|sessionStorage|indexedDB|document\.cookie|innerHTML|insertAdjacentHTML|fetch\(|sendBeacon/, f);
    for (const m of js.matchAll(/(?:from |import\()(['"])(.*?)\1/g)) assert.match(m[2], /^\.\.?\//, f + ': 外から読まない');
    assert.doesNotMatch(js, /パスワード|ログイン|Cloudflare|Microsoft|Google|Apple|銀行|税務署|※演出です/, f);
  }
});

test('点滅は 340ms 以上。視差効果を減らす設定では、揺れ・点滅・紙吹雪が無い', () => {
  const css = read('happyo/happyo.css');
  assert.ok(Number(css.match(/animation: hade-flash (\d+)ms/)[1]) >= H.FLASH_MIN_MS);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.hade-spot, \.hade-gougai, \.hade-stage\.is-shake \.hade-layer \{ animation: none; \}\s*\.hade-confetti \{ display: none; \}/);
});

test('happyo.css の class は、happyo の js のどれかに在る', () => {
  const css = read('happyo/happyo.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const js = JS.map(read).join('\n') + read('wheel.js');
  const names = new Set((css.match(/[^{}]+(?=\{)/g) || []).flatMap((s) => [...s.matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1])));
  assert.deepEqual([...names].filter((c) => c !== 'wheel' && !new RegExp(`['" ]${c}['" ]`).test(js)), []);
});
