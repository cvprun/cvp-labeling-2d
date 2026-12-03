import {createContext, useContext} from 'react';

import type {Editor2DHost} from '@/host/host';

export const HostContext = createContext<Editor2DHost | null>(null);

/** host 포트. `EditorHostProvider` 밖에서 부르면 던진다. */
export function useHost(): Editor2DHost {
  const host = useContext(HostContext);
  if (!host) {
    throw new Error('2D 편집기는 EditorHostProvider 안에서 그린다.');
  }
  return host;
}
