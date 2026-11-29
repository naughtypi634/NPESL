/**
 * 图上数字输入框的状态：显示的数字、是否填错、是否正在输入。
 * 输入框失焦前，外部数字变化不能覆盖学习者正在输入的内容；
 * 失焦后再同步，避免出现“屏幕上的数字和图表里的数字不一样”。
 */
export interface PointDraft {
  text: string;
  invalid: boolean;
  focused: boolean;
}

export type PointDraftAction =
  | { type: 'focus' }
  | { type: 'blur' }
  | { type: 'input'; text: string; valid: boolean }
  | { type: 'sync'; value: number };

export function initialPointDraft(value: number): PointDraft {
  return { text: String(value), invalid: false, focused: false };
}

export function pointDraftReducer(state: PointDraft, action: PointDraftAction): PointDraft {
  switch (action.type) {
    case 'focus':
      return { ...state, focused: true };
    case 'blur':
      return { ...state, focused: false };
    case 'input':
      return { ...state, text: action.text, invalid: !action.valid };
    case 'sync':
      return {
        text: state.focused ? state.text : String(action.value),
        invalid: false,
        focused: state.focused,
      };
  }
  const unreachable: never = action;
  return unreachable;
}
