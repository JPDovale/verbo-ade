import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FixedMock } from '../../../shared/providers/lifecycle/mocks/fixed.mock';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { RestartService } from '../services/restart.service';
import { RestartHandler } from './restart.handler';

describe('RestartHandler (validation)', () => {
  test('[RESTAR-VAL-U01] refuses an input with fields the contract does not know, restarting nothing', async () => {
    const lifecycle = new FixedMock();
    const handler = new RestartHandler(new RestartService(new TurnsRepository(), lifecycle));
    expect(await dispatch(handler, { force: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "force"' },
    });
    expect(lifecycle.restarts).toBe(0);
  });
});
