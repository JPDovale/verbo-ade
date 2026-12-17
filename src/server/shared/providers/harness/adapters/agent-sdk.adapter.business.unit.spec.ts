import type {
  HookCallbackMatcher,
  McpServerStatus,
  Options,
  PreToolUseHookInput,
  SDKMessage,
  SDKResultError,
  SDKResultSuccess,
  SDKUserMessage,
} from '@anthropic-ai/claude-agent-sdk';
import { existsSync } from 'node:fs';
import { assert, describe, expect, test } from 'vitest';
import type { CommandOutput, CommandRunner } from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Steer, Turn } from '../../../../../shared/schemas/chat.schema';
import type { Tokens } from '../../../../../shared/schemas/tokens.schema';
import type { McpServer } from '../../../../../shared/schemas/mcp.schema';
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

const SERVERS: McpServer[] = [
  { name: 'github', transport: 'stdio', command: 'npx', args: ['gh-mcp'], env: { TOKEN: 't' } },
  { name: 'docs', transport: 'http', url: 'https://docs.example/mcp', headers: { A: 'b' } },
];

const MCP_SERVERS = {
  github: { type: 'stdio', command: 'npx', args: ['gh-mcp'], env: { TOKEN: 't' } },
  docs: { type: 'http', url: 'https://docs.example/mcp', headers: { A: 'b' } },
};

/** Um `query` cuja sessão responde o estado dos servidores MCP, um relatório por pergunta. */
function reporting(...reports: McpServerStatus[][]): {
  query: AgentSdkOptions['query'];
  params: QueryParams[];
} {
  const params: QueryParams[] = [];
  let asked = 0;
  return {
    query: (input) => {
      params.push(input);
      return Object.assign(stream([]), {
        mcpServerStatus: () => {
          asked += 1;
          return Promise.resolve(reports[Math.min(asked, reports.length) - 1] ?? []);
        },
      });
    },
    params,
  };
}

/** Um `query` cuja sessão quebra ao dar o estado dos servidores MCP. */
type HookEvent = 'PreToolUse' | 'PostToolUse' | 'PostToolUseFailure';

/** O primeiro hook do evento nas opções que o adapter passou ao SDK. */
function hookOf(options: Options | undefined, event: HookEvent): HookCallbackMatcher {
  const matcher = options?.hooks?.[event]?.[0];
  assert(matcher !== undefined, `sem hook de ${event}`);
  return matcher;
}

/** Roda o callback do hook com a chamada do Bash. */
function fire(matcher: HookCallbackMatcher, input: PreToolUseHookInput): Promise<unknown> {
  const [callback] = matcher.hooks;
  assert(callback !== undefined, 'hook sem callback');
  return callback(input, input.tool_use_id, { signal: new AbortController().signal });
}

const broken: AgentSdkOptions['query'] = () =>
  Object.assign(stream([]), {
    mcpServerStatus: () => Promise.reject(new Error('CLI caiu')),
  });

function adapter(
  runner: CommandRunner,
  query: AgentSdkOptions['query'] = querying().query,
): AgentSdkAdapter {
  return new AgentSdkAdapter({
    baseEnv: BASE_ENV,
    longWait: 86_400_000,
    runner,
    query,
    binary: '/bin/claude',
  });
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

  test('[CLAUDE-BUS-U19] the e-mail of the account comes with the status, when the CLI says it', async () => {
    const { runner } = scripted(
      printing(0, '{"loggedIn":true,"authMethod":"claude.ai","email":"ana@exemplo.com"}'),
    );
    expect(await adapter(runner).status(SUBSCRIPTION)).toStrictEqual({
      ok: true,
      value: { signedIn: true, detail: 'Conectada (claude.ai).', email: 'ana@exemplo.com' },
    });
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

  test('[CLAUDE-BUS-U22] with a command queue, every Bash waits its turn before running and leaves it when it ends', async () => {
    const seen: unknown[] = [];
    const turn: Turn = {
      prompt: 'Teste',
      images: [],
      cwd: '/work',
      runtime: {
        provider: 'claude-code',
        model: 'claude-opus-5-5',
        effort: 'high',
        permissionMode: 'default',
        allowedTools: [],
        disallowedTools: [],
      },
      session: undefined,
      mcp: [],
      commands: {
        before: (command) => {
          seen.push(['before', command]);
          return Promise.resolve();
        },
        after: (id) => seen.push(['after', id]),
      },
      onStop: () => {},
      ask: () => Promise.resolve({ kind: 'permission', decision: 'deny' }),
    };
    const { query, params } = querying(STATUS, success('ok'));
    await adapter(scripted().runner, query).converse(SUBSCRIPTION, turn, () => {});
    const options = params[0]?.options;
    const pre = hookOf(options, 'PreToolUse');
    const input: PreToolUseHookInput = {
      hook_event_name: 'PreToolUse',
      session_id: 's1',
      transcript_path: '/t.jsonl',
      cwd: '/work/app',
      tool_name: 'Bash',
      tool_input: { command: 'pnpm test' },
      tool_use_id: 'toolu_1',
    };
    const answers = [await fire(pre, input), await fire(hookOf(options, 'PostToolUse'), input)];
    expect([
      answers,
      seen,
      [pre.matcher, pre.timeout],
      hookOf(options, 'PostToolUseFailure').matcher,
    ]).toStrictEqual([
      [{ continue: true }, { continue: true }],
      [
        ['before', { id: 'toolu_1', command: 'pnpm test', cwd: '/work/app' }],
        ['after', 'toolu_1'],
      ],
      ['Bash', 86_400],
      'Bash',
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
  test('[CLAUDE-BUS-U16] without a binary, runs the native binary that comes with the Agent SDK for the system the assembly reads', async () => {
    const { runner, calls } = scripted(printing(0, '{"loggedIn":false}'));
    const { query, params } = querying(success('ok'));
    const system = { platform: 'linux', arch: 'x64', executable: '' };
    const claude = new AgentSdkAdapter({
      baseEnv: {},
      longWait: 86_400_000,
      runner,
      query,
      system,
    });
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

describe('AgentSdkAdapter.tools', () => {
  test('[CLAUDE-BUS-U17] lists the tools of the MCP servers from a session that sends nothing, waiting while they connect', async () => {
    const tool = { name: 'search', description: 'Busca nos docs.' };
    const { query, params } = reporting(
      [
        { name: 'github', status: 'pending' },
        { name: 'docs', status: 'connected', tools: [tool] },
      ],
      [
        { name: 'github', status: 'failed', error: 'npx: não achou gh-mcp' },
        { name: 'docs', status: 'connected', tools: [tool, { name: 'read' }] },
        { name: 'claude.ai Gmail', status: 'needs-auth' },
        { name: 'other', status: 'disabled' },
      ],
    );
    const claude = adapter(scripted().runner, query);
    expect(await claude.tools(SUBSCRIPTION, [])).toStrictEqual({ ok: true, value: [] });
    expect(params).toStrictEqual([]);
    const disabled = reporting([{ name: 'github', status: 'disabled', tools: [{ name: 'x' }] }]);
    expect(await claude.tools(SUBSCRIPTION, SERVERS)).toStrictEqual({
      ok: true,
      value: [
        { server: 'github', status: 'failed', detail: 'npx: não achou gh-mcp', tools: [] },
        { server: 'docs', status: 'connected', tools: [tool, { name: 'read' }] },
      ],
    });
    expect(await adapter(scripted().runner, disabled.query).tools(WITH_KEY, SERVERS)).toStrictEqual(
      {
        ok: true,
        value: [
          {
            server: 'github',
            status: 'failed',
            detail: 'Desligado no Claude Code.',
            tools: [{ name: 'x' }],
          },
        ],
      },
    );
    const options = params[0]?.options;
    expect([
      options?.mcpServers,
      options?.cwd,
      options?.env,
      options?.settingSources,
    ]).toStrictEqual([MCP_SERVERS, '/accounts/main', ISOLATED, []]);
    expect(options?.abortController?.signal.aborted).toBe(true);
  });

  test('[CLAUDE-BUS-U18] a session that cannot tell the state of the MCP servers, or breaks, fails to list them', async () => {
    const { query } = querying();
    const silent = await adapter(scripted().runner, query).tools(SUBSCRIPTION, SERVERS);
    expect(silent).toStrictEqual({
      ok: false,
      error: {
        code: 'tools-unavailable',
        message: 'O Claude Code não listou os MCPs: sem estado.',
      },
    });
    expect(await adapter(scripted().runner, broken).tools(SUBSCRIPTION, SERVERS)).toStrictEqual({
      ok: false,
      error: { code: 'tools-unavailable', message: 'O Claude Code não listou os MCPs: CLI caiu' },
    });
  });
});

describe('AgentSdkAdapter.converse (session)', () => {
  test('[CLAUDE-BUS-U20] the turn hears of a new session once, as soon as a message reveals it, and never of the resumed one', async () => {
    const heard: (string | undefined)[][] = [];
    const run = (session?: string): Promise<unknown> => {
      const turn: Turn = {
        prompt: 'Oi',
        images: [],
        cwd: '/work',
        runtime: {
          provider: 'claude-code',
          model: 'claude-opus-5-5',
          effort: 'high',
          permissionMode: 'default',
          allowedTools: [],
          disallowedTools: [],
        },
        session,
        mcp: [],
        onSession: (id) => heard.push([session, id]),
        onStop: () => {},
        ask: () => Promise.resolve({ kind: 'permission', decision: 'deny' }),
      };
      const { query } = querying(STATUS, STATUS, success('ok'));
      return adapter(scripted().runner, query).converse(SUBSCRIPTION, turn, () => {});
    };
    await run();
    await run('s1');
    await run('s0');
    expect(heard).toStrictEqual([
      [undefined, 's1'],
      ['s0', 's1'],
    ]);
  });

  test('[CLAUDE-BUS-U21] outside a room the turn refuses Claude Code’s own subagents, besides what the chat refuses; a room lead keeps them for its crew', async () => {
    const turn: Turn = {
      prompt: 'Oi',
      images: [],
      cwd: '/work',
      runtime: {
        provider: 'claude-code',
        model: 'claude-opus-5-5',
        effort: 'high',
        permissionMode: 'default',
        allowedTools: [],
        disallowedTools: ['WebFetch'],
      },
      session: undefined,
      mcp: [],
      onStop: () => {},
      ask: () => Promise.resolve({ kind: 'permission', decision: 'deny' }),
    };
    const crew = [{ name: 'revisor', description: 'Revisa.', prompt: 'Revise.', model: 'sonnet' }];
    const { query, params } = querying(STATUS, success('ok'));
    await adapter(scripted().runner, query).converse(SUBSCRIPTION, turn, () => {});
    await adapter(scripted().runner, query).converse(SUBSCRIPTION, { ...turn, crew }, () => {});
    expect(params.map((one) => one.options?.disallowedTools)).toStrictEqual([
      ['WebFetch', 'Agent', 'Task', 'TaskStop'],
      ['WebFetch'],
    ]);
  });
});

/** O `steer` antes de o turno dar o dele: aceita sem fazer nada. */
const UNSTEERED: Steer = () => Promise.resolve(ok(true));

/**
 * Um turno do Claude Code que lê a primeira mensagem, recebe uma no meio (pelo `steer` que o turno
 * deu) e a lê; `stamped` diz se a resposta seguinte conta que a consumiu.
 */
function steered(stamped: boolean): {
  turn: Turn;
  query: AgentSdkOptions['query'];
  inbox: SDKUserMessage[];
  late: () => ReturnType<Steer>;
  spent: Tokens[];
} {
  const inbox: SDKUserMessage[] = [];
  const spent: Tokens[] = [];
  let steer = UNSTEERED;
  const turn: Turn = {
    prompt: 'Faça o login',
    images: [],
    cwd: '/work',
    runtime: {
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'high',
      permissionMode: 'default',
      allowedTools: [],
      disallowedTools: [],
    },
    session: undefined,
    mcp: [],
    onStop: () => {},
    onSteer: (given) => {
      steer = given;
    },
    onTokens: (tokens) => spent.push(tokens),
    ask: () => Promise.resolve({ kind: 'permission', decision: 'deny' }),
  };
  const query: AgentSdkOptions['query'] = ({ prompt }) =>
    (async function* () {
      assert(typeof prompt !== 'string', 'a entrada é uma fila');
      const reading = prompt[Symbol.asyncIterator]();
      const first: SDKUserMessage = (await reading.next()).value;
      inbox.push(first);
      yield STATUS;
      await steer({ text: 'use o banco de testes', images: [] });
      const second: SDKUserMessage = (await reading.next()).value;
      inbox.push(second);
      // Carimbada, a resposta conta que consumiu a mensagem do meio; senão, não conta nenhuma.
      const uuids = [second.uuid ?? ''].filter(() => stamped);
      yield Object.assign({}, STATUS, { user_message_uuids: uuids });
      yield success('primeiro');
      yield success('segundo');
    })();
  return { turn, query, inbox, late: () => steer({ text: 'tarde', images: [] }), spent };
}

describe('AgentSdkAdapter.converse (steer)', () => {
  test('[CLAUDE-BUS-U23] a message sent in the middle enters the input at the next step and the turn ends at the result that read it', async () => {
    const { turn, query, inbox, spent } = steered(true);
    const ended = await adapter(scripted().runner, query).converse(SUBSCRIPTION, turn, () => {});
    expect(ended).toStrictEqual({ ok: true, value: { session: 's1', ok: true } });
    expect(spent.map((one) => one.output)).toStrictEqual([1]);
    // O uuid da mensagem do meio é sorteado: o resto dela é afirmado inteiro.
    expect(inbox.map(({ uuid: _uuid, ...message }) => message)).toStrictEqual([
      {
        type: 'user',
        message: { role: 'user', content: [{ type: 'text', text: 'Faça o login' }] },
        parent_tool_use_id: null,
      },
      {
        type: 'user',
        message: { role: 'user', content: [{ type: 'text', text: 'use o banco de testes' }] },
        parent_tool_use_id: null,
        priority: 'next',
      },
    ]);
  });

  test('[CLAUDE-BUS-U24] a message the result did not read keeps the turn until the next result, with the spend of both', async () => {
    const { turn, query, spent } = steered(false);
    await adapter(scripted().runner, query).converse(SUBSCRIPTION, turn, () => {});
    expect(spent.at(-1)).toStrictEqual({
      input: { total: 2, cacheRead: 0, cacheWrite: 0 },
      output: 2,
    });
  });

  test('[CLAUDE-BUS-U25] after the turn ends a message is refused', async () => {
    const { turn, query, late } = steered(true);
    await adapter(scripted().runner, query).converse(SUBSCRIPTION, turn, () => {});
    const refused = await late();
    expect(refused).toStrictEqual(
      fail({ code: 'turn-ending', message: 'O turno já estava terminando.' }),
    );
  });
});

/** Um turno que roda sem perguntar, sem sala e sem fila de comandos. */
const FREE_TURN: Turn = {
  prompt: 'Suba o dev server',
  images: [],
  cwd: '/work',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'bypassPermissions',
    allowedTools: [],
    disallowedTools: [],
  },
  session: undefined,
  mcp: [],
  onStop: () => {},
  ask: () => Promise.resolve({ kind: 'permission', decision: 'deny' }),
};

/** A chamada do Bash com a entrada dada, como o hook a recebe. */
function bashCall(toolInput: Record<string, unknown>): PreToolUseHookInput {
  return {
    hook_event_name: 'PreToolUse',
    session_id: 's1',
    transcript_path: '/t.jsonl',
    cwd: '/work',
    tool_name: 'Bash',
    tool_input: toolInput,
    tool_use_id: 'toolu_1',
  };
}

/** O que o modelo ouve ao pedir um Bash em background. */
const REFUSED_BACKGROUND = {
  hookSpecificOutput: {
    hookEventName: 'PreToolUse',
    permissionDecision: 'deny',
    permissionDecisionReason:
      'O Bash em background está desligado no Verbo ADE: ele morreria com o turno. Para um comando que segue rodando (um dev server, um watcher, um build longo), use a ferramenta background_start do servidor verbo, e leia e pare com background_output e background_stop. Sem ela nesta conversa, rode o comando sem run_in_background.',
  },
};

describe('AgentSdkAdapter (background)', () => {
  test('[CLAUDE-BUS-U26] a Bash in the background is refused with the way of the Verbo ADE, even without the command queue; one in the foreground goes on', async () => {
    const { query, params } = querying(STATUS, success('ok'));
    await adapter(scripted().runner, query).converse(SUBSCRIPTION, FREE_TURN, () => {});
    const pre = hookOf(params[0]?.options, 'PreToolUse');
    expect([
      await fire(pre, bashCall({ command: 'pnpm dev', run_in_background: true })),
      await fire(pre, bashCall({ command: 'pnpm dev', run_in_background: false })),
      await fire(pre, bashCall({ command: 'ls' })),
      pre.matcher,
    ]).toStrictEqual([REFUSED_BACKGROUND, { continue: true }, { continue: true }, 'Bash']);
  });

  test('[CLAUDE-BUS-U27] with the command queue, a Bash in the background is refused without taking a place in it', async () => {
    const seen: string[] = [];
    const commands = {
      before: (command: { readonly command: string }) => {
        seen.push(command.command);
        return Promise.resolve();
      },
      after: () => {},
    };
    const { query, params } = querying(STATUS, success('ok'));
    await adapter(scripted().runner, query).converse(
      SUBSCRIPTION,
      { ...FREE_TURN, commands },
      () => {},
    );
    const pre = hookOf(params[0]?.options, 'PreToolUse');
    expect(
      await fire(pre, bashCall({ command: 'pnpm dev', run_in_background: true })),
    ).toStrictEqual(REFUSED_BACKGROUND);
    await fire(pre, bashCall({ command: 'pnpm test' }));
    expect(seen).toStrictEqual(['pnpm test']);
  });

  test('[CLAUDE-BUS-U28] a room lead keeps the Agent of its crew, even in the background: only the Bash goes through the hook, and nothing of the Agent is refused', async () => {
    const crew = [{ name: 'revisor', description: 'Revisa.', prompt: 'Revise.', model: 'sonnet' }];
    const { query, params } = querying(STATUS, success('ok'));
    await adapter(scripted().runner, query).converse(
      SUBSCRIPTION,
      { ...FREE_TURN, crew },
      () => {},
    );
    const options = params[0]?.options;
    expect([
      options?.disallowedTools,
      Object.keys(options?.hooks ?? {}),
      options?.hooks?.PreToolUse?.map((matcher) => matcher.matcher),
    ]).toStrictEqual([[], ['PreToolUse'], ['Bash']]);
  });
});
