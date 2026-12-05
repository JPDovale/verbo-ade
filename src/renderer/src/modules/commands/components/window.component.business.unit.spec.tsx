import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { WindowComponent } from './window.component';

/** A ponte de verdade, com o servidor respondendo o que se der. */
function mainAnswering(answers: Record<string, unknown>): void {
  window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(answers[channel]));
}

const shop = '/home/ana/loja';
const command = { id: 'a', command: 'pnpm test', cwd: shop, since: '2026-12-05T10:00:00.000Z' };

describe('WindowComponent', () => {
  test('[CMWINC-BUS-U01] shows the queue of the project: the settings of the file and, live, what runs', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'commands:settings': ok({ concurrency: 2, queued: ['pnpm test*'] }),
      'commands:state': ok({ running: [command], waiting: [] }),
    });
    const { container, unmount } = render(<WindowComponent close={null} project={shop} />);
    const view = within(container);
    expect(view.getByText('Command queue of loja').textContent).toBe('Command queue of loja');
    const patterns = await view.findByRole('textbox', { name: 'Commands that wait their turn' });
    expect(patterns.textContent).toBe('pnpm test*');
    expect((await view.findByText('1 running, 0 waiting')).textContent).toBe(
      '1 running, 0 waiting',
    );
    expect(view.getByText('pnpm test').textContent).toBe('pnpm test');
    unmount();
  });

  test('[CMWINC-BUS-U02] a file that cannot be read says why, and the queue still shows', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'commands:settings': fail({
        code: 'invalid-commands',
        message: '.verbo/commands.yaml: broken',
      }),
      'commands:state': ok({ running: [], waiting: [] }),
    });
    const { container, unmount } = render(<WindowComponent close={null} project={shop} />);
    const view = within(container);
    expect((await view.findByText('.verbo/commands.yaml: broken')).textContent).toBe(
      '.verbo/commands.yaml: broken',
    );
    expect((await view.findByText('No command in the queue now.')).textContent).toBe(
      'No command in the queue now.',
    );
    expect(view.queryByRole('button', { name: 'Save' })).toBe(null);
    unmount();
  });
});
