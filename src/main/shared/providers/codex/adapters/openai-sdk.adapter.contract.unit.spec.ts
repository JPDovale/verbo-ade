import type { CodexOptions, Input, ThreadEvent, ThreadOptions } from '@openai/codex-sdk';
import { describe, expect, test } from 'vitest';
import type { CommandOutput, CommandRunner } from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, type Result } from '../../../../../shared/kernel/result';
import type { Turn, TurnEvent } from '../../../../../shared/schemas/chat.schema';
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

interface StreamCall {
  readonly codex: CodexOptions;
  readonly resumed: string | undefined;
  readonly thread: ThreadOptions | undefined;
  readonly input: Input;
}

async function* emitting(events: readonly ThreadEvent[]): AsyncIterable<ThreadEvent> {
  yield* events;
}

type Streamed = () => Promise<{ events: AsyncIterable<ThreadEvent> }>;

const events =
  (...items: readonly ThreadEvent[]): Streamed =>
  () =>
    Promise.resolve({ events: emitting(items) });

/** Um `Codex` cujo turno do chat responde com `respond` (os eventos, ou uma falha). */
function streaming(respond: Streamed): {
  codex: OpenaiSdkOptions['codex'];
  seen: StreamCall[];
  signals: (AbortSignal | undefined)[];
} {
  const seen: StreamCall[] = [];
  const signals: (AbortSignal | undefined)[] = [];
  const thread = (
    codex: CodexOptions,
    resumed: string | undefined,
    options: ThreadOptions | undefined,
  ): CodexThread => ({
    run: () => Promise.reject(new Error('só no teste')),
    runStreamed: (input, turn) => {
      seen.push({ codex, resumed, thread: options, input });
      signals.push(turn?.signal);
      return respond();
    },
  });
  return {
    codex: (codex) => ({
      startThread: (options) => thread(codex, undefined, options),
      resumeThread: (id, options) => thread(codex, id, options),
    }),
    seen,
    signals,
  };
}

const replying =
  (text: string): (() => Promise<{ finalResponse: string }>) =>
  () =>
    Promise.resolve({ finalResponse: text });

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
function adapter(
  runner: CommandRunner,
  codex: OpenaiSdkOptions['codex'] = answering(replying('')).codex,
): OpenaiSdkAdapter {
  return new OpenaiSdkAdapter({ baseEnv: BASE_ENV, runner, codex, binary: '/bin/codex' });
}

const RUNTIME = {
  provider: 'codex' as const,
  model: 'gpt-6.2-sol',
  reasoningEffort: 'xhigh' as const,
  approvalPolicy: 'on-request' as const,
  sandbox: 'read-only' as const,
};

/** Um turno de chat; `stops` recebe a função de interromper que o adapter entrega. */
function turnOf(overrides: Partial<Turn> = {}, stops: (() => void)[] = []): Turn {
  return {
    prompt: 'Liste os arquivos',
    images: [],
    cwd: '/work',
    runtime: RUNTIME,
    session: undefined,
    onStop: (stop) => stops.push(stop),
    ...overrides,
  };
}

const LS = { id: 'c1', type: 'command_execution' as const, command: 'ls' };

describe('OpenaiSdkAdapter.converse (contract)', () => {
  test('[CODEX-CTR-U01] starts a thread with the model, effort and permissions of the chat and translates each event', async () => {
    const { codex, seen } = streaming(
      events(
        { type: 'thread.started', thread_id: 'th-1' },
        { type: 'turn.started' },
        { type: 'item.started', item: { ...LS, aggregated_output: '', status: 'in_progress' } },
        {
          type: 'item.completed',
          item: { ...LS, aggregated_output: 'a.txt\nb.txt\n', exit_code: 0, status: 'completed' },
        },
        {
          type: 'item.completed',
          item: { id: 'm1', type: 'agent_message', text: 'Dois arquivos.' },
        },
      ),
    );
    const emitted: TurnEvent[] = [];
    const image = {
      path: '/chat/attachments/a.png',
      mediaType: 'image/png' as const,
      data: 'AA==',
    };
    const outcome = await adapter(scripted().runner, codex).converse(
      SUBSCRIPTION,
      turnOf({ images: [image] }),
      (event) => emitted.push(event),
    );
    expect(outcome).toStrictEqual({ ok: true, value: { session: 'th-1', ok: true } });
    expect(seen).toStrictEqual([
      {
        codex: { codexPathOverride: '/bin/codex', env: ISOLATED },
        resumed: undefined,
        thread: {
          workingDirectory: '/work',
          skipGitRepoCheck: true,
          model: 'gpt-6.2-sol',
          modelReasoningEffort: 'xhigh',
          sandboxMode: 'read-only',
          approvalPolicy: 'on-request',
        },
        input: [
          { type: 'text', text: 'Liste os arquivos' },
          { type: 'local_image', path: '/chat/attachments/a.png' },
        ],
      },
    ]);
    expect(emitted).toStrictEqual([
      { type: 'tool', call: 'c1', name: 'command', input: 'ls' },
      { type: 'result', call: 'c1', ok: true, summary: 'a.txt', output: 'a.txt\nb.txt\n' },
      { type: 'text', text: 'Dois arquivos.' },
    ]);
  });

  test('[CODEX-CTR-U02] resumes the session with network and web search and translates the other items', async () => {
    const { codex, seen } = streaming(
      events(
        { type: 'item.completed', item: { id: 'r1', type: 'reasoning', text: 'Pensando.' } },
        {
          type: 'item.completed',
          item: {
            id: 'c2',
            type: 'command_execution',
            command: 'false',
            aggregated_output: '',
            exit_code: 1,
            status: 'failed',
          },
        },
        {
          type: 'item.completed',
          item: {
            id: 'p1',
            type: 'file_change',
            changes: [
              { path: 'a.txt', kind: 'update' },
              { path: 'b.txt', kind: 'add' },
            ],
            status: 'completed',
          },
        },
        { type: 'item.completed', item: { id: 'w1', type: 'web_search', query: 'imago' } },
        { type: 'item.completed', item: { id: 'e1', type: 'error', message: 'aviso' } },
        { type: 'item.completed', item: { id: 't1', type: 'todo_list', items: [] } },
      ),
    );
    const emitted: TurnEvent[] = [];
    const outcome = await adapter(scripted().runner, codex).converse(
      WITH_KEY,
      turnOf({ session: 'th-9', runtime: { ...RUNTIME, networkAccess: true, webSearch: 'live' } }),
      (event) => emitted.push(event),
    );
    expect(outcome).toStrictEqual({ ok: true, value: { session: 'th-9', ok: true } });
    expect(seen.map((call) => [call.resumed, call.codex.apiKey])).toStrictEqual([
      ['th-9', 'sk-own'],
    ]);
    expect([seen[0]?.thread?.networkAccessEnabled, seen[0]?.thread?.webSearchMode]).toStrictEqual([
      true,
      'live',
    ]);
    expect(emitted).toStrictEqual([
      { type: 'reasoning', text: 'Pensando.' },
      { type: 'result', call: 'c2', ok: false, summary: 'exit 1', output: '' },
      { type: 'tool', call: 'p1', name: 'patch', input: 'update a.txt\nadd b.txt' },
      { type: 'result', call: 'p1', ok: true, summary: 'ok', output: '' },
      { type: 'tool', call: 'w1', name: 'web_search', input: 'imago' },
      { type: 'result', call: 'w1', ok: true, summary: 'ok', output: '' },
      { type: 'error', message: 'aviso' },
    ]);
  });

  test('[CODEX-CTR-U03] an MCP tool opens a call and its error is the result', async () => {
    const call = {
      id: 'x1',
      type: 'mcp_tool_call' as const,
      server: 'docs',
      tool: 'search',
      arguments: { q: 'a' },
    };
    const { codex } = streaming(
      events(
        { type: 'item.started', item: { ...call, status: 'in_progress' } },
        {
          type: 'item.completed',
          item: { ...call, status: 'failed', error: { message: 'sem rede' } },
        },
      ),
    );
    const emitted: TurnEvent[] = [];
    await adapter(scripted().runner, codex).converse(SUBSCRIPTION, turnOf(), (event) =>
      emitted.push(event),
    );
    expect(emitted).toStrictEqual([
      { type: 'tool', call: 'x1', name: 'docs.search', input: '{"q":"a"}' },
      { type: 'result', call: 'x1', ok: false, summary: 'sem rede', output: 'sem rede' },
    ]);
  });

  test('[CODEX-CTR-U04] a failed turn or a thread error marks the turn as failed', async () => {
    const { codex } = streaming(
      events(
        { type: 'turn.failed', error: { message: 'quota' } },
        { type: 'error', message: 'conexão caiu' },
      ),
    );
    const emitted: TurnEvent[] = [];
    const outcome = await adapter(scripted().runner, codex).converse(
      SUBSCRIPTION,
      turnOf(),
      (event) => emitted.push(event),
    );
    expect(outcome).toStrictEqual({ ok: true, value: { session: undefined, ok: false } });
    expect(emitted).toStrictEqual([
      { type: 'error', message: 'quota' },
      { type: 'error', message: 'conexão caiu' },
    ]);
  });

  test('[CODEX-CTR-U05] a thread that breaks, or a runtime of another provider, is a failure to converse', async () => {
    const { codex } = streaming(() => Promise.reject(new Error('binário sumiu')));
    expect(
      await adapter(scripted().runner, codex).converse(SUBSCRIPTION, turnOf(), () => {}),
    ).toStrictEqual({
      ok: false,
      error: { code: 'converse-failed', message: 'O Codex parou: binário sumiu' },
    });
    const claude = {
      provider: 'claude-code' as const,
      model: 'sonnet',
      effort: 'low' as const,
      permissionMode: 'plan' as const,
      allowedTools: [],
      disallowedTools: [],
    };
    expect(
      await adapter(scripted().runner).converse(
        SUBSCRIPTION,
        turnOf({ runtime: claude }),
        () => {},
      ),
    ).toStrictEqual({
      ok: false,
      error: { code: 'wrong-provider', message: 'Este chat roda no claude-code, não no Codex.' },
    });
  });

  test('[CODEX-CTR-U06] stopping aborts the turn, which ends without being a failure', async () => {
    const stops: (() => void)[] = [];
    const { codex, signals } = streaming(() => {
      stops.forEach((stop) => stop());
      return Promise.reject(new Error('aborted'));
    });
    const outcome = await adapter(scripted().runner, codex).converse(
      SUBSCRIPTION,
      turnOf({ session: 'th-2' }, stops),
      () => {},
    );
    expect(outcome).toStrictEqual({ ok: true, value: { session: 'th-2', ok: false } });
    expect(signals.map((signal) => signal?.aborted)).toStrictEqual([true]);
  });
});
