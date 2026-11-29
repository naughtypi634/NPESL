import type { ChartRow } from '../data-tools';

/** 图上输入气泡正在编辑的原始单元格。 */
export interface PointEdit {
  rowIndex: number;
  field: string;
  label: string;
  value: number;
  x: number;
  y: number;
}

interface SessionCommon {
  /** 每次连续编辑开始前的旧数据，最多保留 20 步。 */
  history: ChartRow[][];
  /** 学习者选中的指标；无效值会在页面里回退到默认指标。 */
  metric: string;
}

/**
 * 一张图表的改数会话。三种状态互斥：
 * - original：没改过数；
 * - editing：输入气泡打开，rows 为 null 表示还没确认过新数字；
 * - edited：已改数，输入气泡已关闭。
 *
 * 原来的实现把 editedRows / history / pointEdit / pendingHistory 分散保存，
 * 可能出现“气泡开着却没有记下撤销点”的中间状态。现在全部转移都写在这里。
 */
export type ChartSession =
  | (SessionCommon & { mode: 'original' })
  | (SessionCommon & { mode: 'editing'; rows: ChartRow[] | null; target: PointEdit; snapshotted: boolean })
  | (SessionCommon & { mode: 'edited'; rows: ChartRow[] });

export type ChartSessionAction =
  | { type: 'reset' }
  | { type: 'metric'; value: string }
  | { type: 'open'; target: PointEdit }
  | { type: 'commit'; value: number; originalRows: ChartRow[] }
  | { type: 'close' }
  | { type: 'undo'; originalRows: ChartRow[] }
  | { type: 'restore' };

export const initialChartSession: ChartSession = {
  mode: 'original',
  history: [],
  metric: '',
};

export function chartSessionReducer(
  state: ChartSession,
  action: ChartSessionAction,
): ChartSession {
  switch (action.type) {
    case 'reset':
      return initialChartSession;

    case 'metric':
      return { ...state, metric: action.value };

    case 'open':
      return {
        ...state,
        mode: 'editing',
        rows: state.mode === 'original' ? null : state.rows,
        target: action.target,
        snapshotted: false,
        history: state.history,
      };

    case 'commit': {
      if (state.mode !== 'editing') return state;
      const previous = state.rows ?? action.originalRows;
      // 输入了和当前单元格相同的数字时不算一次改动，也不占撤销步数。
      const current = previous[state.target.rowIndex];
      if (current?.[state.target.field] === action.value) return state;
      const rows = previous.map((row, index) => (
        index === state.target.rowIndex
          ? { ...row, [state.target.field]: action.value }
          : row
      ));
      // 同一次气泡编辑只记一个撤销点，连续输入不会塞满历史。
      const history = state.snapshotted
        ? state.history
        : [...state.history, previous].slice(-20);
      return { ...state, rows, history, snapshotted: true };
    }

    case 'close': {
      if (state.mode !== 'editing') return state;
      const { history, metric } = state;
      return state.rows
        ? { mode: 'edited', rows: state.rows, history, metric }
        : { mode: 'original', history, metric };
    }

    case 'undo': {
      if (state.mode === 'original' || !state.history.length) return state;
      const history = state.history.slice(0, -1);
      const previous = state.history[state.history.length - 1];
      const rows = previous === action.originalRows ? null : previous;
      if (state.mode === 'editing') return { ...state, rows, history };
      return rows
        ? { mode: 'edited', rows, history, metric: state.metric }
        : { mode: 'original', history, metric: state.metric };
    }

    case 'restore':
      return { mode: 'original', history: [], metric: state.metric };
  }
  const unreachable: never = action;
  return unreachable;
}

/** 当前真正用于画图和计算的数据行。 */
export function sessionRows(session: ChartSession, originalRows: ChartRow[]): ChartRow[] {
  return session.mode === 'original' ? originalRows : session.rows ?? originalRows;
}

/** 是否已经改过数；输入气泡打开但还没确认时也保持原状。 */
export function sessionEdited(session: ChartSession): boolean {
  return session.mode === 'edited' || (session.mode === 'editing' && session.rows !== null);
}
