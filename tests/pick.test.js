// ルーレットの抽選（pick.js）のテスト: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../pick.js');

const C = ['カレー', 'ラーメン', '寿司', '焼肉', 'パスタ'].map((name) => ({ name, weight: 1 }));

test('parseText: 改行・「、」・「,」のどれでも分け、空白と空の行を捨てる', () => {
  assert.deepEqual(P.parseText(' a \r\n\nb\n c'), ['a', 'b', 'c']);
  assert.deepEqual(P.parseText('a, b,,c'), ['a', 'b', 'c']);
  assert.deepEqual(P.parseText('あ、い、う'), ['あ', 'い', 'う']);
  assert.deepEqual(P.parseText('あ、い\nう，え,お、'), ['あ', 'い', 'う', 'え', 'お']);
  assert.deepEqual(P.parseText('a;b'), ['a;b']);
});

test('seeded: 同じ種なら同じ列（Park–Miller の式と同じ値）', () => {
  const a = P.seeded(42), b = P.seeded(42);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
  assert.equal(P.seeded(42)(), ((42 * 16807) % 2147483647 - 1) / 2147483646);
});

test('pickMultiple: 重なりなく count 個、候補より多くは選ばない、同じ種なら同じ当たり', () => {
  const r = P.pickMultiple(C, 3, false, P.seeded(7));
  assert.equal(r.length, 3);
  assert.equal(new Set(r.map((x) => x.index)).size, 3);
  assert.deepEqual(r, P.pickMultiple(C, 3, false, P.seeded(7)));
  assert.equal(P.pickMultiple(C, 9, false, Math.random).length, 5);
  assert.deepEqual(P.pickMultiple([], 1, false, Math.random), []);
});

test('pickMultiple: 重みつきは重みの比で選ぶ（重み 3 の候補が 1 の候補のおよそ 3 倍）', () => {
  const w = [{ name: 'a', weight: 3 }, { name: 'b', weight: 1 }];
  const rand = P.seeded(1);
  let a = 0;
  for (let i = 0; i < 4000; i++) if (P.pickMultiple(w, 1, true, rand)[0].candidate.name === 'a') a++;
  assert.ok(a > 2800 && a < 3200, String(a));
});
