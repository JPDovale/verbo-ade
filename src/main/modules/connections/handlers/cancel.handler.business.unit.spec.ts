import { describe, expect, test } from 'vitest';
import type { SignInFlow } from '../../../../shared/kernel/command';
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

describe('CancelHandler', () => {
  test('[CNCANH-BUS-U01] cancels the login of the account, through the service', async () => {
    const log: string[] = [];
    const logins = new LoginsRepository();
    logins.save('claude-code-pessoal', flow(log));
    const handler = new CancelHandler(new CancelService(logins));
    expect(await handler.handle({ id: 'claude-code-pessoal' })).toStrictEqual({
      ok: true,
      value: { id: 'claude-code-pessoal' },
    });
    expect(log).toStrictEqual(['cancel']);
    expect(logins.find('claude-code-pessoal')).toBe(undefined);
  });

  test('[CNCANH-BUS-U02] an account without a login in progress answers the same', async () => {
    const handler = new CancelHandler(new CancelService(new LoginsRepository()));
    expect(await handler.handle({ id: 'claude-code-pessoal' })).toStrictEqual({
      ok: true,
      value: { id: 'claude-code-pessoal' },
    });
  });
});
