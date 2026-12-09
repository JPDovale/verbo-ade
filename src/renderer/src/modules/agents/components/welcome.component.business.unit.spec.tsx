import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { WelcomeComponent } from './welcome.component';

describe('WelcomeComponent', () => {
  test('[WELCOM-BUS-U01] shows the mark and the name of the app, a line, and the button to create an agent', () => {
    const { container } = render(<WelcomeComponent onCreate={() => {}} />);
    const view = within(container);
    expect(view.getByRole('img', { name: 'Verbo ADE' }).getAttribute('class')).toBe(
      'shrink-0 fill-current text-text size-20',
    );
    expect(view.getByText('Welcome to Verbo ADE').tagName).toBe('P');
    expect(
      view.getByText('Your agents and their rooms, side by side. Start by creating an agent.')
        .className,
    ).toBe('text-xs text-faint');
    expect(view.getByRole('button', { name: 'Create a new agent' }).className).toBe(
      'flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition disabled:pointer-events-none disabled:opacity-40 bg-accent text-chrome hover:brightness-110',
    );
  });

  test('[WELCOM-BUS-U02] the button asks to create an agent', () => {
    const asked: string[] = [];
    const { container } = render(<WelcomeComponent onCreate={() => asked.push('create')} />);
    fireEvent.click(within(container).getByRole('button', { name: 'Create a new agent' }));
    expect(asked).toStrictEqual(['create']);
  });

  test('[WELCOM-BUS-U03] with no account connected, the only way is to connect one', () => {
    const asked: string[] = [];
    const { container } = render(
      <WelcomeComponent
        connected={false}
        onConnect={() => asked.push('connect')}
        onCreate={() => asked.push('create')}
      />,
    );
    const view = within(container);
    expect(
      view.getByText(
        'Verbo ADE works through your own Claude Code or Codex account. Connect one to start.',
      ).className,
    ).toBe('text-xs text-faint');
    expect(view.queryByRole('button', { name: 'Create a new agent' })).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Connect an account' }));
    expect(asked).toStrictEqual(['connect']);
  });

  test('[WELCOM-BUS-U04] with chats in the section, a second button starts a chat', () => {
    const asked: string[] = [];
    const { container } = render(
      <WelcomeComponent onChat={() => asked.push('chat')} onCreate={() => asked.push('create')} />,
    );
    fireEvent.click(within(container).getByRole('button', { name: 'New chat' }));
    expect(asked).toStrictEqual(['chat']);
  });
});
