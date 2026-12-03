import type {ReactElement} from 'react';

import {render} from '@testing-library/react';

import EditorHostProvider from '@/host/HostProvider';
import type {Editor2DHost} from '@/host/host';

export {createFakeHost} from '@/host/fake-host';

/** `host` 를 준 채로 그린다. */
export function renderWithHost(ui: ReactElement, host: Editor2DHost) {
  return render(<EditorHostProvider host={host}>{ui}</EditorHostProvider>);
}
