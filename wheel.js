// ===========================
// ルーレットの輪（SVG）。当たりは pick.js が決め、輪はその扇形が針（真上）の下に来る所で止まる
// 前半は DOM を使わない計算（tests/wheel.test.js が確かめる）、後半は描く所。色は style.css の --wheel-1〜8
// 角度は「周」で持つ（1 = 360 度）。扇形は真上から時計回り。rotation は輪を時計回りに回した度
// ブラウザでは window.RouletteWheel、Node（テスト）では module.exports で使う
// ===========================
(function (root) {
  'use strict';

  var COLORS = 8;        // style.css の --wheel-1〜8
  var LABEL_MAX = 12;    // これより多いと扇形に名前を書かない（中心の近くで字が詰まる）
  var R = 100;           // 扇形の半径（viewBox の単位）
  var LABEL_END = 86;    // 名前の終わり（針の先より内）
  var LABEL_ROOM = 66;   // 名前に使える長さ（軸の外から LABEL_END まで）
  var PEG_MAX = 40;      // 縁の釘を打つのは、この数の扇形まで
  var LABEL_MIN = 9;     // 名前の字の下限（viewBox の単位。輪が 300px のとき 12px）

  /** 候補ごとの扇形 [{ from, to }]。weighted なら広さは重みに比例、でなければ等分 */
  function sectors(candidates, weighted) {
    var w = candidates.map(function (c) { return weighted ? c.weight : 1; });
    var total = w.reduce(function (a, b) { return a + b; }, 0);
    var sum = 0;
    return w.map(function (x) {
      var from = sum / total;
      sum += x;
      return { from: from, to: sum / total };
    });
  }

  function mod(x, m) { return ((x % m) + m) % m; }

  /** 輪を rotation 度回した時に、針の下に在る扇形の番号 */
  function indexAt(list, rotation) {
    var p = mod(-rotation, 360) / 360;
    for (var i = 0; i < list.length; i++) if (p < list[i].to) return i;
    return list.length - 1;
  }

  /** 今 current 度の輪を、turns 周と少し回して扇形 index を針の下に止める度。pos（0〜1）は扇形の中のどこで止まるか（境目の近くは避ける） */
  function stopAt(list, index, current, turns, pos) {
    var s = list[index];
    var p = s.from + (s.to - s.from) * (0.15 + 0.7 * pos);
    return current + turns * 360 + mod(-p * 360 - current, 360);
  }

  /** 回り方: 最初の 1 割で速くなり、残りでゆっくり止まる（0〜1 → 0〜1。境目で速さがつながる） */
  function ease(t) {
    var a = 0.1, area = a / 2 + (1 - a) / 3;
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    if (t < a) return t * t / (2 * a) / area;
    return 1 - (1 - a) / 3 * Math.pow((1 - t) / (1 - a), 3) / area;
  }

  /** 扇形の色の番号（1〜8）。最後と最初が同じ色で隣り合わないようにする */
  function colorOf(i, n) {
    if (n > 1 && i === n - 1 && i % COLORS === 0) return 5;
    return i % COLORS + 1;
  }

  /** 扇形の道（上から時計回り）。1 件だけの時は丸 */
  function sectorPath(s, r) {
    var at = function (p) {
      var a = (p - 0.25) * Math.PI * 2;
      return (r * Math.cos(a)).toFixed(3) + ' ' + (r * Math.sin(a)).toFixed(3);
    };
    var arc = 'A' + r + ' ' + r + ' 0 ';
    if (s.to - s.from >= 1) return 'M' + at(0) + arc + '1 1 ' + at(0.5) + arc + '1 1 ' + at(0) + 'Z';
    return 'M0 0L' + at(s.from) + arc + (s.to - s.from > 0.5 ? 1 : 0) + ' 1 ' + at(s.to) + 'Z';
  }

  /** 名前の長さ（全角 1、半角 0.6） */
  function textWidth(chars) {
    return chars.reduce(function (sum, c) { return sum + (c < '\u0100' ? 0.6 : 1); }, 0);
  }

  /** 扇形に書く名前と字の大きさ。share は扇形の広さ（周）。長い名前は、いちばん小さい字でも入らない分を … にする */
  function label(name, share) {
    var chars = Array.from(name);
    var size = Math.max(LABEL_MIN, Math.min(20, 150 * share));
    if (textWidth(chars) * LABEL_MIN > LABEL_ROOM) {
      while (textWidth(chars) + 1 > LABEL_ROOM / LABEL_MIN) chars.pop();
      chars.push('…');
    }
    return { text: chars.join(''), size: Math.min(size, LABEL_ROOM / textWidth(chars)) };
  }

  var api = { sectors: sectors, indexAt: indexAt, stopAt: stopAt, ease: ease, colorOf: colorOf, sectorPath: sectorPath, label: label, LABEL_MAX: LABEL_MAX };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  // ---------- 描く ----------

  function el(tag, attrs, parent) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  /** box の中に輪を作る。返りの draw・turnTo・spin・mark で動かす */
  api.create = function (box) {
    var disc = el('svg', { viewBox: '-110 -110 220 220', class: 'wheel-disc', focusable: 'false' }, box);
    var cap = el('svg', { viewBox: '-110 -110 220 220', class: 'wheel-cap', focusable: 'false' }, box);
    el('circle', { r: 12, class: 'wheel-hub' }, cap);
    var needle = el('path', { d: 'M0 -89L-8 -106A8.5 8.5 0 1 1 8 -106Z', class: 'wheel-needle' }, cap);

    var list = [], groups = [], rotation = 0;

    function turn(deg) {
      rotation = deg;
      disc.style.transform = 'rotate(' + deg.toFixed(3) + 'deg)';
    }

    /** 候補を描き直す。最初の候補が針の下に来る向きで置く */
    function draw(candidates, weighted) {
      list = sectors(candidates, weighted);
      disc.textContent = '';
      if (!list.length) el('circle', { r: R, class: 'wheel-empty' }, disc);
      var start = list.length ? -list[0].to * 180 : 0;
      groups = list.map(function (s, i) {
        var g = el('g', { class: 'wheel-sector', 'data-index': i }, disc);
        el('path', { d: sectorPath(s, R), fill: 'var(--wheel-' + colorOf(i, list.length) + ')', 'stroke-width': list.length > PEG_MAX ? 0.4 : 1.2 }, g);
        if (list.length <= LABEL_MAX) {
          var deg = (s.from + s.to) * 180 - 90;
          var onLeft = Math.cos((deg + start) * Math.PI / 180) < -0.01;   // 左半分は、置いた時に逆さにならない向きで書く
          var l = label(candidates[i].name, s.to - s.from);
          var t = el('text', {
            transform: 'rotate(' + (onLeft ? deg + 180 : deg).toFixed(2) + ')', x: onLeft ? -LABEL_END : LABEL_END, dy: '0.36em',
            'text-anchor': onLeft ? 'start' : 'end', 'font-size': l.size.toFixed(2),
          }, g);
          t.textContent = l.text;
        }
        return g;
      });
      el('circle', { r: 103, class: 'wheel-rim' }, disc);
      if (list.length > 1 && list.length <= PEG_MAX) list.forEach(function (s) {
        var a = (s.from - 0.25) * Math.PI * 2;
        el('circle', { cx: (103 * Math.cos(a)).toFixed(2), cy: (103 * Math.sin(a)).toFixed(2), r: 1.8, class: 'wheel-peg' }, disc);
      });
      turn(start);
    }

    /** もう出た扇形（out）を薄くし、当たり（hit）を縁取る */
    function mark(out, hit) {
      groups.forEach(function (g, i) {
        g.classList.toggle('is-out', out.indexOf(i) >= 0);
        g.classList.toggle('is-hit', i === hit);
      });
      if (groups[hit]) disc.insertBefore(groups[hit], disc.querySelector('.wheel-rim'));   // 縁取りを隣の扇形の上に出す
    }

    /** 回さずに、扇形 index を針の下に置く */
    function turnTo(index) { turn(mod(stopAt(list, index, rotation, 0, 0.5), 360)); }

    /** ms かけて回し、扇形 index で止める。onPass(i) は針の下の扇形が替わるたび、onStop は止まった時 */
    function spin(index, ms, turns, onPass, onStop) {
      var from = rotation, to = stopAt(list, index, from, turns, Math.random());
      disc.style.willChange = 'transform';   // 回っている間だけ。止まったら外して、字をくっきり描き直す
      var began = null, under = -1, tick = 0, before = 0;
      function frame(now) {
        if (began === null) began = before = now;
        var t = Math.min(1, (now - began) / ms);
        turn(from + (to - from) * ease(t));
        tick *= Math.exp(-(now - before) / 70);   // 針は境目に当たるたびに振れて、すぐ戻る
        before = now;
        var i = indexAt(list, rotation);
        if (i !== under) {
          if (under >= 0) tick = 1;
          under = i;
          onPass(i);
        }
        needle.style.transform = t < 1 ? 'rotate(' + (-13 * tick).toFixed(2) + 'deg)' : '';
        if (t < 1) { requestAnimationFrame(frame); return; }
        turn(mod(to, 360));
        disc.style.willChange = '';
        onStop();
      }
      requestAnimationFrame(frame);
    }

    return { draw: draw, mark: mark, turnTo: turnTo, spin: spin };
  };
  root.RouletteWheel = api;
})(this);
