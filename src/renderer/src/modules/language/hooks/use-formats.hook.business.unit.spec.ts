import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useFormats } from './use-formats.hook';

describe('useFormats', () => {
  test('[USEFOR-BUS-U01] formats numbers, big numbers and fractions in the app language', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useFormats());
    expect(result.current.number(1284)).toBe('1,284');
    expect(result.current.compact(12_900)).toBe('12.9K');
    expect(result.current.percent(0.5)).toBe('50%');
  });

  test('[USEFOR-BUS-U02] writes durations in seconds, minutes or hours, and a dash without one', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useFormats());
    expect(result.current.duration(42_000)).toBe('42 s');
    expect(result.current.duration(90_000)).toBe('1 min 30 s');
    expect(result.current.duration(3_900_000)).toBe('1 h 5 min');
    expect(result.current.duration(null)).toBe('–');
    expect(result.current.day(Date.parse('2026-11-29T12:00:00Z'))).toBe('29/11');
    expect(result.current.month(Date.parse('2026-11-29T12:00:00Z'))).toBe('nov. de 2026');
    expect(result.current.calendar(Date.parse('2026-12-09T12:00:00Z'))).toBe('9 de dez. de 2026');
  });

  test('[USEFOR-BUS-U03] writes how long a suite took, tokens, memory, machine shares and a state as a title', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useFormats());
    expect([0, 0.1, 41.4, 125, 3600, 7322].map(result.current.elapsed)).toStrictEqual([
      '0s',
      '<1s',
      '41s',
      '2min 5s',
      '1h',
      '2h 2min',
    ]);
    expect([950, 12_400, 1_200_000].map(result.current.tokens)).toStrictEqual([
      '950',
      '12.4k',
      '1.2M',
    ]);
    expect([
      result.current.gigabytes(6.5 * 1024 ** 3),
      result.current.memory(1.5 * 1024 ** 3),
      result.current.memory(512 * 1024 ** 2),
      result.current.share(4),
      result.current.share(37.6),
      result.current.capital('rodando'),
    ]).toStrictEqual(['6,5', '1,5 GB', '512 MB', '4,0%', '38%', 'Rodando']);
    document.documentElement.lang = 'en';
  });
});
