import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { commandsEvents } from '../../../../../shared/contracts/commands.contract';
import { machineEvents } from '../../../../../shared/contracts/machine.contract';
import { sandboxesEvents } from '../../../../../shared/contracts/sandboxes.contract';
import { testsEvents } from '../../../../../shared/contracts/tests.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useOccupancy } from './use-occupancy.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

/** A ponte de verdade, com o servidor respondendo, a cada pedido, o que está em `answers` agora. */
function mainAnswering(answers: Record<string, unknown>): string[] {
  const channels: string[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel) => {
      channels.push(channel);
      return Promise.resolve(answers[channel]);
    },
    bus.subscribe,
  );
  return channels;
}

/** Os limites e as ocupações de uma máquina com testes cheios e sem limite de comandos. */
function busy(): Record<string, unknown> {
  return {
    'machine:limits': ok({ tests: 2, sandboxes: 3, commands: null }),
    'tests:occupancy': ok({ running: 2, queued: 1 }),
    'sandboxes:occupancy': ok({ running: 1, queued: 0 }),
    'commands:occupancy': ok({ running: 4, queued: 2 }),
  };
}

describe('useOccupancy', () => {
  test('[USEOCC-BUS-U01] nothing before the limits arrive, even with the occupancies read', async () => {
    const channels = mainAnswering({
      'tests:occupancy': ok({ running: 2, queued: 1 }),
      'sandboxes:occupancy': ok({ running: 1, queued: 0 }),
      'commands:occupancy': ok({ running: 4, queued: 2 }),
    });
    const { result, unmount } = renderHook(() => useOccupancy());
    await waitFor(() =>
      expect(channels.toSorted()).toStrictEqual([
        'commands:occupancy',
        'machine:limits',
        'sandboxes:occupancy',
        'tests:occupancy',
      ]),
    );
    expect(result.current).toBe(null);
    unmount();
  });

  test('[USEOCC-BUS-U02] with the limits and the occupancies read, each limit comes with its occupancy, summing every project', async () => {
    mainAnswering(busy());
    const { result, unmount } = renderHook(() => useOccupancy());
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        tests: { limit: 2, occupancy: { running: 2, queued: 1 } },
        sandboxes: { limit: 3, occupancy: { running: 1, queued: 0 } },
        commands: { limit: null, occupancy: { running: 4, queued: 2 } },
      }),
    );
    unmount();
  });

  test('[USEOCC-BUS-U03] tests:changed, from any project, reads the occupancy of the tests again', async () => {
    const answers = busy();
    mainAnswering(answers);
    const { result, unmount } = renderHook(() => useOccupancy());
    await waitFor(() => expect(result.current?.tests.occupancy?.running).toBe(2));
    answers['tests:occupancy'] = ok({ running: 1, queued: 0 });
    act(() => bus.emit(testsEvents.changed.channel, { project: '/repos/blog', id: 't9' }));
    await waitFor(() =>
      expect(result.current?.tests).toStrictEqual({
        limit: 2,
        occupancy: { running: 1, queued: 0 },
      }),
    );
    unmount();
  });

  test('[USEOCC-BUS-U04] sandboxes:changed reads the occupancy of the sandboxes again', async () => {
    const answers = busy();
    mainAnswering(answers);
    const { result, unmount } = renderHook(() => useOccupancy());
    await waitFor(() => expect(result.current?.sandboxes.occupancy?.running).toBe(1));
    answers['sandboxes:occupancy'] = ok({ running: 3, queued: 2 });
    act(() => bus.emit(sandboxesEvents.changed.channel, { id: 'blog-s1' }));
    await waitFor(() =>
      expect(result.current?.sandboxes).toStrictEqual({
        limit: 3,
        occupancy: { running: 3, queued: 2 },
      }),
    );
    unmount();
  });

  test('[USEOCC-BUS-U05] commands:changed, from any project, reads the occupancy of the commands again', async () => {
    const answers = busy();
    mainAnswering(answers);
    const { result, unmount } = renderHook(() => useOccupancy());
    await waitFor(() => expect(result.current?.commands.occupancy?.running).toBe(4));
    answers['commands:occupancy'] = ok({ running: 0, queued: 0 });
    act(() => bus.emit(commandsEvents.changed.channel, { project: '/repos/site' }));
    await waitFor(() =>
      expect(result.current?.commands).toStrictEqual({
        limit: null,
        occupancy: { running: 0, queued: 0 },
      }),
    );
    unmount();
  });

  test('[USEOCC-BUS-U06] machine:changed reads the limits again', async () => {
    const answers = busy();
    mainAnswering(answers);
    const { result, unmount } = renderHook(() => useOccupancy());
    await waitFor(() => expect(result.current?.commands.limit).toBe(null));
    answers['machine:limits'] = ok({ tests: 4, sandboxes: null, commands: 8 });
    act(() => bus.emit(machineEvents.changed.channel, {}));
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        tests: { limit: 4, occupancy: { running: 2, queued: 1 } },
        sandboxes: { limit: null, occupancy: { running: 1, queued: 0 } },
        commands: { limit: 8, occupancy: { running: 4, queued: 2 } },
      }),
    );
    unmount();
  });

  test('[USEOCC-BUS-U07] an occupancy that could not be read stays without a count, beside its limit', async () => {
    const answers = busy();
    mainAnswering(answers);
    const { result, unmount } = renderHook(() => useOccupancy());
    await waitFor(() => expect(result.current?.sandboxes.occupancy?.running).toBe(1));
    answers['sandboxes:occupancy'] = fail({
      code: 'io-failed',
      message: 'sandboxes.yaml: sem permissão',
    });
    act(() => bus.emit(sandboxesEvents.changed.channel, { id: null }));
    await waitFor(() =>
      expect(result.current?.sandboxes).toStrictEqual({ limit: 3, occupancy: null }),
    );
    expect(result.current?.tests).toStrictEqual({
      limit: 2,
      occupancy: { running: 2, queued: 1 },
    });
    unmount();
  });
});
