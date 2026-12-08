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
    expect(Object.keys(result.current)).toStrictEqual(['tiles']);
  });
});
