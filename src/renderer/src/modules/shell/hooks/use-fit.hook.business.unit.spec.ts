import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useFit } from './use-fit.hook';

const TWO = ['local', 'fazenda'];

describe('useFit', () => {
  test('[USEFIT-BUS-U01] everything shows before any measure; each measure that does not fit takes one step, in order', () => {
    const { result } = renderHook(() => useFit(TWO));
    const before = result.current.step;
    act(() => result.current.onFit(450, 700));
    const first = result.current.step;
    act(() => result.current.onFit(450, 600));
    expect([before, first, result.current.step]).toStrictEqual(['full', 'nameless', 'countless']);
  });

  test('[USEFIT-BUS-U02] a new list of machines forgets the widths, and more than three always go to the popover', () => {
    const { result, rerender } = renderHook(({ list }) => useFit(list), {
      initialProps: { list: TWO },
    });
    act(() => result.current.onFit(450, 700));
    rerender({ list: [...TWO] });
    const renewed = result.current.step;
    rerender({ list: ['local', 'fazenda', 'nuvem', 'porao'] });
    expect([renewed, result.current.step]).toStrictEqual(['full', 'crowded']);
  });
});
