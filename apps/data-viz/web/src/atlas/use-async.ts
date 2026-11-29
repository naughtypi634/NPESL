import { useEffect, useReducer } from 'react';

import { asyncReducer, type AsyncState } from './state';

/**
 * 按 key 读取内容。返回明确的读取中 / 成功 / 失败状态，
 * 切换 key 时立刻回到读取中，旧请求即使后到也不会覆盖新结果。
 */
export function useAsync<T>(load: () => Promise<T>, key: string): AsyncState<T> {
  const [state, dispatch] = useReducer(asyncReducer<T>, { status: 'loading' });

  useEffect(() => {
    let alive = true;
    dispatch({ type: 'start' });
    load()
      .then((value) => {
        if (alive) dispatch({ type: 'succeed', data: value });
      })
      .catch((reason: unknown) => {
        if (alive) dispatch({ type: 'fail', error: reason instanceof Error ? reason.message : String(reason) });
      });
    return () => {
      alive = false;
    };
    // load is a stable loader from ../loader, key identifies the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state;
}
