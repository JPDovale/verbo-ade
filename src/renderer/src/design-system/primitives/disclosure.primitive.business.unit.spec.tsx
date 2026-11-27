import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Disclosure } from './disclosure.primitive';

describe('Disclosure', () => {
  test('[DISCLO-BUS-U01] closed, only the summary line, whose press asks to open', () => {
    const toggled: string[] = [];
    const { container } = render(
      <Disclosure label="Bash" onToggle={() => toggled.push('toggle')} open={false} summary="ls">
        <span>saída</span>
      </Disclosure>,
    );
    const line = within(container).getByRole('button', { name: 'Bash' });
    expect(line.getAttribute('aria-expanded')).toBe('false');
    expect(line.firstElementChild?.className).toBe(
      'flex shrink-0 text-faint transition-transform ',
    );
    expect(within(container).queryByText('saída')).toBe(null);
    fireEvent.click(line);
    expect(toggled).toStrictEqual(['toggle']);
  });

  test('[DISCLO-BUS-U02] open, the arrow turns down and the content shows indented below', () => {
    const { container } = render(
      <Disclosure label="Bash" onToggle={() => {}} open summary="ls">
        <span>saída</span>
      </Disclosure>,
    );
    const line = within(container).getByRole('button', { name: 'Bash' });
    expect(line.getAttribute('aria-expanded')).toBe('true');
    expect(line.firstElementChild?.className).toBe(
      'flex shrink-0 text-faint transition-transform rotate-90',
    );
    expect(within(container).getByText('saída').parentElement?.className).toBe(
      'flex min-w-0 flex-col gap-1.5 pl-6',
    );
  });
});
