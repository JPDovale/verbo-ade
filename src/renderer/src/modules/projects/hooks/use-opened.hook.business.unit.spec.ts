import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Project } from '../../../../../shared/schemas/project.schema';
import { useOpened } from './use-opened.hook';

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

const shop: Project = { path: '/home/ana/loja', name: 'Loja', person: 'ana' };
const refused = { code: 'not-a-repository', message: '/tmp não está num repositório git.' };

describe('useOpened', () => {
  test('[PJOPNK-BUS-U01] starts loading, then lists the open projects; a failure is the failed state', async () => {
    mainAnswering({ 'projects:list': ok({ projects: [shop], invalid: [] }) });
    const { result } = renderHook(() => useOpened());
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', projects: [shop] }),
    );
    mainAnswering({ 'projects:list': fail(refused) });
    const failed = renderHook(() => useOpened());
    await waitFor(() =>
      expect(failed.result.current.state).toStrictEqual({ status: 'failed', error: refused }),
    );
  });

  test('[PJOPNK-BUS-U02] add opens the folder and lists again; a refusal hands back the error', async () => {
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [], invalid: [] }),
      'projects:add': ok(shop),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useOpened());
    await waitFor(() => expect(calls).toHaveLength(1));
    answers['projects:list'] = ok({ projects: [shop], invalid: [] });
    expect(await act(() => result.current.add('/home/ana/loja/src'))).toStrictEqual({
      project: shop,
    });
    expect(result.current.state).toStrictEqual({ status: 'ready', projects: [shop] });
    answers['projects:add'] = fail(refused);
    expect(await act(() => result.current.add('/tmp'))).toStrictEqual({ error: refused });
    expect(calls.map((call) => call.input)).toStrictEqual([
      {},
      { path: '/home/ana/loja/src' },
      {},
      { path: '/tmp' },
    ]);
  });

  test('[PJOPNK-BUS-U03] remove closes the project and lists again', async () => {
    const answers: Record<string, unknown> = {
      'projects:list': ok({ projects: [shop], invalid: [] }),
      'projects:remove': ok({ path: shop.path }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useOpened());
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    answers['projects:list'] = ok({ projects: [], invalid: [] });
    await act(() => result.current.remove(shop.path));
    expect(result.current.state).toStrictEqual({ status: 'ready', projects: [] });
    expect(calls.map((call) => call.channel)).toStrictEqual([
      'projects:list',
      'projects:remove',
      'projects:list',
    ]);
  });
});
