// Headless Edge smoke test for the generated Question Drill app.
// Usage: node tools/drill/test_app.mjs [--serve] [--screenshot]
//   --serve  用 build/cloudflare-site 的发布目录打开，共享主题与音档正常加载
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';

import { launchEdge } from '../edge.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STAGED_APP = join(ROOT, 'build/cloudflare-site/drill/index.html');
const SOURCE_APP = join(ROOT, 'apps/drill/index.html');
const USE_STAGED = process.argv.includes('--serve') && existsSync(STAGED_APP);
const APP = process.env.APP_PATH || (USE_STAGED ? STAGED_APP : SOURCE_APP);
const HAS_SHARED_THEME = APP === STAGED_APP && USE_STAGED;
const APP_NAME = APP.split(/[\\/]/).pop();

let testServer = null;
const url = await (async () => {
  if (!process.argv.includes('--serve')) return pathToFileURL(APP).href;
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.mp3': 'audio/mpeg',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
  };
  const root = HAS_SHARED_THEME ? join(ROOT, 'build/cloudflare-site') : dirname(APP);
  const defaultRel = HAS_SHARED_THEME ? 'drill/index.html' : APP_NAME;
  const server = createServer(async (req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || defaultRel;
    if (rel === 'favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    try {
      const body = await readFile(join(root, rel));
      res.writeHead(200, { 'content-type': types[extname(rel)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  testServer = server;
  return `http://127.0.0.1:${server.address().port}/${HAS_SHARED_THEME ? 'drill/' : ''}${encodeURIComponent(APP_NAME)}`;
})();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 只开这一个浏览器；edge.close() 把它整棵树收干净。
const edge = await launchEdge({ name: `drill-tests/edge-profile-${process.pid}`, url });
const { send, ws } = edge;

const errors = [];
edge.onEvent((msg) => {
  if (msg.method === 'Runtime.exceptionThrown') {
    errors.push(msg.params.exceptionDetails.text + ': '
      + (msg.params.exceptionDetails.exception?.description || ''));
  } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
    errors.push(msg.params.entry.text);
  }
});

try {
  console.error('target:', url);
  await send('Runtime.enable');
  await send('Log.enable');

  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.text);
    return r.result.result.value;
  };

  for (let i = 0; i < 40; i++) {
    if (await evaluate('document.readyState') === 'complete') break;
    await sleep(100);
  }
  for (let i = 0; i < 50; i++) {
    if (await evaluate("!!document.querySelector('.masthead')")) break;
    await sleep(100);
  }
  await sleep(300);
  await send('Emulation.setDeviceMetricsOverride',
    { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await sleep(400);

  const out = await evaluate(`(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const $ = (id) => document.getElementById(id);
    const result = {};
    result.h1 = document.querySelector('h1').textContent.trim();
    result.backCount = document.querySelectorAll('.npesl-back').length;
    result.backText = document.querySelector('.npesl-back')?.textContent.trim();
    result.backHref = document.querySelector('.npesl-back')?.getAttribute('href');
    result.catButtons = [...document.querySelectorAll('#cats .catBtn')].map((b) => b.textContent);
    result.activeCat = document.querySelector('#cats .catBtn[aria-pressed="true"]')?.dataset.cat;
    result.emptyBrowse = !!$('browse');
    $('browse').click();
    await sleep(250);
    result.emptyBrowseOpens = !$('browser').hidden;
    $('browserClose').click();
    await sleep(250);
    $('gen').click();
    await sleep(80);
    result.zh1 = $('zh').textContent;
    result.scene1 = $('scene').textContent;
    result.chip1 = $('chip').textContent;
    result.cardVisible = !$('card').hidden;
    result.cardStateAsking = $('card').dataset.state;
    result.askingRightDisplay = getComputedStyle($('card').querySelector('.right')).display;
    result.emptyDisplay = getComputedStyle($('empty')).display;
    result.cardDisplay = getComputedStyle($('card')).display;
    result.answersHiddenBeforeReveal = $('answers').hidden;
    result.revealVisible = !$('reveal').hidden;
    result.prevDisabledInitial = $('prev').disabled;
    result.prevLabel = $('prev').textContent.trim();
    const sessionBeforeBackEnter = window.__drill.snapshot().session;
    document.querySelector('.npesl-back').focus();
    document.querySelector('.npesl-back').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    result.enterOnBackKeepsSession = window.__drill.snapshot().session.state === sessionBeforeBackEnter.state
      && window.__drill.snapshot().session.zh === sessionBeforeBackEnter.zh;
    $('reveal').click();
    await sleep(80);
    result.revealHiddenAfter = $('reveal').hidden;
    result.nextVisible = !$('next').hidden;
    result.cardStateRevealed = $('card').dataset.state;
    result.revealedCardDisplay = getComputedStyle($('card')).display;
    result.answers1 = [...document.querySelectorAll('#answers li')].map((li) => ({
      en: li.querySelector('.en').textContent,
      note: li.querySelector('.note').textContent,
    }));
    result.answersVisible = !$('answers').hidden;
    const firstLi = document.querySelector('#answers li');
    result.playBtns = [...firstLi.querySelectorAll('.playBtn')].map((b) => b.dataset.voice + ':' + b.textContent);
    if (${process.argv.includes('--serve')}) {
      firstLi.querySelector('.playBtn[data-voice="m"]').click();
      await sleep(400);
      result.audioSrc = player.src;
      result.audioErr = player.error ? player.error.code : 0;
      result.audioSprite = firstLi.querySelector('.playBtn[data-voice="m"]').dataset.sprite;
      result.audioState = firstLi.querySelector('.playBtn[data-voice="m"]').dataset.state;
      result.audioPressed = firstLi.querySelector('.playBtn[data-voice="m"]').getAttribute('aria-pressed');
      player.pause();
    }
    $('next').click();
    await sleep(80);
    result.zh2 = $('zh').textContent;
    result.activeAfterNext = document.activeElement
      ? (document.activeElement.id || document.activeElement.tagName)
      : 'none';
    result.prevEnabledAfterNext = !$('prev').disabled;
    $('prev').click();
    await sleep(100);
    result.zhAfterPrev = $('zh').textContent;
    result.prevRevealed = !$('answers').hidden;
    result.prevNextVisible = !$('next').hidden;
    result.prevAnswersAfter = [...document.querySelectorAll('#answers li .en')]
      .map((el) => el.textContent);
    result.prevDisabledAtStart = $('prev').disabled;
    $('prev').click();
    await sleep(80);
    result.zhAfterEmptyPrev = $('zh').textContent;

    result.browseLabel = $('browseCount').textContent;
    $('browse').click();
    await sleep(250);
    result.browserOpen = !$('browser').hidden;
    result.browserTitle = $('browserTitle').textContent;
    result.browserRendered = document.querySelectorAll('#questionList .qItem').length;
    result.browserTotal = window.__drill.snapshot().browser.total;
    result.searchLabel = $('browserSearch').getAttribute('aria-label');
    result.focusStartsInDialog = document.querySelector('.browserSheet').contains(document.activeElement);
    const firstItem = document.querySelector('#questionList .qItem');
    result.firstQ = firstItem.querySelector('.qZh').textContent;
    result.firstScene = firstItem.querySelector('.qScene').textContent;
    result.currentHighlighted = !!document.querySelector('#questionList .qItem[aria-current="true"]');
    const search = $('browserSearch');
    const visibleRows = () => [...document.querySelectorAll('#questionList .qItem')];
    const lastRow = visibleRows()[visibleRows().length - 1];
    lastRow.focus();
    const keyboardIndexBefore = Number(lastRow.dataset.index);
    lastRow.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    await sleep(80);
    result.keyboardAdvanced = Number(document.activeElement.dataset.index) > keyboardIndexBefore;
    search.value = '公园';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await sleep(220);
    result.searchVisible = window.__drill.snapshot().browser.total;
    result.searchRendered = visibleRows().length;
    result.searchFirst = document.querySelector('#questionList .qItem')?.querySelector('.qZh')?.textContent || '';
    result.searchClearShown = !$('browserClear').hidden;
    result.searchStatus = $('browserStatus').textContent;
    result.searchAllMatch = visibleRows().every((btn) =>
      (btn.querySelector('.qZh').textContent + ' ' + btn.querySelector('.qScene').textContent).includes('公园'));
    search.value = '不存在xyz';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await sleep(220);
    result.searchNone = window.__drill.snapshot().browser.total;
    result.searchEmptyShown = !$('browserEmpty').hidden;
    $('browserClear').click();
    await sleep(220);
    result.searchReset = window.__drill.snapshot().browser.total;
    result.searchCleared = search.value === '' && $('browserClear').hidden;
    const target = [...document.querySelectorAll('#questionList .qItem')]
      .find((b) => b.getAttribute('aria-current') !== 'true');
    result.targetZh = target.querySelector('.qZh').textContent;
    target.click();
    await sleep(350);
    result.browserClosed = $('browser').hidden;
    result.zhFromBrowser = $('zh').textContent;
    result.browserRevealed = !$('answers').hidden;
    result.prevEnabledFromBrowser = !$('prev').disabled;
    $('browse').click();
    await sleep(250);
    result.reopenCurrent = document.querySelector('#questionList .qItem[aria-current="true"] .qZh')?.textContent || '';
    $('browserClose').click();
    await sleep(300);
    result.closedByX = $('browser').hidden;
    const pick = document.querySelectorAll('#cats .catBtn')[1];
    pick.click();
    await sleep(80);
    result.filterChip = $('chip').textContent;
    result.filterValue = pick.textContent.trim();
    result.filterPressed = pick.getAttribute('aria-pressed');
    result.otherPressed = [...document.querySelectorAll('#cats .catBtn')]
      .filter((b) => b !== pick && b.getAttribute('aria-pressed') === 'true').length;
    return result;
  })()`);

  const checks = [];
  const check = (name, ok, detail = '') => checks.push({ name, ok, detail });
  check('header keeps the product title', out.h1 === 'Question Drill', out.h1);
  check('back to NPESL button', out.backCount === 1 && out.backText === 'NPESL' &&
    out.backHref === '../', `${out.backCount}/${out.backText}/${out.backHref}`);
  check('Enter on the back link does not trigger the drill', out.enterOnBackKeepsSession === true,
    String(out.enterOnBackKeepsSession));
  check('category buttons', out.catButtons.length >= 16, `${out.catButtons.length} buttons`);
  check('all category active by default', out.activeCat === 'all', String(out.activeCat));
  check('question generated', out.zh1.length > 0 && out.cardVisible, out.zh1);
  check('asking state hides the empty answer column', out.cardStateAsking === 'asking' &&
    out.askingRightDisplay === 'none', `${out.cardStateAsking}/${out.askingRightDisplay}`);
  check('empty state actually hidden', out.emptyDisplay === 'none', out.emptyDisplay);
  check('card actually displayed', out.cardDisplay !== 'none', out.cardDisplay);
  check('scene rendered', out.scene1.length > 0, out.scene1);
  check('answers hidden before reveal', out.answersHiddenBeforeReveal === true);
  check('reveal button visible', out.revealVisible === true);
  check('reveal swaps buttons and expands the answer layout', out.revealHiddenAfter === true &&
    out.nextVisible === true && out.cardStateRevealed === 'revealed' &&
    out.revealedCardDisplay === 'grid', `${out.cardStateRevealed}/${out.revealedCardDisplay}`);
  check('2-3 answers revealed', out.answers1.length >= 2 && out.answers1.length <= 3, `${out.answers1.length}`);
  check('every answer has note', out.answers1.every((a) => a.en.trim() && a.note.trim()), JSON.stringify(out.answers1));
  check('answers visible', out.answersVisible);
  check('every answer has two voice buttons', out.playBtns.join(',') === 'f:女声,m:男声', out.playBtns.join(','));
  if (out.audioSrc !== undefined) {
    check('male button points at its sprite',
      /^[0-9a-f]+$/.test(out.audioSprite || ''), out.audioSprite);
    check('clip loads', out.audioErr === 0, `media error ${out.audioErr}`);
    check('audio state is exposed in text and accessibility state',
      out.audioState === 'playing' && out.audioPressed === 'true',
      `${out.audioState}/${out.audioPressed}`);
  }
  check('next question differs', out.zh2 && out.zh2 !== out.zh1, `${out.zh1} -> ${out.zh2}`);
  check('focus leaves hidden next button', out.activeAfterNext !== 'next', out.activeAfterNext);
  check('prev button present and disabled first', out.prevLabel === '上一题' && out.prevDisabledInitial === true,
    `${out.prevLabel}/${out.prevDisabledInitial}`);
  check('prev enabled after next', out.prevEnabledAfterNext === true);
  check('prev restores previous question', out.zhAfterPrev === out.zh1, `${out.zh2} -> ${out.zhAfterPrev}`);
  check('prev restores revealed answers', out.prevRevealed === true && out.prevNextVisible === true &&
    out.prevAnswersAfter.join('|') === out.answers1.map((a) => a.en).join('|'),
    out.prevAnswersAfter.join(' | '));
  check('prev disabled at start of history', out.prevDisabledAtStart === true);
  check('prev does nothing with empty history', out.zhAfterEmptyPrev === out.zh1, out.zhAfterEmptyPrev);
  check('browse label stays concise', out.browseLabel === '浏览题库', out.browseLabel);
  check('browse opens the dialog',
    out.browserOpen === true && out.browserRendered > 0 && out.browserRendered < 60,
    `${out.browserRendered} rendered / ${out.browserTotal} total`);
  check('browse header names the current scope', out.browserTitle === '全部场景', out.browserTitle);
  check('browser search has an accessible name', out.searchLabel === '搜索问题或场景', out.searchLabel);
  check('browser moves focus inside on open', out.focusStartsInDialog === true, String(out.focusStartsInDialog));
  check('Tab advances through the virtual question list', out.keyboardAdvanced === true,
    String(out.keyboardAdvanced));
  check('browse shows question and scene separately',
    out.firstQ.length > 0 && out.firstScene.length > 0 && out.firstQ !== out.firstScene,
    `${out.firstQ} | ${out.firstScene}`);
  check('browse highlights the current question', out.currentHighlighted === true);
  check('selecting from browse closes it',
    out.browserClosed === true && out.zhFromBrowser === out.targetZh,
    `${out.targetZh} -> ${out.zhFromBrowser}`);
  check('browser question starts unrevealed with history',
    out.browserRevealed === false && out.prevEnabledFromBrowser === true,
    `${out.browserRevealed}/${out.prevEnabledFromBrowser}`);
  check('reopen highlights the selected question', out.reopenCurrent === out.zhFromBrowser,
    `${out.zhFromBrowser} vs ${out.reopenCurrent}`);
  check('browse closes with the X button', out.closedByX === true);
  check('empty state has a browse button',
    out.emptyBrowse === true && out.emptyBrowseOpens === true,
    `${out.emptyBrowse}/${out.emptyBrowseOpens}`);
  check('search filters the list',
    out.searchVisible > 0 && out.searchVisible < out.browserTotal && out.searchAllMatch === true,
    `${out.searchVisible} / ${out.searchFirst}`);
  check('search offers a clear button', out.searchClearShown === true, String(out.searchClearShown));
  check('search announces its result state', out.searchStatus === '已显示搜索结果', out.searchStatus);
  check('search shows the no-results state',
    out.searchNone === 0 && out.searchEmptyShown === true,
    `${out.searchNone}/${out.searchEmptyShown}`);
  check('clearing search restores the list',
    out.searchReset === out.browserTotal && out.searchCleared === true,
    `${out.searchReset} / ${out.searchCleared}`);
  check('filter applies', out.filterChip === out.filterValue, `${out.filterChip} vs ${out.filterValue}`);
  check('filter button pressed', out.filterPressed === 'true' && out.otherPressed === 0,
    `${out.filterPressed}/${out.otherPressed}`);
  check('no console errors', errors.length === 0, errors.join(' | '));

  if (HAS_SHARED_THEME) {
    await evaluate("document.documentElement.setAttribute('data-theme', 'dark')");
    const darkBg = await evaluate('getComputedStyle(document.body).backgroundColor');
    const darkMeta = await evaluate("document.querySelector('meta[name=theme-color]').content");
    await evaluate("document.documentElement.setAttribute('data-theme', 'light')");
    const lightBg = await evaluate('getComputedStyle(document.body).backgroundColor');
    const lightMeta = await evaluate("document.querySelector('meta[name=theme-color]').content");
    check('dark mode tokens', darkBg === 'rgb(20, 20, 20)', darkBg);
    check('light mode tokens', lightBg === 'rgb(255, 255, 255)', lightBg);
    check('browser theme color follows the selected theme',
      darkMeta === '#141414' && lightMeta === '#ffffff', `${darkMeta}/${lightMeta}`);
  } else {
    const lightBg = await evaluate('getComputedStyle(document.body).backgroundColor');
    check('source page has a solid light background', lightBg === 'rgb(255, 255, 255)', lightBg);
  }

  if (process.argv.includes('--screenshot')) {
    await send('Page.enable');
    const shotDir = join(ROOT, 'build', 'drill-tests');
    mkdirSync(shotDir, { recursive: true });
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await sleep(200);
    let shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(shotDir, 'app-desktop-asking.png'), Buffer.from(shot.result.data, 'base64'));
    await evaluate("document.getElementById('reveal').click()");
    await sleep(300);
    shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(shotDir, 'app-desktop-revealed.png'), Buffer.from(shot.result.data, 'base64'));
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(200);
    await evaluate("document.getElementById('next').click()");
    await sleep(200);
    shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(shotDir, 'app-mobile-asking.png'), Buffer.from(shot.result.data, 'base64'));
    await evaluate("document.getElementById('reveal').click()");
    await sleep(300);
    shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(shotDir, 'app-mobile-revealed.png'), Buffer.from(shot.result.data, 'base64'));
    await evaluate("document.getElementById('browse').click()");
    await sleep(300);
    shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(shotDir, 'app-mobile-browser.png'), Buffer.from(shot.result.data, 'base64'));
    console.log('screenshots written');
  }

  for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? '  —  ' + c.detail : ''}`);
  console.log(`\n${checks.filter((c) => c.ok).length}/${checks.length} checks passed`);
  process.exitCode = checks.every((c) => c.ok) ? 0 : 1;
} finally {
  try { ws?.close(); } catch {}
  edge.close();
  try { testServer?.close(); } catch {}
}
