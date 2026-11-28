import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useGithub } from './use-github.hook';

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

const ANA = { id: 'github-t7', login: 'ana' };
const STARTED = ok({ id: 'github-t1', url: 'https://github.com/login/device', code: 'ABCD-1234' });

describe('useGithub', () => {
  test('[USEGH-BUS-U01] starts loading, then lists the accounts; a failed list is the failed state', async () => {
    mainAnswering({ 'github:list': ok({ accounts: [ANA] }) });
    const listed = renderHook(() => useGithub());
    expect(listed.result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(listed.result.current.state).toStrictEqual({ status: 'ready', accounts: [ANA] }),
    );
    const broken = { code: 'invalid-github', message: 'github.yaml: quebrado' };
    mainAnswering({ 'github:list': fail(broken) });
    const failed = renderHook(() => useGithub());
    await waitFor(() =>
      expect(failed.result.current.state).toStrictEqual({ status: 'failed', error: broken }),
    );
  });

  test('[USEGH-BUS-U02] connecting shows the code of the page, and a login that ends well closes and lists again', async () => {
    const { promise: finishing, resolve: finish } = Promise.withResolvers<unknown>();
    const answers: Record<string, unknown> = {
      'github:list': ok({ accounts: [] }),
      'github:login': STARTED,
      'github:finish': finishing,
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useGithub());
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    act(() => result.current.connect());
    await waitFor(() =>
      expect(result.current.flow).toStrictEqual({
        step: 'device',
        url: 'https://github.com/login/device',
        code: 'ABCD-1234',
      }),
    );
    answers['github:list'] = ok({ accounts: [ANA] });
    await act(async () => {
      finish(ok({ id: 'github-t1', signedIn: true, login: 'ana', detail: 'Conectado como ana.' }));
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', accounts: [ANA] }),
    );
    expect(result.current.flow).toStrictEqual({ step: 'closed' });
    expect(calls.map((call) => call.channel)).toStrictEqual([
      'github:list',
      'github:login',
      'github:finish',
      'github:list',
    ]);
    expect(calls[2]?.input).toStrictEqual({ id: 'github-t1' });
  });

  test('[USEGH-BUS-U03] a login that does not start, or that ends without the account, shows why', async () => {
    const refused = { code: 'login-failed', message: 'O gh não está instalado.' };
    mainAnswering({ 'github:list': ok({ accounts: [] }), 'github:login': fail(refused) });
    const notStarted = renderHook(() => useGithub());
    act(() => notStarted.result.current.connect());
    await waitFor(() =>
      expect(notStarted.result.current.flow).toStrictEqual({
        step: 'failed',
        message: 'O gh não está instalado.',
      }),
    );
    mainAnswering({
      'github:list': ok({ accounts: [] }),
      'github:login': STARTED,
      'github:finish': ok({
        id: 'github-t1',
        signedIn: false,
        login: null,
        detail: 'O GitHub não confirmou o login.',
      }),
    });
    const unconfirmed = renderHook(() => useGithub());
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
      'github:list': ok({ accounts: [ANA] }),
      'github:login': STARTED,
      'github:finish': finishing,
      'github:cancel': ok({ id: 'github-t1' }),
      'github:remove': ok({ id: 'github-t7' }),
    });
    const { result } = renderHook(() => useGithub());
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
      ['github:list', {}],
      ['github:login', {}],
      ['github:finish', { id: 'github-t1' }],
      ['github:cancel', { id: 'github-t1' }],
      ['github:remove', { id: 'github-t7' }],
      ['github:list', {}],
    ]);
  });
});
