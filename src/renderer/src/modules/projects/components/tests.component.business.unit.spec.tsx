import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Sandbox, TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { TestsComponent } from './tests.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

/** Os pedidos de fazer algo (rodar, cancelar, ler a receita), fora as leituras que se repetem. */
function asked(calls: readonly Call[]): Call[] {
  return calls.filter((call) =>
    ['tests:run', 'tests:cancel', 'sandboxes:recipe'].includes(call.channel),
  );
}

const shop = '/home/ana/loja';
const copy = '/home/ana/.verbo-ade/sandboxes/login';
const queued: TestRun = {
  id: 't-t1',
  project: shop,
  source: copy,
  branch: 'sandbox/login',
  commit: 'abc123',
  base: null,
  suites: ['unit'],
  requester: null,
  status: 'queued',
  slot: null,
  ahead: 1,
  created: '2026-11-26T12:00:00.000Z',
  started: null,
  finished: null,
  results: [],
  error: null,
};
const failed: TestRun = {
  ...queued,
  id: 't-t0',
  source: shop,
  branch: 'main',
  commit: 'f00dbabe99',
  suites: ['unit', 'e2e'],
  requester: 'chat-7',
  agent: 'revisor',
  status: 'failed',
  slot: 1,
  ahead: 0,
  started: '2026-11-26T11:00:00.000Z',
  finished: '2026-11-26T11:01:05.000Z',
  results: [
    { suite: 'unit', status: 'passed', code: 0, seconds: 0, tail: '', reused: 't-old' },
    { suite: 'e2e', status: 'failed', code: 1, seconds: 65, tail: 'boom' },
  ],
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
const reviewer = {
  slug: 'revisor',
  name: 'Revisor',
  avatar: { shape: 'classic', color: 'blue' },
} as unknown as Agent;
const sandboxes = ok({ sandboxes: [login], limits: {} });
const suites = [
  { id: 'unit', run: 'pnpm test', timeout: 1800 },
  { id: 'e2e', name: 'Ponta a ponta', run: 'pnpm e2e', timeout: 600 },
];

describe('TestsComponent', () => {
  test('[TESTS-BUS-U01] while the board comes it says so; a board that does not come shows why', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({ 'tests:list': fail({ code: 'io-failed', message: 'sem fila' }) });
    const { container, unmount } = render(<TestsComponent place={shop} project={shop} />);
    expect(container.textContent).toBe('Loading…');
    expect(await within(container).findByText('sem fila')).toBeInstanceOf(HTMLElement);
    expect(container.textContent).toBe('sem fila');
    unmount();
  });

  test('[TESTS-BUS-U02] a project without tests says how to write them, with the recipe below', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({
      'tests:list': ok({ parallel: 0, suites: [], runs: [] }),
      'sandboxes:recipe': ok({ text: 'version: 1\n', suggested: '' }),
    });
    const { container, unmount } = render(<TestsComponent place={shop} project={shop} />);
    const view = within(container);
    expect(
      await view.findByText(
        'The project does not say what its tests are yet: write `tests` in the recipe below.',
      ),
    ).toBeInstanceOf(HTMLElement);
    expect(await view.findByRole('textbox', { name: 'How the app starts' })).toBeInstanceOf(
      HTMLTextAreaElement,
    );
    expect(view.queryByRole('button', { name: 'Run the 2 suites' })).toBe(null);
    unmount();
    expect(asked(calls)).toStrictEqual([{ channel: 'sandboxes:recipe', input: { project: shop } }]);
  });

  test('[TESTS-BUS-U03] with tests, it runs all of them from the code of where one works (a sandbox, by its branch); no runs yet says so', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'tests:list': ok({ parallel: 2, suites, runs: [] }),
      'sandboxes:list': sandboxes,
      'tests:log': ok({ text: '' }),
      'tests:run': ok(queued),
    };
    const calls = mainAnswering(answers);
    const { container, unmount } = render(<TestsComponent place={copy} project={shop} />);
    const view = within(container);
    expect(await view.findByText('No runs yet.')).toBeInstanceOf(HTMLElement);
    expect(
      view.getByText(
        'Suites: unit, Ponta a ponta · up to 2 runs at a time; the others wait in line',
      ),
    ).toBeInstanceOf(HTMLElement);
    expect(view.getByText('Nothing running or waiting now.')).toBeInstanceOf(HTMLElement);
    expect((await view.findByRole('button', { name: 'Code to test' })).textContent).toBe(
      'sandbox sandbox/login',
    );
    answers['tests:list'] = ok({ parallel: 2, suites, runs: [queued] });
    fireEvent.click(view.getByRole('button', { name: 'Run the 2 suites' }));
    expect(
      await view.findByRole('button', { name: 'You: sandbox/login · queued (1 ahead)' }),
    ).toBeInstanceOf(HTMLButtonElement);
    expect(view.queryByText('No runs yet.')).toBe(null);
    expect(view.getByText('Now: 0 running, 1 waiting')).toBeInstanceOf(HTMLElement);
    unmount();
    expect(asked(calls)).toStrictEqual([
      { channel: 'tests:run', input: { source: copy, suites: [] } },
    ]);
  });

  test('[TESTS-BUS-U04] a run that is refused shows why', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'tests:list': ok({ parallel: 1, suites, runs: [] }),
      'sandboxes:list': sandboxes,
      'tests:run': fail({ code: 'not-a-repository', message: 'Fora de um repositório.' }),
    });
    const { container, unmount } = render(<TestsComponent place={shop} project={shop} />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Run the 2 suites' }));
    expect(await view.findByText('Fora de um repositório.')).toBeInstanceOf(HTMLElement);
    unmount();
  });

  test('[TESTS-BUS-U05] each run is a line with a cell per suite; the newest opens beside it, with who asked, and runs again all or only the failed suites', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({
      'tests:list': ok({ parallel: 1, suites, runs: [failed, queued] }),
      'sandboxes:list': sandboxes,
      'tests:log': ok({ text: '' }),
      'tests:run': ok(queued),
    });
    const { container, unmount } = render(
      <TestsComponent agents={[reviewer]} place={shop} project={shop} />,
    );
    const view = within(container);
    const line = await view.findByRole('button', { name: 'Revisor: main · failed · slot 1' });
    expect(line.getAttribute('aria-pressed')).toBe('true');
    expect(
      [...line.querySelectorAll('[title]')].map((cell) => cell.getAttribute('title')),
    ).toStrictEqual(['unit: from cache', 'e2e: failed']);
    const waiting = view.getByRole('button', { name: 'You: sandbox/login · queued (1 ahead)' });
    expect(
      [...waiting.querySelectorAll('[title]')].map((cell) => cell.getAttribute('title')),
    ).toStrictEqual(['unit: waiting', 'e2e: did not run']);
    expect(view.getByText('main · f00dbab · the project · took 1min 5s')).toBeInstanceOf(
      HTMLElement,
    );
    fireEvent.click(view.getByRole('button', { name: 'Run the failed ones' }));
    fireEvent.click(view.getByRole('button', { name: 'Run again' }));
    await waitFor(() =>
      expect(asked(calls)).toStrictEqual([
        { channel: 'tests:run', input: { source: shop, suites: ['e2e'] } },
        { channel: 'tests:run', input: { source: shop, suites: ['unit', 'e2e'] } },
      ]),
    );
    unmount();
  });

  test('[TESTS-BUS-U06] the cancel of an open run cancels it', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({
      'tests:list': ok({ parallel: 1, suites, runs: [queued] }),
      'sandboxes:list': sandboxes,
      'tests:log': ok({ text: '' }),
      'tests:cancel': ok({ ...queued, status: 'cancelled', ahead: 0 }),
    });
    const { container, unmount } = render(<TestsComponent place={shop} project={shop} />);
    const view = within(container);
    fireEvent.click(
      await view.findByRole('button', { name: 'You: sandbox/login · queued (1 ahead)' }),
    );
    fireEvent.click(await view.findByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(asked(calls)).toStrictEqual([{ channel: 'tests:cancel', input: { id: 't-t1' } }]),
    );
    unmount();
  });

  test('[TESTS-BUS-U07] the filters say how many runs each shows, and an empty one says so', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'tests:list': ok({ parallel: 1, suites, runs: [failed, queued] }),
      'sandboxes:list': sandboxes,
      'tests:log': ok({ text: '' }),
    });
    const { container, unmount } = render(<TestsComponent place={shop} project={shop} />);
    const view = within(container);
    const going = await view.findByRole('button', { name: 'Going 1' });
    expect(view.getByRole('button', { name: 'All 2' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(going);
    expect(going.getAttribute('aria-pressed')).toBe('true');
    expect(view.queryByRole('button', { name: 'revisor: main · failed · slot 1' })).toBe(null);
    expect(
      view.getByRole('button', { name: 'You: sandbox/login · queued (1 ahead)' }),
    ).toBeInstanceOf(HTMLButtonElement);
    fireEvent.click(view.getByRole('button', { name: 'Mine 1' }));
    fireEvent.click(view.getByRole('button', { name: 'By agents 1' }));
    expect(view.queryByRole('button', { name: 'You: sandbox/login · queued (1 ahead)' })).toBe(
      null,
    );
    expect(view.getByRole('button', { name: 'revisor: main · failed · slot 1' })).toBeInstanceOf(
      HTMLButtonElement,
    );
    unmount();
  });

  test('[TESTS-BUS-U08] the code to test can be the project root instead of the sandbox where one works', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({
      'tests:list': ok({ parallel: 1, suites, runs: [] }),
      'sandboxes:list': sandboxes,
      'tests:run': ok(queued),
    });
    const { container, unmount } = render(<TestsComponent place={copy} project={shop} />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Code to test' }));
    fireEvent.click(view.getByRole('button', { name: 'the project' }));
    fireEvent.click(view.getByRole('button', { name: 'Run the 2 suites' }));
    await waitFor(() =>
      expect(asked(calls)).toStrictEqual([
        { channel: 'tests:run', input: { source: shop, suites: [] } },
      ]),
    );
    unmount();
  });
});
