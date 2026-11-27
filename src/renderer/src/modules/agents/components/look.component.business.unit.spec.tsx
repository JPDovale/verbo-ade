import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useDraft } from '../hooks/use-draft.hook';
import { LookComponent } from './look.component';

/** O componente com um rascunho de verdade, sorteado sempre na primeira opção. */
function Harness() {
  const editor = useDraft([], () => 0);
  return <LookComponent editor={editor} />;
}

/** Os nomes das opções escolhidas. */
function pressedOf(container: HTMLElement) {
  return within(container)
    .getAllByRole('button', { pressed: true })
    .map((button) => button.getAttribute('aria-label'));
}

describe('LookComponent', () => {
  test('[LOOK-BUS-U01] loose on the screen: the ten bodies drawn in the chosen colour, and the sixteen colour circles', () => {
    const { container } = render(<Harness />);
    const view = within(container);
    expect(view.getByText('Shape').tagName).toBe('P');
    expect(view.getByText('Colour').tagName).toBe('P');
    expect(container.querySelectorAll('[data-mascot]')).toHaveLength(10);
    expect(view.getAllByRole('button')).toHaveLength(26);
    expect(pressedOf(container)).toStrictEqual(['Classic', 'Red']);
    expect(
      view
        .getByRole('button', { name: 'Flower' })
        .querySelector('svg > path')
        ?.getAttribute('class'),
    ).toBe('fill-mascot-red stroke-mascot-red');
  });

  test('[LOOK-BUS-U02] choosing a body marks it', () => {
    const { container } = render(<Harness />);
    fireEvent.click(within(container).getByRole('button', { name: 'Sun' }));
    expect(pressedOf(container)).toStrictEqual(['Sun', 'Red']);
  });

  test('[LOOK-BUS-U03] choosing a colour marks it and repaints the bodies', () => {
    const { container } = render(<Harness />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Mint' }));
    expect(pressedOf(container)).toStrictEqual(['Classic', 'Mint']);
    expect(
      view
        .getByRole('button', { name: 'Burst' })
        .querySelector('svg > path')
        ?.getAttribute('class'),
    ).toBe('fill-mascot-mint stroke-mascot-mint');
  });
});
