import type { SDKMessage, SDKResultError, SDKResultSuccess } from '@anthropic-ai/claude-agent-sdk';
import { existsSync } from 'node:fs';
import { assert, describe, expect, test } from 'vitest';
import type { CommandOutput, CommandRunner } from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { AgentSdkAdapter, type AgentSdkOptions } from './agent-sdk.adapter';

interface Call {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

type QueryParams = Parameters<AgentSdkOptions['query']>[0];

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

async function* stream(messages: readonly SDKMessage[]): AsyncGenerator<SDKMessage> {
  yield* messages;
}

/** Um `query` que anota os parâmetros e devolve as mensagens dadas. */
function querying(...messages: SDKMessage[]): {
  query: AgentSdkOptions['query'];
  params: QueryParams[];
} {
  const params: QueryParams[] = [];
  return {
    query: (input) => {
      params.push(input);
      return stream(messages);
    },
    params,
  };
}

const RESULT: Omit<SDKResultSuccess, 'subtype' | 'is_error' | 'result'> = {
  type: 'result',
  duration_ms: 1,
  duration_api_ms: 1,
  num_turns: 1,
  stop_reason: null,
  total_cost_usd: 0,
  usage: {
    cache_creation: { ephemeral_1h_input_tokens: 0, ephemeral_5m_input_tokens: 0 },
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
    fallback_credit: null,
    inference_geo: 'us',
    input_tokens: 1,
    iterations: [],
    output_tokens: 1,
    output_tokens_details: { thinking_tokens: 0 },
    server_tool_use: { web_fetch_requests: 0, web_search_requests: 0 },
    service_tier: 'standard',
    speed: 'standard',
  },
  modelUsage: {},
  permission_denials: [],
  uuid: '0-0-0-0-1',
  session_id: 's1',
};

function success(result: string, isError = false): SDKResultSuccess {
  return { ...RESULT, subtype: 'success', is_error: isError, result };
}

function failure(errors: string[], isError = true): SDKResultError {
  return { ...RESULT, subtype: 'error_max_turns', is_error: isError, errors };
}

const STATUS: SDKMessage = {
  type: 'system',
  subtype: 'status',
  status: 'requesting',
  uuid: '0-0-0-0-2',
  session_id: 's1',
};

const BASE_ENV = {
  PATH: '/usr/bin',
  HOME: '/home/u',
  ANTHROPIC_API_KEY: 'sk-app',
  ANTHROPIC_BASE_URL: 'https://proxy',
  CLAUDE_CONFIG_DIR: '/home/u/.claude',
  CLAUDE_CODE_USE_BEDROCK: '1',
  EMPTY: undefined,
  MY_CLAUDE_NOTE: 'fica',
};

const ISOLATED = {
  PATH: '/usr/bin',
  HOME: '/home/u',
  MY_CLAUDE_NOTE: 'fica',
  CLAUDE_CONFIG_DIR: '/accounts/main',
};

const SUBSCRIPTION = { home: '/accounts/main', apiKey: undefined };
const WITH_KEY = { home: '/accounts/key', apiKey: 'sk-own' };
const QUESTION = { prompt: 'Quem é você?', cwd: '/work' };

function adapter(
  runner: CommandRunner,
  query: AgentSdkOptions['query'] = querying().query,
): AgentSdkAdapter {
  return new AgentSdkAdapter({ baseEnv: BASE_ENV, runner, query, binary: '/bin/claude' });
}

describe('AgentSdkAdapter.status', () => {
  test('[CLAUDE-BUS-U01] asks the CLI for the status in the isolated environment of the account', async () => {
    const { runner, calls } = scripted(printing(0, '{"loggedIn":true,"authMethod":"claude.ai"}'));
    expect(await adapter(runner).status(SUBSCRIPTION)).toStrictEqual({
      ok: true,
      value: { signedIn: true, detail: 'Conectada (claude.ai).' },
    });
    expect(calls).toStrictEqual([
      { command: '/bin/claude', args: ['auth', 'status', '--json'], env: ISOLATED },
    ]);
  });

  test('[CLAUDE-BUS-U02] only loggedIn true is signed in', async () => {
    const { runner } = scripted(
      printing(0, '{"loggedIn":false}'),
      printing(0, '{"loggedIn":"true","authMethod":"x"}'),
    );
    const claude = adapter(runner);
    const signedOut = {
      ok: true,
      value: { signedIn: false, detail: 'Não conectada: faça o login.' },
    };
    expect(await claude.status(SUBSCRIPTION)).toStrictEqual(signedOut);
    expect(await claude.status(SUBSCRIPTION)).toStrictEqual(signedOut);
  });

  test('[CLAUDE-BUS-U03] an answer that is not JSON is unexpected, explained by stderr or stdout', async () => {
    const { runner } = scripted(printing(1, 'saída', 'falhou'), printing(1, 'não sei', ''));
    const claude = adapter(runner);
    expect(await claude.status(SUBSCRIPTION)).toStrictEqual({
      ok: false,
      error: {
        code: 'unexpected-output',
        message: 'O Claude Code respondeu algo inesperado: falhou',
      },
    });
    expect(await claude.status(SUBSCRIPTION)).toStrictEqual({
      ok: false,
      error: {
        code: 'unexpected-output',
        message: 'O Claude Code respondeu algo inesperado: não sei',
      },
    });
  });

  test('[CLAUDE-BUS-U04] a CLI that does not run is the failure of the runner', async () => {
    const { runner } = scripted(fail({ code: 'command-failed', message: 'claude não rodou.' }));
    expect(await adapter(runner).status(SUBSCRIPTION)).toStrictEqual({
      ok: false,
      error: { code: 'command-failed', message: 'claude não rodou.' },
    });
  });

  test('[CLAUDE-BUS-U05] an account with an API key is signed in without running the CLI', async () => {
    const { runner, calls } = scripted();
    expect(await adapter(runner).status(WITH_KEY)).toStrictEqual({
      ok: true,
      value: { signedIn: true, detail: 'Conectada com uma API key (guardada criptografada).' },
    });
    expect(calls).toStrictEqual([]);
  });
});

describe('AgentSdkAdapter.login', () => {
  test('[CLAUDE-BUS-U06] logs in with claude.ai in the isolated environment, and the page may show a code', async () => {
    const { runner, calls } = starting(['Abra https://claude.ai/oauth/authorize?code=true\n']);
    const result = await adapter(runner).login(SUBSCRIPTION);
    assert(result.ok);
    expect({ url: result.value.url, needsCode: result.value.needsCode }).toStrictEqual({
      url: 'https://claude.ai/oauth/authorize?code=true',
      needsCode: true,
    });
    expect(calls).toStrictEqual([
      { command: '/bin/claude', args: ['auth', 'login', '--claudeai'], env: ISOLATED },
    ]);
  });

  test('[CLAUDE-BUS-U07] a login that fails is explained', async () => {
    const { runner } = starting([], Promise.resolve(printing(1, '', 'cancelado\n')));
    expect(await adapter(runner).login(SUBSCRIPTION)).toStrictEqual({
      ok: false,
      error: { code: 'login-failed', message: 'O login não terminou: cancelado' },
    });
  });

  test('[CLAUDE-BUS-U08] an account with an API key has no login', async () => {
    const { runner, calls } = starting(['https://claude.ai/oauth/authorize?code=true']);
    expect(await adapter(runner).login(WITH_KEY)).toStrictEqual({
      ok: false,
      error: { code: 'login-not-needed', message: 'Esta conta usa uma API key: não há login.' },
    });
    expect(calls).toStrictEqual([]);
  });
});

describe('AgentSdkAdapter.ask', () => {
  test('[CLAUDE-BUS-U09] asks one turn without tools nor settings, in the isolated environment', async () => {
    const { query, params } = querying(STATUS, success('Sou o Claude.'));
    expect(await adapter(scripted().runner, query).ask(SUBSCRIPTION, QUESTION)).toStrictEqual({
      ok: true,
      value: 'Sou o Claude.',
    });
    expect(params).toStrictEqual([
      {
        prompt: 'Quem é você?',
        options: {
          cwd: '/work',
          env: ISOLATED,
          pathToClaudeCodeExecutable: '/bin/claude',
          settingSources: [],
          maxTurns: 1,
          allowedTools: [],
          permissionMode: 'dontAsk',
        },
      },
    ]);
  });

  test('[CLAUDE-BUS-U10] an account with an API key passes only its own key', async () => {
    const { query, params } = querying(success('ok'));
    await adapter(scripted().runner, query).ask(WITH_KEY, QUESTION);
    expect(params.map((param) => param.options?.env)).toStrictEqual([
      {
        PATH: '/usr/bin',
        HOME: '/home/u',
        MY_CLAUDE_NOTE: 'fica',
        CLAUDE_CONFIG_DIR: '/accounts/key',
        ANTHROPIC_API_KEY: 'sk-own',
      },
    ]);
  });

  test('[CLAUDE-BUS-U11] the first result is the answer', async () => {
    const { query } = querying(success('primeira'), success('segunda'));
    expect(await adapter(scripted().runner, query).ask(SUBSCRIPTION, QUESTION)).toStrictEqual({
      ok: true,
      value: 'primeira',
    });
  });

  test('[CLAUDE-BUS-U12] a success marked as error fails with its text', async () => {
    const { query } = querying(success('Credit balance is too low', true));
    expect(await adapter(scripted().runner, query).ask(SUBSCRIPTION, QUESTION)).toStrictEqual({
      ok: false,
      error: {
        code: 'ask-failed',
        message: 'O Claude Code não respondeu: Credit balance is too low',
      },
    });
  });

  test('[CLAUDE-BUS-U13] an error result fails with its errors', async () => {
    const { query } = querying(STATUS, failure(['muitos turnos', 'parou']), success('tarde'));
    expect(await adapter(scripted().runner, query).ask(SUBSCRIPTION, QUESTION)).toStrictEqual({
      ok: false,
      error: { code: 'ask-failed', message: 'O Claude Code não respondeu: muitos turnos; parou' },
    });
  });

  test('[CLAUDE-BUS-U14] a conversation without a result fails', async () => {
    const { query } = querying(STATUS);
    expect(await adapter(scripted().runner, query).ask(SUBSCRIPTION, QUESTION)).toStrictEqual({
      ok: false,
      error: { code: 'ask-failed', message: 'O Claude Code terminou sem resposta.' },
    });
  });

  test('[CLAUDE-BUS-U15] an error result is a failure even when not marked as error', async () => {
    const { query } = querying(failure(['interrompido'], false));
    expect(await adapter(scripted().runner, query).ask(SUBSCRIPTION, QUESTION)).toStrictEqual({
      ok: false,
      error: { code: 'ask-failed', message: 'O Claude Code não respondeu: interrompido' },
    });
  });
});

describe('AgentSdkAdapter binary', () => {
  test('[CLAUDE-BUS-U16] by default runs the native binary that comes with the Agent SDK', async () => {
    const { runner, calls } = scripted(printing(0, '{"loggedIn":false}'));
    const { query, params } = querying(success('ok'));
    const claude = new AgentSdkAdapter({ baseEnv: {}, runner, query });
    await claude.status(SUBSCRIPTION);
    await claude.ask(SUBSCRIPTION, QUESTION);
    const binary = calls[0]?.command ?? '';
    expect(binary.split('/node_modules/').at(-1)).toBe(
      '@anthropic-ai/claude-agent-sdk-linux-x64/claude',
    );
    expect(existsSync(binary)).toBe(true);
    expect(params.map((param) => param.options?.pathToClaudeCodeExecutable)).toStrictEqual([
      binary,
    ]);
  });
});
