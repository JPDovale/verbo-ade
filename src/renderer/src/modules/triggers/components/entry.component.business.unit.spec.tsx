import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { EntryComponent } from './entry.component';

describe('EntryComponent (triggers)', () => {
  test('[TGENTR-BUS-U01] the automations button, marked while their page is open, asks to open it', () => {
    document.documentElement.lang = 'en';
    const asked: string[] = [];
    const { container } = render(<EntryComponent active onOpen={() => asked.push('open')} />);
    const button = within(container).getByRole('button', { name: 'Automations' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.querySelector('svg')?.getAttribute('class')).toBe(
      'lucide lucide-calendar-clock shrink-0 size-5.5',
    );
    fireEvent.click(button);
    expect(asked).toStrictEqual(['open']);
  });

  test('[TGENTR-BUS-U02] closed, the button is not marked', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(<EntryComponent active={false} onOpen={() => {}} />);
    const button = within(container).getByRole('button', { name: 'Automações' });
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });
});
