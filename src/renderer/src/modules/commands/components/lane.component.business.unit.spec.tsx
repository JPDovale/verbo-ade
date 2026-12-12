import { act, fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { commandsEvents } from '../../../../../shared/contracts/commands.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { ok } from '../../../../../shared/kernel/result';
import { LaneComponent } from './lane.component';

/** A ponte de verdade, com a fila respondendo o que se der. */
function mainAnswering(answers: Record<string, unknown>): void {
  window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(answers[channel]));
}

const shop = '/home/ana/loja';
const command = { id: 'a', command: 'pnpm test', cwd: shop, since: '2026-12-05T10:00:00.000Z' };
/** O que pressionar a linha abriu. */
const pressed: string[] = [];
const press = (): void => {
  pressed.push('commands');
};

describe('LaneComponent', () => {
  test('[CMLANC-BUS-U01] with commands in the queue, an item says how many run and wait; focusing it shows them, pressing it opens the queue', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering({
      'commands:state': ok({
        running: [command],
        waiting: [{ ...command, id: 'b', command: 'vitest' }],
      }),
    });
    pressed.splice(0);
    const { container, unmount } = render(<LaneComponent onOpen={press} project={shop} />);
    const line = await within(container).findByRole('button', {
      name: 'Fila de comandos 1 rodando, 1 esperando',
    });
    expect(line.textContent).toBe('Fila de comandos991991');
    fireEvent.focus(line);
    expect((await within(container).findByRole('tooltip')).textContent).toBe(
      `pnpm test${shop}vitest${shop}`,
    );
    fireEvent.click(line);
    expect(pressed).toStrictEqual(['commands']);
    unmount();
    document.documentElement.lang = 'en';
  });

  test('[CMLANC-BUS-U02] an empty queue shows only its item with a zero, and no sign that something runs; pressing it opens the queue', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({ 'commands:state': ok({ running: [], waiting: [] }) });
    pressed.splice(0);
    const { container, unmount } = render(<LaneComponent onOpen={press} project={shop} />);
    const line = await within(container).findByRole('button', { name: 'Command queue' });
    expect(line.textContent).toBe('Command queue990');
    expect(within(container).queryByRole('status')).toBe(null);
    fireEvent.click(line);
    expect(pressed).toStrictEqual(['commands']);
    unmount();
  });

  test('[CMLANC-BUS-U03] when the server says the queue moved and a waiting command now waits only for the machine, the card shows the mark of the machine', async () => {
    document.documentElement.lang = 'en';
    const bus = new Bus();
    const waiting = { ...command, id: 'b', command: 'vitest' };
    const answers: Record<string, unknown> = {
      'commands:state': ok({ running: [command], waiting: [waiting] }),
    };
    window.verbo = bridgeOf(
      verboContracts,
      (channel) => Promise.resolve(answers[channel]),
      bus.subscribe,
    );
    const { container, unmount } = render(<LaneComponent onOpen={press} project={shop} />);
    fireEvent.focus(
      await within(container).findByRole('button', {
        name: 'Command queue 1 running, 1 waiting',
      }),
    );
    const card = await within(container).findByRole('tooltip');
    expect(card.textContent).toBe(`pnpm test${shop}vitest${shop}`);
    answers['commands:state'] = ok({
      running: [command],
      waiting: [{ ...waiting, waitsFor: 'machine' }],
    });
    act(() => bus.emit(commandsEvents.changed.channel, { project: shop }));
    await waitFor(() =>
      expect(within(container).getByRole('tooltip').textContent).toBe(
        `pnpm test${shop}vitest${shop}machine`,
      ),
    );
    unmount();
  });

  test('[CMLANC-BUS-U04] a long command shows whole on hover, in a wide card that does not scroll sideways', async () => {
    document.documentElement.lang = 'en';
    const long = {
      ...command,
      command:
        'pnpm exec vitest run src/renderer/src/modules/commands/components/lane.component.business.unit.spec.tsx',
    };
    mainAnswering({ 'commands:state': ok({ running: [long], waiting: [] }) });
    const { container, unmount } = render(<LaneComponent onOpen={press} project={shop} />);
    fireEvent.focus(
      await within(container).findByRole('button', { name: /^Command queue 1 running/ }),
    );
    const card = await within(container).findByRole('tooltip');
    expect(within(card).getByText(long.command).getAttribute('title')).toBe(long.command);
    expect(card.getAttribute('class')).toBe(
      'anchored flex flex-col rounded-xl border border-line bg-canvas text-left text-xs text-text w-80 gap-3 overflow-x-hidden p-3',
    );
    unmount();
  });

  test('[CMLANC-BUS-U05] how many wait keeps the width of two digits, 9 or 12: what comes after does not move', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'commands:state': ok({
        running: [command],
        waiting: Array.from({ length: 9 }, (_, index) => ({ ...command, id: `w${String(index)}` })),
      }),
    });
    const few = render(<LaneComponent onOpen={press} project={shop} />);
    const nine = await within(few.container).findByText('9');
    expect(nine.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99</span>9</span>',
    );
    mainAnswering({
      'commands:state': ok({
        running: [command],
        waiting: Array.from({ length: 12 }, (_, index) => ({
          ...command,
          id: `w${String(index)}`,
        })),
      }),
    });
    const many = render(<LaneComponent onOpen={press} project="/home/ana/outra" />);
    const twelve = await within(many.container).findByText('12');
    expect(twelve.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99</span>12</span>',
    );
    many.unmount();
    few.unmount();
  });
});
