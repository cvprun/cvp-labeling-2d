import {useMemo} from 'react';

import type {HostMutateOptions, HostMutation} from '@cvprun/labeling-2d';

/**
 * 메모리에서 바로 끝나는 변경을 host 포트의 `HostMutation` 꼴로 감싼다. 기다릴 것이 없어 `isPending` 은 늘
 * 거짓이다. `fn` 이 던지면 `mutateAsync` 가 거절되고, `mutate` 는 `onError` 를 부른다(없으면 콘솔에 남긴다).
 */
export function useMemoryMutation<V, R>(fn: (vars: V) => R): HostMutation<V, R> {
  return useMemo(
    () => ({
      mutate(vars: V, options?: HostMutateOptions<R>) {
        let result: R;
        try {
          result = fn(vars);
        } catch (err) {
          if (options?.onError) options.onError(err);
          else console.error(err);
          return;
        }
        options?.onSuccess?.(result);
      },
      mutateAsync: async (vars: V) => fn(vars),
      isPending: false,
    }),
    [fn]
  );
}
