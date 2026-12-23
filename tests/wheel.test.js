// 輪（wheel.js）のテスト: node --test tests/*.test.js
// 当たり（pick.js）と、止まった輪の針の下の扇形が、いつも同じである事を中心に確かめる
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../pick.js');
const W = require('../wheel.js');
const { LISTS } = require('../odai.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const make = (n, weight = () => 1) => Array.from({ length: n }, (_, i) => ({ name: 'c' + i, weight: weight(i) }));

test('当たりと、針の下の扇形が同じ（1・2・5・12・13・30・100 件 × 重みの有無 × 1〜5 個、各 400 回）', () => {
  const rand = P.seeded(2238);
  let checked = 0;
  for (const n of [1, 2, 5, 12, 13, 30, 100]) {
    for (const weighted of [false, true]) {
      const c = make(n, () => 1 + Math.floor(rand() * 3));
      const list = W.sectors(c, weighted);
      let rotation = -list[0].to * 180;
      for (let k = 0; k < 400; k++) {
        const picked = P.pickMultiple(c, 1 + (k % 5), weighted, rand);
        assert.equal(new Set(picked.map((r) => r.index)).size, Math.min(n, 1 + (k % 5)), '重ならない');
        picked.forEach((r, round) => {
          const to = W.stopAt(list, r.index, rotation, round ? 2 : 5, rand());
          assert.ok(to - rotation >= (round ? 720 : 1800) && to - rotation < (round ? 1080 : 2160), '時計回りに決めた周だけ回る');
          assert.equal(W.indexAt(list, to), r.index);
          rotation = to % 360;
          assert.equal(W.indexAt(list, rotation), r.index, '360 度で割った後も同じ');
          assert.equal(W.indexAt(list, W.stopAt(list, r.index, rotation, 0, 0.5)), r.index, '回さずに置く時');
          checked++;
        });
      }
    }
  }
  assert.ok(checked > 10000, String(checked));
});

test('止まる所は扇形の中で、境目に寄らない（pos が 0 と 1 でも、両端から 1 割より内）', () => {
  const list = W.sectors(make(30), false);
  for (const pos of [0, 1]) {
    const p = (((-W.stopAt(list, 7, 0, 5, pos)) % 360 + 360) % 360) / 360;
    const inside = (p - list[7].from) / (list[7].to - list[7].from);
    assert.ok(inside > 0.1 && inside < 0.9, String(inside));
  }
});

test('扇形の広さは重みに比例し、隙間なく 1 周になる。重みを使わない時は等分', () => {
  const c = make(5, (i) => [3, 1, 2, 1, 3][i]);
  const width = (l) => l.map((s) => s.to - s.from);
  const w = width(W.sectors(c, true));
  assert.ok(Math.abs(w[0] / w[1] - 3) < 1e-9);
  assert.ok(Math.abs(w[2] / w[1] - 2) < 1e-9);
  width(W.sectors(c, false)).forEach((x) => assert.ok(Math.abs(x - 0.2) < 1e-9));
  const list = W.sectors(c, true);
  assert.equal(list[0].from, 0);
  assert.equal(list[4].to, 1);
  for (let i = 1; i < 5; i++) assert.equal(list[i].from, list[i - 1].to);
  assert.deepEqual(W.sectors([], true), []);
});

test('回り方: 0 から 1 まで戻らずに進み、終わりほど遅い', () => {
  assert.equal(W.ease(0), 0);
  assert.equal(W.ease(1), 1);
  let last = 0;
  for (let i = 1; i <= 1000; i++) { const v = W.ease(i / 1000); assert.ok(v >= last); last = v; }
  assert.ok(1 - W.ease(0.9) < 0.01);
  assert.ok(Math.abs(W.ease(0.1 - 1e-9) - W.ease(0.1 + 1e-9)) < 1e-6, 'つなぎ目で飛ばない');
});

test('隣り合う扇形の色が同じにならない（2〜120 件）', () => {
  for (let n = 2; n <= 120; n++) for (let i = 0; i < n; i++) assert.notEqual(W.colorOf(i, n), W.colorOf((i + 1) % n, n), `${n} 件の ${i}`);
});

test('扇形の道: 1 件は丸、半分より広い扇形は大きい弧', () => {
  assert.equal((W.sectorPath({ from: 0, to: 1 }, 100).match(/A/g) || []).length, 2);
  assert.match(W.sectorPath({ from: 0, to: 0.75 }, 100), /A100 100 0 1 1 -100\.000 /);
  assert.match(W.sectorPath({ from: 0, to: 0.25 }, 100), /A100 100 0 0 1 100\.000 /);
});

test('扇形の名前: 字は 9 以上で、名前に使える長さ（66）に収まる。長い名前は … で終わる', () => {
  const names = LISTS.flatMap((l) => l.items).concat(['カレー', 'a', '👨‍👩‍👧‍👦 家族', 'x'.repeat(80)]);
  for (const name of names) for (const share of [1 / 34, 1 / 12, 1 / 5, 1]) {
    const l = W.label(name, share);
    const width = Array.from(l.text).reduce((s, c) => s + (c < '\u0100' ? 0.6 : 1), 0) * l.size;
    assert.ok(l.size >= 9 - 1e-9 && width <= 66 + 1e-9, `${name} ${share} ${l.size} ${width}`);
    if (l.text !== name) assert.ok(l.text.endsWith('…'));
  }
  assert.equal(W.label('ラーメン', 0.2).text, 'ラーメン');
  assert.equal(W.LABEL_MAX, 12);
});

test('扇形の字と背景は 4.5:1 以上（8 色と、薄くした扇形の明・暗）', () => {
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const css = read('style.css');
  const all = (name) => [...css.matchAll(new RegExp(`${name}: (#[0-9a-f]{6});`, 'g'))].map((m) => m[1]);
  const [ink] = all('--wheel-ink');
  for (let i = 1; i <= 8; i++) {
    const v = all('--wheel-' + i);
    assert.equal(v.length, 1);
    assert.ok(ratio(v[0], ink) >= 4.5, `--wheel-${i} ${ratio(v[0], ink)}`);
  }
  const muted = all('--muted');   // [明, 暗]
  assert.equal(muted.length, 2);
  assert.ok(ratio(all('--bg-2')[0], muted[0]) >= 4.5);
  assert.ok(ratio(all('--border')[1], muted[1]) >= 4.5);
});

test('外した物（シャッフル・ファイルの読み込み・箱の版）の字が残っていない', () => {
  const words = ['シャッフル', 'shuffle', 'file-upload', 'fileUpload', 'テキストファイル', 'スタート', '演出 O', '">演出<', 'ルーレット演出', 'roulette-display', 'roulette-text', 'result-display',
    'animation-toggle', 'odai-select', 'odai-btn', 'お題を読み込む', 'pulse-border', '.highlight'];
  for (const f of ['index.html', 'main.js', 'pick.js', 'wheel.js', 'style.css', 'guide.html', 'README.md']) {
    const s = read(f);
    for (const w of words) assert.ok(!s.includes(w), `${f} に ${w}`);
  }
});

test('候補の名前を innerHTML に入れない（innerHTML は空にする時だけ）', () => {
  for (const f of ['main.js', 'wheel.js']) {
    for (const m of read(f).matchAll(/(innerHTML|insertAdjacentHTML|outerHTML)[^;]*;/g)) assert.equal(m[0], "innerHTML = '';", f);
  }
});
