import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';

import { ok } from '../../../../../shared/kernel/result';
import { WelcomeView } from './welcome.view';

/** A ponte de verdade, com o processo principal respondendo sempre `answer`. */
function answering(answer: Promise<unknown>) {
  return bridgeOf(imagoContracts, () => answer);
}

describe('WelcomeView', () => {
  test('[WELCOM-BUS-U01] shows the name of the app and the versions of the runtime', async () => {
    window.imago = answering(Promise.resolve(ok({ electron: '44', chrome: '140', node: '24' })));
    const view = render(<WelcomeView />);
    expect(view.getByText('Imago ADE').className).toBe('creator');
    expect(view.getByAltText('Imago').className).toBe('logo');
    expect((await view.findByText('Node v24')).textContent).toBe('Node v24');
  });
});
