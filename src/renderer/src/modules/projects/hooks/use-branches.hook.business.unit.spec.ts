import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useBranches } from './use-branches.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const shop = '/home/ana/loja';
const broken = { code: 'not-a-repository', message: '/home/ana/loja não é um repositório git.' };

describe('useBranches', () => {
  test('[USEBRA-BUS-U01] starts loading, then lists the branches of the project and its chosen base', async () => {
    const calls = mainAnswering({
      'projects:branches': ok({
        branches: ['main', 'dev', 'origin/main'],
        current: 'dev',
        base: 'main',
      }),
    });
    const { result } = renderHook(() => useBranches(shop));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    expect(result.current.base).toBe(undefined);
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        branches: ['main', 'dev', 'origin/main'],
        current: 'dev',
        base: 'main',
      }),
    );
    expect(result.current.base).toBe('main');
    expect(calls).toStrictEqual([{ channel: 'projects:branches', input: { path: shop } }]);
  });

  test('[USEBRA-BUS-U02] with no base chosen, the base is the branch the project is on; with a loose HEAD too, there is none', async () => {
    mainAnswering({
      'projects:branches': ok({ branches: ['main', 'dev'], current: 'dev', base: null }),
    });
    const current = renderHook(() => useBranches(shop));
    await waitFor(() => expect(current.result.current.base).toBe('dev'));
    mainAnswering({ 'projects:branches': ok({ branches: ['main'], current: null, base: null }) });
    const loose = renderHook(() => useBranches(shop));
    await waitFor(() =>
      expect(loose.result.current.state).toStrictEqual({
        status: 'ready',
        branches: ['main'],
        current: null,
        base: null,
      }),
    );
    expect(loose.result.current.base).toBe(undefined);
  });

  test('[USEBRA-BUS-U03] branches that do not come are the failed state, with no base', async () => {
    mainAnswering({ 'projects:branches': fail(broken) });
    const { result } = renderHook(() => useBranches(shop));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: broken }),
    );
    expect(result.current.base).toBe(undefined);
  });

  test('[USEBRA-BUS-U04] choose saves the base and reads the branches again; a refusal hands back the error and reads nothing', async () => {
    const refused = { code: 'unknown-branch', message: 'A branch nada não existe.' };
    const answers: Record<string, unknown> = {
      'projects:branches': ok({ branches: ['main', 'dev'], current: 'main', base: null }),
      'projects:base': ok({ base: 'dev' }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useBranches(shop));
    await waitFor(() => expect(result.current.base).toBe('main'));
    answers['projects:branches'] = ok({ branches: ['main', 'dev'], current: 'main', base: 'dev' });
    expect(await act(() => result.current.choose('dev'))).toBe(undefined);
    expect(result.current.base).toBe('dev');
    answers['projects:base'] = fail(refused);
    expect(await act(() => result.current.choose('nada'))).toStrictEqual(refused);
    answers['projects:base'] = ok({ base: null });
    answers['projects:branches'] = ok({ branches: ['main', 'dev'], current: 'main', base: null });
    expect(await act(() => result.current.choose(null))).toBe(undefined);
    expect(result.current.base).toBe('main');
    expect(calls).toStrictEqual([
      { channel: 'projects:branches', input: { path: shop } },
      { channel: 'projects:base', input: { path: shop, branch: 'dev' } },
      { channel: 'projects:branches', input: { path: shop } },
      { channel: 'projects:base', input: { path: shop, branch: 'nada' } },
      { channel: 'projects:base', input: { path: shop, branch: null } },
      { channel: 'projects:branches', input: { path: shop } },
    ]);
  });
});
