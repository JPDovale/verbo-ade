import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { remotesEvents } from '../../../../../shared/contracts/remotes.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useMarks } from './use-marks.hook';

afterEach(cleanup);

/** Os avisos que a ponte reparte. */
const bus = new Bus();

/** A ponte de verdade: o processo principal responde as marcas dadas (mudáveis), e anota cada leitura. */
function mainAnswering(said: { marks: unknown }): string[] {
  const calls: string[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel) => {
      calls.push(channel);
      return Promise.resolve(said.marks);
    },
    bus.subscribe,
  );
  return calls;
}

/** A fazenda com a loja pedindo uma aprovação e a Pessoal com um chat terminado sem ser visto. */
const FARM = {
  machine: 'fazenda',
  status: 'approval',
  contexts: [
    { key: '', status: 'unread' },
    { key: '/srv/loja', status: 'approval' },
  ],
} as const;

describe('useMarks', () => {
  test('[USEMAR-BUS-U01] reads the marks of every machine from the main process: the one of each machine and of each context, and none of what is not marked', async () => {
    const calls = mainAnswering({ marks: ok({ machines: [FARM] }) });
    const { result } = renderHook(() => useMarks());
    expect(result.current.machine('fazenda')).toBe(undefined);
    await waitFor(() => expect(result.current.machine('fazenda')).toBe('approval'));
    expect(result.current.context('fazenda', '/srv/loja')).toBe('approval');
    expect(result.current.context('fazenda', '')).toBe('unread');
    expect(result.current.context('fazenda', '/srv/blog')).toBe(undefined);
    expect(result.current.machine('local')).toBe(undefined);
    expect(result.current.context('local', '')).toBe(undefined);
    expect(calls).toStrictEqual(['remotes:marks']);
  });

  test('[USEMAR-BUS-U02] reads again on remotes:marked and on remotes:changed', async () => {
    const said: { marks: unknown } = { marks: ok({ machines: [FARM] }) };
    const calls = mainAnswering(said);
    const { result } = renderHook(() => useMarks());
    await waitFor(() => expect(result.current.machine('fazenda')).toBe('approval'));
    said.marks = ok({
      machines: [
        { machine: 'fazenda', status: 'unread', contexts: [{ key: '', status: 'unread' }] },
      ],
    });
    act(() => bus.emit(remotesEvents.marked.channel, {}));
    await waitFor(() => expect(result.current.machine('fazenda')).toBe('unread'));
    expect(result.current.context('fazenda', '/srv/loja')).toBe(undefined);
    said.marks = ok({ machines: [] });
    act(() => bus.emit(remotesEvents.changed.channel, {}));
    await waitFor(() => expect(result.current.machine('fazenda')).toBe(undefined));
    expect(result.current.context('fazenda', '')).toBe(undefined);
    expect(calls).toStrictEqual(['remotes:marks', 'remotes:marks', 'remotes:marks']);
  });

  test('[USEMAR-BUS-U03] a reading that fails leaves no mark, not even the ones read before', async () => {
    const said: { marks: unknown } = { marks: ok({ machines: [FARM] }) };
    const calls = mainAnswering(said);
    const { result } = renderHook(() => useMarks());
    await waitFor(() => expect(result.current.machine('fazenda')).toBe('approval'));
    said.marks = fail({ code: 'io-failed', message: 'Sem frota.' });
    act(() => bus.emit(remotesEvents.marked.channel, {}));
    await waitFor(() => expect(result.current.machine('fazenda')).toBe(undefined));
    expect(result.current.context('fazenda', '/srv/loja')).toBe(undefined);
    expect(calls).toStrictEqual(['remotes:marks', 'remotes:marks']);
  });
});
