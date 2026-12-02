import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { ScriptedMock } from '../../../shared/providers/updates/mocks/scripted.mock';
import { StateService } from './state.service';

const READY = {
  status: 'ready',
  current: '1.0.0',
  version: '1.1.0',
  progress: null,
  detail: null,
} as const;

describe('StateService (updates)', () => {
  test('[UPSTAS-BUS-U01] answers where the update of the app stands', () => {
    const updates = new ScriptedMock({ state: ok(READY) });
    expect(new StateService(updates).execute()).toStrictEqual({ ok: true, value: READY });
    expect(updates.calls).toStrictEqual(['state']);
  });

  test('[UPSTAS-BUS-U02] an updater that fails, fails the same way', () => {
    const updates = new ScriptedMock({ state: fail({ code: 'io-failed', message: 'sem disco' }) });
    expect(new StateService(updates).execute()).toStrictEqual({
      ok: false,
      error: { code: 'io-failed', message: 'sem disco' },
    });
  });
});
