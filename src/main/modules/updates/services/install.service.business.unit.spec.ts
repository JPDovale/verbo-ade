import { describe, expect, test } from 'vitest';
import { fail } from '../../../../shared/kernel/result';
import { ScriptedMock } from '../../../shared/providers/updates/mocks/scripted.mock';
import { InstallService } from './install.service';

describe('InstallService', () => {
  test('[UPINSS-BUS-U01] restarts the app to install the downloaded version', () => {
    const updates = new ScriptedMock();
    expect(new InstallService(updates).execute()).toStrictEqual({
      ok: true,
      value: { restarting: true },
    });
    expect(updates.calls).toStrictEqual(['install']);
  });

  test('[UPINSS-BUS-U02] without a version ready it fails and nothing restarts', () => {
    const notReady = { code: 'update-not-ready', message: 'Nenhuma atualização baixada.' };
    const updates = new ScriptedMock({ install: fail(notReady) });
    expect(new InstallService(updates).execute()).toStrictEqual({ ok: false, error: notReady });
  });
});
