// コイン・サイコロ・じゃんけんの 3D の映像（stage3d.js・coin3d.js・dice3d.js・hand3d.js）のテスト: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Odai = require('../odai.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('コイン: どちらの面から投げても、抽選の面が上で止まる', async () => {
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

test('サイコロ: 向かい合う目の和は 7。1 が上・2 が手前なら 3 が右（雌サイコロ）', async () => {
  const D = await import('../dice3d.js');
  const axis = Object.fromEntries(D.FACES);
  for (const n of [1, 2, 3]) assert.deepEqual(axis[7 - n].map((v) => v + 0), axis[n].map((v) => 0 - v), String(n));
  assert.deepEqual([axis[1], axis[2], axis[3]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]]);
});

test('サイコロ: どの目から振っても、抽選の目が上で止まる。床にめり込まず、途中で跳ばない', async () => {
  const D = await import('../dice3d.js');
  assert.deepEqual(Odai.byId('dice').items.map(Number), [1, 2, 3, 4, 5, 6]);
  const STEP = 4;
  for (let from = 0; from < 6; from++) for (let to = 0; to < 6; to++) {
    const p = D.pose(from, to, D.MS), up = D.FACES.map(([n, a]) => [n, 2 * (a[0] * (p.q.x * p.q.y + p.q.w * p.q.z) + a[2] * (p.q.y * p.q.z - p.q.w * p.q.x)) + a[1] * (1 - 2 * (p.q.x ** 2 + p.q.z ** 2))]);
    assert.ok(up.find((u) => u[0] === to + 1)[1] > 1 - 1e-9, from + 1 + ' から ' + (to + 1));
    assert.ok(Math.abs(p.y - 0.8) < 1e-9 && p.x === 0 && p.hop === 0);
    assert.ok(D.pose(from, to, 0).q.angleTo(D.upright(from)) < 1e-6, '始まりは今の目');
    for (let t = STEP, last = D.pose(from, to, 0); t <= D.MS; t += STEP) {
      const q = D.pose(from, to, t);
      assert.ok(q.y >= D.reach(q.q) - 1e-9, t + ' ms で床の上');
      assert.ok(q.q.angleTo(last.q) < 0.2 && Math.abs(q.y - last.y) < 0.12 && Math.abs(q.x - last.x) < 0.02, from + '→' + to + ' ' + t + ' ms で跳ばない');
      last = q;
    }
  }
});

test('じゃんけん: どの手からでも、グーで 2 回振ってから、抽選の手で止まる。指が途中で跳ばない', async () => {
  const J = await import('../hand3d.js');
  assert.deepEqual(Odai.byId('janken').items, ['グー', 'チョキ', 'パー']);
  const open = (s) => J.tips(s).slice(0, 4).map((t) => t[1] > 2.6);   // 人さし指〜小指の先が、指のつけ根より先に在るか
  const HAND = [[false, false, false, false], [true, true, false, false], [true, true, true, true]];
  for (let from = 0; from < 3; from++) for (let to = 0; to < 3; to++) {
    const end = J.pose(from, to, J.MS);
    assert.deepEqual(open(end.shape), HAND[to], from + ' から ' + to);
    assert.deepEqual([end.lift, end.sway + 0], [0, 0]);
    assert.deepEqual(open(J.pose(from, to, 0).shape), HAND[from]);
    let down = 0;
    for (let t = 4, last = J.pose(from, to, 0), tips = J.tips(last.shape); t <= J.MS; t += 4) {
      const p = J.pose(from, to, t), now = J.tips(p.shape);
      assert.ok(Math.abs(p.lift - last.lift) < 0.06, t + ' ms で跳ばない');
      now.forEach((v, i) => assert.ok(Math.hypot(v[0] - tips[i][0], v[1] - tips[i][1], v[2] - tips[i][2]) < 0.35, t + ' ms の指 ' + i));
      if (p.lift < 0.1 && last.lift >= 0.1) { down++; if (down < 3) assert.deepEqual(open(p.shape), HAND[0], down + ' 回目はグー'); }
      last = p; tips = now;
    }
    assert.equal(down, 3);
  }
});

test('3D の部品は、候補がそのお題のままの時にだけ読む。部品と three.js は 1 つの舞台を通す', () => {
  const main = read('main.js');
  assert.equal((main.match(/import\(/g) || []).length, 1);
  assert.match(main, /if \(odai\) \{\s*import\('\.\/' \+ odai\.movie\.file\)/);
  assert.match(main, /return l\.movie && sameAs\(l\.items\)/);
  assert.doesNotMatch(read('index.html'), /3d\.js|three/);
  const movies = Odai.LISTS.filter((l) => l.movie);
  assert.deepEqual(movies.map((l) => [l.id, l.movie.button]), [['dice', '振る'], ['coin', '投げる'], ['janken', 'じゃんけん']]);
  for (const l of movies) {
    const js = read(l.movie.file);
    assert.match(js, /from '\.\/stage3d\.js'/);
    assert.doesNotMatch(js, /WebGLRenderer|requestAnimationFrame|DirectionalLight/, l.movie.file);
  }
});
