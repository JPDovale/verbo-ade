import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { RunComponent } from './run.component';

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

const shop = '/home/ana/loja';
const running: TestRun = {
  id: 't-t1',
  project: shop,
  source: shop,
  branch: 'main',
  commit: 'abc123',
  base: null,
  suites: ['unit', 'e2e'],
  requester: null,
  status: 'running',
  slot: 2,
  ahead: 0,
  created: '2026-11-26T12:00:00.000Z',
  started: '2026-11-26T12:00:01.000Z',
  finished: null,
  results: [{ suite: 'unit', status: 'passed', code: 0, seconds: 3.5, tail: 'ok' }],
  error: null,
};
const failed: TestRun = {
  ...running,
  id: 't-t2',
  branch: null,
  requester: 'chat-1',
  agent: 'rigel',
  status: 'failed',
  slot: 1,
  finished: '2026-11-26T12:01:00.000Z',
  results: [
    { suite: 'unit', status: 'passed', code: 0, seconds: 3.5, tail: 'ok' },
    { suite: 'e2e', status: 'timeout', code: null, seconds: 60, tail: 'lento' },
  ],
  error: 'O setup falhou.',
};

describe('RunComponent', () => {
  test('[RUN0-BUS-U01] closed, a run is one line with its state, its id, its branch and its slot', () => {
    document.documentElement.lang = 'en';
    mainAnswering({ 'tests:log': ok({ text: '', start: 0, next: 0 }) });
    const { container, unmount } = render(<RunComponent onCancel={vi.fn()} run={running} />);
    const view = within(container);
    const line = view.getByRole('button', { name: 't-t1: running' });
    expect(line.getAttribute('aria-expanded')).toBe('false');
    expect(view.getByRole('img', { name: 'running' })).toBeInstanceOf(SVGElement);
    expect(container.textContent).toBe('runningt-t1main · running · slot 2');
    unmount();
  });

  test('[RUN0-BUS-U02] open, a run going on shows who asked, each suite, its output and the cancel button', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({
      'tests:log': ok({ text: '▸ unit: pnpm test\n', start: 0, next: 18 }),
    });
    const onCancel = vi.fn();
    const { container, unmount } = render(<RunComponent onCancel={onCancel} run={running} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 't-t1: running' }));
    expect(await view.findByText('▸ unit: pnpm test')).toBeInstanceOf(HTMLElement);
    expect(view.getByText(`asked by you · ${shop}`)).toBeInstanceOf(HTMLElement);
    expect(view.getByText('unit: passed in 4s')).toBeInstanceOf(HTMLElement);
    fireEvent.click(view.getByRole('button', { name: 'Cancel' }));
    expect(onCancel.mock.calls).toHaveLength(1);
    unmount();
    expect(calls[0]).toStrictEqual({ channel: 'tests:log', input: { id: 't-t1' } });
  });

  test('[RUN0-BUS-U03] open, a finished run shows the agent that asked, the failed suites, its error and no cancel; closing hides it again', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({ 'tests:log': ok({ text: '', start: 0, next: 0 }) });
    const { container, unmount } = render(<RunComponent onCancel={vi.fn()} run={failed} />);
    const view = within(container);
    const line = view.getByRole('button', { name: 't-t2: failed' });
    expect(container.textContent).toBe('failedt-t2detached · failed · slot 1rigel');
    fireEvent.click(line);
    await waitFor(() =>
      expect(calls).toStrictEqual([{ channel: 'tests:log', input: { id: 't-t2' } }]),
    );
    expect(line.getAttribute('aria-expanded')).toBe('true');
    expect(container.textContent).toBe(
      'failedt-t2detached · failed · slot 1rigel' +
        `asked by the agent rigel (conversation chat-1) · ${shop}` +
        'unit: passed in 4s' +
        'e2e: timed out in 1min' +
        'O setup falhou.' +
        'Nothing yet.',
    );
    expect(view.queryByRole('button', { name: 'Cancel' })).toBe(null);
    fireEvent.click(line);
    expect(container.textContent).toBe('failedt-t2detached · failed · slot 1rigel');
    unmount();
  });

  test('[RUN0-BUS-U04] narrow: the face of who asked, state and item count; the icon opens the whole output and an item its part', () => {
    document.documentElement.lang = 'en';
    const opened: (string | undefined)[] = [];
    const { container, unmount } = render(
      <RunComponent
        avatar={<span>rosto</span>}
        narrow
        onCancel={vi.fn()}
        onOutput={(suite) => opened.push(suite)}
        run={failed}
      />,
    );
    const view = within(container);
    expect(container.textContent).toBe('failedrostofailed2 items');
    fireEvent.click(view.getByRole('button', { name: 'Open the output' }));
    fireEvent.click(view.getByRole('button', { name: 'failed: unit, e2e' }));
    expect(container.textContent).toBe(
      'failedrostofailed2 itemspassedunit4stimed oute2e1minO setup falhou.',
    );
    fireEvent.click(view.getByRole('button', { name: 'Open the output of e2e (timed out)' }));
    expect(opened).toStrictEqual([undefined, 'e2e']);
    unmount();
  });

  test('[RUN0-BUS-U05] narrow, the name of who asked comes before the state, after a dash', () => {
    document.documentElement.lang = 'pt';
    const { container, unmount } = render(
      <RunComponent
        asker="Sirius"
        avatar={<span>rosto</span>}
        narrow
        onCancel={vi.fn()}
        run={{ ...failed, status: 'passed' }}
      />,
    );
    expect(
      within(container).getByRole('button', { name: 'Sirius – passou: unit, e2e' }).textContent,
    ).toBe('passourostoSirius–passou2 itens');
    unmount();
    document.documentElement.lang = 'en';
  });
});
