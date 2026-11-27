import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Choice } from './choice.primitive';

const NOTHING = (): void => undefined;
const BASE = 'flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors';

describe('Choice', () => {
  test('[CHOICE-BUS-U01] is a square button named by the label, not pressed, with the drawing inside', () => {
    const { container } = render(
      <Choice label="Cometa" onPress={NOTHING} pressed={false}>
        <span>desenho</span>
      </Choice>,
    );
    expect(container.innerHTML).toBe(
      `<button aria-label="Cometa" aria-pressed="false" class="${BASE} hover:bg-line" title="Cometa" type="button"><span>desenho</span></button>`,
    );
  });

  test('[CHOICE-BUS-U02] the chosen one is pressed and highlighted like the open page of a bar', () => {
    const { container } = render(
      <Choice label="Flor" onPress={NOTHING} pressed>
        <span>desenho</span>
      </Choice>,
    );
    const button = within(container).getByRole('button', { name: 'Flor' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.className).toBe(`${BASE} bg-line`);
  });

  test('[CHOICE-BUS-U03] calls onPress when pressed', () => {
    const calls: string[] = [];
    const { container } = render(
      <Choice label="Flor" onPress={() => calls.push('press')} pressed={false}>
        <span>desenho</span>
      </Choice>,
    );
    fireEvent.click(within(container).getByRole('button'));
    expect(calls).toStrictEqual(['press']);
  });
});
