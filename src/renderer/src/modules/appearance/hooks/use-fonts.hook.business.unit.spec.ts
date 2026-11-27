import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useFonts } from './use-fonts.hook';

describe('useFonts', () => {
  test('[APFONK-BUS-U01] without the Local Font Access API, there are no fonts to offer', async () => {
    delete window.queryLocalFonts;
    const { result } = renderHook(() => useFonts());
    await act(() => Promise.resolve());
    expect(result.current).toStrictEqual([]);
  });

  test('[APFONK-BUS-U02] lists each installed family once, in alphabetical order', async () => {
    window.queryLocalFonts = () =>
      Promise.resolve([
        { family: 'Fira Sans' },
        { family: 'Cantarell' },
        { family: 'Fira Sans' },
        { family: 'DejaVu Sans' },
      ]);
    const { result } = renderHook(() => useFonts());
    await waitFor(() =>
      expect(result.current).toStrictEqual(['Cantarell', 'DejaVu Sans', 'Fira Sans']),
    );
  });

  test('[APFONK-BUS-U03] a refused query leaves the list empty', async () => {
    window.queryLocalFonts = () => Promise.reject(new Error('Sem permissão.'));
    const { result } = renderHook(() => useFonts());
    await act(() => Promise.resolve());
    expect(result.current).toStrictEqual([]);
  });
});
