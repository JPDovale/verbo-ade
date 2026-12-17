import type {
  SDKAssistantMessage,
  SDKControlGetUsageResponse,
  SDKPartialAssistantMessage,
  SDKMessage,
  SDKResultError,
  SDKResultSuccess,
  SDKUserMessage,
} from '@anthropic-ai/claude-agent-sdk';
import { assert, describe, expect, test } from 'vitest';
import { z } from 'zod';
import type { CommandOutput, CommandRunner } from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, type Result } from '../../../../../shared/kernel/result';
import type { Turn, TurnEvent } from '../../../../../shared/schemas/chat.schema';
import type { McpServer } from '../../../../../shared/schemas/mcp.schema';
import { AgentSdkAdapter, type AgentSdkOptions } from './agent-sdk.adapter';
import {
  harnessDescriptorSchema,
  translate,
  unfit,
} from '../../../../../shared/schemas/harness.schema';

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

type AssistantContent = SDKAssistantMessage['message']['content'];
type UserContent = SDKUserMessage['message']['content'];

/** Uma mensagem do assistente com os blocos dados. */
function assistant(content: AssistantContent): SDKAssistantMessage {
  return {
    type: 'assistant',
    message: {
      id: 'msg-1',
      container: null,
      content,
      context_management: null,
      diagnostics: null,
      model: 'claude-opus-5-5',
      role: 'assistant',
      stop_details: null,
      stop_reason: null,
      stop_sequence: null,
      type: 'message',
      usage: RESULT.usage,
    },
    parent_tool_use_id: null,
    uuid: '0-0-0-0-3',
    session_id: 's1',
  };
}

/** Uma mensagem do usuário que o CLI acrescenta (os resultados das ferramentas). */
function user(content: UserContent): SDKUserMessage {
  return {
    type: 'user',
    message: { role: 'user', content },
    parent_tool_use_id: null,
    session_id: 's1',
  };
}

const RUNTIME = {
  provider: 'claude-code' as const,
  model: 'claude-opus-5-5',
  effort: 'xhigh' as const,
  permissionMode: 'default' as const,
  allowedTools: ['Read'],
  disallowedTools: ['Bash'],
};

/** Um turno de chat; `stops` recebe a função de interromper que o adapter entrega. */
function turnOf(overrides: Partial<Turn> = {}, stops: (() => void)[] = []): Turn {
  return {
    prompt: 'Liste os arquivos',
    images: [],
    cwd: '/work',
    runtime: RUNTIME,
    session: undefined,
    mcp: [],
    onStop: (stop) => stops.push(stop),
    ask: () => Promise.resolve({ kind: 'permission', decision: 'deny' }),
    ...overrides,
  };
}

const SERVERS: McpServer[] = [
  { name: 'github', transport: 'stdio', command: 'npx', args: ['gh-mcp'], env: { TOKEN: 't' } },
  { name: 'docs', transport: 'http', url: 'https://docs.example/mcp', headers: { A: 'b' } },
];

const MCP_SERVERS = {
  github: { type: 'stdio', command: 'npx', args: ['gh-mcp'], env: { TOKEN: 't' } },
  docs: { type: 'http', url: 'https://docs.example/mcp', headers: { A: 'b' } },
};

/** Um pedaço do stream de uma resposta. */
function piece(event: SDKPartialAssistantMessage['event']): SDKPartialAssistantMessage {
  return {
    type: 'stream_event',
    event,
    parent_tool_use_id: null,
    uuid: '0-0-0-0-9',
    session_id: 's1',
  };
}

const breaking: AgentSdkOptions['query'] = () => {
  throw new Error('CLI sumiu');
};

/** Os eventos de um turno cuja sessão diz a janela assim (ou falha ao dizer). */
async function windowTurn(getContextUsage: () => Promise<unknown>): Promise<TurnEvent[]> {
  const emitted: TurnEvent[] = [];
  const query: AgentSdkOptions['query'] = () =>
    Object.assign(stream([assistant([]), success('ok')]), { getContextUsage });
  await adapter(scripted().runner, query).converse(SUBSCRIPTION, turnOf(), (event) =>
    emitted.push(event),
  );
  return emitted;
}

/** Uma resposta do modelo que ocupa a janela com estes tokens de entrada (e 1 de saída). */
function answering(input: number, parent: string | null = null): SDKAssistantMessage {
  const message = assistant([]);
  return {
    ...message,
    message: { ...message.message, usage: { ...RESULT.usage, input_tokens: input } },
    parent_tool_use_id: parent,
  };
}

describe('AgentSdkAdapter.converse (contract)', () => {
  test('[CLAUDE-CTR-U01] runs the turn with the model, effort and permissions of the chat and translates each message', async () => {
    const { query, params } = querying(
      STATUS,
      assistant([
        { type: 'thinking', thinking: 'Vou listar.', signature: 'sig' },
        { type: 'text', text: 'Listando.', citations: null },
        { type: 'tool_use', id: 'tu1', name: 'Bash', input: { command: 'ls -la' } },
      ]),
      user([{ type: 'tool_result', tool_use_id: 'tu1', content: 'a.txt\nb.txt' }]),
      success('Pronto.'),
    );
    const emitted: TurnEvent[] = [];
    const image = {
      path: '/chat/attachments/a.png',
      mediaType: 'image/png' as const,
      data: 'AA==',
    };
    const outcome = await adapter(scripted().runner, query).converse(
      SUBSCRIPTION,
      turnOf({ images: [image] }),
      (event) => emitted.push(event),
    );
    expect(outcome).toStrictEqual({ ok: true, value: { session: 's1', ok: true } });
    const {
      abortController: _controller,
      canUseTool: permit,
      hooks,
      ...options
    } = params[0]?.options ?? {};
    expect(typeof permit).toBe('function');
    // Os hooks do Bash: recusam o Bash em background (sem a fila de comandos, só isso).
    expect(Object.keys(hooks ?? {})).toStrictEqual([
      'PreToolUse',
      'PostToolUse',
      'PostToolUseFailure',
    ]);
    expect(options).toStrictEqual({
      cwd: '/work',
      env: ISOLATED,
      pathToClaudeCodeExecutable: '/bin/claude',
      settingSources: [],
      model: 'claude-opus-5-5',
      effort: 'xhigh',
      permissionMode: 'default',
      allowedTools: ['Read'],
      disallowedTools: ['Bash', 'Agent', 'Task', 'TaskStop'],
      includePartialMessages: true,
    });
    const prompt = params[0]?.prompt;
    assert(typeof prompt === 'object', 'o chat manda as mensagens, não um texto');
    const messages = prompt[Symbol.asyncIterator]();
    expect((await messages.next()).value?.message).toStrictEqual({
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AA==' } },
        { type: 'text', text: 'Liste os arquivos' },
      ],
    });
    expect(await messages.next()).toStrictEqual({ done: true, value: undefined });
    expect(emitted).toStrictEqual([
      { type: 'usage', used: 2, live: true },
      { type: 'reasoning', text: 'Vou listar.' },
      { type: 'text', text: 'Listando.' },
      { type: 'tool', call: 'tu1', name: 'Bash', input: 'ls -la' },
      { type: 'result', call: 'tu1', ok: true, summary: 'a.txt', output: 'a.txt\nb.txt' },
      { type: 'usage', used: 2 },
    ]);
  });

  test('[CLAUDE-CTR-U02] resumes the session, a bypass is allowed explicitly, and an error result fails the turn', async () => {
    const { query, params } = querying(
      assistant([
        { type: 'tool_use', id: 'tu2', name: 'Read', input: { file_path: '/work/a.txt' } },
        { type: 'tool_use', id: 'tu3', name: 'Other', input: { size: 2 } },
      ]),
      user([
        {
          type: 'tool_result',
          tool_use_id: 'tu2',
          is_error: true,
          content: [
            { type: 'text', text: 'linha 1' },
            { type: 'text', text: 'linha 2' },
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'BB==' } },
            { type: 'image', source: { type: 'url', url: 'https://img' } },
          ],
        },
        { type: 'text', text: 'ignorado' },
      ]),
      user('texto solto'),
      failure(['max turns']),
    );
    const emitted: TurnEvent[] = [];
    const outcome = await adapter(scripted().runner, query).converse(
      WITH_KEY,
      turnOf({ session: 's0', runtime: { ...RUNTIME, permissionMode: 'bypassPermissions' } }),
      (event) => emitted.push(event),
    );
    expect(outcome).toStrictEqual({ ok: true, value: { session: 's1', ok: false } });
    expect([
      params[0]?.options?.resume,
      params[0]?.options?.permissionMode,
      params[0]?.options?.allowDangerouslySkipPermissions,
    ]).toStrictEqual(['s0', 'bypassPermissions', true]);
    expect(emitted).toStrictEqual([
      { type: 'usage', used: 2, live: true },
      { type: 'tool', call: 'tu2', name: 'Read', input: '/work/a.txt' },
      { type: 'tool', call: 'tu3', name: 'Other', input: '{"size":2}' },
      { type: 'result', call: 'tu2', ok: false, summary: 'linha 1', output: 'linha 1\nlinha 2' },
      { type: 'image', mediaType: 'image/png', data: 'BB==' },
      { type: 'usage', used: 2 },
      { type: 'error', message: 'max turns' },
    ]);
  });

  test('[CLAUDE-CTR-U03] a success marked as error is an error, and no result fails the turn', async () => {
    const marked: TurnEvent[] = [];
    const flagged = await adapter(
      scripted().runner,
      querying(success('recusado', true)).query,
    ).converse(SUBSCRIPTION, turnOf(), (event) => marked.push(event));
    const silent = await adapter(scripted().runner, querying(STATUS).query).converse(
      SUBSCRIPTION,
      turnOf({ session: 's7' }),
      () => {},
    );
    expect(flagged).toStrictEqual({ ok: true, value: { session: 's1', ok: false } });
    expect(marked).toStrictEqual([{ type: 'error', message: 'recusado' }]);
    expect(silent).toStrictEqual({ ok: true, value: { session: 's1', ok: false } });
  });

  test('[CLAUDE-CTR-U04] a conversation that breaks, or a runtime of another provider, is a failure to converse', async () => {
    expect(
      await adapter(scripted().runner, breaking).converse(SUBSCRIPTION, turnOf(), () => {}),
    ).toStrictEqual({
      ok: false,
      error: { code: 'converse-failed', message: 'O Claude Code parou: CLI sumiu' },
    });
    const codex = {
      provider: 'codex' as const,
      model: 'gpt-5.5',
      reasoningEffort: 'low' as const,
      approvalPolicy: 'never' as const,
      sandbox: 'read-only' as const,
    };
    expect(
      await adapter(scripted().runner).converse(SUBSCRIPTION, turnOf({ runtime: codex }), () => {}),
    ).toStrictEqual({
      ok: false,
      error: { code: 'wrong-provider', message: 'Este chat roda no codex, não no Claude Code.' },
    });
  });

  test('[CLAUDE-CTR-U05] stopping aborts the turn, which ends without being a failure', async () => {
    const stops: (() => void)[] = [];
    const seen: (AbortController | undefined)[] = [];
    const query: AgentSdkOptions['query'] = (input) => {
      seen.push(input.options?.abortController);
      stops.forEach((stop) => stop());
      throw new Error('aborted');
    };
    const outcome = await adapter(scripted().runner, query).converse(
      SUBSCRIPTION,
      turnOf({ session: 's3' }, stops),
      () => {},
    );
    expect(outcome).toStrictEqual({ ok: true, value: { session: 's3', ok: false } });
    expect(seen.map((controller) => controller?.signal.aborted)).toStrictEqual([true]);
  });

  test('[CLAUDE-CTR-U06] streams the text of the open block as it arrives, block by block, and the context window at the end', async () => {
    const window = {
      inputTokens: 10,
      outputTokens: 5,
      cacheReadInputTokens: 0,
      cacheCreationInputTokens: 0,
      webSearchRequests: 0,
      costUSD: 0,
      contextWindow: 200_000,
      maxOutputTokens: 32_000,
    };
    const { query } = querying(
      piece({
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'thinking_delta', thinking: 'Pen', estimated_tokens: null },
      }),
      piece({
        type: 'content_block_delta',
        index: 0,
        delta: { type: 'thinking_delta', thinking: 'so', estimated_tokens: null },
      }),
      piece({
        type: 'content_block_start',
        index: 1,
        content_block: { type: 'text', text: '', citations: null },
      }),
      piece({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Ol' } }),
      piece({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'á' } }),
      assistant([{ type: 'text', text: 'Olá', citations: null }]),
      { ...success('Olá'), modelUsage: { 'claude-opus-5-5': window } },
    );
    const emitted: TurnEvent[] = [];
    await adapter(scripted().runner, query).converse(SUBSCRIPTION, turnOf(), (event) =>
      emitted.push(event),
    );
    expect(emitted).toStrictEqual([
      { type: 'partial', kind: 'reasoning', text: 'Pen' },
      { type: 'partial', kind: 'reasoning', text: 'Penso' },
      { type: 'partial', kind: 'text', text: 'Ol' },
      { type: 'partial', kind: 'text', text: 'Olá' },
      { type: 'usage', used: 2, live: true },
      { type: 'text', text: 'Olá' },
      { type: 'usage', used: 2, limit: 200_000 },
    ]);
  });

  test('[CLAUDE-CTR-U07] reads the usage of the plan from a session that sends nothing, and closes it', async () => {
    const params: QueryParams[] = [];
    const report: SDKControlGetUsageResponse = {
      session: {
        total_cost_usd: 0,
        total_api_duration_ms: 0,
        total_duration_ms: 0,
        total_lines_added: 0,
        total_lines_removed: 0,
        model_usage: {},
      },
      subscription_type: 'max',
      rate_limits_available: true,
      rate_limits: {
        five_hour: { utilization: 40, resets_at: '2026-11-27T15:00:00.000Z' },
        seven_day: { utilization: 100, resets_at: null },
        seven_day_opus: { utilization: null, resets_at: null },
        seven_day_sonnet: null,
      },
      behaviors: null,
    };
    const asked: unknown[] = [];
    const query: AgentSdkOptions['query'] = (input) => {
      params.push(input);
      return Object.assign(stream([]), {
        usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET: (options?: unknown) => {
          asked.push(options);
          return Promise.resolve(report);
        },
      });
    };
    expect(await adapter(scripted().runner, query).usage(SUBSCRIPTION)).toStrictEqual({
      ok: true,
      value: {
        status: 'limited',
        plan: 'max',
        windows: [
          { kind: 'session', used: 40, resetsAt: '2026-11-27T15:00:00.000Z' },
          { kind: 'weekly', used: 100 },
        ],
      },
    });
    expect(asked).toStrictEqual([{ skipBehaviors: true }]);
    expect(params[0]?.options?.abortController?.signal.aborted).toBe(true);
    expect(params[0]?.options?.env).toStrictEqual(ISOLATED);
  });

  test('[CLAUDE-CTR-U08] an API key has no plan limits; a session that cannot read the usage fails', async () => {
    const { query, params } = querying();
    const claude = adapter(scripted().runner, query);
    expect(await claude.usage(WITH_KEY)).toStrictEqual({
      ok: true,
      value: { status: 'ok', windows: [], detail: 'API key: sem limites de plano.' },
    });
    expect(params).toStrictEqual([]);
    expect(await claude.usage(SUBSCRIPTION)).toStrictEqual({
      ok: false,
      error: { code: 'usage-unavailable', message: 'Este Claude Code não dá o uso.' },
    });
  });

  test('[CLAUDE-CTR-U09] gives the turn the MCP servers of the account, by name, in the shape of the SDK', async () => {
    const { query, params } = querying(success('ok'));
    await adapter(scripted().runner, query).converse(
      SUBSCRIPTION,
      turnOf({ mcp: SERVERS }),
      () => {},
    );
    expect(params[0]?.options?.mcpServers).toStrictEqual(MCP_SERVERS);
  });

  test('[CLAUDE-CTR-U10] adds the instructions to the prompt of Claude Code and hands the lead the agents of the room', async () => {
    const { query, params } = querying(success('ok'));
    const crew = [
      { name: 'escritor', description: 'Escreve.', prompt: 'Escreva.', model: 'sonnet' },
    ];
    await adapter(scripted().runner, query).converse(
      SUBSCRIPTION,
      turnOf({ instructions: 'Lidere a sala.', crew }),
      () => {},
    );
    const options = params[0]?.options;
    expect([options?.systemPrompt, options?.agents, options?.mcpServers]).toStrictEqual([
      { type: 'preset', preset: 'claude_code', append: 'Lidere a sala.' },
      { escritor: { description: 'Escreve.', prompt: 'Escreva.', model: 'sonnet' } },
      undefined,
    ]);
  });

  test('[CLAUDE-CTR-U11] a chat that delegates gets the server of the app, whose delegate tool runs without asking', async () => {
    const { query, params } = querying(success('ok'));
    const calls = { description: 'Passa tarefas.', start: () => Promise.resolve('passada') };
    await adapter(scripted().runner, query).converse(
      SUBSCRIPTION,
      turnOf({ mcp: SERVERS, calls }),
      () => {},
    );
    const options = params[0]?.options;
    expect(Object.keys(options?.mcpServers ?? {})).toStrictEqual(['github', 'docs', 'verbo']);
    expect([options?.mcpServers?.['verbo']?.type, options?.allowedTools]).toStrictEqual([
      'sdk',
      ['Read', 'mcp__verbo__delegate'],
    ]);
  });

  test('[CLAUDE-CTR-U12] the other tools of the app go to the same server and also run without asking, with or without delegate', async () => {
    const { query, params } = querying(success('ok'));
    const calls = { description: 'Passa tarefas.', start: () => Promise.resolve('passada') };
    const tools = [
      {
        name: 'run_tests',
        description: 'Roda os testes.',
        input: z.object({ suites: z.array(z.string()).optional() }),
        start: () => Promise.resolve('passou'),
      },
    ];
    const claude = adapter(scripted().runner, query);
    await claude.converse(SUBSCRIPTION, turnOf({ tools }), () => {});
    await claude.converse(SUBSCRIPTION, turnOf({ calls, tools }), () => {});
    const [alone, both] = params.map((param) => param.options);
    expect(Object.keys(alone?.mcpServers ?? {})).toStrictEqual(['verbo']);
    expect([alone?.mcpServers?.['verbo']?.type, alone?.allowedTools]).toStrictEqual([
      'sdk',
      ['Read', 'mcp__verbo__run_tests'],
    ]);
    expect(both?.allowedTools).toStrictEqual([
      'Read',
      'mcp__verbo__delegate',
      'mcp__verbo__run_tests',
    ]);
  });

  test('[CLAUDE-CTR-U13] at the end of the turn the window comes from the /context of the session, by parts; while it is read the input stays open', async () => {
    const asked: unknown[] = [];
    let open = false;
    const report = {
      totalTokens: 41_000,
      rawMaxTokens: 200_000,
      categories: [
        { id: 'system_prompt', name: 'System prompt', tokens: 3000, kind: 'used' },
        { id: 'system_tools', name: 'System tools', tokens: 12_000, kind: 'used' },
        { id: 'mcp_tools', name: 'MCP tools', tokens: 4000, kind: 'used' },
        { id: 'mcp_tools_deferred', name: 'MCP tools (deferred)', tokens: 9000, kind: 'deferred' },
        { id: 'memory_files', name: 'Memory files', tokens: 2000, kind: 'used' },
        { id: 'messages', name: 'Messages', tokens: 19_999.6, kind: 'used' },
        { name: 'Something new', tokens: 1, kind: 'used' },
        { id: 'autocompact_buffer', name: 'Autocompact buffer', tokens: 33_000, kind: 'buffer' },
        { id: 'free_space', name: 'Free space', tokens: 126_000, kind: 'free' },
      ],
    };
    const query: AgentSdkOptions['query'] = (input) => {
      const prompt = input.prompt;
      assert(typeof prompt === 'object', 'o chat manda as mensagens');
      const messages = prompt[Symbol.asyncIterator]();
      return Object.assign(stream([assistant([]), success('ok')]), {
        getContextUsage: async (options?: unknown) => {
          asked.push(options);
          await messages.next();
          const after = messages.next();
          // Uma entrada já fechada termina em poucas voltas da fila de microtarefas.
          const later = Array.from({ length: 20 }).reduce<Promise<boolean>>(
            (turn) => turn.then(() => true),
            Promise.resolve(true),
          );
          open = await Promise.race([after.then(() => false), later]);
          return report;
        },
      });
    };
    const emitted: TurnEvent[] = [];
    await adapter(scripted().runner, query).converse(SUBSCRIPTION, turnOf(), (event) =>
      emitted.push(event),
    );
    expect(asked).toStrictEqual([{ detail: 'summary' }]);
    expect(open).toBe(true);
    expect(emitted).toStrictEqual([
      { type: 'usage', used: 2, live: true },
      {
        type: 'usage',
        used: 41_000,
        limit: 200_000,
        parts: [
          { part: 'system', tokens: 15_001 },
          { part: 'mcp', tokens: 4000 },
          { part: 'memory', tokens: 2000 },
          { part: 'messages', tokens: 20_000 },
          { part: 'buffer', tokens: 33_000 },
        ],
      },
    ]);
  });

  test('[CLAUDE-CTR-U14] a session that cannot tell the window, or breaks telling it, leaves what the last answer counted', async () => {
    const counted = [
      { type: 'usage', used: 2, live: true },
      { type: 'usage', used: 2 },
    ];
    expect(await windowTurn(() => Promise.reject(new Error('CLI caiu')))).toStrictEqual(counted);
    expect(await windowTurn(() => Promise.resolve({ totalTokens: 'muitos' }))).toStrictEqual(
      counted,
    );
  });

  test('[CLAUDE-CTR-U15] during the turn, each answer of the model whose total moved at least 2000 tokens is a live reading; those of a subagent do not count', async () => {
    const { query } = querying(
      answering(1000),
      answering(2500),
      answering(9000, 'tu1'),
      answering(3100),
      answering(3500),
      success('ok'),
    );
    const emitted: TurnEvent[] = [];
    await adapter(scripted().runner, query).converse(SUBSCRIPTION, turnOf(), (event) =>
      emitted.push(event),
    );
    expect(emitted).toStrictEqual([
      { type: 'usage', used: 1001, live: true },
      { type: 'usage', used: 3101, live: true },
      { type: 'usage', used: 3501 },
    ]);
  });

  test('[CLAUDE-CTR-U16] declares itself as claude-code, in the shape of the harness schema, and its own default runtime fits it', () => {
    const { descriptor } = adapter(scripted().runner);
    expect(harnessDescriptorSchema.parse(descriptor)).toStrictEqual(descriptor);
    expect([descriptor.id, descriptor.label, descriptor.defaultModel]).toStrictEqual([
      'claude-code',
      'Claude Code',
      'claude-opus-5-5',
    ]);
    expect(descriptor.shell).toStrictEqual(['Bash']);
    const runtime = translate(descriptor, {
      model: 'claude-opus-5-5',
      effort: 'high',
      autonomy: 'ask',
    });
    expect(unfit([descriptor], runtime)).toBe(undefined);
    expect(runtime).toStrictEqual({
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'high',
      permissionMode: 'default',
      allowedTools: [],
      disallowedTools: [],
    });
  });
});
