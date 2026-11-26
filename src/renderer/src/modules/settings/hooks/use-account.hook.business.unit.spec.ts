import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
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
  window.imago = bridgeOf(imagoContracts, (channel, input) => {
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

/** O estado da conta, sem as ações. */
function stateOf(account: Account) {
  return { status: account.status, busy: account.busy, notice: account.notice };
}

const signedOut = { id: 'work', signedIn: false, detail: 'Faça login no Claude Code.' };
const signedIn = { id: 'work', signedIn: true, detail: 'Logado como ana@exemplo.com.' };
const broken = fail({ code: 'runtime-unknown', message: 'O CLI não respondeu.' });

describe('useAccount', () => {
  test('[STACCK-BUS-U01] starts unchecked and idle, then has the status of the account', async () => {
    const calls = mainAnswering({ 'connections:status': ok(signedOut) });
    const { result } = renderHook(() => useAccount('work'));
    expect(stateOf(result.current)).toStrictEqual({
      status: undefined,
      busy: false,
      notice: undefined,
    });
    await waitFor(() =>
      expect(stateOf(result.current)).toStrictEqual({
        status: signedOut,
        busy: false,
        notice: undefined,
      }),
    );
    expect(calls).toStrictEqual([{ channel: 'connections:status', input: { id: 'work' } }]);
  });

  test('[STACCK-BUS-U02] a failed status check becomes the notice, still unchecked', async () => {
    mainAnswering({ 'connections:status': broken });
    const { result } = renderHook(() => useAccount('work'));
    await waitFor(() =>
      expect(stateOf(result.current)).toStrictEqual({
        status: undefined,
        busy: false,
        notice: 'O CLI não respondeu.',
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

  test('[STACCK-BUS-U04] login is busy and clears the notice, then shows its detail and checks the status again', async () => {
    const login = held();
    const answers: Record<string, unknown> = {
      'connections:status': broken,
      'connections:login': login.answer,
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useAccount('work'));
    await waitFor(() => expect(result.current.notice).toBe('O CLI não respondeu.'));
    act(() => result.current.login());
    expect(stateOf(result.current)).toStrictEqual({
      status: undefined,
      busy: true,
      notice: undefined,
    });
    answers['connections:status'] = ok(signedIn);
    login.release(ok({ id: 'work', detail: 'Login concluído.' }));
    await waitFor(() =>
      expect(stateOf(result.current)).toStrictEqual({
        status: signedIn,
        busy: false,
        notice: 'Login concluído.',
      }),
    );
    expect(calls).toStrictEqual([
      { channel: 'connections:status', input: { id: 'work' } },
      { channel: 'connections:login', input: { id: 'work' } },
      { channel: 'connections:status', input: { id: 'work' } },
    ]);
  });

  test('[STACCK-BUS-U05] a failed login shows its message and checks the status again', async () => {
    const calls = mainAnswering({
      'connections:status': ok(signedOut),
      'connections:login': fail({ code: 'login-failed', message: 'Login cancelado.' }),
    });
    const { result } = renderHook(() => useAccount('work'));
    await waitFor(() => expect(result.current.status).toStrictEqual(signedOut));
    act(() => result.current.login());
    await waitFor(() => expect(calls).toHaveLength(3));
    await waitFor(() =>
      expect(stateOf(result.current)).toStrictEqual({
        status: signedOut,
        busy: false,
        notice: 'Login cancelado.',
      }),
    );
  });

  test('[STACCK-BUS-U06] test is busy, then shows the reply and checks the status again', async () => {
    const reply = held();
    const answers: Record<string, unknown> = {
      'connections:status': ok(signedOut),
      'connections:test': reply.answer,
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useAccount('work'));
    await waitFor(() => expect(result.current.status).toStrictEqual(signedOut));
    act(() => result.current.test());
    expect(stateOf(result.current)).toStrictEqual({
      status: signedOut,
      busy: true,
      notice: undefined,
    });
    answers['connections:status'] = ok(signedIn);
    reply.release(ok({ id: 'work', reply: 'oi' }));
    await waitFor(() =>
      expect(stateOf(result.current)).toStrictEqual({
        status: signedIn,
        busy: false,
        notice: 'Resposta: oi',
      }),
    );
    expect(calls).toStrictEqual([
      { channel: 'connections:status', input: { id: 'work' } },
      { channel: 'connections:test', input: { id: 'work' } },
      { channel: 'connections:status', input: { id: 'work' } },
    ]);
  });

  test('[STACCK-BUS-U07] a failed test shows its message, and a failed re-check still ends the work', async () => {
    const answers: Record<string, unknown> = {
      'connections:status': ok(signedIn),
      'connections:test': fail({ code: 'test-failed', message: 'Sem créditos.' }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useAccount('work'));
    await waitFor(() => expect(result.current.status).toStrictEqual(signedIn));
    answers['connections:status'] = broken;
    act(() => result.current.test());
    await waitFor(() => expect(calls).toHaveLength(3));
    await waitFor(() =>
      expect(stateOf(result.current)).toStrictEqual({
        status: signedIn,
        busy: false,
        notice: 'O CLI não respondeu.',
      }),
    );
  });

  test('[STACCK-BUS-U08] a failed test shows its message when the re-check works', async () => {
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
        busy: false,
        notice: 'Sem créditos.',
      }),
    );
  });
});
