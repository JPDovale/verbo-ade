import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useWording } from './use-wording.hook';

describe('useWording (triggers)', () => {
  test('[TGWORD-BUS-U01] writes the usual schedules out in English, and keeps any other expression as it is', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useWording());
    expect(result.current.schedule('0 * * * *')).toBe('Every hour');
    expect(result.current.schedule('30 9 * * *')).toBe('Every day at 9:30');
    expect(result.current.schedule('0 9 * * 1-5')).toBe('Weekdays at 9:00');
    expect(result.current.schedule('5 18 * * 5')).toBe('Every Friday at 18:05');
    expect(result.current.schedule('*/5 * * * *')).toBe('*/5 * * * *');
  });

  test('[TGWORD-BUS-U02] writes them in Portuguese, with the gender of each weekday', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useWording());
    expect(result.current.schedule('0 * * * *')).toBe('De hora em hora');
    expect(result.current.schedule('0 9 * * *')).toBe('Todo dia às 9:00');
    expect(result.current.schedule('0 9 * * 1-5')).toBe('Dias úteis às 9:00');
    expect(result.current.schedule('0 8 * * 1')).toBe('Toda segunda às 8:00');
    expect(result.current.schedule('0 8 * * 6')).toBe('Todo sábado às 8:00');
    expect(result.current.automations).toBe('Automações');
  });
});
