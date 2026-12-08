import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useDesk } from './use-desk.hook';

describe('useDesk', () => {
  test('[USEDES-BUS-U01] starts on the welcome and keeps the windows opened', () => {
    const { result } = renderHook(() => useDesk());
    expect(
      result.current.tiles.columns.map((column) =>
        column.map(({ id, context, active }) => ({ id, context, active })),
      ),
    ).toStrictEqual([[{ id: 'w0', context: { kind: 'welcome' }, active: 't0' }]]);
    act(() => result.current.tiles.open({ kind: 'browser' }));
    expect(result.current.tiles.columns.flat().map((tile) => tile.context.kind)).toStrictEqual([
      'browser',
    ]);
    expect(Object.keys(result.current)).toStrictEqual(['tiles', 'leave']);
  });

  test('[USEDES-BUS-U02] leaving a closed project takes off its windows (its folders, its root and its sandboxes) and keeps the others', () => {
    const { result } = renderHook(() => useDesk());
    act(() => result.current.tiles.open({ kind: 'tests', slug: '/loja' }));
    act(() => result.current.tiles.open({ kind: 'chat', slug: 'a', project: '/sandboxes/login' }));
    act(() => result.current.tiles.open({ kind: 'sandbox', slug: 'login' }));
    act(() => result.current.tiles.open({ kind: 'tests', slug: '/blog' }));
    act(() =>
      result.current.leave('/loja', [
        {
          id: 'login',
          kind: 'sandbox',
          project: '/loja',
          name: 'Login',
          path: '/sandboxes/login',
          from: 'main',
          branch: null,
          ports: {},
          status: 'running',
          url: null,
          error: null,
        },
      ]),
    );
    expect(result.current.tiles.tabs.map(({ context }) => context)).toStrictEqual([
      { kind: 'tests', slug: '/blog' },
    ]);
  });
});
