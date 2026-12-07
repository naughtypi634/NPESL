/*
 * Visual Vocabulary 共用行为：听音找图（主题页）、场景视图（场景页）、动作卡（动作页）。
 *
 * 状态所有权（同一时刻只有一个写入者）：
 * - 音色：模块级 voice，由 setVoice() 写入并保存到 localStorage。
 * - 播放：模块级 playback，由 playOnce() / stopPlayback() 管理；选中态不属于播放态。
 * - 答题：initQuiz 的 phase（off / playing / finished），由 paintPhase() 统一呈现。
 * - 场景选中：initScene 的 current，选中常亮白点；悬停只加临时高亮。
 * - 画风：initStyles 的 style；当前内容没有画风按钮，状态机保持休眠。
 *
 * 主题页自己的“点卡片出声”逻辑仍然写在各自页面里，这里只在进入听音找图
 * 时接管点击，离开后原样还回去。
 */

(function () {
  'use strict';

  var VOICE_KEY = 'vv-voice';
  var STYLE_KEY = 'vv-style';

  var voice = null;
  var playback = null;
  var voiceListeners = [];

  function storedStyle() {
    try {
      var v = localStorage.getItem(STYLE_KEY);
      if (v) return v;
    } catch (e) {}
    return null;
  }

  function storedVoice() {
    try {
      var v = localStorage.getItem(VOICE_KEY);
      if (v === 'h2' || v === 'c') return v;
    } catch (e) {}
    return null;
  }

  function domVoice() {
    var btn = document.querySelector('[data-voice][aria-pressed="true"]');
    if (btn && (btn.dataset.voice === 'h2' || btn.dataset.voice === 'c')) {
      return btn.dataset.voice;
    }
    return 'h2';
  }

  function getVoice() {
    return voice || 'h2';
  }

  function paintVoice() {
    document.querySelectorAll('[data-voice]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.voice === getVoice() ? 'true' : 'false');
    });
  }

  /* 不新增页面元素到生成物里：需要播报时由脚本建一个只给读屏器用的节点。 */
  function announce(text) {
    if (!text) return;
    var node = document.querySelector('[data-vv-announce]');
    if (!node) {
      node = document.createElement('span');
      node.setAttribute('data-vv-announce', '');
      node.setAttribute('role', 'status');
      node.setAttribute('aria-live', 'polite');
      node.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
      document.body.appendChild(node);
    }
    node.textContent = '';
    window.setTimeout(function () { node.textContent = text; }, 20);
  }

  function clearPlaying() {
    document.querySelectorAll('.card.playing').forEach(function (c) {
      c.classList.remove('playing');
    });
  }

  function stopPlayback() {
    var a = playback;
    playback = null;
    clearPlaying();
    if (a) {
      try { a.pause(); } catch (e) {}
    }
  }

  /* 所有发音走这一条通道：上一条先停，结束时只清“正在播放”，不碰选中态。 */
  function playOnce(url, owner) {
    stopPlayback();
    if (owner) owner.classList.add('playing');
    if (!url) return;
    var a = new Audio(url);
    playback = a;

    function release() {
      if (playback !== a) return;
      playback = null;
      clearPlaying();
    }
    a.addEventListener('ended', release);
    a.addEventListener('error', release);
    a.addEventListener('pause', release);
    a.play().catch(function () {});
  }

  /* 切换音色只停当前发音、重涂按钮、通知场景重建预热音轨；
     不会结束正在进行的答题，也不会清掉已选中的词或卡片。 */
  function setVoice(v) {
    if ((v !== 'h2' && v !== 'c') || v === voice) return;
    voice = v;
    stopPlayback();
    try { localStorage.setItem(VOICE_KEY, v); } catch (e) {}
    paintVoice();
    voiceListeners.forEach(function (fn) { fn(); });
    announce('音色已切换为' + (v === 'h2' ? '女声' : '男声'));
  }

  /* 画风：同一场景可能有 1–3 种画法，共用一套热点坐标。
     切换时换大图、换每件物件的轮廓遮罩、换主题页缩略图。 */
  function initStyles() {
    var btns = [].slice.call(document.querySelectorAll('[data-vv-style]'));
    if (!btns.length) return;
    var available = btns.map(function (b) { return b.dataset.vvStyle; });
    var stored = storedStyle();
    var style = available.indexOf(stored) >= 0 ? stored : available[0];

    function paint(s) {
      btns.forEach(function (b) {
        b.setAttribute('aria-pressed', b.dataset.vvStyle === s ? 'true' : 'false');
      });
    }

    function replace(chip, name, value) {
      if (value) chip.setAttribute(name, value);
    }

    function apply(s) {
      style = s;
      document.querySelectorAll('[data-src-' + s + ']').forEach(function (img) {
        var url = img.getAttribute('data-src-' + s);
        if (url && img.getAttribute('src') !== url) img.setAttribute('src', url);
      });
      document.querySelectorAll('[data-mask-' + s + ']').forEach(function (chip) {
        replace(chip, 'data-mask', chip.getAttribute('data-mask-' + s));
      });
      document.querySelectorAll('[data-box-' + s + ']').forEach(function (chip) {
        replace(chip, 'data-box', chip.getAttribute('data-box-' + s));
      });
      document.querySelectorAll('[data-xy-' + s + ']').forEach(function (chip) {
        var raw = chip.getAttribute('data-xy-' + s);
        if (!raw) return;
        var xy = raw.split(',');
        if (xy.length !== 2 || !isFinite(parseFloat(xy[0])) || !isFinite(parseFloat(xy[1]))) return;
        chip.setAttribute('data-x', xy[0]);
        chip.setAttribute('data-y', xy[1]);
      });
      document.querySelectorAll('[data-pos-' + s + ']').forEach(function (dot) {
        var raw = dot.getAttribute('data-pos-' + s);
        if (!raw) return;
        var xy = raw.split(',');
        if (xy.length !== 2 || !isFinite(parseFloat(xy[0])) || !isFinite(parseFloat(xy[1]))) return;
        dot.style.left = xy[0] + '%';
        dot.style.top = xy[1] + '%';
      });
      paint(s);
      try { localStorage.setItem(STYLE_KEY, s); } catch (e) {}
      document.dispatchEvent(new CustomEvent('vv-style', { detail: s }));
    }

    btns.forEach(function (b) {
      b.addEventListener('click', function () { apply(b.dataset.vvStyle); });
    });
    apply(style);
  }

  /* 音频在音频站：主题页 -> /audio/visual-vocabulary/<theme>/，
     借用别的词库（data-audio-root="../supermarket/audio"）时换成对应主题目录。
     直接打开本地文件（file://）仍用同目录 audio/，方便离线核对。 */
  var AUDIO_HOST = 'https://npesl-audio.pages.dev/audio/visual-vocabulary/';

  function themeAudioBase() {
    if (location.protocol === 'file:') return 'audio/';
    var m = location.pathname.match(/\/visual-vocabulary\/([^/]+)\//);
    return AUDIO_HOST + (m ? m[1] + '/' : '');
  }

  function audioUrl(card, voiceKey) {
    var root = card.getAttribute('data-audio-root');
    if (root) {
      if (location.protocol === 'file:') {
        return root + '/' + voiceKey + '/' + card.getAttribute('data-vv-word') + '.mp3';
      }
      var theme = root.replace(/^\.\.\//, '').replace(/\/?audio\/?$/, '');
      var base = theme && theme !== '.' ? AUDIO_HOST + theme + '/' : themeAudioBase();
      return base + voiceKey + '/' + card.getAttribute('data-vv-word') + '.mp3';
    }
    var slug = card.getAttribute('data-audio-' + voiceKey);
    if (slug) return themeAudioBase() + voiceKey + '/' + slug + '.mp3';
    slug = card.getAttribute('data-audio');
    if (slug) return themeAudioBase() + slug + '.mp3';
    return null;
  }

  /* ---- 听音找图 ------------------------------------------------------ */

  function initQuiz(btn) {
    var QUIZ_LEN = 10;
    var status = document.querySelector('[data-vv-status]');
    var label = btn.querySelector('.vv-label');
    var cards = [].slice.call(document.querySelectorAll('.card'));
    var queue = [];
    var index = 0;
    var target = null;
    /* phase: off 未开始 / playing 进行中 / finished 已完成。
       按钮文字、按下状态、进度和 body 标记只由 paintPhase() 写。 */
    var phase = 'off';
    var locked = false;
    var round = 0;
    var timers = [];
    var correct = 0;

    function paintPhase() {
      btn.setAttribute('aria-pressed', phase === 'playing' ? 'true' : 'false');
      document.body.classList.toggle('vv-quizzing', phase === 'playing');
      if (label) {
        label.textContent = phase === 'playing' ? '结束' : phase === 'finished' ? '再来一局' : '听音找图';
      }
      if (status) {
        status.hidden = phase === 'off';
        if (phase === 'off') {
          status.textContent = '';
        } else {
          var shown = phase === 'finished' ? queue.length : Math.min(index + 1, queue.length);
          status.textContent = shown + ' / ' + queue.length;
        }
      }
    }

    function clearTimers() {
      timers.forEach(function (t) { window.clearTimeout(t); });
      timers = [];
    }

    /* 每个延时动作绑一轮的编号；回合结束或换轮后自动作废。 */
    function after(ms, id, fn) {
      var t = window.setTimeout(function () {
        if (id === round && phase === 'playing') fn();
      }, ms);
      timers.push(t);
    }

    function ask() {
      var id = round;
      var t = queue[index];
      target = t;
      locked = false;
      paintPhase();
      after(320, id, function () {
        var url = audioUrl(t, getVoice());
        if (url) playOnce(url, null);
      });
    }

    function answer(card) {
      if (phase !== 'playing' || locked) return;
      var id = round;
      var t = target;
      locked = true;
      if (card === t) {
        correct += 1;
        card.classList.add('vv-ok');
        after(620, id, function () {
          card.classList.remove('vv-ok');
          index += 1;
          if (index >= queue.length) finish(); else ask();
        });
        return;
      }
      card.classList.add('vv-bad');
      after(420, id, function () {
        card.classList.remove('vv-bad');
        locked = false;
        var url = audioUrl(t, getVoice());
        if (url) playOnce(url, null);
      });
    }

    function clearFeedback() {
      cards.forEach(function (c) { c.classList.remove('vv-ok', 'vv-bad'); });
    }

    function stop() {
      round += 1;
      clearTimers();
      stopPlayback();
      clearFeedback();
      target = null;
      locked = false;
      phase = 'off';
      paintPhase();
    }

    function finish() {
      round += 1;
      clearTimers();
      stopPlayback();
      clearFeedback();
      target = null;
      locked = false;
      phase = 'finished';
      paintPhase();
      announce('听音找图完成，答对 ' + correct + ' / ' + queue.length);
    }

    function start() {
      stop();
      var pool = cards.filter(function (card) {
        return audioUrl(card, getVoice()) !== null;
      });
      for (var i = pool.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
      }
      queue = pool.slice(0, QUIZ_LEN);
      if (!queue.length) return;
      index = 0;
      correct = 0;
      phase = 'playing';
      round += 1;
      paintPhase();
      ask();
    }

    btn.addEventListener('click', function () {
      if (phase === 'playing') stop(); else start();
    });

    /* 捕获阶段接管，主题页自己的“点卡片出声”不会跟着一起触发。 */
    document.addEventListener('click', function (e) {
      if (phase !== 'playing') return;
      var card = e.target.closest && e.target.closest('.card');
      if (!card) return;
      e.preventDefault();
      e.stopPropagation();
      answer(card);
    }, true);

    document.addEventListener('keydown', function (e) {
      if (phase !== 'playing') return;
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      var card = e.target.closest && e.target.closest('.card');
      if (!card) return;
      e.preventDefault();
      e.stopPropagation();
      answer(card);
    }, true);
  }

  /* ---- 场景视图 ------------------------------------------------------ */

  /* 场景页：每个词在图上有一个人工标好的中心点（data-x / data-y，百分比）。
     点图任意位置时取最近的点，距离太远就当没点中，墙面、窗子这些空白处不会乱出词。 */
  function initScene(root) {
    var stage = root.querySelector('.vv-stage');
    var dots = [].slice.call(root.querySelectorAll('.vv-dot'));
    var en = document.querySelector('[data-vv-en]');
    var zh = document.querySelector('[data-vv-zh]');
    var hint = document.querySelector('[data-vv-hint]');
    var replay = document.querySelector('[data-vv-replay]');
    var chips = [].slice.call(document.querySelectorAll('.vv-words [data-vv-word]'));
    var current = null;
    var REACH = 14; /* 命中半径，按画面宽度的百分比算 */

    function point(chip) {
      return { x: parseFloat(chip.dataset.x), y: parseFloat(chip.dataset.y) };
    }

    /* 每个物件在页面上带一个范围框（data-box，百分比四边）。
       点进框里就算点中这件；框套框时取面积最小的那件，
       所以台面上的碗优先于台面本身。 */
    function boxOf(chip) {
      var raw = chip.getAttribute('data-box');
      if (!raw) return null;
      var v = raw.split(',').map(parseFloat);
      if (v.length !== 4 || !isFinite(v[0]) || !isFinite(v[1])
          || !isFinite(v[2]) || !isFinite(v[3])) return null;
      if (v[0] >= v[2] || v[1] >= v[3]) return null;
      return v;
    }

    /* 选中是持久态（.on），悬停是临时态（.vv-dot--hover），互不清除。 */
    function light(chip) {
      var word = chip && chip.dataset.vvWord;
      dots.forEach(function (d) {
        d.classList.toggle('on', !!word && d.dataset.vvDot === word);
      });
    }

    function hover(chip) {
      var word = chip && chip.dataset.vvWord;
      dots.forEach(function (d) {
        d.classList.toggle('vv-dot--hover', !!word && d.dataset.vvDot === word);
      });
    }

    /* 音频：空闲时把本页所有词先取回来，点的时候不再等网络。 */
    function warmAudio() {
      chips.forEach(function (c) {
        var url = audioUrl(c, getVoice());
        if (!url) return;
        var a = new Audio();
        a.preload = 'auto';
        a.src = url;
      });
    }
    function scheduleWarm() {
      if ('requestIdleCallback' in window) {
        requestIdleCallback(warmAudio, { timeout: 2500 });
      } else {
        window.setTimeout(warmAudio, 1200);
      }
    }
    scheduleWarm();
    voiceListeners.push(scheduleWarm);

    function select(chip) {
      current = chip;
      chips.forEach(function (c) {
        c.setAttribute('aria-pressed', c === chip ? 'true' : 'false');
      });
      light(chip);
      var wordEn = chip.dataset.en || chip.textContent;
      var wordZh = chip.dataset.zh || '';
      if (en) { en.textContent = wordEn; en.hidden = false; }
      if (zh) { zh.textContent = wordZh; zh.hidden = false; }
      if (hint) hint.hidden = true;
      if (replay) replay.hidden = false;
      announce(wordEn + (wordZh ? '，' + wordZh : ''));
      playOnce(audioUrl(chip, getVoice()), null);
    }

    chips.forEach(function (chip) {
      chip.addEventListener('click', function () { select(chip); });
    });

    /* 取点中的物件：先看落在哪个范围框里（取最小的），
       都不在框里再退回「最近点 + 14%」；空白处不响应。 */
    function pick(e) {
      var r = stage.getBoundingClientRect();
      if (!r.width) return null;
      var px = (e.clientX - r.left) / r.width * 100;
      var py = (e.clientY - r.top) / r.height * 100;

      var inBox = null;
      var inBoxArea = Infinity;
      chips.forEach(function (chip) {
        var b = boxOf(chip);
        if (!b) return;
        if (px < b[0] || px > b[2] || py < b[1] || py > b[3]) return;
        var area = (b[2] - b[0]) * (b[3] - b[1]);
        if (area < inBoxArea) { inBoxArea = area; inBox = chip; }
      });
      if (inBox) return inBox;

      var aspect = r.height / r.width;
      var best = null;
      var bestD = Infinity;
      chips.forEach(function (chip) {
        var p = point(chip);
        if (!isFinite(p.x) || !isFinite(p.y)) return;
        var dx = p.x - px;
        var dy = (p.y - py) * aspect;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < bestD) { bestD = d; best = chip; }
      });
      return best && bestD <= REACH ? best : null;
    }

    if (stage) {
      stage.addEventListener('click', function (e) {
        var hit = pick(e);
        if (hit) select(hit);
      });

      /* 有鼠标的设备才做悬停预览：靠近哪件，哪件就亮。 */
      if (window.matchMedia && window.matchMedia('(hover: hover)').matches) {
        stage.addEventListener('pointermove', function (e) {
          hover(pick(e));
        });
        stage.addEventListener('pointerleave', function () {
          hover(null);
        });
      }
    }

    if (replay) {
      replay.addEventListener('click', function () {
        if (current) playOnce(audioUrl(current, getVoice()), null);
      });
    }
  }

  /* 主题页的词卡：点一下出声，同时把这一张标出来。
     听音找图开启时由上面的捕获阶段接管，这里不会重复触发。 */
  function initCards() {
    var cards = [].slice.call(document.querySelectorAll('.card[data-slug]'));
    if (!cards.length) return;
    cards.forEach(function (card) {
      card.addEventListener('click', function () {
        playOnce(audioUrl(card, getVoice()), card);
      });
      card.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        playOnce(audioUrl(card, getVoice()), card);
      });
    });
  }

  /* 场景页和主题页的卡片视图：点一张选中，再点一张换选中。 */
  function initSceneCards() {
    var cards = [].slice.call(document.querySelectorAll('.vv-card'));
    if (!cards.length) return;
    cards.forEach(function (card) {
      if (!card.hasAttribute('aria-pressed')) card.setAttribute('aria-pressed', 'false');
      card.addEventListener('click', function () {
        cards.forEach(function (c) {
          var on = c === card;
          c.classList.toggle('on', on);
          c.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        playOnce(audioUrl(card, getVoice()), null);
      });
    });
  }

  function ready() {
    voice = storedVoice() || domVoice();
    paintVoice();
    document.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('[data-voice]');
      if (btn) setVoice(btn.dataset.voice);
    });
    window.addEventListener('pagehide', stopPlayback);

    initStyles();
    var quizBtn = document.querySelector('[data-vv-quiz]');
    if (quizBtn) initQuiz(quizBtn);
    var scene = document.querySelector('[data-vv-scene]');
    if (scene) initScene(scene);
    initCards();
    initSceneCards();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ready);
  } else {
    ready();
  }
})();
