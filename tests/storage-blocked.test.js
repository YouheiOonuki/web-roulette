'use strict';
// 保存が使えない設定のブラウザ（localStorage に触ると SecurityError）でも、読み書きの関数が例外を出さず、ルーレットが使える
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const part = main.slice(main.indexOf('// ローカルストレージ'), main.indexOf('  // =====', main.indexOf('  function loadHistory()')));

function world(storage) {
  const c = vm.createContext({ JSON, STORAGE_KEYS: { candidates: 'c', settings: 's', history: 'h' }, candidates: [], history: [], settings: { animation: true, happyo: false } });
  Object.defineProperty(c, 'localStorage', { get: storage });
  vm.runInContext(part, c);
  return c;
}
const call = (c, f) => vm.runInContext(f, c);

test('保存を止めているブラウザ: 読み込みも保存も例外を出さない。候補は無い物として始まる', () => {
  const c = world(() => { throw new Error('SecurityError'); });
  for (const f of ['loadSettings()', 'loadHistory()', 'saveCandidates()', 'saveSettings()', 'saveHistory()']) call(c, f);
  assert.equal(call(c, 'loadCandidates()'), false);
  assert.equal(call(c, 'settings.animation'), true);
});
test('容量がいっぱいで書けない時も、例外を出さない', () => {
  const c = world(() => ({ getItem: () => null, setItem() { throw new Error('QuotaExceededError'); } }));
  for (const f of ['saveCandidates()', 'saveSettings()', 'saveHistory()']) call(c, f);
});
test('使えるブラウザ: 今までの形のまま読み書きする', () => {
  const m = { c: '[{"name":"B","weight":2}]', s: '{"animation":false,"x":1}', h: '[1]' };
  const c = world(() => ({ getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }));
  assert.equal(call(c, 'loadCandidates()'), true); call(c, 'loadSettings(); loadHistory()');
  assert.equal(call(c, 'JSON.stringify([candidates, settings, history])'), '[[{"name":"B","weight":2}],{"animation":false,"happyo":false},[1]]');
  call(c, 'candidates = []; saveCandidates()'); assert.equal(m.c, '[]');
});
