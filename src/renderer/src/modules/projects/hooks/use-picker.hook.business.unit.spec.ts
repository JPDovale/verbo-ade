import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { usePicker } from './use-picker.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com as respostas por canal (mudáveis) e cada chamada anotada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

/** Quem monta a árvore de uma máquina remota: dá o seletor do app, que responde `answer`. */
function remote(answer: string | null, asked: string[]) {
  const ask = (title: string): Promise<string | null> => {
    asked.push(title);
    return Promise.resolve(answer);
  };
  return function Remote({ children }: { readonly children: ReactNode }) {
    const { Provider } = usePicker();
    return createElement(Provider, { value: ask }, children);
  };
}

describe('usePicker', () => {
  test('[USEPIC-BUS-U01] with the local machine, the folder is asked in the system dialog, and its answer (a path, a cancel or an error) comes back as it is', async () => {
    const broken = { code: 'dialog-failed', message: 'sem portal' };
    const answers: Record<string, unknown> = { 'window:folder': ok({ path: '/home/ana/loja' }) };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => usePicker());
    expect(await result.current.pick('Novo contexto')).toStrictEqual(
      ok({ path: '/home/ana/loja' }),
    );
    answers['window:folder'] = ok({ path: null });
    expect(await result.current.pick('Novo contexto')).toStrictEqual(ok({ path: null }));
    answers['window:folder'] = fail(broken);
    expect(await result.current.pick('Nova pasta')).toStrictEqual(fail(broken));
    expect(calls).toStrictEqual([
      { channel: 'window:folder', input: { title: 'Novo contexto' } },
      { channel: 'window:folder', input: { title: 'Novo contexto' } },
      { channel: 'window:folder', input: { title: 'Nova pasta' } },
    ]);
  });

  test('[USEPIC-BUS-U02] with a remote machine, the folder is asked in the picker of the app, never in the system dialog, and the answer has the same shape', async () => {
    const calls = mainAnswering({ 'window:folder': ok({ path: '/home/ana/loja' }) });
    const asked: string[] = [];
    const chosen = renderHook(() => usePicker(), { wrapper: remote('/srv/loja', asked) });
    expect(await chosen.result.current.pick('Novo contexto')).toStrictEqual(
      ok({ path: '/srv/loja' }),
    );
    const given = renderHook(() => usePicker(), { wrapper: remote(null, asked) });
    expect(await given.result.current.pick('Nova pasta')).toStrictEqual(ok({ path: null }));
    expect(asked).toStrictEqual(['Novo contexto', 'Nova pasta']);
    expect(calls).toStrictEqual([]);
  });
});
