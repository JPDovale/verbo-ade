import { describe, expect, test } from 'vitest';
import type { SignInFlow } from '../../../../shared/kernel/command';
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

describe('AnswerHandler', () => {
  test('[CNANSH-BUS-U01] hands the code to the login of the account, through the service', async () => {
    const log: string[] = [];
    const logins = new LoginsRepository();
    logins.save('claude-code-pessoal', flow(log));
    const handler = new AnswerHandler(new AnswerService(logins));
    expect(await handler.handle({ id: 'claude-code-pessoal', code: 'abc#1' })).toStrictEqual({
      ok: true,
      value: { id: 'claude-code-pessoal' },
    });
    expect(log).toStrictEqual(['answer abc#1']);
  });

  test('[CNANSH-BUS-U02] a failure of the service is the answer', async () => {
    const handler = new AnswerHandler(new AnswerService(new LoginsRepository()));
    expect(await handler.handle({ id: 'claude-code-pessoal', code: 'abc#1' })).toStrictEqual({
      ok: false,
      error: { code: 'no-login', message: 'Nenhum login em andamento nesta conta.' },
    });
  });
});
