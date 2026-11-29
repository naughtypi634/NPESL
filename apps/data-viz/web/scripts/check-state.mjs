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
  initialChartSession,
  initialPointDraft,
  pointDraftReducer,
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

console.log(`\nPASSED  ${checks.length}/${checks.length} state checks`);
