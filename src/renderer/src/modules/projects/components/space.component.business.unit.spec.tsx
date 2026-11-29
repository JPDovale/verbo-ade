import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { SpaceComponent } from './space.component';

/** A ponte de verdade com um projeto aberto. */
function mainAnswering(): void {
  window.verbo = bridgeOf(verboContracts, () =>
    Promise.resolve(
      ok({ projects: [{ path: '/loja', name: 'Loja', person: 'ana' }], invalid: [] }),
    ),
  );
}

describe('SpaceComponent', () => {
  test('[SPACE-BUS-U01] shows the personal space and, chosen a project, gives its root', async () => {
    document.documentElement.lang = 'en';
    mainAnswering();
    const onChoose = vi.fn();
    const { container } = render(<SpaceComponent onChoose={onChoose} place={undefined} />);
    const view = within(container);
    const space = view.getByRole('button', { name: 'Space' });
    expect(space.textContent).toBe('Personal');
    fireEvent.click(space);
    fireEvent.click(await view.findByRole('button', { name: 'Loja' }));
    expect(onChoose.mock.calls).toStrictEqual([['/loja']]);
  });

  test('[SPACE-BUS-U02] a project folder is shown by the project name, and the personal space has no folder', async () => {
    document.documentElement.lang = 'en';
    mainAnswering();
    const onChoose = vi.fn();
    const { container } = render(<SpaceComponent onChoose={onChoose} place="/loja" />);
    const view = within(container);
    expect(await view.findByText('Loja')).toBeInstanceOf(HTMLElement);
    fireEvent.click(view.getByRole('button', { name: 'Space' }));
    fireEvent.click(view.getByRole('button', { name: 'Personal' }));
    expect(onChoose.mock.calls).toStrictEqual([[undefined]]);
  });
});
