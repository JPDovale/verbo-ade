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
  });
});
