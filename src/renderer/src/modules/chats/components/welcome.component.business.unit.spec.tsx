import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { WelcomeComponent } from './welcome.component';

describe('WelcomeComponent (chats)', () => {
  test('[CHWELC-BUS-U01] shows the mark, a title and a hint, and nothing to write in', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<WelcomeComponent onConnect={() => {}} />);
    const view = within(container);
    expect(view.getByRole('img', { name: 'Verbo ADE' }).tagName).toBe('IMG');
    expect(view.getByText('Connect a provider', { selector: 'p' }).className).toBe(
      'text-base font-semibold text-text',
    );
    expect(
      view.getByText(
        'Verbo ADE chats through your own Claude Code or Codex account. Connect one to start talking.',
      ).className,
    ).toBe('text-xs text-faint');
    expect(view.queryByRole('textbox')).toBe(null);
  });

  test('[CHWELC-BUS-U02] the button leads to the connections', () => {
    const connects: string[] = [];
    const { container } = render(<WelcomeComponent onConnect={() => connects.push('connect')} />);
    fireEvent.click(within(container).getByRole('button', { name: 'Connect a provider' }));
    expect(connects).toStrictEqual(['connect']);
  });
});
