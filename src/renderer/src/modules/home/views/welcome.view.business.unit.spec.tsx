import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ok } from '../../../../../shared/kernel/result';
import { WelcomeView } from './welcome.view';

describe('WelcomeView', () => {
  test('[WELCOM-BUS-U01] shows the name of the app and the versions of the runtime', async () => {
    window.imago = {
      system: {
        versions: () => Promise.resolve(ok({ electron: '44', chrome: '140', node: '24' })),
      },
    };
    const view = render(<WelcomeView />);
    expect(view.getByText('Imago ADE').className).toBe('creator');
    expect(view.getByAltText('Imago').className).toBe('logo');
    expect((await view.findByText('Node v24')).textContent).toBe('Node v24');
  });
});
