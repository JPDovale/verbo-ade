import { render } from '@testing-library/react';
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
  test('[VERCMP-BUS-U01] shows that it is loading, then the three versions', async () => {
    window.imago = answering(Promise.resolve(ok({ electron: '44', chrome: '140', node: '24' })));
    const view = render(<VersionsComponent />);
    expect(view.getByText('Carregando versões…').textContent).toBe('Carregando versões…');
    expect((await view.findByText('Electron v44')).className).toBe('electron-version');
    expect(view.getByText('Chromium v140').className).toBe('chrome-version');
    expect(view.getByText('Node v24').className).toBe('node-version');
  });

  test('[VERCMP-BUS-U02] shows why the versions did not come', async () => {
    window.imago = answering(
      Promise.resolve(fail({ code: 'runtime-unknown', message: 'Sem versões.' })),
    );
    const view = render(<VersionsComponent />);
    expect((await view.findByText('Sem versões.')).className).toBe('versions');
  });
});
