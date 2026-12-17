import { act, fireEvent, render, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Sandbox, TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { RunningComponent } from './running.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';

/** Uma execução de testes rodando no projeto. */
const running: TestRun = {
  id: 't-t1',
  project: '/loja',
  source: '/loja',
  branch: 'main',
  commit: 'abc123',
  base: null,
  suites: ['unit'],
  requester: null,
  status: 'running',
  slot: 1,
  ahead: 0,
  created: '2026-11-26T12:00:00.000Z',
  started: '2026-11-26T12:00:00.000Z',
  finished: null,
  results: [],
  error: null,
};

/** Um sandbox no ar no projeto. */
const up: Sandbox = {
  id: 'login',
  kind: 'sandbox',
  project: '/loja',
  name: 'login',
  path: '/loja/.verbo/sandboxes/login',
  from: 'main',
  branch: 'verbo/login',
  ports: { PORT: 4100 },
  status: 'running',
  url: 'http://localhost:4100',
  error: null,
};

/**
 * A ponte de verdade: um agente no lugar pedido, nenhuma sala, a fila de testes dada (vazia, cada
 * execução rodando com uma bateria por fazer) e os sandboxes dados (nenhum, todos no ar).
 */
function mainAnswering(runs: readonly TestRun[] = [], sandboxes: readonly Sandbox[] = []): void {
  const answers: Record<string, unknown> = {
    'tests:list': ok({ parallel: 1, suites: [], runs, total: runs.length }),
    'tests:queue': ok({
      running: runs.map((run) => ({ ...run, failed: 0 })),
      queued: [],
      suites: { passed: 0, failed: 0, pending: runs.length },
    }),
    'sandboxes:list': ok({ sandboxes, limits: {} }),
    'sandboxes:tally': ok({ running: sandboxes.length, moving: 0, up: sandboxes.length }),
    'commands:state': ok({ running: [], waiting: [] }),
    'agents:list': ok({ agents: [], invalid: [], revisions: {} }),
    'agents:scripts': ok({ scripts: {} }),
    'rooms:list': ok({ rooms: [], invalid: [], revisions: {} }),
    'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
    'projects:branches': ok({ branches: ['main'], current: 'main', base: null }),
  };
  window.verbo = bridgeOf(verboContracts, (channel) =>
    Promise.resolve({ ...HARNESSES, ...answers }[channel]),
  );
}

/** O que anda no lugar dado, anotando a última janela pedida. */
function Harness({ root }: { readonly root?: string }) {
  const [asked, setAsked] = useState('');
  return (
    <>
      <RunningComponent
        chats={undefined}
        group={{ root, sandboxes: [], folders: [], header: { title: 'Loja' } }}
        onOpen={(context) => setAsked(JSON.stringify(context))}
      />
      <output data-asked>{asked}</output>
    </>
  );
}

/** Os harnesses como os adapters se declaram, que a interface pede ao servidor. */
const HARNESSES: Record<string, unknown> = {
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
};

describe('RunningComponent', () => {
  test('[AGRUNC-BUS-U01] a project with tests going shows the queue as a status item, opening its tests', async () => {
    document.documentElement.lang = 'en';
    mainAnswering([running]);
    const { container, unmount } = render(<Harness root="/loja" />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Tests 1 running · 1 suite left' }));
    expect(container.querySelector('output[data-asked]')?.textContent).toBe(
      '{"kind":"tests","slug":"/loja"}',
    );
    unmount();
  });

  test('[AGRUNC-BUS-U02] a project with a sandbox up shows it as a status item, opening that sandbox', async () => {
    document.documentElement.lang = 'en';
    mainAnswering([], [up]);
    const { container, unmount } = render(<Harness root="/loja" />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Sandboxes 1 up' }));
    expect(container.querySelector('output[data-asked]')?.textContent).toBe(
      '{"kind":"sandbox","slug":"login"}',
    );
    unmount();
  });

  test('[AGRUNC-BUS-U03] the personal folder shows nothing', async () => {
    mainAnswering([running], [up]);
    const { container, unmount } = render(<Harness />);
    await act(() => Promise.resolve());
    expect(container.querySelectorAll('button')).toHaveLength(0);
    expect(within(container).queryByText('In this project')).toBe(null);
    unmount();
  });

  test('[AGRUNC-BUS-U04] the status items are a section of the details, stacked below its title', async () => {
    document.documentElement.lang = 'en';
    mainAnswering([running]);
    const { container, unmount } = render(<Harness root="/loja" />);
    const item = await within(container).findByRole('button', {
      name: 'Tests 1 running · 1 suite left',
    });
    const section = container.firstElementChild;
    expect(section?.className).toBe('flex flex-col gap-1 items-start');
    expect(section?.firstElementChild?.textContent).toBe('In this project');
    expect(section?.contains(item)).toBe(true);
    expect(item.parentElement?.className).toBe('inline-flex');
    unmount();
  });

  test('[AGRUNC-BUS-U05] with nothing going on, the queue of tests, the command queue and the sandboxes are still there, each opening its window', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering();
    const { container, unmount } = render(<Harness root="/loja" />);
    const view = within(container);
    await act(() => Promise.resolve());
    const asked = container.querySelector('output[data-asked]');
    fireEvent.click(view.getByRole('button', { name: 'Testes' }));
    const tests = asked?.textContent;
    fireEvent.click(view.getByRole('button', { name: 'Fila de comandos' }));
    const commands = asked?.textContent;
    fireEvent.click(view.getByRole('button', { name: 'Sandboxes' }));
    expect(view.getByText('Neste projeto').tagName).toBe('SPAN');
    expect([tests, commands, asked?.textContent]).toStrictEqual([
      '{"kind":"tests","slug":"/loja"}',
      '{"kind":"commands","slug":"/loja"}',
      '{"kind":"gallery","project":"/loja"}',
    ]);
    document.documentElement.lang = 'en';
    unmount();
  });

  test('[AGRUNC-BUS-U06] a port of a sandbox up opens in the browser', async () => {
    document.documentElement.lang = 'en';
    mainAnswering([], [up]);
    const { container, unmount } = render(<Harness root="/loja" />);
    const view = within(container);
    fireEvent.focus(await view.findByRole('button', { name: 'Sandboxes 1 up' }));
    const card = within(await view.findByRole('tooltip'));
    fireEvent.click(card.getByRole('button', { name: 'Open port 4100 in the browser' }));
    expect(container.querySelector('output[data-asked]')?.textContent).toBe('{"kind":"browser"}');
    unmount();
  });
});
