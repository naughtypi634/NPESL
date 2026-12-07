// Result-oriented runtime verification for the built site.
//
//   node tests/verify_runtime.mjs
//   node tests/verify_runtime.mjs --only phonics
//   node tests/verify_runtime.mjs --skip-pages      # playback only
//   node tests/verify_runtime.mjs --skip-playback   # page crawl only
//
// One headless Edge.  First every page is opened at phone width and checked
// for console errors, failed requests, blank output and horizontal overflow.
// Then each app is driven through a real playback case using the element's own
// declared start/end times, with audio served from build/cloudflare-audio
// instead of the production CDN.  No content counts or pixel snapshots.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readdirSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { launchEdge } from '../tools/edge.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const argOf = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const SITE = resolve(ROOT, argOf('--dir', 'build/cloudflare-site'));
const AUDIO = resolve(ROOT, argOf('--audio', 'build/cloudflare-audio'));
const FALLBACK = argOf('--fallback', null);
const ONLY = argOf('--only', null);
const LIMIT = Number(argOf('--limit', '0')) || 0;
const SKIP_PAGES = args.includes('--skip-pages');
const SKIP_PLAYBACK = args.includes('--skip-playback');
const LOAD_IMAGES = args.includes('--load-images');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const TEXT_EXT = new Set(['.html', '.css', '.js', '.mjs', '.json']);
const AUDIO_PREFIX = 'https://npesl-audio.pages.dev/audio/';
const AUDIO_PREFIX_HTTP = 'http://npesl-audio.pages.dev/audio/';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function listPages(dir, base = '') {
  const out = [];
  for (const entry of readdirSync(join(dir, base), { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...listPages(dir, rel));
    else if (entry.name.endsWith('.html')) out.push(rel);
  }
  return out.sort();
}

const server = createServer(async (req, res) => {
  let rel = decodeURIComponent(req.url.split('?')[0]);
  if (rel.startsWith('/__audio/')) {
    const target = join(AUDIO, 'audio', rel.slice('/__audio/'.length));
    try {
      const buf = await readFile(target);
      res.writeHead(200, {
        'content-type': MIME[extname(target)] || 'application/octet-stream',
        'content-length': buf.length,
      });
      res.end(buf);
      return;
    } catch {
      res.writeHead(404);
      res.end('not found');
      return;
    }
  }
  if (rel.endsWith('/')) rel += 'index.html';
  const candidates = [rel, rel + '.html', rel + '/index.html'];
  for (const base of [SITE, FALLBACK].filter(Boolean)) {
    for (const candidate of candidates) {
      let buf;
      try {
        buf = await readFile(join(base, candidate.replace(/^\/+/, '')));
      } catch {
        continue;
      }
      const type = MIME[extname(candidate)] || 'application/octet-stream';
      if (TEXT_EXT.has(extname(candidate))) {
        let text = buf.toString('utf8');
        text = text.replaceAll(AUDIO_PREFIX, '/__audio/')
          .replaceAll(AUDIO_PREFIX_HTTP, '/__audio/');
        res.writeHead(200, {
          'content-type': type,
          'content-length': Buffer.byteLength(text),
        });
        res.end(text);
        return;
      }
      res.writeHead(200, { 'content-type': type, 'content-length': buf.length });
      res.end(buf);
      return;
    }
  }
  res.writeHead(404);
  res.end('not found');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const edge = await launchEdge({ name: `edge-verify-${process.pid}`, url: 'about:blank' });
const { send, ws } = edge;
const evaluate = edge.evaluate;

let pageErrors = [];
let lastNav = null;
const addError = (message) => {
  if (/favicon\.ico/.test(message)) return;
  if (pageErrors.length < 20) pageErrors.push(message);
};
edge.onEvent((msg) => {
  if (msg.method === 'Page.frameNavigated' && !msg.params.frame.parentId) {
    lastNav = msg.params.frame.url;
  } else if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    addError(`JS ${d.text}: ${d.exception?.description || ''}`);
  } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
    addError(`console ${msg.params.entry.text}`);
  } else if (msg.method === 'Network.loadingFailed') {
    const d = msg.params;
    if (d.errorText && !/ERR_ABORTED|cancelled|ERR_BLOCKED_BY_CLIENT/i.test(d.errorText)) {
      addError(`网络 ${d.errorText} ${d.requestId}`);
    }
  } else if (msg.method === 'Network.responseReceived') {
    const r = msg.params.response;
    if (r.status >= 400) addError(`HTTP ${r.status} ${r.url}`);
  }
});

await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');
await send('Network.enable');
if (!LOAD_IMAGES) {
  // 静态层已经验证每张图片存在；运行时没必要把 1,395 张 webp 全下载一遍。
  // 卡片有固定的 aspect-ratio，屏蔽图片不会改变布局与溢出判断。
  await send('Network.setBlockedURLs', {
    urls: ['*.webp', '*.png', '*.jpg', '*.jpeg', '*.gif', '*.ico'],
  });
}
await send('Emulation.setDeviceMetricsOverride', {
  width: 390, height: 780, deviceScaleFactor: 2, mobile: true,
});

const HOOK = `(() => {
  window.__played = window.__played || [];
  window.__mediaErrors = window.__mediaErrors || [];
  const orig = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    window.__played.push(this);
    window.__lastAudio = this;
    return orig.apply(this, arguments);
  };
  document.addEventListener('error', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'MEDIA' || t.tagName === 'AUDIO')) {
      window.__mediaErrors.push((t.currentSrc || t.src || '') + ' ' + (t.error && t.error.code));
    }
  }, true);
})();`;
await send('Page.addScriptToEvaluateOnNewDocument', { source: HOOK });

async function goto(path) {
  pageErrors = [];
  lastNav = null;
  await send('Page.navigate', { url: BASE + path });
  await sleep(100);
  for (let i = 0; i < 120; i++) {
    try {
      const state = await evaluate('({ ready: document.readyState, url: location.href })');
      // 级别索引页会跳到 /conversation/#a1，不能要求原 pathname。
      if (state.ready === 'complete' && lastNav && lastNav.startsWith(BASE)) break;
      if (state.ready === 'complete' && state.url.startsWith(BASE) && path === '/') break;
    } catch {}
    await sleep(60);
  }
  await sleep(100);
}

const waitFor = async (expression, timeout = 8000) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try {
      if (await evaluate(expression)) return true;
    } catch {}
    await sleep(100);
  }
  return false;
};

const click = (selector) => evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return false;
  el.click();
  return true;
})()`);

const started = (timeout = 10000) => waitFor(
  '!!(window.__lastAudio && !window.__lastAudio.paused'
  + ' && window.__lastAudio.currentTime > 0.03)', timeout);

const audioState = () => evaluate(`(() => {
  const a = window.__lastAudio;
  return a ? {
    t: a.currentTime, paused: a.paused,
    src: a.currentSrc || a.src,
    errors: (window.__mediaErrors || []).slice(-3),
  } : null;
})()`);

// Collocation 专用辅助：每个探针都从干净的浏览/音色状态开始。
// 音频请求可暂停再放行，用来验证加载中取消、切音色和失败重试。
const resetCollocation = async () => {
  await evaluate(`(() => {
    try { sessionStorage.removeItem('pv-index-state-v1'); } catch {}
    try { localStorage.setItem('pv-voice', 'f'); } catch {}
    try { localStorage.setItem('npesl-theme', 'light'); } catch {}
  })()`);
  await goto('/collocation/');
  return waitFor('!!window.__collocation', 3000);
};

const collocationState = () => evaluate('window.__collocation.getState()');

const installCollocationAudioSpy = () => evaluate(`(() => {
  window.__playLog = [];
  window.__pauseCount = 0;
  window.__fetchUrls = [];
  window.__audioFetchResolvers = [];
  window.__playPolicy = 'deferred';
  const realFetch = window.fetch.bind(window);
  window.fetch = function (url, init) {
    if (!init || init.cache !== 'force-cache') {
      window.__fetchUrls.push(String(url));
      return new Promise((resolve, reject) => {
        window.__audioFetchResolvers.push(() => realFetch(url, init).then(resolve, reject));
      });
    }
    return realFetch(url, init);
  };
  const realPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    window.__playLog.push(this.src || this.currentSrc);
    if (window.__playPolicy === 'reject') return Promise.reject(new Error('stub'));
    return realPlay.apply(this, arguments);
  };
  const realPause = HTMLMediaElement.prototype.pause;
  HTMLMediaElement.prototype.pause = function () {
    window.__pauseCount++;
    return realPause.apply(this, arguments);
  };
  return true;
})()`);

const flushCollocationAudio = () => evaluate(`(() => {
  const rs = window.__audioFetchResolvers || [];
  window.__audioFetchResolvers = [];
  rs.forEach((r) => r());
  return true;
})()`);

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(12)} ${detail}`);
}

// ---------------------------------------------------------------- page crawl
// 先跑点读再全站巡检：连续导航两百多页之后，Edge 的媒体播放会退化，
// 播放断言会拿到 null。巡检放最后不影响它自己的 console/溢出检查。
async function crawlPages() {
  const pages = listPages(SITE);
  const slice = LIMIT ? pages.slice(0, LIMIT) : pages;
  let bad = 0;
  for (let i = 0; i < slice.length; i++) {
    const rel = slice[i];
    const pageStart = Date.now();
    await goto('/' + rel);
    const pageMs = Date.now() - pageStart;
    const info = await evaluate(`(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      text: document.body.innerText.trim().length,
      title: document.title,
    }))()`);
    const problems = [];
    if (!info || info.text < 20) problems.push('页面几乎为空');
    if (info && info.overflow > 1) problems.push(`手机宽度横向溢出 ${info.overflow}px`);
    if (pageErrors.length) problems.push(pageErrors.slice(0, 2).join(' | '));
    if (problems.length) {
      bad += 1;
      if (bad <= 12) console.log(`FAIL  page ${rel}  ${problems.join(' | ')}`);
    }
    if (pageMs > 1800) console.log(`… slow ${rel} ${pageMs}ms`);
    if ((i + 1) % 25 === 0) console.log(`… 已检查 ${i + 1}/${slice.length} 页`);
  }
  record('pages', bad === 0, `${slice.length - bad}/${slice.length} 页通过，失败 ${bad}`);
}

// ---------------------------------------------------------------- playback
const probeFailures = [];
async function probe(name, fn) {
  if (ONLY && name !== ONLY) return;
  try {
    const r = await fn();
    record(name, r.ok, r.detail);
    if (!r.ok) probeFailures.push(name);
  } catch (err) {
    const detail = String(err.message || err).replace(/\s+/g, ' ').slice(0, 240);
    record(name, false, detail);
    probeFailures.push(name);
  }
}

async function probePhonics() {
  await goto('/phonics/lessons/01-i.html');
  if (!await click('button.chunk')) return { ok: false, detail: '没有 chunk 按钮' };
  const ok1 = await started();
  const a1 = await audioState();
  const end = await evaluate("parseFloat(document.querySelector('button.chunk')?.dataset.endF) || 0");
  const firstOk = ok1 && a1 && a1.t > 0 && (!end || a1.t <= end + 1.2)
    && (!a1.errors || a1.errors.length === 0);
  await goto('/phonics/lessons/01-i.html');
  await evaluate("document.querySelector('#voiceSeg [data-voice=\"m\"]')?.click()");
  const maleStart = await evaluate(`(() => {
    const b = [...document.querySelectorAll('button.chunk')]
      .find((x) => parseFloat(x.dataset.startM) > 0.1);
    if (!b) return null;
    b.setAttribute('data-probe', '1');
    return parseFloat(b.dataset.startM);
  })()`);
  if (maleStart === null) return { ok: false, detail: '没有男声中段' };
  await click('button.chunk[data-probe="1"]');
  const ok2 = await started();
  const a2 = await audioState();
  const maleOk = ok2 && a2 && /-m\.mp3/.test(a2.src || '') && a2.t >= maleStart - 0.2
    && (!a2.errors || a2.errors.length === 0);
  return {
    ok: firstOk && maleOk,
    detail: `f t=${a1?.t?.toFixed(2)} end=${end} · m t=${a2?.t?.toFixed(2)} want≥${maleStart}`,
  };
}

async function probeIpa() {
  await goto('/ipa/');
  const info = await evaluate(`(() => {
    const b = [...document.querySelectorAll('button.word')]
      .find((x) => parseFloat(x.getAttribute('data-start-f')) > 0
        && parseFloat(x.getAttribute('data-start-m')) > 0);
    if (!b) return null;
    b.setAttribute('data-probe', '1');
    return {
      f: parseFloat(b.getAttribute('data-start-f')),
      m: parseFloat(b.getAttribute('data-start-m')),
    };
  })()`);
  if (!info) return { ok: false, detail: '没有中段录音可点' };
  await click('button.word[data-probe="1"]');
  const ok1 = await started();
  const a1 = await audioState();
  await evaluate(`(() => {
    const b = document.querySelector('button.word[data-probe="1"]');
    const v = b && b.closest('.card')?.querySelector('.voice button[data-voice="m"]');
    if (v) v.click();
  })()`);
  await click('button.word[data-probe="1"]');
  const ok2 = await started();
  const a2 = await audioState();
  const ok = ok1 && ok2 && a1 && a2
    && a1.t >= info.f - 0.2 && a2.t >= info.m - 0.2 && a2.src !== a1.src
    && (!a1.errors || a1.errors.length === 0) && (!a2.errors || a2.errors.length === 0);
  return { ok, detail: `f t=${a1?.t?.toFixed(2)} want≥${info.f} · m t=${a2?.t?.toFixed(2)} want≥${info.m}` };
}

async function probeDrill() {
  await goto('/drill/');
  if (!await waitFor("!!document.querySelector('#gen')", 8000)) {
    return { ok: false, detail: '没有生成按钮' };
  }
  await click('#gen');
  if (!await waitFor("!!document.querySelector('#reveal') && !document.querySelector('#reveal').hidden", 6000)) {
    return { ok: false, detail: '没有显示英文按钮' };
  }
  await click('#reveal');
  if (!await waitFor("!!document.querySelector('#answers .playBtn')", 6000)) {
    return { ok: false, detail: '没有播放按钮' };
  }
  const start = await evaluate(`(() => {
    const b = [...document.querySelectorAll('#answers .playBtn')].pop();
    if (!b) return null;
    b.setAttribute('data-probe', '1');
    const at = parseFloat(b.dataset.start);
    return isFinite(at) ? at : null;
  })()`);
  if (start === null) return { ok: false, detail: '播放按钮没有时间偏移' };
  await click('#answers .playBtn[data-probe="1"]');
  const ok = await started();
  const a = await audioState();
  return {
    ok: ok && a && a.t >= start - 0.2 && (!a.errors || a.errors.length === 0),
    detail: `t=${a?.t?.toFixed(2)} want≥${start}`,
  };
}

async function probeConversationAt(path) {
  await goto(path);
  const info = await evaluate(`(() => {
    const b = [...document.querySelectorAll('.story .s.ktv')]
      .find((x) => parseFloat(x.getAttribute('data-start-f')) > 0);
    if (!b) return null;
    b.setAttribute('data-probe', '1');
    return {
      start: parseFloat(b.getAttribute('data-start-f')),
      end: parseFloat(b.getAttribute('data-end-f')),
      text: b.getAttribute('data-text'),
    };
  })()`);
  if (!info) return { ok: false, detail: '没有逐词句子' };
  await click('.story .s.ktv[data-probe="1"]');
  const okStart = await started(15000);
  const dock = await waitFor("!!document.querySelector('[data-kplayer]')"
    + " && !document.querySelector('[data-kplayer]').hidden", 8000);
  const lit = await waitFor("!!document.querySelector('.story .s.ktv.playing .w.read')", 8000);
  const duration = Math.max(info.end - info.start, 0.4);
  const stopped = await waitFor('!!(window.__lastAudio && window.__lastAudio.paused)',
    Math.ceil(duration / 0.7 * 1000) + 3000);
  const a = await audioState();
  const spanOk = a && a.t >= info.start - 0.2 && a.t <= info.end + 1.2;
  const ok = okStart && dock && lit && stopped && spanOk
    && (!a?.errors || a.errors.length === 0);
  if (await evaluate("!!document.querySelector('[data-kp-close]')")) {
    await click('[data-kp-close]');
  }
  return {
    ok,
    detail: `span=${info.start.toFixed(2)}-${info.end.toFixed(2)} t=${a?.t?.toFixed(2)} `
      + `dock=${dock} word=${lit} stopped=${stopped}`,
  };
}

const probeConversation = () => probeConversationAt('/conversation/a1/01-01-family.html');
const probeEslse = () => probeConversationAt('/conversation/eslse/01-01-family.html');

async function probeConversationLoop() {
  await goto('/conversation/a1/01-01-family.html');
  if (!await click('[data-loop-all]')) return { ok: false, detail: '没有循环朗读' };
  const playing = await waitFor("!!document.querySelector('.story .s.playing')", 15000);
  const first = await evaluate("(document.querySelector('.story .s.playing') || {}).dataset?.text || ''");
  const advanced = await waitFor(`(() => {
    const b = document.querySelector('.story .s.playing');
    return !!(b && b.dataset.text !== ${JSON.stringify(first)});
  })()`, 15000);
  await click('[data-loop-all]');
  const stopped = await waitFor(`(() => {
    const b = document.querySelector('[data-loop-all]');
    return b && b.getAttribute('aria-pressed') === 'false'
      && window.__lastAudio && window.__lastAudio.paused;
  })()`, 3000);
  return { ok: playing && advanced && stopped, detail: `play=${playing} advance=${advanced} stop=${stopped}` };
}

async function probeCollocation() {
  await goto('/collocation/');
  if (!await click('.prow')) return { ok: false, detail: '没有词条行' };
  const hasCard = await waitFor("!!document.querySelector('.card .say')", 5000);
  if (!hasCard) return { ok: false, detail: '卡片没有可播放例句' };
  await click('.card .say');
  const ok = await started(10000);
  await sleep(300);
  const last = await evaluate(`(() => {
    const l = window.__phLast;
    if (!l) return null;
    return { s: l.s, en: l.en, t: l.t, mode: l.mode };
  })()`);
  const a = await audioState();
  const tail = last && isFinite(last.s) && isFinite(last.en)
    ? (last.mode === 'ha' ? (a && a.t) : last.t)
    : (a && a.t);
  const spanOk = !last || !isFinite(last.s) || !isFinite(last.en)
    || (tail >= last.s - 0.3 && tail <= last.en + 1.2);
  return {
    ok: ok && spanOk && (!a?.errors || a.errors.length === 0),
    detail: last ? `span=${last.s?.toFixed(2)}-${last.en?.toFixed(2)} tail=${tail?.toFixed(2)}`
      : `t=${a?.t?.toFixed(2)}`,
  };
}

async function probePhenomena() {
  await goto('/phenomena/01-your-stop-is-next.html');
  const start = await evaluate(`(() => {
    const b = [...document.querySelectorAll('button.line')]
      .find((x) => parseFloat(x.getAttribute('data-start-f')) > 0);
    if (!b) return null;
    b.setAttribute('data-probe', '1');
    return parseFloat(b.getAttribute('data-start-f'));
  })()`);
  if (start === null) return { ok: false, detail: '没有中段句子' };
  await click('button.line[data-probe="1"]');
  const ok = await started(10000);
  const a = await audioState();
  return {
    ok: ok && a && a.t >= start - 0.2 && (!a.errors || a.errors.length === 0),
    detail: `t=${a?.t?.toFixed(2)} want≥${start}`,
  };
}

// 旅行英语：静态音频映射 + 点读。页面不带任何 API 调用，
// 音频来自主站自己的 /travel/audio/<sha256>.mp3。
async function probeTravel() {
  await goto('/travel/#/shopping/hear');
  if (!await waitFor("document.querySelectorAll('.phrase .ic').length > 0", 5000)) {
    return { ok: false, detail: '没有点读按钮' };
  }
  const declared = await evaluate(`(() => {
    const en = document.querySelector('.phrase .en-text');
    return !!en && !!en.dataset.speak && !!en.dataset.voice;
  })()`);
  await click('.phrase .ic');
  const startedOk = await started();
  const a = await audioState();
  const srcOk = !!a && /\/__audio\/travel\/[0-9a-f]{64}\.mp3$/.test(a.src || '');
  const clean = !a || !a.errors || a.errors.length === 0;
  return {
    ok: startedOk && !!a && a.t > 0 && srcOk && declared && clean,
    detail: `t=${a?.t?.toFixed(2)} mp3=${srcOk} speak=${declared}`,
  };
}

async function probeVisualVocabulary() {
  await goto('/visual-vocabulary/body-parts/');
  if (!await click('.card')) return { ok: false, detail: '没有词卡' };
  const ok1 = await started(8000);
  const a1 = await audioState();
  await evaluate("document.querySelector('[data-voice=\"c\"]')?.click()");
  const cards = await evaluate("document.querySelectorAll('.card').length");
  if (cards < 2) return { ok: false, detail: '词卡不足两张' };
  await evaluate("document.querySelectorAll('.card')[1].click()");
  const ok2 = await started(8000);
  const a2 = await audioState();
  const ok = ok1 && ok2 && a1 && a2
    && /\/__audio\/visual-vocabulary\/[^/]+\/h2\//.test(a1.src || '')
    && /\/__audio\/visual-vocabulary\/[^/]+\/c\//.test(a2.src || '')
    && (!a1.errors || a1.errors.length === 0) && (!a2.errors || a2.errors.length === 0);
  return { ok, detail: `h2 t=${a1?.t?.toFixed(2)} · c t=${a2?.t?.toFixed(2)}` };
}

async function probeKaraoke() {
  await goto('/conversation/a1/01-01-family.html');
  const span = await evaluate(`(() => {
    const b = document.querySelector('.story .s.ktv');
    if (!b) return null;
    return {
      start: parseFloat(b.getAttribute('data-start-f')),
      end: parseFloat(b.getAttribute('data-end-f')),
    };
  })()`);
  if (!span) return { ok: false, detail: '没有逐词句子' };
  const target = (span.start + span.end) / 2;
  if (!await click('.story .s.ktv')) return { ok: false, detail: '没有逐词句子' };
  const okStart = await started(12000);
  const dock = await waitFor("!!document.querySelector('[data-kplayer]')"
    + " && !document.querySelector('[data-kplayer]').hidden", 8000);
  const lit = await waitFor("!!document.querySelector('.story .s.ktv.playing .w.read')", 8000);
  await click('[data-kp-toggle]');
  const paused = await waitFor('!!(window.__lastAudio && window.__lastAudio.paused)', 3000);
  const seek = await evaluate(`(() => {
    const r = document.querySelector('[data-kp-range]');
    if (!r) return null;
    r.value = String(Number(r.max) / 2);
    r.dispatchEvent(new Event('input', { bubbles: true }));
    r.dispatchEvent(new Event('change', { bubbles: true }));
    return { max: Number(r.max) };
  })()`);
  await sleep(150);
  const moved = await evaluate('window.__lastAudio ? window.__lastAudio.currentTime : -1');
  await click('[data-kp-toggle]');
  const resumed = await waitFor(`!!(window.__lastAudio && !window.__lastAudio.paused
    && window.__lastAudio.currentTime > ${target + 0.04})`, 3000);
  await click('[data-kp-close]');
  const closed = await waitFor("document.querySelector('[data-kplayer]').hidden", 2000);
  const seekOk = seek && Math.abs(moved - target) < 0.35;
  return {
    ok: okStart && dock && lit && paused && seekOk && resumed && closed,
    detail: `dock=${dock} word=${lit} pause=${paused} seek=${Number(moved).toFixed(2)}/${target.toFixed(2)} `
      + `resume=${resumed} close=${closed}`,
  };
}

async function probeLevels() {
  await goto('/conversation/');
  const path0 = await evaluate('location.pathname');
  const outcomes = [];
  for (const level of ['b1', 'eslse', 'a1']) {
    const r = await evaluate(`(() => {
      const b = document.querySelector('.level[data-level="${level}"]');
      if (!b) return null;
      b.click();
      return {
        hash: location.hash,
        path: location.pathname,
        visible: [...document.querySelectorAll('.level-pane')]
          .filter((p) => !p.hidden).map((p) => p.dataset.level),
        current: (document.querySelector('.level[aria-current="page"]') || {})
          .getAttribute('data-level'),
      };
    })()`);
    if (!r) return { ok: false, detail: `缺少级别 ${level}` };
    if (r.path !== path0 || r.hash !== '#' + level || r.current !== level
      || r.visible.length !== 1 || r.visible[0] !== level) {
      outcomes.push(`${level}:${r.path}${r.hash}/${r.visible.join('')}`);
    }
  }
  return { ok: outcomes.length === 0, detail: outcomes.join(' ') || '三级切换正常' };
}

async function probeZh() {
  await goto('/conversation/a1/01-01-family.html');
  const btn = '[data-zh-for="vocab"]';
  if (!await evaluate(`!!document.querySelector('${btn}')`)) {
    return { ok: false, detail: '没有词汇中文开关' };
  }
  const before = await evaluate("getComputedStyle(document.querySelector('.vocab-zh')).display");
  await click(btn);
  const off = await waitFor("getComputedStyle(document.querySelector('.vocab-zh')).display === 'none'", 2000);
  const pressedOff = await evaluate(`document.querySelector('${btn}').getAttribute('aria-pressed')`);
  await click(btn);
  const on = await waitFor("getComputedStyle(document.querySelector('.vocab-zh')).display !== 'none'", 2000);
  return {
    ok: before !== 'none' && off && pressedOff === 'false' && on,
    detail: `on→${off ? 'off' : '?'} (${pressedOff}) →on=${on}`,
  };
}

async function probeFilters() {
  await goto('/phenomena/');
  const r = await evaluate(`(() => {
    const chip = [...document.querySelectorAll('.chips button[data-cat]')]
      .find((b) => b.getAttribute('data-cat') !== 'all');
    if (!chip) return null;
    const cat = chip.getAttribute('data-cat');
    chip.click();
    const shown = [...document.querySelectorAll('.group')]
      .filter((g) => g.style.display !== 'none').map((g) => g.getAttribute('data-cat'));
    const pressed = (document.querySelector('.chips button[aria-pressed="true"]') || {})
      .getAttribute('data-cat');
    document.querySelector('.chips button[data-cat="all"]').click();
    const restored = [...document.querySelectorAll('.group')]
      .filter((g) => g.style.display !== 'none').length;
    return { cat, shown, pressed, restored, total: document.querySelectorAll('.group').length };
  })()`);
  if (!r) return { ok: false, detail: '没有分类 chip' };
  return {
    ok: r.shown.length === 1 && r.shown[0] === r.cat && r.pressed === r.cat
      && r.restored === r.total,
    detail: `${r.cat}:${r.shown.join('')} restore=${r.restored}/${r.total}`,
  };
}

async function probeOpposites() {
  await goto('/collocation/');
  const pick = await evaluate(`(() => {
    const D = window.COLLOCATION_INDEX;
    if (!D) return null;
    for (let i = 0; i < D.entries.length; i++) {
      if (D.entries[i].opp && D.entries[i].opp.length) {
        return { i, j: D.entries[i].opp[0].i };
      }
    }
    return null;
  })()`);
  if (!pick) return { ok: false, detail: '没有反义数据' };
  await click(`.prow[data-i="${pick.i}"]`);
  const btn = `.card[data-card="${pick.i}"] .opp-btn[data-opp-i="${pick.j}"]`;
  if (!await waitFor(`!!document.querySelector('${btn}')`, 3000)) {
    return { ok: false, detail: '来源卡片没有反义按钮' };
  }
  await click(btn);
  const jumped = await waitFor(
    `!!document.querySelector('.card[data-card="${pick.j}"] [data-opp-return-inline]')`, 4000);
  await click(`.card[data-card="${pick.j}"] [data-opp-return-inline]`);
  const back = await waitFor(`!!document.querySelector('.card[data-card="${pick.i}"]')`, 4000);
  return { ok: jumped && back, detail: `jump=${jumped} back=${back}` };
}

async function probeThemes() {
  const pages = ['/', '/conversation/a1/01-01-family.html', '/collocation/', '/drill/'];
  const broken = [];
  for (const page of pages) {
    for (const theme of ['light', 'dark']) {
      await evaluate(`localStorage.setItem('npesl-theme', ${JSON.stringify(theme)})`);
      await goto(page);
      const info = await evaluate(`({
        theme: document.documentElement.getAttribute('data-theme'),
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      })`);
      if (info.theme !== theme || info.overflow > 1) {
        broken.push(`${page} ${theme}:${info.theme}/${info.overflow}`);
      }
    }
  }
  await evaluate("localStorage.setItem('npesl-theme','light')");
  return { ok: broken.length === 0, detail: broken.join(' ') || '4 页 × 2 主题' };
}

async function probePhonicsPlayAll() {
  await goto('/phonics/lessons/01-i.html');
  if (!await click('#playAll')) return { ok: false, detail: '没有连播按钮' };
  const on = await waitFor("document.querySelector('#playAll')?.getAttribute('aria-pressed') === 'true'", 3000)
    && await started(8000);
  await click('#playAll');
  const off = await waitFor("document.querySelector('#playAll')?.getAttribute('aria-pressed') === 'false'", 3000)
    && await waitFor('!!(window.__lastAudio && window.__lastAudio.paused)', 3000);
  return { ok: on && off, detail: `play=${on} stop=${off}` };
}

async function probePhenomenaPlayAll() {
  await goto('/phenomena/01-your-stop-is-next.html');
  if (!await click('[data-play-all]')) return { ok: false, detail: '没有连播按钮' };
  const on = await waitFor("document.querySelector('[data-play-all]')?.getAttribute('aria-pressed') === 'true'", 3000)
    && await waitFor("!!document.querySelector('.line.playing')", 8000);
  await click('[data-play-all]');
  const off = await waitFor(`(() => {
    const b = document.querySelector('[data-play-all]');
    return b && b.getAttribute('aria-pressed') === 'false'
      && !document.querySelector('.line.playing');
  })()`, 3000);
  return { ok: on && off, detail: `play=${on} stop=${off}` };
}

async function probeBack() {
  await goto('/conversation/a1/01-01-family.html');
  const info = await evaluate(`(() => {
    const a = document.querySelector('.npesl-back');
    if (!a) return null;
    const u = new URL(a.getAttribute('href'), location.href);
    return { path: u.pathname, hash: u.hash };
  })()`);
  if (!info) return { ok: false, detail: '没有返回链接' };
  return {
    ok: info.path === '/conversation/' && info.hash === '#a1',
    detail: info.path + info.hash,
  };
}

async function probeMobile() {
  await goto('/conversation/a1/01-01-family.html');
  if (!await click('.story .s.ktv')) return { ok: false, detail: '没有逐词句子' };
  const dock = await waitFor("!!document.querySelector('[data-kplayer]')"
    + " && !document.querySelector('[data-kplayer]').hidden", 8000);
  const box = await evaluate(`(() => {
    const fab = document.querySelector('.npesl-theme-fab');
    const dock = document.querySelector('[data-kplayer]');
    if (!fab || !dock || dock.hidden) return null;
    const a = fab.getBoundingClientRect();
    const b = dock.getBoundingClientRect();
    return {
      visible: getComputedStyle(fab.parentElement).visibility !== 'hidden'
        && Number(getComputedStyle(fab.parentElement).opacity) > 0.9,
      overlap: a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top,
    };
  })()`);
  if (await evaluate("!!document.querySelector('[data-kp-close]')")) {
    await click('[data-kp-close]');
  }
  return {
    ok: dock && box && box.visible && !box.overlap,
    detail: box ? `dock=${dock} fab=${box.visible} overlap=${box.overlap}` : `dock=${dock}`,
  };
}

async function probeOverlay() {
  await evaluate("localStorage.setItem('npesl-theme','light')");
  await goto('/drill/');
  if (!await click('#browse')) return { ok: false, detail: '没有浏览按钮' };
  const opaque = await waitFor(`(() => {
    const s = getComputedStyle(document.querySelector('.browserSheet'));
    const m = s.backgroundColor.match(/[\\d.]+/g);
    return !!m && (m.length < 4 || Number(m[3]) === 1);
  })()`, 4000);
  return { ok: opaque, detail: `sheetOpaque=${opaque}` };
}

async function probeVisualVocabularyScene() {
  await goto('/visual-vocabulary/home/room-study.html');
  const target = await evaluate(`(() => {
    const chips = [...document.querySelectorAll('.vv-words [data-box]')];
    if (!chips.length) return null;
    const boxes = chips.map(c => ({
      slug: c.dataset.vvWord,
      b: c.dataset.box.split(',').map(Number),
    }));
    const me = boxes[0];
    // 找一个只落在这件物件框里的点（避开套在里面的小物件）
    for (const fx of [0.5, 0.25, 0.75, 0.15, 0.85]) {
      for (const fy of [0.5, 0.25, 0.75, 0.15, 0.85]) {
        const x = me.b[0] + (me.b[2] - me.b[0]) * fx;
        const y = me.b[1] + (me.b[3] - me.b[1]) * fy;
        const clash = boxes.some(o => o !== me
          && x >= o.b[0] && x <= o.b[2] && y >= o.b[1] && y <= o.b[3]);
        if (!clash) return { word: me.slug, x, y };
      }
    }
    return { word: me.slug, x: (me.b[0] + me.b[2]) / 2, y: (me.b[1] + me.b[3]) / 2 };
  })()`);
  if (!target) return { ok: false, detail: '没有带范围框的词条' };

  const hit = await evaluate(`(() => {
    const stage = document.querySelector('.vv-stage');
    const r = stage.getBoundingClientRect();
    const x = r.left + r.width * ${target.x} / 100;
    const y = r.top + r.height * ${target.y} / 100;
    stage.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y }));
    const en = document.querySelector('[data-vv-en]');
    return { text: en ? en.textContent : '', hidden: en ? en.hidden : true };
  })()`);
  const played = await started(8000);
  return {
    ok: hit.text === target.word && played,
    detail: `${target.word} @${target.x.toFixed(0)},${target.y.toFixed(0)} -> ${hit.text} audio=${played}`,
  };
}

async function probeCollocationSearch() {
  await goto('/collocation/');
  const focused = await evaluate(`(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
    return document.activeElement && document.activeElement.id === 'q';
  })()`);
  const pick = await evaluate(`(() => {
    const e = window.COLLOCATION_INDEX.entries.find((x) => x.zh && x.zh.length >= 3);
    return e ? { zh: e.zh.slice(0, 3), en: e.h } : null;
  })()`);
  if (!pick) return { ok: false, detail: '没有可用于搜索的词条' };
  const typed = await evaluate(`(() => {
    const q = document.getElementById('q');
    q.value = ${JSON.stringify(pick.zh)};
    q.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  const rows = await waitFor("document.querySelectorAll('#results .prow').length > 0", 3000);
  const matched = await evaluate(`(() => ({
    rows: document.querySelectorAll('#results .prow').length,
    text: document.querySelector('#results .prow .en')?.textContent || '',
    badges: document.querySelectorAll('.badge.kind, .badge.reg, .badge.split').length,
    label: document.querySelector('.card .say')?.getAttribute('aria-label') || '',
  }))()`);
  await click('#results .prow');
  const opened = await waitFor("!!document.querySelector('#results .card')", 3000);
  const labelOk = await evaluate(`(() => {
    const b = document.querySelector('#results .card .say');
    const extra = document.querySelectorAll('#results .card .badge.kind, #results .card .badge.reg, #results .card .badge.split').length;
    return !!b && extra === 0 && b.getAttribute('aria-label').length > 4 && b.getBoundingClientRect().width >= 40;
  })()`);
  const cleared = await evaluate(`(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return document.getElementById('q').value === '';
  })()`);
  const restored = await waitFor("document.getElementById('results').hidden", 2000);
  return {
    ok: focused && typed && rows && opened && labelOk && cleared && matched.badges === 0 && restored,
    detail: `focus=${focused} rows=${matched.rows} first=${matched.text} open=${opened} label=${labelOk} badges=${matched.badges} clear=${cleared}`,
  };
}

async function probeCollocationAudioStates() {
  await goto('/collocation/');
  await click('.prow');
  const hit = await evaluate(`(() => {
    const b = document.querySelector('.card .say');
    return b ? b.getBoundingClientRect().width >= 40 : false;
  })()`);
  await click('.card .say');
  const played = await started(10000);
  const paused = await evaluate(`(() => {
    document.querySelector('.card .say').click();
    return new Promise((r) => setTimeout(() => r(
      !!(window.__lastAudio && window.__lastAudio.paused &&
        document.querySelector('.card .say.paused'))), 250));
  })()`);
  const resumed = await evaluate(`(() => {
    document.querySelector('.card .say').click();
    return new Promise((r) => setTimeout(() => r(
      !!(window.__lastAudio && !window.__lastAudio.paused &&
        document.querySelector('.card .say.on'))), 500));
  })()`);
  await goto('/collocation/');
  await click('.prow');
  await evaluate(`HTMLMediaElement.prototype.play = function () { return Promise.reject(new Error('stub')); };`);
  await click('.card .say');
  const failed = await waitFor("!!document.querySelector('.card .say.err')", 5000);
  const stuck = await evaluate(`!!document.querySelector('.card .say.on')`);
  return {
    ok: hit && played && paused && resumed && failed && !stuck,
    detail: `hit=${hit} play=${played} pause=${paused} resume=${resumed} err=${failed} stuck=${stuck}`,
  };
}

async function probeCollocationState() {
  await goto('/collocation/');
  const pick = await evaluate(`(() => {
    const D = window.COLLOCATION_INDEX;
    const e = D.entries.find((x) => x.opp && x.opp.length);
    return e ? { i: D.entries.indexOf(e), j: e.opp[0].i } : null;
  })()`);
  if (!pick) return { ok: false, detail: '没有反义词条' };
  await click(`.prow[data-i="${pick.i}"]`);
  await click(`.card[data-card="${pick.i}"] .opp-btn`);
  const jumped = await waitFor(`!!document.querySelector('.card[data-card="${pick.j}"]')`, 4000);
  await click('.prow:not([aria-expanded="true"])');
  const returnable = await waitFor("!!document.querySelector('#histbar:not([hidden])')", 2000);
  await click('#histback');
  const back = await waitFor(`!!document.querySelector('.card[data-card="${pick.i}"]')`, 3000);
  const saved = await evaluate(`(() => {
    const before = document.querySelector('.card');
    document.querySelector('[data-scene="all"]').click();
    return !!before && !!document.querySelector('.card');
  })()`);
  return {
    ok: jumped && returnable && back && saved,
    detail: `jump=${jumped} return=${returnable} back=${back} filterKeepsCard=${saved}`,
  };
}

async function probeCollocationMode() {
  if (!await resetCollocation()) return { ok: false, detail: '页面未准备好' };
  await click('[data-mode="particle"]');
  const particle = await evaluate(`(() => {
    const s = window.__collocation.getState();
    const saved = JSON.parse(sessionStorage.getItem('pv-index-state-v1') || 'null');
    return {
      mode: s.browse.mode, card: s.card.i, saved: saved && saved.mode,
      sceneHidden: document.querySelector('[data-mv="scene"]').hidden,
      partHidden: document.querySelector('[data-mv="particle"]').hidden,
    };
  })()`);
  await click('[data-mv="particle"] .prow');
  const cardOpened = await waitFor("!!document.querySelector('[data-mv=\"particle\"] .card')", 2000);
  await click('[data-mode="scene"]');
  const scene = await evaluate(`(() => {
    const s = window.__collocation.getState();
    const saved = JSON.parse(sessionStorage.getItem('pv-index-state-v1') || 'null');
    return {
      mode: s.browse.mode, cards: document.querySelectorAll('.card').length,
      saved: saved && saved.mode,
      sceneHidden: document.querySelector('[data-mv="scene"]').hidden,
    };
  })()`);
  const picked = await evaluate(`(() => {
    const b = [...document.querySelectorAll('[data-chips="scene"] button')]
      .find((x) => x.getAttribute('data-scene') !== 'all');
    if (!b) return null;
    const cat = b.getAttribute('data-scene');
    b.click();
    const s = window.__collocation.getState();
    const saved = JSON.parse(sessionStorage.getItem('pv-index-state-v1') || 'null');
    const shown = [...document.querySelectorAll('[data-mv="scene"] .group')]
      .filter((g) => !g.hidden);
    return {
      cat, filter: s.browse.filter.scene, saved: saved && saved.state.scene,
      shown: shown.length, only: shown.length === 1
        && shown[0].getAttribute('data-cat') === cat,
    };
  })()`);
  const rootReady = await waitFor("!!document.querySelector('.sp-context-root')?.textContent", 2000);
  await click('.sp-context-root');
  const root = await evaluate(`(() => {
    const s = window.__collocation.getState();
    const saved = JSON.parse(sessionStorage.getItem('pv-index-state-v1') || 'null');
    return { filter: s.browse.filter.scene, atCategories: s.browse.atCategories,
      saved: saved && saved.state.scene };
  })()`);
  const ok = particle.mode === 'particle' && particle.card === null && particle.saved === 'particle'
    && particle.sceneHidden && !particle.partHidden && cardOpened
    && scene.mode === 'scene' && scene.cards === 0 && scene.saved === 'scene'
    && !scene.sceneHidden && picked && picked.only && picked.filter === picked.cat
    && picked.saved === picked.cat && rootReady && root.filter === 'all'
    && root.atCategories && root.saved === 'all';
  return {
    ok,
    detail: `mode=${particle.mode}/${scene.mode} card=${cardOpened}/${scene.cards} filter=${picked?.cat} root=${root.filter}`,
  };
}

async function probeCollocationSearchKeys() {
  if (!await resetCollocation()) return { ok: false, detail: '页面未准备好' };
  const pick = await evaluate(`(() => {
    const es = window.COLLOCATION_INDEX.entries;
    const count = (q) => es.reduce((n, e) => n
      + (JSON.stringify(e).toLowerCase().indexOf(q.toLowerCase()) >= 0 ? 1 : 0), 0);
    const a = es.find((e) => e.zh && e.zh.length >= 5
      && count(e.zh.slice(0, 4).toLowerCase()) === 1);
    if (!a) return null;
    const q1 = a.zh.slice(0, 4);
    const b = es.find((e) => e !== a && e.zh && e.zh.length >= 5
      && count(e.zh.slice(0, 4).toLowerCase()) === 1
      && e.zh.slice(0, 4) !== q1 && e.zh.indexOf(q1) < 0 && q1.indexOf(e.zh.slice(0, 4)) < 0);
    if (!b) return null;
    return { q1, q2: b.zh.slice(0, 4), i1: es.indexOf(a), i2: es.indexOf(b), h2: b.h };
  })()`);
  if (!pick) return { ok: false, detail: '找不到两个可区分的中文词条' };
  await evaluate(`(() => {
    const q = document.getElementById('q');
    q.value = ${JSON.stringify(pick.q1)};
    q.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  const firstRows = await waitFor("document.querySelectorAll('#results .prow').length > 0", 3000);
  const stale = await evaluate("Number(document.querySelector('#results .prow')?.dataset.i)");
  const entered = await evaluate(`(() => {
    const q = document.getElementById('q');
    q.value = ${JSON.stringify(pick.q2)};
    q.dispatchEvent(new Event('input', { bubbles: true }));
    q.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    return window.__collocation.getState().search.q;
  })()`);
  await waitFor("!!document.querySelector('#results .card')", 3000);
  const card = await evaluate(`(() => {
    const s = window.__collocation.getState();
    const c = document.querySelector('#results .card');
    const b = c && c.querySelector('.say');
    return {
      q: s.search.q, i: s.card.i, staleDifferent: s.card.i !== ${Number(stale)},
      head: c ? c.querySelector('.w').textContent : '',
      extraBadges: c ? c.querySelectorAll('.badge.kind, .badge.reg, .badge.split').length : -1,
      label: b ? b.getAttribute('aria-label') : '',
      width: b ? b.getBoundingClientRect().width : 0,
    };
  })()`);
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
  const cleared = await waitFor("document.getElementById('results').hidden && !document.querySelector('.card')", 2000);
  const q = await evaluate("document.getElementById('q').value");
  const ok = firstRows && entered === pick.q2 && card.q === pick.q2 && card.i === pick.i2
    && card.staleDifferent && card.head === pick.h2 && card.extraBadges === 0
    && card.label.startsWith('播放：') && card.width >= 40 && cleared && q === '';
  return {
    ok,
    detail: `q=${entered} card=${card.i}/${pick.i2} stale=${stale} label=${card.label} clear=${cleared}`,
  };
}

async function probeCollocationOppSearch() {
  if (!await resetCollocation()) return { ok: false, detail: '页面未准备好' };
  const pick = await evaluate(`(() => {
    const es = window.COLLOCATION_INDEX.entries;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!e.opp || !e.opp.length || !e.zh || e.zh.length < 5) continue;
      const j = e.opp.find((o) => es[o.i] && o.i !== i);
      if (j) return { i, j: j.i, q: e.zh.slice(0, 4) };
    }
    return null;
  })()`);
  if (!pick) return { ok: false, detail: '找不到可用于搜索的反义词条' };
  await evaluate(`(() => {
    const q = document.getElementById('q');
    q.value = ${JSON.stringify(pick.q)};
    q.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  if (!await waitFor(`!!document.querySelector('#results .prow[data-i="${pick.i}"]')`, 3000)) {
    return { ok: false, detail: '搜索结果里没有来源词' };
  }
  await click(`#results .prow[data-i="${pick.i}"]`);
  if (!await waitFor(`!!document.querySelector('#results .card[data-card="${pick.i}"] .opp-btn')`, 2000)) {
    return { ok: false, detail: '来源词卡片没有反义按钮' };
  }
  await click(`#results .card[data-card="${pick.i}"] .opp-btn[data-opp-i="${pick.j}"]`);
  await waitFor(`!!document.querySelector('.card[data-card="${pick.j}"] [data-opp-return-inline]')`, 3000);
  const jumped = await evaluate(`(() => {
    const s = window.__collocation.getState();
    const c = document.querySelector('.card[data-card="${pick.j}"]');
    return {
      visible: !!c && c.offsetParent !== null, card: s.card.i, target: s.opposite && s.opposite.target,
      view: s.view, mode: s.browse.mode, histbar: !document.getElementById('histbar').hidden,
      q: document.getElementById('q').value,
    };
  })()`);
  await click(`.card[data-card="${pick.j}"] [data-opp-return-inline]`);
  await waitFor(`!!document.querySelector('#results .card[data-card="${pick.i}"]')`, 3000);
  const back = await evaluate(`(() => {
    const s = window.__collocation.getState();
    const c = document.querySelector('#results .card[data-card="${pick.i}"]');
    return {
      visible: !!c && c.offsetParent !== null, card: s.card.i, q: s.search.q,
      input: document.getElementById('q').value, histbar: !document.getElementById('histbar').hidden,
    };
  })()`);
  const ok = jumped.visible && jumped.card === pick.j && jumped.target === pick.j
    && jumped.view === 'browse' && jumped.mode === 'scene' && jumped.histbar && jumped.q === ''
    && back.visible && back.card === pick.i && back.q === pick.q
    && back.input === pick.q && !back.histbar;
  return { ok, detail: `jump=${jumped.card}/${jumped.mode} back=${back.card}/${back.q}` };
}

async function probeCollocationPlayCancel() {
  if (!await resetCollocation()) return { ok: false, detail: '页面未准备好' };
  await installCollocationAudioSpy();
  await click('.prow');
  if (!await waitFor("!!document.querySelector('.card .say')", 2000)) {
    return { ok: false, detail: '卡片未打开' };
  }
  await click('.card .say');
  const loading = await waitFor("document.querySelector('.card .say')?.getAttribute('aria-busy') === 'true'", 2000);
  await click('.card .say');
  const cancelled = await evaluate(`(() => {
    const b = document.querySelector('.card .say');
    return {
      status: window.__collocation.getState().audio.status,
      busy: b.hasAttribute('aria-busy'), on: b.classList.contains('on'),
    };
  })()`);
  await flushCollocationAudio();
  await sleep(200);
  const noLatePlay = await evaluate("(window.__playLog || []).length === 0");
  await evaluate("window.__playPolicy = 'ok'");
  await click('.card .say');
  await flushCollocationAudio();
  const played = await waitFor("(window.__playLog || []).length === 1 && !!document.querySelector('.card .say.on')", 4000);
  const before = await evaluate('window.__pauseCount');
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
  await sleep(200);
  const after = await evaluate(`(() => ({
    cards: document.querySelectorAll('.card').length,
    expanded: document.querySelectorAll('.prow[aria-expanded="true"]').length,
    pauses: window.__pauseCount, plays: window.__playLog.length,
  }))()`);
  const ok = loading && cancelled.status === 'idle' && !cancelled.busy && !cancelled.on
    && noLatePlay && played && after.cards === 0 && after.expanded === 0
    && after.pauses > before && after.plays === 1;
  return {
    ok,
    detail: `load=${loading} cancel=${cancelled.status} late=${!noLatePlay} play=${played} pause=${after.pauses - before}`,
  };
}

async function probeCollocationVoiceRace() {
  if (!await resetCollocation()) return { ok: false, detail: '页面未准备好' };
  await installCollocationAudioSpy();
  await click('.prow');
  if (!await waitFor("!!document.querySelector('.card .say')", 2000)) {
    return { ok: false, detail: '卡片未打开' };
  }
  const want = await evaluate(`(() => {
    const i = Number(document.querySelector('.card').dataset.card);
    const d = window.COLLOCATION_INDEX;
    const e = d.entries[i];
    // 只取文件名：音频现在来自音频站，页面里的前缀会随部署环境变化。
    return d.spr[e.sp - 1].m;
  })()`);
  await click('.card .say');
  const loading = await waitFor("document.querySelector('.card .say')?.getAttribute('aria-busy') === 'true'", 2000);
  await click('[data-voice="m"]');
  await flushCollocationAudio();
  await sleep(200);
  const stale = await evaluate(`(() => ({
    plays: (window.__playLog || []).length,
    voice: window.__collocation.getState().voice,
    saved: localStorage.getItem('pv-voice'),
  }))()`);
  await click('.card .say');
  await flushCollocationAudio();
  const played = await waitFor("(window.__playLog || []).length === 1 && !!document.querySelector('.card .say.on')", 4000);
  const urls = await evaluate('(window.__fetchUrls || []).slice()');
  const ok = loading && stale.plays === 0 && stale.voice === 'm' && stale.saved === 'm'
    && played && urls.length > 0
    && urls[urls.length - 1].endsWith('/' + want);
  return { ok, detail: `load=${loading} stalePlay=${stale.plays} voice=${stale.voice} play=${played} want=${want}` };
}

async function probeCollocationPlayError() {
  if (!await resetCollocation()) return { ok: false, detail: '页面未准备好' };
  await installCollocationAudioSpy();
  await evaluate("window.__playPolicy = 'reject'");
  await click('.prow');
  if (!await waitFor("!!document.querySelector('.card .say')", 2000)) {
    return { ok: false, detail: '卡片未打开' };
  }
  await click('.card .say');
  await flushCollocationAudio();
  const failed = await waitFor("document.querySelector('.card .say')?.classList.contains('err')", 3000);
  const err = await evaluate(`(() => {
    const b = document.querySelector('.card .say');
    return {
      status: window.__collocation.getState().audio.status,
      busy: b.hasAttribute('aria-busy'), on: b.classList.contains('on'),
      live: document.getElementById('live').textContent,
    };
  })()`);
  await evaluate("window.__playPolicy = 'ok'");
  await click('.card .say');
  await flushCollocationAudio();
  const retried = await waitFor("document.querySelector('.card .say')?.classList.contains('on') && !document.querySelector('.card .say').classList.contains('err')", 4000);
  const plays = await evaluate('(window.__playLog || []).length');
  const ok = failed && err.status === 'error' && !err.busy && !err.on
    && err.live.includes('失败') && retried && plays === 1;
  return { ok, detail: `err=${failed}/${err.status} busy=${err.busy} retry=${retried} plays=${plays}` };
}

if (!SKIP_PLAYBACK) {
  await probe('collocation-mode', probeCollocationMode);
  await probe('collocation-search-keys', probeCollocationSearchKeys);
  await probe('collocation-opp-search', probeCollocationOppSearch);
  await probe('collocation-play-cancel', probeCollocationPlayCancel);
  await probe('collocation-voice-race', probeCollocationVoiceRace);
  await probe('collocation-play-error', probeCollocationPlayError);
  await probe('collocation-search', probeCollocationSearch);
  await probe('collocation-audio', probeCollocationAudioStates);
  await probe('collocation-state', probeCollocationState);
  await probe('phonics', probePhonics);
  await probe('phonics-all', probePhonicsPlayAll);
  await probe('ipa', probeIpa);
  await probe('drill', probeDrill);
  await probe('overlay', probeOverlay);
  await probe('conversation', probeConversation);
  await probe('eslse', probeEslse);
  await probe('ktv', probeKaraoke);
  await probe('conversation-loop', probeConversationLoop);
  await probe('levels', probeLevels);
  await probe('back', probeBack);
  await probe('mobile', probeMobile);
  await probe('zh', probeZh);
  await probe('filters', probeFilters);
  await probe('opposites', probeOpposites);
  await probe('collocation', probeCollocation);
  await probe('phenomena', probePhenomena);
  await probe('travel', probeTravel);
  await probe('phenomena-all', probePhenomenaPlayAll);
  await probe('vv', probeVisualVocabulary);
  await probe('vv-scene', probeVisualVocabularyScene);
  await probe('themes', probeThemes);
}

if (!SKIP_PAGES) await crawlPages();

try { ws.close(); } catch {}
edge.close();
server.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
process.exit(failed.length ? 1 : 0);
