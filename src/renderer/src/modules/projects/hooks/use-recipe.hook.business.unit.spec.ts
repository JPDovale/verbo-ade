import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useRecipe } from './use-recipe.hook';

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
const suggested = 'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n    open: true\n';
const written = 'version: 1\nrun: pnpm start\nports:\n  - env: PORT\n';

describe('useRecipe', () => {
  test('[USEREC-BUS-U01] starts loading, then holds the written recipe (none, here) and the suggested one', async () => {
    const calls = mainAnswering({ 'sandboxes:recipe': ok({ text: null, suggested }) });
    const { result } = renderHook(() => useRecipe(shop));
    expect(result.current.state).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', text: null, suggested }),
    );
    expect(calls).toStrictEqual([{ channel: 'sandboxes:recipe', input: { project: shop } }]);
  });

  test('[USEREC-BUS-U02] a recipe that does not come is the failed state', async () => {
    const broken = { code: 'io-failed', message: 'sem leitura' };
    mainAnswering({ 'sandboxes:recipe': fail(broken) });
    const { result } = renderHook(() => useRecipe(shop));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: broken }),
    );
  });

  test('[USEREC-BUS-U03] save writes the recipe and reads it again; a refusal hands back the error and reads nothing', async () => {
    const refused = { code: 'invalid-recipe', message: 'Falta o run.' };
    const answers: Record<string, unknown> = {
      'sandboxes:recipe': ok({ text: null, suggested }),
      'sandboxes:save': ok({ text: written }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useRecipe(shop));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    answers['sandboxes:recipe'] = ok({ text: written, suggested });
    expect(await act(() => result.current.save(written))).toBe(undefined);
    expect(result.current.state).toStrictEqual({ status: 'ready', text: written, suggested });
    answers['sandboxes:save'] = fail(refused);
    expect(await act(() => result.current.save('version: 1\n'))).toStrictEqual(refused);
    expect(calls).toStrictEqual([
      { channel: 'sandboxes:recipe', input: { project: shop } },
      { channel: 'sandboxes:save', input: { project: shop, text: written } },
      { channel: 'sandboxes:recipe', input: { project: shop } },
      { channel: 'sandboxes:save', input: { project: shop, text: 'version: 1\n' } },
    ]);
  });
});
