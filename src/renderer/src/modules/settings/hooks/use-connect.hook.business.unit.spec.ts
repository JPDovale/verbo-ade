import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { useConnect } from './use-connect.hook';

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

/** O navegador do sistema: anota cada página aberta (e onde). */
function browserOpening(): string[][] {
  const opened: string[][] = [];
  window.open = (url?: string | URL, target?: string) => {
    opened.push([String(url), String(target)]);
    return null;
  };
  return opened;
}

/** Uma resposta que só chega quando o caso manda (`release`). */
function held() {
  const gate: { release: (answer: unknown) => void } = { release: () => {} };
  const answer = new Promise((resolve) => {
    gate.release = resolve;
  });
  return { answer, release: (value: unknown) => gate.release(value) };
}

/** O hook com as contas dadas, anotando cada aviso de que a lista mudou. */
function connecting(connections: readonly Connection[]) {
  const changes: string[] = [];
  const hook = renderHook(() => useConnect(connections, () => changes.push('change')));
  return { result: hook.result, changes };
}

const created = {
  id: 'assinatura',
  provider: 'claude-code',
  label: 'Subscription',
  auth: 'subscription',
} as const;
const page = { id: 'assinatura', url: 'https://claude.ai/login', needsCode: true } as const;
const browser = { step: 'browser', provider: 'claude-code', ...page } as const;
const add = {
  channel: 'connections:add',
  input: { provider: 'claude-code', auth: 'subscription', label: 'Subscription' },
} as const;
const login = { channel: 'connections:login', input: { id: 'assinatura' } } as const;
const finish = { channel: 'connections:finish', input: { id: 'assinatura' } } as const;
const remove = { channel: 'connections:remove', input: { id: 'assinatura' } } as const;
const cancel = { channel: 'connections:cancel', input: { id: 'assinatura' } } as const;

describe('useConnect', () => {
  test('[STCNTK-BUS-U01] starts closed', () => {
    const calls = mainAnswering({});
    const { result, changes } = connecting([]);
    expect(result.current.state).toStrictEqual({ step: 'closed' });
    expect(calls).toStrictEqual([]);
    expect(changes).toStrictEqual([]);
  });

  test('[STCNTK-BUS-U02] open creates the "Subscription" account, opens the login in the browser and closes once signed in', async () => {
    const done = held();
    const calls = mainAnswering({
      'connections:add': ok(created),
      'connections:login': ok(page),
      'connections:finish': done.answer,
    });
    const opened = browserOpening();
    const { result, changes } = connecting([]);
    act(() => result.current.open('claude-code'));
    expect(result.current.state).toStrictEqual({ step: 'starting', provider: 'claude-code' });
    await waitFor(() => expect(result.current.state).toStrictEqual(browser));
    expect(opened).toStrictEqual([['https://claude.ai/login', '_blank']]);
    expect(changes).toStrictEqual(['change']);
    done.release(ok({ id: 'assinatura', signedIn: true, detail: 'Logado.' }));
    await waitFor(() => expect(result.current.state).toStrictEqual({ step: 'closed' }));
    expect(changes).toStrictEqual(['change', 'change']);
    expect(calls).toStrictEqual([add, login, finish]);
  });

  test('[STCNTK-BUS-U03] labels the new account with the first free "Subscription N" of the provider', () => {
    const calls = mainAnswering({ 'connections:add': new Promise(() => {}) });
    const { result } = connecting([
      { ...created, id: 'a1' },
      { ...created, id: 'a2', label: 'Subscription 2' },
      { ...created, id: 'a3', provider: 'codex', label: 'Subscription 3' },
    ]);
    act(() => result.current.open('claude-code'));
    expect(calls).toStrictEqual([{ ...add, input: { ...add.input, label: 'Subscription 3' } }]);
  });

  test('[STCNTK-BUS-U04] reuses a label that is free, even before the taken ones', () => {
    const calls = mainAnswering({ 'connections:add': new Promise(() => {}) });
    const { result } = connecting([{ ...created, id: 'a2', label: 'Subscription 2' }]);
    act(() => result.current.open('claude-code'));
    expect(calls).toStrictEqual([add]);
  });

  test('[STCNTK-BUS-U05] a refused account fails with its message, without login', async () => {
    const calls = mainAnswering({
      'connections:add': fail({ code: 'connection-invalid', message: 'Rótulo repetido.' }),
    });
    const { result, changes } = connecting([]);
    act(() => result.current.open('codex'));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        step: 'failed',
        provider: 'codex',
        message: 'Rótulo repetido.',
      }),
    );
    expect(changes).toStrictEqual([]);
    expect(calls).toStrictEqual([
      { channel: 'connections:add', input: { ...add.input, provider: 'codex' } },
    ]);
  });

  test('[STCNTK-BUS-U06] a login that does not start removes the new account and fails with its message', async () => {
    const calls = mainAnswering({
      'connections:add': ok(created),
      'connections:login': fail({ code: 'login-failed', message: 'CLI ausente.' }),
      'connections:remove': ok({ id: 'assinatura' }),
    });
    const opened = browserOpening();
    const { result, changes } = connecting([]);
    act(() => result.current.open('claude-code'));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        step: 'failed',
        provider: 'claude-code',
        message: 'CLI ausente.',
      }),
    );
    expect(opened).toStrictEqual([]);
    expect(changes).toStrictEqual(['change', 'change']);
    expect(calls).toStrictEqual([add, login, remove]);
  });

  test('[STCNTK-BUS-U07] a login that ends signed out removes the new account and fails with the detail', async () => {
    const calls = mainAnswering({
      'connections:add': ok(created),
      'connections:login': ok(page),
      'connections:finish': ok({ id: 'assinatura', signedIn: false, detail: 'Não logado.' }),
      'connections:remove': ok({ id: 'assinatura' }),
    });
    browserOpening();
    const { result, changes } = connecting([]);
    act(() => result.current.open('claude-code'));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        step: 'failed',
        provider: 'claude-code',
        message: 'Não logado.',
      }),
    );
    expect(changes).toStrictEqual(['change', 'change']);
    expect(calls).toStrictEqual([add, login, finish, remove]);
  });

  test('[STCNTK-BUS-U08] a login that breaks while waiting fails with the error', async () => {
    const calls = mainAnswering({
      'connections:add': ok(created),
      'connections:login': ok(page),
      'connections:finish': fail({ code: 'login-failed', message: 'Tempo esgotado.' }),
      'connections:remove': ok({ id: 'assinatura' }),
    });
    browserOpening();
    const { result } = connecting([]);
    act(() => result.current.open('claude-code'));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        step: 'failed',
        provider: 'claude-code',
        message: 'Tempo esgotado.',
      }),
    );
    expect(calls).toStrictEqual([add, login, finish, remove]);
  });

  test('[STCNTK-BUS-U09] reconnect signs in the account again and, failing, keeps it', async () => {
    const calls = mainAnswering({
      'connections:login': ok({ ...page, id: 'work', needsCode: false }),
      'connections:finish': ok({ id: 'work', signedIn: false, detail: 'Não logado.' }),
    });
    const opened = browserOpening();
    const { result, changes } = connecting([]);
    act(() =>
      result.current.reconnect({
        id: 'work',
        provider: 'codex',
        label: 'Trab',
        auth: 'subscription',
      }),
    );
    expect(result.current.state).toStrictEqual({ step: 'starting', provider: 'codex' });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        step: 'failed',
        provider: 'codex',
        message: 'Não logado.',
      }),
    );
    expect(opened).toStrictEqual([['https://claude.ai/login', '_blank']]);
    expect(changes).toStrictEqual(['change']);
    expect(calls).toStrictEqual([
      { channel: 'connections:login', input: { id: 'work' } },
      { channel: 'connections:finish', input: { id: 'work' } },
    ]);
  });

  test('[STCNTK-BUS-U10] sendCode hands the code to the login; a refused code shows its error in the browser step', async () => {
    const answers: Record<string, unknown> = {
      'connections:add': ok(created),
      'connections:login': ok(page),
      'connections:finish': new Promise(() => {}),
      'connections:answer': ok({ id: 'assinatura' }),
    };
    const calls = mainAnswering(answers);
    browserOpening();
    const { result } = connecting([]);
    act(() => result.current.open('claude-code'));
    await waitFor(() => expect(result.current.state).toStrictEqual(browser));
    act(() => result.current.sendCode('123'));
    await act(() => Promise.resolve());
    expect(result.current.state).toStrictEqual(browser);
    answers['connections:answer'] = fail({ code: 'login-failed', message: 'Code errado.' });
    act(() => result.current.sendCode('456'));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ ...browser, error: 'Code errado.' }),
    );
    expect(calls).toStrictEqual([
      add,
      login,
      finish,
      { channel: 'connections:answer', input: { id: 'assinatura', code: '123' } },
      { channel: 'connections:answer', input: { id: 'assinatura', code: '456' } },
    ]);
  });

  test('[STCNTK-BUS-U11] sendCode with no login going on does nothing', async () => {
    const calls = mainAnswering({});
    const { result } = connecting([]);
    act(() => result.current.sendCode('123'));
    await act(() => Promise.resolve());
    expect(calls).toStrictEqual([]);
    expect(result.current.state).toStrictEqual({ step: 'closed' });
  });

  test('[STCNTK-BUS-U12] close cancels the login going on, removes the new account and ignores how it ends', async () => {
    const done = held();
    const calls = mainAnswering({
      'connections:add': ok(created),
      'connections:login': ok(page),
      'connections:finish': done.answer,
      'connections:cancel': ok({ id: 'assinatura' }),
      'connections:remove': ok({ id: 'assinatura' }),
    });
    browserOpening();
    const { result, changes } = connecting([]);
    act(() => result.current.open('claude-code'));
    await waitFor(() => expect(result.current.state).toStrictEqual(browser));
    act(() => result.current.close());
    expect(result.current.state).toStrictEqual({ step: 'closed' });
    await waitFor(() => expect(changes).toStrictEqual(['change', 'change']));
    done.release(ok({ id: 'assinatura', signedIn: true, detail: 'Logado.' }));
    await act(() => Promise.resolve());
    expect(result.current.state).toStrictEqual({ step: 'closed' });
    expect(changes).toStrictEqual(['change', 'change']);
    expect(calls).toStrictEqual([add, login, finish, cancel, remove]);
  });

  test('[STCNTK-BUS-U13] close while the login starts ignores the login once it answers', async () => {
    const started = held();
    const calls = mainAnswering({
      'connections:add': ok(created),
      'connections:login': started.answer,
      'connections:cancel': ok({ id: 'assinatura' }),
      'connections:remove': ok({ id: 'assinatura' }),
    });
    const opened = browserOpening();
    const { result, changes } = connecting([]);
    act(() => result.current.open('claude-code'));
    await waitFor(() => expect(calls).toStrictEqual([add, login]));
    act(() => result.current.close());
    await waitFor(() => expect(changes).toStrictEqual(['change', 'change']));
    started.release(ok(page));
    await act(() => Promise.resolve());
    expect(result.current.state).toStrictEqual({ step: 'closed' });
    expect(opened).toStrictEqual([]);
    expect(calls).toStrictEqual([add, login, cancel, remove]);
  });

  test('[STCNTK-BUS-U14] close with no login going on only closes', async () => {
    const calls = mainAnswering({
      'connections:add': fail({ code: 'connection-invalid', message: 'Rótulo repetido.' }),
    });
    const { result, changes } = connecting([]);
    act(() => result.current.open('codex'));
    await waitFor(() => expect(result.current.state.step).toBe('failed'));
    act(() => result.current.close());
    await act(() => Promise.resolve());
    expect(result.current.state).toStrictEqual({ step: 'closed' });
    expect(changes).toStrictEqual([]);
    expect(calls).toStrictEqual([
      { channel: 'connections:add', input: { ...add.input, provider: 'codex' } },
    ]);
  });

  test('[STCNTK-BUS-U15] a refused code that answers after the dialog closed leaves it closed', async () => {
    const answered = held();
    mainAnswering({
      'connections:add': ok(created),
      'connections:login': ok(page),
      'connections:finish': new Promise(() => {}),
      'connections:answer': answered.answer,
      'connections:cancel': ok({ id: 'assinatura' }),
      'connections:remove': ok({ id: 'assinatura' }),
    });
    browserOpening();
    const { result, changes } = connecting([]);
    act(() => result.current.open('claude-code'));
    await waitFor(() => expect(result.current.state).toStrictEqual(browser));
    act(() => result.current.sendCode('123'));
    act(() => result.current.close());
    await waitFor(() => expect(changes).toStrictEqual(['change', 'change']));
    answered.release(fail({ code: 'login-failed', message: 'Code errado.' }));
    await act(() => Promise.resolve());
    expect(result.current.state).toStrictEqual({ step: 'closed' });
  });

  test('[STCNTK-BUS-U16] reconnecting an account it did not create, close cancels without removing it', async () => {
    const calls = mainAnswering({
      'connections:login': ok({ ...page, id: 'work' }),
      'connections:finish': new Promise(() => {}),
      'connections:cancel': ok({ id: 'work' }),
    });
    browserOpening();
    const { result, changes } = connecting([]);
    act(() =>
      result.current.reconnect({
        id: 'work',
        provider: 'codex',
        label: 'Trab',
        auth: 'subscription',
      }),
    );
    await waitFor(() => expect(result.current.state.step).toBe('browser'));
    act(() => result.current.close());
    await waitFor(() => expect(changes).toStrictEqual(['change']));
    expect(calls).toStrictEqual([
      { channel: 'connections:login', input: { id: 'work' } },
      { channel: 'connections:finish', input: { id: 'work' } },
      { channel: 'connections:cancel', input: { id: 'work' } },
    ]);
  });

  test('[STCNTK-BUS-U17] a login by device keeps its one-time code in the browser step and closes once signed in', async () => {
    const done = held();
    const device = {
      id: 'work',
      url: 'https://auth.example/device',
      needsCode: false,
      userCode: 'ABCD-12345',
    };
    const calls = mainAnswering({
      'connections:login': ok(device),
      'connections:finish': done.answer,
    });
    const opened = browserOpening();
    const { result } = connecting([]);
    act(() =>
      result.current.reconnect({
        id: 'work',
        provider: 'codex',
        label: 'Trab',
        auth: 'subscription',
      }),
    );
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ step: 'browser', provider: 'codex', ...device }),
    );
    expect(opened).toStrictEqual([['https://auth.example/device', '_blank']]);
    done.release(ok({ id: 'work', signedIn: true, detail: 'Logado.' }));
    await waitFor(() => expect(result.current.state).toStrictEqual({ step: 'closed' }));
    expect(calls).toStrictEqual([
      { channel: 'connections:login', input: { id: 'work' } },
      { channel: 'connections:finish', input: { id: 'work' } },
    ]);
  });
});
