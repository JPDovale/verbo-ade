import { describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { FixedMock } from '../../../shared/providers/runtime/mocks/fixed.mock';
import { VersionsService } from '../services/versions.service';
import { VersionsHandler } from './versions.handler';

describe('VersionsHandler', () => {
  test('[VERHND-BUS-U01] answers the versions the service finds', async () => {
    const runtime = new FixedMock(ok({ electron: '44', chrome: '140', node: '24' }));
    const handler = new VersionsHandler(new VersionsService(runtime));
    expect(await handler.handle({})).toStrictEqual({
      ok: true,
      value: { electron: '44', chrome: '140', node: '24' },
    });
  });

  test('[VERHND-BUS-U02] serves the system:versions operation', () => {
    const handler = new VersionsHandler(
      new VersionsService(new FixedMock(ok({ electron: '', chrome: '', node: '' }))),
    );
    expect(handler.contract.channel).toBe('system:versions');
  });
});
