import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { DescribeService } from '../services/describe.service';
import { DescribeHandler } from './describe.handler';

describe('DescribeHandler (code-host, validation)', () => {
  test('[CHDESH-VAL-U01] refuses an input with fields the contract does not know', async () => {
    const handler = new DescribeHandler(new DescribeService(new ScriptedMock()));
    expect(await dispatch(handler, { id: 'github' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "id"' },
    });
  });
});
