/* 短语搭配交互。构建时内联进 index.html；不依赖构建工具。
 *
 * 页面状态集中在 state，音频状态集中在 playback。每个事件只走
 * transition/log 入口，渲染再从状态生成。window.__collocation.getState()
 * 提供只读快照，便于检查和自动化；它不提供修改入口。
 */
(function () {
  'use strict';

  var D = window.COLLOCATION_INDEX;
  var sampleMode = /(?:^|[?&])sample=1(?:&|$)/.test(location.search);
  var view = document.getElementById('view');
  var search = document.getElementById('q');
  var clearBtn = document.getElementById('qclear');
  var live = document.getElementById('live');
  var histbar = document.getElementById('histbar');
  var histback = document.getElementById('histback');
  var rowScene = document.querySelector('[data-chips="scene"]');
  var rowPart = document.querySelector('[data-chips="particle"]');
  var rowTheme = document.querySelector('[data-chips="theme"]');
  var modeBtns = document.querySelectorAll('[data-mode]');
  var voiceBtns = document.querySelectorAll('[data-voice]');
  var KEY_STATE = 'pv-index-state-v1';
  var KEY_VOICE = 'pv-voice';

  var labels = {};
  var searchIndex = [];
  var modeViews = {};
  var results = null;
  var renderedQuery = null;
  var themeRowKey = null;
  var events = [];

  function clone(value) {
    if (value == null) return value;
    return JSON.parse(JSON.stringify(value));
  }

  function logEvent(name, detail) {
    events.push({ name: name, detail: detail == null ? null : detail, t: Date.now() });
    if (events.length > 60) events.shift();
  }

  function initialState() {
    return {
      browse: {
        mode: 'scene',
        filter: { scene: 'all', particle: 'all' },
        chipsExpanded: true,
        atCategories: false
      },
      search: { q: '', originY: 0, hasOriginY: false },
      card: { i: null, container: null },
      opposite: null,
      groups: {},
      scroll: { positions: { scene: 0, particle: 0 } },
      voice: 'f'
    };
  }

  var state = initialState();

  function validCategory(m, value) {
    return value === 'all' || D[m].some(function (g) { return (g.id || g.p) === value; });
  }

  function restoreState() {
    try {
      var saved = JSON.parse(sessionStorage.getItem(KEY_STATE) || 'null');
      if (saved && saved.state && saved.positions) {
        if (saved.mode === 'scene' || saved.mode === 'particle') {
          state.browse.mode = saved.mode;
        }
        if (validCategory('scene', saved.state.scene)) {
          state.browse.filter.scene = saved.state.scene;
        }
        if (validCategory('particle', saved.state.particle)) {
          state.browse.filter.particle = saved.state.particle;
        }
        ['scene', 'particle'].forEach(function (m) {
          var y = saved.positions[m];
          if (Number.isFinite(y) && y >= 0) state.scroll.positions[m] = y;
        });
        logEvent('state:restore', { mode: state.browse.mode, filter: clone(state.browse.filter) });
      }
    } catch (e) {}
    try {
      var v = localStorage.getItem(KEY_VOICE);
      if (v === 'f' || v === 'm') state.voice = v;
    } catch (e2) {}
  }

  function persistState() {
    try {
      sessionStorage.setItem(KEY_STATE, JSON.stringify({
        mode: state.browse.mode,
        state: state.browse.filter,
        positions: state.scroll.positions
      }));
    } catch (e) {}
  }

  restoreState();

  function esc(s) {
    var d = document.createElement('div');
    d.textContent = s == null ? '' : s;
    return d.innerHTML;
  }

  // 只加粗例句里的目标表达：先按词形变化、插入成分和占位词扩展匹配，
  // 再按匹配范围切段转义，避免把例句当 HTML 解析。
  var TARGET_IRREGULAR = {
    be: 'am is are was were been being', have: 'has had having',
    do: 'does did done doing', go: 'goes went gone going',
    get: 'gets got gotten getting', take: 'takes took taken taking',
    make: 'makes made making', come: 'comes came coming',
    see: 'sees saw seen seeing', know: 'knows knew known knowing',
    think: 'thinks thought thinking', give: 'gives gave given giving',
    find: 'finds found finding', tell: 'tells told telling',
    become: 'becomes became becoming', leave: 'leaves left leaving',
    feel: 'feels felt feeling', bring: 'brings brought bringing',
    begin: 'begins began begun beginning', keep: 'keeps kept keeping',
    hold: 'holds held holding', write: 'writes wrote written writing',
    stand: 'stands stood standing', hear: 'hears heard hearing',
    let: 'lets letting', mean: 'means meant meaning', set: 'sets setting',
    meet: 'meets met meeting', run: 'runs ran run running',
    pay: 'pays paid paying', sit: 'sits sat sitting',
    speak: 'speaks spoke spoken speaking', lie: 'lies lay lain lying',
    lead: 'leads led leading', read: 'reads reading',
    grow: 'grows grew grown growing', lose: 'loses lost losing',
    fall: 'falls fell fallen falling', send: 'sends sent sending',
    build: 'builds built building', understand: 'understands understood understanding',
    draw: 'draws drew drawn drawing', break: 'breaks broke broken breaking',
    spend: 'spends spent spending', cut: 'cuts cutting',
    rise: 'rises rose risen rising', drive: 'drives drove driven driving',
    buy: 'buys bought buying', wear: 'wears wore worn wearing',
    choose: 'chooses chose chosen choosing', seek: 'seeks sought seeking',
    throw: 'throws threw thrown throwing', catch: 'catches caught catching',
    deal: 'deals dealt dealing', teach: 'teaches taught teaching',
    sell: 'sells sold selling', win: 'wins won winning',
    forget: 'forgets forgot forgotten forgetting',
    freeze: 'freezes froze frozen freezing', sing: 'sings sang sung singing',
    swim: 'swims swam swum swimming', drink: 'drinks drank drunk drinking',
    eat: 'eats ate eaten eating', sleep: 'sleeps slept sleeping',
    wake: 'wakes woke woken waking', ride: 'rides rode ridden riding',
    hide: 'hides hid hidden hiding', hit: 'hits hitting',
    hurt: 'hurts hurting', cost: 'costs costing', put: 'puts putting',
    shut: 'shuts shutting', blow: 'blows blew blown blowing',
    burn: 'burns burnt burned burning', learn: 'learns learnt learned learning',
    spill: 'spills spilled spilt spilling', stick: 'sticks stuck sticking',
    strike: 'strikes struck striking', wipe: 'wipes wiped wiping',
    wish: 'wishes wished wishing', lay: 'lays laid laying',
    wind: 'winds wound winding', fly: 'flies flew flown flying',
    shoot: 'shoots shot shooting', hang: 'hangs hung hanging',
    sweep: 'sweeps swept sweeping', light: 'lights lit lighting',
    leap: 'leaps leapt leaped leaping', live: 'lives lived living',
    withdraw: 'withdraws withdrew withdrawn withdrawing',
    bite: 'bites bit bitten biting', dream: 'dreams dreamt dreamed dreaming',
    fight: 'fights fought fighting', flee: 'flees fled fleeing',
    grind: 'grinds ground grinding', kneel: 'kneels knelt kneeling',
    lend: 'lends lent lending', ring: 'rings rang rung ringing',
    say: 'says said saying', shake: 'shakes shook shaken shaking',
    shine: 'shines shone shining', shrink: 'shrinks shrank shrunk shrinking',
    sink: 'sinks sank sunk sinking', slide: 'slides slid sliding',
    speed: 'speeds sped speeding', spin: 'spins spun spinning',
    spread: 'spreads spread spreading', spring: 'springs sprang sprung springing',
    steal: 'steals stole stolen stealing', sting: 'stings stung stinging',
    swear: 'swears swore sworn swearing', swing: 'swings swung swinging',
    tear: 'tears tore torn tearing', thrust: 'thrusts thrust thrusting',
    weave: 'weaves wove woven weaving', dig: 'digs dug digging'
  };
  var TARGET_CONTRACTIONS = {
    'i am': "i'm", 'it is': "it's", 'that is': "that's", 'there is': "there's",
    'what is': "what's", 'i would': "i'd", 'i will': "i'll", 'i have': "i've",
    cannot: "can't", 'do not': "don't", 'does not': "doesn't",
    'did not': "didn't", 'is not': "isn't", 'would not': "wouldn't",
    'will not': "won't", 'could not': "couldn't", 'should not': "shouldn't"
  };
  var TARGET_PLACEHOLDERS = {
    "one's": 1, someone: 1, something: 1, somewhere: 1, anyone: 1, anything: 1
  };
  var TARGET_DETERMINERS = {
    the: 1, a: 1, an: 1, my: 1, your: 1, his: 1, her: 1, our: 1, their: 1,
    this: 1, that: 1, these: 1, those: 1, some: 1, any: 1, several: 1,
    many: 1, few: 1, another: 1, every: 1, each: 1
  };
  var TARGET_PARTICLES = {
    up: 1, down: 1, out: 1, off: 1, on: 1, in: 1, over: 1, under: 1,
    away: 1, back: 1, around: 1, through: 1, into: 1, onto: 1, across: 1,
    along: 1, apart: 1, aside: 1, ahead: 1, forward: 1, together: 1,
    by: 1, for: 1, with: 1, at: 1, of: 1, from: 1, to: 1, past: 1,
    behind: 1, about: 1
  };
  var TARGET_DET = '(?:the|a|an|my|your|his|her|our|their|this|that|these|those|some|any|several|many|few|\\d+|another|every|each)';
  var TARGET_WILD = "(?:\\w+['’]\\w+|\\w+)(?:\\s+" + TARGET_DET + ")?(?:\\s+\\w+)?";

  function targetVariants(word, index) {
    var low = word.toLowerCase();
    var out = [word];
    if (TARGET_IRREGULAR[low]) out = out.concat(TARGET_IRREGULAR[low].split(' '));
    out.push(word + 's', word + 'es', word + 'd', word + 'ed', word + 'ing');
    var last = word.charAt(word.length - 1);
    if (word.length > 2 && !/[aeiouwxy]/.test(last) &&
        /[aeiou]/.test(word.charAt(word.length - 2)) &&
        !/[aeiou]/.test(word.charAt(word.length - 3))) {
      out.push(word + last + 'ed', word + last + 'ing');
    }
    if (/y$/i.test(word) && word.length > 2 &&
        !/[aeiou]/.test(word.charAt(word.length - 2))) {
      out.push(word.slice(0, -1) + 'ied', word.slice(0, -1) + 'ies');
    }
    if (/e$/i.test(word) && word.length > 2) {
      out.push(word.slice(0, -1) + 'ing', word + 'd');
    }
    if (index > 0) out.push(word + 's', word + 'es');
    var seen = {}, unique = [];
    out.forEach(function (v) { if (!seen[v]) { seen[v] = 1; unique.push(v); } });
    return unique.sort(function (a, b) { return b.length - a.length; });
  }

  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function targetPatterns(words, separable) {
    var parts = words.map(function (w, i) {
      var low = w.toLowerCase();
      if (TARGET_PLACEHOLDERS[low]) return TARGET_WILD;
      if (TARGET_DETERMINERS[low]) return TARGET_DET;
      return '(?:' + targetVariants(w, i).map(escapeRe).join('|') + ')';
    });
    function joined(list) { return '\\b' + list.filter(Boolean).join('\\s+') + '\\b'; }
    var patterns = [joined(parts)];
    var detPositions = [];
    parts.forEach(function (p, i) { if (p === TARGET_DET) detPositions.push(i); });
    detPositions.slice(0, 2).forEach(function (pos) {
      var alt = parts.slice(); alt[pos] = ''; patterns.push(joined(alt));
    });
    var second = words[1] ? words[1].toLowerCase() : '';
    if (separable || TARGET_PARTICLES[second]) {
      patterns.push('\\b' + parts[0] + '\\s+(?:\\w+\\s+){0,3}' +
        parts.slice(1).filter(Boolean).join('\\s+') + '\\b');
    }
    return patterns;
  }

  function markTarget(text, target, separable) {
    var raw = text == null ? '' : String(text);
    var needle = target == null ? '' : String(target).trim();
    if (!needle) return esc(raw);
    var patterns = targetPatterns(needle.split(/\s+/), !!separable);
    var lowered = ' ' + needle.toLowerCase() + ' ';
    Object.keys(TARGET_CONTRACTIONS).forEach(function (full) {
      lowered = lowered.split(' ' + full + ' ').join(' ' + TARGET_CONTRACTIONS[full] + ' ');
    });
    var contracted = lowered.replace(/^\s+|\s+$/g, '');
    if (contracted !== needle.toLowerCase()) {
      patterns = patterns.concat(targetPatterns(contracted.split(/\s+/), !!separable));
    }
    var ranges = [];
    patterns.forEach(function (pattern) {
      var re = new RegExp(pattern, 'ig');
      var m;
      while ((m = re.exec(raw))) {
        var end = m.index + m[0].length;
        if ((m.index === 0 || !/\w/.test(raw.charAt(m.index - 1))) &&
            (end === raw.length || !/\w/.test(raw.charAt(end)))) {
          ranges.push([m.index, end]);
        }
      }
    });
    if (!ranges.length) return esc(raw);
    ranges.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var merged = [ranges[0].slice()];
    for (var r = 1; r < ranges.length; r++) {
      var last = merged[merged.length - 1];
      if (ranges[r][0] <= last[1]) last[1] = Math.max(last[1], ranges[r][1]);
      else merged.push(ranges[r].slice());
    }
    var out = '';
    var cursor = 0;
    merged.forEach(function (range) {
      out += esc(raw.slice(cursor, range[0])) +
        '<b class="target">' + esc(raw.slice(range[0], range[1])) + '</b>';
      cursor = range[1];
    });
    return out + esc(raw.slice(cursor));
  }

  function say() {
    return '<span class="play" aria-hidden="true"><svg class="play-ico" viewBox="0 0 24 24" width="9" height="9" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>' +
      '<span class="bars"><i></i><i></i><i></i></span></span>';
  }

  function sayBtn(i, k, text) {
    return '<button class="say playbtn" type="button" data-i="' + i + '" data-k="' + k +
      '" aria-label="播放：' + esc(text || D.entries[i].h) + '">' + say() + '</button>';
  }

  function buildLabels() {
    D.entries.forEach(function (e, i) {
      labels[i] = { 0: e.h };
      e.sen.forEach(function (s, n) { labels[i][n + 1] = s[1]; });
      e.var.forEach(function (v) {
        labels[i][v[7]] = v[0];
        labels[i][v[8]] = v[4];
      });
      e.use.forEach(function (u) {
        labels[i][u[4]] = u[0];
        labels[i][u[5]] = u[2];
      });
      searchIndex[i] = [e.h, e.zh, e.ipa].concat(
        e.sen.map(function (s) { return s[0] + ' ' + s[1] + ' ' + s[2]; }),
        e.var.map(function (v) { return v.slice(0, 7).join(' '); }),
        e.use.map(function (u) { return u.slice(0, 4).join(' '); }),
        [e.l1, e.coll.map(function (c) { return c.join(' '); }).join(' '),
          e.conf.map(function (c) { return c.join(' '); }).join(' ')]
      ).join(' ').toLowerCase();
    });
  }

  function rowButton(i) {
    var e = D.entries[i];
    return '<button class="prow" type="button" data-i="' + i + '" aria-expanded="false">' +
      '<span class="en">' + esc(e.h) + '</span><span class="zh">' + esc(e.zh) + '</span>' +
      '<span class="fold" aria-hidden="true">收起词条</span>' +
      '<span class="arw" aria-hidden="true">›</span></button>';
  }

  function collocationsBlock(e) {
    var items = e.coll.filter(function (c) { return c && c[0]; });
    if (!items.length && e.use.length) {
      items = e.use.filter(function (u) { return u && u[0]; }).map(function (u) {
        return [u[0], u[1]];
      });
    }
    if (!items.length) return '';
    return '<div class="colloc"><h4 class="colloc-title">常跟什么</h4><ul class="colloc-list">' +
      items.map(function (c) {
        return '<li class="colloc-item"><span class="en">' + esc(c[0]) + '</span>' +
          (c[1] ? '<span class="zh">：' + esc(c[1]) + '</span>' : '') + '</li>';
      }).join('') + '</ul></div>';
  }

  function card(i) {
    var e = D.entries[i];
    var out = '<div class="card" data-card="' + i + '">';
    out += '<div class="card-head say-unit"><span class="w">' + esc(e.h) + '</span>' +
      (e.ipa ? '<span class="ipa">/' + esc(e.ipa) + '/</span>' : '') +
      sayBtn(i, 0, e.h) + '<span class="badges">' +
      (e.reg === 'spoken' ? '<span class="badge">口语</span>' : '') +
      (e.kind === 'phrasal' && e.sep ? '<span class="badge">可分</span>' : '') +
      '</span></div>';
    out += collocationsBlock(e);
    e.sen.forEach(function (it, s) {
      out += '<div class="sense">';
      if (it[0]) out += '<p class="sense-zh"><span class="sense-num" aria-hidden="true">' +
        (s + 1) + '</span><span>' + esc(it[0]) + '</span></p>';
      out += '<div class="ex-unit say-unit">' + sayBtn(i, s + 1, it[1]) +
        '<div class="ex-text"><span class="txt">' + markTarget(it[1], e.h, e.sep) + '</span>' +
        '<span class="zh">' + esc(it[2]) + '</span></div></div>';
      if (e.wo && e.wo.length) {
        e.wo.filter(function (w) { return w[0] === s + 1; }).forEach(function (w) {
          out += '<p class="hint-line"><b>反义</b>' + esc(w[1]) + '<span class="zh">' + esc(w[2]) + '</span></p>';
        });
      }
      out += '</div>';
    });
    if (e.var.length) {
      out += '<div class="variants"><h4 class="sr-only">近义表达</h4>';
      e.var.forEach(function (v) {
        out += '<div class="variant"><div class="variant-head"><span class="w">' + esc(v[0]) + '</span>' +
          (v[1] ? '<span class="ipa">/' + esc(v[1]) + '/</span>' : '') + sayBtn(i, v[7], v[0]) + '</div>' +
          '<p class="variant-zh">' + esc(v[2]) + '</p>' +
          (v[6] ? '<p class="variant-note">' + esc(v[6]) + '</p>' : '') +
          '<div class="ex-unit say-unit">' + sayBtn(i, v[8], v[4]) +
          '<div class="ex-text"><span class="txt">' + markTarget(v[4], v[0], e.sep) + '</span>' +
          '<span class="zh">' + esc(v[5]) + '</span></div></div></div>';
      });
      out += '</div>';
    }
    if (e.use.length) {
      out += '<div class="uses"><h4 class="sr-only">常见用法</h4>';
      e.use.forEach(function (u) {
        out += '<div class="use"><div class="use-head"><span class="w">' + esc(u[0]) + '</span>' +
          '<span class="use-zh">' + esc(u[1]) + '</span>' + sayBtn(i, u[4], u[0]) + '</div>' +
          '<div class="ex-unit say-unit">' + sayBtn(i, u[5], u[2]) +
          '<div class="ex-text"><span class="txt">' + markTarget(u[2], u[0]) + '</span>' +
          '<span class="zh">' + esc(u[3]) + '</span></div></div></div>';
      });
      out += '</div>';
    }
    var notes = '';
    if (e.l1) notes += '<p class="hint-line"><b>易错</b>' + esc(e.l1) + '</p>';
    if (e.conf.length) {
      notes += '<p class="hint-line"><b>易混</b>' + e.conf.map(function (c) {
        return '<span class="conf-item">' + esc(c[0]) +
          (c[1] ? '：' + esc(c[1]) : '') + '</span>';
      }).join('<span class="opp-sep">·</span>') + '</p>';
    }
    if (e.opp.length) {
      notes += '<p class="hint-line"><b>反义</b>' + e.opp.map(function (o) {
        return '<button type="button" class="opp-btn" data-opp-i="' + o.i + '">' + esc(o.h) +
          '<span class="zh">' + esc(o.zh) + '</span></button>';
      }).join('<span class="opp-sep">·</span>') + '</p>';
    }
    if (notes) out += '<div class="notes">' + notes + '</div>';
    if (state.opposite && state.opposite.target === i) {
      out += '<button class="opp-btn" type="button" data-opp-return-inline>‹ 返回 ' +
        esc(D.entries[state.opposite.origin.card.i] ? D.entries[state.opposite.origin.card.i].h : '') +
        '</button>';
    }
    return out + '</div>';
  }

  function sampleRows(t) {
    if (!sampleMode || t.id !== 'chatting') return null;
    var rows = t.rows.slice(0, 24);
    var lastKind = D.entries[rows[0]].kind;
    var html = '';
    for (var i = 0; i < rows.length; i++) {
      var kind = D.entries[rows[i]].kind;
      if (i && kind !== lastKind) html += '<div class="sample-sep" role="separator" aria-hidden="true"></div>';
      html += rowButton(rows[i]);
      lastKind = kind;
    }
    return html;
  }

  function groupHead(key, label, en) {
    return '<h2 class="group-head"><button type="button" class="group-toggle" ' +
      'data-group="' + esc(key) + '" aria-expanded="true">' +
      '<span class="group-name">' + esc(label) + '</span>' +
      (en ? '<span class="stage-en">' + esc(en) + '</span>' : '') +
      '<span class="group-arw" aria-hidden="true">›</span></button></h2><div class="group-body">';
  }

  function sceneHtml() {
    return D.scene.map(function (g) {
      return '<section class="group" data-cat="' + g.id + '">' +
        groupHead('s|' + g.id, g.zh, '') + g.themes.map(function (t) {
          var rows = sampleRows(t);
          return '<h3 class="theme" data-theme="' + t.id + '">' + esc(t.zh) +
            '<span class="stage-en">' + esc(t.en) + '</span></h3>' +
            '<div class="list' + (rows === null ? '' : ' sample-list') + '">' +
            (rows === null ? t.rows.map(rowButton).join('') : rows) + '</div>';
        }).join('') + '</div></section>';
    }).join('');
  }

  function partHtml() {
    return D.particle.map(function (g) {
      return '<section class="group" data-particle="' + g.p + '">' +
        groupHead('p|' + g.p, g.label || g.p, '') +
        '<div class="list">' + g.rows.map(rowButton).join('') + '</div></div></section>';
    }).join('');
  }

  // ---------------------------------------------------------------- view state

  function currentView() {
    return state.search.q ? 'search' : 'browse';
  }

  function showThemeLevel() {
    return state.browse.mode === 'scene' && state.browse.filter.scene !== 'all' &&
      !state.browse.atCategories;
  }

  function containerByName(name) {
    if (name === 'results') return results;
    if (name === 'scene' || name === 'particle') return modeViews[name];
    return null;
  }

  function containerOfButton(btn) {
    if (btn.closest('#results')) return 'results';
    if (btn.closest('[data-mv="particle"]')) return 'particle';
    return 'scene';
  }

  function findRow(i, container) {
    if (!container) return null;
    return container.querySelector('.prow[data-i="' + i + '"]');
  }

  function isVisible(el) {
    return !!el && el.getClientRects().length > 0;
  }

  function themeGroup(cat) {
    for (var i = 0; i < D.scene.length; i++) {
      if (D.scene[i].id === cat) return D.scene[i];
    }
    return null;
  }

  function renderThemeRow() {
    var key = state.browse.filter.scene + '|' + (sampleMode ? '1' : '0');
    if (themeRowKey === key) return;
    themeRowKey = key;
    var g = themeGroup(state.browse.filter.scene);
    rowTheme.innerHTML = '<button type="button" class="sp-chip-back" data-theme-back="1">‹ 全部分类</button>' +
      (g ? g.themes.map(function (t) {
        return '<button type="button" data-theme="' + t.id + '">' + esc(t.zh) + '</button>';
      }).join('') : '');
  }

  function renderResults(force) {
    var q = state.search.q;
    if (q) {
      if (force || renderedQuery !== q) {
        var token = q.toLowerCase();
        var html = '';
        for (var i = 0; i < searchIndex.length; i++) {
          if (searchIndex[i].indexOf(token) >= 0) html += rowButton(i);
        }
        results.innerHTML = html ? '<div class="list">' + html + '</div>' :
          '<p class="empty">没有匹配的词条</p>';
        renderedQuery = q;
        bindRows();
      }
      modeViews.scene.hidden = true;
      modeViews.particle.hidden = true;
      results.hidden = false;
      return;
    }
    if (renderedQuery !== '') {
      results.innerHTML = '';
      renderedQuery = '';
    }
    results.hidden = true;
    modeViews.scene.hidden = state.browse.mode !== 'scene';
    modeViews.particle.hidden = state.browse.mode !== 'particle';
    var attr = state.browse.mode === 'scene' ? 'cat' : 'particle';
    var groups = modeViews[state.browse.mode].querySelectorAll('.group');
    for (var g = 0; g < groups.length; g++) {
      groups[g].hidden = state.browse.filter[state.browse.mode] !== 'all' &&
        groups[g].getAttribute('data-' + attr) !== state.browse.filter[state.browse.mode];
    }
  }

  function groupKeyOf(mode, el) {
    return mode === 'scene'
      ? 's|' + el.getAttribute('data-cat')
      : 'p|' + el.getAttribute('data-particle');
  }

  function setGroupOpen(el, open) {
    if (!el) return;
    var mode = state.browse.mode;
    var key = groupKeyOf(mode, el);
    state.groups[key] = !!open;
    var toggle = el.querySelector('.group-toggle');
    var body = el.querySelector('.group-body');
    if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (body) body.hidden = !open;
  }

  function applyGroupState() {
    var mode = state.browse.mode;
    var host = modeViews[mode];
    if (!host) return;
    var attr = mode === 'scene' ? 'cat' : 'particle';
    var filter = state.browse.filter[mode];
    var groups = Array.prototype.slice.call(host.querySelectorAll('.group'))
      .filter(function (g) { return !g.hidden; });
    for (var i = 0; i < groups.length; i++) {
      var key = groupKeyOf(mode, groups[i]);
      var open = state.groups[key];
      // 明确选中某个分组时必须展开，避免从搜索或反义跳转后停在收起的组里。
      if (filter !== 'all') {
        open = groups[i].getAttribute('data-' + attr) === filter;
        state.groups[key] = !!open;
      } else if (open == null) {
        open = i === 0;
        state.groups[key] = !!open;
      }
      setGroupOpen(groups[i], open);
    }
  }

  function renderChips() {
    var m = state.browse.mode;
    var l3 = showThemeLevel();
    var searching = currentView() === 'search';
    rowScene.hidden = searching || m !== 'scene' || l3;
    rowPart.hidden = searching || m !== 'particle';
    rowTheme.hidden = searching || !l3;
    if (l3 && !searching) renderThemeRow();

    for (var i = 0; i < modeBtns.length; i++) {
      var btn = modeBtns[i];
      var active = btn.getAttribute('data-mode') === m;
      btn.disabled = searching;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.setAttribute('aria-expanded', active && state.browse.chipsExpanded ? 'true' : 'false');
    }
    for (var j = 0; j < 2; j++) {
      var row = j === 0 ? rowScene : rowPart;
      var chips = row.querySelectorAll('button');
      for (var c = 0; c < chips.length; c++) {
        var key = j === 0 ? 'scene' : 'particle';
        var attr = j === 0 ? 'data-scene' : 'data-particle';
        chips[c].setAttribute('aria-pressed', chips[c].getAttribute(attr) === state.browse.filter[key] ? 'true' : 'false');
      }
    }
  }

  function setChipsExpanded(v) {
    state.browse.chipsExpanded = !!v;
    document.documentElement.classList.toggle('sp-chips-open', state.browse.chipsExpanded);
    renderChips();
  }

  function renderDebugState() {
    var root = document.documentElement;
    root.setAttribute('data-collocation-view', currentView());
    root.setAttribute('data-collocation-mode', state.browse.mode);
    root.setAttribute('data-collocation-audio', playback.status);
    root.setAttribute('data-collocation-card', state.card.i == null ? '' : String(state.card.i));
    root.setAttribute('data-collocation-voice', state.voice);
    root.setAttribute('data-collocation-opposite', state.opposite ? String(state.opposite.target) : '');
  }

  function render(opts) {
    opts = opts || {};
    renderResults(!!opts.results);
    applyGroupState();
    renderChips();
    histbar.hidden = !state.opposite;
    renderDebugState();
    document.dispatchEvent(new CustomEvent('npesl:view-change'));
    if (playback.status !== 'idle' && state.card.i != null) {
      var row = findRow(state.card.i, containerByName(state.card.container));
      if (!isVisible(row)) cancelPlayback(false);
    }
  }

  // ---------------------------------------------------------------- scroll state

  var scrollToken = 0;
  var scrollTimer = 0;
  var scrollRestoreDone = false;

  function scrollToY(y, smooth) {
    var token = ++scrollToken;
    state.scroll.programmatic = true;
    renderDebugState();
    var done = function () {
      clearTimeout(timer);
      try { window.removeEventListener('scrollend', done); } catch (e) {}
      if (token === scrollToken) {
        state.scroll.programmatic = false;
        renderDebugState();
      }
    };
    var timer = setTimeout(done, smooth ? 1000 : 60);
    try { window.addEventListener('scrollend', done, { once: true }); } catch (e) {}
    window.scrollTo({ top: Math.max(0, y), behavior: smooth ? 'smooth' : 'auto' });
  }

  function scrollToEl(el, smooth) {
    if (!el) return;
    var banner = document.querySelector('.sp-context');
    var offset = banner ? banner.getBoundingClientRect().height + (parseFloat(getComputedStyle(banner).top) || 0) + 12 : 0;
    scrollToY(window.scrollY + el.getBoundingClientRect().top - offset, smooth !== false);
  }

  function saveScroll() {
    if (state.scroll.programmatic) return;
    state.scroll.positions[state.browse.mode] = window.scrollY;
    if (scrollTimer) clearTimeout(scrollTimer);
    scrollTimer = setTimeout(persistState, 120);
  }

  function restoreInitialScroll() {
    if (scrollRestoreDone) return;
    scrollRestoreDone = true;
    var y = state.scroll.positions[state.browse.mode];
    if (y > 0) scrollToY(y, false);
  }

  // ---------------------------------------------------------------- audio session

  var audio = new Audio();
  audio.preload = 'auto';
  window.__phAudio = audio;
  window.__mediaErrors = window.__mediaErrors || [];

  function newPlayback() {
    return {
      status: 'idle', token: 0, el: null, i: null, k: null, voice: null,
      span: null, rel: null, src: null, sourceUrl: null,
      pausedAt: 0, stopAt: 0, playFrom: 0,
      raf: 0, stopTimer: 0, loadTimer: 0, seekTimer: 0,
      metadataHandler: null, seekedHandler: null
    };
  }

  var playback = newPlayback();
  var srcCache = {};
  var blobOrder = [];
  var prefetched = {};

  function labelOf(el) {
    if (!el) return '';
    var i = +el.getAttribute('data-i');
    var k = +el.getAttribute('data-k');
    return labels[i] && labels[i][k] != null ? labels[i][k] : D.entries[i].h;
  }

  function paintButton(el, status) {
    if (!el) return;
    var label = labelOf(el);
    el.classList.remove('on', 'paused', 'err', 'loading');
    el.removeAttribute('aria-busy');
    if (status === 'loading') {
      el.classList.add('on', 'loading');
      el.setAttribute('aria-busy', 'true');
      el.setAttribute('aria-label', '正在加载：' + label);
    } else if (status === 'playing') {
      el.classList.add('on');
      el.setAttribute('aria-label', '正在播放：' + label);
    } else if (status === 'paused') {
      el.classList.add('paused');
      el.setAttribute('aria-label', '继续播放：' + label);
    } else if (status === 'error') {
      el.classList.add('err');
      el.setAttribute('aria-label', '播放失败，点此重试：' + label);
    } else {
      el.setAttribute('aria-label', '播放：' + label);
    }
  }

  function clearPlaybackEffects() {
    if (playback.raf) cancelAnimationFrame(playback.raf);
    if (playback.stopTimer) clearTimeout(playback.stopTimer);
    if (playback.loadTimer) clearTimeout(playback.loadTimer);
    if (playback.seekTimer) clearTimeout(playback.seekTimer);
    playback.raf = 0;
    playback.stopTimer = 0;
    playback.loadTimer = 0;
    playback.seekTimer = 0;
    if (playback.metadataHandler) {
      audio.removeEventListener('loadedmetadata', playback.metadataHandler);
      playback.metadataHandler = null;
    }
    if (playback.seekedHandler) {
      audio.removeEventListener('seeked', playback.seekedHandler);
      playback.seekedHandler = null;
    }
  }

  function resetPlayback(record) {
    if (record && playback.stopAt && playback.status === 'playing') {
      window.__phLast = { mode: 'ha', s: playback.playFrom, en: playback.stopAt, t: audio.currentTime };
    }
    var oldEl = playback.el;
    var oldStatus = playback.status;
    ++playback.token;
    clearPlaybackEffects();
    try { audio.pause(); } catch (e) {}
    if (oldEl) paintButton(oldEl, 'idle');
    playback.status = 'idle';
    playback.el = null;
    playback.i = null;
    playback.k = null;
    playback.voice = null;
    playback.span = null;
    playback.rel = null;
    playback.src = null;
    playback.sourceUrl = null;
    playback.pausedAt = 0;
    playback.stopAt = 0;
    playback.playFrom = 0;
    if (oldStatus !== 'idle') {
      logEvent('audio:cancel', oldStatus);
      renderDebugState();
    }
  }

  function finishPlayback(token, record) {
    if (token !== playback.token) return;
    if (record && playback.stopAt) {
      window.__phLast = { mode: 'ha', s: playback.playFrom, en: playback.stopAt, t: audio.currentTime };
    }
    var oldEl = playback.el;
    ++playback.token;
    clearPlaybackEffects();
    try { audio.pause(); } catch (e) {}
    if (oldEl) paintButton(oldEl, 'idle');
    playback.status = 'idle';
    playback.el = null;
    playback.span = null;
    playback.rel = null;
    playback.src = null;
    playback.sourceUrl = null;
    playback.pausedAt = 0;
    playback.stopAt = 0;
    playback.playFrom = 0;
    logEvent('audio:finish');
    live.textContent = '播放完毕';
    renderDebugState();
  }

  function invalidateSource(rel) {
    delete srcCache[rel];
    delete prefetched[rel];
    for (var i = blobOrder.length - 1; i >= 0; i--) {
      if (blobOrder[i][0] === rel) {
        try { URL.revokeObjectURL(blobOrder[i][1]); } catch (e) {}
        if (srcCache[rel] === blobOrder[i][2]) delete srcCache[rel];
        blobOrder.splice(i, 1);
      }
    }
    try { audio.removeAttribute('src'); audio.load(); } catch (e) {}
  }

  function failPlayback(token) {
    if (token !== playback.token) return;
    var el = playback.el;
    var rel = playback.sourceUrl;
    ++playback.token;
    clearPlaybackEffects();
    try { audio.pause(); } catch (e) {}
    if (rel) invalidateSource(rel);
    playback.status = 'error';
    if (el) paintButton(el, 'error');
    live.textContent = '音频播放失败，请点播放按钮重试';
    window.__mediaErrors.push('playback error');
    logEvent('audio:error', rel || '');
    renderDebugState();
  }

  function trimBlobCache() {
    while (blobOrder.length > 12) {
      var idx = -1;
      for (var i = 0; i < blobOrder.length; i++) {
        if (blobOrder[i][1] !== audio.src) { idx = i; break; }
      }
      if (idx < 0) break;
      var old = blobOrder.splice(idx, 1)[0];
      try { URL.revokeObjectURL(old[1]); } catch (e) {}
      if (srcCache[old[0]] === old[2]) delete srcCache[old[0]];
    }
  }

  function srcFor(url) {
    if (srcCache[url]) return srcCache[url];
    var can = location.protocol !== 'file:' && window.fetch && window.URL && URL.createObjectURL;
    if (!can) {
      srcCache[url] = Promise.resolve(url);
      return srcCache[url];
    }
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

  // 音频在音频站；file:// 本地预览时退回同目录 audio/。
  var AUDIO_HOST = location.protocol === 'file:'
    ? 'audio/'
    : 'https://npesl-audio.pages.dev/audio/collocation/';

  function chunkRel(i, v) {
    var rel = D.entries[i] && D.entries[i].sp;
    var row = rel && D.spr[rel - 1];
    var href = row && row[v || state.voice];
    return href ? AUDIO_HOST + href : '';
  }

  function prefetchAt(i, v) {
    if (location.protocol === 'file:' || !window.fetch) return;
    if (navigator.connection && navigator.connection.saveData) return;
    var rel = chunkRel(i, v);
    if (!rel || prefetched[rel]) return;
    prefetched[rel] = 1;
    fetch(rel, { cache: 'force-cache' }).then(function (r) {
      if (!r.ok) throw 0;
      return r.arrayBuffer();
    }).catch(function () { delete prefetched[rel]; });
  }

  var io = null;
  var visibleRows = [];

  function bindRows() {
    if (!('IntersectionObserver' in window)) return;
    if (io) io.disconnect();
    visibleRows = [];
    io = new IntersectionObserver(function (list) {
      list.forEach(function (item) {
        var row = item.target, at = visibleRows.indexOf(row);
        if (item.isIntersecting) {
          if (at < 0) visibleRows.push(row);
          prefetchAt(+row.getAttribute('data-i'));
        } else if (at >= 0) {
          visibleRows.splice(at, 1);
        }
      });
    }, { rootMargin: '400px 0px' });
    view.querySelectorAll('.prow').forEach(function (row) { io.observe(row); });
  }

  function prefetchVisible(v) {
    visibleRows.forEach(function (row) { prefetchAt(+row.getAttribute('data-i'), v); });
  }

  function tick(token) {
    if (token !== playback.token || playback.status !== 'playing') return;
    if (playback.stopAt && audio.currentTime >= playback.stopAt - 0.008) {
      finishPlayback(token, true);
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
      if (audio.currentTime >= to - 0.05) finishPlayback(token, true);
      else armStop(token, audio.currentTime, to);
    }, Math.max(0, ms));
  }

  function beginPlayback(token) {
    if (token !== playback.token || playback.status !== 'loading') return;
    clearPlaybackEffects();
    playback.status = 'playing';
    var el = playback.el;
    if (el) paintButton(el, 'playing');
    audio.playbackRate = 1;
    var p = audio.play();
    if (p && p.catch) p.catch(function () {
      if (token === playback.token) failPlayback(token);
    });
    var from = Math.max(0, playback.playFrom - 0.12);
    playback.raf = requestAnimationFrame(function () { tick(token); });
    armStop(token, from, playback.stopAt);
    logEvent('audio:play', { i: playback.i, k: playback.k, voice: playback.voice });
  }

  function seekPlayback(token, from) {
    var done = false;
    var finishSeek = function () {
      if (done) return;
      done = true;
      if (playback.seekedHandler) {
        audio.removeEventListener('seeked', playback.seekedHandler);
        playback.seekedHandler = null;
      }
      if (playback.seekTimer) {
        clearTimeout(playback.seekTimer);
        playback.seekTimer = 0;
      }
      beginPlayback(token);
    };
    if (Math.abs(audio.currentTime - from) < 0.02) { finishSeek(); return; }
    playback.seekedHandler = finishSeek;
    audio.addEventListener('seeked', finishSeek, { once: true });
    playback.seekTimer = setTimeout(function () {
      if (done || token !== playback.token) return;
      try { audio.currentTime = from; } catch (e) {}
      finishSeek();
    }, 600);
    try { audio.currentTime = from; }
    catch (e) {
      if (playback.seekedHandler) {
        audio.removeEventListener('seeked', playback.seekedHandler);
        playback.seekedHandler = null;
      }
      finishSeek();
    }
  }

  function waitMetadata(token) {
    var handler = function () {
      if (token !== playback.token || playback.status !== 'loading') return;
      if (playback.metadataHandler) {
        audio.removeEventListener('loadedmetadata', playback.metadataHandler);
        playback.metadataHandler = null;
      }
      if (playback.loadTimer) {
        clearTimeout(playback.loadTimer);
        playback.loadTimer = 0;
      }
      seekPlayback(token, Math.max(0, playback.playFrom - 0.12));
    };
    playback.metadataHandler = handler;
    audio.addEventListener('loadedmetadata', handler, { once: true });
    playback.loadTimer = setTimeout(function () {
      if (token === playback.token && playback.status === 'loading') failPlayback(token);
    }, 5000);
  }

  function startPlay(el, span) {
    resetPlayback(false);
    var token = ++playback.token;
    var i = +el.getAttribute('data-i');
    var k = +el.getAttribute('data-k');
    var rel = chunkRel(i);
    if (!rel || !span) return;
    playback.status = 'loading';
    playback.el = el;
    playback.i = i;
    playback.k = k;
    playback.voice = state.voice;
    playback.span = span.slice();
    playback.rel = rel;
    playback.sourceUrl = rel;
    playback.stopAt = span[1];
    playback.playFrom = span[0];
    window.__phEnd = span[1];
    paintButton(el, 'loading');
    live.textContent = '正在加载音频';
    logEvent('audio:load', { i: i, k: k, voice: state.voice });

    srcFor(rel).then(function (src) {
      if (token !== playback.token || playback.status !== 'loading') return;
      playback.src = src;
      var abs = new URL(src, location.href).href;
      var changed = audio.src !== abs;
      if (changed) audio.src = src;
      if (!changed && audio.readyState > 0) {
        seekPlayback(token, Math.max(0, playback.playFrom - 0.12));
      } else {
        waitMetadata(token);
        if (changed) audio.load();
      }
    }).catch(function () {
      if (token === playback.token) failPlayback(token);
    });
  }

  function pausePlayback() {
    var token = ++playback.token;
    clearPlaybackEffects();
    playback.pausedAt = audio.currentTime;
    try { audio.pause(); } catch (e) {}
    playback.status = 'paused';
    var el = playback.el;
    if (el) paintButton(el, 'paused');
    live.textContent = '已暂停';
    logEvent('audio:pause', token);
    renderDebugState();
  }

  function resumePlayback() {
    var token = ++playback.token;
    clearPlaybackEffects();
    playback.status = 'playing';
    var el = playback.el;
    if (el) paintButton(el, 'playing');
    try { audio.currentTime = playback.pausedAt; } catch (e) {}
    var p = audio.play();
    if (p && p.catch) p.catch(function () {
      if (token === playback.token) failPlayback(token);
    });
    playback.raf = requestAnimationFrame(function () { tick(token); });
    armStop(token, playback.pausedAt, playback.stopAt);
    live.textContent = '';
    logEvent('audio:resume', token);
    renderDebugState();
  }

  function playSay(el) {
    var i = +el.getAttribute('data-i');
    var k = +el.getAttribute('data-k');
    var span = D.entries[i].au[k];
    if (!span || !chunkRel(i)) return;
    var s = state.voice === 'f' ? span[0] : span[2];
    var en = state.voice === 'f' ? span[1] : span[3];
    if (s == null || en == null) return;

    if (playback.el === el) {
      if (playback.status === 'loading') {
        resetPlayback(false);
        live.textContent = '已取消加载';
        return;
      }
      if (playback.status === 'playing') { pausePlayback(); return; }
      if (playback.status === 'paused') { resumePlayback(); return; }
      if (playback.status === 'error') { startPlay(el, [s, en]); return; }
    }
    startPlay(el, [s, en]);
  }

  audio.addEventListener('error', function () {
    if (playback.status === 'loading' || playback.status === 'playing' || playback.status === 'paused') {
      failPlayback(playback.token);
    }
  });
  audio.addEventListener('ended', function () {
    if (playback.status === 'playing' || playback.status === 'paused') {
      finishPlayback(playback.token, true);
    }
  });

  // ---------------------------------------------------------------- card state

  function closeCard(stopAudio) {
    var cards = view.querySelectorAll('.card');
    for (var i = 0; i < cards.length; i++) cards[i].remove();
    var rows = view.querySelectorAll('.prow[aria-expanded="true"]');
    for (var j = 0; j < rows.length; j++) {
      rows[j].setAttribute('aria-expanded', 'false');
      rows[j].removeAttribute('aria-label');
    }
    state.card.i = null;
    state.card.container = null;
    if (stopAudio !== false) resetPlayback(false);
    logEvent('card:close');
  }

  function insertCard(i, containerName, focus) {
    var container = containerByName(containerName);
    var row = findRow(i, container);
    if (!row) return false;
    closeCard(false);
    resetPlayback(false);
    prefetchAt(i);
    state.card.i = i;
    state.card.container = containerName;
    row.setAttribute('aria-expanded', 'true');
    row.setAttribute('aria-label', '收起：' + D.entries[i].h);
    row.insertAdjacentHTML('afterend', card(i));
    if (focus) {
      var c = view.querySelector('.card[data-card="' + i + '"]');
      if (c) {
        c.classList.add('opp-focus');
        scrollToEl(c, true);
      }
    }
    logEvent('card:open', { i: i, container: containerName });
    return true;
  }

  function toggleCard(btn) {
    var i = +btn.getAttribute('data-i');
    var containerName = containerOfButton(btn);
    if (state.card.i === i && state.card.container === containerName) {
      closeCard(true);
      render();
      return;
    }
    if (insertCard(i, containerName, false) && sampleMode) {
      var c = view.querySelector('.card[data-card="' + i + '"]');
      if (c && c.getBoundingClientRect().bottom > window.innerHeight - 16) scrollToEl(c, true);
    }
    render();
  }

  // ---------------------------------------------------------------- transitions

  function setMode(m, value) {
    if (m !== 'scene' && m !== 'particle') return;
    if (state.search.q) return;
    resetPlayback(false);
    if (m !== state.browse.mode) {
      state.scroll.positions[state.browse.mode] = window.scrollY;
      state.browse.mode = m;
      state.browse.atCategories = false;
      state.browse.chipsExpanded = true;
      closeCard(false);
    }
    if (value !== undefined && validCategory(m, value)) state.browse.filter[m] = value;
    logEvent('browse:mode', { mode: m, value: value == null ? null : value });
    render({ results: true });
    persistState();
  }

  function commitSearch(force) {
    if (searchTimer) {
      clearTimeout(searchTimer);
      searchTimer = 0;
    }
    var q = search.value.trim();
    if (q === state.search.q && !force) {
      clearBtn.hidden = !q;
      return;
    }
    if (q && !state.search.hasOriginY) {
      state.search.originY = window.scrollY;
      state.search.hasOriginY = true;
    }
    state.search.q = q;
    if (!q) search.value = '';
    clearBtn.hidden = !q;
    closeCard(true);
    logEvent('search:commit', q || '');
    render({ results: true });
    if (!q && state.search.hasOriginY) {
      var y = state.search.originY;
      state.search.hasOriginY = false;
      state.search.originY = 0;
      scrollToY(y, false);
    }
  }

  function openOppTarget(i) {
    var e = D.entries[i];
    if (!e) return false;
    resetPlayback(false);
    closeCard(false);
    if (state.search.q) {
      state.search.q = '';
      search.value = '';
      clearBtn.hidden = true;
    }
    state.browse.mode = 'scene';
    state.browse.atCategories = false;
    state.browse.chipsExpanded = true;
    state.browse.filter.scene = validCategory('scene', e.c) ? e.c : 'all';
    render({ results: true });
    if (!insertCard(i, 'scene', true)) return false;
    render();
    persistState();
    return true;
  }

  function jumpToOpp(i) {
    if (state.opposite && state.opposite.target === i) {
      returnToOppOrigin();
      return;
    }
    if (!D.entries[i]) return;
    var origin;
    if (state.opposite) {
      origin = state.opposite.origin;
    } else {
      origin = {
        browse: clone(state.browse),
        search: clone(state.search),
        card: clone(state.card),
        y: window.scrollY
      };
    }
    state.opposite = { origin: origin, target: i };
    logEvent('opposite:jump', i);
    if (!openOppTarget(i)) {
      state.opposite = null;
      render();
    }
  }

  function returnToOppOrigin() {
    var o = state.opposite;
    if (!o) return;
    resetPlayback(false);
    closeCard(false);
    state.browse = clone(o.origin.browse);
    state.search = clone(o.origin.search);
    state.card = clone(o.origin.card);
    state.opposite = null;
    search.value = state.search.q;
    clearBtn.hidden = !state.search.q;
    logEvent('opposite:return', o.target);
    render({ results: true });
    if (state.card.i != null) {
      var name = state.search.q ? 'results' : state.browse.mode;
      var row = findRow(state.card.i, containerByName(name));
      if (row) {
        state.card.container = name;
        row.setAttribute('aria-expanded', 'true');
        row.setAttribute('aria-label', '收起：' + D.entries[state.card.i].h);
        row.insertAdjacentHTML('afterend', card(state.card.i));
        var c = view.querySelector('.card[data-card="' + state.card.i + '"]');
        if (c) c.classList.add('opp-focus');
      } else {
        state.card.i = null;
        state.card.container = null;
      }
    }
    render();
    scrollToY(o.origin.y, false);
    persistState();
  }

  // ---------------------------------------------------------------- debug snapshot

  function publicState() {
    return {
      view: currentView(),
      browse: clone(state.browse),
      search: clone(state.search),
      card: clone(state.card),
      groups: clone(state.groups),
      opposite: state.opposite ? clone(state.opposite) : null,
      scroll: {
        positions: clone(state.scroll.positions),
        programmatic: !!state.scroll.programmatic
      },
      voice: state.voice,
      audio: {
        status: playback.status,
        token: playback.token,
        i: playback.i,
        k: playback.k,
        voice: playback.voice,
        pausedAt: playback.pausedAt,
        stopAt: playback.stopAt,
        src: playback.src
      },
      events: clone(events)
    };
  }

  var debugApi = { getState: publicState };
  if (Object.freeze) Object.freeze(debugApi);
  window.__collocation = debugApi;

  // ---------------------------------------------------------------- wire up

  rowScene.innerHTML = '<button type="button" data-scene="all">全部</button>' +
    D.scene.map(function (g) {
      return '<button type="button" data-scene="' + g.id + '">' + esc(g.zh) + '</button>';
    }).join('');
  rowPart.innerHTML = '<button type="button" data-particle="all">全部</button>' +
    D.particle.map(function (g) {
      return '<button type="button" data-particle="' + g.p + '">' + esc(g.label || g.p) + '</button>';
    }).join('');

  function paintVoice() {
    for (var i = 0; i < voiceBtns.length; i++) {
      voiceBtns[i].setAttribute('aria-pressed', voiceBtns[i].getAttribute('data-voice') === state.voice ? 'true' : 'false');
    }
    renderDebugState();
  }

  for (var v = 0; v < voiceBtns.length; v++) {
    voiceBtns[v].addEventListener('click', function (e) {
      resetPlayback(false);
      state.voice = e.currentTarget.getAttribute('data-voice');
      try { localStorage.setItem(KEY_VOICE, state.voice); } catch (err) {}
      paintVoice();
      logEvent('voice', state.voice);
      setTimeout(function () { prefetchVisible(state.voice); }, 0);
    });
  }

  rowScene.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    state.browse.atCategories = false;
    setMode('scene', b.getAttribute('data-scene'));
  });

  rowPart.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    setMode('particle', b.getAttribute('data-particle'));
  });

  rowTheme.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-theme-back')) {
      state.browse.atCategories = true;
      logEvent('browse:theme-back');
      render();
      return;
    }
    var theme = view.querySelector('.theme[data-theme="' + b.getAttribute('data-theme') + '"]');
    if (theme) setGroupOpen(theme.closest('.group'), true);
    scrollToEl(theme);
  });

  for (var m = 0; m < modeBtns.length; m++) {
    modeBtns[m].addEventListener('click', function (e) {
      var next = e.currentTarget.getAttribute('data-mode');
      if (next === state.browse.mode) {
        setChipsExpanded(!state.browse.chipsExpanded);
        return;
      }
      state.browse.atCategories = false;
      setChipsExpanded(true);
      setMode(next, state.browse.filter[next]);
    });
  }

  view.addEventListener('click', function (e) {
    var groupBtn = e.target.closest('.group-toggle');
    if (groupBtn) {
      var group = groupBtn.closest('.group');
      var open = groupBtn.getAttribute('aria-expanded') !== 'true';
      if (!open && group.querySelector('.card')) closeCard(true);
      setGroupOpen(group, open);
      render();
      return;
    }
    var ret = e.target.closest('[data-opp-return-inline]');
    if (ret) { returnToOppOrigin(); return; }
    var ob = e.target.closest('.opp-btn');
    if (ob) { jumpToOpp(+ob.getAttribute('data-opp-i')); return; }
    var say = e.target.closest('.say');
    if (say) { playSay(say); return; }
    var b = e.target.closest('.prow');
    if (b) toggleCard(b);
  });

  histback.addEventListener('click', returnToOppOrigin);

  var searchTimer = 0;
  search.addEventListener('input', function () {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      searchTimer = 0;
      commitSearch(false);
    }, 80);
  });
  clearBtn.addEventListener('click', function () {
    search.value = '';
    commitSearch(true);
    search.focus();
  });
  search.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    commitSearch(true);
    var first = results.querySelector('.prow');
    if (first) {
      toggleCard(first);
      scrollToEl(first);
    }
  });

  document.addEventListener('keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase();
    if (e.key === '/' && tag !== 'input' && tag !== 'textarea') {
      e.preventDefault();
      search.focus();
      search.select();
    } else if (e.key === 'Escape') {
      var hadQuery = !!state.search.q;
      search.value = '';
      commitSearch(true);
      if (hadQuery) {
        search.focus();
        return;
      }
      if (state.card.i != null) {
        var row = findRow(state.card.i, containerByName(state.card.container));
        closeCard(true);
        render();
        if (row) row.focus();
      } else if (document.activeElement === search) {
        search.blur();
      }
    }
  });

  document.addEventListener('npesl:context', function (e) {
    var d = (e && e.detail) || {};
    if (d.particle) {
      if (d.kind === 'root') {
        setMode('particle', 'all');
        scrollToY(0, false);
      } else {
        var pGroup = view.querySelector('.group[data-particle="' + d.group + '"]');
        setGroupOpen(pGroup, true);
        scrollToEl(pGroup);
      }
      return;
    }
    if (d.kind === 'root') {
      state.browse.atCategories = true;
      setMode('scene', 'all');
      scrollToY(0, false);
      return;
    }
    var theme = d.theme ? view.querySelector('.theme[data-theme="' + d.theme + '"]') : null;
    if (theme) setGroupOpen(theme.closest('.group'), true);
    scrollToEl(theme);
  });

  window.addEventListener('scroll', function () {
    saveScroll();
  }, { passive: true });
  window.addEventListener('pagehide', function () {
    if (!state.scroll.programmatic) {
      state.scroll.positions[state.browse.mode] = window.scrollY;
    }
    persistState();
  });
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
  document.addEventListener('npesl:scroll-layout', restoreInitialScroll, { once: true });
  requestAnimationFrame(function () { requestAnimationFrame(restoreInitialScroll); });

  buildLabels();
  view.innerHTML = '<div class="modeview" data-mv="scene">' + sceneHtml() + '</div>' +
    '<div class="modeview" data-mv="particle" hidden>' + partHtml() + '</div>' +
    '<div id="results" hidden></div>';
  modeViews.scene = view.querySelector('[data-mv="scene"]');
  modeViews.particle = view.querySelector('[data-mv="particle"]');
  results = document.getElementById('results');
  setChipsExpanded(state.browse.chipsExpanded);
  paintVoice();
  render({ results: true });
  bindRows();
  logEvent('state:init', { mode: state.browse.mode, view: currentView() });
})();
