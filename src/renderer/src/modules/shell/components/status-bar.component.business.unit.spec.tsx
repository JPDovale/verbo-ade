import { act, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Fitting } from '../hooks/use-fit.hook';
import { StatusBarComponent } from './status-bar.component';

/** O encolhimento dos quadros das máquinas, da casca: sem medida, tudo à mostra. */
const FULL: Fitting = { step: 'full', onFit: () => {} };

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
  test('[SHSTBC-BUS-U01] a thin bar at the foot: what goes on to the left and, to the right, the machine usage beside the accounts, once read', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'machine:usage': ok({
        cpu: 40,
        cores: 4,
        memory: { used: 2 * 1024 ** 3, total: 8 * 1024 ** 3 },
      }),
    });
    const { container } = render(
      <StatusBarComponent fitting={FULL}>
        <button type="button">Tests</button>
      </StatusBarComponent>,
    );
    const machine = await within(container).findByRole('button', { name: 'Machine usage' });
    expect(machine.textContent).toBe('CPU100%40%RAM8.0/8.0 GB2.0/8.0 GB');
    const bar = container.firstElementChild;
    expect(bar?.className).toBe('flex shrink-0 items-center h-7 flex-row gap-1 px-2');
    expect(Array.from(bar?.children ?? [], (part) => part.nodeName)).toStrictEqual([
      'BUTTON',
      'DIV',
      'DIV',
      'DIV',
    ]);
    expect(bar?.children[0]?.textContent).toBe('Tests');
    expect(bar?.children[1]?.className).toBe('flex-1');
    expect(bar?.children[2]?.contains(machine)).toBe(true);
  });

  test('[SHSTBC-BUS-U02] with nothing going on and no machine reading, only the accounts are left, to the right', async () => {
    mainAnswering({});
    const { container } = render(<StatusBarComponent fitting={FULL} />);
    await act(() => Promise.resolve());
    expect(
      Array.from(container.firstElementChild?.children ?? [], (part) => part.nodeName),
    ).toStrictEqual(['DIV', 'DIV']);
  });

  test('[SHSTBC-BUS-U03] with no project chosen, the machine limits show to the right, before the machine usage, summing every project', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'machine:usage': ok({
        cpu: 40,
        cores: 4,
        memory: { used: 2 * 1024 ** 3, total: 8 * 1024 ** 3 },
      }),
      'machine:limits': ok({ tests: 2, sandboxes: null, commands: 4 }),
      'tests:occupancy': ok({ running: 2, queued: 3 }),
      'sandboxes:occupancy': ok({ running: 1, queued: 0 }),
      'commands:occupancy': ok({ running: 0, queued: 0 }),
    });
    const { container } = render(<StatusBarComponent fitting={FULL} />);
    const view = within(container);
    const limits = await view.findByRole('button', {
      name: 'Machine limits: commands 0 of 4 in use',
    });
    expect(limits.textContent).toBe('99/40/4');
    const machine = await view.findByRole('button', { name: 'Machine usage' });
    const bar = container.firstElementChild;
    expect(bar?.children[0]?.className).toBe('flex-1');
    expect(bar?.children[1]?.contains(limits)).toBe(true);
    expect(bar?.children[2]?.contains(machine)).toBe(true);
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
});
