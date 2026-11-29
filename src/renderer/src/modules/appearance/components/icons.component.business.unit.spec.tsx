import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { IconsComponent } from './icons.component';

/** A ponte de verdade, sem pacotes do usuário. */
function quiet(): void {
  window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok({ packs: [] })));
}

/** As opções abertas: o nome e se estão marcadas. */
function optionsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('button[aria-pressed]'), (button) => [
    button.textContent,
    button.getAttribute('aria-pressed'),
  ]);
}

describe('IconsComponent', () => {
  test('[ICONS-BUS-U01] is a setting row showing the pack in use, drawn by itself', () => {
    quiet();
    const { container } = render(<IconsComponent icons="neon" onChoose={() => {}} />);
    expect(container.firstElementChild?.textContent).toBe(
      'IconsHow agents and providers are drawn. Add your own in ~/.verbo-ade/icons.Neon',
    );
    const trigger = within(container).getByRole('button', { name: 'Icons' });
    expect(
      Array.from(trigger.querySelectorAll('[data-mascot]'), (mascot) =>
        mascot.getAttribute('data-mascot'),
      ),
    ).toStrictEqual(['classic', 'sun']);
    expect(trigger.querySelector('path[stroke-width="7"]')?.getAttribute('opacity')).toBe('0.22');
  });

  test('[ICONS-BUS-U02] the open list offers every pack and hands the chosen one on', () => {
    quiet();
    const chosen: string[] = [];
    const { container } = render(
      <IconsComponent icons="eclipse" onChoose={(icons) => chosen.push(icons)} />,
    );
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Icons' }));
    expect(optionsOf(container)).toStrictEqual([
      ['Eclipse', 'true'],
      ['Estrela', 'false'],
      ['Constelação', 'false'],
      ['Neon', 'false'],
      ['Pixel', 'false'],
      ['Planeta', 'false'],
      ['Terminal', 'false'],
    ]);
    fireEvent.click(view.getByText('Pixel'));
    expect(chosen).toStrictEqual(['pixel']);
  });

  test('[ICONS-BUS-U03] an unknown pack shows the Eclipse', () => {
    quiet();
    const { container } = render(<IconsComponent icons="sumiu" onChoose={() => {}} />);
    expect(within(container).getByRole('button', { name: 'Icons' }).textContent).toBe('Eclipse');
  });
});
