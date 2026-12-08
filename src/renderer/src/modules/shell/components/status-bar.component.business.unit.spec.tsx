import { act, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { StatusBarComponent } from './status-bar.component';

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
      <StatusBarComponent>
        <button type="button">Tests</button>
      </StatusBarComponent>,
    );
    const machine = await within(container).findByRole('button', { name: 'Machine usage' });
    expect(machine.textContent).toBe('CPU40%RAM2.0/8.0 GB');
    const bar = container.firstElementChild;
    expect(bar?.className).toBe('flex shrink-0 items-center bg-chrome h-7 flex-row gap-1 px-2');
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
    const { container } = render(<StatusBarComponent />);
    await act(() => Promise.resolve());
    expect(
      Array.from(container.firstElementChild?.children ?? [], (part) => part.nodeName),
    ).toStrictEqual(['DIV', 'DIV']);
  });
});
