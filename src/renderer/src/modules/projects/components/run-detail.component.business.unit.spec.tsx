import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { RunDetailComponent } from './run-detail.component';

/** A ponte com a saída esperando (como no servidor sem nada novo), anotando os canais pedidos. */
function mainWaiting(): string[] {
  const channels: string[] = [];
  window.verbo = bridgeOf(verboContracts, (channel) => {
    channels.push(channel);
    return new Promise(() => {});
  });
  return channels;
}

const shop = '/home/ana/loja';
const failed: TestRun = {
  id: 't-t2',
  project: shop,
  source: shop,
  branch: 'main',
  commit: 'f00dbabe99',
  base: null,
  suites: ['unit', 'e2e', 'lint'],
  requester: 'chat-1',
  agent: 'rigel',
  status: 'failed',
  slot: 1,
  ahead: 0,
  created: '2026-11-26T12:00:00.000Z',
  started: '2026-11-26T12:00:00.000Z',
  finished: '2026-11-26T12:01:05.000Z',
  results: [
    { suite: 'unit', status: 'passed', code: 0, seconds: 3, tail: 'ok' },
    { suite: 'e2e', status: 'timeout', code: null, seconds: 60, tail: 'lento' },
    { suite: 'lint', status: 'failed', code: 1, seconds: 2, tail: 'erro' },
  ],
  error: 'O setup falhou.',
};
const running: TestRun = {
  ...failed,
  id: 't-t3',
  status: 'running',
  finished: null,
  results: [{ suite: 'unit', status: 'passed', code: 0, seconds: 3, tail: 'ok' }],
  error: null,
};

/** O que a barra da saída diz: do que é a saída e as ações dela. */
function barOf(container: HTMLElement): string | null | undefined {
  return container.querySelector('section')?.firstElementChild?.textContent;
}

describe('RunDetailComponent', () => {
  test('[RUNDET-BUS-U01] a finished run shows its state, who asked, where the code came from, how long it took, the error and its suites, opening on the first that failed', () => {
    document.documentElement.lang = 'en';
    const channels = mainWaiting();
    const { container, unmount } = render(
      <RunDetailComponent
        face={<i>rosto</i>}
        name="Rigel"
        onCancel={vi.fn()}
        onRun={vi.fn()}
        place="the project"
        run={failed}
      />,
    );
    const view = within(container);
    expect(view.getByText('main · f00dbab · the project · took 1min 5s').textContent).toBe(
      'main · f00dbab · the project · took 1min 5s',
    );
    expect(view.getByText('O setup falhou.').textContent).toBe('O setup falhou.');
    expect(view.getByText('rosto').textContent).toBe('rosto');
    expect(view.getByText('Rigel').textContent).toBe('Rigel');
    expect(view.getByRole('img', { name: 'How long each suite took' })).toBeInstanceOf(SVGElement);
    expect(view.getByRole('button', { name: 'Open the output of lint (failed)' })).toBeInstanceOf(
      HTMLButtonElement,
    );
    expect(barOf(container)).toBe('Output ofe2eWhole output');
    expect(channels).toStrictEqual(['tests:log']);
    unmount();
  });

  test('[RUNDET-BUS-U02] after it ends, it runs again all the suites or only the failed ones (the ones that timed out too)', () => {
    document.documentElement.lang = 'en';
    mainWaiting();
    const asked: (readonly string[])[] = [];
    const { container, unmount } = render(
      <RunDetailComponent
        face={null}
        name="Rigel"
        onCancel={vi.fn()}
        onRun={(suites) => asked.push(suites)}
        place="the project"
        run={failed}
      />,
    );
    const view = within(container);
    expect(view.queryByRole('button', { name: 'Cancel' })).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Run the failed ones' }));
    fireEvent.click(view.getByRole('button', { name: 'Run again' }));
    expect(asked).toStrictEqual([
      ['e2e', 'lint'],
      ['unit', 'e2e', 'lint'],
    ]);
    unmount();
  });

  test('[RUNDET-BUS-U03] while it runs it only cancels, and the output is the whole one until a suite is chosen (and back)', () => {
    document.documentElement.lang = 'en';
    mainWaiting();
    const cancelled: string[] = [];
    const { container, unmount } = render(
      <RunDetailComponent
        face={null}
        name="Rigel"
        onCancel={() => cancelled.push('cancel')}
        onRun={vi.fn()}
        place="the project"
        run={running}
      />,
    );
    const view = within(container);
    expect(view.queryByRole('button', { name: 'Run again' })).toBe(null);
    expect(view.getByText('main · f00dbab · the project').textContent).toBe(
      'main · f00dbab · the project',
    );
    fireEvent.click(view.getByRole('button', { name: 'Cancel' }));
    expect(cancelled).toStrictEqual(['cancel']);
    expect(barOf(container)).toBe('Output ofWhole output');
    fireEvent.click(view.getByRole('button', { name: 'Open the output of unit (passed)' }));
    expect(barOf(container)).toBe('Output ofunitWhole output');
    fireEvent.click(view.getByRole('button', { name: 'Whole output' }));
    expect(barOf(container)).toBe('Output ofWhole output');
    unmount();
  });

  test('[RUNDET-BUS-U04] the name of who asked, cut short, shows itself entire on hover', () => {
    document.documentElement.lang = 'en';
    mainWaiting();
    const name = 'Rigel, a implementadora das specs do renderer';
    const { container, unmount } = render(
      <RunDetailComponent
        face={null}
        name={name}
        onCancel={vi.fn()}
        onRun={vi.fn()}
        place="the project"
        run={failed}
      />,
    );
    const asker = within(container).getByText(name);
    expect(asker.className).toBe('min-w-0 truncate text-sm text-muted');
    expect(asker.getAttribute('title')).toBe(name);
    unmount();
  });
});
