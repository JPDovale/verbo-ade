import { describe, expect, test } from 'vitest';
import type { SignInFlow } from '../../../../shared/kernel/command';
import { LoginsRepository } from '../repositories/logins.repository';
import { AnswerService } from './answer.service';

/** Um login de mentira que anota, em `log`, cada código que recebe (com o seu nome). */
function flow(name: string, log: string[]): SignInFlow {
  return {
    url: `https://login.example/${name}`,
    needsCode: true,
    answer: (code) => log.push(`${name} ${code}`),
    cancel: () => log.push(`cancel ${name}`),
    done: Promise.resolve({ ok: true, value: undefined }),
  };
}

describe('AnswerService', () => {
  test('[CNANSS-BUS-U01] hands the code to the login of the account, as it came', () => {
    const log: string[] = [];
    const logins = new LoginsRepository();
    logins.save('codex-trabalho', flow('codex', log));
    logins.save('claude-code-pessoal', flow('claude', log));
    expect(new AnswerService(logins).execute('claude-code-pessoal', ' abc#1 ')).toStrictEqual({
      ok: true,
      value: { id: 'claude-code-pessoal' },
    });
    expect(log).toStrictEqual(['claude  abc#1 ']);
  });

  test('[CNANSS-BUS-U02] an account without a login in progress has nothing to answer', () => {
    const log: string[] = [];
    const logins = new LoginsRepository();
    logins.save('codex-trabalho', flow('codex', log));
    expect(new AnswerService(logins).execute('claude-code-pessoal', 'abc')).toStrictEqual({
      ok: false,
      error: { code: 'no-login', message: 'Nenhum login em andamento nesta conta.' },
    });
    expect(log).toStrictEqual([]);
  });
});
