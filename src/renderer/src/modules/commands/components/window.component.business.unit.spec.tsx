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
  test('[CMWINC-BUS-U01] shows the queue of the project: live, how many run and wait and each command, and the settings of the file', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'commands:settings': ok({ concurrency: 2, queued: ['pnpm test*'] }),
      'commands:state': ok({ running: [command], waiting: [] }),
    });
    const { container, unmount } = render(<WindowComponent close={null} project={shop} />);
    const view = within(container);
    expect(view.getByText('Command queue of loja').textContent).toBe('Command queue of loja');
    expect((await view.findByText('pnpm test*')).tagName).toBe('SPAN');
    expect((await view.findByText('Running')).previousElementSibling?.textContent).toBe('1');
    expect(view.getByText('Waiting').previousElementSibling?.textContent).toBe('0');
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
    expect((await view.findByText('Running')).previousElementSibling?.textContent).toBe('0');
    expect(view.queryByRole('button', { name: 'Save' })).toBe(null);
    unmount();
  });

  test('[CMWINC-BUS-U03] a long command and its folder are cut, each entire on hover; the folder from its start, the end in sight', async () => {
    document.documentElement.lang = 'en';
    const cwd = '/home/ana/.verbo-ade/sandboxes/limites-globais-e-painel-inferior-legivel-8f8ef6';
    const long = {
      ...command,
      command: 'pnpm exec vitest run src/renderer/src/modules/commands/components',
      cwd,
    };
    mainAnswering({
      'commands:settings': ok({ concurrency: 2, queued: [] }),
      'commands:state': ok({ running: [], waiting: [long] }),
    });
    const { container, unmount } = render(<WindowComponent close={null} project={shop} />);
    const view = within(container);
    expect((await view.findByText(long.command)).getAttribute('title')).toBe(long.command);
    const end = view.getByText(cwd);
    expect(end.tagName).toBe('BDI');
    expect(end.parentElement?.getAttribute('dir')).toBe('rtl');
    expect(end.parentElement?.getAttribute('title')).toBe(cwd);
    unmount();
  });

  test('[CMWINC-BUS-U04] the title of the window, with a long folder name, is cut and entire on hover', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'commands:settings': ok({ concurrency: 2, queued: [] }),
      'commands:state': ok({ running: [], waiting: [] }),
    });
    const project = '/home/ana/limites-globais-e-painel-inferior-legivel-8f8ef6';
    const { container, unmount } = render(<WindowComponent close={null} project={project} />);
    const title = await within(container).findByText(
      'Command queue of limites-globais-e-painel-inferior-legivel-8f8ef6',
    );
    expect(title.getAttribute('title')).toBe(
      'Command queue of limites-globais-e-painel-inferior-legivel-8f8ef6',
    );
    unmount();
  });
});
