import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({
    t: (key: string) => key,
    changeLanguage: vi.fn(),
    getCurrentLanguage: () => 'en',
  }),
}));

import ToolSidebar from '@/components/ToolSidebar';

describe('ToolSidebar', () => {
  it('renders all tool buttons', () => {
    render(<ToolSidebar activeTool="select" />);
    expect(
      screen.getByRole('button', {name: /annotate\.tools\.select/i})
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: /annotate\.tools\.pan/i})
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: /annotate\.tools\.rectangle/i})
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: /annotate\.tools\.polygon \(/i})
    ).toBeInTheDocument();
  });

  it('marks active tool with aria-pressed', () => {
    render(<ToolSidebar activeTool="rectangle" />);
    const rect = screen.getByRole('button', {name: /annotate\.tools\.rectangle/i});
    expect(rect).toHaveAttribute('aria-pressed', 'true');
  });

  it('calls onToolChange when a tool is clicked', async () => {
    const user = userEvent.setup();
    const onToolChange = vi.fn();
    render(<ToolSidebar activeTool="select" onToolChange={onToolChange} />);
    await user.click(
      screen.getByRole('button', {name: /annotate\.tools\.polygon \(/i})
    );
    expect(onToolChange).toHaveBeenCalledWith('polygon');
  });

  const classMenuProps = {
    activeTool: 'select',
    activeClassId: 'c1',
    toolClassOptions: {
      rectangle: [
        {id: 'c1', name: 'Car', color: '#ff0000', hotkey: '1'},
        {id: 'c2', name: 'Truck', color: '#00ff00', hotkey: null},
      ],
    },
  } as const;

  async function openClassMenu(user: ReturnType<typeof userEvent.setup>) {
    const rect = screen.getByRole('button', {name: /annotate\.tools\.rectangle/i});
    await user.pointer({keys: '[MouseRight]', target: rect});
    return screen.findByRole('option', {name: /Truck/});
  }

  it('opens a class menu on right-click and reports the picked class', async () => {
    const user = userEvent.setup({pointerEventsCheck: 0});
    const onToolClassSelect = vi.fn();
    render(<ToolSidebar {...classMenuProps} onToolClassSelect={onToolClassSelect} />);
    const truck = await openClassMenu(user);
    await user.click(truck);
    expect(onToolClassSelect).toHaveBeenCalledWith('rectangle', 'c2');
    // Picking a class must also close the menu (cmdk items do not auto-close).
    expect(screen.queryByRole('option', {name: /Truck/})).toBeNull();
  });

  it('marks the active class like a pressed button', async () => {
    const user = userEvent.setup({pointerEventsCheck: 0});
    render(<ToolSidebar {...classMenuProps} />);
    await openClassMenu(user);
    expect(screen.getByRole('option', {name: /Car/})).toHaveAttribute(
      'data-active',
      'true'
    );
    expect(screen.getByRole('option', {name: /Truck/})).not.toHaveAttribute(
      'data-active'
    );
  });

  it('filters classes as the user types', async () => {
    const user = userEvent.setup({pointerEventsCheck: 0});
    render(<ToolSidebar {...classMenuProps} />);
    await openClassMenu(user);
    await user.keyboard('tru');
    expect(screen.queryByRole('option', {name: /Car/})).toBeNull();
    expect(screen.getByRole('option', {name: /Truck/})).toBeInTheDocument();
  });

  it('opens no class menu for tools without class options', async () => {
    const user = userEvent.setup({pointerEventsCheck: 0});
    render(<ToolSidebar activeTool="select" toolClassOptions={{}} />);
    const pan = screen.getByRole('button', {name: /annotate\.tools\.pan/i});
    await user.pointer({keys: '[MouseRight]', target: pan});
    expect(screen.queryByRole('option')).toBeNull();
  });
});
