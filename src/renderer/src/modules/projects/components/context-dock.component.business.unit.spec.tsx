import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ContextDockComponent } from './context-dock.component';

const contexts = [{ chat: 'chat', context: { at: '2026-12-02T12:00:00.000Z', used: 900 } }];

describe('ContextDockComponent', () => {
  test('[CONT0-BUS-U01] out of a project, the sidebar has only the context window, and folds like the environment', () => {
    document.documentElement.lang = 'en';
    localStorage.clear();
    const { container } = render(
      <ContextDockComponent chat="chat" contexts={contexts} nameOf={() => 'Claude Code'} />,
    );
    const view = within(container);
    const aside = within(view.getByRole('complementary', { name: 'Environment' }));
    expect(aside.getByText('Context window').textContent).toBe('Context window');
    expect(aside.getByRole('img').getAttribute('aria-label')).toBe('Claude Code: 900');
    fireEvent.click(aside.getByRole('button', { name: 'Hide environment' }));
    expect(view.queryByText('Context window')).toBe(null);
    expect(localStorage.getItem('verbo-ade.dock:chat')).toBe('closed');
  });

  test('[CONT0-BUS-U02] without any window there is no sidebar', () => {
    expect(render(<ContextDockComponent chat="chat" contexts={[]} />).container.innerHTML).toBe('');
  });
});
