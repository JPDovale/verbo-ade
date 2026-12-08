import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { ChatPull } from '../../../../../shared/schemas/pull.schema';
import type { Sandbox, TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { DockComponent } from './dock.component';

const login: Sandbox = {
  id: 'login',
  kind: 'task',
  project: '/loja',
  name: 'Login',
  path: '/copias/login',
  from: 'main',
  branch: 'verbo/login',
  ports: { PORT: 20001 },
  status: 'running',
  url: 'http://localhost:20001',
  error: null,
};

const run: TestRun = {
  id: 'r1',
  project: '/loja',
  source: '/copias/login',
  branch: 'verbo/login',
  commit: 'abc',
  base: null,
  suites: ['unit'],
  requester: 'chat',
  status: 'running',
  slot: 1,
  ahead: 0,
  created: '2026-11-28T10:00:00.000Z',
  started: null,
  finished: null,
  results: [],
  error: null,
};

/** O PR da branch do chat, como o GitHub o vê agora. */
const PULL: ChatPull = {
  url: 'https://github.com/ana/loja/pull/7',
  details: {
    title: 'Login com e-mail',
    state: 'merged',
    draft: false,
    author: 'ana',
    head: 'verbo/login',
    base: 'main',
    additions: 120,
    deletions: 30,
    changedFiles: 4,
    commits: 3,
    comments: 2,
    createdAt: '2026-12-01T10:00:00.000Z',
    checks: { passed: 3, failed: 0, pending: 1, skipped: 0 },
    review: 'approved',
  },
};

/** Monta a seção com a ponte respondendo com estes sandboxes e execuções. */
function dockOf(sandboxes: readonly Sandbox[], runs: readonly TestRun[]) {
  const channels: string[] = [];
  const answers: Record<string, unknown> = {
    'sandboxes:list': ok({ sandboxes }),
    'sandboxes:start': ok(login),
    'sandboxes:stop': ok(login),
    'sandboxes:log': ok({ text: '' }),
    'sandboxes:usage': ok({ usage: [] }),
    'terminals:list': ok({ terminals: [] }),
    'tests:log': ok({ text: '' }),
    'tests:list': ok({ parallel: 1, suites: [], runs, total: runs.length }),
    'chats:spec': ok(null),
  };
  window.verbo = bridgeOf(verboContracts, (channel) => {
    channels.push(channel);
    return Promise.resolve(answers[channel]);
  });
  const element = render(
    <DockComponent
      branches={[]}
      chat="chat"
      chats={['chat']}
      folders={['/copias/login']}
      project="/loja"
    />,
  );
  return { channels, ...element, view: within(element.container) };
}

describe('DockComponent', () => {
  test('[DOCK-BUS-U01] with no sandbox up and no test asked, there is no section', async () => {
    const { channels, container, unmount } = dockOf([], []);
    await waitFor(() =>
      expect(channels.toSorted()).toStrictEqual(['chats:spec', 'sandboxes:list', 'tests:list']),
    );
    expect(container.innerHTML).toBe('');
    unmount();
  });

  test('[DOCK-BUS-U02] shows the sandbox and the running tests, and stops the sandbox', async () => {
    document.documentElement.lang = 'en';
    localStorage.clear();
    const { channels, view, unmount } = dockOf([login], [run]);
    expect((await view.findByText('Sandboxes')).tagName).toBe('P');
    expect((await view.findByText('Tests')).tagName).toBe('P');
    expect(view.getByRole('button', { name: 'running: unit' }).textContent).toBe(
      'runningrunning1 item',
    );
    fireEvent.click(view.getByRole('button', { name: 'Stop' }));
    await waitFor(() =>
      expect(channels.filter((channel) => channel === 'sandboxes:stop')).toHaveLength(1),
    );
    unmount();
  });

  test('[DOCK-BUS-U03] folds to a strip with the state of each sandbox, and opens again', async () => {
    document.documentElement.lang = 'en';
    localStorage.clear();
    const { view, unmount } = dockOf([login], [{ ...run, status: 'passed' }]);
    fireEvent.click(await view.findByRole('button', { name: 'Hide environment' }));
    expect(view.queryByText('Sandboxes')).toBe(null);
    expect(view.getByRole('img', { name: 'passed · 1 item' }).tagName).toBe('svg');
    expect(view.getByRole('img', { name: 'running' }).tagName).toBe('svg');
    fireEvent.click(view.getByRole('button', { name: 'Show environment' }));
    expect(view.getByText('Sandboxes').tagName).toBe('P');
    unmount();
  });

  test('[DOCK-BUS-U04] the tests part is there with the sandbox, saying there are no runs or why they did not come', async () => {
    document.documentElement.lang = 'en';
    localStorage.clear();
    const none = dockOf([login], []);
    expect((await none.view.findByText('No runs yet.')).tagName).toBe('P');
    none.unmount();
    const answers: Record<string, unknown> = {
      'tests:list': fail({ code: 'invalid', message: 'chave desconhecida' }),
      'sandboxes:list': ok({ sandboxes: [] }),
      'chats:spec': ok(null),
    };
    window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(answers[channel]));
    const { container, unmount } = render(
      <DockComponent
        branches={[]}
        chat="chat"
        chats={['chat']}
        folders={['/loja']}
        project="/loja"
      />,
    );
    expect(
      (
        await within(container).findByText(
          'Could not read the tests (restart the app if it was just updated): chave desconhecida',
        )
      ).tagName,
    ).toBe('P');
    unmount();
  });

  test('[DOCK-BUS-U05] the terminal of a sandbox opens a section beside, and the same button closes it', async () => {
    document.documentElement.lang = 'en';
    localStorage.clear();
    const { view, unmount } = dockOf([login], []);
    fireEvent.click(await view.findByRole('button', { name: 'Terminal' }));
    expect(view.getByRole('region', { name: 'Terminal · verbo/login' }).tagName).toBe('SECTION');
    fireEvent.click(view.getByRole('button', { name: 'Terminal' }));
    expect(view.queryByRole('region', { name: 'Terminal · verbo/login' })).toBe(null);
    unmount();
  });

  test('[DOCK-BUS-U06] the output of a run opens in a terminal section beside, whole or on a suite', async () => {
    document.documentElement.lang = 'en';
    localStorage.clear();
    const { view, unmount } = dockOf([], [run]);
    fireEvent.click(await view.findByRole('button', { name: 'running: unit' }));
    fireEvent.click(view.getByRole('button', { name: 'Open the output of unit (waiting)' }));
    expect(view.getByRole('region', { name: 'Tests · r1' }).tagName).toBe('SECTION');
    expect(view.getByRole('button', { name: 'unit' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(view.getByRole('button', { name: 'Open the output' }));
    expect(view.getByRole('button', { name: 'Everything' }).getAttribute('aria-current')).toBe(
      'page',
    );
    unmount();
  });

  test('[DOCK-BUS-U07] each run shows the face of the chat that asked for it', async () => {
    document.documentElement.lang = 'en';
    localStorage.clear();
    window.verbo = bridgeOf(verboContracts, (channel) =>
      Promise.resolve(
        {
          'sandboxes:list': ok({ sandboxes: [] }),
          'tests:list': ok({ parallel: 1, suites: [], runs: [run], total: 1 }),
          'chats:spec': ok(null),
        }[channel],
      ),
    );
    const { container, unmount } = render(
      <DockComponent
        branches={[]}
        chat="chat"
        chats={['chat']}
        folders={['/copias/login']}
        project="/loja"
        renderFace={(id) => <span>rosto de {id}</span>}
      />,
    );
    const line = await within(container).findByRole('button', { name: 'running: unit' });
    expect(line.textContent).toBe('runningrosto de chatrunning1 item');
    unmount();
  });

  test('[DOCK-BUS-U08] a conversation with only a worktree shows it, and starts a sandbox there', async () => {
    document.documentElement.lang = 'en';
    localStorage.clear();
    const bare: Sandbox = { ...login, kind: 'worktree', ports: {}, status: 'stopped', url: null };
    const { channels, view, unmount } = dockOf([bare], []);
    expect((await view.findByText('Worktrees')).tagName).toBe('P');
    expect(view.queryByText('Sandboxes')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Start a sandbox on verbo/login' }));
    await waitFor(() =>
      expect(channels.filter((channel) => channel === 'sandboxes:start')).toStrictEqual([
        'sandboxes:start',
      ]),
    );
    unmount();
  });

  test('[DOCK-BUS-U09] the PR of the chat alone opens the environment sidebar, live: state, title, size, checks and review', () => {
    document.documentElement.lang = 'en';
    localStorage.clear();
    const prior = dockOf([], []);
    prior.unmount();
    const { container, unmount } = render(
      <DockComponent
        branches={[]}
        chat="chat"
        chats={['chat']}
        folders={['/loja']}
        project="/loja"
        pull={PULL}
      />,
    );
    const view = within(container);
    expect(view.getByText('Pull request').textContent).toBe('Pull request');
    expect(view.getByRole('link', { name: 'Open pull request #7' }).getAttribute('href')).toBe(
      PULL.url,
    );
    expect(
      [
        '#7',
        'ana/loja',
        'Merged',
        'Login com e-mail',
        'by ana · verbo/login → main',
        '+120',
        '−30',
        '4 files',
        '3 passed · 1 running',
        'Approved',
      ].map((text) => view.getByText(text, { selector: 'span, p' }).textContent),
    ).toStrictEqual([
      '#7',
      'ana/loja',
      'Merged',
      'Login com e-mail',
      'by ana · verbo/login → main',
      '+120',
      '−30',
      '4 files',
      '3 passed · 1 running',
      'Approved',
    ]);
    expect(view.queryByText('Tests')).toBe(null);
    unmount();
  });

  test('[DOCK-BUS-U12] without a PR (null) there is no card, and a draft shows as a draft', () => {
    document.documentElement.lang = 'en';
    localStorage.clear();
    const prior = dockOf([], []);
    prior.unmount();
    const contexts = [{ chat: 'chat', context: { at: '2026-12-02T12:00:00.000Z', used: 900 } }];
    const props = {
      branches: [],
      chat: 'chat',
      chats: ['chat'],
      contexts,
      folders: ['/loja'],
      project: '/loja',
    };
    const none = render(<DockComponent {...props} pull={null} />);
    expect(within(none.container).queryByText('Pull request')).toBe(null);
    none.unmount();
    const draft = render(
      <DockComponent
        {...props}
        pull={{ ...PULL, details: { ...PULL.details, state: 'open', draft: true } }}
      />,
    );
    expect(within(draft.container).getByText('Draft', { selector: 'span' }).textContent).toBe(
      'Draft',
    );
    draft.unmount();
  });

  test('[DOCK-BUS-U10] the context window of the agents alone opens the sidebar, above the pull request', () => {
    document.documentElement.lang = 'en';
    localStorage.clear();
    const prior = dockOf([], []);
    prior.unmount();
    const contexts = [{ chat: 'chat', context: { at: '2026-12-02T12:00:00.000Z', used: 900 } }];
    const docked = render(
      <DockComponent
        branches={[]}
        chat="chat"
        chats={['chat']}
        contexts={contexts}
        folders={['/loja']}
        nameOf={() => 'Revisor'}
        project="/loja"
        pull={PULL}
      />,
    );
    const aside = within(
      within(docked.container).getByRole('complementary', { name: 'Environment' }),
    );
    expect(
      aside.getAllByText(/^(?:Context window|Pull request|Tests)$/).map((one) => one.textContent),
    ).toStrictEqual(['Context window', 'Pull request']);
    expect(aside.getByRole('img', { name: 'Revisor: 900' }).tagName).toBe('svg');
    docked.unmount();
  });

  test('[DOCK-BUS-U11] the spec of the execution alone opens the sidebar, and its button shows it beside the content', async () => {
    document.documentElement.lang = 'en';
    localStorage.clear();
    const at = '2026-12-03T10:00:00.000Z';
    const spec = {
      root: 'polaris',
      path: '/home/ana/.verbo-ade/chats/polaris/spec.md',
      version: 1,
      text: '# Spec',
      versions: [{ version: 1, at, chat: 'chat', agent: 'deneb' }],
    };
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes: [] }),
      'sandboxes:usage': ok({ usage: [] }),
      'tests:list': ok({ parallel: 1, suites: [], runs: [], total: 0 }),
      'chats:spec': ok(spec),
    };
    window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(answers[channel]));
    const docked = render(
      <DockComponent
        branches={[]}
        chat="chat"
        chats={['chat']}
        folders={['/loja']}
        project="/loja"
      />,
    );
    const view = within(docked.container);
    const show = await view.findByRole('button', { name: 'Show the spec' });
    const when = new Intl.DateTimeFormat('en', { dateStyle: 'short', timeStyle: 'short' });
    expect(view.getByText(/^Version 1 · /).textContent).toBe(
      `Version 1 · ${when.format(Date.parse(at))}`,
    );
    fireEvent.click(show);
    expect((await view.findByRole('heading', { name: 'Spec' })).tagName).toBe('H1');
    expect(view.getByRole('region', { name: 'Spec · version 1' }).tagName).toBe('SECTION');
    fireEvent.click(view.getByRole('button', { name: 'Show the spec' }));
    expect(view.queryByRole('region', { name: 'Spec · version 1' })).toBe(null);
    docked.unmount();
  });

  test('[DOCK-BUS-U13] folded, the strip keeps the spec (shown beside), the worktrees (which open the section) and the PR (a link)', async () => {
    document.documentElement.lang = 'en';
    localStorage.clear();
    const bare: Sandbox = { ...login, kind: 'worktree', ports: {}, status: 'stopped', url: null };
    const at = '2026-12-03T10:00:00.000Z';
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes: [bare] }),
      'sandboxes:usage': ok({ usage: [] }),
      'tests:list': ok({ parallel: 1, suites: [], runs: [], total: 0 }),
      'chats:spec': ok({
        root: 'polaris',
        path: '/home/ana/.verbo-ade/chats/polaris/spec.md',
        version: 1,
        text: '# Spec',
        versions: [{ version: 1, at, chat: 'chat', agent: 'deneb' }],
      }),
    };
    window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(answers[channel]));
    const docked = render(
      <DockComponent
        branches={[]}
        chat="chat"
        chats={['chat']}
        folders={['/copias/login']}
        project="/loja"
        pull={PULL}
      />,
    );
    const view = within(docked.container);
    await view.findByText('Worktrees');
    fireEvent.click(view.getByRole('button', { name: 'Hide environment' }));
    expect(view.queryByText('Worktrees')).toBe(null);
    expect(view.getByRole('link', { name: 'Open pull request #7' }).getAttribute('href')).toBe(
      'https://github.com/ana/loja/pull/7',
    );
    fireEvent.click(view.getByRole('button', { name: 'Show the spec' }));
    expect((await view.findByRole('heading', { name: 'Spec' })).tagName).toBe('H1');
    fireEvent.click(view.getByRole('button', { name: 'Worktrees' }));
    expect(view.getByText('Worktrees').tagName).toBe('P');
    docked.unmount();
  });
});
