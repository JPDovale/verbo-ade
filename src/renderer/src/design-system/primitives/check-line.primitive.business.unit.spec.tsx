import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { CheckLine } from './check-line.primitive';

/** Uma linha com a saída embaixo, aberta ou fechada. */
function shown(open: boolean) {
  return render(
    <CheckLine hint="Ver a saída" name="Lint" onPress={() => {}} open={open} passed={false}>
      <p>saída</p>
    </CheckLine>,
  );
}

describe('CheckLine', () => {
  test('[CHECKL-BUS-U01] a check that passed: the green badge with the tick, the name and what it is, not pressable', () => {
    const { container } = render(<CheckLine detail="Script" name="Lint" passed />);
    const badge = container.querySelector('svg')?.parentElement;
    expect(badge?.className).toBe(
      'flex size-5 shrink-0 items-center justify-center rounded-full bg-positive text-chrome',
    );
    expect(container.querySelector('[data-icon]')?.getAttribute('data-icon')).toBe('ok');
    expect(container.textContent).toBe('LintScript');
    expect(container.querySelector('button')).toBe(null);
  });

  test('[CHECKL-BUS-U02] a check that failed: the red badge with the x and why, in red', () => {
    const { container } = render(<CheckLine detail="código 2" name="Tipos" passed={false} />);
    expect(container.querySelector('svg')?.parentElement?.className).toContain('bg-danger');
    expect(container.querySelector('[data-icon]')?.getAttribute('data-icon')).toBe('close');
    expect(within(container).getByText('código 2').className).toBe(
      'text-xs break-words text-danger',
    );
  });

  test('[CHECKL-BUS-U03] pressable, the line says at the end what it does and presses as a whole', () => {
    const pressed: string[] = [];
    const { container } = render(
      <CheckLine
        hint="Abrir a execução"
        name="Unitários"
        onPress={() => pressed.push('run')}
        passed
      />,
    );
    const button = within(container).getByRole('button');
    expect(button.textContent).toBe('UnitáriosAbrir a execução');
    expect(button.hasAttribute('aria-expanded')).toBe(false);
    fireEvent.click(button);
    expect(pressed).toStrictEqual(['run']);
  });

  test('[CHECKL-BUS-U04] what it shows under it appears only while open, and the arrow turns down', () => {
    const closed = shown(false);
    expect(closed.container.querySelector('p')).toBe(null);
    expect(closed.container.querySelector('button')?.getAttribute('aria-expanded')).toBe('false');
    closed.unmount();
    const open = shown(true);
    expect(open.container.querySelector('p')?.parentElement?.className).toBe(
      'min-w-0 pr-3 pb-3 pl-11',
    );
    expect(open.container.querySelector('.rotate-90')).not.toBe(null);
    open.unmount();
  });
});
