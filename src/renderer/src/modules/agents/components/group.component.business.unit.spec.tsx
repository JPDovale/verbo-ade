import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Sandbox, TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useRevision } from '../../projects/hooks/use-revision.hook';
import { useChatTiles } from '../hooks/use-chat-tiles.hook';
import { useTiles } from '../hooks/use-tiles.hook';
import { GroupComponent } from './group.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';

const vega: Agent = {
  slug: 'vega',
  name: 'Revisora',
  description: '',
  codename: 'Vega',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
  systemPrompt: '',
};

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
    'agents:list': ok({ agents: [vega], invalid: [], revisions: {} }),
    'agents:scripts': ok({ scripts: {} }),
    'rooms:list': ok({ rooms: [], invalid: [], revisions: {} }),
    'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
    'projects:branches': ok({ branches: ['main'], current: 'main', base: null }),
  };
  window.verbo = bridgeOf(verboContracts, (channel) =>
    Promise.resolve({ ...HARNESSES, ...answers }[channel]),
  );
}

/** O grupo de um projeto, com as janelas de verdade embaixo do que elas mostram. */
function Harness({
  root,
  header = { title: 'Loja' },
}: {
  readonly root?: string;
  readonly header?: { readonly title: string };
}) {
  const tiles = useTiles();
  return (
    <>
      <GroupComponent
        chatTiles={useChatTiles(tiles)}
        chats={{
          renderSection: ({ folders }) => <p>{`chats de ${String(folders)}`}</p>,
          renderWindow: () => <p />,
        }}
        group={{
          root,
          sandboxes: [],
          header,
        }}
        revision={useRevision()}
        tiles={tiles}
      />
      <output data-tile>{JSON.stringify(tiles.columns.flat().at(-1)?.context)}</output>
    </>
  );
}

/** Os harnesses como os adapters se declaram, que a interface pede ao servidor. */
const HARNESSES: Record<string, unknown> = {
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
};

describe('GroupComponent', () => {
  test('[GROUP-BUS-U01] a project group has its chats; its buttons open the tests and the agents and rooms of that project', async () => {
    document.documentElement.lang = 'en';
    mainAnswering();
    const { container, unmount } = render(<Harness root="/loja" />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Agents and rooms of Loja' }));
    expect(view.getByText('chats de /loja')).toBeInstanceOf(HTMLElement);
    expect(view.getByRole('button', { name: 'Tests of Loja' })).toBeInstanceOf(HTMLButtonElement);
    await waitFor(() =>
      expect(container.querySelector('output[data-tile]')?.textContent).toBe(
        '{"kind":"gallery","project":"/loja"}',
      ),
    );
    expect(view.queryByRole('button', { name: 'Revisora Opus 5.5 · Vega' })).toBe(null);
    unmount();
  });

  test('[GROUP-BUS-U02] the personal group has no project items', async () => {
    mainAnswering();
    const { container, unmount } = render(<Harness />);
    const view = within(container);
    expect(await view.findByText(/^chats de/)).toBeInstanceOf(HTMLElement);
    expect(view.queryByRole('button', { name: /^Tests of/ })).toBe(null);
    unmount();
  });

  test('[GROUP-BUS-U03] the + of a project opens a new chat there at once, with no list', async () => {
    document.documentElement.lang = 'en';
    mainAnswering();
    const { container, unmount } = render(<Harness root="/loja" />);
    const view = within(container);
    await view.findByText(/^chats de/);
    expect(view.queryByRole('button', { name: 'Add to Loja' })).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'New chat in Loja' }));
    expect(view.queryByRole('menu')).toBe(null);
    expect(container.querySelector('output[data-tile]')?.textContent).toBe(
      '{"kind":"new-chat","project":"/loja"}',
    );
    expect(view.queryByRole('menuitem')).toBe(null);
    unmount();
  });

  test('[GROUP-BUS-U04] the + of the personal space opens a new chat of no project, the same way', async () => {
    document.documentElement.lang = 'en';
    mainAnswering();
    const { container, unmount } = render(<Harness header={{ title: 'Personal' }} />);
    const view = within(container);
    await view.findByText(/^chats de/);
    fireEvent.click(view.getByRole('button', { name: 'New chat in Personal' }));
    expect(view.queryByRole('menu')).toBe(null);
    expect(container.querySelector('output[data-tile]')?.textContent).toBe('{"kind":"new-chat"}');
    unmount();
  });

  test('[GROUP-BUS-U05] the tests button of a project opens the tests window of its root', async () => {
    document.documentElement.lang = 'en';
    mainAnswering();
    const { container, unmount } = render(<Harness root="/loja" />);
    const view = within(container);
    await view.findByText(/^chats de/);
    fireEvent.click(view.getByRole('button', { name: 'Tests of Loja' }));
    expect(container.querySelector('output[data-tile]')?.textContent).toBe(
      '{"kind":"tests","slug":"/loja"}',
    );
    unmount();
  });

  test('[GROUP-BUS-U06] a project with tests going shows the queue line above the chats, opening its tests', async () => {
    document.documentElement.lang = 'en';
    mainAnswering([running]);
    const { container, unmount } = render(<Harness root="/loja" />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Tests 1 running · 1 suite left' }));
    expect(container.querySelector('output[data-tile]')?.textContent).toBe(
      '{"kind":"tests","slug":"/loja"}',
    );
    unmount();
  });

  test('[GROUP-BUS-U07] a project with a sandbox up shows it in an item above the chats, opening that sandbox', async () => {
    document.documentElement.lang = 'en';
    mainAnswering([], [up]);
    const { container, unmount } = render(<Harness root="/loja" />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Sandboxes 1 up' }));
    expect(container.querySelector('output[data-tile]')?.textContent).toBe(
      '{"kind":"sandbox","slug":"login"}',
    );
    unmount();
  });
});
