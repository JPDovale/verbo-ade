import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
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

/** Os canais pedidos, fora as leituras que se repetem (a fila e a saída). */
function asked(calls: readonly Call[]): Call[] {
  return calls.filter((call) => call.channel !== 'tests:list' && call.channel !== 'tests:log');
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
    expect(view.queryByRole('button', { name: 'Run all' })).toBe(null);
    unmount();
    expect(asked(calls)).toStrictEqual([{ channel: 'sandboxes:recipe', input: { project: shop } }]);
  });

  test('[TESTS-BUS-U03] with tests, it shows the slots and the suites, and runs all of them from where one works; no runs yet says so', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'tests:list': ok({ parallel: 2, suites, runs: [] }),
      'tests:run': ok(queued),
    };
    const calls = mainAnswering(answers);
    const { container, unmount } = render(<TestsComponent place={copy} project={shop} />);
    const view = within(container);
    expect(await view.findByText('No runs yet.')).toBeInstanceOf(HTMLElement);
    expect(container.textContent).toBe(
      'Up to 2 at a time, each in a copy of its own · unit, e2e' +
        'Run all' +
        `The code of ${copy}, as it is now.` +
        'Tests' +
        'No runs yet.',
    );
    answers['tests:list'] = ok({ parallel: 2, suites, runs: [queued] });
    fireEvent.click(view.getByRole('button', { name: 'Run all' }));
    expect(await view.findByRole('button', { name: 't-t1: queued' })).toBeInstanceOf(
      HTMLButtonElement,
    );
    expect(view.getByText('sandbox/login · queued (1 ahead)')).toBeInstanceOf(HTMLElement);
    expect(view.queryByText('No runs yet.')).toBe(null);
    unmount();
    expect(asked(calls)).toStrictEqual([
      { channel: 'tests:run', input: { source: copy, suites: [] } },
    ]);
  });

  test('[TESTS-BUS-U04] a run that is refused shows why', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'tests:list': ok({ parallel: 1, suites, runs: [] }),
      'tests:run': fail({ code: 'not-a-repository', message: 'Fora de um repositório.' }),
    });
    const { container, unmount } = render(<TestsComponent place={shop} project={shop} />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Run all' }));
    expect(await view.findByText('Fora de um repositório.')).toBeInstanceOf(HTMLElement);
    unmount();
  });

  test('[TESTS-BUS-U05] the cancel of an open run cancels it', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({
      'tests:list': ok({ parallel: 1, suites, runs: [queued] }),
      'tests:log': ok({ text: '' }),
      'tests:cancel': ok({ ...queued, status: 'cancelled', ahead: 0 }),
    });
    const { container, unmount } = render(<TestsComponent place={shop} project={shop} />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 't-t1: queued' }));
    fireEvent.click(await view.findByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(asked(calls)).toStrictEqual([{ channel: 'tests:cancel', input: { id: 't-t1' } }]),
    );
    unmount();
  });
});
