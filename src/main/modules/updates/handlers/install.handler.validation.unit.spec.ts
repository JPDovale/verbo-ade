import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock } from '../../../shared/providers/updates/mocks/scripted.mock';
import { InstallService } from '../services/install.service';
import { InstallHandler } from './install.handler';

describe('InstallHandler (updates, validation)', () => {
  test('[UPINSH-VAL-U01] refuses an input with fields the contract does not know', async () => {
    const updates = new ScriptedMock();
    const handler = new InstallHandler(new InstallService(updates));
    expect(await dispatch(handler, { force: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "force"' },
    });
    expect(updates.calls).toStrictEqual([]);
  });

  test('[UPINSH-VAL-U02] refuses a missing input', async () => {
    const updates = new ScriptedMock();
    const handler = new InstallHandler(new InstallService(updates));
    expect(await dispatch(handler, null)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: '(raiz): Invalid input: expected object, received null',
      },
    });
    expect(updates.calls).toStrictEqual([]);
  });
});
