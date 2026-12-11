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
    unmount();
  });

  test('[AGRUNC-BUS-U04] the status items go together in a row that gives way to the rest of the bar, cutting at its end', async () => {
    document.documentElement.lang = 'en';
    mainAnswering([running]);
    const { container, unmount } = render(<Harness root="/loja" />);
    const item = await within(container).findByRole('button', {
      name: 'Tests 1 running · 1 suite left',
    });
    const row = container.firstElementChild;
    expect(row?.className).toBe('flex items-center scrollbar-none min-w-0 gap-1 overflow-x-auto');
    expect(row?.contains(item)).toBe(true);
    expect(item.parentElement?.className).toBe('inline-flex');
    unmount();
  });
});
