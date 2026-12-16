import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Browsed } from '../../../../../shared/schemas/remote.schema';
import { useBrowse } from './use-browse.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

const home: Browsed = {
  path: '/home/ana',
  parent: '/home',
  folders: [
    { name: 'loja', path: '/home/ana/loja', repository: true },
    { name: 'notas', path: '/home/ana/notas', repository: false },
  ],
  truncated: false,
};
const shop: Browsed = {
  path: '/home/ana/loja',
  parent: '/home/ana',
  folders: [],
  truncated: false,
};

/** A ponte de verdade: cada pasta pedida responde o que a tabela diz (sem caminho, a pessoal). */
function mainAnswering(folders: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(folders[JSON.stringify(input)]);
  });
  return calls;
}

describe('useBrowse', () => {
  test('[USEBRO-BUS-U01] starts loading the personal folder of the machine, then shows it; going into a folder reads that one, keeping the one before on show meanwhile', async () => {
    const calls = mainAnswering({
      '{"path":null}': ok(home),
      '{"path":"/home/ana/loja"}': ok(shop),
    });
    const { result } = renderHook(() => useBrowse());
    expect(result.current.loading).toBe(true);
    expect(result.current.browsed).toBe(undefined);
    await waitFor(() => expect(result.current.browsed).toStrictEqual(home));
    expect(result.current.loading).toBe(false);
    act(() => result.current.go('/home/ana/loja'));
    expect(result.current.loading).toBe(true);
    expect(result.current.browsed).toStrictEqual(home);
    await waitFor(() => expect(result.current.browsed).toStrictEqual(shop));
    expect(result.current.error).toBe(undefined);
    expect(calls).toStrictEqual([
      { channel: 'projects:browse', input: { path: null } },
      { channel: 'projects:browse', input: { path: '/home/ana/loja' } },
    ]);
  });

  test('[USEBRO-BUS-U02] a folder that does not read says why and leaves the last one on show; asking the same again reads again, and the error goes when one reads', async () => {
    const folders: Record<string, unknown> = {
      '{"path":null}': ok(home),
      '{"path":"/root"}': fail({ code: 'io-failed', message: 'Sem permissão para ler /root.' }),
    };
    const calls = mainAnswering(folders);
    const { result } = renderHook(() => useBrowse());
    await waitFor(() => expect(result.current.browsed).toStrictEqual(home));
    act(() => result.current.go('/root'));
    await waitFor(() => expect(result.current.error).toBe('Sem permissão para ler /root.'));
    expect(result.current.browsed).toStrictEqual(home);
    expect(result.current.loading).toBe(false);
    folders['{"path":"/root"}'] = ok({ path: '/root', parent: '/', folders: [], truncated: false });
    act(() => result.current.go('/root'));
    await waitFor(() => expect(result.current.error).toBe(undefined));
    expect(result.current.browsed).toStrictEqual({
      path: '/root',
      parent: '/',
      folders: [],
      truncated: false,
    });
    expect(calls.map((call) => JSON.stringify(call.input))).toStrictEqual([
      '{"path":null}',
      '{"path":"/root"}',
      '{"path":"/root"}',
    ]);
  });

  test('[USEBRO-BUS-U03] an answer that comes after another folder was asked is dropped', async () => {
    const waiting: (() => void)[] = [];
    window.verbo = bridgeOf(
      verboContracts,
      (_channel, input) =>
        new Promise((resolve) => {
          waiting.push(() =>
            resolve(
              { '{"path":null}': ok(home), '{"path":"/home/ana/loja"}': ok(shop) }[
                JSON.stringify(input)
              ],
            ),
          );
        }),
    );
    const { result } = renderHook(() => useBrowse());
    act(() => result.current.go('/home/ana/loja'));
    await act(() => {
      waiting.splice(0, 1).forEach((answer) => answer());
      return Promise.resolve();
    });
    expect(result.current.browsed).toBe(undefined);
    await act(() => {
      waiting.splice(0).forEach((answer) => answer());
      return Promise.resolve();
    });
    expect(result.current.browsed).toStrictEqual(shop);
  });
});
