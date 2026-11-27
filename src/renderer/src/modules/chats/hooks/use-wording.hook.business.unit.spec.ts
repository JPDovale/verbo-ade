import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useWording } from './use-wording.hook';

describe('useWording', () => {
  test('[CHWORK-BUS-U01] with no language on the page, the chat texts are in English', () => {
    document.documentElement.lang = '';
    const { result } = renderHook(() => useWording());
    expect(result.current.newChat).toBe('New chat');
    expect(result.current.removeImage('print.png')).toBe('Remove print.png');
  });

  test('[CHWORK-BUS-U02] with Portuguese on the page, the chat texts are in Portuguese', async () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useWording());
    await waitFor(() => expect(result.current.newChat).toBe('Novo chat'));
    expect(result.current.removeImage('print.png')).toBe('Tirar print.png');
    document.documentElement.lang = 'en';
  });

  test('[CHWORK-BUS-U03] the mark of a resumed turn says the server restarted, in each language', async () => {
    document.documentElement.lang = '';
    const { result } = renderHook(() => useWording());
    expect(result.current.resumed).toBe('Resumed after the server restarted');
    document.documentElement.lang = 'pt';
    await waitFor(() =>
      expect(result.current.resumed).toBe('Retomado depois que o servidor reiniciou'),
    );
    document.documentElement.lang = 'en';
  });
});
