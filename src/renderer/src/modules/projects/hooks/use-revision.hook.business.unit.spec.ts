import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useRevision } from './use-revision.hook';

describe('useRevision', () => {
  test('[USEREV-BUS-U01] counts each change announced', () => {
    const { result } = renderHook(() => useRevision());
    expect(result.current.count).toBe(0);
    act(() => {
      result.current.changed();
      result.current.changed();
    });
    expect(result.current.count).toBe(2);
  });
});
