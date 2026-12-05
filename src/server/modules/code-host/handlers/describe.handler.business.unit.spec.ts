import { describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { DescribeService } from '../services/describe.service';
import { DescribeHandler } from './describe.handler';

describe('DescribeHandler (code-host)', () => {
  test('[CHDESH-BUS-U01] answers the code host the service describes', async () => {
    const host = new ScriptedMock();
    expect(await new DescribeHandler(new DescribeService(host)).handle()).toStrictEqual({
      ok: true,
      value: { id: 'github', label: 'GitHub', mcp: 'https://api.githubcopilot.com/mcp/' },
    });
  });
});
