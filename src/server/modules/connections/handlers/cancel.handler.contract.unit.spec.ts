import { describe, expect, test } from 'vitest';
import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import type { SignInFlow } from '../../../../shared/kernel/command';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { LoginsRepository } from '../repositories/logins.repository';
import { CancelService } from '../services/cancel.service';
import { CancelHandler } from './cancel.handler';

/** Um login de mentira que anota, em `log`, o que recebe (os códigos e os cancelamentos). */
function flow(log: string[]): SignInFlow {
  return {
    url: 'https://claude.ai/oauth/authorize',
    needsCode: true,
    answer: (code) => log.push(`answer ${code}`),
    cancel: () => log.push('cancel'),
    done: Promise.resolve({ ok: true, value: undefined }),
  };
}

function handler(log: string[]): CancelHandler {
  const logins = new LoginsRepository();
  logins.save('claude-code-pessoal', flow(log));
  return new CancelHandler(new CancelService(logins));
}

describe('CancelHandler (contract)', () => {
  test('[CNCANH-CTR-U01] serves the cancel operation of the connections contract', () => {
    expect(handler([]).contract).toBe(connectionsContract.cancel);
  });

  test('[CNCANH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const log: string[] = [];
    expect(await dispatch(handler(log), { id: 'claude-code-pessoal' })).toStrictEqual({
      ok: true,
      value: { id: 'claude-code-pessoal' },
    });
    expect(log).toStrictEqual(['cancel']);
  });
});
