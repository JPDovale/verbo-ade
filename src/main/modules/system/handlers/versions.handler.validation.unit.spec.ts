import { describe, expect, test } from 'vitest';
import { ok } from '../../../../shared/kernel/result';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FixedMock } from '../../../shared/providers/runtime/mocks/fixed.mock';
import { VersionsService } from '../services/versions.service';
import { VersionsHandler } from './versions.handler';

const handler = new VersionsHandler(
  new VersionsService(new FixedMock(ok({ electron: '44', chrome: '140', node: '24' }))),
);

describe('VersionsHandler (validation)', () => {
  test('[VERHND-VAL-U01] refuses an input with fields the contract does not know', async () => {
    expect(await dispatch(handler, { verbose: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "verbose"' },
    });
  });

  test('[VERHND-VAL-U02] refuses a missing input', async () => {
    expect(await dispatch(handler, null)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: '(raiz): Invalid input: expected object, received null',
      },
    });
  });
});
