import { act, fireEvent, render, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { GalleryComponent } from './gallery.component';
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
  links: [{ from: 'vega', to: 'sirius', kind: 'call' }],
  brief: 'Revisar.',
};

/** A galeria anotando o que ela pede. */
function galleryOf(
  asked: unknown[],
  agents: readonly Agent[] = [vega, sirius],
  pending: readonly string[] = [],
  rooms: readonly Room[] = [review],
) {
  document.documentElement.lang = 'en';
  return render(
    <GalleryComponent
      agents={agents}
      onNewAgent={() => asked.push('agent')}
      onNewRoom={() => asked.push('room')}
      onOpen={(item) => asked.push(item)}
      pending={pending}
      rooms={rooms}
    />,
  );
}

/** Os harnesses como os adapters se declaram, que a interface pede ao servidor. */
const HARNESSES: Record<string, unknown> = {
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
};

/** Os harnesses chegam do servidor (uma volta da fila de tarefas). */
async function settled(): Promise<void> {
  await act(() => Promise.resolve());
}

/** Sem ponte própria no teste, o servidor responde só os harnesses. */
beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(HARNESSES[channel]));
});

describe('GalleryComponent', () => {
  test('[GALLER-BUS-U01] the agents and the rooms, each part with its title; a room shows the faces of its agents', async () => {
    const { container } = galleryOf([]);
    await settled();
    const view = within(container);
    expect(container.textContent).toBe(
      'AgentsNew agentRevisoraOpus 5.5 · VegaNo prompt yet.SiriusOpus 5.5 · SiriusNo prompt yet.RoomsNew roomRevisão',
    );
    expect(
      Array.from(
        view.getByRole('button', { name: 'Revisão' }).querySelectorAll('[data-avatar]'),
      ).map((avatar) => avatar.getAttribute('data-avatar')),
    ).toStrictEqual(['hexagon', 'sun-medium']);
  });

  test('[GALLER-BUS-U02] opens an agent or a room on press, and each part asks for a new one', async () => {
    const asked: unknown[] = [];
    const { container } = galleryOf(asked);
    await settled();
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Sirius Opus 5.5 · Sirius' }));
    fireEvent.click(view.getByRole('button', { name: 'Revisão' }));
    fireEvent.click(view.getByRole('button', { name: 'New agent' }));
    fireEvent.click(view.getByRole('button', { name: 'New room' }));
    expect(asked).toStrictEqual([
      { kind: 'agent', slug: 'sirius' },
      { kind: 'room', slug: 'review' },
      'agent',
      'room',
    ]);
  });

  test('[GALLER-BUS-U03] without agents or rooms, each part says so', () => {
    const { container } = galleryOf([], [], [], []);
    expect(container.textContent).toBe('AgentsNew agentNo agents yet.RoomsNew roomNo rooms yet.');
  });

  test('[GALLER-BUS-U04] a pending agent says to choose its account in place of its codename, and sleeps', async () => {
    const { container } = galleryOf([], [vega, sirius], ['vega']);
    await settled();
    expect(container.textContent).toBe(
      'AgentsNew agentRevisoraPending: choose the accountNo prompt yet.SiriusOpus 5.5 · SiriusNo prompt yet.RoomsNew roomRevisão',
    );
    const view = within(container);
    expect(
      ['Revisora Pending: choose the account', 'Sirius Opus 5.5 · Sirius'].map((name) =>
        view
          .getByRole('button', { name })
          .querySelector('[data-avatar]')
          ?.getAttribute('data-state'),
      ),
    ).toStrictEqual(['sleeping', 'idle']);
  });

  test('[GALLER-BUS-U09] each agent shows the model it runs on by name (one the app does not know, by its id) and the mark of its provider', async () => {
    const codex: Agent = {
      ...sirius,
      runtime: {
        provider: 'codex',
        model: 'gpt-7-futuro',
        reasoningEffort: 'medium',
        approvalPolicy: 'on-request',
        sandbox: 'workspace-write',
        networkAccess: false,
        webSearch: 'disabled',
      },
    };
    const { container } = galleryOf([], [vega, codex], [], []);
    await settled();
    const cards = ['Revisora Opus 5.5 · Vega', 'Sirius gpt-7-futuro · Sirius'].map((name) =>
      within(container).getByRole('button', { name }),
    );
    expect(cards.map((card) => card.textContent)).toStrictEqual([
      'RevisoraOpus 5.5 · VegaNo prompt yet.',
      'Siriusgpt-7-futuro · SiriusNo prompt yet.',
    ]);
    expect(
      cards.map((card) =>
        card.querySelector('svg[role="img"]:not([data-avatar] svg)')?.getAttribute('aria-label'),
      ),
    ).toStrictEqual(['Claude Code', 'Codex']);
  });

  test('[GALLER-BUS-U05] while the agents and the rooms are coming, neither part says there are none', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <GalleryComponent
        agents={[]}
        loading
        onNewAgent={() => {}}
        onNewRoom={() => {}}
        onOpen={() => {}}
        rooms={[]}
      />,
    );
    expect(container.textContent).toBe('AgentsNew agentRoomsNew room');
  });

  test('[GALLER-BUS-U06] in a project, also its sandboxes (not its bare worktrees), which open on press, and asking for a new one', async () => {
    document.documentElement.lang = 'en';
    const login = {
      id: 'login',
      kind: 'task',
      project: '/loja',
      name: 'Login',
      path: '/copias/login',
      from: 'main',
      branch: 'verbo/login',
      ports: {},
      status: 'stopped',
      url: null,
      error: null,
    };
    const bare = { ...login, id: 'bare', kind: 'worktree', branch: 'verbo/bare' };
    const sandboxes = [login, bare, { ...login, id: 'other', project: '/outro' }];
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes, limits: {} }),
      'sandboxes:usage': ok({ usage: [] }),
      'sandboxes:tally': ok({ running: 0, moving: 0, up: 0 }),
      'sandboxes:spent': ok({ spent: null }),
      'projects:folders': ok({ folders: [], primary: null }),
    };
    window.verbo = bridgeOf(verboContracts, (channel) =>
      Promise.resolve({ ...HARNESSES, ...answers }[channel]),
    );
    const asked: unknown[] = [];
    const { container, unmount } = render(
      <GalleryComponent
        agents={[]}
        onNewAgent={() => {}}
        onNewRoom={() => {}}
        onNewSandbox={() => asked.push('sandbox')}
        onOpen={(item) => asked.push(item)}
        project="/loja"
        rooms={[]}
      />,
    );
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'stopped verbo/login stopped' }));
    expect(view.queryByText('verbo/bare')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'New sandbox' }));
    expect(asked).toStrictEqual([{ kind: 'sandbox', slug: 'login' }, 'sandbox']);
    unmount();
  });

  test('[GALLER-BUS-U12] the card of a sandbox queued only by the limit of the machine says it is in the machine queue; one queued by its project, just queued', async () => {
    document.documentElement.lang = 'en';
    const login = {
      id: 'login',
      kind: 'task',
      project: '/loja',
      name: 'Login',
      path: '/copias/login',
      from: 'main',
      branch: 'verbo/login',
      ports: {},
      status: 'queued',
      url: null,
      error: null,
      waitsFor: 'machine',
    };
    const cart = { ...login, id: 'cart', branch: 'verbo/cart', waitsFor: 'project' };
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes: [login, cart], limits: {} }),
      'sandboxes:usage': ok({ usage: [] }),
      'sandboxes:tally': ok({ running: 0, moving: 2, up: 0 }),
      'sandboxes:spent': ok({ spent: null }),
      'projects:folders': ok({ folders: [], primary: null }),
    };
    window.verbo = bridgeOf(verboContracts, (channel) =>
      Promise.resolve({ ...HARNESSES, ...answers }[channel]),
    );
    const { container, unmount } = render(
      <GalleryComponent
        agents={[]}
        onNewAgent={() => {}}
        onNewRoom={() => {}}
        onNewSandbox={() => {}}
        onOpen={() => {}}
        project="/loja"
        rooms={[]}
      />,
    );
    const view = within(container);
    expect(
      (await view.findByRole('button', { name: 'queued verbo/login In the machine queue' }))
        .textContent,
    ).toBe('queuedverbo/loginIn the machine queue');
    expect(view.getByRole('button', { name: 'queued verbo/cart queued' }).textContent).toBe(
      'queuedverbo/cartqueued',
    );
    unmount();
  });

  test('[GALLER-BUS-U07] ends with the archived conversations of the place: in the personal folder, those with no project', () => {
    document.documentElement.lang = 'en';
    const asked: (readonly (string | undefined)[])[] = [];
    const { container } = render(
      <GalleryComponent
        agents={[]}
        archived={(folders) => {
          asked.push(folders);
          return <p>arquivadas</p>;
        }}
        onNewAgent={() => {}}
        onNewRoom={() => {}}
        onOpen={() => {}}
        rooms={[]}
      />,
    );
    expect(within(container).getByText('arquivadas').tagName).toBe('P');
    expect(asked.at(-1)).toStrictEqual([undefined]);
  });

  test('[GALLER-BUS-U08] in a project, each running sandbox shows what it spends, the total below, and the limit of how many run at once', async () => {
    document.documentElement.lang = 'en';
    const login = {
      id: 'login',
      kind: 'sandbox',
      project: '/loja',
      name: 'Login',
      path: '/loja',
      from: 'main',
      branch: 'main',
      ports: { PORT: 20000 },
      status: 'running',
      url: 'http://localhost:20000',
      error: null,
    };
    const calls: { channel: string; input: unknown }[] = [];
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes: [login], limits: {} }),
      'projects:folders': ok({ folders: [], primary: null }),
      'sandboxes:usage': ok({
        usage: [{ id: 'login', cpu: 12, memory: 1024 ** 3, total: 8 * 1024 ** 3 }],
      }),
      'sandboxes:tally': ok({ running: 1, moving: 0, up: 1 }),
      'sandboxes:spent': ok({ spent: { cpu: 12, memory: 1024 ** 3, total: 8 * 1024 ** 3 } }),
      'sandboxes:limit': ok({ project: '/loja', limit: 2 }),
    };
    window.verbo = bridgeOf(
      verboContracts,
      ScriptedMock.answering((channel, input) => {
        calls.push({ channel, input });
        return Promise.resolve({ ...HARNESSES, ...answers }[channel]);
      }),
    );
    const { container, unmount } = render(
      <GalleryComponent
        agents={[]}
        onNewAgent={() => {}}
        onNewRoom={() => {}}
        onNewSandbox={() => {}}
        onOpen={() => {}}
        project="/loja"
        rooms={[]}
      />,
    );
    const view = within(container);
    // As barras do consumo: a do cartão e a do total, embaixo (com um só no ar, as mesmas).
    const spent = 'CPU 12% of the machine · memory 1.0 GB of 8.0 GB';
    expect((await view.findAllByRole('button', { name: spent })).length).toBe(2);
    expect(view.getByRole('button', { name: 'running main running' })).toBeInstanceOf(HTMLElement);
    expect(view.getByText('1 running')).toBeInstanceOf(HTMLElement);
    fireEvent.click(view.getByRole('button', { name: 'Running at once' }));
    fireEvent.click(view.getByRole('button', { name: '2' }));
    await waitFor(() =>
      expect(calls.filter((call) => call.channel === 'sandboxes:limit')).toStrictEqual([
        { channel: 'sandboxes:limit', input: { project: '/loja', limit: 2 } },
      ]),
    );
    unmount();
  });

  test('[GALLER-BUS-U11] in a project with other folders of its context, their sandboxes and archived conversations are there too', async () => {
    document.documentElement.lang = 'en';
    const login = {
      id: 'api-login',
      kind: 'sandbox',
      project: '/repos/api',
      name: 'Login',
      path: '/copias/api-login',
      from: 'main',
      branch: 'verbo/api-login',
      ports: {},
      status: 'stopped',
      url: null,
      error: null,
    };
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes: [login], limits: {} }),
      'sandboxes:usage': ok({ usage: [] }),
      'sandboxes:tally': ok({ running: 0, moving: 0, up: 0 }),
      'sandboxes:spent': ok({ spent: null }),
      'projects:folders': ok({
        folders: [{ remote: 'git@github.com:ana/api.git', name: 'api', path: '/repos/api' }],
        primary: null,
      }),
    };
    window.verbo = bridgeOf(verboContracts, (channel) =>
      Promise.resolve({ ...HARNESSES, ...answers }[channel]),
    );
    const asked: (readonly (string | undefined)[])[] = [];
    const { container, unmount } = render(
      <GalleryComponent
        agents={[]}
        archived={(folders) => {
          asked.push(folders);
          return null;
        }}
        onNewAgent={() => {}}
        onNewRoom={() => {}}
        onOpen={() => {}}
        project="/repos/loja"
        rooms={[]}
      />,
    );
    const view = within(container);
    expect(
      await view.findByRole('button', { name: 'stopped verbo/api-login stopped' }),
    ).toBeInstanceOf(HTMLElement);
    expect(asked.at(-1)).toStrictEqual(['/repos/loja', '/repos/api', '/copias/api-login']);
    unmount();
  });

  test('[GALLER-BUS-U10] each agent shows the start of what it does: its description, or its prompt without the Markdown marks', async () => {
    const prompt =
      '# Revisora\n\nRevise **diffs** antes do merge:\n\n- bugs primeiro\n- `regras` depois\n\n```sh\npnpm test\n```\n\nVeja [docs](docs/x.md).';
    const { container } = galleryOf(
      [],
      [
        { ...vega, systemPrompt: prompt },
        { ...sirius, description: '  Revisa diffs. ', systemPrompt: prompt },
      ],
      [],
      [],
    );
    await settled();
    expect(
      within(container).getByRole('button', { name: 'Sirius Opus 5.5 · Sirius' }).textContent,
    ).toBe('SiriusOpus 5.5 · SiriusRevisa diffs.');
    expect(
      within(container).getByRole('button', { name: 'Revisora Opus 5.5 · Vega' }).textContent,
    ).toBe(
      'RevisoraOpus 5.5 · VegaRevisora Revise diffs antes do merge: bugs primeiro regras depois Veja docs.',
    );
  });

  test('[GALLER-BUS-U13] in a project, a sandbox with a long branch shows it cut in its card, and whole on hover', async () => {
    document.documentElement.lang = 'en';
    const branch = 'verbo/checkout-with-the-new-payment-provider-and-the-coupons-of-the-holidays';
    const checkout = {
      id: 'checkout',
      kind: 'task',
      project: '/loja',
      name: 'Checkout',
      path: '/copias/checkout',
      from: 'main',
      branch,
      ports: {},
      status: 'stopped',
      url: null,
      error: null,
    };
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes: [checkout], limits: {} }),
      'sandboxes:usage': ok({ usage: [] }),
      'sandboxes:tally': ok({ running: 0, moving: 0, up: 0 }),
      'sandboxes:spent': ok({ spent: null }),
      'projects:folders': ok({ folders: [], primary: null }),
    };
    window.verbo = bridgeOf(verboContracts, (channel) =>
      Promise.resolve({ ...HARNESSES, ...answers }[channel]),
    );
    const { container, unmount } = render(
      <GalleryComponent
        agents={[]}
        onNewAgent={() => {}}
        onNewRoom={() => {}}
        onNewSandbox={() => {}}
        onOpen={() => {}}
        project="/loja"
        rooms={[]}
      />,
    );
    const item = await within(container).findByRole('button', {
      name: `stopped ${branch} stopped`,
    });
    const name = within(item).getByText(branch);
    expect(name.getAttribute('title')).toBe(branch);
    expect(name.getAttribute('class')).toBe('truncate');
    unmount();
  });
});
