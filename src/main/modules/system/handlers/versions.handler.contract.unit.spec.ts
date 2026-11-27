import { describe, expect, test } from 'vitest';
import { systemContract } from '../../../../shared/contracts/system.contract';
import { ok } from '../../../../shared/kernel/result';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FixedMock } from '../../../shared/providers/runtime/mocks/fixed.mock';
import { VersionsService } from '../services/versions.service';
import { VersionsHandler } from './versions.handler';

const handler = new VersionsHandler(
  new VersionsService(new FixedMock(ok({ electron: '44.1', chrome: '140.2', node: '24.3' }))),
);

describe('VersionsHandler (contract)', () => {
  test('[VERHND-CTR-U01] serves the versions operation of the system contract', () => {
    expect(handler.contract).toBe(systemContract.versions);
  });

  test('[VERHND-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(handler, {})).toStrictEqual({
      ok: true,
      value: { electron: '44.1', chrome: '140.2', node: '24.3' },
    });
  });
});
