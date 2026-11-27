import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ColorChoice } from './color-choice.primitive';

const NOTHING = (): void => undefined;

describe('ColorChoice', () => {
  test('[COLORC-BUS-U01] is a coloured circle, a button named by the colour, not pressed', () => {
    const { container } = render(
      <ColorChoice color="mint" label="Menta" onPress={NOTHING} pressed={false} />,
    );
    expect(container.innerHTML).toBe(
      '<button aria-label="Menta" aria-pressed="false" class="size-6 shrink-0 rounded-full transition bg-mascot-mint hover:scale-110" title="Menta" type="button"></button>',
    );
  });

  test('[COLORC-BUS-U02] the chosen one is pressed and ringed in the accent', () => {
    const { container } = render(
      <ColorChoice color="violet" label="Violeta" onPress={NOTHING} pressed />,
    );
    const button = within(container).getByRole('button', { name: 'Violeta' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.className).toBe(
      'size-6 shrink-0 rounded-full transition bg-mascot-violet outline-2 outline-offset-2 outline-accent',
    );
  });

  test('[COLORC-BUS-U03] calls onPress when pressed', () => {
    const calls: string[] = [];
    const { container } = render(
      <ColorChoice color="pink" label="Rosa" onPress={() => calls.push('press')} pressed={false} />,
    );
    fireEvent.click(within(container).getByRole('button'));
    expect(calls).toStrictEqual(['press']);
  });
});
