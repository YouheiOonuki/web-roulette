// ===========================
// ルーレットの「派手に発表」（yorozu-plans 企画書 130 の 2.4）。main.js が、派手を入れて回した時にだけ読む
// 当たりは main.js（pick.js）が決めた物を受け取り、台本（roulette.json）から 1 本選んで engine.js に渡すだけ
// ブラウザでは window.HappyoRoulette、Node（テスト）では module.exports（画面に触らない関数だけ）
// ===========================
(function (root) {
  'use strict';

  var SHARE_URL = 'https://yorozu-craft.com/web-roulette/?from=share-roulette';
  var SITE = 'yorozu-craft.com/web-roulette/';
  var LOAD_MS = 4000;     // 盤の場面に来てから 3D の部品を待つ上限。過ぎたら 2D の輪で回す
  var SPIN_MS = 3000;     // 2D の輪を回す時間（ふつうの 1 個目と同じ）
  var REST_MS = 900;      // 2D の輪が止まってから次の場面まで

  /** 共有の画像に書く行。当たりの名前は使う人が入れた物なので、withNames のときだけ入れる（既定は入れない） */
  function shareLines(f, winners, withNames) {
    return { head: f.head || '', wins: withNames ? winners : ['（当たりは伏せています）'], line: f.line || '' };
  }

  /** 決めの画面だけの台本（「すぐ結果を出す」の時） */
  function finaleOnly(script, variant) {
    var v = {};
    v[variant] = { scenes: script.variants[variant].scenes.filter(function (s) { return s.type === 'finale'; }) };
    return { variants: v };
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { shareLines: shareLines, finaleOnly: finaleOnly, SHARE_URL: SHARE_URL, SITE: SITE }; return; }

  var doc = root.document;
  function add(parent, tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    parent.appendChild(e);
    return e;
  }
  function button(parent, cls, text) { var b = add(parent, 'button', cls, text); b.type = 'button'; return b; }

  /** 3D で回すか: WebGL があり、視差効果を減らす設定でないとき */
  function use3d() {
    if (root.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    try { var c = doc.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (err) { return false; }
  }

  var soundSet = false;

  /**
   * 発表する。opt: { script, names（候補）, sectors（wheel.js の扇形）, candidates, weighted, winners（当たりの名前）, indexes（当たりの位置）, coin（コイントスか）,
   *   instant（決めの画面だけ）, audio（押した時に作った AudioContext）, onResult（当たりが出た時に 1 回）, onClose（閉じた時に 1 回） }
   */
  function run(opt) {
    var H = root.Hade;
    var dialog = doc.createElement('dialog');
    dialog.className = 'hade-dialog';
    dialog.setAttribute('aria-label', '発表');
    var stage = add(dialog, 'div', 'hade-stage');
    var live = add(dialog, 'p', 'visually-hidden');
    live.setAttribute('role', 'status');
    doc.body.appendChild(dialog);
    try { dialog.showModal(); } catch (err) { dialog.remove(); throw err; }

    if (opt.audio) H.audio.ctx = opt.audio;
    if (!soundSet) { H.audio.on = true; soundSet = true; }   // 音は「回す」を押した後だけ。🔊 で消したら、次に回す時も消えたまま

    var keys = Object.keys(opt.script.variants);
    var variant = keys[Math.floor(Math.random() * keys.length)];
    var script = opt.instant ? finaleOnly(opt.script, variant) : opt.script;
    // 3D の部品は、ための間に読んでおく
    var load3d = !opt.instant && use3d() ? import(opt.coin ? '../coin3d.js' : './board3d.js') : Promise.reject(new Error('2D'));
    load3d.catch(function () {});

    var shown = false;
    var player = H.play(stage, script, variant, { winner: opt.winners.join('、'), count: String(opt.winners.length), names: opt.names }, function (layer, f) {
      shown = true;
      live.textContent = '結果: ' + opt.winners.join('、');
      finale(layer, f, opt.winners, function () { dialog.close(); });
      opt.onResult();
    }, function (layer) { return board(layer, opt, load3d); });

    // Esc: 発表の間は決めの画面へ飛ばし、決めの画面では閉じる
    dialog.addEventListener('cancel', function (e) { if (!shown) { e.preventDefault(); player.skip(); } });
    dialog.addEventListener('close', function () { player.skip(); dialog.remove(); opt.onClose(); });
  }

  /** 盤の場面。3D が読めない・描けないときは 2D の輪。どちらも当たり（1 個目）の扇形で止まる */
  function board(layer, opt, load3d) {
    var W = root.RouletteWheel, H = root.Hade;
    var over = false, inner = null, finish;
    var done = new Promise(function (resolve) { finish = function () { if (!over) { over = true; if (inner) inner.skip(); resolve(); } }; });
    var name = add(layer, 'p', 'hade-pass', '');
    name.setAttribute('aria-hidden', 'true');
    var onPass = function (i) { name.textContent = opt.names[i]; };

    function flat() {
      if (over) return;
      layer.querySelectorAll('canvas').forEach(function (c) { c.remove(); });   // 描きかけの 3D
      layer.classList.add('is-flat');
      var box = add(layer, 'div', 'wheel');
      box.setAttribute('aria-hidden', 'true');
      var wheel = W.create(box);
      wheel.draw(opt.candidates, opt.weighted);
      wheel.spin(opt.indexes[0], SPIN_MS, 5, function (i) { if (!over) { onPass(i); H.sfx.beep(1200, 0.025, 'square', 0.03); } }, function () {
        wheel.mark([], opt.indexes[0]);
        if (!over) H.sfx.fanfare();
        setTimeout(finish, REST_MS);
      });
    }
    var late = new Promise(function (resolve, reject) { setTimeout(function () { reject(new Error('遅い')); }, LOAD_MS); });
    Promise.race([load3d, late]).then(function (m) {
      if (over) return;
      if (opt.coin) { inner = toss(m, layer, opt.indexes[0], H.sfx); inner.done.then(finish); return; }
      inner = m.spin(layer, { names: opt.names, sectors: opt.sectors, index: opt.indexes[0], labelMax: W.LABEL_MAX, indexAt: W.indexAt, onPass: onPass, sfx: H.sfx });
      inner.done.then(finish);
    }).catch(flat);
    return { done: done, skip: finish };
  }

  /** コイントスの盤の場面。舞台いっぱいにコインを投げる */
  function toss(m, layer, side, sfx) {
    var box = add(layer, 'div', 'hade-coin');
    var c = m.create(box, function () { sfx.beep(2300, 0.35, 'triangle', 0.08); });
    sfx.beep(1700, 0.25, 'triangle', 0.06);
    var done = c.toss(side).then(function () { sfx.fanfare(); return new Promise(function (r) { setTimeout(r, REST_MS); }); }).then(function () { c.dispose(); });
    return { done: done, skip: c.skip };
  }

  /** 決めの画面: 大写しの当たり・一言・頁の場所・ボタン（もう一回・共有）と紙吹雪 */
  function finale(layer, f, winners, close) {
    var box = add(layer, 'div', 'hade-finale');
    add(box, 'p', 'hade-finale-head wordart', f.head || '');
    var most = Math.max.apply(null, winners.map(function (w) { return Array.from(w).length; }));
    var win = add(box, 'div', 'hade-finale-win' + (winners.length > 2 || most > 20 ? ' is-small' : winners.length > 1 || most > 8 ? ' is-mid' : ''));
    winners.forEach(function (w) { add(win, 'p', '', w); });
    add(box, 'p', 'hade-finale-line', f.line || '');
    add(box, 'p', 'hade-finale-site', SITE);
    var btns = add(box, 'div', 'hade-finale-btns');
    var again = button(btns, 'hade-btn', 'もう一回');
    var share = button(btns, 'hade-btn hade-btn-sub', '共有する');
    var pick = add(box, 'label', 'hade-share-pick');
    var cb = add(pick, 'input'); cb.type = 'checkbox';
    pick.appendChild(doc.createTextNode(' 名前も画像に'));
    var note = add(box, 'p', 'hade-share-note', '');
    note.setAttribute('role', 'status');
    confetti(layer);
    share.addEventListener('click', function () { shareImage(shareLines(f, winners, cb.checked), note); });
    again.addEventListener('click', close);
    again.focus();
  }

  /** 紙吹雪（40 片が 1 回落ちるだけ。視差効果を減らす設定では CSS が出さない） */
  function confetti(layer) {
    var c = add(layer.parentNode, 'div', 'hade-confetti'); c.setAttribute('aria-hidden', 'true');
    var colors = ['#ffd43d', '#ff6b6b', '#4dabf7', '#69db7c', '#f783ac'];
    for (var i = 0; i < 40; i++) {
      var p = add(c, 'i');
      p.style.left = Math.floor(Math.random() * 100) + '%';
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * 0.8).toFixed(2) + 's';
    }
    setTimeout(function () { c.remove(); }, 3500);
  }

  /** 1 行を幅 room に収めて描く（size から min まで縮め、入らない分は …） */
  function fitText(g, text, x, y, size, min, room) {
    var s = size, chars = Array.from(text), t = text;
    var width = function () { g.font = 'bold ' + s + 'px sans-serif'; return g.measureText(t).width; };
    while (width() > room && s > min) s -= 2;
    while (width() > room) { chars.pop(); t = chars.join('') + '…'; }
    g.fillText(t, x, y);
  }

  /** 共有の画像（端末の canvas で作る。URL に値を入れない）。スマホは Web Share、ほかは保存して X の投稿画面 */
  function shareImage(t, note) {
    var c = doc.createElement('canvas'); c.width = 1080; c.height = 1350;
    var g = c.getContext('2d');
    g.fillStyle = '#5b2a86'; g.fillRect(0, 0, 1080, 1350);
    root.Wordart.draw(g, t.head, 540, 300, 130);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#fff';
    var step = Math.min(120, 440 / t.wins.length);
    t.wins.forEach(function (w, i) { fitText(g, w, 540, 680 + (i - (t.wins.length - 1) / 2) * step, Math.min(84, step * 0.8), 34, 980); });
    fitText(g, t.line, 540, 1010, 60, 34, 980);
    g.fillStyle = '#eadcf5';
    fitText(g, SITE, 540, 1190, 40, 34, 980);
    c.toBlob(function (blob) {
      var file = new File([blob], 'roulette.png', { type: 'image/png' });
      if (root.navigator.canShare && root.navigator.canShare({ files: [file] })) {
        root.navigator.share({ files: [file], text: t.line + ' ' + SHARE_URL }).catch(function () {});
        return;
      }
      var a = doc.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'roulette.png'; a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      note.textContent = '画像を保存しました。';
      var x = add(note, 'a', '', 'X の投稿画面を開く（画像は自分で添付）');
      x.href = 'https://x.com/intent/post?text=' + encodeURIComponent(t.line) + '&url=' + encodeURIComponent(SHARE_URL);
      x.target = '_blank'; x.rel = 'noopener noreferrer';
    }, 'image/png');
  }

  root.HappyoRoulette = { run: run };
})(this);
