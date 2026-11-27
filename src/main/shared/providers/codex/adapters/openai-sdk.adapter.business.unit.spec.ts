import type { CodexOptions, ThreadOptions } from '@openai/codex-sdk';
import { existsSync } from 'node:fs';
import { assert, describe, expect, test } from 'vitest';
import type { CommandOutput, CommandRunner } from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { OpenaiSdkAdapter, type OpenaiSdkOptions } from './openai-sdk.adapter';

interface Call {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

/** Um runner que anota cada chamada e devolve as saídas na ordem. */
function scripted(...outputs: Result<CommandOutput, AppError>[]): {
  runner: CommandRunner;
  calls: Call[];
} {
  const calls: Call[] = [];
  return {
    runner: {
      run: (command, args, env) => {
        calls.push({ command, args, env });
        return Promise.resolve(
          outputs[calls.length - 1] ?? fail({ code: 'unscripted', message: 'Sem saída.' }),
        );
      },
      start: () => fail({ code: 'unscripted', message: 'Sem programa.' }),
    },
    calls,
  };
}

/** Um runner com um CLI interativo que diz as falas `lines` e termina com `exit`. */
function starting(
  lines: readonly string[],
  exit: Promise<Result<CommandOutput, AppError>> = new Promise(() => {}),
): { runner: CommandRunner; calls: Call[] } {
  const calls: Call[] = [];
  return {
    runner: {
      run: () => Promise.resolve(fail({ code: 'unscripted', message: 'Sem saída.' })),
      start: (command, args, env) => {
        calls.push({ command, args, env });
        return ok({
          onOutput: (listener) => lines.forEach((line) => listener(line)),
          write: () => {},
          kill: () => {},
          exit,
        });
      },
    },
    calls,
  };
}

function printing(code: number, stdout: string, stderr = ''): Result<CommandOutput, AppError> {
  return ok({ code, stdout, stderr });
}

interface CodexCall {
  readonly codex: CodexOptions;
  readonly thread: ThreadOptions | undefined;
  readonly input: string;
}

/** Um `Codex` que anota as opções e o pedido de cada turno e responde com `answer`. */
function answering(answer: () => Promise<{ finalResponse: string }>): {
  codex: OpenaiSdkOptions['codex'];
  seen: CodexCall[];
} {
  const seen: CodexCall[] = [];
  const thread = (codex: CodexOptions, options: ThreadOptions | undefined): CodexThread => ({
    run: (input) => {
      seen.push({ codex, thread: options, input });
      return answer();
    },
    runStreamed: () => Promise.reject(new Error('só no chat')),
  });
  return {
    codex: (codex) => ({
      startThread: (options) => thread(codex, options),
      resumeThread: (_id, options) => thread(codex, options),
    }),
    seen,
  };
}

type CodexThread = ReturnType<ReturnType<OpenaiSdkOptions['codex']>['startThread']>;

const replying =
  (text: string): (() => Promise<{ finalResponse: string }>) =>
  () =>
    Promise.resolve({ finalResponse: text });

const unstartable: OpenaiSdkOptions['codex'] = () => ({
  startThread: () => {
    throw new Error('sem binário');
  },
  resumeThread: () => {
    throw new Error('sem binário');
  },
});

const BASE_ENV = {
  PATH: '/usr/bin',
  HOME: '/home/u',
  OPENAI_API_KEY: 'sk-app',
  OPENAI_BASE_URL: 'https://proxy',
  CODEX_HOME: '/home/u/.codex',
  EMPTY: undefined,
  MY_CODEX_NOTE: 'fica',
};

const ISOLATED = {
  PATH: '/usr/bin',
  HOME: '/home/u',
  MY_CODEX_NOTE: 'fica',
  CODEX_HOME: '/accounts/main',
};

const SUBSCRIPTION = { home: '/accounts/main', apiKey: undefined };
const WITH_KEY = { home: '/accounts/key', apiKey: 'sk-own' };
const QUESTION = { prompt: 'Quem é você?', cwd: '/work' };

function adapter(
  runner: CommandRunner,
  codex: OpenaiSdkOptions['codex'] = answering(replying('')).codex,
): OpenaiSdkAdapter {
  return new OpenaiSdkAdapter({ baseEnv: BASE_ENV, runner, codex, binary: '/bin/codex' });
}

describe('OpenaiSdkAdapter.status', () => {
  test('[CODEX-BUS-U01] asks the CLI for the status in the isolated environment of the account', async () => {
    const { runner, calls } = scripted(printing(0, 'Logged in using ChatGPT\n'));
    expect(await adapter(runner).status(SUBSCRIPTION)).toStrictEqual({
      ok: true,
      value: { signedIn: true, detail: 'Logged in using ChatGPT' },
    });
    expect(calls).toStrictEqual([
      { command: '/bin/codex', args: ['login', 'status'], env: ISOLATED },
    ]);
  });

  test('[CODEX-BUS-U02] an exit code other than zero is signed out, explained by the last line', async () => {
    const { runner } = scripted(printing(1, 'Verificando…\n', 'aviso\nNot logged in\n'));
    expect(await adapter(runner).status(SUBSCRIPTION)).toStrictEqual({
      ok: true,
      value: { signedIn: false, detail: 'Not logged in' },
    });
  });

  test('[CODEX-BUS-U03] the stderr comes after the stdout', async () => {
    const { runner } = scripted(printing(0, 'linha 1\nlinha ', 'final'));
    expect(await adapter(runner).status(SUBSCRIPTION)).toStrictEqual({
      ok: true,
      value: { signedIn: true, detail: 'linha final' },
    });
  });

  test('[CODEX-BUS-U04] a CLI that prints nothing says so', async () => {
    const { runner } = scripted(printing(1, ' \n', ''));
    expect(await adapter(runner).status(SUBSCRIPTION)).toStrictEqual({
      ok: true,
      value: { signedIn: false, detail: 'Sem resposta do Codex.' },
    });
  });

  test('[CODEX-BUS-U05] a CLI that does not run is the failure of the runner', async () => {
    const { runner } = scripted(fail({ code: 'command-failed', message: 'codex não rodou.' }));
    expect(await adapter(runner).status(SUBSCRIPTION)).toStrictEqual({
      ok: false,
      error: { code: 'command-failed', message: 'codex não rodou.' },
    });
  });

  test('[CODEX-BUS-U06] an account with an API key is signed in without running the CLI', async () => {
    const { runner, calls } = scripted();
    expect(await adapter(runner).status(WITH_KEY)).toStrictEqual({
      ok: true,
      value: { signedIn: true, detail: 'Conectada com uma API key (guardada criptografada).' },
    });
    expect(calls).toStrictEqual([]);
  });
});

describe('OpenaiSdkAdapter.login', () => {
  test('[CODEX-BUS-U07] logs in in the isolated environment, and the browser comes back by itself', async () => {
    const { runner, calls } = starting([
      'Abra https://auth.openai.com/oauth/authorize?client_id=app\n',
    ]);
    const result = await adapter(runner).login(SUBSCRIPTION);
    assert(result.ok);
    expect({ url: result.value.url, needsCode: result.value.needsCode }).toStrictEqual({
      url: 'https://auth.openai.com/oauth/authorize?client_id=app',
      needsCode: false,
    });
    expect(calls).toStrictEqual([{ command: '/bin/codex', args: ['login'], env: ISOLATED }]);
  });

  test('[CODEX-BUS-U08] a login that fails is explained', async () => {
    const { runner } = starting([], Promise.resolve(printing(1, 'Login cancelado\n')));
    expect(await adapter(runner).login(SUBSCRIPTION)).toStrictEqual({
      ok: false,
      error: { code: 'login-failed', message: 'O login não terminou: Login cancelado' },
    });
  });

  test('[CODEX-BUS-U09] an account with an API key has no login', async () => {
    const { runner, calls } = starting(['https://auth.openai.com/oauth/authorize?client_id=app']);
    expect(await adapter(runner).login(WITH_KEY)).toStrictEqual({
      ok: false,
      error: { code: 'login-not-needed', message: 'Esta conta usa uma API key: não há login.' },
    });
    expect(calls).toStrictEqual([]);
  });
});

describe('OpenaiSdkAdapter.ask', () => {
  test('[CODEX-BUS-U10] asks one turn in a read-only sandbox that never asks for approval', async () => {
    const { codex, seen } = answering(replying('Sou o Codex.'));
    expect(await adapter(scripted().runner, codex).ask(SUBSCRIPTION, QUESTION)).toStrictEqual({
      ok: true,
      value: 'Sou o Codex.',
    });
    expect(seen).toStrictEqual([
      {
        codex: { codexPathOverride: '/bin/codex', env: ISOLATED },
        thread: {
          workingDirectory: '/work',
          skipGitRepoCheck: true,
          sandboxMode: 'read-only',
          approvalPolicy: 'never',
        },
        input: 'Quem é você?',
      },
    ]);
  });

  test('[CODEX-BUS-U11] an account with an API key passes its key to the SDK', async () => {
    const { codex, seen } = answering(replying('ok'));
    await adapter(scripted().runner, codex).ask(WITH_KEY, QUESTION);
    expect(seen.map((call) => call.codex)).toStrictEqual([
      {
        codexPathOverride: '/bin/codex',
        env: {
          PATH: '/usr/bin',
          HOME: '/home/u',
          MY_CODEX_NOTE: 'fica',
          CODEX_HOME: '/accounts/key',
        },
        apiKey: 'sk-own',
      },
    ]);
  });

  test('[CODEX-BUS-U12] a turn that fails is explained', async () => {
    const { codex } = answering(() => Promise.reject(new Error('turn failed: quota')));
    expect(await adapter(scripted().runner, codex).ask(SUBSCRIPTION, QUESTION)).toStrictEqual({
      ok: false,
      error: { code: 'ask-failed', message: 'O Codex não respondeu: turn failed: quota' },
    });
  });

  test('[CODEX-BUS-U13] a failure that is not an Error is explained as text', async () => {
    const { codex } = answering(() => Promise.reject('encerrado'));
    expect(await adapter(scripted().runner, codex).ask(SUBSCRIPTION, QUESTION)).toStrictEqual({
      ok: false,
      error: { code: 'ask-failed', message: 'O Codex não respondeu: encerrado' },
    });
  });

  test('[CODEX-BUS-U14] a thread that does not start is explained', async () => {
    expect(await adapter(scripted().runner, unstartable).ask(SUBSCRIPTION, QUESTION)).toStrictEqual(
      {
        ok: false,
        error: { code: 'ask-failed', message: 'O Codex não respondeu: sem binário' },
      },
    );
  });
});

describe('OpenaiSdkAdapter binary', () => {
  test('[CODEX-BUS-U15] by default runs the native binary of the platform package', async () => {
    const { runner, calls } = scripted(printing(0, 'ok'));
    const { codex, seen } = answering(replying('ok'));
    const adapterWithDefault = new OpenaiSdkAdapter({ baseEnv: {}, runner, codex });
    await adapterWithDefault.status(SUBSCRIPTION);
    await adapterWithDefault.ask(SUBSCRIPTION, QUESTION);
    const binary = calls[0]?.command ?? '';
    expect(binary.split('/node_modules/@openai/').at(-1)).toBe(
      'codex/vendor/x86_64-unknown-linux-musl/bin/codex',
    );
    expect(existsSync(binary)).toBe(true);
    expect(seen.map((call) => call.codex.codexPathOverride)).toStrictEqual([binary]);
  });
});
