/* 旅行英语交互。构建时内联进 index.html；不依赖构建工具。
 * 页面状态集中在 state，音频状态集中在 playback。
 * window.__travel.getState() 提供只读快照，便于自动化检查。 */
(function () {
  'use strict';

  var D = window.TRAVEL_DATA;
  if (!D || !D.scenarios || !D.scenarios.length) {
    document.getElementById('view').innerHTML =
      '<p class="empty">数据加载失败：浏览器可能缓存了旧页面，请强制刷新（Ctrl+F5）</p>';
    return;
  }
  var view = document.getElementById('view');
  var live = document.getElementById('live');
  var groupRow = document.getElementById('groups');
  var scenarioRow = document.getElementById('scenarios');
  var voiceBtns = document.querySelectorAll('[data-voice]');
  var KEY_STATE = 'tv-state-v1';
  var KEY_VOICE = 'tv-voice';
  var KINDS = ['dialogue', 'phrases', 'vocabulary'];
  var KIND_ZH = { dialogue: '情景对话', phrases: '实用短语', vocabulary: '核心词汇' };

  var state = {
    group: 'all', scenario: 'all',
    voice: 'f'
  };

  function restore() {
    try {
      var saved = JSON.parse(sessionStorage.getItem(KEY_STATE) || 'null');
      if (saved) {
        if (saved.group === 'all' || D.groups.some(function (g) { return g.id === saved.group; }))
          state.group = saved.group;
        if (saved.scenario === 'all' || D.scenarios.some(function (s) { return s.id === saved.scenario; }))
          state.scenario = saved.scenario;
      }
    } catch (e) {}
    try {
      var v = localStorage.getItem(KEY_VOICE);
      if (v === 'f' || v === 'm') state.voice = v;
    } catch (e2) {}
  }

  function persist() {
    try {
      sessionStorage.setItem(KEY_STATE, JSON.stringify({
        group: state.group, scenario: state.scenario
      }));
    } catch (e) {}
  }

  restore();

  function esc(s) {
    var d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML;
  }

  function scenarioById(id) {
    for (var i = 0; i < D.scenarios.length; i++)
      if (D.scenarios[i].id === id) return D.scenarios[i];
    return null;
  }

  /* 条目索引：D.items 里同一 (sid, kind) 按出现顺序对应内容里的
   * 数组下标——build.py 按同样顺序写入，所以这里按序计数即可。 */
  function itemIndexOf(sid, kind, n) {
    var count = -1;
    for (var i = 0; i < D.items.length; i++) {
      var it = D.items[i];
      if (it.sid === sid && it.kind === kind) {
        count++;
        if (count === n) return i;
      }
    }
    return -1;
  }

  // ---------------------------------------------------------------- audio

  var audio = new Audio();
  audio.preload = 'auto';
  window.__tvAudio = audio;
  window.__mediaErrors = window.__mediaErrors || [];

  var playback = {
    status: 'idle', token: 0, el: null, span: null, rel: null,
    playFrom: 0, stopAt: 0,
    loop: false, loopItems: [], loopIndex: 0,
    raf: 0, stopTimer: 0, loadTimer: 0, seekTimer: 0
  };
  var srcCache = {};
  var blobOrder = [];

  function spriteUrl(item, voice) {
    var row = D.spr[item.sp];
    return row && row[voice] ? 'audio/' + row[voice] : '';
  }

  function spanOf(item) {
    return state.voice === 'f' ? item.au[0] : item.au[1];
  }

  function trimBlobCache() {
    while (blobOrder.length > 12) {
      var idx = -1;
      for (var i = 0; i < blobOrder.length; i++)
        if (blobOrder[i][1] !== audio.src) { idx = i; break; }
      if (idx < 0) break;
      var old = blobOrder.splice(idx, 1)[0];
      try { URL.revokeObjectURL(old[1]); } catch (e) {}
      if (srcCache[old[0]] === old[2]) delete srcCache[old[0]];
    }
  }

  function srcFor(url) {
    if (srcCache[url]) return srcCache[url];
    var can = location.protocol !== 'file:' && window.fetch && window.URL && URL.createObjectURL;
    if (!can) { srcCache[url] = Promise.resolve(url); return srcCache[url]; }
    var p = fetch(url).then(function (r) {
      if (!r.ok) throw 0;
      return r.blob();
    }).then(function (b) {
      var src = URL.createObjectURL(b);
      blobOrder.push([url, src, p]);
      trimBlobCache();
      return src;
    }).catch(function (e) {
      delete srcCache[url];
      throw e;
    });
    srcCache[url] = p;
    return p;
  }

  function clearEffects() {
    if (playback.raf) cancelAnimationFrame(playback.raf);
    if (playback.stopTimer) clearTimeout(playback.stopTimer);
    if (playback.loadTimer) clearTimeout(playback.loadTimer);
    if (playback.seekTimer) clearTimeout(playback.seekTimer);
    playback.raf = 0;
    playback.stopTimer = 0;
    playback.loadTimer = 0;
    playback.seekTimer = 0;
  }

  function stopLoopUi() {
    playback.loop = false;
    playback.loopItems = [];
    playback.loopIndex = 0;
    var btn = view.querySelector('[data-loop]');
    if (btn) { btn.classList.remove('on'); btn.textContent = '循环朗读'; }
  }

  function resetPlayback(stopLoop) {
    ++playback.token;
    clearEffects();
    try { audio.pause(); } catch (e) {}
    if (playback.el) playback.el.classList.remove('on', 'err');
    playback.status = 'idle';
    playback.el = null;
    playback.span = null;
    playback.rel = null;
    playback.playFrom = 0;
    playback.stopAt = 0;
    if (stopLoop !== false) stopLoopUi();
    renderDebug();
  }

  function failPlayback(token) {
    if (token !== playback.token) return;
    ++playback.token;
    clearEffects();
    try { audio.pause(); } catch (e) {}
    playback.status = 'error';
    if (playback.el) playback.el.classList.add('err');
    live.textContent = '音频播放失败，点播放按钮重试';
    window.__mediaErrors.push('playback error');
    renderDebug();
  }

  function tick(token) {
    if (token !== playback.token || playback.status !== 'playing') return;
    if (playback.stopAt && audio.currentTime >= playback.stopAt - 0.008) {
      finishPlayback(token);
      return;
    }
    playback.raf = requestAnimationFrame(function () { tick(token); });
  }

  function armStop(token, from, to) {
    if (token !== playback.token || playback.status !== 'playing') return;
    if (playback.stopTimer) clearTimeout(playback.stopTimer);
    var ms = Math.max(0, (to - Math.max(from, audio.currentTime)) * 1000) - 20;
    playback.stopTimer = setTimeout(function () {
      if (token !== playback.token || playback.status !== 'playing') return;
      if (audio.currentTime >= to - 0.05) finishPlayback(token);
      else armStop(token, audio.currentTime, to);
    }, Math.max(0, ms));
  }

  function finishPlayback(token) {
    if (token !== playback.token) return;
    if (playback.loop) {
      var next = playback.loopIndex + 1;
      if (next >= playback.loopItems.length) next = 0;
      var el = playback.loopItems[next];
      playback.loopIndex = next;
      if (el) { startPlay(el); return; }
    }
    ++playback.token;
    clearEffects();
    try { audio.pause(); } catch (e) {}
    playback.status = 'idle';
    if (playback.el) playback.el.classList.remove('on');
    playback.el = null;
    playback.span = null;
    playback.rel = null;
    playback.playFrom = 0;
    playback.stopAt = 0;
    live.textContent = '';
    renderDebug();
  }

  function seekPlayback(token) {
    var done = false;
    var finishSeek = function () {
      if (done) return;
      done = true;
      if (playback.seekTimer) { clearTimeout(playback.seekTimer); playback.seekTimer = 0; }
      beginPlayback(token);
    };
    var from = Math.max(0, playback.playFrom - 0.12);
    if (Math.abs(audio.currentTime - from) < 0.02) { finishSeek(); return; }
    playback.seekTimer = setTimeout(finishSeek, 600);
    try { audio.currentTime = from; } catch (e) { finishSeek(); }
  }

  function waitMetadata(token) {
    playback.metadataHandler = function () {
      if (token !== playback.token || playback.status !== 'loading') return;
      seekPlayback(token);
    };
    audio.addEventListener('loadedmetadata', playback.metadataHandler, { once: true });
    playback.loadTimer = setTimeout(function () {
      if (token === playback.token && playback.status === 'loading') failPlayback(token);
    }, 5000);
  }

  function beginPlayback(token) {
    if (token !== playback.token || playback.status !== 'loading') return;
    clearEffects();
    playback.status = 'playing';
    audio.playbackRate = 1;
    var p = audio.play();
    if (p && p.catch) p.catch(function () {
      if (token === playback.token) failPlayback(token);
    });
    playback.raf = requestAnimationFrame(function () { tick(token); });
    armStop(token, playback.playFrom, playback.stopAt);
    live.textContent = '';
  }

  function startPlay(el) {
    if (!el) return;
    var item = D.items[+el.getAttribute('data-i')];
    if (!item) return;
    resetPlayback(false);
    var token = ++playback.token;
    var rel = spriteUrl(item, state.voice);
    var span = spanOf(item);
    if (!rel || !span) return;
    playback.status = 'loading';
    playback.el = el;
    playback.span = span;
    playback.rel = rel;
    playback.stopAt = span[1];
    playback.playFrom = span[0];
    el.classList.add('on');
    live.textContent = '正在加载音频';
    srcFor(rel).then(function (src) {
      if (token !== playback.token || playback.status !== 'loading') return;
      var abs = new URL(src, location.href).href;
      var changed = audio.src !== abs;
      if (changed) audio.src = src;
      if (!changed && audio.readyState > 0) {
        seekPlayback(token);
      } else if (changed) {
        waitMetadata(token);
        audio.load();
      }
    }).catch(function () {
      if (token === playback.token) failPlayback(token);
    });
  }

  function playItem(el) {
    var item = D.items[+el.getAttribute('data-i')];
    if (!item) return;
    if (!spriteUrl(item, state.voice)) return;
    if (playback.el === el) {
      if (playback.status === 'loading') {
        resetPlayback(false);
        live.textContent = '已取消加载';
        return;
      }
      if (playback.status === 'playing') {
        try { audio.pause(); } catch (e) {}
        playback.status = 'paused';
        el.classList.remove('on');
        live.textContent = '已暂停';
        renderDebug();
        return;
      }
      if (playback.status === 'paused') {
        playback.status = 'playing';
        el.classList.add('on');
        var p = audio.play();
        if (p && p.catch) p.catch(function () { failPlayback(playback.token); });
        playback.raf = requestAnimationFrame(function () { tick(playback.token); });
        armStop(playback.token, audio.currentTime, playback.stopAt);
        live.textContent = '';
        renderDebug();
        return;
      }
    }
    startPlay(el);
  }

  function toggleLoop() {
    var btn = view.querySelector('[data-loop]');
    if (!btn) return;
    if (!playback.loop) {
      var els = Array.prototype.slice.call(
        view.querySelectorAll('.dialogue .item .playbtn'));
      if (!els.length) return;
      playback.loop = true;
      playback.loopItems = els;
      var current = els.indexOf(playback.el);
      playback.loopIndex = current >= 0 ? current : 0;
      btn.classList.add('on');
      btn.textContent = '停止循环';
      if (playback.status !== 'playing') startPlay(els[playback.loopIndex]);
    } else {
      resetPlayback(true);
    }
    renderDebug();
  }

  audio.addEventListener('error', function () {
    if (playback.status === 'loading' || playback.status === 'playing' ||
        playback.status === 'paused') failPlayback(playback.token);
  });
  audio.addEventListener('ended', function () {
    if (playback.status === 'playing') finishPlayback(playback.token);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && playback.status === 'playing') resetPlayback(true);
  });

  // ---------------------------------------------------------------- render

  function playIcon() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  }

  function row(itemText, zh, i, opts) {
    opts = opts || {};
    return '<div class="item">' +
      '<button class="playbtn" type="button" data-i="' + i + '" ' +
      'aria-label="播放：' + esc(itemText) + '">' + playIcon() + '</button>' +
      '<span class="en">' + esc(itemText) + '</span>' +
      (zh ? '<span class="zh">' + esc(zh) + '</span>' : '') + '</div>';
  }

  function block(title, rowsHtml) {
    if (!rowsHtml) return '';
    return '<section class="block"><h3>' + esc(title) + '</h3>' + rowsHtml + '</section>';
  }

  function itemsOf(sid, kind) {
    return D.items.filter(function (it) {
      return it.sid === sid && it.kind === kind;
    });
  }

  function rowsOf(kind, list) {
    if (!list || !list.length) return '';
    return list.map(function (it, n) {
      var i = itemIndexOf(state.scenario, kind, n);
      return row(it.en || it.text, it.zh, i);
    }).join('');
  }

  function renderScenario(s) {
    var html = '<div class="scenario-head"><h2>' + esc(s.zh) + '</h2>' +
      '<span class="en">' + esc(s.en) + '</span></div>';

    var dialogue = itemsOf(s.id, 'dialogue');
    if (dialogue.length) {
      html += '<section class="block"><h3>' + esc(KIND_ZH.dialogue) + '</h3>' +
        '<ul class="dialogue">' +
        dialogue.map(function (line, n) {
          var i = itemIndexOf(s.id, 'dialogue', n);
          var who = line.who === 'You' ? 'you' : '';
          return '<li class="item"><span class="who ' + who + '">' +
            esc(line.who) + '</span>' +
            '<button class="playbtn" type="button" data-i="' + i + '" ' +
            'aria-label="播放：' + esc(line.en) + '">' + playIcon() + '</button>' +
            '<span class="en">' + esc(line.en) + '</span>' +
            '<span class="zh">' + esc(line.zh) + '</span></li>';
        }).join('') + '</ul>' +
        '<div class="loopbar"><button type="button" data-loop>循环朗读</button>' +
        '<span class="hint">按顺序循环整段对话</span></div></section>';
    }

    var phrases = itemsOf(s.id, 'phrases');
    if (phrases.length) {
      html += block(KIND_ZH.phrases,
        phrases.map(function (it, n) {
          var i = itemIndexOf(s.id, 'phrases', n);
          return row(it.en || it.text, it.zh, i);
        }).join(''));
    }

    var vocabulary = itemsOf(s.id, 'vocabulary');
    if (vocabulary.length) {
      html += block(KIND_ZH.vocabulary,
        vocabulary.map(function (it, n) {
          var i = itemIndexOf(s.id, 'vocabulary', n);
          return row(it.en || it.text, it.zh, i);
        }).join(''));
    }
    return html;
  }

  function renderChips() {
    groupRow.innerHTML = '<button type="button" data-group="all"' +
      (state.group === 'all' ? ' aria-pressed="true"' : ' aria-pressed="false"') +
      '>全部分组</button>' +
      D.groups.map(function (g) {
        return '<button type="button" data-group="' + esc(g.id) + '"' +
          (state.group === g.id ? ' aria-pressed="true"' : ' aria-pressed="false"') +
          '>' + esc(g.zh) + '</button>';
      }).join('');
    var list = D.scenarios.filter(function (s) {
      return state.group === 'all' || s.group === state.group;
    });
    scenarioRow.innerHTML = list.map(function (s) {
      return '<button type="button" data-scenario="' + esc(s.id) + '"' +
        (state.scenario === s.id ? ' aria-pressed="true"' : ' aria-pressed="false"') +
        '>' + esc(s.zh) + ' ' + esc(s.en) + '</button>';
    }).join('');
  }

  function renderDebug() {
    document.documentElement.setAttribute('data-travel-scenario', state.scenario);
    document.documentElement.setAttribute('data-travel-audio', playback.status);
    document.documentElement.setAttribute('data-travel-voice', state.voice);
    document.documentElement.setAttribute('data-travel-loop',
      playback.loop ? 'on' : 'off');
  }

  function render() {
    var s = scenarioById(state.scenario);
    if (!s) {
      view.innerHTML = '<p class="empty">选择一个场景开始</p>';
      renderChips();
      renderDebug();
      return;
    }
    view.innerHTML = renderScenario(s);
    renderChips();
    renderDebug();
  }

  function publicState() {
    return {
      group: state.group, scenario: state.scenario, voice: state.voice,
      audio: {
        status: playback.status, loop: !!playback.loop,
        loopIndex: playback.loopIndex, items: playback.loopItems.length
      }
    };
  }
  var debugApi = { getState: publicState };
  if (Object.freeze) Object.freeze(debugApi);
  window.__travel = debugApi;

  // ---------------------------------------------------------------- wire

  function paintVoice() {
    for (var i = 0; i < voiceBtns.length; i++)
      voiceBtns[i].setAttribute('aria-pressed',
        voiceBtns[i].getAttribute('data-voice') === state.voice ? 'true' : 'false');
  }

  groupRow.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    state.group = b.getAttribute('data-group');
    state.scenario = 'all';
    resetPlayback(false);
    render();
    persist();
  });

  scenarioRow.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    state.scenario = b.getAttribute('data-scenario');
    resetPlayback(false);
    render();
    persist();
  });

  view.addEventListener('click', function (e) {
    var loop = e.target.closest('[data-loop]');
    if (loop) { toggleLoop(); return; }
    var play = e.target.closest('.playbtn');
    if (play) { playItem(play); return; }
  });

  for (var v = 0; v < voiceBtns.length; v++) {
    voiceBtns[v].addEventListener('click', function (e) {
      resetPlayback(false);
      state.voice = e.currentTarget.getAttribute('data-voice');
      try { localStorage.setItem(KEY_VOICE, state.voice); } catch (err) {}
      paintVoice();
      renderDebug();
    });
  }

  render();
  paintVoice();
})();
