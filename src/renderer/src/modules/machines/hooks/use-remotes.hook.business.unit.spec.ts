import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useRemotes } from './use-remotes.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, respondendo por canal quando a spec soltar (`release`) e anotando as chamadas. */
function mainAnswering(answers: Record<string, unknown>) {
  const calls: Call[] = [];
  const waiting: (() => void)[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel, input) =>
      new Promise((resolve) => {
        calls.push({ channel, input });
        waiting.push(() => resolve(answers[channel]));
      }),
  );
  return { calls, release: () => waiting.splice(0).forEach((answer) => answer()) };
}

describe('useRemotes', () => {
  test('[USEREM-BUS-U01] reconnecting asks the main process for that machine, marks it busy meanwhile and tells who lists the machines at the end', async () => {
    const main = mainAnswering({ 'remotes:reconnect': ok({ machine: 'fazenda' }) });
    const changed: string[] = [];
    const { result } = renderHook(() => useRemotes(() => changed.push('changed')));
    expect(result.current.busy).toBe(undefined);
    act(() => result.current.reconnect('fazenda'));
    expect(result.current.busy).toBe('fazenda');
    expect(changed).toStrictEqual([]);
    act(() => main.release());
    await waitFor(() => expect(result.current.busy).toBe(undefined));
    expect(result.current.error).toBe(undefined);
    expect(changed).toStrictEqual(['changed']);
    expect(main.calls).toStrictEqual([
      { channel: 'remotes:reconnect', input: { machine: 'fazenda' } },
    ]);
  });

  test('[USEREM-BUS-U02] removing takes the machine off the list by its id; a refusal leaves its message, which the next action clears', async () => {
    const answers: Record<string, unknown> = {
      'remotes:remove': fail({ code: 'not-found', message: 'Essa máquina não existe.' }),
    };
    const main = mainAnswering(answers);
    const { result } = renderHook(() => useRemotes(() => {}));
    act(() => result.current.remove('fazenda'));
    act(() => main.release());
    await waitFor(() => expect(result.current.error).toBe('Essa máquina não existe.'));
    answers['remotes:remove'] = ok({ id: 'fazenda' });
    act(() => result.current.remove('fazenda'));
    expect(result.current.error).toBe(undefined);
    act(() => main.release());
    await waitFor(() => expect(result.current.busy).toBe(undefined));
    expect(main.calls).toStrictEqual([
      { channel: 'remotes:remove', input: { id: 'fazenda' } },
      { channel: 'remotes:remove', input: { id: 'fazenda' } },
    ]);
  });

  test('[USEREM-BUS-U03] trying the sync again asks the main process to align that machine, marks it busy meanwhile and reads the machines at the end', async () => {
    const main = mainAnswering({ 'remotes:align': ok({ machine: 'fazenda' }) });
    const changed: string[] = [];
    const { result } = renderHook(() => useRemotes(() => changed.push('changed')));
    act(() => result.current.align('fazenda'));
    expect(result.current.busy).toBe('fazenda');
    act(() => main.release());
    await waitFor(() => expect(result.current.busy).toBe(undefined));
    expect([result.current.error, changed]).toStrictEqual([undefined, ['changed']]);
    expect(main.calls).toStrictEqual([{ channel: 'remotes:align', input: { machine: 'fazenda' } }]);
  });
});
