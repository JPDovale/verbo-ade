import { describe, expect, test } from 'vitest';
import { updatesContract } from '../../../../shared/contracts/updates.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock } from '../../../shared/providers/updates/mocks/scripted.mock';
import { InstallService } from '../services/install.service';
import { InstallHandler } from './install.handler';

const handler = new InstallHandler(new InstallService(new ScriptedMock()));

describe('InstallHandler (updates, contract)', () => {
  test('[UPINSH-CTR-U01] serves the install operation of the updates contract', () => {
    expect(handler.contract).toBe(updatesContract.install);
  });

  test('[UPINSH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(handler, {})).toStrictEqual({ ok: true, value: { restarting: true } });
  });
});
