import { describe, expect, test } from 'vitest';
import type { SignInFlow } from '../../../../shared/kernel/command';
import { LoginsRepository } from '../repositories/logins.repository';
import { CancelService } from './cancel.service';

/** Um login de mentira que anota, em `log`, cada vez que é cancelado (com o seu nome). */
function flow(name: string, log: string[]): SignInFlow {
  return {
    url: `https://login.example/${name}`,
    needsCode: false,
    answer: () => {},
    cancel: () => log.push(`cancel ${name}`),
    done: Promise.resolve({ ok: true, value: undefined }),
  };
}

describe('CancelService', () => {
  test('[CNCANS-BUS-U01] cancels the login of the account and forgets it', () => {
    const log: string[] = [];
    const logins = new LoginsRepository();
    const other = flow('codex', log);
    logins.save('codex-trabalho', other);
    logins.save('claude-code-pessoal', flow('claude', log));
    expect(new CancelService(logins).execute('claude-code-pessoal')).toStrictEqual({
      ok: true,
      value: { id: 'claude-code-pessoal' },
    });
    expect(log).toStrictEqual(['cancel claude']);
    expect(logins.find('claude-code-pessoal')).toBe(undefined);
    expect(logins.find('codex-trabalho')).toBe(other);
  });

  test('[CNCANS-BUS-U02] an account without a login in progress has nothing to cancel', () => {
    const log: string[] = [];
    const logins = new LoginsRepository();
    const other = flow('codex', log);
    logins.save('codex-trabalho', other);
    expect(new CancelService(logins).execute('claude-code-pessoal')).toStrictEqual({
      ok: true,
      value: { id: 'claude-code-pessoal' },
    });
    expect(log).toStrictEqual([]);
    expect(logins.find('codex-trabalho')).toBe(other);
  });
});
