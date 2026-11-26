import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { FixedMock } from '../../../shared/providers/runtime/mocks/fixed.mock';
import { VersionsService } from './versions.service';

describe('VersionsService', () => {
  test('[VERSVC-BUS-U01] answers the versions of the runtime', () => {
    const runtime = new FixedMock(ok({ electron: '44', chrome: '140', node: '24' }));
    expect(new VersionsService(runtime).execute()).toStrictEqual({
      ok: true,
      value: { electron: '44', chrome: '140', node: '24' },
    });
  });

  test('[VERSVC-BUS-U02] a runtime that does not know them fails the same way', () => {
    const runtime = new FixedMock(fail({ code: 'runtime-unknown', message: 'Sem versões.' }));
    expect(new VersionsService(runtime).execute()).toStrictEqual({
      ok: false,
      error: { code: 'runtime-unknown', message: 'Sem versões.' },
    });
  });
});
