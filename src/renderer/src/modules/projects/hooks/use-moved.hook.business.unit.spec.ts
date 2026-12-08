import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Moved } from './use-moved.hook';
import { useMoved } from './use-moved.hook';

describe('useMoved', () => {
  test('[PJMOVK-BUS-U01] what one place announces, every listener hears until it is gone', () => {
    const heard: Moved[] = [];
    const listener = (moved: Moved): void => void heard.push(moved);
    const announcer = renderHook(() => useMoved());
    const listening = renderHook(() => useMoved(listener));
    announcer.result.current('/home/ana/loja', '/home/ana/api');
    listening.unmount();
    announcer.result.current('/home/ana/api', '/home/ana/loja');
    expect(heard).toStrictEqual([{ from: '/home/ana/loja', to: '/home/ana/api' }]);
  });
});
