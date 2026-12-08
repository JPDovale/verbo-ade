import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ActionsComponent } from './actions.component';

describe('ActionsComponent', () => {
  test('[ACTION-BUS-U01] a single action with no title: new chat', () => {
    document.documentElement.lang = 'en';
    const asked: string[] = [];
    const { container } = render(<ActionsComponent onNewChat={() => asked.push('chat')} />);
    const view = within(container);
    expect(container.textContent).toBe('New chat');
    fireEvent.click(view.getByRole('button', { name: 'New chat' }));
    expect(asked).toStrictEqual(['chat']);
  });

  test('[ACTION-BUS-U02] in Portuguese', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(<ActionsComponent onNewChat={() => {}} />);
    expect(container.textContent).toBe('Novo chat');
    document.documentElement.lang = 'en';
  });
});
