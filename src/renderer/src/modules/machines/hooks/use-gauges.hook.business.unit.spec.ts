import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { MachineUsage } from '../../../../../shared/schemas/machine.schema';
import type { Reading } from './use-fleet.hook';
import { useGauges } from './use-gauges.hook';

const GB = 1024 ** 3;
const calm: MachineUsage = { cpu: 12, cores: 8, memory: { used: 10 * GB, total: 32 * GB } };

/** Medidores de mentira: guardam a leitura que a spec põe e avisam quem assina. */
function meter() {
  const listeners = new Set<() => void>();
  const held: { readings: ReadonlyMap<string, Reading> } = { readings: new Map() };
  return {
    listeners,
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

describe('useGauges', () => {
  test('[USEGAU-BUS-U01] gives the usage of each machine as the gauges read it, and follows every new reading', () => {
    const gauges = meter();
    const { result } = renderHook(() => useGauges(gauges));
    expect([...result.current]).toStrictEqual([]);
    act(() =>
      gauges.put(
        new Map([
          ['local', { usage: calm }],
          ['fazenda', { usage: null }],
        ]),
      ),
    );
    expect([...result.current]).toStrictEqual([
      ['local', { usage: calm }],
      ['fazenda', { usage: null }],
    ]);
  });

  test('[USEGAU-BUS-U02] leaving the screen stops listening to the gauges', () => {
    const gauges = meter();
    const { unmount } = renderHook(() => useGauges(gauges));
    expect(gauges.listeners.size).toBe(1);
    unmount();
    expect(gauges.listeners.size).toBe(0);
  });

  test('[USEGAU-BUS-U03] the limits and the accounts of a machine come with its usage, when read', () => {
    const gauges = meter();
    const jobs = {
      tests: { limit: 2, occupancy: { running: 1, queued: 0 } },
      sandboxes: { limit: null, occupancy: null },
    };
    const accounts = [
      { kind: 'code-host', id: 'github-t1', host: 'github', login: 'ana' },
    ] as const;
    const { result } = renderHook(() => useGauges(gauges));
    act(() => gauges.put(new Map([['fazenda', { usage: calm, jobs, accounts }]])));
    expect(result.current.get('fazenda')).toStrictEqual({ usage: calm, jobs, accounts });
  });
});
