import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { MachineUsage } from '../../../../../shared/schemas/machine.schema';
import { useGauges } from './use-gauges.hook';

const GB = 1024 ** 3;
const calm: MachineUsage = { cpu: 12, cores: 8, memory: { used: 10 * GB, total: 32 * GB } };

/** Medidores de mentira: guardam a leitura que a spec põe e avisam quem assina. */
function meter() {
  const listeners = new Set<() => void>();
  const held: { usage: ReadonlyMap<string, MachineUsage | null> } = { usage: new Map() };
  return {
    listeners,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    read: () => held.usage,
    put: (usage: ReadonlyMap<string, MachineUsage | null>) => {
      held.usage = usage;
      listeners.forEach((listener) => listener());
    },
  };
}

describe('useGauges', () => {
  test('[USEGAU-BUS-U01] gives the usage of each machine as the gauges read it, and follows every new reading', () => {
    const gauges = meter();
    const { result } = renderHook(() => useGauges(gauges));
    expect([...result.current]).toStrictEqual([]);
    act(() =>
      gauges.put(
        new Map([
          ['local', calm],
          ['fazenda', null],
        ]),
      ),
    );
    expect([...result.current]).toStrictEqual([
      ['local', calm],
      ['fazenda', null],
    ]);
  });

  test('[USEGAU-BUS-U02] leaving the screen stops listening to the gauges', () => {
    const gauges = meter();
    const { unmount } = renderHook(() => useGauges(gauges));
    expect(gauges.listeners.size).toBe(1);
    unmount();
    expect(gauges.listeners.size).toBe(0);
  });
});
