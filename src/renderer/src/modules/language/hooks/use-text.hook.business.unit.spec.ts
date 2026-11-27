import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useText } from './use-text.hook';

describe('useText', () => {
  test('[LATEXK-BUS-U01] with no language on the page, the texts are in English', () => {
    document.documentElement.lang = '';
    const { result } = renderHook(() => useText());
    expect(result.current.settings).toBe('Settings');
    expect(result.current.connectTo('Codex')).toBe('Connect Codex');
  });

  test('[LATEXK-BUS-U02] with Portuguese on the page, the texts are in Portuguese', async () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useText());
    await waitFor(() => expect(result.current.settings).toBe('Configurações'));
    expect(result.current.connectTo('Codex')).toBe('Conectar Codex');
  });

  test('[LATEXK-BUS-U03] follows the language of the page when it changes', async () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useText());
    expect(result.current.appearance).toBe('Appearance');
    act(() => {
      document.documentElement.lang = 'pt';
    });
    await waitFor(() => expect(result.current.appearance).toBe('Aparência'));
    act(() => {
      document.documentElement.lang = 'en';
    });
    await waitFor(() => expect(result.current.appearance).toBe('Appearance'));
  });

  test('[LATEXK-BUS-U04] a language the app does not have falls back to English', async () => {
    document.documentElement.lang = 'fr';
    const { result } = renderHook(() => useText());
    await act(() => Promise.resolve());
    expect(result.current.theme).toBe('Theme');
  });
});
