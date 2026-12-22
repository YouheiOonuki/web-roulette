// コイントスの 3D のコイン（coin3d.js）のテスト: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Odai = require('../odai.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('どちらの面から投げても、抽選の面が上で止まる', async () => {
  const C = await import('../coin3d.js');
  assert.deepEqual(Odai.byId('coin').items, ['表', '裏'], '0 = 表、1 = 裏');
  for (const from of [0, 1]) for (const side of [0, 1]) {
    const end = C.angleOf(from) + C.sweep(from, side);
    assert.ok(Math.abs(Math.cos(end) - (side ? -1 : 1)) < 1e-9, from + ' から ' + side);
    assert.ok(C.sweep(from, side) > 6 * 2 * Math.PI);
  }
  const p = C.pose(1e6);
  assert.deepEqual([p.y, p.turn, p.tilt], [0, 1, 0]);
  for (let t = 0, last = C.pose(0); t < 2600; t += 4) { const q = C.pose(t); assert.ok(q.y >= 0 && Math.abs(q.y - last.y) < 0.05 && Math.abs(q.tilt - last.tilt) < 0.02, t + ' ms で跳ばない'); last = q; }
});

test('3D の部品は、候補が「表・裏」の時にだけ読む', () => {
  const main = read('main.js');
  assert.equal((main.match(/import\(/g) || []).length, 1);
  assert.match(main, /if \(on && !coinLoad\) \{/);
  assert.doesNotMatch(read('index.html'), /coin3d|three/);
});
