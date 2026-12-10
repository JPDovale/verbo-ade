import { fireEvent, render, within } from '@testing-library/react';
import { useReducer } from 'react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Sandbox, TestRun } from '../../../../../shared/schemas/sandbox.schema';
import type { PlaceGroup } from '../../projects/hooks/use-place.hook';
import { useRevision } from '../../projects/hooks/use-revision.hook';
import { useChatTiles } from '../hooks/use-chat-tiles.hook';
import { tilesReducer } from '../reducers/tiles.reducer';
import { useTiles } from '../hooks/use-tiles.hook';
import { GroupComponent } from './group.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';

/** Uma mesa só, guardada aqui, nas boas-vindas: a vista dela muda pelo layout. */
function useDeskTiles() {
  const [state, dispatch] = useReducer(tilesReducer, {
    columns: [['w0']],
    frames: { w0: { tabs: ['t0'], active: 't0' } },
    contexts: { t0: { kind: 'welcome' } },
    next: 1,
  });
  return useTiles(state, dispatch);
}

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
  asked = [],
  nearby = [],
}: {
  readonly root?: string;
  readonly header?: { readonly title: string };
  /** O que os botões de fora das conversas pediram (abrir outro projeto). */
  readonly asked?: string[];
  /** As outras pastas do contexto, nesta máquina. */
  readonly nearby?: PlaceGroup['folders'];
}) {
  const tiles = useDeskTiles();
  return (
    <>
      <GroupComponent
        chatTiles={useChatTiles(tiles)}
        chats={{
          renderSection: ({ folders, query, open }) => (
            <button onClick={() => open('ola')} type="button">
              {`chats de ${String(folders)}[${query}]`}
            </button>
          ),
          renderWindow: () => <p />,
        }}
        group={{
          root,
          sandboxes: [],
          folders: nearby,
          header,
        }}
        onNewFolder={() => asked.push('pasta')}
        revision={useRevision()}
      />
      <output data-tile>{JSON.stringify(tiles.columns.flat().at(-1)?.context)}</output>
    </>
  );
}

/** Um sandbox da API, numa cópia ao lado. */
const LOGIN: Sandbox = {
  id: 'api-login',
  kind: 'sandbox',
  project: '/repos/api',
  name: 'login',
  path: '/copias/api-login',
  from: 'main',
  branch: 'verbo/login',
  ports: {},
  status: 'stopped',
  url: null,
  error: null,
};

/** Os harnesses como os adapters se declaram, que a interface pede ao servidor. */
const HARNESSES: Record<string, unknown> = {
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
};

describe('GroupComponent', () => {
  test('[GROUP-BUS-U01] the chosen project has three discreet buttons on top (new conversation, search, new folder of the context), then its chats, with no project items (they live in the activity and status bars)', async () => {
    document.documentElement.lang = 'en';
    mainAnswering([running]);
    const { container, unmount } = render(<Harness root="/loja" />);
    const view = within(container);
    expect(await view.findByText('chats de /loja[]')).toBeInstanceOf(HTMLElement);
    const top = container.querySelector('section section');
    expect(
      Array.from(top?.querySelectorAll('button') ?? [], (button) => button.textContent),
    ).toStrictEqual(['New conversation', 'Search', 'New folder']);
    expect(view.getByRole('button', { name: 'New conversation' }).className).toBe(
      'flex shrink-0 items-center gap-3 rounded-lg px-2.5 text-left text-sm transition-colors h-8 text-muted hover:bg-line hover:text-text',
    );
    expect(view.queryByRole('searchbox')).toBe(null);
    expect(view.queryByRole('button', { name: /^Tests/ })).toBe(null);
    unmount();
  });

  test('[GROUP-BUS-U02] the personal place has the same buttons, in its language, the third opening a new context, with its chats', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering();
    const { container, unmount } = render(<Harness header={{ title: 'Pessoal' }} />);
    const view = within(container);
    expect(await view.findByText(/^chats de/)).toBeInstanceOf(HTMLElement);
    const top = container.querySelector('section section');
    expect(
      Array.from(top?.querySelectorAll('button') ?? [], (button) => button.textContent),
    ).toStrictEqual(['Nova conversa', 'Pesquisar', 'Novo contexto']);
    expect(view.getByText(/^chats de/).textContent).toBe('chats de []');
    document.documentElement.lang = 'en';
    unmount();
  });

  test('[GROUP-BUS-U03] new conversation in a project opens a new chat there at once, with no list', async () => {
    document.documentElement.lang = 'en';
    mainAnswering();
    const { container, unmount } = render(<Harness root="/loja" />);
    const view = within(container);
    await view.findByText(/^chats de/);
    fireEvent.click(view.getByRole('button', { name: 'New conversation' }));
    expect(view.queryByRole('menu')).toBe(null);
    expect(container.querySelector('output[data-tile]')?.textContent).toBe(
      '{"kind":"new-chat","project":"/loja"}',
    );
    unmount();
  });

  test('[GROUP-BUS-U04] new conversation in the personal place opens a new chat of no project, the same way', async () => {
    document.documentElement.lang = 'en';
    mainAnswering();
    const { container, unmount } = render(<Harness header={{ title: 'Personal' }} />);
    const view = within(container);
    await view.findByText(/^chats de/);
    fireEvent.click(view.getByRole('button', { name: 'New conversation' }));
    expect(container.querySelector('output[data-tile]')?.textContent).toBe('{"kind":"new-chat"}');
    unmount();
  });

  test('[GROUP-BUS-U05] search opens a box over the app; what is typed filters the chats in it, and Enter opens the first one found and closes the box', async () => {
    document.documentElement.lang = 'en';
    mainAnswering();
    const { container, unmount } = render(<Harness root="/loja" />);
    const view = within(container);
    await view.findByText('chats de /loja[]');
    fireEvent.click(view.getByRole('button', { name: 'Search' }));
    const box = within(view.getByRole('dialog', { name: 'Search conversations' }));
    const field = box.getByRole('searchbox', { name: 'Search conversations' });
    fireEvent.change(field, { target: { value: 'login' } });
    expect(box.getByRole('button').textContent).toBe('chats de /loja[login]');
    expect(view.getByText('chats de /loja[]').tagName).toBe('BUTTON');
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(view.queryByRole('dialog')).toBe(null);
    expect(container.querySelector('output[data-tile]')?.textContent).toBe(
      '{"kind":"chat","slug":"ola","project":"/loja"}',
    );
    unmount();
  });

  test('[GROUP-BUS-U06] Esc closes the search and forgets what was typed, as does a click outside the box; new folder asks for another folder to join the context', async () => {
    document.documentElement.lang = 'en';
    mainAnswering();
    const asked: string[] = [];
    const { container, unmount } = render(<Harness asked={asked} root="/loja" />);
    const view = within(container);
    await view.findByText('chats de /loja[]');
    fireEvent.click(view.getByRole('button', { name: 'Search' }));
    const field = view.getByRole('searchbox');
    fireEvent.change(field, { target: { value: 'login' } });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(view.queryByRole('dialog')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Search' }));
    expect(view.getByRole<HTMLInputElement>('searchbox').value).toBe('');
    fireEvent.click(view.getByRole('dialog'));
    expect(view.queryByRole('dialog')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'New folder' }));
    expect(asked).toStrictEqual(['pasta']);
    unmount();
  });

  test('[GROUP-BUS-U07] a project with other folders of its context divides the chats by folder, the root first, each with its sandboxes; search goes through all of them', async () => {
    document.documentElement.lang = 'en';
    mainAnswering();
    const api = {
      name: 'api',
      path: '/repos/api',
      sandboxes: [LOGIN],
    };
    const { container, unmount } = render(<Harness nearby={[api]} root="/repos/loja" />);
    const view = within(container);
    expect(await view.findByText('chats de /repos/loja[]')).toBeInstanceOf(HTMLElement);
    expect(
      Array.from(
        container.querySelectorAll('section section > div > span'),
        (title) => title.textContent,
      ),
    ).toStrictEqual(['loja', 'api']);
    expect(view.getByText('chats de /repos/api,/copias/api-login[]').tagName).toBe('BUTTON');
    fireEvent.click(view.getByRole('button', { name: 'Search' }));
    expect(within(view.getByRole('dialog')).getByRole('button').textContent).toBe(
      'chats de /repos/loja,/repos/api,/copias/api-login[]',
    );
    unmount();
  });

  test('[GROUP-BUS-U08] the button beside a folder starts a new conversation in that folder, and a chat of the folder opens in it', async () => {
    document.documentElement.lang = 'en';
    mainAnswering();
    const api = { name: 'api', path: '/repos/api', sandboxes: [] };
    const { container, unmount } = render(<Harness nearby={[api]} root="/repos/loja" />);
    const view = within(container);
    await view.findByText('chats de /repos/api[]');
    fireEvent.click(view.getByRole('button', { name: 'New chat in api' }));
    expect(container.querySelector('output[data-tile]')?.textContent).toBe(
      '{"kind":"new-chat","project":"/repos/api"}',
    );
    fireEvent.click(view.getByRole('button', { name: 'New chat in loja' }));
    expect(container.querySelector('output[data-tile]')?.textContent).toBe(
      '{"kind":"new-chat","project":"/repos/loja"}',
    );
    fireEvent.click(view.getByRole('button', { name: 'chats de /repos/api[]' }));
    expect(container.querySelector('output[data-tile]')?.textContent).toBe(
      '{"kind":"chat","slug":"ola","project":"/repos/api"}',
    );
    unmount();
  });
});
