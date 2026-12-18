import { act, fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Fitting } from '../hooks/use-fit.hook';
import { StatusBarComponent } from './status-bar.component';

/** O encolhimento dos quadros das máquinas, da casca: sem medida, tudo à mostra. */
const FULL: Fitting = { step: 'full', onFit: () => {} };

const USAGE = { cpu: 40, cores: 4, memory: { used: 2 * 1024 ** 3, total: 8 * 1024 ** 3 } };

/** A máquina local, conectada. */
const LOCAL = {
  id: 'local',
  name: 'notebook',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server: { id: 'srv-1', name: 'notebook', version: '0.0.6', build: 'abc' },
} as const;

/** Uma conta do Codex, com as duas janelas lidas. */
const ACCOUNT = {
  connection: 'codex-assinatura',
  provider: 'codex',
  label: 'Assinatura',
  status: 'ok',
  windows: [
    { kind: 'session', used: 5 },
    { kind: 'weekly', used: 40 },
  ],
} as const;

/** Os testes, 2 de 2; os sandboxes, sem limite; os comandos da fila, 0 de 4. */
const JOBS = {
  tests: { limit: 2, occupancy: { running: 2, queued: 3 } },
  sandboxes: { limit: null, occupancy: { running: 1, queued: 0 } },
  commands: { limit: 4, occupancy: { running: 0, queued: 0 } },
};

/** A ponte de verdade, com a máquina e as contas dadas (sem elas, nenhuma conta e sem /proc). */
function mainAnswering(answers: Record<string, unknown>): void {
  const all: Record<string, unknown> = {
    'connections:usage': ok({ accounts: [] }),
    'machine:usage': fail({ code: 'io-failed', message: 'sem /proc' }),
    ...answers,
  };
  window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(all[channel]));
}

describe('StatusBarComponent', () => {
  test('[SHSTBC-BUS-U01] a bar at the foot, as tall as the title bar: the usage of the accounts to the left and, to the right, the machine usage, once read', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'machine:usage': ok({
        cpu: 40,
        cores: 4,
        memory: { used: 2 * 1024 ** 3, total: 8 * 1024 ** 3 },
      }),
    });
    const { container } = render(<StatusBarComponent fitting={FULL} />);
    const machine = await within(container).findByRole('button', { name: 'Machine usage' });
    expect(machine.textContent).toBe('CPU100%40%RAM8.0/8.0 GB2.0/8.0 GB');
    const bar = container.firstElementChild;
    expect(bar?.className).toBe('flex shrink-0 items-center h-9 flex-row gap-2 px-3');
    expect(Array.from(bar?.children ?? [], (part) => part.nodeName)).toStrictEqual([
      'DIV',
      'DIV',
      'DIV',
    ]);
    expect(bar?.children[0]?.textContent).toBe('');
    expect(bar?.children[1]?.className).toBe('flex-1');
    expect(bar?.children[2]?.contains(machine)).toBe(true);
  });

  test('[SHSTBC-BUS-U02] with nothing going on and no machine reading, only the accounts are left, to the left', async () => {
    mainAnswering({});
    const { container } = render(<StatusBarComponent fitting={FULL} />);
    await act(() => Promise.resolve());
    expect(
      Array.from(container.firstElementChild?.children ?? [], (part) => part.nodeName),
    ).toStrictEqual(['DIV', 'DIV']);
    expect(
      Array.from(container.firstElementChild?.children ?? [], (part) => part.className),
    ).toStrictEqual(['flex flex-row gap-0.5 items-center', 'flex-1']);
  });

  test('[SHSTBC-BUS-U03] with no project chosen, the command queue shows in the frame of the machine, beside the tests and the sandboxes, and no item of limits stands apart', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, (channel) =>
      Promise.resolve({ 'connections:usage': ok({ accounts: [] }) }[channel]),
    );
    const read = new Map([['local', { usage: USAGE, jobs: JOBS }]]);
    const { container } = render(
      <StatusBarComponent
        fitting={FULL}
        machines={{
          status: 'ready',
          list: [LOCAL],
          several: false,
          focused: 'local',
          gauges: { subscribe: () => () => {}, read: () => read },
        }}
      />,
    );
    const view = within(container);
    const machine = await view.findByRole('button', { name: 'Machine usage' });
    expect(machine.textContent).toBe('CPU100%40%RAM8.0/8.0 GB2.0/8.0 GB99/22/299199/40/4');
    expect(
      Array.from(machine.querySelectorAll('svg[data-icon]'), (icon) =>
        icon.getAttribute('data-icon'),
      ),
    ).toStrictEqual(['lab', 'sandbox', 'queued']);
    expect(view.queryByRole('button', { name: 'Machine limits: commands 0 of 4 in use' })).toBe(
      null,
    );
    expect(
      Array.from(container.firstElementChild?.children ?? [], (part) => part.className),
    ).toStrictEqual(['flex flex-row gap-0.5 items-center', 'flex-1', 'flex min-w-0 justify-end']);
  });

  test('[SHSTBC-BUS-U04] with remote machines given, the bar shows the usage of each one by name, from the machines themselves, and reads nothing apart', async () => {
    document.documentElement.lang = 'en';
    const calls: string[] = [];
    window.verbo = bridgeOf(verboContracts, (channel) => {
      calls.push(channel);
      return Promise.resolve({ 'connections:usage': ok({ accounts: [] }) }[channel]);
    });
    const usage = { cpu: 40, cores: 4, memory: { used: 2 * 1024 ** 3, total: 8 * 1024 ** 3 } };
    const server = { id: 'srv-1', name: 'notebook', version: '0.0.6', build: 'abc' };
    const local = {
      id: 'local',
      name: 'notebook',
      local: true,
      address: null,
      state: 'connected',
      error: null,
      server,
    } as const;
    const read = new Map([
      ['local', { usage }],
      ['fazenda', { usage }],
    ]);
    const { container } = render(
      <StatusBarComponent
        fitting={FULL}
        machines={{
          status: 'ready',
          list: [local, { ...local, id: 'fazenda', name: 'Fazenda', local: false }],
          several: true,
          focused: 'local',
          gauges: { subscribe: () => () => {}, read: () => read },
        }}
      />,
    );
    await act(() => Promise.resolve());
    const view = within(container);
    expect(view.getByRole('button', { name: 'Usage of notebook' }).textContent).toBe(
      'ConnectednotebookCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB',
    );
    expect(view.getByRole('button', { name: 'Usage of Fazenda' }).textContent).toBe(
      'ConnectedFazendaCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB',
    );
    expect(calls.filter((channel) => channel === 'machine:usage')).toStrictEqual([]);
  });

  test('[SHSTBC-BUS-U05] what goes on in the chosen project reaches only the details of the machine in focus', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, (channel) =>
      Promise.resolve({ 'connections:usage': ok({ accounts: [] }) }[channel]),
    );
    const read = new Map([
      ['local', { usage: USAGE }],
      ['fazenda', { usage: USAGE }],
    ]);
    const { container } = render(
      <StatusBarComponent
        fitting={FULL}
        machines={{
          status: 'ready',
          list: [LOCAL, { ...LOCAL, id: 'fazenda', name: 'Fazenda', local: false }],
          several: true,
          focused: 'local',
          gauges: { subscribe: () => () => {}, read: () => read },
        }}
        running={<button type="button">Tests</button>}
      />,
    );
    await act(() => Promise.resolve());
    const view = within(container);
    const closed = view.queryByRole('button', { name: 'Tests' });
    fireEvent.click(view.getByRole('button', { name: 'Usage of Fazenda' }));
    const outOfFocus = view.queryByRole('button', { name: 'Tests' });
    fireEvent.click(view.getByRole('button', { name: 'Usage of notebook' }));
    expect([closed, outOfFocus]).toStrictEqual([null, null]);
    expect(
      view
        .getByRole('button', { name: 'Usage of notebook' })
        .parentElement?.contains(view.getByRole('button', { name: 'Tests' })),
    ).toBe(true);
  });

  test('[SHSTBC-BUS-U06] with an account read, its usage stands in the first part of the bar, and none of it is left after the space between the ends', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'connections:usage': ok({ accounts: [ACCOUNT] }),
      'machine:usage': ok(USAGE),
    });
    const { container } = render(<StatusBarComponent fitting={FULL} />);
    const view = within(container);
    const account = await view.findByRole('button', { name: 'Usage of Assinatura' });
    const machine = await view.findByRole('button', { name: 'Machine usage' });
    const bar = container.firstElementChild;
    expect(view.getAllByRole('button', { name: 'Usage of Assinatura' })).toHaveLength(1);
    expect(Array.from(bar?.children ?? [], (part) => part.contains(account))).toStrictEqual([
      true,
      false,
      false,
    ]);
    expect(bar?.children[1]?.className).toBe('flex-1');
    expect(Array.from(bar?.children ?? [], (part) => part.contains(machine))).toStrictEqual([
      false,
      false,
      true,
    ]);
  });
});
