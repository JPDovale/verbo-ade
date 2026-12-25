import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { connectionsEvents } from '../../../../../shared/contracts/connections.contract';
import { hostEvents } from '../../../../../shared/contracts/host.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useHarnesses } from './use-harnesses.hook';

/** A ponte de verdade, com o servidor respondendo os harnesses e anotando cada canal. */
function mainAnswering(answer: unknown): string[] {
  const channels: string[] = [];
  window.verbo = bridgeOf(verboContracts, (channel) => {
    channels.push(channel);
    return Promise.resolve(answer);
  });
  return channels;
}

describe('useHarnesses', () => {
  test('[STUHRN-BUS-U01] none while they come; then the harnesses of the server, in its order', async () => {
    const channels = mainAnswering(ok({ harnesses: ScriptedMock.harnesses }));
    const { result } = renderHook(() => useHarnesses());
    expect(result.current).toStrictEqual([]);
    await waitFor(() => expect(result.current).toStrictEqual(ScriptedMock.harnesses));
    expect(channels).toStrictEqual(['connections:harnesses']);
  });

  test('[STUHRN-BUS-U02] a server that cannot answer leaves none', async () => {
    const channels = mainAnswering(fail({ code: 'offline', message: 'Sem servidor.' }));
    const { result } = renderHook(() => useHarnesses());
    await waitFor(() => expect(channels).toStrictEqual(['connections:harnesses']));
    expect(result.current).toStrictEqual([]);
  });

  test('[STUHRN-BUS-U03] whoever shows them at the same time shares one read, and gets the same list on every render', async () => {
    const channels = mainAnswering(ok({ harnesses: ScriptedMock.harnesses }));
    const { result, rerender } = renderHook(() => [useHarnesses(), useHarnesses()]);
    await waitFor(() =>
      expect(result.current).toStrictEqual([ScriptedMock.harnesses, ScriptedMock.harnesses]),
    );
    const shown = result.current[0];
    rerender();
    expect(result.current[0]).toBe(shown);
    expect(result.current[1]).toBe(shown);
    expect(channels).toStrictEqual(['connections:harnesses']);
  });

  test('[STUHRN-BUS-U04] a server that could not answer is asked again when the connection comes back, and then the harnesses arrive', async () => {
    const bus = new Bus();
    const channels: string[] = [];
    const answers = [
      fail({ code: 'offline', message: 'Sem servidor.' }),
      ok({ harnesses: ScriptedMock.harnesses }),
    ];
    window.verbo = bridgeOf(
      verboContracts,
      (channel) => {
        channels.push(channel);
        return Promise.resolve(answers[channels.length - 1]);
      },
      bus.subscribe,
    );
    const { result } = renderHook(() => useHarnesses());
    await waitFor(() => expect(channels).toStrictEqual(['connections:harnesses']));
    expect(result.current).toStrictEqual([]);
    act(() => bus.emit(hostEvents.restored.channel, {}));
    await waitFor(() => expect(result.current).toStrictEqual(ScriptedMock.harnesses));
    expect(channels).toStrictEqual(['connections:harnesses', 'connections:harnesses']);
  });

  test('[STUHRN-BUS-U05] the models a harness lists arrive with its notice, and an account that comes in reads them again', async () => {
    const bus = new Bus();
    const channels: string[] = [];
    const [claude, codex] = ScriptedMock.harnesses;
    const newer = { ...ScriptedMock.claude, models: [{ id: 'claude-opus-5-6', name: 'Opus 5.6' }] };
    const answers = [
      ok({ harnesses: ScriptedMock.harnesses }),
      ok({ harnesses: [newer, codex] }),
      ok({ harnesses: [claude, codex] }),
    ];
    window.verbo = bridgeOf(
      verboContracts,
      (channel) => {
        channels.push(channel);
        return Promise.resolve(answers[channels.length - 1]);
      },
      bus.subscribe,
    );
    const { result } = renderHook(() => useHarnesses());
    await waitFor(() => expect(result.current).toStrictEqual(ScriptedMock.harnesses));
    act(() => bus.emit(connectionsEvents.harnesses.channel, {}));
    await waitFor(() => expect(result.current).toStrictEqual([newer, codex]));
    act(() => bus.emit(connectionsEvents.changed.channel, {}));
    await waitFor(() => expect(result.current).toStrictEqual([claude, codex]));
    expect(channels).toStrictEqual([
      'connections:harnesses',
      'connections:harnesses',
      'connections:harnesses',
    ]);
  });
});
