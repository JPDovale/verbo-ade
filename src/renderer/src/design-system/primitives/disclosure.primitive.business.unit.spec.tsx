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

  test('[DISCLO-BUS-U03] an action sits at the end of the line, and pressing it does not open it', () => {
    const pressed: string[] = [];
    const { container } = render(
      <Disclosure
        action={
          <button onClick={() => pressed.push('action')} type="button">
            Parar
          </button>
        }
        label="loja"
        onToggle={() => pressed.push('toggle')}
        open={false}
        summary="loja"
      >
        portas
      </Disclosure>,
    );
    const action = within(container).getByRole('button', { name: 'Parar' });
    expect(action.previousElementSibling?.getAttribute('aria-label')).toBe('loja');
    expect(action.parentElement?.className).toBe(
      'flex h-7 min-w-0 items-center gap-0.5 rounded-md pr-0.5 transition-colors hover:bg-line',
    );
    fireEvent.click(action);
    expect(pressed).toStrictEqual(['action']);
  });
});
