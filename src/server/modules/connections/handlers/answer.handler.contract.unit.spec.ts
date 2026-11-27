import { describe, expect, test } from 'vitest';
import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import type { SignInFlow } from '../../../../shared/kernel/command';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { LoginsRepository } from '../repositories/logins.repository';
import { AnswerService } from '../services/answer.service';
import { AnswerHandler } from './answer.handler';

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

function handler(log: string[]): AnswerHandler {
  const logins = new LoginsRepository();
  logins.save('claude-code-pessoal', flow(log));
  return new AnswerHandler(new AnswerService(logins));
}

describe('AnswerHandler (contract)', () => {
  test('[CNANSH-CTR-U01] serves the answer operation of the connections contract', () => {
    expect(handler([]).contract).toBe(connectionsContract.answer);
  });

  test('[CNANSH-CTR-U02] what comes back through the IPC is the output of the contract, and the code arrives trimmed', async () => {
    const log: string[] = [];
    expect(
      await dispatch(handler(log), { id: 'claude-code-pessoal', code: '  abc#1 \n' }),
    ).toStrictEqual({
      ok: true,
      value: { id: 'claude-code-pessoal' },
    });
    expect(log).toStrictEqual(['answer abc#1']);
  });
});
