import { act, fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { MachineUsage } from '../../../../../shared/schemas/machine.schema';
import type { MachineJobs } from '../../../../../shared/schemas/remote.schema';
import type { Machine, Reading } from '../../machines/hooks/use-fleet.hook';
import { useFit } from '../hooks/use-fit.hook';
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
  const read = new Map(Object.entries(usage).map(([id, used]) => [id, { usage: used }]));
  return {
    status: 'ready',
    list,
    several: list.some((machine) => !machine.local),
    focused: 'local',
    gauges: { subscribe: () => () => {}, read: () => read },
    ...extra,
  };
}

/** Os testes (1 de 2) e os sandboxes (sem limite, 3 no ar) de uma máquina. */
const jobs: MachineJobs = {
  tests: { limit: 2, occupancy: { running: 1, queued: 0 } },
  sandboxes: { limit: null, occupancy: { running: 3, queued: 0 } },
};

/** O uso com o disco da pasta privada, pela metade. */
const disked: MachineUsage = {
  ...calm,
  disk: [{ kind: 'private', used: 50 * GB, free: 50 * GB, total: 100 * GB }],
};

/** O `ResizeObserver` do navegador, de volta ao fim de cada caso. */
const ORIGINAL = globalThis.ResizeObserver;

afterEach(() => {
  globalThis.ResizeObserver = ORIGINAL;
});

/** Um `ResizeObserver` de mentira: a spec diz quando o tamanho mudou. */
function watching(): () => void {
  const callbacks: ResizeObserverCallback[] = [];
  class Watcher implements ResizeObserver {
    constructor(callback: ResizeObserverCallback) {
      callbacks.push(callback);
    }
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  globalThis.ResizeObserver = Watcher;
  return () => act(() => callbacks[0]?.([], new Watcher(() => {})));
}

/** Medidores que a spec troca: avisam quem assina a cada leitura nova. */
function changing(first: ReadonlyMap<string, Reading>) {
  const listeners = new Set<() => void>();
  const held = { readings: first };
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    read: () => held.readings,
    put: (readings: ReadonlyMap<string, Reading>) => {
      held.readings = readings;
      listeners.forEach((listener) => listener());
    },
  };
}

/**
 * Os quadros com o encolhimento de quem os monta (a casca, que não remonta): outra `round` monta
 * outros quadros, com o mesmo encolhimento.
 */
function Fitted({
  machines,
  running,
  round = 0,
}: Pick<MachinesProps, 'machines' | 'running'> & { readonly round?: number }) {
  return (
    <MachinesComponent
      fitting={useFit(machines?.list)}
      key={round}
      machines={machines}
      running={running}
    />
  );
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
    const { container } = render(<Fitted />);
    await within(container).findByRole('button', { name: 'Machine usage' });
    expect(buttonsOf(container)).toStrictEqual(['Machine usage|CPU100%40%RAM8.0/8.0 GB2.0/8.0 GB']);
    expect(calls).toStrictEqual(['machine:usage']);
  });

  test('[MACHIN-BUS-U02] with only the local machine on the list, the same meter, with the usage that came with the list: nothing is read apart', async () => {
    const calls = mainAnswering();
    const { container } = render(<Fitted machines={machinesOf([local], { local: busy })} />);
    await act(() => Promise.resolve());
    expect(buttonsOf(container)).toStrictEqual([
      'Machine usage|CPU100%96%RAM64.0/64.0 GB60.0/64.0 GB',
    ]);
    expect(calls).toStrictEqual([]);
  });

  test('[MACHIN-BUS-U03] while the machines have not come nothing shows and nothing is read; when nobody tells them (the web mode), the usage of this machine is read apart', async () => {
    const calls = mainAnswering();
    const waiting = render(<Fitted machines={machinesOf([], {}, { status: 'loading' })} />);
    await act(() => Promise.resolve());
    expect(waiting.container.innerHTML).toBe('');
    expect(calls).toStrictEqual([]);
    const web = render(<Fitted machines={machinesOf([], {}, { status: 'unavailable' })} />);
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
      <Fitted
        machines={machinesOf(
          list,
          { local: calm, fazenda: busy, nuvem: null },
          { focused: 'fazenda' },
        )}
      />,
    );
    expect(buttonsOf(container)).toStrictEqual([
      'Usage of notebook|ConnectednotebookCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB',
      'Usage of Fazenda de build|ConnectedFazenda de …CPU100%96%RAM64.0/64.0 GB60.0/64.0 GB',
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
      <Fitted
        machines={machinesOf(
          list,
          { local: calm, fazenda: busy, nuvem: null, porao: calm },
          { focused: 'fazenda' },
        )}
      />,
    );
    expect(buttonsOf(container)).toStrictEqual([
      'Usage of Fazenda|ConnectedFazendaCPU100%96%RAM64.0/64.0 GB60.0/64.0 GB',
      'Other machines|+3',
    ]);
    const view = within(container);
    const others = view.getByRole('button', { name: 'Other machines' });
    expect(others.querySelector('svg')?.getAttribute('data-icon')).toBe('machines');
    fireEvent.click(others);
    const panel = others.nextElementSibling;
    expect(panel?.firstElementChild?.className).toBe(
      'scrollbar-none flex max-h-popover w-80 flex-col gap-3 overflow-x-hidden overflow-y-auto rounded-xl border border-line bg-canvas p-3 *:shrink-0',
    );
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

  test('[MACHIN-BUS-U06] when the frames do not fit they shrink in order, without the names, the maxima and the disk, and only then the ones out of focus go to the popover', () => {
    mainAnswering();
    const fire = watching();
    const read = new Map([
      ['local', { usage: calm, jobs }],
      ['fazenda', { usage: disked, jobs }],
    ]);
    const { container } = render(
      <Fitted
        machines={{
          ...machinesOf([local, remote('fazenda', 'Fazenda')], {}),
          gauges: { subscribe: () => () => {}, read: () => read },
        }}
      />,
    );
    const area = container.firstElementChild ?? container;
    const inner = area.firstElementChild ?? area;
    area.getBoundingClientRect = () => DOMRect.fromRect({ width: 450, height: 24 });
    const full = buttonsOf(container);
    inner.getBoundingClientRect = () => DOMRect.fromRect({ width: 700, height: 24 });
    fire();
    const nameless = buttonsOf(container);
    inner.getBoundingClientRect = () => DOMRect.fromRect({ width: 600, height: 24 });
    fire();
    const countless = buttonsOf(container);
    inner.getBoundingClientRect = () => DOMRect.fromRect({ width: 550, height: 24 });
    fire();
    const diskless = buttonsOf(container);
    inner.getBoundingClientRect = () => DOMRect.fromRect({ width: 500, height: 24 });
    fire();
    expect(full).toStrictEqual([
      'Usage of notebook|ConnectednotebookCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB99/21/2993',
      'Usage of Fazenda|ConnectedFazendaCPU100%40%RAM8.0/8.0 GB2.0/8.0 GBDisk100%50%99/21/2993',
    ]);
    expect(nameless).toStrictEqual([
      'Usage of notebook|ConnectedCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB99/21/2993',
      'Usage of Fazenda|ConnectedCPU100%40%RAM8.0/8.0 GB2.0/8.0 GBDisk100%50%99/21/2993',
    ]);
    expect(countless).toStrictEqual([
      'Usage of notebook|ConnectedCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB991993',
      'Usage of Fazenda|ConnectedCPU100%40%RAM8.0/8.0 GB2.0/8.0 GBDisk100%50%991993',
    ]);
    expect(diskless).toStrictEqual([
      'Usage of notebook|ConnectedCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB991993',
      'Usage of Fazenda|ConnectedCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB991993',
    ]);
    expect(buttonsOf(container)).toStrictEqual([
      'Usage of notebook|ConnectednotebookCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB99/21/2993',
      'Other machines|+1',
    ]);
  });

  test('[MACHIN-BUS-U07] with only the local machine, its frame without the name, with the limits and the accounts that came with the list', async () => {
    const calls = mainAnswering();
    const read = new Map([
      [
        'local',
        {
          usage: calm,
          jobs,
          accounts: [{ kind: 'code-host', id: 'github-t1', host: 'github', login: 'ana' }] as const,
        },
      ],
    ]);
    const { container } = render(
      <Fitted
        machines={{
          ...machinesOf([local], {}),
          gauges: { subscribe: () => () => {}, read: () => read },
        }}
      />,
    );
    await act(() => Promise.resolve());
    expect(buttonsOf(container)).toStrictEqual([
      'Machine usage|CPU100%40%RAM8.0/8.0 GB2.0/8.0 GB99/21/2993',
    ]);
    expect(within(container).getByRole('img', { name: 'GitHub' }).tagName).toBe('svg');
    expect(calls).toStrictEqual([]);
  });

  test('[MACHIN-BUS-U08] a reading that changes the limits or the accounts of a machine draws its frame again', () => {
    mainAnswering();
    const gauges = changing(new Map([['fazenda', { usage: busy, jobs }]]));
    const { container } = render(
      <Fitted machines={{ ...machinesOf([local, remote('fazenda', 'Fazenda')], {}), gauges }} />,
    );
    const before = buttonsOf(container);
    act(() =>
      gauges.put(
        new Map([
          [
            'fazenda',
            {
              usage: busy,
              jobs: { ...jobs, tests: { limit: 2, occupancy: { running: 2, queued: 1 } } },
              accounts: [
                { kind: 'code-host', id: 'github-t1', host: 'github', login: 'ana' },
              ] as const,
            },
          ],
        ]),
      ),
    );
    expect(before).toStrictEqual([
      'Usage of notebook|Connectednotebook',
      'Usage of Fazenda|ConnectedFazendaCPU100%96%RAM64.0/64.0 GB60.0/64.0 GB99/21/2993',
    ]);
    expect(buttonsOf(container)).toStrictEqual([
      'Usage of notebook|Connectednotebook',
      'Usage of Fazenda|ConnectedFazendaCPU100%96%RAM64.0/64.0 GB60.0/64.0 GB99/22/2993',
    ]);
    expect(within(container).getByRole('img', { name: 'GitHub' }).tagName).toBe('svg');
  });

  test('[MACHIN-BUS-U09] with only the local machine, even with no room for the frame without the disk, it stays like that: there is no one to send to the popover', () => {
    mainAnswering();
    const fire = watching();
    const read = new Map([['local', { usage: disked, jobs }]]);
    const { container } = render(
      <Fitted
        machines={{
          ...machinesOf([local], {}),
          gauges: { subscribe: () => () => {}, read: () => read },
        }}
      />,
    );
    const area = container.firstElementChild ?? container;
    const inner = area.firstElementChild ?? area;
    area.getBoundingClientRect = () => DOMRect.fromRect({ width: 200, height: 24 });
    inner.getBoundingClientRect = () => DOMRect.fromRect({ width: 700, height: 24 });
    fire();
    inner.getBoundingClientRect = () => DOMRect.fromRect({ width: 600, height: 24 });
    fire();
    inner.getBoundingClientRect = () => DOMRect.fromRect({ width: 550, height: 24 });
    fire();
    inner.getBoundingClientRect = () => DOMRect.fromRect({ width: 500, height: 24 });
    fire();
    expect(buttonsOf(container)).toStrictEqual([
      'Machine usage|CPU100%40%RAM8.0/8.0 GB2.0/8.0 GB991993',
    ]);
  });

  test('[MACHIN-BUS-U10] frames mounted again with the same fitting, already shrunk, show without the names from the first draw, before any new measure', () => {
    mainAnswering();
    const fire = watching();
    const machines = machinesOf([local, remote('fazenda', 'Fazenda')], {
      local: calm,
      fazenda: busy,
    });
    const { container, rerender } = render(<Fitted machines={machines} />);
    const area = container.firstElementChild ?? container;
    const inner = area.firstElementChild ?? area;
    area.getBoundingClientRect = () => DOMRect.fromRect({ width: 450, height: 24 });
    inner.getBoundingClientRect = () => DOMRect.fromRect({ width: 700, height: 24 });
    fire();
    const shrunk = buttonsOf(container);
    rerender(<Fitted machines={machines} round={1} />);
    expect(area.isConnected).toBe(false);
    expect(shrunk).toStrictEqual([
      'Usage of notebook|ConnectedCPU100%40%RAM8.0/8.0 GB2.0/8.0 GB',
      'Usage of Fazenda|ConnectedCPU100%96%RAM64.0/64.0 GB60.0/64.0 GB',
    ]);
    expect(buttonsOf(container)).toStrictEqual(shrunk);
  });

  test('[MACHIN-BUS-U11] what goes on in the project goes only to the details of the machine in focus: not to the ones out of focus, nor to the list of the other machines', () => {
    mainAnswering();
    const running = <p>Neste projeto</p>;
    const list = [local, remote('fazenda', 'Fazenda'), remote('porao', 'Porão')];
    const usage = { local: calm, fazenda: busy, porao: calm };
    const side = render(
      <Fitted machines={machinesOf(list, usage, { focused: 'fazenda' })} running={running} />,
    ).container;
    const crowded = render(
      <Fitted
        machines={machinesOf([...list, remote('nuvem', 'Nuvem')], usage, { focused: 'fazenda' })}
        running={running}
      />,
    ).container;
    fireEvent.click(within(side).getByRole('button', { name: 'Usage of notebook' }));
    fireEvent.click(within(side).getByRole('button', { name: 'Usage of Porão' }));
    const outOfFocus = within(side).queryByText('Neste projeto');
    fireEvent.click(within(crowded).getByRole('button', { name: 'Other machines' }));
    const others = within(crowded).queryByText('Neste projeto');
    fireEvent.click(within(side).getByRole('button', { name: 'Usage of Fazenda' }));
    fireEvent.click(within(crowded).getByRole('button', { name: 'Usage of Fazenda' }));
    expect([outOfFocus, others]).toStrictEqual([null, null]);
    expect(
      within(side)
        .getByRole('button', { name: 'Usage of Fazenda' })
        .parentElement?.contains(within(side).getByText('Neste projeto')),
    ).toBe(true);
    expect(within(crowded).getAllByText('Neste projeto').length).toBe(1);
  });

  test('[MACHIN-BUS-U12] with only the local machine, what goes on in the project goes in the details of its frame', () => {
    mainAnswering();
    const { container } = render(
      <Fitted machines={machinesOf([local], { local: calm })} running={<p>Neste projeto</p>} />,
    );
    const view = within(container);
    expect(view.queryByText('Neste projeto')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Machine usage' }));
    expect(view.getByText('Neste projeto').tagName).toBe('P');
  });

  test('[MACHIN-BUS-U13] with only the local machine and no usage reading of it, the frame stays when something goes on in the project, with a dash in place of the usage, and its details reach it; with nothing going on, nothing shows', async () => {
    mainAnswering();
    const reached = render(
      <Fitted machines={machinesOf([local], { local: null })} running={<p>Neste projeto</p>} />,
    ).container;
    const empty = render(<Fitted machines={machinesOf([local], { local: null })} />).container;
    await act(() => Promise.resolve());
    const shown = buttonsOf(reached);
    fireEvent.click(within(reached).getByRole('button', { name: 'Machine usage' }));
    expect(empty.innerHTML).toBe('');
    expect(shown).toStrictEqual(['Machine usage|CPU–RAM–']);
    expect(within(reached).getByText('Neste projeto').tagName).toBe('P');
    expect(within(reached).getByText('No usage reading now.').tagName).toBe('P');
  });
});
