import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { usePicking } from './use-picking.hook';

describe('usePicking', () => {
  test('[USEP0-BUS-U01] starts with no request; asking opens one with its title and waits, and choosing a folder answers with its path and closes it', async () => {
    const { result } = renderHook(() => usePicking());
    expect(result.current.request).toBe(undefined);
    const answers: (string | null)[] = [];
    act(() => {
      void result.current.ask('Novo contexto').then((path) => answers.push(path));
    });
    expect(result.current.request).toStrictEqual({ title: 'Novo contexto' });
    expect(answers).toStrictEqual([]);
    await act(() => {
      result.current.choose('/srv/loja');
      return Promise.resolve();
    });
    expect(answers).toStrictEqual(['/srv/loja']);
    expect(result.current.request).toBe(undefined);
  });

  test('[USEP0-BUS-U02] cancelling answers with nothing; a new request gives up on the one before, and choosing answers only the new one', async () => {
    const { result } = renderHook(() => usePicking());
    const answers: string[] = [];
    act(() => {
      void result.current.ask('Novo contexto').then((path) => answers.push(`a:${String(path)}`));
    });
    await act(() => {
      result.current.cancel();
      return Promise.resolve();
    });
    expect(answers).toStrictEqual(['a:null']);
    expect(result.current.request).toBe(undefined);
    act(() => {
      void result.current.ask('Novo contexto').then((path) => answers.push(`b:${String(path)}`));
    });
    act(() => {
      void result.current.ask('Nova pasta').then((path) => answers.push(`c:${String(path)}`));
    });
    expect(result.current.request).toStrictEqual({ title: 'Nova pasta' });
    await act(() => {
      result.current.choose('/srv/api');
      return Promise.resolve();
    });
    expect(answers).toStrictEqual(['a:null', 'b:null', 'c:/srv/api']);
    await act(() => {
      result.current.choose('/srv/outra');
      return Promise.resolve();
    });
    expect(answers).toStrictEqual(['a:null', 'b:null', 'c:/srv/api']);
  });
});
