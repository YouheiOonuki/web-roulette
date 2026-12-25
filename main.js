// ===========================
// ルーレット / くじ引きアプリ - main.js
// 当たりは pick.js が決め、輪（wheel.js）がその扇形で止まる。コイン・サイコロ・じゃんけんのお題の時は、輪の代わりに 3D の映像（coin3d.js・dice3d.js・hand3d.js）で出す
// ===========================

(function () {
  'use strict';

  // --- 定数 ---
  var STORAGE_KEYS = {
    candidates: 'roulette_candidates',
    settings: 'roulette_settings',
    history: 'roulette_history',
  };

  var DEFAULT_CANDIDATES = ['カレー', 'ラーメン', '寿司', '焼肉', 'パスタ'];
  var MAX_HISTORY = 10;
  var MAX_SELECT = 5;       // 1 回に選べる数
  var SPIN_MS = 3000;       // 1 個目に回す時間
  var NEXT_MS = 1500;       // 2 個目からの時間
  var PAUSE_MS = 600;       // 次を回すまでの間
  var HAPPYO_LOAD_MS = 5000;   // 「演出つきで発表」の部品を待つ上限。過ぎたら、ふつうに回す
  var TOOL = 'web-roulette';

  // --- DOM要素 ---
  var dom = {
    instantToggle: document.getElementById('instant-toggle'),
    weightToggle: document.getElementById('weight-toggle'),
    historyToggle: document.getElementById('history-toggle'),
    candidateInput: document.getElementById('candidate-input'),
    delimiter: document.getElementById('delimiter'),
    addBtn: document.getElementById('add-btn'),
    resetBtn: document.getElementById('reset-btn'),
    presetBtn: document.getElementById('preset-btn'),
    candidateList: document.getElementById('candidate-list'),
    candidateCount: document.getElementById('candidate-count'),
    wheel: document.getElementById('wheel'),
    wheelName: document.getElementById('wheel-name'),
    movie: document.getElementById('movie'),
    selectCountGroup: document.getElementById('select-count-group'),
    resultStatus: document.getElementById('result-status'),
    odaiChips: document.getElementById('odai-chips'),
    startBtn: document.getElementById('start-btn'),
    happyoToggle: document.getElementById('happyo-toggle'),
    selectCount: document.getElementById('select-count'),
    selectCountMax: document.getElementById('select-count-max'),
    historySection: document.getElementById('history-section'),
    historyList: document.getElementById('history-list'),
    clearHistoryBtn: document.getElementById('clear-history-btn'),
    backupExportBtn: document.getElementById('backup-export'),
    backupImportBtn: document.getElementById('backup-import'),
    backupFile: document.getElementById('backup-file'),
    backupMsg: document.getElementById('backup-msg'),
    rouletteError: document.getElementById('roulette-error'),
  };
  var AMIDA_KEY = 'web-roulette_amida';   // あみだくじのページ（amida/）の保存。書き出しのファイルに一緒に入れる

  // --- 状態 ---
  var candidates = []; // { name: string, weight: number }[]
  var history = [];
  var settings = {
    animation: true,        // false は「すぐ結果を出す」
    weightEnabled: false,
    historyEnabled: true,
    happyo: false,          // 演出つきで発表
  };
  var isSpinning = false;
  var wheel = window.RouletteWheel.create(dom.wheel);
  var movie = null;       // 今の 3D の映像（null = 映像の無いお題・まだ読んでいない・描けない）
  var movieId = '';       // その映像のお題

  // ===========================
  // ローカルストレージ
  // ===========================

  // 保存が使えない設定のブラウザでは、触るだけで例外になる。読めない時は無い物として始め、書けない時はそのまま続ける
  function readStore(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function writeStore(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 保存できなくても使える */ }
  }

  function saveCandidates() {
    writeStore(STORAGE_KEYS.candidates, candidates);
  }

  function loadCandidates() {
    var data = readStore(STORAGE_KEYS.candidates);
    if (data) {
      try {
        candidates = JSON.parse(data);
      } catch (e) {
        candidates = [];
      }
    }
    return candidates.length > 0;
  }

  function saveSettings() {
    writeStore(STORAGE_KEYS.settings, settings);
  }

  function loadSettings() {
    var data = readStore(STORAGE_KEYS.settings);
    if (data) {
      try {
        var saved = JSON.parse(data);
        for (var key in saved) {
          if (settings.hasOwnProperty(key) && saved.hasOwnProperty(key) && typeof saved[key] === typeof settings[key]) settings[key] = saved[key];
        }
      } catch (e) { /* ignore */ }
    }
  }

  function saveHistory() {
    writeStore(STORAGE_KEYS.history, history);
  }

  function loadHistory() {
    var data = readStore(STORAGE_KEYS.history);
    if (data) {
      try { history = JSON.parse(data); } catch (e) { history = []; }
    }
  }

  // ===========================
  // 乱数
  // ===========================

  var Pick = window.RoulettePick;   // 抽選は pick.js

  // ===========================
  // 候補管理
  // ===========================

  function setPresetCandidates() {
    candidates = DEFAULT_CANDIDATES.map(function (name) {
      return { name: name, weight: 1 };
    });
    saveCandidates();
    renderCandidates();
  }

  // --- お題の一覧（odai.js。K98）を候補に読み込む ---
  function makeOdaiChips() {
    window.Odai.LISTS.forEach(function (l) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.setAttribute('data-odai', l.id);
      btn.textContent = l.title;
      btn.addEventListener('click', function () { loadOdai(l.id, true); });
      dom.odaiChips.appendChild(btn);
    });
  }

  // 候補が names のまま（足す・消す・重みを変えるをしていない）か
  function sameAs(names) {
    return candidates.length === names.length &&
      candidates.every(function (c, i) { return c.name === names[i] && c.weight === 1; });
  }

  // 自分で入れた候補か（最初の 5 つ・お題のまま・空なら、置き換えても失う物が無い）
  function isOwnList() {
    return candidates.length > 0 && !sameAs(DEFAULT_CANDIDATES) &&
      !window.Odai.LISTS.some(function (l) { return sameAs(l.items); });
  }

  // ask: 今の候補が自分で入れた物のときだけ、置き換えてよいか聞く
  function loadOdai(id, ask) {
    var l = window.Odai.byId(id);
    if (!l || isSpinning) return;
    if (ask && isOwnList() &&
        !confirm('今の候補（' + candidates.length + '件）を「' + l.title + '」に置き換えますか？')) return;
    candidates = l.items.map(function (name) { return { name: name, weight: 1 }; });
    saveCandidates();
    dom.selectCount.value = 1;
    renderCandidates();
    updateSelectCountMax();
  }

  function parseText(text, delimiterType) { return Pick.parseText(text, delimiterType); }

  function addCandidatesFromNames(names) {
    names.forEach(function (name) {
      candidates.push({ name: name, weight: 1 });
    });
    saveCandidates();
    renderCandidates();
    updateSelectCountMax();
  }

  function removeCandidate(index) {
    candidates.splice(index, 1);
    saveCandidates();
    renderCandidates();
    updateSelectCountMax();
  }

  function updateWeight(index, weight) {
    if (candidates[index]) {
      candidates[index].weight = parseInt(weight, 10);
      saveCandidates();
      resetWheel();
    }
  }

  // 選択数の上限を更新
  function updateSelectCountMax() {
    var max = Math.min(MAX_SELECT, candidates.length) || 1;
    dom.selectCount.max = max;
    dom.selectCountMax.textContent = '1〜' + max;
    // 現在値が上限を超えていたら補正
    if (parseInt(dom.selectCount.value, 10) > max) {
      dom.selectCount.value = max;
    }
  }

  // ===========================
  // 候補一覧の描画
  // ===========================

  // --- 「回す」の知らせ（D578）。候補が 0 のとき出し、候補が入ったら（renderCandidates）消す ---
  function showNotice() {
    var msg = Pick.buttonNotice(candidates.length);
    dom.rouletteError.textContent = msg;
    dom.rouletteError.hidden = !msg;
    return !!msg;
  }

  // 輪を今の候補で描き直し、前の当たりを消す。お題のままなら、その題を名前の行に出す
  function resetWheel() {
    var odai = null;
    window.Odai.LISTS.forEach(function (l) { if (sameAs(l.items)) odai = l; });
    dom.odaiChips.querySelectorAll('[data-odai]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(!!odai && b.getAttribute('data-odai') === odai.id));
    });
    wheel.draw(candidates, settings.weightEnabled);
    showName(odai ? odai.title : '？', 'is-idle');
    dom.resultStatus.textContent = '';
    clearLocked();
    showMovie();
  }

  // --- コイン・サイコロ・じゃんけん: 候補がそのお題のままの間だけ、輪を 3D の映像に替える。3D が描けない端末は輪のまま ---
  function movieOdai() { return window.Odai.LISTS.filter(function (l) { return l.movie && sameAs(l.items); })[0] || null; }

  function showMovie() {
    var odai = movieOdai(), id = odai ? odai.id : '';
    if (id !== movieId) {
      if (movie) movie.dispose();
      movie = null;
      movieId = id;
      if (odai) {
        import('./' + odai.movie.file).then(function (m) {
          if (movieId !== id) return;
          movie = m.create(dom.movie);
          if (!isSpinning && !dom.resultStatus.textContent) showMovie();   // 輪で決めた後なら、次に始める時に替える
        }).catch(function () { dom.movie.textContent = ''; });
      }
    }
    dom.movie.hidden = !movie;
    dom.wheel.hidden = !!movie;
    dom.selectCountGroup.hidden = !!odai;
    if (odai) dom.selectCount.value = 1;
    dom.startBtn.textContent = movie ? odai.movie.button : '回す';
  }

  function playMovie(results, order) {
    if (!settings.animation || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      settle(results, order);
      return;
    }
    setSpinning(true);
    showName('？', 'is-idle');
    movie.toss(order[0]).then(function () {
      wheel.turnTo(order[0]);
      lock(order[0]);
      setSpinning(false);
      finish(results);
    });
  }

  function renderCandidates() {
    if (candidates.length) showNotice();
    resetWheel();
    dom.candidateList.innerHTML = '';
    dom.candidateCount.textContent = candidates.length;

    if (settings.weightEnabled) {
      dom.candidateList.classList.add('weight-enabled');
    } else {
      dom.candidateList.classList.remove('weight-enabled');
    }

    if (candidates.length === 0) {
      var li = document.createElement('li');
      li.className = 'candidate-empty';
      li.textContent = '候補がありません。下の入力欄から追加してください。';
      dom.candidateList.appendChild(li);
      return;
    }

    candidates.forEach(function (c, i) {
      var li = document.createElement('li');
      li.className = 'candidate-item';
      li.setAttribute('data-index', i);

      var info = document.createElement('div');
      info.className = 'candidate-info';

      var nameSpan = document.createElement('span');
      nameSpan.className = 'candidate-name';
      nameSpan.textContent = c.name;
      info.appendChild(nameSpan);

      // 重み付けUI
      var weightSpan = document.createElement('span');
      weightSpan.className = 'candidate-weight';
      var wLabel = document.createElement('span');
      wLabel.textContent = '重み:';
      var wSelect = document.createElement('select');
      [1, 2, 3].forEach(function (w) {
        var opt = document.createElement('option');
        opt.value = w;
        opt.textContent = w;
        if (c.weight === w) opt.selected = true;
        wSelect.appendChild(opt);
      });
      wSelect.addEventListener('change', function () {
        updateWeight(i, this.value);
      });
      weightSpan.appendChild(wLabel);
      weightSpan.appendChild(wSelect);
      info.appendChild(weightSpan);

      li.appendChild(info);

      var delBtn = document.createElement('button');
      delBtn.className = 'candidate-delete';
      delBtn.textContent = '✕';
      delBtn.title = '削除';
      delBtn.addEventListener('click', function () { removeCandidate(i); });
      li.appendChild(delBtn);

      dom.candidateList.appendChild(li);
    });
  }

  // ===========================
  // 複数選択ランダムピック（重み付き対応）
  // ===========================

  function weightedRandomPickMultiple(count) {
    return Pick.pickMultiple(candidates, count, settings.weightEnabled, Math.random);
  }

  // ===========================
  // 回す
  // ===========================

  // 輪の上の 1 行。state: is-idle（回す前）・is-spinning（針の下の名前）・is-hit（当たり）
  function showName(name, state) {
    var n = Array.from(name).length;
    dom.wheelName.className = 'wheel-name ' + state + (n > 18 ? ' is-long' : n > 8 ? ' is-mid' : '');
    dom.wheelName.textContent = name;
  }

  // 候補一覧の、当たりの印
  function clearLocked() {
    dom.candidateList.querySelectorAll('.locked').forEach(function (li) { li.classList.remove('locked'); });
  }
  function lock(index) {
    var li = dom.candidateList.children[index];
    li.classList.add('locked');
    scrollListTo(li);
  }

  function spin() {
    showMovie();
    var results = weightedRandomPickMultiple(getSelectCount());
    var order = results.map(function (r) { return r.index; });
    dom.resultStatus.textContent = '';
    clearLocked();
    wheel.mark([], -1);
    if (settings.happyo) spinHappyo(results, order);
    else if (movie) playMovie(results, order);
    else spinWheel(results, order);
  }

  // 輪を回さずに、当たりの扇形を針の下に置いて出す
  function settle(results, order) {
    var last = order[order.length - 1];
    order.forEach(lock);
    wheel.turnTo(last);
    wheel.mark(order.slice(0, -1), last);
    if (movie) movie.rest(last);
    finish(results);
  }

  // ふつうの回し方
  function spinWheel(results, order) {
    if (!settings.animation || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      settle(results, order);
      return;
    }

    setSpinning(true);
    var round = 0;
    (function next() {
      var out = order.slice(0, round), hit = order[round];
      wheel.mark(out, -1);
      wheel.spin(hit, round ? NEXT_MS : SPIN_MS, round ? 2 : 5, function (i) {
        if (out.indexOf(i) < 0) showName(candidates[i].name, 'is-spinning');
      }, function () {
        wheel.mark(out, hit);
        lock(hit);
        round++;
        if (round === order.length) {
          setSpinning(false);
          finish(results);
          return;
        }
        showName(results[round - 1].candidate.name, 'is-hit');
        setTimeout(next, PAUSE_MS);
      });
    })();
  }

  // --- 演出つきで発表（happyo/）。部品は、入れて回した時にだけ読む。読めなければ、同じ当たりのまま、ふつうに回す ---
  var happyoParts = null, happyoAudio = null;

  function loadTag(tag, attrs) {
    return new Promise(function (resolve, reject) {
      var e = document.createElement(tag);
      e.onload = resolve;
      e.onerror = function () { e.remove(); reject(new Error('読めない')); };
      for (var k in attrs) e[k] = attrs[k];
      document.head.appendChild(e);
    });
  }

  function loadHappyo() {
    if (!happyoParts) {
      happyoParts = Promise.race([
        Promise.all([
          fetch('./happyo/roulette.json').then(function (r) { if (!r.ok) throw new Error('読めない'); return r.json(); }),
          loadTag('link', { rel: 'stylesheet', href: './happyo/happyo.css' }),
          loadTag('script', { src: './happyo/engine.js' }),
          loadTag('script', { src: './happyo/wordart.js' }),
          loadTag('script', { src: './happyo/roulette.js' }),
        ]),
        new Promise(function (resolve, reject) { setTimeout(function () { reject(new Error('遅い')); }, HAPPYO_LOAD_MS); }),
      ]).then(function (r) { return r[0]; });
      happyoParts.catch(function () { happyoParts = null; });   // 次に回す時に、もう一度読む
    }
    return happyoParts;
  }

  function spinHappyo(results, order) {
    setSpinning(true);
    var Audio = window.AudioContext || window.webkitAudioContext;
    if (!happyoAudio && Audio) happyoAudio = new Audio();   // 押した時に作らないと、鳴らせない端末が在る
    loadHappyo().then(function (script) {
      window.HappyoRoulette.run({
        script: script,
        candidates: candidates,
        weighted: settings.weightEnabled,
        names: candidates.map(function (c) { return c.name; }),
        sectors: window.RouletteWheel.sectors(candidates, settings.weightEnabled),
        winners: results.map(function (r) { return r.candidate.name; }),
        indexes: order,
        instant: !settings.animation,
        movie: movie ? movieOdai().movie.file : '',
        audio: happyoAudio,
        onResult: function () { settle(results, order); },
        onClose: function () { setSpinning(false); dom.startBtn.focus(); },
      });
    }).catch(function () {
      setSpinning(false);
      spinWheel(results, order);
    });
  }

  // 当たりを出す。読み上げは #result-status の 1 回だけ（見える行は aria-hidden）
  function finish(results) {
    var names = results.map(function (r) { return r.candidate.name; });
    if (names.length === 1) {
      showName(names[0], 'is-hit');
    } else {
      dom.wheelName.className = 'wheel-name is-hit is-list';
      dom.wheelName.textContent = '';
      names.forEach(function (name, i) {
        var span = document.createElement('span');
        span.textContent = (i + 1) + '. ' + name;
        dom.wheelName.appendChild(span);
      });
    }
    dom.resultStatus.textContent = '結果: ' + names.join('、');
    window.yzUsed?.();
    addHistoryEntry(results);
  }

  // 回転中は候補や設定を変更できないようにロックする
  // （途中で候補が増減すると結果とハイライトの位置がずれるため）
  var SPIN_LOCK_SELECTOR =
    '.input-section button, .input-section input, .input-section textarea, .input-section select,' +
    '.candidate-list button, .candidate-list select, #select-count, #weight-toggle, #happyo-toggle, #odai-chips button';

  function setSpinning(on) {
    isSpinning = on;
    dom.startBtn.setAttribute('aria-disabled', String(on));   // disabled にすると、キーボードの位置が外れる
    var controls = document.querySelectorAll(SPIN_LOCK_SELECTOR);
    for (var i = 0; i < controls.length; i++) {
      controls[i].disabled = on;
    }
  }

  // 候補一覧の枠内だけをスクロールして、当たりの候補を見える位置に出す
  // （scrollIntoView はページ全体まで動かしてしまうため使わない）
  function scrollListTo(item) {
    var list = dom.candidateList;
    var top = item.offsetTop;
    var bottom = top + item.offsetHeight;
    if (top < list.scrollTop) {
      list.scrollTop = top;
    } else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
  }

  // 選択数を取得
  function getSelectCount() {
    var val = parseInt(dom.selectCount.value, 10);
    if (isNaN(val) || val < 1) val = 1;
    return Math.min(val, MAX_SELECT, candidates.length);
  }

  // ===========================
  // 履歴
  // ===========================

  function addHistoryEntry(results) {
    if (!settings.historyEnabled) return;

    var names = results.map(function (r) { return r.candidate.name; }).join(', ');
    var entry = {
      name: names,
      count: results.length,
      time: new Date().toLocaleString('ja-JP'),
    };

    history.unshift(entry);
    if (history.length > MAX_HISTORY) {
      history = history.slice(0, MAX_HISTORY);
    }

    saveHistory();
    renderHistory();
  }

  function renderHistory() {
    dom.historyList.innerHTML = '';

    if (!settings.historyEnabled) {
      dom.historySection.style.display = 'none';
      return;
    }
    // 履歴が無いあいだは枠ごと出さない（空の旨の文を置かない。段 3 の 2）
    dom.historySection.style.display = history.length ? '' : 'none';
    if (history.length === 0) return;

    history.forEach(function (entry) {
      var li = document.createElement('li');
      li.className = 'history-item';

      var nameSpan = document.createElement('span');
      nameSpan.textContent = entry.name;
      li.appendChild(nameSpan);

      var timeSpan = document.createElement('span');
      timeSpan.className = 'history-time';
      timeSpan.textContent = entry.time;
      li.appendChild(timeSpan);

      dom.historyList.appendChild(li);
    });
  }

  // ===========================
  // 設定の反映
  // ===========================

  function applySettings() {
    dom.instantToggle.checked = !settings.animation;
    dom.weightToggle.checked = settings.weightEnabled;
    dom.historyToggle.checked = settings.historyEnabled;
    dom.happyoToggle.checked = settings.happyo;

    if (settings.historyEnabled) {
      dom.historySection.style.display = '';
    } else {
      dom.historySection.style.display = 'none';
    }
  }

  // ===========================
  // イベントリスナー
  // ===========================

  function setupEventListeners() {
    dom.instantToggle.addEventListener('change', function () {
      settings.animation = !this.checked;
      saveSettings();
    });

    dom.happyoToggle.addEventListener('change', function () {
      settings.happyo = this.checked;
      saveSettings();
    });

    dom.weightToggle.addEventListener('change', function () {
      settings.weightEnabled = this.checked;
      saveSettings();
      renderCandidates();
    });

    dom.historyToggle.addEventListener('change', function () {
      settings.historyEnabled = this.checked;
      saveSettings();
      renderHistory();
    });

    dom.addBtn.addEventListener('click', function () {
      var text = dom.candidateInput.value;
      if (!text.trim()) return;
      var names = parseText(text, dom.delimiter.value);
      if (names.length > 0) {
        addCandidatesFromNames(names);
        dom.candidateInput.value = '';
      }
    });

    dom.resetBtn.addEventListener('click', function () {
      if (confirm('候補をすべて削除しますか？ 元に戻せません。')) {
        candidates = [];
        saveCandidates();
        renderCandidates();
        updateSelectCountMax();
      }
    });

    dom.presetBtn.addEventListener('click', function () {
      setPresetCandidates();
      updateSelectCountMax();
    });

    dom.startBtn.addEventListener('click', function () {
      if (isSpinning) return;
      if (showNotice()) return;
      spin();
    });

    dom.clearHistoryBtn.addEventListener('click', function () {
      history = [];
      saveHistory();
      renderHistory();
    });

    // --- ファイルへの書き出し・読み込み（README「ツールを追加するとき」20。決定 D31） ---
    // 中身はこの端末の中で作り、どこにも送信しない。機種変更のときはファイルを移して読み込む
    dom.backupExportBtn.addEventListener('click', function () {
      var data = { candidates: candidates, settings: settings, history: history };
      try { var am = localStorage.getItem(AMIDA_KEY); if (am) data.amida = JSON.parse(am); } catch (err) { /* あみだくじの保存が無い・読めないときは入れない */ }
      var blob = new Blob([JSON.stringify(window.Backup.buildBackup(TOOL, data), null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = window.Backup.backupFileName(TOOL);
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      dom.backupMsg.textContent = 'ファイルに書き出しました。機種変更のときは、このファイルを新しい端末に移して「ファイルから読み込む」を押してください。';
    });

    dom.backupImportBtn.addEventListener('click', function () {
      if (isSpinning) return;
      dom.backupFile.click();
    });

    dom.backupFile.addEventListener('change', function (e) {
      var file = e.target.files[0];
      dom.backupFile.value = '';
      if (!file) return;
      if (file.size > 1024 * 1024) {
        dom.backupMsg.textContent = 'ファイルが大きすぎます。このツールで書き出したファイルを選んでください。';
        return;
      }
      var reader = new FileReader();
      reader.onload = function (event) {
        var r = window.Backup.parseBackup(event.target.result, TOOL, []);
        if (!r.ok) { dom.backupMsg.textContent = r.error; return; }
        var hasRoulette = Array.isArray(r.data.candidates), hasAmida = !!(r.data.amida && window.Amida);
        if (!hasRoulette && !hasAmida) { dom.backupMsg.textContent = 'ファイルの内容が不足しているため読み込めません。このツールの「ファイルに書き出す」で保存したファイルを選んでください。'; return; }
        // あみだくじのページで書き出したファイルに、ルーレットの候補が入っていないとき: あみだくじの入力だけを戻す
        if (!hasRoulette) {
          if (!confirm('ファイルにはあみだくじの入力だけが入っています。あみだくじの入力を置き換えます。よろしいですか？')) return;
          try { localStorage.setItem(AMIDA_KEY, JSON.stringify(window.Amida.normalizeState(r.data.amida))); } catch (err) { /* 保存できなくても続ける */ }
          dom.backupMsg.textContent = 'あみだくじの入力を読み込みました（ルーレットの候補はそのまま）。';
          return;
        }
        if (!confirm('ファイルの内容で、今の候補・設定・履歴を置き換えます。よろしいですか？')) return;
        candidates = window.Backup.normalizeCandidates(r.data.candidates);
        settings = window.Backup.normalizeSettings(r.data.settings, settings);
        history = window.Backup.normalizeHistory(r.data.history);
        saveCandidates();
        saveSettings();
        saveHistory();
        // あみだくじのページの入力も入っていれば、正規化してから戻す
        if (r.data.amida && window.Amida) {
          try { localStorage.setItem(AMIDA_KEY, JSON.stringify(window.Amida.normalizeState(r.data.amida))); } catch (err) { /* 保存できなくても続ける */ }
        }
        applySettings();
        renderCandidates();
        renderHistory();
        updateSelectCountMax();
        dom.backupMsg.textContent = 'ファイルから読み込みました（候補 ' + candidates.length + '件）。';
      };
      reader.onerror = function () { dom.backupMsg.textContent = 'ファイルを読み取れませんでした。'; };
      reader.readAsText(file);
    });

    // Space / Enter で回す（入力欄やボタン操作中は本来の動作を優先）
    document.addEventListener('keydown', function (e) {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.closest('input, textarea, select, button, a, summary')) return;
      e.preventDefault();
      dom.startBtn.click();
    });

    dom.candidateInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && dom.delimiter.value !== 'newline' && !e.shiftKey) {
        e.preventDefault();
        dom.addBtn.click();
      }
    });
  }

  // ===========================
  // 初期化
  // ===========================

  function init() {
    loadSettings();
    applySettings();
    makeOdaiChips();

    var hasData = loadCandidates();
    if (!hasData) {
      setPresetCandidates();
    }

    loadHistory();

    renderCandidates();
    renderHistory();
    updateSelectCountMax();

    setupEventListeners();

    // お題の一覧（odai/）の「ルーレットで回す」から来たとき: #odai=<id>
    var m = /^#odai=([a-z-]+)$/.exec(location.hash);
    if (m) {
      loadOdai(m[1], hasData);
      try { window.history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* 残っても害はない */ }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
