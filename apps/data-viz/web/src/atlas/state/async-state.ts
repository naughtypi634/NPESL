/** 异步读取的三种状态：读取中、成功、失败。三种状态互斥，不会出现“既有数据又有错误”。 */
export type AsyncState<T> =
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; error: string };

export type AsyncAction<T> =
  | { type: 'start' }
  | { type: 'succeed'; data: T }
  | { type: 'fail'; error: string };

/** 请求变化只能回到读取中；旧请求回来时由调用方丢弃，不会写进状态。 */
export function asyncReducer<T>(_state: AsyncState<T>, action: AsyncAction<T>): AsyncState<T> {
  switch (action.type) {
    case 'start':
      return { status: 'loading' };
    case 'succeed':
      return { status: 'success', data: action.data };
    case 'fail':
      return { status: 'error', error: action.error };
  }
  const unreachable: never = action;
  return unreachable;
}
