import { act, fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { MachineUsage } from '../../../../../shared/schemas/machine.schema';
import type { Machine } from '../../machines/hooks/use-fleet.hook';
import { MachinesComponent, type MachinesProps } from './machines.component';

const GB = 1024 ** 3;
const calm: MachineUsage = { cpu: 40, cores: 4, memory: { used: 2 * GB, total: 8 * GB } };
const busy: MachineUsage = { cpu: 96, cores: 16, memory: { used: 60 * GB, total: 64 * GB } };
const server = { id: 'srv-1', name: 'notebook', version: '0.0.6', build: 'abc' };

const local: Machine = {
  id: 'local',
  name: 'notebook',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server,
};

/** Uma máquina remota conectada, com o id e o nome dados. */
function remote(id: string, name: string, extra: Partial<Machine> = {}): Machine {
  return { ...local, id, name, local: false, address: `ana@${id}`, ...extra };
}

/** A ponte de verdade, com o uso da máquina local lido à parte, e cada chamada anotada. */
function mainAnswering(): string[] {
  document.documentElement.lang = 'en';
  const calls: string[] = [];
  window.verbo = bridgeOf(verboContracts, (channel) => {
    calls.push(channel);
    return Promise.resolve({ 'machine:usage': ok(calm) }[channel]);
  });
  return calls;
}

/** As máquinas dadas à barra, com o uso de cada uma (pelo id) nos medidores. */
function machinesOf(
  list: readonly Machine[],
  usage: Readonly<Record<string, MachineUsage | null>>,
  extra: Partial<NonNullable<MachinesProps['machines']>> = {},
): NonNullable<MachinesProps['machines']> {
  const read = new Map(Object.entries(usage));
  return {
    status: 'ready',
    list,
    several: list.some((machine) => !machine.local),
    focused: 'local',
    gauges: { subscribe: () => () => {}, read: () => read },
    ...extra,
  };
}

/** O que cada botão da barra mostra, na ordem. */
function buttonsOf(container: HTMLElement): string[] {
  return within(container)
    .queryAllByRole('button')
    .map((button) => `${String(button.getAttribute('aria-label'))}|${button.textContent}`);
}

describe('MachinesComponent', () => {
  test('[MACHIN-BUS-U01] with no machines given, it reads the usage of this machine on its own and shows the meter of always', async () => {
    const calls = mainAnswering();
    const { container } = render(<MachinesComponent />);
    await within(container).findByRole('button', { name: 'Machine usage' });
    expect(buttonsOf(container)).toStrictEqual(['Machine usage|CPU100%40%RAM8.0/8.0 GB2.0/8.0 GB']);
    expect(calls).toStrictEqual(['machine:usage']);
  });

  test('[MACHIN-BUS-U02] with only the local machine on the list, the same meter, with the usage that came with the list: nothing is read apart', async () => {
    const calls = mainAnswering();
    const { container } = render(
      <MachinesComponent machines={machinesOf([local], { local: busy })} />,
    );
    await act(() => Promise.resolve());
    expect(buttonsOf(container)).toStrictEqual([
      'Machine usage|CPU100%96%RAM64.0/64.0 GB60.0/64.0 GB',
    ]);
    expect(calls).toStrictEqual([]);
  });

  test('[MACHIN-BUS-U03] while the machines have not come nothing shows and nothing is read; when nobody tells them (the web mode), the usage of this machine is read apart', async () => {
    const calls = mainAnswering();
    const waiting = render(
      <MachinesComponent machines={machinesOf([], {}, { status: 'loading' })} />,
    );
    await act(() => Promise.resolve());
    expect(waiting.container.innerHTML).toBe('');
    expect(calls).toStrictEqual([]);
    const web = render(
      <MachinesComponent machines={machinesOf([], {}, { status: 'unavailable' })} />,
    );
    await within(web.container).findByRole('button', { name: 'Machine usage' });
    expect(calls).toStrictEqual(['machine:usage']);
  });

  test('[MACHIN-BUS-U04] with remote machines, a meter per machine in their order, each with its short name; the one in focus stands out, and one with no connection shows the dot of its state in place of the meters', () => {
    mainAnswering();
    const list = [
      local,
      remote('fazenda', 'Fazenda de build'),
      remote('nuvem', 'Nuvem', { state: 'offline', error: 'ssh: timed out' }),
    ];
    const { container } = render(
      <MachinesComponent
        machines={machinesOf(
          list,
          { local: calm, fazenda: busy, nuvem: null },
          { focused: 'fazenda' },
        )}
      />,
    );
    expect(buttonsOf(container)).toStrictEqual([
      'Usage of notebook|notebookCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB',
      'Usage of Fazenda de build|Fazenda de …CPU100%96%RAM64.0/64.0 GB60.0/64.0 GB',
      'Usage of Nuvem|No answerNuvem',
    ]);
    const view = within(container);
    expect(view.getByText('notebook').className).toBe('min-w-0 truncate text-xs text-faint');
    expect(view.getByText('Fazenda de …').className).toBe('min-w-0 truncate text-xs text-text');
    expect(view.getByRole('img', { name: 'No answer' }).getAttribute('class')).toBe(
      'size-2 shrink-0 fill-current text-danger',
    );
    fireEvent.click(view.getByRole('button', { name: 'Usage of Nuvem' }));
    expect(view.getByText('ssh: timed out').className).toBe('text-xs text-faint');
    expect(view.getByText('No answer', { selector: 'p' }).className).toBe('text-xs text-muted');
  });

  test('[MACHIN-BUS-U05] with more than three machines, only the one in focus keeps its meter; the others become one item that opens the list of them, each with its name and usage or state', () => {
    mainAnswering();
    const list = [
      local,
      remote('fazenda', 'Fazenda'),
      remote('nuvem', 'Nuvem', { state: 'stopped' }),
      remote('porao', 'Porão'),
    ];
    const { container } = render(
      <MachinesComponent
        machines={machinesOf(
          list,
          { local: calm, fazenda: busy, nuvem: null, porao: calm },
          { focused: 'fazenda' },
        )}
      />,
    );
    expect(buttonsOf(container)).toStrictEqual([
      'Usage of Fazenda|FazendaCPU100%96%RAM64.0/64.0 GB60.0/64.0 GB',
      'Other machines|+3',
    ]);
    const view = within(container);
    const others = view.getByRole('button', { name: 'Other machines' });
    expect(others.querySelector('svg')?.getAttribute('data-icon')).toBe('machines');
    fireEvent.click(others);
    const panel = others.nextElementSibling;
    expect(
      Array.from(panel?.querySelectorAll('svg[role="img"]') ?? [], (dot) =>
        dot.getAttribute('aria-label'),
      ),
    ).toStrictEqual(['Connected', 'Server stopped', 'Connected']);
    expect(view.getByText('notebook').tagName).toBe('SPAN');
    expect(view.getByText('Porão').tagName).toBe('SPAN');
    expect(view.getAllByText('4 cores').map((detail) => detail.tagName)).toStrictEqual(['P', 'P']);
    expect(view.getByText('Server stopped', { selector: 'p' }).className).toBe(
      'text-xs text-muted',
    );
  });
});
