import { describe, expect, test } from 'vitest';
import { codeHostContract } from '../../../../shared/contracts/code-host.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { DescribeService } from '../services/describe.service';
import { DescribeHandler } from './describe.handler';

function handler(): DescribeHandler {
  return new DescribeHandler(new DescribeService(new ScriptedMock()));
}

describe('DescribeHandler (code-host, contract)', () => {
  test('[CHDESH-CTR-U01] serves the describe operation of the code-host contract', () => {
    expect(handler().contract).toBe(codeHostContract.describe);
  });

  test('[CHDESH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(handler(), {})).toStrictEqual({
      ok: true,
      value: { id: 'github', label: 'GitHub', mcp: 'https://api.githubcopilot.com/mcp/' },
    });
  });
});
