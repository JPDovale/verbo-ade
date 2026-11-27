import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useTheme } from './use-theme.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.imago = bridgeOf(imagoContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

/** O tema aplicado à página inteira. */
function pageTheme(): string | undefined {
  return document.documentElement.dataset['theme'];
}

describe('useTheme', () => {
  test('[APTHMK-BUS-U01] starts on GitHub Dark, applied to the page, then adopts the saved theme', async () => {
    document.documentElement.dataset['theme'] = 'antigo';
    const calls = mainAnswering({ 'settings:appearance': ok({ theme: 'nord' }) });
    const { result } = renderHook(() => useTheme());
    expect(calls).toStrictEqual([{ channel: 'settings:appearance', input: {} }]);
    expect(result.current.theme).toBe('github-dark');
    await waitFor(() => expect(result.current.theme).toBe('nord'));
    expect(pageTheme()).toBe('nord');
  });

  test('[APTHMK-BUS-U02] with no saved theme, keeps GitHub Dark on the page', async () => {
    document.documentElement.dataset['theme'] = 'antigo';
    const calls = mainAnswering({ 'settings:appearance': ok({}) });
    const { result } = renderHook(() => useTheme());
    await act(() => Promise.resolve());
    expect(calls).toStrictEqual([{ channel: 'settings:appearance', input: {} }]);
    expect(result.current.theme).toBe('github-dark');
    expect(pageTheme()).toBe('github-dark');
  });

  test('[APTHMK-BUS-U03] a failed read keeps GitHub Dark', async () => {
    document.documentElement.dataset['theme'] = 'antigo';
    mainAnswering({
      'settings:appearance': fail({ code: 'settings-unreadable', message: 'Sem pasta.' }),
    });
    const { result } = renderHook(() => useTheme());
    await act(() => Promise.resolve());
    expect(result.current.theme).toBe('github-dark');
    expect(pageTheme()).toBe('github-dark');
  });

  test('[APTHMK-BUS-U04] choose applies the theme at once and saves it', async () => {
    const calls = mainAnswering({
      'settings:appearance': ok({}),
      'settings:theme': ok({ theme: 'dracula' }),
    });
    const { result } = renderHook(() => useTheme());
    await act(() => Promise.resolve());
    act(() => result.current.choose('dracula'));
    expect(result.current.theme).toBe('dracula');
    expect(pageTheme()).toBe('dracula');
    expect(calls).toStrictEqual([
      { channel: 'settings:appearance', input: {} },
      { channel: 'settings:theme', input: { theme: 'dracula' } },
    ]);
  });
});
