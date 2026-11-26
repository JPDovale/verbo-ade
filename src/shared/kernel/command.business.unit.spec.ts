import { describe, expect, test } from 'vitest';
import { isolatedEnv, signIn, type CommandOutput, type CommandRunner } from './command';
import type { AppError } from './error';
import { fail, ok, type Result } from './result';

interface Call {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

function scripted(output: Result<CommandOutput, AppError>): {
  runner: CommandRunner;
  calls: Call[];
} {
  const calls: Call[] = [];
  return {
    runner: {
      run: (command, args, env) => {
        calls.push({ command, args, env });
        return Promise.resolve(output);
      },
    },
    calls,
  };
}

const NO_KEY = undefined;
const ENV = { PATH: '/usr/bin', TOOL_HOME: '/accounts/main' };

describe('isolatedEnv', () => {
  test('[CMD-BUS-U01] keeps the defined variables of the base that are not blocked', () => {
    expect(
      isolatedEnv(
        { PATH: '/usr/bin', TOOL_KEY: 'leak', TOOL_HOME: '/leak', EMPTY: undefined, MY_TOOL: 'x' },
        /^TOOL_/,
        {},
      ),
    ).toStrictEqual({ PATH: '/usr/bin', MY_TOOL: 'x' });
  });

  test('[CMD-BUS-U02] the variables of the account are added over the inherited ones', () => {
    expect(
      isolatedEnv({ PATH: '/usr/bin', LANG: 'C' }, /^TOOL_/, {
        TOOL_HOME: '/accounts/main',
        LANG: 'pt_BR.UTF-8',
      }),
    ).toStrictEqual({ PATH: '/usr/bin', LANG: 'pt_BR.UTF-8', TOOL_HOME: '/accounts/main' });
  });
});

describe('signIn', () => {
  test('[CMD-BUS-U03] an account with an API key has no login and runs nothing', async () => {
    const { runner, calls } = scripted(ok({ code: 0, stdout: '', stderr: '' }));
    expect(await signIn(runner, ['tool', 'login'], ENV, 'sk-1')).toStrictEqual({
      ok: false,
      error: { code: 'login-not-needed', message: 'Esta conta usa uma API key: não há login.' },
    });
    expect(calls).toStrictEqual([]);
  });

  test('[CMD-BUS-U04] runs the command with its arguments and the exact environment', async () => {
    const { runner, calls } = scripted(ok({ code: 0, stdout: 'ok', stderr: '' }));
    expect(await signIn(runner, ['tool', 'auth', 'login'], ENV, NO_KEY)).toStrictEqual({
      ok: true,
      value: 'Login concluído.',
    });
    expect(calls).toStrictEqual([{ command: 'tool', args: ['auth', 'login'], env: ENV }]);
  });

  test('[CMD-BUS-U05] a command that does not run is the failure of the runner', async () => {
    const { runner } = scripted(fail({ code: 'command-failed', message: 'tool não rodou.' }));
    expect(await signIn(runner, ['tool'], ENV, NO_KEY)).toStrictEqual({
      ok: false,
      error: { code: 'command-failed', message: 'tool não rodou.' },
    });
  });

  test('[CMD-BUS-U06] a login that exits with an error explains it with the stderr', async () => {
    const { runner } = scripted(ok({ code: 1, stdout: 'abrindo…', stderr: '  cancelado\n' }));
    expect(await signIn(runner, ['tool', 'login'], ENV, NO_KEY)).toStrictEqual({
      ok: false,
      error: { code: 'login-failed', message: 'O login não terminou: cancelado' },
    });
  });

  test('[CMD-BUS-U07] without stderr the failure is explained with the stdout', async () => {
    const { runner } = scripted(ok({ code: 2, stdout: '\nexpirou \n', stderr: '' }));
    expect(await signIn(runner, ['tool', 'login'], ENV, NO_KEY)).toStrictEqual({
      ok: false,
      error: { code: 'login-failed', message: 'O login não terminou: expirou' },
    });
  });
});
