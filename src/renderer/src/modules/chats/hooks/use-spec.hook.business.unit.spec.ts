import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { chatsEvents } from '../../../../../shared/contracts/chats.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useSpec, type SpecState } from './use-spec.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve(answers[channel]);
    },
    bus.subscribe,
  );
  return calls;
}

const SPEC = {
  root: 'polaris',
  path: '/home/ana/.verbo-ade/chats/polaris/spec.md',
  version: 1,
  text: '# Spec',
  versions: [{ version: 1, at: '2026-12-03T10:00:00.000Z', chat: 'deneb', agent: 'deneb' }],
};

describe('useSpec', () => {
  test('[USESPE-BUS-U01] reads the current spec of the execution of the chat', async () => {
    const calls = mainAnswering({ 'chats:spec': ok(SPEC) });
    const { result } = renderHook(() => useSpec('deneb'));
    expect(result.current).toStrictEqual({ status: 'loading' });
    await waitFor(() => expect(result.current).toStrictEqual({ status: 'ready', spec: SPEC }));
    expect(calls).toStrictEqual([{ channel: 'chats:spec', input: { id: 'deneb' } }]);
  });

  test('[USESPE-BUS-U02] an execution without a spec has none', async () => {
    mainAnswering({ 'chats:spec': ok(null) });
    const { result } = renderHook(() => useSpec('deneb'));
    await waitFor(() => expect(result.current).toStrictEqual({ status: 'none' }));
  });

  test('[USESPE-BUS-U03] asks for the chosen version, and says why it did not come', async () => {
    const calls = mainAnswering({
      'chats:spec': fail({ code: 'not-found', message: 'Não há a versão 3.' }),
    });
    const { result } = renderHook(() => useSpec('deneb', 3));
    await waitFor(() =>
      expect(result.current).toStrictEqual({ status: 'failed', message: 'Não há a versão 3.' }),
    );
    expect(calls).toStrictEqual([{ channel: 'chats:spec', input: { id: 'deneb', version: 3 } }]);
  });

  test('[USESPE-BUS-U04] reads again when the specifier writes a version, to show the versions the agents write', async () => {
    const calls = mainAnswering({ 'chats:spec': ok(SPEC) });
    renderHook(() => useSpec('deneb'));
    await waitFor(() => expect(calls.length).toBe(1));
    act(() => bus.emit(chatsEvents.specified.channel, { id: 'polaris' }));
    await waitFor(() =>
      expect(calls).toStrictEqual([
        { channel: 'chats:spec', input: { id: 'deneb' } },
        { channel: 'chats:spec', input: { id: 'deneb' } },
      ]),
    );
  });

  test('[USESPE-BUS-U05] another version of the same chat keeps showing the one before until it comes; another chat starts reading', async () => {
    mainAnswering({ 'chats:spec': ok(SPEC) });
    const { result, rerender } = renderHook<SpecState, { chat: string; version?: number }>(
      (props) => useSpec(props.chat, props.version),
      { initialProps: { chat: 'deneb' } },
    );
    await waitFor(() => expect(result.current).toStrictEqual({ status: 'ready', spec: SPEC }));
    rerender({ chat: 'deneb', version: 1 });
    expect(result.current).toStrictEqual({ status: 'ready', spec: SPEC });
    rerender({ chat: 'outro' });
    expect(result.current).toStrictEqual({ status: 'loading' });
  });
});
