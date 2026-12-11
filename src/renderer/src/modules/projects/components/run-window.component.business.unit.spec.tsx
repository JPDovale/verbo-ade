import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Sandbox, TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { RunWindowComponent } from './run-window.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte respondendo por canal (a saída fica esperando) e anotando os pedidos. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  const table: Record<string, unknown> = { 'tests:log': new Promise(() => {}), ...answers };
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(table[channel]);
  });
  return calls;
}

/** Os pedidos de um canal, na ordem. */
function inputsOf(calls: readonly Call[], channel: string): unknown[] {
  return calls.filter((call) => call.channel === channel).map((call) => call.input);
}

const shop = '/home/ana/loja';
const copy = '/home/ana/.verbo-ade/sandboxes/login';
const failed: TestRun = {
  id: 't-t2',
  project: shop,
  source: copy,
  branch: 'sandbox/login',
  commit: 'f00dbabe99',
  base: null,
  suites: ['unit', 'e2e'],
  requester: 'chat-1',
  agent: 'rigel',
  status: 'failed',
  slot: 1,
  ahead: 0,
  created: '2026-11-26T12:00:00.000Z',
  started: '2026-11-26T12:00:00.000Z',
  finished: '2026-11-26T12:00:30.000Z',
  results: [
    { suite: 'unit', status: 'passed', code: 0, seconds: 3, tail: 'ok' },
    { suite: 'e2e', status: 'failed', code: 1, seconds: 20, tail: 'boom' },
  ],
  error: null,
};
const login: Sandbox = {
  id: 'login',
  kind: 'sandbox',
  project: shop,
  name: 'login',
  path: copy,
  from: 'main',
  branch: 'sandbox/login',
  ports: {},
  status: 'running',
  url: null,
  error: null,
};
const rigel: Agent = {
  slug: 'rigel',
  name: 'Rigel',
  description: '',
  runtime: {
    provider: 'claude-code',
    model: 'sonnet',
    effort: 'low',
    permissionMode: 'plan',
    allowedTools: [],
    disallowedTools: [],
  },
  systemPrompt: '',
};
const suites = [
  { id: 'unit', run: 'pnpm test', timeout: 1800 },
  { id: 'e2e', run: 'pnpm e2e', timeout: 600 },
];
const sandboxes = ok({ sandboxes: [login], limits: {} });

describe('RunWindowComponent', () => {
  test('[RUNWIN-BUS-U01] the run of the project, with who asked (the agent by its name) and where the code came from (the sandbox, by its branch)', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'tests:list': ok({ parallel: 1, suites, runs: [failed], total: 1 }),
      'sandboxes:list': sandboxes,
    });
    const { container, unmount } = render(
      <RunWindowComponent
        agents={[rigel]}
        close={<button type="button">Fechar</button>}
        project={shop}
        run="t-t2"
      />,
    );
    const view = within(container);
    expect(await view.findByText('Rigel')).toBeInstanceOf(HTMLElement);
    expect(
      (await view.findByText('sandbox/login · f00dbab · sandbox sandbox/login · took 30s'))
        .textContent,
    ).toBe('sandbox/login · f00dbab · sandbox sandbox/login · took 30s');
    expect(view.getByText('sandbox/login · f00dbab').textContent).toBe('sandbox/login · f00dbab');
    unmount();
  });

  test('[RUNWIN-BUS-U02] running it again asks for the same code with the suites, and a refusal shows why', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({
      'tests:list': ok({ parallel: 1, suites, runs: [failed], total: 1 }),
      'sandboxes:list': sandboxes,
      'tests:run': fail({ code: 'not-a-repository', message: 'Fora de um repositório.' }),
    });
    const { container, unmount } = render(
      <RunWindowComponent close={null} project={shop} run="t-t2" />,
    );
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Run the failed ones' }));
    expect(await view.findByText('Fora de um repositório.')).toBeInstanceOf(HTMLElement);
    expect(inputsOf(calls, 'tests:run')).toStrictEqual([{ source: copy, suites: ['e2e'] }]);
    unmount();
  });

  test('[RUNWIN-BUS-U03] an old run, out of the first batch, is looked for in the next ones', async () => {
    document.documentElement.lang = 'en';
    const newer: TestRun = { ...failed, id: 't-t3', agent: 'vega' };
    // Cada pedido da lista (pelo limite) com a sua leva: a primeira sem a execução, a seguinte com ela.
    const pages: Record<string, unknown> = {
      [JSON.stringify({ project: shop, limit: 50 })]: ok({
        parallel: 1,
        suites,
        runs: [newer],
        total: 2,
      }),
      [JSON.stringify({ project: shop, limit: 100 })]: ok({
        parallel: 1,
        suites,
        runs: [newer, failed],
        total: 2,
      }),
    };
    const calls: Call[] = [];
    window.verbo = bridgeOf(verboContracts, (channel, input) => {
      calls.push({ channel, input });
      const answers: Record<string, unknown> = {
        'tests:list': pages[JSON.stringify(input)],
        'sandboxes:list': sandboxes,
        'tests:log': new Promise(() => {}),
      };
      return Promise.resolve(answers[channel]);
    });
    const { container, unmount } = render(
      <RunWindowComponent agents={[rigel]} close={null} project={shop} run="t-t2" />,
    );
    expect(await within(container).findByText('Rigel')).toBeInstanceOf(HTMLElement);
    expect(inputsOf(calls, 'tests:list')).toStrictEqual([
      { project: shop, limit: 50 },
      { project: shop, limit: 100 },
    ]);
    unmount();
  });

  test('[RUNWIN-BUS-U05] a run no longer recorded (all of them came, and it is not among them) says so', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'tests:list': ok({ parallel: 1, suites, runs: [failed], total: 1 }),
      'sandboxes:list': sandboxes,
    });
    const { container, unmount } = render(
      <RunWindowComponent close={null} project={shop} run="t-t9" />,
    );
    expect(await within(container).findByText('This run is no longer recorded.')).toBeInstanceOf(
      HTMLElement,
    );
    unmount();
  });

  test('[RUNWIN-BUS-U04] a board that does not come shows why, with the window named after the tests', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'tests:list': fail({ code: 'io-failed', message: 'sem fila' }),
      'sandboxes:list': sandboxes,
    });
    const { container, unmount } = render(
      <RunWindowComponent close={null} project={shop} run="t-t2" />,
    );
    const view = within(container);
    expect(await view.findByText('sem fila')).toBeInstanceOf(HTMLElement);
    expect(view.getByText('Tests').textContent).toBe('Tests');
    unmount();
  });

  test('[RUNWIN-BUS-U06] with a long branch, the title on top shows the whole line of the code on hover', async () => {
    document.documentElement.lang = 'en';
    const long: TestRun = { ...failed, branch: 'verbo/limites-globais-e-painel-inferior-legivel' };
    mainAnswering({
      'tests:list': ok({ parallel: 1, suites, runs: [long], total: 1 }),
      'sandboxes:list': sandboxes,
    });
    const { container, unmount } = render(
      <RunWindowComponent close={null} project={shop} run="t-t2" />,
    );
    const view = within(container);
    await view.findByText('verbo/limites-globais-e-painel-inferior-legivel · f00dbab');
    expect(
      within(view.getByRole('banner'))
        .getByText('verbo/limites-globais-e-painel-inferior-legivel · f00dbab')
        .getAttribute('title'),
    ).toBe('verbo/limites-globais-e-painel-inferior-legivel · f00dbab');
    unmount();
  });
});
