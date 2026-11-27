import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useTypewriter } from './use-typewriter.hook';

describe('useTypewriter', () => {
  test('[CHTYPH-BUS-U01] starts empty and shows the text little by little, until all of it', async () => {
    const seen: string[] = [];
    const { result } = renderHook(() => {
      const shown = useTypewriter('Uma resposta que chega aos poucos, quadro a quadro.');
      seen.push(shown);
      return shown;
    });
    expect(result.current).toBe('');
    await waitFor(() =>
      expect(result.current).toBe('Uma resposta que chega aos poucos, quadro a quadro.'),
    );
    expect(seen.filter((shown) => shown.length > 0 && shown.length < 51).length > 3).toBe(true);
  });

  test('[CHTYPH-BUS-U02] more text continues from where it was; another text starts over', async () => {
    const { result, rerender } = renderHook(({ text }) => useTypewriter(text), {
      initialProps: { text: 'Olá' },
    });
    await waitFor(() => expect(result.current).toBe('Olá'));
    rerender({ text: 'Olá, tudo bem?' });
    expect(result.current).toBe('Olá');
    await waitFor(() => expect(result.current).toBe('Olá, tudo bem?'));
    rerender({ text: 'Outra coisa' });
    expect(result.current).toBe('');
    await waitFor(() => expect(result.current).toBe('Outra coisa'));
  });
});
