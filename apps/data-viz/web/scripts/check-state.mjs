// 数据图鉴状态规则的无浏览器自检。
//
//   node apps\data-viz\web\scripts\check-state.mjs
//
// 用项目已有的 esbuild 把纯状态规则打成临时模块，直接检查每种状态和转移。
// 不启动浏览器，也不改动构建产物。

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = resolve(WEB, '..', '..', '..');
const OUT = join(ROOT, 'build', 'analysis', 'state-check.mjs');
const esbuild = join(WEB, 'node_modules', 'esbuild', 'bin', 'esbuild');

mkdirSync(dirname(OUT), { recursive: true });
execFileSync(process.execPath, [
  esbuild,
  join(WEB, 'src', 'atlas', 'state', 'index.ts'),
  '--bundle',
  '--format=esm',
  '--platform=neutral',
  '--outfile=' + OUT,
], { stdio: 'inherit' });

const {
  asyncReducer,
  chartSessionReducer,
  figureIntentReducer,
  filterExpressions,
  initialChartSession,
  initialFigureIntent,
  initialPointDraft,
  initialSceneFilter,
  lessonViewPhase,
  parseHash,
  pointDraftReducer,
  sceneFilterReducer,
  sessionEdited,
  sessionRows,
} = await import(pathToFileURL(OUT).href);

const checks = [];
function check(name, run) {
  run();
  checks.push(name);
  console.log(`PASS  ${name}`);
}

check('读取状态只有加载中、成功、失败', () => {
  const loading = asyncReducer(undefined, { type: 'start' });
  assert.equal(loading.status, 'loading');
  const ok = asyncReducer(loading, { type: 'succeed', data: { id: 'line' } });
  assert.deepEqual(ok, { status: 'success', data: { id: 'line' } });
  const bad = asyncReducer(ok, { type: 'fail', error: 'network' });
  assert.deepEqual(bad, { status: 'error', error: 'network' });
  assert.deepEqual(asyncReducer(bad, { type: 'start' }), { status: 'loading' });
});

const rows = [
  { quarter: 'Q1', sales: 10 },
  { quarter: 'Q2', sales: 20 },
];
const target = (value) => ({
  rowIndex: 0, field: 'sales', label: 'Q1', value, x: 12, y: 34,
});

check('改数会话按原样、编辑中、已改三步推进', () => {
  let state = initialChartSession;
  assert.equal(state.mode, 'original');
  assert.equal(sessionEdited(state), false);

  state = chartSessionReducer(state, { type: 'open', target: target(10) });
  assert.equal(state.mode, 'editing');
  assert.equal(state.rows, null);
  assert.equal(sessionEdited(state), false);

  state = chartSessionReducer(state, { type: 'commit', value: 12, originalRows: rows });
  assert.equal(state.history.length, 1);
  assert.equal(sessionRows(state, rows)[0].sales, 12);
  assert.equal(sessionEdited(state), true);

  state = chartSessionReducer(state, { type: 'commit', value: 15, originalRows: rows });
  assert.equal(state.history.length, 1, '同一次输入只记一个撤销点');
  state = chartSessionReducer(state, { type: 'close' });
  assert.equal(state.mode, 'edited');
});

check('输入和当前数字相同时不算一次改动', () => {
  let state = initialChartSession;
  state = chartSessionReducer(state, { type: 'open', target: target(10) });
  const same = chartSessionReducer(state, { type: 'commit', value: 10, originalRows: rows });
  assert.equal(same, state, '没有产生新状态，也没有记撤销点');
  state = chartSessionReducer(same, { type: 'commit', value: 12, originalRows: rows });
  assert.equal(state.history.length, 1);
  assert.equal(sessionRows(state, rows)[0].sales, 12);
});

check('图上点击一次只开一个输入框，移出画布不复用旧标记', () => {
  const mark = { id: 'click' };
  const first = figureIntentReducer(initialFigureIntent, { type: 'chartClick', event: mark });
  assert.equal(first.open, mark);
  assert.equal(first.state.phase, 'handled');

  const second = figureIntentReducer(
    { ...first.state, hover: mark },
    { type: 'containerClick' },
  );
  assert.equal(second.open, null, '同一次点击不再打开第二个输入框');

  const afterLeave = figureIntentReducer(second.state, { type: 'hover', event: null });
  assert.equal(afterLeave.state.hover, null);
  assert.equal(figureIntentReducer(afterLeave.state, { type: 'containerClick' }).open, null);

  const next = figureIntentReducer(afterLeave.state, { type: 'pointerdown' });
  assert.equal(next.state.phase, 'idle');
  assert.equal(figureIntentReducer(next.state, { type: 'chartClick', event: mark }).open, mark);
  assert.equal(figureIntentReducer(next.state, { type: 'reset' }).state, initialFigureIntent);
});

check('撤销逐次回退，恢复与切换图表清空会话', () => {
  let state = initialChartSession;
  state = chartSessionReducer(state, { type: 'open', target: target(10) });
  state = chartSessionReducer(state, { type: 'commit', value: 12, originalRows: rows });
  state = chartSessionReducer(state, { type: 'close' });
  state = chartSessionReducer(state, { type: 'open', target: target(12) });
  state = chartSessionReducer(state, { type: 'commit', value: 18, originalRows: rows });
  assert.equal(state.history.length, 2, '重新打开时记下新的撤销点');

  state = chartSessionReducer(state, { type: 'undo', originalRows: rows });
  assert.equal(state.mode, 'editing', '撤销时输入框仍保持打开');
  assert.equal(sessionRows(state, rows)[0].sales, 12);
  state = chartSessionReducer(state, { type: 'undo', originalRows: rows });
  assert.equal(state.rows, null, '第二次撤销回到原数据');
  state = chartSessionReducer(state, { type: 'close' });
  assert.equal(state.mode, 'original');

  state = chartSessionReducer(state, { type: 'metric', value: 'sales' });
  state = chartSessionReducer(state, { type: 'restore' });
  assert.equal(state.metric, 'sales', '恢复数字不重置指标选择');
  state = chartSessionReducer(state, { type: 'reset' });
  assert.equal(state.metric, '', '切换图表重置整段会话');
});

check('输入框区分聚焦、填错和外部同步', () => {
  let draft = initialPointDraft(10);
  assert.deepEqual(draft, { text: '10', invalid: false, focused: false });

  draft = pointDraftReducer(draft, { type: 'focus' });
  draft = pointDraftReducer(draft, { type: 'input', text: '777', valid: true });
  draft = pointDraftReducer(draft, { type: 'sync', value: 12 });
  assert.equal(draft.text, '777', '正在输入时不被外部数字覆盖');
  assert.equal(draft.invalid, false);

  draft = pointDraftReducer(draft, { type: 'input', text: 'abc', valid: false });
  assert.equal(draft.invalid, true);
  draft = pointDraftReducer(draft, { type: 'blur' });
  draft = pointDraftReducer(draft, { type: 'sync', value: 20 });
  assert.deepEqual(draft, { text: '20', invalid: false, focused: false });
});

check('地址只有固定几种页面，坏转义落到找不到页面', () => {
  assert.deepEqual(parseHash(''), { view: 'home' });
  assert.deepEqual(parseHash('#/charts'), { view: 'charts' });
  assert.deepEqual(parseHash('#/charts/line'), { view: 'chart', id: 'line' });
  assert.deepEqual(parseHash('#/expressions/trend-up'), { view: 'group', id: 'trend-up' });
  assert.deepEqual(parseHash('#/contexts/ielts'), { view: 'context', id: 'ielts' });
  assert.deepEqual(parseHash('#/unknown'), { view: 'missing' });
  assert.deepEqual(parseHash('#/charts/%'), { view: 'missing' });
  assert.deepEqual(parseHash('#/charts/line/extra'), { view: 'chart', id: 'line' });
});

check('表达筛选只有四种值，空结果和重置都有明确来源', () => {
  const expressions = [
    { id: 'a', scenes: ['business'] },
    { id: 'b', scenes: ['everyday'] },
  ];
  let filter = sceneFilterReducer(initialSceneFilter, { type: 'select', value: 'business' });
  const view = filterExpressions(filter, expressions);
  assert.equal(view.items.length, 1);
  assert.equal(view.empty, false);
  filter = sceneFilterReducer(filter, { type: 'select', value: 'academic' });
  const none = filterExpressions(filter, expressions);
  assert.equal(none.items.length, 0);
  assert.equal(none.empty, true);
  assert.equal(sceneFilterReducer(filter, { type: 'reset' }), initialSceneFilter);
});

check('详情页正文只有原课程、实时分析和回退三种显示态', () => {
  assert.equal(lessonViewPhase(false, true), 'original');
  assert.equal(lessonViewPhase(true, true), 'live');
  assert.equal(lessonViewPhase(true, false), 'fallback');
});

console.log(`\nPASSED  ${checks.length}/${checks.length} state checks`);
