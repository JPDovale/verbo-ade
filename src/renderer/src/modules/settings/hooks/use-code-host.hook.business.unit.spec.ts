import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useCodeHost } from './use-code-host.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    // A hospedagem se descreve sempre como o adapter do GitHub.
    return Promise.resolve({ ...answers, 'code-host:describe': ok(GITHUB) }[channel]);
  });
  return calls;
}

/** A hospedagem como o adapter do GitHub a declara. */
const GITHUB = { id: 'github', label: 'GitHub', mcp: null };

const ANA = { id: 'github-t7', login: 'ana' };
const STARTED = ok({ id: 'github-t1', url: 'https://github.com/login/device', code: 'ABCD-1234' });

describe('useCodeHost', () => {
  test('[USEGH-BUS-U01] starts loading, then says which code host it is and lists the accounts; a failed list is the failed state', async () => {
    mainAnswering({ 'code-host:list': ok({ accounts: [ANA] }) });
    const listed = renderHook(() => useCodeHost());
    expect(listed.result.current.state).toStrictEqual({ status: 'loading' });
    expect(listed.result.current.host).toBeNull();
    await waitFor(() => expect(listed.result.current.host).toStrictEqual(GITHUB));
    await waitFor(() =>
      expect(listed.result.current.state).toStrictEqual({ status: 'ready', accounts: [ANA] }),
    );
    const broken = { code: 'invalid-github', message: 'github.yaml: quebrado' };
    mainAnswering({ 'code-host:list': fail(broken) });
    const failed = renderHook(() => useCodeHost());
    await waitFor(() =>
      expect(failed.result.current.state).toStrictEqual({ status: 'failed', error: broken }),
    );
  });

  test('[USEGH-BUS-U02] connecting shows the code of the page, and a login that ends well closes and lists again', async () => {
    const { promise: finishing, resolve: finish } = Promise.withResolvers<unknown>();
    const answers: Record<string, unknown> = {
      'code-host:list': ok({ accounts: [] }),
      'code-host:login': STARTED,
      'code-host:finish': finishing,
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useCodeHost());
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    act(() => result.current.connect());
    await waitFor(() =>
      expect(result.current.flow).toStrictEqual({
        step: 'device',
        url: 'https://github.com/login/device',
        code: 'ABCD-1234',
      }),
    );
    answers['code-host:list'] = ok({ accounts: [ANA] });
    await act(async () => {
      finish(ok({ id: 'github-t1', signedIn: true, login: 'ana', detail: 'Conectado como ana.' }));
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', accounts: [ANA] }),
    );
    expect(result.current.flow).toStrictEqual({ step: 'closed' });
    expect(calls.map((call) => call.channel)).toStrictEqual([
      'code-host:describe',
      'code-host:list',
      'code-host:login',
      'code-host:finish',
      'code-host:list',
    ]);
    expect(calls[3]?.input).toStrictEqual({ id: 'github-t1' });
  });

  test('[USEGH-BUS-U03] a login that does not start, or that ends without the account, shows why', async () => {
    const refused = { code: 'login-failed', message: 'O gh não está instalado.' };
    mainAnswering({ 'code-host:list': ok({ accounts: [] }), 'code-host:login': fail(refused) });
    const notStarted = renderHook(() => useCodeHost());
    act(() => notStarted.result.current.connect());
    await waitFor(() =>
      expect(notStarted.result.current.flow).toStrictEqual({
        step: 'failed',
        message: 'O gh não está instalado.',
      }),
    );
    mainAnswering({
      'code-host:list': ok({ accounts: [] }),
      'code-host:login': STARTED,
      'code-host:finish': ok({
        id: 'github-t1',
        signedIn: false,
        login: null,
        detail: 'O GitHub não confirmou o login.',
      }),
    });
    const unconfirmed = renderHook(() => useCodeHost());
    act(() => unconfirmed.result.current.connect());
    await waitFor(() =>
      expect(unconfirmed.result.current.flow).toStrictEqual({
        step: 'failed',
        message: 'O GitHub não confirmou o login.',
      }),
    );
  });

  test('[USEGH-BUS-U04] closing during the login cancels it and ignores how it ends; remove lists again', async () => {
    const { promise: finishing, resolve: finish } = Promise.withResolvers<unknown>();
    const calls = mainAnswering({
      'code-host:list': ok({ accounts: [ANA] }),
      'code-host:login': STARTED,
      'code-host:finish': finishing,
      'code-host:cancel': ok({ id: 'github-t1' }),
      'code-host:remove': ok({ id: 'github-t7' }),
    });
    const { result } = renderHook(() => useCodeHost());
    act(() => result.current.connect());
    await waitFor(() => expect(result.current.flow.step).toBe('device'));
    act(() => result.current.close());
    await act(async () => {
      finish(fail({ code: 'login-cancelled', message: 'O login foi cancelado.' }));
      await Promise.resolve();
    });
    expect(result.current.flow).toStrictEqual({ step: 'closed' });
    await act(() => result.current.remove('github-t7'));
    expect(calls.map((call) => [call.channel, call.input])).toStrictEqual([
      ['code-host:describe', {}],
      ['code-host:list', {}],
      ['code-host:login', {}],
      ['code-host:finish', { id: 'github-t1' }],
      ['code-host:cancel', { id: 'github-t1' }],
      ['code-host:remove', { id: 'github-t7' }],
      ['code-host:list', {}],
    ]);
  });
});
