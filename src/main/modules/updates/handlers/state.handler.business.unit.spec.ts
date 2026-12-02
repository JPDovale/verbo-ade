import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { ScriptedMock } from '../../../shared/providers/updates/mocks/scripted.mock';
import { StateService } from '../services/state.service';
import { StateHandler } from './state.handler';

const READY = {
  status: 'ready',
  current: '1.0.0',
  version: '1.1.0',
  progress: null,
  detail: null,
} as const;

describe('StateHandler (updates)', () => {
  test('[UPSTAH-BUS-U01] answers where the update of the app stands', async () => {
    const updates = new ScriptedMock({ state: ok(READY) });
    const handler = new StateHandler(new StateService(updates));
    expect(await handler.handle({})).toStrictEqual({ ok: true, value: READY });
    expect(updates.calls).toStrictEqual(['state']);
  });

  test('[UPSTAH-BUS-U02] an updater that fails, fails the same way', async () => {
    const updates = new ScriptedMock({ state: fail({ code: 'io-failed', message: 'sem disco' }) });
    expect(await new StateHandler(new StateService(updates)).handle({})).toStrictEqual({
      ok: false,
      error: { code: 'io-failed', message: 'sem disco' },
    });
  });

  test('[UPSTAH-BUS-U03] serves the updates:state operation', () => {
    const handler = new StateHandler(new StateService(new ScriptedMock()));
    expect(handler.contract.channel).toBe('updates:state');
  });
});
