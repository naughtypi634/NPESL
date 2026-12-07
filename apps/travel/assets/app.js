const MODULES = [
  { key: 'say', num: '01', en: 'Say', zh: '我该怎么说', short: '怎么说' },
  { key: 'ask', num: '02', en: 'Ask', zh: '我该怎么问', short: '怎么问' },
  { key: 'hear', num: '03', en: 'Listen', zh: '别人怎么说', short: '别人说' },
  { key: 'conversations', num: '04', en: 'Talk', zh: '真实对话', short: '对话' },
  { key: 'problems', num: '05', en: 'Fix', zh: '特殊情况', short: '特殊' }
];

const FEATURED = ['airport', 'hotel', 'restaurant'];

const ICONS = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.4v13.2L19 12z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.5 5h3.2v14H7.5zM13.3 5h3.2v14h-3.2z"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.8 5.6h1.9v12.8H6.8zM19 5.9v12.2L9.6 12z"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.3 5.6h1.9v12.8h-1.9zM5 5.9v12.2L14.4 12z"/></svg>',
  loop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5A3.5 3.5 0 017.5 6h9"/><path d="M14 3.6L17 6l-3 2.4"/><path d="M20 14.5a3.5 3.5 0 01-3.5 3.5h-9"/><path d="M10 20.4L7 18l3-2.4"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13"/><path d="M12.5 6.5L19 12l-6.5 5.5"/></svg>'
};

const SPEAKER_LABEL = { traveler: '旅客', staff: '工作人员', system: '广播' };
const VOICE_BY_SPEAKER = { traveler: 'A', staff: 'B', system: 'B' };

const TYPE_LABEL = {
  question: '提问', answer: '回答', statement: '陈述', instruction: '指示',
  announcement: '广播', explanation: '解释', warning: '提醒'
};

const NEED_LABEL = { respond: '需要回应', understand: '听懂即可' };
const KIND_LABEL = { describe: '描述问题', request: '请求帮助', explain: '解释说明', ask: '追问', respond: '回应', strategy: '策略' };
const STATIC_PLAYBACK_RATE = { '-25%': 0.75, '-10%': 0.9, '+0%': 1, '+10%': 1.1, '+25%': 1.25 };
const RATES = ['-25%', '-10%', '+0%', '+10%', '+25%'];

const state = {
  data: null,
  scene: null,
  moduleKey: 'say',
  rate: '+0%',
  volume: 1,
  showEn: true,
  showZh: true,
  staticMode: false,
  activeAudio: null,
  players: new Map(),
  flow: null,
  toastTimer: null
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

document.addEventListener('DOMContentLoaded', init);

async function init() {
  if (window.TRAVEL_DATA && window.TRAVEL_DATA.scenes) {
    state.data = window.TRAVEL_DATA;
  } else {
    try {
      const response = await fetch('data/scenes.json', { cache: 'no-store' });
      if (!response.ok) throw new Error(`内容文件加载失败（${response.status}）`);
      state.data = await response.json();
    } catch (error) {
      showFatal(error.message);
      return;
    }
  }

  await detectRuntimeMode();
  loadPrefs();
  ensureGlobalUI();
  bindGlobalEvents();

  if (state.staticMode) {
    const button = $('#batchBtn');
    if (button) {
      button.disabled = true;
      button.style.opacity = '0.4';
      button.title = '静态打开模式使用预置音频，无需联网生成';
    }
  }

  render();
  window.addEventListener('hashchange', render);
}

async function detectRuntimeMode() {
  if (window.TRAVEL_RUNTIME === 'static') {
    state.staticMode = true;
    return;
  }
  if (location.protocol === 'file:' || location.pathname.includes('/static-html/')) {
    state.staticMode = true;
    return;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const response = await fetch('/api/health', { signal: controller.signal });
    if (!response.ok) throw new Error('API unavailable');
    const payload = await response.json();
    if (!payload.ok) throw new Error('API unhealthy');
    state.staticMode = false;
  } catch (error) {
    state.staticMode = true;
  } finally {
    clearTimeout(timer);
  }
}

function loadPrefs() {
  try {
    const prefs = JSON.parse(localStorage.getItem('travel-english-prefs') || '{}');
    if (prefs.rate && RATES.includes(prefs.rate)) state.rate = prefs.rate;
    if (typeof prefs.volume === 'number') state.volume = Math.min(1, Math.max(0, prefs.volume));
    if (typeof prefs.showEn === 'boolean') state.showEn = prefs.showEn;
    if (typeof prefs.showZh === 'boolean') state.showZh = prefs.showZh;
    if (!state.showEn && !state.showZh) state.showEn = true;
  } catch (error) {
    // Ignore invalid stored preferences.
  }
  document.body.classList.toggle('hide-en', !state.showEn);
  document.body.classList.toggle('hide-zh', !state.showZh);
}

function savePrefs() {
  try {
    localStorage.setItem('travel-english-prefs', JSON.stringify({
      rate: state.rate,
      volume: state.volume,
      showEn: state.showEn,
      showZh: state.showZh
    }));
  } catch (error) {
    // Storage may be unavailable; learning content still works.
  }
}

function ensureGlobalUI() {
  if (!$('#toast')) {
    const toast = document.createElement('div');
    toast.id = 'toast';
    toast.className = 'toast';
    document.body.appendChild(toast);
  }

  if (!$('#batchDialog')) {
    const dialog = document.createElement('dialog');
    dialog.id = 'batchDialog';
    dialog.className = 'modal';
    dialog.innerHTML = `
      <div class="modal-inner">
        <h2>批量生成音频</h2>
        <p>按当前内容一次性生成并缓存。已缓存的自动跳过。</p>
        <label>生成范围<select id="batchScope"></select></label>
        <label>语速<select id="batchRate"></select></label>
        <div class="modal-actions">
          <button class="btn ghost" type="button" id="batchCancel">取消</button>
          <button class="btn primary" type="button" id="batchStart">开始生成</button>
        </div>
        <div class="modal-result" id="batchResult"></div>
      </div>
    `;
    document.body.appendChild(dialog);
  }

  const rateSelect = $('#batchRate');
  if (rateSelect && !rateSelect.options.length) {
    rateSelect.innerHTML = state.data.meta.rates
      .map(r => `<option value="${esc(r.value)}">${esc(r.label)}（${esc(r.value)}）</option>`)
      .join('');
  }
}

/* ---------- routing ---------- */

function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const parts = raw.split('/').filter(Boolean);
  if (!parts.length) return { page: 'home' };
  const scene = state.data.scenes.find(item => item.id === parts[0]);
  if (!scene) return { page: 'home' };
  const moduleKey = MODULES.some(m => m.key === parts[1]) ? parts[1] : 'say';
  return { page: 'scene', scene, moduleKey };
}

function navigate(sceneId, moduleKey) {
  const next = moduleKey ? `#/${sceneId}/${moduleKey}` : `#/${sceneId}`;
  if (location.hash === next) return;
  location.hash = next;
}

function render() {
  stopAllPlayers();
  stopSingleAudio();

  const route = parseRoute();
  const wasScene = state.scene;

  if (route.page === 'home') {
    state.scene = null;
    state.moduleKey = 'say';
    renderSidebar(null, null);
    renderHome();
    document.title = '旅游英语 · Travel English';
    const title = $('#tbTitle');
    if (title) title.textContent = 'Travel English';
  } else {
    state.scene = route.scene;
    state.moduleKey = route.moduleKey;
    renderSidebar(route.scene.id, route.moduleKey);
    renderScene(route.scene, route.moduleKey);
    document.title = `${route.scene.title.en} · 旅游英语`;
    const title = $('#tbTitle');
    if (title) {
      title.innerHTML = `${esc(route.scene.title.en)} <span>${esc(route.scene.title.zh)}</span>`;
    }
  }

  if (!wasScene || wasScene.id !== (state.scene && state.scene.id) || route.page === 'home') {
    window.scrollTo({ top: 0 });
  }
  closeSidebar();
}

/* ---------- sidebar ---------- */

function renderSidebar(activeSceneId, activeModule) {
  const nav = $('#sbNav');
  if (!nav) return;

  const scenes = state.data.scenes.map((scene, index) => `
    <a class="sb-item" href="#/${esc(scene.id)}" ${scene.id === activeSceneId ? 'aria-current="true"' : ''}>
      <span class="n">${pad2(index + 1)}</span>
      <span class="t">${esc(scene.title.en)}</span>
      <span class="zh">${esc(scene.title.zh)}</span>
    </a>
  `).join('');

  const modules = activeSceneId ? `
    <div class="sb-group">
      <h2>Modules</h2>
      ${MODULES.map(module => `
        <a class="sb-item" href="#/${esc(activeSceneId)}/${module.key}" ${module.key === activeModule ? 'aria-current="true"' : ''}>
          <span class="n">${module.num}</span>
          <span class="t">${module.zh}</span>
        </a>
      `).join('')}
    </div>
  ` : '';

  nav.innerHTML = `
    <div class="sb-group">
      <h2>Scenes</h2>
      ${scenes}
    </div>
    ${modules}
  `;
}

function openSidebar() {
  $('#sidebar').classList.add('open');
  const scrim = $('#scrim');
  if (scrim) {
    scrim.hidden = false;
    requestAnimationFrame(() => scrim.classList.add('show'));
  }
}

function closeSidebar() {
  const sidebar = $('#sidebar');
  if (sidebar) sidebar.classList.remove('open');
  const scrim = $('#scrim');
  if (scrim) {
    scrim.classList.remove('show');
    setTimeout(() => { if (!scrim.classList.contains('show')) scrim.hidden = true; }, 280);
  }
}

/* ---------- home ---------- */

function renderHome() {
  const scenes = state.data.scenes;
  const featured = FEATURED
    .map(id => scenes.find(scene => scene.id === id))
    .filter(Boolean);

  const pill = featured.map((scene, index) => `
    <a href="#/${esc(scene.id)}" data-hero-scene="${esc(scene.id)}">
      <span class="p-n">${pad2(scenes.indexOf(scene) + 1)}</span>
      <span class="p-l">${esc(scene.title.en)}</span>
    </a>
  `).join('');

  const cards = scenes.map((scene, index) => `
    <a class="scard glow" href="#/${esc(scene.id)}" data-scene="${esc(scene.id)}">
      <span class="wm" aria-hidden="true">${pad2(index + 1)}</span>
      ${scene.status === 'draft' ? '<span class="draft">扩充中</span>' : ''}
      <span class="scard-body">
        <span>
          <span class="cn">${pad2(index + 1)}</span>
          <h3>${esc(scene.title.en)}</h3>
          <span class="sub">${esc(scene.title.zh)}</span>
        </span>
        <span class="go">${ICONS.arrow}</span>
      </span>
    </a>
  `).join('');

  const view = $('#view');
  view.innerHTML = `
    <div class="page-head">
      <p class="eyebrow">Travel English <i>/</i> A1–A2</p>
      <h1>Say it. Ask it. <em>Hear it.</em></h1>
      <p class="lede">八个真实旅行场景。每个场景拆成五步：怎么开口、怎么提问、对方会说什么、一段完整对话、出问题怎么办。</p>
    </div>

    <section class="hero glow" id="hero" data-scene="${esc(featured[0] ? featured[0].id : 'airport')}">
      <span class="wm" id="heroWm" aria-hidden="true">${pad2(featured[0] ? scenes.indexOf(featured[0]) + 1 : 1)}</span>
      <div class="hero-cap">
        <span>Featured</span>
        <span class="tag">五步 / 场景</span>
      </div>
      <div class="hero-text">
        <h2 id="heroTitle">${esc(featured[0] ? featured[0].title.en : 'Airport')}</h2>
        <p id="heroZh">${esc(featured[0] ? featured[0].title.zh : '机场')}</p>
      </div>
      <nav class="pill" id="heroPill" aria-label="推荐场景">${pill}</nav>
    </section>

    <section class="settings" aria-label="播放设置">
      <div class="set">
        <div class="set-head"><span>语速</span><b id="rateOut"></b></div>
        <input type="range" id="rateRange" min="0" max="4" step="1" value="2" aria-label="语速">
      </div>
      <div class="set">
        <div class="set-head"><span>音量</span><b id="volOut"></b></div>
        <input type="range" id="volRange" min="0" max="100" step="1" value="100" aria-label="音量">
      </div>
      <div class="set">
        <div class="set-head"><span>字幕</span><b id="langOut"></b></div>
        <div class="seg" id="langSeg" role="group" aria-label="字幕">
          <button type="button" data-lang="both">英 + 中</button>
          <button type="button" data-lang="en">仅英</button>
          <button type="button" data-lang="zh">仅中</button>
        </div>
      </div>
    </section>

    <div class="sec-head">
      <h2>Scenes</h2>
      <span>${pad2(scenes.length)} 场景</span>
    </div>
    <div class="scene-grid">${cards}</div>
  `;

  bindSettings();
  bindHero();
}

function bindHero() {
  const hero = $('#hero');
  const pill = $('#heroPill');
  if (!hero || !pill) return;

  const paint = sceneId => {
    const scene = state.data.scenes.find(item => item.id === sceneId);
    if (!scene) return;
    hero.dataset.scene = sceneId;
    $('#heroTitle').textContent = scene.title.en;
    $('#heroZh').textContent = scene.title.zh;
    const wm = $('#heroWm');
    if (wm) wm.textContent = pad2(state.data.scenes.indexOf(scene) + 1);
  };

  pill.addEventListener('pointerover', event => {
    const link = event.target.closest('[data-hero-scene]');
    if (link) paint(link.dataset.heroScene);
  });

  pill.addEventListener('pointermove', event => {
    const rect = pill.getBoundingClientRect();
    pill.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    pill.style.setProperty('--my', `${event.clientY - rect.top}px`);
  });
}

function bindSettings() {
  const rateRange = $('#rateRange');
  const volRange = $('#volRange');
  const langSeg = $('#langSeg');

  const paintRate = () => {
    const index = Math.max(0, RATES.indexOf(state.rate));
    if (rateRange) {
      rateRange.value = String(index);
      rateRange.style.setProperty('--pct', `${(index / (RATES.length - 1)) * 100}%`);
    }
    const out = $('#rateOut');
    if (out) out.textContent = `${STATIC_PLAYBACK_RATE[state.rate] || 1}×`;
  };

  const paintVol = () => {
    if (volRange) {
      volRange.value = String(Math.round(state.volume * 100));
      volRange.style.setProperty('--pct', `${Math.round(state.volume * 100)}%`);
    }
    const out = $('#volOut');
    if (out) out.textContent = `${Math.round(state.volume * 100)}`;
  };

  const paintLang = () => {
    const key = state.showEn && state.showZh ? 'both' : (state.showEn ? 'en' : 'zh');
    $$('button', langSeg).forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.lang === key));
    });
    const out = $('#langOut');
    if (out) out.textContent = key === 'both' ? '双语' : (key === 'en' ? '英文' : '中文');
  };

  paintRate();
  paintVol();
  paintLang();

  if (rateRange) {
    rateRange.addEventListener('input', event => {
      state.rate = RATES[Number(event.target.value)] || '+0%';
      paintRate();
      savePrefs();
      state.players.forEach(player => player.applyRate());
      if (state.flow) state.flow.applyRate();
    });
  }

  if (volRange) {
    volRange.addEventListener('input', event => {
      state.volume = Number(event.target.value) / 100;
      paintVol();
      savePrefs();
      applyVolume();
    });
  }

  if (langSeg) {
    langSeg.addEventListener('click', event => {
      const button = event.target.closest('[data-lang]');
      if (!button) return;
      const key = button.dataset.lang;
      state.showEn = key !== 'zh';
      state.showZh = key !== 'en';
      document.body.classList.toggle('hide-en', !state.showEn);
      document.body.classList.toggle('hide-zh', !state.showZh);
      paintLang();
      savePrefs();
    });
  }
}

function applyVolume() {
  if (state.activeAudio) state.activeAudio.volume = state.volume;
  state.players.forEach(player => {
    if (player.audio) player.audio.volume = state.volume;
  });
  if (state.flow && state.flow.audio) state.flow.audio.volume = state.volume;
}

/* ---------- scene ---------- */

function countItems(scene) {
  const m = scene.modules;
  const groupCount = key => (m[key] && m[key].groups || []).reduce((sum, group) => sum + group.items.length, 0);
  const turns = (m.conversations && m.conversations.items || []).reduce((sum, conv) => sum + conv.turns.length, 0);
  return {
    say: groupCount('say'),
    ask: groupCount('ask'),
    hear: groupCount('hear'),
    talks: (m.conversations && m.conversations.items || []).length,
    talkTurns: turns,
    problems: groupCount('problems')
  };
}

function moduleTotal(scene, key) {
  const counts = countItems(scene);
  if (key === 'say') return counts.say;
  if (key === 'ask') return counts.ask;
  if (key === 'hear') return counts.hear;
  if (key === 'conversations') return counts.talkTurns;
  return counts.problems;
}

function renderScene(scene, moduleKey) {
  const index = state.data.scenes.findIndex(item => item.id === scene.id);
  const counts = countItems(scene);
  const activeModule = MODULES.find(m => m.key === moduleKey) || MODULES[0];

  const tabs = MODULES.map(module => `
    <button type="button" role="tab" data-module-key="${module.key}"
      aria-selected="${module.key === moduleKey}">
      <span class="n">${module.num}</span>${module.short}
    </button>
  `).join('');

  const body = renderModule(scene, activeModule);

  const view = $('#view');
  view.innerHTML = `
    <div class="page-head">
      <p class="eyebrow">Scene ${pad2(index + 1)} <i>/</i> ${esc(scene.title.en)}</p>
      <h1>${esc(scene.title.en)} <em>${esc(scene.title.zh)}</em></h1>
      <p class="lede">${esc(scene.summary || scene.hint || '')}</p>
    </div>

    <section class="hero glow scene-hero" data-scene="${esc(scene.id)}">
      <span class="wm" aria-hidden="true">${pad2(index + 1)}</span>
      <div class="hero-cap">
        <span>${esc(scene.title.zh)}</span>
        <span class="tag">${scene.status === 'draft' ? '扩充中' : '完整内容'}</span>
      </div>
      <div class="hero-text">
        <h2>${counts.say + counts.ask + counts.hear + counts.talkTurns + counts.problems} 句</h2>
        <p>表达 ${counts.say} · 问法 ${counts.ask} · 听力 ${counts.hear} · 对话 ${counts.talkTurns} · 特殊 ${counts.problems}</p>
      </div>
    </section>

    <div class="tabs-row">
      <div class="tabs" role="tablist" aria-label="模块">${tabs}</div>
    </div>

    <div class="module-panel" data-module="${activeModule.key}" role="tabpanel">${body}</div>
    <div id="flowArea"></div>
  `;

  bindScene();
  mountConversationPlayers(scene);
  mountFlow(scene, activeModule);
  if (state.staticMode) setAudioStatus('预置音频');
  window.scrollTo({ top: 0 });
}

function renderModule(scene, module) {
  const m = scene.modules[module.key];
  let body = '';

  if (module.key === 'say' || module.key === 'ask') {
    body = (m.groups || []).map(group => renderTextGroup({
      sceneId: scene.id,
      moduleKey: module.key,
      group,
      title: group.intent || group.purpose,
      renderItem: (item, voice, id) => renderPhrase(item, voice, id)
    })).join('');
  } else if (module.key === 'hear') {
    body = (m.groups || []).map(group => renderTextGroup({
      sceneId: scene.id,
      moduleKey: module.key,
      group,
      title: group.topic,
      renderItem: (item, voice, id) => renderHearItem(item, voice, id)
    })).join('');
  } else if (module.key === 'conversations') {
    body = (m.items || []).map((conv, index) => renderConversation(scene.id, conv, index)).join('');
  } else if (module.key === 'problems') {
    body = (m.groups || []).map(group => renderTextGroup({
      sceneId: scene.id,
      moduleKey: module.key,
      group,
      title: group.problem,
      renderItem: (item, voice, id) => renderProblemItem(item, voice, id)
    })).join('');
  }

  if (!body) body = '<div class="empty-note">该模块内容正在扩充中，其他模块可正常使用。</div>';
  return body;
}

function renderTextGroup({ sceneId, moduleKey, group, title, renderItem }) {
  const sorted = sortItems(group.items);
  const voice = moduleKey === 'hear' ? 'B' : 'A';

  const renderOne = item => {
    const globalIndex = group.items.indexOf(item);
    const id = `${sceneId}.${moduleKey}.${group.id}.${globalIndex}`;
    return renderItem(item, voice, id);
  };

  return `
    <section class="group">
      <header class="group-head">
        <h3>${esc(title)}</h3>
        <span class="count">${pad2(sorted.length)}</span>
      </header>
      <div class="group-body">${sorted.map(renderOne).join('')}</div>
    </section>
  `;
}

function sortItems(items) {
  return [...items].sort((a, b) => {
    const recommended = Number(Boolean(b.recommended)) - Number(Boolean(a.recommended));
    if (recommended) return recommended;
    const simple = Number(Boolean(b.simple)) - Number(Boolean(a.simple));
    if (simple) return simple;
    return (a.priority === 'learn' ? 0 : 1) - (b.priority === 'learn' ? 0 : 1);
  });
}

function audioAttrs(text, voice, id) {
  return `data-speak="${esc(text)}" data-voice="${esc(voice)}" data-item="${esc(id)}"`;
}

function marks(item, extra = '', hidePriority = false) {
  const out = [];
  if (item.recommended) out.push('<span class="best">最推荐</span>');
  if (item.simple) out.push('<span>最简</span>');
  if (!hidePriority && item.priority !== 'learn') out.push('<span>听懂即可</span>');
  if (extra) out.push(extra);
  if (!out.length) return '';
  return `<span class="marks">${out.join('<span class="sep">/</span>')}</span>`;
}

function renderPhrase(item, voice, id) {
  return `
    <div class="phrase ${item.recommended ? 'is-recommended' : ''}">
      <button class="ic" type="button" ${audioAttrs(item.en, voice, id)} aria-label="播放" title="播放">${ICONS.play}</button>
      <div class="phrase-text">
        <div class="en-text" ${audioAttrs(item.en, voice, id)}>${esc(item.en)}</div>
        <div class="zh-text">${esc(item.zh)}</div>
        ${item.tip ? `<div class="phrase-tip">${esc(item.tip)}</div>` : ''}
      </div>
      ${marks(item)}
    </div>
  `;
}

function renderHearItem(item, voice, id) {
  const extra = [
    item.type ? `<span>${TYPE_LABEL[item.type] || item.type}</span>` : '',
    item.need ? `<span>${NEED_LABEL[item.need] || item.need}</span>` : ''
  ].filter(Boolean).join('<span class="sep">/</span>');

  const keywords = (item.keywords || []).map((keyword, index) => `
    <button class="keyword" type="button" ${audioAttrs(keyword.en, voice, `${id}.kw.${index}`)} title="播放 ${esc(keyword.en)}">
      <span class="en-text">${esc(keyword.en)}</span>
      <span class="zh-text">${esc(keyword.zh)}</span>
    </button>
  `).join('');

  return `
    <div class="phrase ${item.recommended ? 'is-recommended' : ''}">
      <button class="ic" type="button" ${audioAttrs(item.en, voice, id)} aria-label="播放" title="播放">${ICONS.play}</button>
      <div class="phrase-text">
        <div class="en-text" ${audioAttrs(item.en, voice, id)}>${esc(item.en)}</div>
        <div class="zh-text">${esc(item.zh)}</div>
        ${keywords ? `<div class="keywords">${keywords}</div>` : ''}
        ${item.tip ? `<div class="phrase-tip">${esc(item.tip)}</div>` : ''}
      </div>
      ${marks(item, extra, true)}
    </div>
  `;
}

function renderProblemItem(item, voice, id) {
  const extra = item.kind ? `<span>${KIND_LABEL[item.kind] || item.kind}</span>` : '';
  return `
    <div class="phrase ${item.recommended ? 'is-recommended' : ''}">
      <button class="ic" type="button" ${audioAttrs(item.en, voice, id)} aria-label="播放" title="播放">${ICONS.play}</button>
      <div class="phrase-text">
        <div class="en-text" ${audioAttrs(item.en, voice, id)}>${esc(item.en)}</div>
        <div class="zh-text">${esc(item.zh)}</div>
        ${item.tip ? `<div class="phrase-tip">${esc(item.tip)}</div>` : ''}
      </div>
      ${marks(item, extra)}
    </div>
  `;
}

function renderConversation(sceneId, conv, index) {
  const convId = `${sceneId}.conv.${conv.id}`;
  const turns = conv.turns.map((turn, i) => {
    const voice = VOICE_BY_SPEAKER[turn.speaker] || 'B';
    const turnId = `${convId}.${i}`;
    return `
      <div class="turn ${turn.speaker}" data-turn-id="${esc(turnId)}">
        <div class="turn-head">
          <button class="ic" type="button" data-player-action="jump" data-turn-index="${i}" aria-label="从这句播放" title="从这句播放">${ICONS.play}</button>
          <span>${esc(SPEAKER_LABEL[turn.speaker] || turn.speaker)}</span>
        </div>
        <div class="bubble">
          <div class="en-text" ${audioAttrs(turn.en, voice, turnId)}>${esc(turn.en)}</div>
          <div class="zh-text">${esc(turn.zh)}</div>
        </div>
      </div>
    `;
  }).join('');

  return `
    <article class="conv" data-conv-id="${esc(convId)}">
      <header class="conv-head">
        <h3>${pad2(index + 1)} · ${esc(conv.title)}</h3>
        <span class="situ">${esc(conv.situation)}</span>
      </header>
      <div class="turns">${turns}</div>
      <div class="dock">
        <button class="ic primary" type="button" data-player-action="toggle" aria-label="整段播放" title="整段播放">${ICONS.play}</button>
        <button class="ic" type="button" data-player-action="prev" aria-label="上一句" title="上一句">${ICONS.prev}</button>
        <button class="ic" type="button" data-player-action="next" aria-label="下一句" title="下一句">${ICONS.next}</button>
        <button class="ic" type="button" data-player-action="loop" aria-label="循环" title="循环" aria-pressed="false">${ICONS.loop}</button>
        <span class="status" data-player-status="${esc(convId)}">01 / ${pad2(conv.turns.length)}</span>
      </div>
    </article>
  `;
}

function bindScene() {
  const tabs = $$('.tabs [data-module-key]');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => navigate(state.scene.id, tab.dataset.moduleKey));
  });
}

/* ---------- module flow (continuous listening) ---------- */

function mountFlow(scene, module) {
  const area = $('#flowArea');
  if (!area) return;

  if (module.key === 'conversations') {
    state.flow = null;
    return;
  }

  const entries = $$('.module-panel [data-speak].en-text')
    .filter(element => !element.closest('.keywords'))
    .map(element => ({
      text: element.dataset.speak,
      voice: element.dataset.voice || 'A',
      id: element.dataset.item || ''
    }));

  if (entries.length < 2) {
    state.flow = null;
    return;
  }

  area.innerHTML = `
    <div class="dock flowdock" id="flowDock">
      <button class="ic primary" type="button" data-flow-action="toggle" aria-label="连续播放本模块" title="连续播放本模块">${ICONS.play}</button>
      <button class="ic" type="button" data-flow-action="prev" aria-label="上一句" title="上一句">${ICONS.prev}</button>
      <button class="ic" type="button" data-flow-action="next" aria-label="下一句" title="下一句">${ICONS.next}</button>
      <button class="ic" type="button" data-flow-action="loop" aria-label="循环" title="循环" aria-pressed="false">${ICONS.loop}</button>
      <span class="status" data-flow-status>01 / ${pad2(entries.length)}</span>
    </div>
  `;

  state.flow = new FlowPlayer(entries, $('#flowDock'));
}

class FlowPlayer {
  constructor(entries, root) {
    this.entries = entries;
    this.root = root;
    this.index = 0;
    this.audio = null;
    this.token = 0;
    this.loop = false;
    this.playing = false;

    root.addEventListener('click', event => {
      const button = event.target.closest('[data-flow-action]');
      if (!button) return;
      event.stopPropagation();
      this.handle(button.dataset.flowAction);
    });
  }

  handle(action) {
    if (action === 'toggle') this.toggle();
    else if (action === 'prev') this.play(Math.max(0, this.index - 1));
    else if (action === 'next') this.play(Math.min(this.entries.length - 1, this.index + 1));
    else if (action === 'loop') {
      this.loop = !this.loop;
      this.render();
    }
  }

  toggle() {
    if (this.playing) {
      this.pause();
      return;
    }
    if (this.audio && this.audio.paused && this.audio.currentTime > 0 && !this.audio.ended) {
      this.audio.play().then(() => {
        this.playing = true;
        this.render();
      }).catch(() => this.fail());
      return;
    }
    this.play(this.index);
  }

  async play(index = this.index) {
    stopAllPlayers('__flow__');
    stopSingleAudio();

    this.index = Math.max(0, Math.min(index, this.entries.length - 1));
    const token = ++this.token;
    if (this.audio) {
      this.audio.pause();
      this.audio = null;
    }

    const entry = this.entries[this.index];
    const audio = createAudio(entry.text, entry.voice, state.rate, entry.id);
    this.audio = audio;
    this.render();

    audio.onended = () => {
      if (token !== this.token) return;
      if (this.index < this.entries.length - 1) this.play(this.index + 1);
      else if (this.loop) this.play(0);
      else {
        this.playing = false;
        this.render();
      }
    };
    audio.onerror = () => {
      if (token === this.token) this.fail();
    };

    try {
      await audio.play();
      if (token !== this.token) return;
      this.playing = true;
      this.render();
    } catch (error) {
      if (token === this.token) this.fail();
    }
  }

  pause() {
    if (!this.audio) return;
    this.audio.pause();
    this.playing = false;
    this.render();
  }

  stop() {
    this.token += 1;
    if (this.audio) {
      this.audio.pause();
      this.audio = null;
    }
    this.playing = false;
    if (this.root) this.render();
  }

  applyRate() {
    this.stop();
  }

  fail() {
    this.playing = false;
    this.render();
    toast(audioErrorText(), 'error');
  }

  render() {
    if (!this.root) return;
    const toggle = $('[data-flow-action="toggle"]', this.root);
    if (toggle) {
      const label = this.playing ? '暂停' : '连续播放本模块';
      toggle.innerHTML = this.playing ? ICONS.pause : ICONS.play;
      toggle.setAttribute('aria-label', label);
      toggle.title = label;
    }
    const loop = $('[data-flow-action="loop"]', this.root);
    if (loop) loop.setAttribute('aria-pressed', String(this.loop));
    const status = $('[data-flow-status]', this.root);
    if (status) status.textContent = `${pad2(this.index + 1)} / ${pad2(this.entries.length)}`;
  }
}

/* ---------- conversation player ---------- */

function mountConversationPlayers(scene) {
  state.players.clear();
  (scene.modules.conversations.items || []).forEach(conv => {
    const id = `${scene.id}.conv.${conv.id}`;
    const card = $$('.conv').find(element => element.dataset.convId === id);
    if (card) state.players.set(id, new ConversationPlayer(id, conv, card));
  });
}

class ConversationPlayer {
  constructor(id, conv, root) {
    this.id = id;
    this.conv = conv;
    this.root = root;
    this.turns = conv.turns;
    this.turnEls = $$('.turn', root);
    this.statusEl = $$('[data-player-status]', root).find(element => element.dataset.playerStatus === id);
    this.index = 0;
    this.audio = null;
    this.token = 0;
    this.loop = false;
    this.playing = false;
    this.failed = false;
    this.render();
  }

  handle(action) {
    if (action === 'toggle') this.toggle();
    else if (action === 'pause') this.pause();
    else if (action === 'prev') this.play(Math.max(0, this.index - 1));
    else if (action === 'next') this.play(Math.min(this.turns.length - 1, this.index + 1));
    else if (action === 'jump') this.play(this.index);
    else if (action === 'loop') {
      this.loop = !this.loop;
      this.render();
    }
  }

  async toggle() {
    if (this.playing) {
      this.pause();
      return;
    }
    if (this.audio && this.audio.paused && this.audio.currentTime > 0 && !this.audio.ended) {
      try {
        await this.audio.play();
        this.playing = true;
        this.failed = false;
        this.render();
      } catch (error) {
        this.fail();
      }
      return;
    }
    this.play(this.index);
  }

  async play(index = this.index) {
    stopAllPlayers(this.id);
    stopSingleAudio();

    this.index = Math.max(0, Math.min(index, this.turns.length - 1));
    const token = ++this.token;
    if (this.audio) {
      this.audio.pause();
      this.audio = null;
    }

    const turn = this.turns[this.index];
    const voice = VOICE_BY_SPEAKER[turn.speaker] || 'B';
    const turnId = `${this.id}.${this.index}`;
    const audio = createAudio(turn.en, voice, state.rate, turnId);
    this.audio = audio;
    this.failed = false;
    this.render();

    audio.onended = () => {
      if (token !== this.token) return;
      if (this.index < this.turns.length - 1) {
        this.index += 1;
        this.play(this.index);
      } else if (this.loop) {
        this.index = 0;
        this.play(0);
      } else {
        this.playing = false;
        this.render();
      }
    };

    audio.onerror = () => {
      if (token === this.token) this.fail();
    };

    try {
      await audio.play();
      if (token !== this.token) return;
      this.playing = true;
      this.render();
    } catch (error) {
      if (token === this.token) this.fail();
    }
  }

  pause() {
    if (!this.audio) return;
    this.audio.pause();
    this.playing = false;
    this.render();
  }

  stop() {
    this.token += 1;
    if (this.audio) {
      this.audio.pause();
      this.audio = null;
    }
    this.playing = false;
    this.failed = false;
    this.render();
  }

  applyRate() {
    this.stop();
  }

  fail() {
    this.playing = false;
    this.failed = true;
    this.render();
    toast(audioErrorText(), 'error');
  }

  render() {
    this.turnEls.forEach((element, index) => {
      element.classList.toggle('active', index === this.index && this.playing);
    });

    const toggle = $('[data-player-action="toggle"]', this.root);
    if (toggle) {
      const label = this.playing ? '暂停' : '整段播放';
      toggle.innerHTML = this.playing ? ICONS.pause : ICONS.play;
      toggle.setAttribute('aria-label', label);
      toggle.title = label;
    }

    const loop = $('[data-player-action="loop"]', this.root);
    if (loop) loop.setAttribute('aria-pressed', String(this.loop));

    if (this.statusEl) {
      this.statusEl.textContent = this.failed
        ? `-- / ${pad2(this.turns.length)}`
        : `${pad2(this.index + 1)} / ${pad2(this.turns.length)}`;
    }
  }
}

function stopAllPlayers(exceptId = '') {
  state.players.forEach((player, id) => {
    if (id !== exceptId) player.stop();
  });
  if (state.flow && exceptId !== '__flow__') state.flow.stop();
}

function stopFlow() {
  if (state.flow) state.flow.stop();
}

/* ---------- single phrase playback ---------- */

function playSingle(text, voice, id, trigger) {
  stopAllPlayers();
  stopSingleAudio();
  clearPlayingMarks();
  if (trigger) trigger.classList.add('is-playing');

  const audio = createAudio(text, voice, state.rate, id);
  state.activeAudio = audio;
  setAudioStatus(state.staticMode ? '预置音频' : '加载中');
  audio.onended = () => {
    setAudioStatus('就绪');
    clearPlayingMarks();
  };
  audio.onerror = () => {
    setAudioStatus('音频失败');
    clearPlayingMarks();
    toast(audioErrorText(), 'error');
  };

  audio.play().then(() => {
    setAudioStatus(state.staticMode ? '预置音频播放中' : '播放中');
  }).catch(() => {
    setAudioStatus('音频失败');
    clearPlayingMarks();
    toast(audioErrorText(), 'error');
  });
}

function clearPlayingMarks() {
  $$('.is-playing').forEach(element => element.classList.remove('is-playing'));
}

function stopSingleAudio() {
  if (!state.activeAudio) return;
  state.activeAudio.pause();
  state.activeAudio = null;
  clearPlayingMarks();
  setAudioStatus('就绪');
}

function createAudio(text, voice, rate, id) {
  const audio = new Audio(audioUrl(text, voice, rate, id));
  audio.playbackRate = state.staticMode ? (STATIC_PLAYBACK_RATE[rate] || 1) : 1;
  audio.volume = state.volume;
  return audio;
}

function audioBase() {
  // 部署时指向音频站；直接打开本地文件时退回同目录 audio/。
  if (location.protocol === 'file:') return 'audio/';
  return window.TRAVEL_AUDIO_BASE || 'audio/';
}

function audioUrl(text, voice, rate, id) {
  if (state.staticMode) {
    const map = state.data.audioMap && state.data.audioMap['+0%'];
    const key = id && map ? map[id] : null;
    if (key) return `${audioBase()}${key}.mp3`;
  }
  const params = new URLSearchParams({ text, voice, rate });
  if (id) params.set('id', id);
  return `/api/audio?${params.toString()}`;
}

function audioErrorText() {
  return state.staticMode
    ? '预置音频加载失败，请检查网络后重试。'
    : '音频生成失败，请检查网络连接后重试。其他学习内容不受影响。';
}

function setAudioStatus(text) {
  const dot = $('#audioStatus');
  if (!dot) return;
  let dotState = 'idle';
  if (/失败/.test(text)) dotState = 'error';
  else if (/播放中/.test(text)) dotState = 'play';
  else if (/加载中|生成/.test(text)) dotState = 'busy';
  dot.dataset.state = dotState;
  dot.title = text;
  dot.setAttribute('aria-label', text);
}

/* ---------- global events ---------- */

function bindGlobalEvents() {
  document.addEventListener('click', handleDocumentClick);

  const cancel = $('#batchCancel');
  if (cancel) cancel.addEventListener('click', () => $('#batchDialog').close());

  const start = $('#batchStart');
  if (start) start.addEventListener('click', runBatchGeneration);

  const batch = $('#batchBtn');
  if (batch) batch.addEventListener('click', () => openBatchDialog('all'));

  const menu = $('#menuBtn');
  if (menu) menu.addEventListener('click', openSidebar);

  const close = $('#closeBtn');
  if (close) close.addEventListener('click', closeSidebar);

  const scrim = $('#scrim');
  if (scrim) scrim.addEventListener('click', closeSidebar);

  ['#themeBtn', '#themeBtn2'].forEach(selector => {
    const button = $(selector);
    if (button) button.addEventListener('click', toggleTheme);
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeSidebar();
  });

  document.addEventListener('click', event => {
    if (event.target.closest('.sb-item') && window.innerWidth <= 900) closeSidebar();
  });
}

function toggleTheme() {
  const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem('travel-theme', next);
  } catch (error) {
    // Theme still applies for this session.
  }
}

function handleDocumentClick(event) {
  const playerButton = event.target.closest('[data-player-action]');
  if (playerButton) {
    const card = playerButton.closest('[data-conv-id]');
    if (card) {
      const player = state.players.get(card.dataset.convId);
      if (player) {
        event.preventDefault();
        if (playerButton.dataset.turnIndex !== undefined) {
          player.index = Number(playerButton.dataset.turnIndex);
        }
        player.handle(playerButton.dataset.playerAction);
      }
    }
    return;
  }

  const speakTarget = event.target.closest('[data-speak]');
  if (speakTarget) {
    event.preventDefault();
    playSingle(speakTarget.dataset.speak, speakTarget.dataset.voice || 'A', speakTarget.dataset.item || '', speakTarget.closest('button'));
  }
}

/* ---------- batch ---------- */

function openBatchDialog(defaultScope) {
  const dialog = $('#batchDialog');
  const scope = $('#batchScope');
  const options = [];
  if (defaultScope === 'current' && state.scene) {
    options.push({ value: 'current', label: `当前场景：${state.scene.title.zh}` });
  }
  options.push({ value: 'all', label: '全部场景（含扩充中）' });
  options.push({ value: 'ready', label: '仅完整场景（机场、酒店、餐厅）' });
  scope.innerHTML = options.map(option => `<option value="${option.value}">${esc(option.label)}</option>`).join('');
  scope.value = defaultScope === 'current' && state.scene ? 'current' : 'all';

  $('#batchResult').textContent = '';
  $('#batchStart').disabled = false;
  dialog.showModal();
}

async function runBatchGeneration() {
  const button = $('#batchStart');
  const result = $('#batchResult');
  const scope = $('#batchScope').value;
  const rate = $('#batchRate').value;

  button.disabled = true;
  result.textContent = '生成中，请勿关闭页面。已缓存的音频会自动跳过…';

  const payload = { rates: [rate] };
  if (scope === 'current' && state.scene) payload.sceneId = state.scene.id;
  else if (scope === 'ready') payload.ready = true;
  else payload.all = true;

  try {
    const response = await fetch('/api/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok || data.ok === false) throw new Error(data.error || `批量生成失败（${response.status}）`);

    const lines = [
      `总计：${data.total} 条`,
      `本次生成：${data.generated} 条`,
      `已缓存跳过：${data.cached} 条`,
      `失败：${data.failed} 条`
    ];
    if (data.errors && data.errors.length) {
      lines.push('', '失败示例：');
      data.errors.slice(0, 8).forEach(error => lines.push(`- ${error.id}: ${error.error}`));
    }
    result.textContent = lines.join('\n');
    toast(data.failed ? '批量生成完成，但有部分失败' : '批量生成完成', data.failed ? 'error' : 'success');
  } catch (error) {
    result.textContent = `批量生成失败：${error.message}`;
    toast(error.message, 'error');
  } finally {
    button.disabled = false;
  }
}

/* ---------- misc ---------- */

function rateLabel(value) {
  const rate = state.data.meta.rates.find(item => item.value === value);
  return rate ? rate.label : value;
}

function toast(message, type = 'info') {
  const element = $('#toast');
  if (!element) return;
  element.textContent = message;
  element.className = `toast show ${type}`;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    element.className = 'toast';
  }, 3200);
}

function showFatal(message) {
  const view = $('#view');
  if (!view) return;
  view.innerHTML = `
    <div class="page-head">
      <p class="eyebrow">Error</p>
      <h1>页面加载失败</h1>
      <p class="lede">${esc(message)}</p>
      <p class="lede">请通过本地服务地址打开页面，确保 data/scenes-data.js 与页面在同一目录。</p>
    </div>
  `;
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}
