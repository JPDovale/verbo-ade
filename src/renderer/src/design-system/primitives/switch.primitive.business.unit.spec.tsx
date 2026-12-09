import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Switch } from './switch.primitive';

describe('Switch', () => {
  test('[SWITCH-BUS-U01] off, pressing it asks to turn it on; on, to turn it off', () => {
    const asked: boolean[] = [];
    const { container, rerender } = render(
      <Switch label="Ligado" on={false} onChange={(on) => asked.push(on)} />,
    );
    const view = within(container);
    fireEvent.click(view.getByRole('switch', { name: 'Ligado' }));
    rerender(<Switch label="Ligado" on onChange={(on) => asked.push(on)} />);
    expect(view.getByRole('switch').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(view.getByRole('switch'));
    expect(asked).toStrictEqual([true, false]);
  });

  test('[SWITCH-BUS-U02] disabled, it does not answer', () => {
    const asked: boolean[] = [];
    const { container } = render(
      <Switch disabled label="Ligado" on={false} onChange={(on) => asked.push(on)} />,
    );
    fireEvent.click(within(container).getByRole('switch'));
    expect(asked).toStrictEqual([]);
  });
});
