import { describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { DescribeService } from './describe.service';

describe('DescribeService (code-host)', () => {
  test('[CHDESC-BUS-U01] the code host is what its adapter declares', () => {
    const host = new ScriptedMock();
    expect(new DescribeService(host).execute()).toStrictEqual({
      ok: true,
      value: host.descriptor,
    });
  });
});
