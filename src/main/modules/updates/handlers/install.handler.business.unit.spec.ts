import { describe, expect, test } from 'vitest';
import { fail } from '../../../../shared/kernel/result';
import { ScriptedMock } from '../../../shared/providers/updates/mocks/scripted.mock';
import { InstallService } from '../services/install.service';
import { InstallHandler } from './install.handler';

describe('InstallHandler', () => {
  test('[UPINSH-BUS-U01] restarts the app to install the downloaded version', async () => {
    const updates = new ScriptedMock();
    const handler = new InstallHandler(new InstallService(updates));
    expect(await handler.handle({})).toStrictEqual({ ok: true, value: { restarting: true } });
    expect(updates.calls).toStrictEqual(['install']);
  });

  test('[UPINSH-BUS-U02] without a version ready it answers the failure', async () => {
    const notReady = { code: 'update-not-ready', message: 'Nenhuma atualização baixada.' };
    const updates = new ScriptedMock({ install: fail(notReady) });
    expect(await new InstallHandler(new InstallService(updates)).handle({})).toStrictEqual({
      ok: false,
      error: notReady,
    });
  });

  test('[UPINSH-BUS-U03] serves the updates:install operation', () => {
    const handler = new InstallHandler(new InstallService(new ScriptedMock()));
    expect(handler.contract.channel).toBe('updates:install');
  });
});
