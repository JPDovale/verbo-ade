import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { updatesEvents } from '../../../../../shared/contracts/updates.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useUpdate } from './use-update.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

const IDLE = { status: 'idle', current: '1.0.0', version: null, progress: null, detail: null };
const READY = { ...IDLE, status: 'ready', version: '1.1.0' };

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): string[] {
  const calls: string[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel) => {
      calls.push(channel);
      return Promise.resolve(answers[channel]);
    },
    bus.subscribe,
  );
  return calls;
}

describe('useUpdate', () => {
  test('[SHUPDH-BUS-U01] with nothing new there is no version ready', async () => {
    const calls = mainAnswering({ 'updates:state': ok(IDLE) });
    const { result } = renderHook(() => useUpdate());
    await waitFor(() => expect(calls).toStrictEqual(['updates:state']));
    expect(result.current.ready).toBe(null);
  });

  test('[SHUPDH-BUS-U02] a downloaded version shows up, read on mount and again when the main process says the update changed', async () => {
    const answers: Record<string, unknown> = { 'updates:state': ok(IDLE) };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useUpdate());
    await waitFor(() => expect(calls).toStrictEqual(['updates:state']));
    answers['updates:state'] = ok(READY);
    act(() => bus.emit(updatesEvents.changed.channel, {}));
    await waitFor(() => expect(result.current.ready).toBe('1.1.0'));
    expect(calls).toStrictEqual(['updates:state', 'updates:state']);
  });

  test('[SHUPDH-BUS-U03] a version still downloading is not ready', async () => {
    const calls = mainAnswering({
      'updates:state': ok({ ...IDLE, status: 'downloading', version: '1.1.0', progress: 40 }),
    });
    const { result } = renderHook(() => useUpdate());
    await waitFor(() => expect(calls).toStrictEqual(['updates:state']));
    await act(() => Promise.resolve());
    expect(result.current.ready).toBe(null);
  });

  test('[SHUPDH-BUS-U04] a failed read keeps what there was', async () => {
    const answers: Record<string, unknown> = { 'updates:state': ok(READY) };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useUpdate());
    await waitFor(() => expect(result.current.ready).toBe('1.1.0'));
    answers['updates:state'] = fail({ code: 'io-failed', message: 'sem resposta' });
    act(() => bus.emit(updatesEvents.changed.channel, {}));
    await waitFor(() => expect(calls).toStrictEqual(['updates:state', 'updates:state']));
    await act(() => Promise.resolve());
    expect(result.current.ready).toBe('1.1.0');
  });

  test('[SHUPDH-BUS-U05] installing asks the main process to restart the app', async () => {
    const calls = mainAnswering({
      'updates:state': ok(READY),
      'updates:install': ok({ restarting: true }),
    });
    const { result } = renderHook(() => useUpdate());
    await waitFor(() => expect(result.current.ready).toBe('1.1.0'));
    act(() => result.current.install());
    await waitFor(() => expect(calls).toStrictEqual(['updates:state', 'updates:install']));
  });

  test('[SHUPDH-BUS-U06] when the bar goes away it stops asking', async () => {
    const calls = mainAnswering({ 'updates:state': ok(IDLE) });
    const { unmount } = renderHook(() => useUpdate());
    await waitFor(() => expect(calls).toStrictEqual(['updates:state']));
    unmount();
    bus.emit(updatesEvents.changed.channel, {});
    expect(calls).toStrictEqual(['updates:state']);
  });
});
