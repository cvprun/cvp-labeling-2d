import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import DisplaySettingsPanel from '@/components/DisplaySettingsPanel';
import {useAnnotationEditor} from '@/store/annotation-editor';

// i18n 은 키를 그대로 돌려주게 두고 키로 단언한다.
vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({t: (key: string) => key}),
}));

describe('DisplaySettingsPanel', () => {
  it('renders 2D appearance and canvas-guide settings', () => {
    render(<DisplaySettingsPanel />);

    expect(screen.getByRole('switch', {name: 'annotate.display.labels'})).toBeTruthy();
    expect(screen.getByRole('switch', {name: 'annotate.display.ruler'})).toBeTruthy();
    expect(
      screen.getByRole('switch', {name: 'annotate.display.crosshair'})
    ).toBeTruthy();
  });

  it('toggles the ruler in the editor store', async () => {
    const user = userEvent.setup();
    render(<DisplaySettingsPanel />);

    const before = useAnnotationEditor.getState().showRuler;
    await user.click(screen.getByRole('switch', {name: 'annotate.display.ruler'}));
    expect(useAnnotationEditor.getState().showRuler).toBe(!before);
  });
});
