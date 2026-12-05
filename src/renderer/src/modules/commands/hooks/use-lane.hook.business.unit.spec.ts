import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useLane } from './use-lane.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const shop = '/home/ana/loja';
const command = { id: 'a', command: 'pnpm test', cwd: shop, since: '2026-12-05T10:00:00.000Z' };
const lane = { running: [command], waiting: [{ ...command, id: 'b' }] };

describe('useLane', () => {
  test('[CMUSLN-BUS-U01] asks the queue of the project and gives what runs and what waits', async () => {
    const calls = mainAnswering({ 'commands:state': ok(lane) });
    const { result, unmount } = renderHook(() => useLane(shop, 60_000));
    expect(result.current).toBe(undefined);
    await waitFor(() => expect(result.current).toStrictEqual(lane));
    unmount();
    expect(calls).toStrictEqual([{ channel: 'commands:state', input: { project: shop } }]);
  });

  test('[CMUSLN-BUS-U02] is read again on its own, and a queue that does not come is undefined', async () => {
    const answers: Record<string, unknown> = { 'commands:state': ok(lane) };
    mainAnswering(answers);
    const { result, unmount } = renderHook(() => useLane(shop, 5));
    await waitFor(() => expect(result.current).toStrictEqual(lane));
    answers['commands:state'] = fail({ code: 'io-failed', message: 'sem fila' });
    await waitFor(() => expect(result.current).toBe(undefined));
    unmount();
  });
});
