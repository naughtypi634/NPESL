/**
 * 图上一次点击的意图：这次点击是否已处理、最近悬停的标记、气泡落点。
 * 图库自身的点击和外层容器的点击属于同一次鼠标点击，必须只打开一个输入框；
 * 指针离开画布后，最近悬停的标记也不能再被用来打开气泡。
 */
import type { ChartEvent } from 'ztd-charts';

export interface IntentPoint {
  x: number;
  y: number;
}

export interface FigureIntent {
  phase: 'idle' | 'handled';
  hover: ChartEvent<Record<string, unknown>> | null;
  point: IntentPoint;
}

export type FigureIntentAction =
  | { type: 'hover'; event: ChartEvent<Record<string, unknown>> | null }
  | { type: 'point'; point: IntentPoint }
  | { type: 'pointerdown' }
  | { type: 'chartClick'; event: ChartEvent<Record<string, unknown>> }
  | { type: 'containerClick' }
  | { type: 'tick' }
  | { type: 'reset' };

export const initialFigureIntent: FigureIntent = {
  phase: 'idle',
  hover: null,
  point: { x: 160, y: 150 },
};

export interface FigureIntentResult {
  state: FigureIntent;
  /** 只有当本次点击确实要打开输入框时才给出命中的标记。 */
  open: ChartEvent<Record<string, unknown>> | null;
}

export function figureIntentReducer(
  state: FigureIntent,
  action: FigureIntentAction,
): FigureIntentResult {
  switch (action.type) {
    case 'hover':
      return { state: { ...state, hover: action.event }, open: null };
    case 'point':
      return { state: { ...state, point: action.point }, open: null };
    case 'pointerdown':
    case 'tick':
      return state.phase === 'idle'
        ? { state, open: null }
        : { state: { ...state, phase: 'idle' }, open: null };
    case 'chartClick':
      if (state.phase === 'handled') return { state, open: null };
      return { state: { ...state, phase: 'handled' }, open: action.event };
    case 'containerClick':
      if (state.phase === 'handled' || !state.hover) return { state, open: null };
      return { state: { ...state, phase: 'handled' }, open: state.hover };
    case 'reset':
      return { state: initialFigureIntent, open: null };
  }
  const unreachable: never = action;
  return unreachable;
}
