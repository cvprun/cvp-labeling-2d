import type {ReactNode} from 'react';

import {HostContext} from '@/host/context';
import type {Editor2DHost} from '@/host/host';

interface EditorHostProviderProps {
  /** 모듈 상수로 둔다. 렌더마다 바뀌면 훅 호출 순서가 보장되지 않는다. */
  host: Editor2DHost;
  children: ReactNode;
}

/** 2D 편집기에 host 포트를 준다(docs/guides/editor-boundary.md). */
export default function EditorHostProvider({host, children}: EditorHostProviderProps) {
  return <HostContext.Provider value={host}>{children}</HostContext.Provider>;
}
