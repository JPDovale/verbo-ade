import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useAccount, type Account } from './use-account.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

/** Uma resposta que só chega quando o caso manda (`release`). */
function held() {
  const gate: { release: (answer: unknown) => void } = { release: () => {} };
  const answer = new Promise((resolve) => {
    gate.release = resolve;
  });
  return { answer, release: (value: unknown) => gate.release(value) };
}

/** O estado da conta, sem a ação. */
function stateOf(account: Account) {
  return { status: account.status, testing: account.testing, tested: account.tested };
}

const signedOut = { id: 'work', signedIn: false, detail: 'Faça login no Claude Code.' };
const signedIn = { id: 'work', signedIn: true, detail: 'Logado como ana@exemplo.com.' };

describe('useAccount', () => {
  test('[STACCK-BUS-U01] starts unchecked and untested, then has the status of the account', async () => {
    const calls = mainAnswering({ 'connections:status': ok(signedOut) });
    const { result } = renderHook(() => useAccount('work'));
    expect(stateOf(result.current)).toStrictEqual({
      status: undefined,
      testing: false,
      tested: undefined,
    });
    await waitFor(() =>
      expect(stateOf(result.current)).toStrictEqual({
        status: signedOut,
        testing: false,
        tested: undefined,
      }),
    );
    expect(calls).toStrictEqual([{ channel: 'connections:status', input: { id: 'work' } }]);
  });

  test('[STACCK-BUS-U02] a failed status check counts as signed out, with the error as the detail', async () => {
    mainAnswering({
      'connections:status': fail({ code: 'runtime-unknown', message: 'O CLI não respondeu.' }),
    });
    const { result } = renderHook(() => useAccount('work'));
    await waitFor(() =>
      expect(stateOf(result.current)).toStrictEqual({
        status: { signedIn: false, detail: 'O CLI não respondeu.' },
        testing: false,
        tested: undefined,
      }),
    );
  });

  test('[STACCK-BUS-U03] a new id checks the status of the other account', async () => {
    const calls = mainAnswering({ 'connections:status': ok(signedOut) });
    const { rerender } = renderHook(({ id }) => useAccount(id), { initialProps: { id: 'work' } });
    await waitFor(() => expect(calls).toHaveLength(1));
    rerender({ id: 'personal' });
    await waitFor(() =>
      expect(calls).toStrictEqual([
        { channel: 'connections:status', input: { id: 'work' } },
        { channel: 'connections:status', input: { id: 'personal' } },
      ]),
    );
  });

  test('[STACCK-BUS-U04] test is testing and forgets the last result, then the test went ok', async () => {
    const reply = held();
    const answers: Record<string, unknown> = {
      'connections:status': ok(signedIn),
      'connections:test': fail({ code: 'test-failed', message: 'Sem créditos.' }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useAccount('work'));
    await waitFor(() => expect(result.current.status).toStrictEqual(signedIn));
    act(() => result.current.test());
    await waitFor(() =>
      expect(result.current.tested).toStrictEqual({ ok: false, message: 'Sem créditos.' }),
    );
    answers['connections:test'] = reply.answer;
    act(() => result.current.test());
    expect(stateOf(result.current)).toStrictEqual({
      status: signedIn,
      testing: true,
      tested: undefined,
    });
    reply.release(ok({ id: 'work', reply: 'oi' }));
    await waitFor(() =>
      expect(stateOf(result.current)).toStrictEqual({
        status: signedIn,
        testing: false,
        tested: { ok: true },
      }),
    );
    expect(calls).toStrictEqual([
      { channel: 'connections:status', input: { id: 'work' } },
      { channel: 'connections:test', input: { id: 'work' } },
      { channel: 'connections:test', input: { id: 'work' } },
    ]);
  });

  test('[STACCK-BUS-U05] a failed test keeps its message, and the status as it was', async () => {
    mainAnswering({
      'connections:status': ok(signedIn),
      'connections:test': fail({ code: 'test-failed', message: 'Sem créditos.' }),
    });
    const { result } = renderHook(() => useAccount('work'));
    await waitFor(() => expect(result.current.status).toStrictEqual(signedIn));
    act(() => result.current.test());
    await waitFor(() =>
      expect(stateOf(result.current)).toStrictEqual({
        status: signedIn,
        testing: false,
        tested: { ok: false, message: 'Sem créditos.' },
      }),
    );
  });
});
