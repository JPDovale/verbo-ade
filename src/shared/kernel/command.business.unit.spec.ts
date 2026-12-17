import { assert, describe, expect, test } from 'vitest';
import {
  isolatedEnv,
  startSignIn,
  type CommandOutput,
  type CommandRunner,
  type RunningCommand,
  type SignInCommand,
} from './command';
import type { AppError } from './error';
import { fail, ok, type Result } from './result';

interface Call {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

/** Um CLI interativo de mentira: diz as falas a quem escuta, anota o que recebe e termina com `end`. */
function program(...lines: string[]): {
  running: RunningCommand;
  log: string[];
  end: (exit: Result<CommandOutput, AppError>) => void;
} {
  const log: string[] = [];
  const exit = Promise.withResolvers<Result<CommandOutput, AppError>>();
  return {
    running: {
      onOutput: (listener) => lines.forEach((line) => listener(line)),
      write: (text) => log.push(`write ${text}`),
      kill: () => log.push('kill'),
      exit: exit.promise,
    },
    log,
    end: exit.resolve,
  };
}

/** Um runner que anota cada programa interativo e devolve o `started`. */
function starting(started: Result<RunningCommand, AppError>): {
  runner: CommandRunner;
  calls: Call[];
} {
  const calls: Call[] = [];
  return {
    runner: {
      run: () => Promise.resolve(fail({ code: 'unscripted', message: 'Sem run.' })),
      start: (command, args, env) => {
        calls.push({ command, args, env });
        return started;
      },
    },
    calls,
  };
}

function exited(code: number, stdout: string, stderr = ''): Result<CommandOutput, AppError> {
  return ok({ code, stdout, stderr });
}

const NO_KEY = undefined;
const ENV = { PATH: '/usr/bin', TOOL_HOME: '/accounts/main' };
const URL = 'https://login.example/oauth?code=true';
const LOGIN: SignInCommand = { command: ['tool'], env: ENV, apiKey: NO_KEY, needsCode: true };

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

describe('startSignIn', () => {
  test('[CMD-BUS-U03] an account with an API key has no login and starts nothing', async () => {
    const { runner, calls } = starting(ok(program(URL).running));
    expect(await startSignIn(runner, { ...LOGIN, apiKey: 'sk-1' })).toStrictEqual({
      ok: false,
      error: { code: 'login-not-needed', message: 'Esta conta usa uma API key: não há login.' },
    });
    expect(calls).toStrictEqual([]);
  });

  test('[CMD-BUS-U04] starts the command with its arguments and the exact environment, and answers with the first URL', async () => {
    const cli = program('Abrindo o navegador…\n', `Ou abra ${URL} \n`, 'https://outra.example\n');
    const { runner, calls } = starting(ok(cli.running));
    const result = await startSignIn(runner, { ...LOGIN, command: ['tool', 'auth', 'login'] });
    assert(result.ok);
    expect({ url: result.value.url, needsCode: result.value.needsCode }).toStrictEqual({
      url: URL,
      needsCode: true,
    });
    expect(calls).toStrictEqual([{ command: 'tool', args: ['auth', 'login'], env: ENV }]);
    expect(cli.log).toStrictEqual([]);
  });

  test('[CMD-BUS-U05] a command that does not start is the failure of the runner', async () => {
    const { runner } = starting(fail({ code: 'command-failed', message: 'tool não rodou.' }));
    expect(await startSignIn(runner, LOGIN)).toStrictEqual({
      ok: false,
      error: { code: 'command-failed', message: 'tool não rodou.' },
    });
  });

  test('[CMD-BUS-U06] a CLI that exits with an error before the URL is explained by the last line of the stderr', async () => {
    const cli = program('abrindo…\n');
    cli.end(exited(1, 'abrindo…\n', 'aviso\ncancelado  \n'));
    expect(await startSignIn(starting(ok(cli.running)).runner, LOGIN)).toStrictEqual({
      ok: false,
      error: { code: 'login-failed', message: 'O login não terminou: cancelado' },
    });
  });

  test('[CMD-BUS-U07] without stderr the failure is explained with the stdout', async () => {
    const cli = program();
    cli.end(exited(2, '\nexpirou \n'));
    expect(await startSignIn(starting(ok(cli.running)).runner, LOGIN)).toStrictEqual({
      ok: false,
      error: { code: 'login-failed', message: 'O login não terminou: expirou' },
    });
  });

  test('[CMD-BUS-U08] a CLI that exits well without showing a URL did not open the login', async () => {
    const cli = program('nada a fazer\n');
    cli.end(exited(0, 'nada a fazer\n'));
    expect(await startSignIn(starting(ok(cli.running)).runner, LOGIN)).toStrictEqual({
      ok: false,
      error: { code: 'login-failed', message: 'O CLI terminou sem abrir o login.' },
    });
  });

  test('[CMD-BUS-U09] a CLI that breaks before the URL is that failure', async () => {
    const broken = { code: 'command-failed', message: 'tool não rodou: ENOENT' };
    const cli = program();
    cli.end(fail(broken));
    expect(await startSignIn(starting(ok(cli.running)).runner, LOGIN)).toStrictEqual({
      ok: false,
      error: broken,
    });
  });

  test('[CMD-BUS-U10] a URL split across pieces of the output only counts once it is whole', async () => {
    const cli = program('Abra https://cla', 'ude.ai/x\n');
    const result = await startSignIn(starting(ok(cli.running)).runner, {
      ...LOGIN,
      needsCode: false,
    });
    assert(result.ok);
    expect({ url: result.value.url, needsCode: result.value.needsCode }).toStrictEqual({
      url: 'https://claude.ai/x',
      needsCode: false,
    });
  });

  test('[CMD-BUS-U11] the answer goes to the CLI trimmed and with a newline; cancel kills it', async () => {
    const cli = program(`${URL}\n`);
    const result = await startSignIn(starting(ok(cli.running)).runner, LOGIN);
    assert(result.ok);
    result.value.answer('  abc#123 \n');
    result.value.cancel();
    expect(cli.log).toStrictEqual(['write abc#123\n', 'kill']);
  });

  test('[CMD-BUS-U12] the login is done when the CLI exits well after the URL', async () => {
    const cli = program(`${URL}\n`);
    const result = await startSignIn(starting(ok(cli.running)).runner, LOGIN);
    assert(result.ok);
    cli.end(exited(0, URL));
    expect(await result.value.done).toStrictEqual({ ok: true, value: undefined });
  });

  test('[CMD-BUS-U13] a CLI that exits with an error after the URL did not finish the login', async () => {
    const cli = program(`${URL}\n`);
    const result = await startSignIn(starting(ok(cli.running)).runner, LOGIN);
    assert(result.ok);
    cli.end(exited(1, URL, 'código inválido\n'));
    expect(await result.value.done).toStrictEqual({
      ok: false,
      error: { code: 'login-failed', message: 'O login não terminou: código inválido' },
    });
  });

  test('[CMD-BUS-U14] a CLI that breaks after the URL is the failure of the login', async () => {
    const broken = { code: 'command-failed', message: 'tool caiu.' };
    const cli = program(`${URL}\n`);
    const result = await startSignIn(starting(ok(cli.running)).runner, LOGIN);
    assert(result.ok);
    cli.end(fail(broken));
    expect(await result.value.done).toStrictEqual({ ok: false, error: broken });
  });
});

describe('startSignIn at the end of the CLI', () => {
  test('[CMD-BUS-U18] a URL without a line break counts when the CLI ends', async () => {
    const cli = program('Abra https://claude.ai/x');
    cli.end(exited(0, 'Abra https://claude.ai/x'));
    const result = await startSignIn(starting(ok(cli.running)).runner, LOGIN);
    assert(result.ok);
    expect({ url: result.value.url, needsCode: result.value.needsCode }).toStrictEqual({
      url: 'https://claude.ai/x',
      needsCode: true,
    });
    expect(await result.value.done).toStrictEqual({ ok: true, value: undefined });
  });
});

describe('startSignIn and the URL in the output', () => {
  test('[CMD-BUS-U15] the first https URL counts, ended by a space, a tab or the colors of the terminal, and the http of the localhost does not', async () => {
    const colored = program(
      'ouvindo em http://localhost:5555\n',
      `abra \u001b[1m${URL}\u001b[0m ou https://b.example\n`,
    );
    const tabbed = program(`${URL}\tdepois`);
    const first = await startSignIn(starting(ok(colored.running)).runner, LOGIN);
    const second = await startSignIn(starting(ok(tabbed.running)).runner, LOGIN);
    assert(first.ok);
    assert(second.ok);
    expect([first.value.url, second.value.url]).toStrictEqual([URL, URL]);
  });

  test('[CMD-BUS-U16] an output without an https URL did not open the login', async () => {
    const cli = program('ouvindo em http://localhost:5555 https:// fim\n');
    cli.end(exited(0, 'ouvindo em http://localhost:5555 https:// fim\n'));
    expect(await startSignIn(starting(ok(cli.running)).runner, LOGIN)).toStrictEqual({
      ok: false,
      error: { code: 'login-failed', message: 'O CLI terminou sem abrir o login.' },
    });
  });

  test('[CMD-BUS-U17] a URL that nothing ends yet may still be arriving', async () => {
    const cli = program('abra https://login.example/oauth', '?code=true\n');
    const result = await startSignIn(starting(ok(cli.running)).runner, LOGIN);
    assert(result.ok);
    expect(result.value.url).toBe(URL);
  });
});

const DEVICE_URL = 'https://login.example/device';
/** Um login por dispositivo: o código de uso único é `LETRAS-DÍGITOS`, e o prazo nunca estoura. */
const DEVICE: SignInCommand = {
  ...LOGIN,
  needsCode: false,
  userCode: { pattern: /[A-Z]+-[0-9]+/, deadline: new Promise(() => {}) },
};

describe('startSignIn with a one-time code', () => {
  test('[CMD-BUS-U19] answers with the URL and the one-time code once both are shown, and a deadline after it kills nothing', async () => {
    const deadline = Promise.withResolvers<void>();
    const cli = program(`Abra ${DEVICE_URL}\n`, 'e digite\n', '  ABCD-1234\n');
    const result = await startSignIn(starting(ok(cli.running)).runner, {
      ...DEVICE,
      userCode: { pattern: /[A-Z]+-[0-9]+/, deadline: deadline.promise },
    });
    assert(result.ok);
    expect({
      url: result.value.url,
      needsCode: result.value.needsCode,
      userCode: result.value.userCode,
    }).toStrictEqual({ url: DEVICE_URL, needsCode: false, userCode: 'ABCD-1234' });
    deadline.resolve();
    await deadline.promise;
    expect(cli.log).toStrictEqual([]);
  });

  test('[CMD-BUS-U20] the URL and the code split across pieces, with the colors of the terminal, only count once whole', async () => {
    const cli = program(
      'Abra \u001b[94mhttps://login.example/dev',
      'ice\u001b[0m\n',
      'Digite \u001b[90m(expira em 15 minutos)\u001b[0m\n   \u001b[94mABCD-12',
      '34\u001b[0m\n',
    );
    const result = await startSignIn(starting(ok(cli.running)).runner, DEVICE);
    assert(result.ok);
    expect({ url: result.value.url, userCode: result.value.userCode }).toStrictEqual({
      url: DEVICE_URL,
      userCode: 'ABCD-1234',
    });
  });

  test('[CMD-BUS-U21] a CLI that exits well after the URL and before the code did not open the login', async () => {
    const cli = program(`Abra ${DEVICE_URL}\n`);
    cli.end(exited(0, `Abra ${DEVICE_URL}\n`));
    expect(await startSignIn(starting(ok(cli.running)).runner, DEVICE)).toStrictEqual({
      ok: false,
      error: { code: 'login-failed', message: 'O CLI terminou sem abrir o login.' },
    });
  });

  test('[CMD-BUS-U22] a CLI that exits with an error after the URL and before the code is explained by its last line', async () => {
    const cli = program(`Abra ${DEVICE_URL}\n`);
    cli.end(exited(1, `Abra ${DEVICE_URL}\n`, 'sem código\n'));
    expect(await startSignIn(starting(ok(cli.running)).runner, DEVICE)).toStrictEqual({
      ok: false,
      error: { code: 'login-failed', message: 'O login não terminou: sem código' },
    });
  });

  test('[CMD-BUS-U23] a code that does not come before the deadline kills the CLI and fails the login', async () => {
    const cli = program(`Abra ${DEVICE_URL}\n`, 'aguarde\n');
    const result = await startSignIn(starting(ok(cli.running)).runner, {
      ...DEVICE,
      userCode: { pattern: /[A-Z]+-[0-9]+/, deadline: Promise.resolve() },
    });
    expect(result).toStrictEqual({
      ok: false,
      error: { code: 'login-failed', message: 'O CLI não mostrou o código a tempo.' },
    });
    expect(cli.log).toStrictEqual(['kill']);
  });

  test('[CMD-BUS-U24] without the pattern of the code, the flow has no code, even if the output shows one', async () => {
    const cli = program(`Abra ${DEVICE_URL}\n`, '  ABCD-1234\n');
    const result = await startSignIn(starting(ok(cli.running)).runner, LOGIN);
    assert(result.ok);
    expect(Object.keys(result.value)).toStrictEqual([
      'url',
      'needsCode',
      'answer',
      'cancel',
      'done',
    ]);
  });
});
