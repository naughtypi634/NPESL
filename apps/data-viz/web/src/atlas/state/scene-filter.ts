import type { Expression, Scene } from '../types';

/** 表达筛选只有四种互斥值；换到别的分类时整页重建，回到“全部”。 */
export type SceneFilter = Scene | 'all';
export type SceneFilterAction =
  | { type: 'select'; value: SceneFilter }
  | { type: 'reset' };

export const initialSceneFilter: SceneFilter = 'all';

export function sceneFilterReducer(_state: SceneFilter, action: SceneFilterAction): SceneFilter {
  switch (action.type) {
    case 'select':
      return action.value;
    case 'reset':
      return initialSceneFilter;
  }
  const unreachable: never = action;
  return unreachable;
}

/** 列表和“没有匹配项”的提示都从这里得出，页面不再各写一套条件。 */
export function filterExpressions(
  filter: SceneFilter,
  expressions: Expression[],
): { items: Expression[]; empty: boolean } {
  const items = filter === 'all'
    ? expressions
    : expressions.filter((expression) => expression.scenes.includes(filter));
  return { items, empty: items.length === 0 };
}
