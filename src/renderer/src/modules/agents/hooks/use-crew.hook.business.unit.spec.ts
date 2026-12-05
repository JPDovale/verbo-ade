import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { useCrew } from './use-crew.hook';

const changed = (): void => {};

describe('useCrew', () => {
  test('[USECRE-BUS-U01] reads the agents and the rooms of the place, and reads them again when the revision changes', async () => {
    const calls: unknown[] = [];
    const answers: Record<string, unknown> = {
      'agents:list': ok({ agents: [], invalid: [], revisions: {} }),
      'rooms:list': ok({ rooms: [], invalid: [], revisions: {} }),
    };
    window.verbo = bridgeOf(verboContracts, (channel, input) => {
      calls.push([channel, input]);
      return Promise.resolve(answers[channel]);
    });
    const { result, rerender } = renderHook(({ count }) => useCrew('/loja', { count, changed }), {
      initialProps: { count: 0 },
    });
    await waitFor(() => expect(result.current.roomsLibrary.state.status).toBe('ready'));
    expect(result.current.agents).toStrictEqual([]);
    expect(result.current.rooms).toStrictEqual([]);
    rerender({ count: 1 });
    await waitFor(() => expect(calls).toHaveLength(4));
    expect(calls[3]).toStrictEqual(['rooms:list', { project: '/loja' }]);
  });
});
