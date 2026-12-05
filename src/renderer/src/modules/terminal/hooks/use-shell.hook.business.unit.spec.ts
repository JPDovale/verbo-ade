import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { terminalsEvents } from '../../../../../shared/contracts/terminals.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useShell } from './use-shell.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

/** Uma tela que só anota. */
function screenOf(written: string[]) {
  return { write: (data: string) => written.push(data), reset: () => written.push('reset') };
}

describe('useShell', () => {
  test('[HSHEL-BUS-U01] reads the session from the start and, at each notice that it wrote, from where the screen stopped until the shell exits; sends input and size', async () => {
    document.documentElement.lang = 'en';
    const calls: unknown[] = [];
    const chunks = [
      ok({ data: '$ ', next: 2, exited: false, code: null }),
      ok({ data: 'tchau', next: 7, exited: true, code: 0 }),
    ];
    const answers: Record<string, () => unknown> = {
      'terminals:read': () => chunks.shift(),
      'terminals:write': () => ok({ id: 'term-t1' }),
      'terminals:resize': () => ok({ id: 'term-t1' }),
    };
    window.verbo = bridgeOf(
      verboContracts,
      (channel, input) => {
        calls.push([channel, input]);
        return Promise.resolve(answers[channel]?.());
      },
      bus.subscribe,
    );
    const written: string[] = [];
    const { result } = renderHook(() => useShell('term-t1'));
    const off = result.current.connect(screenOf(written));
    await waitFor(() => expect(written).toStrictEqual(['$ ']));
    act(() => bus.emit(terminalsEvents.wrote.channel, { id: 'term-outro' }));
    act(() => bus.emit(terminalsEvents.wrote.channel, { id: 'term-t1' }));
    await waitFor(() =>
      expect(written).toStrictEqual(['$ ', 'tchau', '\r\n[the shell exited with 0]\r\n']),
    );
    off();
    act(() => {
      result.current.write('ls');
      result.current.resize(100, 30);
    });
    expect(calls).toStrictEqual([
      ['terminals:read', { id: 'term-t1', from: 0 }],
      ['terminals:read', { id: 'term-t1', from: 2 }],
      ['terminals:write', { id: 'term-t1', data: 'ls' }],
      ['terminals:resize', { id: 'term-t1', cols: 100, rows: 30 }],
    ]);
  });

  test('[HSHEL-BUS-U02] a session that is gone shows why', async () => {
    window.verbo = bridgeOf(
      verboContracts,
      () => Promise.resolve(fail({ code: 'not-found', message: 'Esse terminal não existe mais.' })),
      bus.subscribe,
    );
    const written: string[] = [];
    const { result } = renderHook(() => useShell('term-x'));
    result.current.connect(screenOf(written));
    await waitFor(() => expect(written).toStrictEqual(['Esse terminal não existe mais.']));
  });

  test('[HSHEL-BUS-U03] a shell that exits cleanly asks to be closed instead of saying so', async () => {
    window.verbo = bridgeOf(
      verboContracts,
      () => Promise.resolve(ok({ data: 'logout', next: 6, exited: true, code: 0 })),
      bus.subscribe,
    );
    const written: string[] = [];
    const done: string[] = [];
    const { result } = renderHook(() => useShell('term-t1', () => done.push('done')));
    result.current.connect(screenOf(written));
    await waitFor(() => expect(done).toStrictEqual(['done']));
    expect(written).toStrictEqual(['logout']);
  });
});
