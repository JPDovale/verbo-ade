import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { EntryComponent } from './entry.component';

describe('EntryComponent', () => {
  test('[ENTRY-BUS-U01] the browser in the activity bar opens its window, highlighted while open', () => {
    const opened: string[] = [];
    const closed = render(<EntryComponent active={false} onOpen={() => opened.push('x')} />);
    const button = within(closed.container).getByRole('button', { name: 'Browser' });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.querySelector('svg')?.getAttribute('data-icon')).toBe('browser');
    fireEvent.click(button);
    expect(opened).toStrictEqual(['x']);
    const open = render(<EntryComponent active onOpen={() => {}} />);
    expect(within(open.container).getByRole('button').getAttribute('aria-pressed')).toBe('true');
  });
});
