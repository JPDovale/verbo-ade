import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';

import { fail, ok } from '../../../../../shared/kernel/result';
import { VersionsComponent } from './versions.component';

/** A ponte de verdade, com o processo principal respondendo sempre `answer`. */
function answering(answer: Promise<unknown>) {
  return bridgeOf(imagoContracts, () => answer);
}

describe('VersionsComponent', () => {
  test('[VERCMP-BUS-U01] shows that it is loading, then the three versions in a list', async () => {
    window.imago = answering(Promise.resolve(ok({ electron: '44', chrome: '140', node: '24' })));
    const { container } = render(<VersionsComponent />);
    const view = within(container);
    expect(container.innerHTML).toBe(
      '<p class="text-base font-semibold text-muted">Carregando versões…</p>',
    );
    const items = await view.findAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toStrictEqual([
      'Electron v44',
      'Chromium v140',
      'Node v24',
    ]);
    expect(container.firstChild?.nodeName).toBe('UL');
    expect(view.getByRole('list').childNodes).toHaveLength(3);
  });

  test('[VERCMP-BUS-U02] shows why the versions did not come, in a muted tone', async () => {
    window.imago = answering(
      Promise.resolve(fail({ code: 'runtime-unknown', message: 'Sem versões.' })),
    );
    const { container } = render(<VersionsComponent />);
    const reason = await within(container).findByText('Sem versões.');
    expect(reason.nodeName).toBe('P');
    expect(reason.className).toBe('text-base font-semibold text-muted');
    expect(container.childNodes).toHaveLength(1);
  });
});
