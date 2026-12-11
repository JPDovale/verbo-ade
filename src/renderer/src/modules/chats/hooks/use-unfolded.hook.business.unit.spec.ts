import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { useUnfolded } from './use-unfolded.hook';

beforeEach(() => sessionStorage.clear());

describe('useUnfolded', () => {
  test('[USEUNF-BUS-U01] every conversation starts folded', () => {
    const { result } = renderHook(() => useUnfolded());
    expect([result.current.unfolded('lider'), result.current.unfolded('ola')]).toStrictEqual([
      false,
      false,
    ]);
  });

  test('[USEUNF-BUS-U02] toggling unfolds a conversation and folds it again', () => {
    const { result } = renderHook(() => useUnfolded());
    act(() => result.current.toggle('lider'));
    expect(result.current.unfolded('lider')).toBe(true);
    expect(sessionStorage.getItem('verbo-ade.unfolded')).toBe('["lider"]');
    act(() => result.current.toggle('lider'));
    expect(result.current.unfolded('lider')).toBe(false);
    expect(sessionStorage.getItem('verbo-ade.unfolded')).toBe('[]');
  });

  test('[USEUNF-BUS-U03] each conversation unfolds on its own', () => {
    const { result } = renderHook(() => useUnfolded());
    act(() => result.current.toggle('lider'));
    act(() => result.current.toggle('ola'));
    act(() => result.current.toggle('lider'));
    expect([result.current.unfolded('lider'), result.current.unfolded('ola')]).toStrictEqual([
      false,
      true,
    ]);
  });

  test('[USEUNF-BUS-U04] two sidebars see the same change', () => {
    const one = renderHook(() => useUnfolded());
    const other = renderHook(() => useUnfolded());
    act(() => one.result.current.toggle('lider'));
    expect(other.result.current.unfolded('lider')).toBe(true);
    act(() => other.result.current.toggle('lider'));
    expect(one.result.current.unfolded('lider')).toBe(false);
  });

  test('[USEUNF-BUS-U05] a sidebar mounted again remembers what was unfolded', () => {
    const first = renderHook(() => useUnfolded());
    act(() => first.result.current.toggle('lider'));
    first.unmount();
    const again = renderHook(() => useUnfolded());
    expect([
      again.result.current.unfolded('lider'),
      again.result.current.unfolded('ola'),
    ]).toStrictEqual([true, false]);
  });

  test('[USEUNF-BUS-U06] what is stored and is not a list of ids counts as nothing unfolded', () => {
    sessionStorage.setItem('verbo-ade.unfolded', '{quebrado');
    const broken = renderHook(() => useUnfolded());
    expect(broken.result.current.unfolded('lider')).toBe(false);
    broken.unmount();
    sessionStorage.setItem('verbo-ade.unfolded', '{"lider":true}');
    const other = renderHook(() => useUnfolded());
    expect(other.result.current.unfolded('lider')).toBe(false);
    act(() => other.result.current.toggle('lider'));
    expect(other.result.current.unfolded('lider')).toBe(true);
  });
});
