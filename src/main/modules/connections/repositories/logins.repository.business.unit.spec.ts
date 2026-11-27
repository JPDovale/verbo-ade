import { describe, expect, test } from 'vitest';
import type { SignInFlow } from '../../../../shared/kernel/command';
import { LoginsRepository } from './logins.repository';

/** Um login de mentira que anota, em `log`, cada vez que é cancelado (com o seu nome). */
function flow(name: string, log: string[]): SignInFlow {
  return {
    url: `https://login.example/${name}`,
    needsCode: true,
    answer: () => {},
    cancel: () => log.push(`cancel ${name}`),
    done: Promise.resolve({ ok: true, value: undefined }),
  };
}

describe('LoginsRepository', () => {
  test('[CNLOGR-BUS-U01] finds the login saved for the account, and none for another', () => {
    const log: string[] = [];
    const logins = new LoginsRepository();
    const first = flow('primeiro', log);
    logins.save('claude-code-pessoal', first);
    expect(logins.find('claude-code-pessoal')).toBe(first);
    expect(logins.find('codex-trabalho')).toBe(undefined);
    expect(log).toStrictEqual([]);
  });

  test('[CNLOGR-BUS-U02] a new login of the account cancels the previous one, and not those of other accounts', () => {
    const log: string[] = [];
    const logins = new LoginsRepository();
    const other = flow('outra', log);
    const second = flow('segundo', log);
    logins.save('codex-trabalho', other);
    logins.save('claude-code-pessoal', flow('primeiro', log));
    logins.save('claude-code-pessoal', second);
    expect(log).toStrictEqual(['cancel primeiro']);
    expect(logins.find('claude-code-pessoal')).toBe(second);
    expect(logins.find('codex-trabalho')).toBe(other);
  });

  test('[CNLOGR-BUS-U03] forgets the login of the account only while it is still that one', () => {
    const log: string[] = [];
    const logins = new LoginsRepository();
    const first = flow('primeiro', log);
    const second = flow('segundo', log);
    logins.save('claude-code-pessoal', first);
    logins.save('claude-code-pessoal', second);
    logins.forget('claude-code-pessoal', first);
    expect(logins.find('claude-code-pessoal')).toBe(second);
    logins.forget('claude-code-pessoal', second);
    expect(logins.find('claude-code-pessoal')).toBe(undefined);
    expect(log).toStrictEqual(['cancel primeiro']);
  });
});
