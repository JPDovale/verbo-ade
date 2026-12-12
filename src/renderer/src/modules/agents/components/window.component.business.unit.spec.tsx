import { act, fireEvent, render, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useSeats } from '../../projects/hooks/use-seats.hook';
import type { Connections } from '../../settings/hooks/use-connections.hook';
import { usePlan } from '../../rooms/hooks/use-plan.hook';
import { useDraft } from '../hooks/use-draft.hook';
import type { Context } from '../hooks/use-tiles.hook';
import { WindowComponent } from './window.component';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';

const runtime: Agent['runtime'] = {
  provider: 'claude-code',
  model: 'claude-opus-5-5',
  effort: 'high',
  permissionMode: 'default',
  allowedTools: [],
  disallowedTools: [],
};
const vega: Agent = {
  slug: 'vega',
  name: 'Revisora',
  description: '',
  codename: 'Vega',
  avatar: { icon: 'hexagon', color: 'cyan' },
  runtime,
  systemPrompt: '',
};
const sirius: Agent = {
  slug: 'sirius',
  name: 'Sirius',
  description: '',
  codename: 'Sirius',
  avatar: { icon: 'sun-medium', color: 'amber' },
  runtime,
  systemPrompt: '',
};
const review: Room = {
  slug: 'review',
  name: 'Revisão',
  description: '',
  lead: 'vega',
  members: ['vega', 'sirius'],
  links: [],
  brief: 'Revisar.',
};

interface HarnessProps {
  readonly failure?: AppError;
  readonly context: Context;
  readonly agents: readonly Agent[];
  readonly asked: string[];
  readonly project?: string;
  /** No modo foco: nada maximiza (a seção não passa como). */
  readonly fixed?: boolean;
  /** As contas desta máquina, como a seção as passa (por padrão, ainda chegando). */
  readonly connections?: Connections['state'];
}

/** A janela com rascunhos de verdade; cada pedido à seção fica anotado em `asked`. */
/** Uma execução de testes do projeto que passou, pedida pela pessoa. */
const run: TestRun = {
  id: 't-1',
  project: '/home/ana/loja',
  source: '/home/ana/loja',
  branch: 'main',
  commit: 'abc1234def',
  base: null,
  suites: ['unit'],
  requester: null,
  status: 'passed',
  slot: null,
  ahead: 0,
  created: '2026-11-26T12:00:00.000Z',
  started: '2026-11-26T12:00:00.000Z',
  finished: '2026-11-26T12:00:05.000Z',
  results: [{ suite: 'unit', status: 'passed', code: 0, seconds: 5, tail: '' }],
  error: null,
};

function Harness({
  failure,
  context,
  agents,
  asked,
  project,
  fixed = false,
  connections = { status: 'loading' },
}: HarnessProps) {
  const editor = useDraft(agents, () => 0);
  const plan = usePlan([review]);
  const seats = useSeats(project, agents, connections);
  return (
    <WindowComponent
      actions={{
        show: (shown) => asked.push(`show:${shown.kind}`),
        close: () => asked.push('close'),
        newAgent: () => asked.push('new-agent'),
        createAgent: (agent) => {
          asked.push(`create:${agent.slug}`);
          return Promise.resolve(failure);
        },
        createRoom: (room) => {
          asked.push(`create:${room.slug}`);
          return Promise.resolve(failure);
        },
        removeRoom: (slug) => asked.push(`remove:${slug}`),
        toggleMaximize: () => asked.push('maximize'),
        connect: () => asked.push('connect'),
        ...(fixed && { toggleMaximize: undefined }),
      }}
      agents={agents}
      browser={{
        key: '',
        ownerOf: () => '',
        claimed: {},
        claim: () => asked.push('claim'),
        last: undefined,
        remember: () => asked.push('remember'),
      }}
      context={context}
      contextKey=""
      editor={editor}
      plan={plan}
      project={project}
      rooms={[review]}
      seats={seats}
    />
  );
}

/** Os harnesses como os adapters se declaram, que a interface pede ao servidor. */
const HARNESSES: Record<string, unknown> = {
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
  'agents:scripts': ok({ scripts: {} }),
  'connections:list': ok({ connections: [] }),
};

/** Os harnesses chegam do servidor (uma volta da fila de tarefas). */
async function settled(): Promise<void> {
  await act(() => Promise.resolve());
}

/** Sem ponte própria no teste, o servidor responde só os harnesses. */
beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(HARNESSES[channel]));
});

describe('WindowComponent', () => {
  test('[WIND0-BUS-U01] the welcome sits in the middle, and its button starts an agent in this window', () => {
    const asked: string[] = [];
    const { container } = render(
      <Harness agents={[vega]} asked={asked} context={{ kind: 'welcome' }} />,
    );
    const view = within(container);
    expect(view.getByRole('banner').textContent).toBe('Verbo ADE');
    expect(container.querySelector('main > div > div')?.className).toBe(
      'flex flex-1 flex-col items-center justify-center gap-5 py-5 motion-safe:not-in-data-frame:animate-enter',
    );
    fireEvent.click(view.getByRole('button', { name: 'Create a new agent' }));
    expect(asked).toStrictEqual(['new-agent']);
  });

  test('[WIND0-BUS-U02] an agent opens in edition: its badge and the switch to its settings in the header, the save (off while nothing changed) and the small buttons to maximize and close', async () => {
    const asked: string[] = [];
    const { container } = render(
      <Harness agents={[vega]} asked={asked} context={{ kind: 'agent', slug: 'vega' }} />,
    );
    await settled();
    const view = within(container);
    expect(view.getByRole('banner').textContent).toBe('Revisora');
    expect(view.getByRole('button', { name: 'Save' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(view.getByRole('button', { name: 'Settings' }));
    expect(view.getByDisplayValue('Revisora')).toBe(view.getByLabelText('Name'));
    fireEvent.click(view.getByRole('button', { name: 'Maximize' }));
    fireEvent.click(view.getByRole('button', { name: 'Close' }));
    expect(asked).toStrictEqual(['maximize', 'close']);
  });

  test('[WIND0-BUS-U03] a room shows the faces of its agents and its name, and can be deleted', () => {
    const asked: string[] = [];
    const { container } = render(
      <Harness agents={[vega, sirius]} asked={asked} context={{ kind: 'room', slug: 'review' }} />,
    );
    const view = within(container);
    expect(view.getByRole('banner').querySelectorAll('[data-avatar]')).toHaveLength(2);
    expect(view.getByRole('banner').textContent).toBe('Revisão');
    fireEvent.click(view.getByRole('button', { name: 'Delete room' }));
    expect(asked).toStrictEqual(['remove:review']);
  });

  test('[WIND0-BUS-U04] creating an agent, the created one replaces the creation in the window', async () => {
    const answers: Record<string, unknown> = { 'connections:list': ok({ connections: [] }) };
    window.verbo = bridgeOf(verboContracts, (channel) =>
      Promise.resolve({ ...HARNESSES, ...answers }[channel]),
    );
    const asked: string[] = [];
    const { container } = render(
      <Harness agents={[vega]} asked={asked} context={{ kind: 'new-agent' }} />,
    );
    const view = within(container);
    await settled();
    expect(view.getByRole('banner').textContent).toBe('New agentAcamar');
    fireEvent.change(view.getByLabelText('Agent name'), { target: { value: 'Revisora' } });
    fireEvent.click(view.getByRole('button', { name: 'Create agent' }));
    await waitFor(() => expect(asked).toStrictEqual(['create:acamar', 'show:agent']));
  });

  test('[WIND0-BUS-U05] a new room without any agent is an error, with the way to create one', () => {
    const asked: string[] = [];
    const { container } = render(
      <Harness agents={[]} asked={asked} context={{ kind: 'new-room' }} />,
    );
    const view = within(container);
    expect(view.getByText('A room needs at least one agent. Create one first.').className).toBe(
      'text-sm text-danger',
    );
    fireEvent.click(view.getByRole('button', { name: 'Create a new agent' }));
    expect(asked).toStrictEqual(['new-agent']);
  });

  test('[WIND0-BUS-U06] a new room with agents is the room editor', () => {
    const { container } = render(
      <Harness agents={[vega]} asked={[]} context={{ kind: 'new-room' }} />,
    );
    const view = within(container);
    expect(view.getByText('New room', { selector: 'p' }).tagName).toBe('P');
    expect(view.getByLabelText('Room name').tagName).toBe('INPUT');
  });

  test('[WIND0-BUS-U07] an agent of a project says in the header when its provider has no account here', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
    };
    window.verbo = bridgeOf(verboContracts, (channel) =>
      Promise.resolve({ ...HARNESSES, ...answers }[channel]),
    );
    const { container, unmount } = render(
      <Harness
        agents={[vega]}
        asked={[]}
        connections={{
          status: 'ready',
          connections: [
            { id: 'codex-casa', provider: 'codex', label: 'Casa', auth: 'subscription' },
          ],
        }}
        context={{ kind: 'agent', slug: 'vega' }}
        project="/home/ana/loja"
      />,
    );
    await waitFor(() =>
      expect(within(container).getByRole('button', { name: 'Run account' }).textContent).toBe(
        'No account',
      ),
    );
    unmount();
  });

  test('[WIND0-BUS-U11] the settings of the project open in a window with its base branch, and no accounts', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
      'projects:branches': ok({ branches: ['main'], current: 'main', base: null }),
      'projects:folders': ok({ folders: [], primary: null }),
    };
    window.verbo = bridgeOf(verboContracts, (channel) =>
      Promise.resolve({ ...HARNESSES, ...answers }[channel]),
    );
    const asked: string[] = [];
    const { container, unmount } = render(
      <Harness
        agents={[vega]}
        asked={asked}
        connections={{
          status: 'ready',
          connections: [
            { id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' },
          ],
        }}
        context={{ kind: 'mine', slug: '/home/ana/loja' }}
        project="/home/ana/loja"
      />,
    );
    const view = within(container);
    expect(await view.findByRole('button', { name: 'Base branch' })).toBeInstanceOf(HTMLElement);
    expect(view.queryByText('Casa')).toBe(null);
    expect(view.getByText('Project settings')).toBeInstanceOf(HTMLElement);
    fireEvent.click(view.getByRole('button', { name: 'Close' }));
    expect(asked).toStrictEqual(['close']);
    unmount();
  });

  test('[WIND0-BUS-U08] a sandbox opens the window of the sandboxes, with the small buttons to maximize and close', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
      'sandboxes:list': ok({
        sandboxes: [
          {
            id: 'login',
            kind: 'sandbox',
            project: '/home/ana/loja',
            name: 'Login',
            path: '/home/ana/.verbo-ade/sandboxes/login',
            from: 'main',
            branch: 'sandbox/login',
            ports: { PORT: 4100 },
            status: 'stopped',
            url: null,
            error: null,
          },
        ],
      }),
      'sandboxes:log': ok({ text: '' }),
      'sandboxes:usage': ok({ usage: [] }),
      'connections:list': ok({ connections: [] }),
    };
    window.verbo = bridgeOf(verboContracts, (channel) =>
      Promise.resolve({ ...HARNESSES, ...answers }[channel]),
    );
    const asked: string[] = [];
    const { container, unmount } = render(
      <Harness agents={[vega]} asked={asked} context={{ kind: 'sandbox', slug: 'login' }} />,
    );
    const view = within(container);
    expect(await view.findByRole('button', { name: 'Start' })).toBeInstanceOf(HTMLButtonElement);
    expect(view.getByRole('banner').textContent).toBe('stoppedLogin');
    fireEvent.click(view.getByRole('button', { name: 'Maximize' }));
    fireEvent.click(view.getByRole('button', { name: 'Close' }));
    expect(asked).toStrictEqual(['maximize', 'close']);
    unmount();
  });

  test('[WIND0-BUS-U09] the tests of a project open in the window of the sandboxes, testing the code of the place; a run opens in a window of its own', async () => {
    document.documentElement.lang = 'en';
    const calls: { channel: string; input: unknown }[] = [];
    const answers: Record<string, unknown> = {
      'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
      'tests:list': ok({
        parallel: 1,
        suites: [{ id: 'unit', run: 'pnpm test', timeout: 1800 }],
        runs: [run],
      }),
      'connections:list': ok({ connections: [] }),
      'sandboxes:list': ok({ sandboxes: [], limits: {} }),
    };
    window.verbo = bridgeOf(
      verboContracts,
      ScriptedMock.answering((channel, input) => {
        calls.push({ channel, input });
        return Promise.resolve({ ...HARNESSES, ...answers }[channel]);
      }),
    );
    const asked: string[] = [];
    const { container, unmount } = render(
      <Harness
        agents={[vega]}
        asked={asked}
        context={{ kind: 'tests', slug: '/home/ana/loja' }}
        project="/home/ana/loja"
      />,
    );
    const view = within(container);
    expect((await view.findByRole('button', { name: 'Code to test' })).textContent).toBe(
      'the project',
    );
    expect(view.getByRole('banner').textContent).toBe('Tests');
    fireEvent.click(view.getByRole('button', { name: 'You: main · passed' }));
    fireEvent.click(view.getByRole('button', { name: 'Close' }));
    expect(asked).toStrictEqual(['show:test-run', 'close']);
    expect(calls.filter((call) => call.channel === 'tests:list').at(0)).toStrictEqual({
      channel: 'tests:list',
      input: { project: '/home/ana/loja', limit: 50 },
    });
    unmount();
  });

  test('[WIND0-BUS-U15] a test run opens in a window of its own: the code on top, who asked, running it again and the output', async () => {
    document.documentElement.lang = 'en';
    const calls: { channel: string; input: unknown }[] = [];
    const answers: Record<string, unknown> = {
      'tests:list': ok({
        parallel: 1,
        suites: [{ id: 'unit', run: 'pnpm test', timeout: 1800 }],
        runs: [run],
      }),
      'tests:log': ok({ text: '' }),
      'tests:run': ok(run),
      'sandboxes:list': ok({ sandboxes: [], limits: {} }),
    };
    window.verbo = bridgeOf(
      verboContracts,
      ScriptedMock.answering((channel, input) => {
        calls.push({ channel, input });
        return Promise.resolve({ ...HARNESSES, ...answers }[channel]);
      }),
    );
    const asked: string[] = [];
    const { container, unmount } = render(
      <Harness
        agents={[vega]}
        asked={asked}
        context={{ kind: 'test-run', slug: run.id, project: '/home/ana/loja' }}
      />,
    );
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Run again' }));
    expect(view.getByRole('banner').textContent).toBe('main · abc1234');
    expect(view.getByText('You')).toBeInstanceOf(HTMLElement);
    await waitFor(() =>
      expect(calls.filter((call) => call.channel === 'tests:run')).toStrictEqual([
        { channel: 'tests:run', input: { source: '/home/ana/loja', suites: ['unit'] } },
      ]),
    );
    fireEvent.click(view.getByRole('button', { name: 'Close' }));
    expect(asked).toStrictEqual(['close']);
    unmount();
  });

  test('[WIND0-BUS-U10] the browser opens its own window, with the small buttons to maximize and close', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, (channel) =>
      Promise.resolve(HARNESSES[channel] ?? ok({ tabs: [], active: null, driven: 0 })),
    );
    const asked: string[] = [];
    const { container, unmount } = render(
      <Harness agents={[vega]} asked={asked} context={{ kind: 'browser' }} />,
    );
    const view = within(container);
    expect(await view.findByRole('textbox', { name: 'Address or search' })).toBeInstanceOf(
      HTMLInputElement,
    );
    expect(view.getByRole('banner').textContent).toBe('Browser');
    fireEvent.click(view.getByRole('button', { name: 'Maximize' }));
    fireEvent.click(view.getByRole('button', { name: 'Close' }));
    expect(asked).toStrictEqual(['maximize', 'close']);
    unmount();
  });

  test('[WIND0-BUS-U12] the gallery window lists the agents and the rooms; it opens one in this window and starts new ones', async () => {
    document.documentElement.lang = 'en';
    const asked: string[] = [];
    const { container } = render(
      <Harness agents={[vega, sirius]} asked={asked} context={{ kind: 'gallery' }} />,
    );
    const view = within(container);
    expect(view.getByRole('banner').textContent).toBe('Agents and rooms');
    fireEvent.click(await view.findByRole('button', { name: 'Revisora Opus 5.5 · Vega' }));
    fireEvent.click(view.getByRole('button', { name: 'Revisão' }));
    fireEvent.click(view.getByRole('button', { name: 'New agent' }));
    fireEvent.click(view.getByRole('button', { name: 'Close' }));
    expect(asked).toStrictEqual(['show:agent', 'show:room', 'new-agent', 'close']);
  });

  test('[WIND0-BUS-U13] the automations open their own page, with the small buttons to maximize and close', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [], invalid: [] }),
      'triggers:list': ok({ triggers: [], invalid: [] }),
    };
    window.verbo = bridgeOf(verboContracts, (channel) =>
      Promise.resolve({ ...HARNESSES, ...answers }[channel]),
    );
    const asked: string[] = [];
    const { container, unmount } = render(
      <Harness agents={[vega]} asked={asked} context={{ kind: 'automations' }} />,
    );
    const view = within(container);
    expect(await view.findByText('Open a project to create triggers.')).toBeInstanceOf(
      HTMLParagraphElement,
    );
    expect(view.getByRole('banner').textContent).toBe('Automations');
    fireEvent.click(view.getByRole('button', { name: 'Maximize' }));
    fireEvent.click(view.getByRole('button', { name: 'Close' }));
    expect(asked).toStrictEqual(['maximize', 'close']);
    unmount();
  });

  test('[WIND0-BUS-U14] an agent of a project shows the triggers that call it, and the chat of a run opens in this window', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
      'triggers:list': ok({
        triggers: [
          {
            project: '/home/ana/loja',
            slug: 'revisao',
            name: 'Morning review',
            agent: 'vega',
            cron: '0 9 * * *',
            timezone: 'UTC',
            armed: false,
            next: null,
            running: false,
            runs: [
              {
                scheduled: '2026-12-03T09:00:00.000Z',
                at: '2026-12-03T09:00:00.000Z',
                late: false,
                manual: false,
                chat: 'revisao-chat',
              },
            ],
          },
        ],
        invalid: [],
      }),
    };
    window.verbo = bridgeOf(verboContracts, (channel) =>
      Promise.resolve({ ...HARNESSES, ...answers }[channel]),
    );
    const asked: string[] = [];
    const { container, unmount } = render(
      <Harness
        agents={[vega]}
        asked={asked}
        context={{ kind: 'agent', slug: 'vega', project: '/home/ana/loja' }}
        project="/home/ana/loja"
      />,
    );
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Settings' }));
    expect(await view.findByText('Morning review')).toBeInstanceOf(HTMLSpanElement);
    expect(view.getByText('Triggers').tagName).toBe('P');
    fireEvent.click(view.getByRole('button', { name: 'Open the chat' }));
    expect(asked).toStrictEqual(['show:chat']);
    unmount();
  });

  test('[WIND0-BUS-U16] the gallery of a project with a long folder name has its title cut and entire on hover', async () => {
    document.documentElement.lang = 'en';
    // O servidor responde os harnesses; o resto da galeria do projeto não deu para ler.
    window.verbo = bridgeOf(verboContracts, (channel) =>
      Promise.resolve(HARNESSES[channel] ?? fail({ code: 'io-failed', message: 'sem servidor' })),
    );
    const { container } = render(
      <Harness
        agents={[vega]}
        asked={[]}
        context={{ kind: 'gallery' }}
        project="/home/ana/limites-globais-e-painel-inferior-legivel"
      />,
    );
    const title = within(container).getByText(
      'Agents and rooms of limites-globais-e-painel-inferior-legivel',
    );
    expect(title.getAttribute('title')).toBe(
      'Agents and rooms of limites-globais-e-painel-inferior-legivel',
    );
    await settled();
  });

  test('[WIND0-BUS-U17] in focus mode (nothing maximizes), the window has only the small button to close', async () => {
    document.documentElement.lang = 'en';
    const asked: string[] = [];
    const { container } = render(
      <Harness agents={[vega]} asked={asked} context={{ kind: 'gallery' }} fixed />,
    );
    const view = within(container);
    expect(view.getByRole('banner').textContent).toBe('Agents and rooms');
    expect(view.queryByRole('button', { name: 'Maximize' })).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Close' }));
    expect(asked).toStrictEqual(['close']);
    await settled();
  });
});
