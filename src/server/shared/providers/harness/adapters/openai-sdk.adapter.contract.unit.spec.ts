import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assert, describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import type {
  CommandOutput,
  CommandRunner,
  RunningCommand,
} from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type {
  Answer,
  Ask,
  Steer,
  Turn,
  TurnEvent,
} from '../../../../../shared/schemas/chat.schema';
import type { McpServer } from '../../../../../shared/schemas/mcp.schema';
import type { Tokens } from '../../../../../shared/schemas/tokens.schema';
import { OpenaiSdkAdapter, type OpenaiSdkOptions } from './openai-sdk.adapter';
import {
  harnessDescriptorSchema,
  translate,
  unfit,
} from '../../../../../shared/schemas/harness.schema';

/** O que o app-server de mentira lê de cada mensagem escrita: o método, ou o id da resposta. */
const keySchema = z.object({ id: z.unknown().optional(), method: z.string().optional() });

type Script = Readonly<Record<string, readonly string[]>>;

/**
 * Um app-server de mentira: cada mensagem escrita recebe as linhas do roteiro pela chave dela (o
 * método, ou `reply:<id>` para a resposta a um pedido dele); anota o que foi iniciado, as mensagens
 * escritas e se o processo foi encerrado. Um CLI que fala sem ser perguntado (o login) diz `said` a
 * quem começa a escutá-lo.
 */
function appServer(
  script: Script,
  exit: Promise<Result<CommandOutput, AppError>> = new Promise(() => {}),
  said = '',
) {
  const started: unknown[] = [];
  const written: unknown[] = [];
  const killed: string[] = [];
  const listeners: ((text: string) => void)[] = [];
  const reply = (line: string): void => {
    const message: unknown = JSON.parse(line);
    written.push(message);
    const { id, method } = keySchema.parse(message);
    const lines = script[method ?? `reply:${String(id)}`] ?? [];
    lines.forEach((out) => listeners.forEach((listener) => listener(`${out}\n`)));
  };
  const process: RunningCommand = {
    onOutput: (listener) => {
      listeners.push(listener);
      listener(said);
    },
    write: (text) => text.split('\n').filter(Boolean).forEach(reply),
    kill: () => killed.push('kill'),
    exit,
  };
  const runner: CommandRunner = {
    run: () => Promise.resolve(fail({ code: 'unscripted', message: 'Sem saída.' })),
    start: (command, args, env) => {
      started.push([command, args, env]);
      return ok(process);
    },
  };
  return { runner, started, written, killed };
}

const result = (id: number, value: unknown): string => JSON.stringify({ id, result: value });
const refusal = (id: number, message: string): string => JSON.stringify({ id, error: { message } });
const notice = (method: string, params: unknown): string => JSON.stringify({ method, params });
const asking = (id: number, method: string, params: unknown): string =>
  JSON.stringify({ id, method, params });
const begun = (value: object): string => notice('item/started', { item: value, threadId: 'th-1' });
const done = (value: object): string => notice('item/completed', { item: value, threadId: 'th-1' });
const ended = (status: string, error: unknown = null): string =>
  notice('turn/completed', { threadId: 'th-1', turn: { id: 'tu-1', status, error } });
const tally = (inputTokens: number, cachedInputTokens: number, outputTokens: number) => ({
  inputTokens,
  cachedInputTokens,
  outputTokens,
  totalTokens: inputTokens + outputTokens,
});

/** O começo de todo turno: apresentar-se, abrir a thread e começar o turno, que traz `events`. */
function turnScript(events: readonly string[], more: Script = {}): Script {
  return {
    initialize: [result(1, { userAgent: 'codex' })],
    'thread/start': [result(2, { thread: { id: 'th-1' } })],
    'thread/resume': [result(2, { thread: { id: 'th-9' } })],
    'turn/start': [result(3, { turn: { id: 'tu-1' } }), ...events],
    ...more,
  };
}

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
const SUBSCRIPTION: { home: string; apiKey: string | undefined } = {
  home: '/accounts/main',
  apiKey: undefined,
};
const WITH_KEY = { home: '/accounts/key', apiKey: 'sk-own' };
const HELLO = {
  method: 'initialize',
  id: 1,
  params: {
    clientInfo: { name: 'verbo', title: 'Verbo ADE', version: '0.1.0' },
    capabilities: { experimentalApi: true, requestAttestation: false },
  },
};
const unusedSdk: OpenaiSdkOptions['codex'] = () => ({
  startThread: () => ({ run: () => Promise.reject(new Error('só no teste da conta')) }),
});

/** O adapter das specs; `remote`: o servidor atende a interface de outra máquina. */
function adapter(runner: CommandRunner, remote = false): OpenaiSdkAdapter {
  return new OpenaiSdkAdapter({
    baseEnv: BASE_ENV,
    longWait: 86_400_000,
    runner,
    codex: unusedSdk,
    binary: '/bin/codex',
    remote,
  });
}

const RUNTIME = {
  provider: 'codex' as const,
  model: 'gpt-6.2-sol',
  reasoningEffort: 'xhigh' as const,
  approvalPolicy: 'on-request' as const,
  sandbox: 'read-only' as const,
};
const startedSchema = z.object({ params: z.object({ config: z.unknown() }) });
const DENY: Answer = { kind: 'permission', decision: 'deny' };
type Decision = 'allow' | 'always' | 'deny';
const decide = (decision: Decision): Answer => ({ kind: 'permission', decision });

/** Quem responde os pedidos do turno: anota cada um e responde com `answers`, na ordem. */
function answering(...answers: Answer[]): { asked: Ask[]; ask: Turn['ask'] } {
  const asked: Ask[] = [];
  const ask: Turn['ask'] = (request) => {
    asked.push(request);
    return Promise.resolve(answers.shift() ?? DENY);
  };
  return { asked, ask };
}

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
    ask: () => Promise.resolve(DENY),
    ...overrides,
  };
}

/** Roda um turno no app-server de mentira: o resultado, o que foi emitido e o servidor. */
async function converse(script: Script, turn: Turn = turnOf(), account = SUBSCRIPTION) {
  const server = appServer(script);
  const emitted: TurnEvent[] = [];
  const outcome = await adapter(server.runner).converse(account, turn, (event) =>
    emitted.push(event),
  );
  return { outcome, emitted, server };
}

const DOCS: McpServer = {
  name: 'docs',
  transport: 'stdio',
  command: 'npx',
  args: ['-y'],
  env: { TOKEN: 't' },
};
const WEB: McpServer = {
  name: 'web',
  transport: 'http',
  url: 'https://mcp.example/mcp',
  headers: { A: 'b' },
};
const LS = {
  type: 'commandExecution',
  id: 'c1',
  command: "zsh -lc 'ls'",
  commandActions: [{ command: 'ls' }],
};
const PERMISSION = { kind: 'permission', tool: 'command', input: 'touch a' };

const approval = (id: number, extra: object = {}): string =>
  asking(id, 'item/commandExecution/requestApproval', {
    itemId: `c${id}`,
    command: "zsh -lc 'touch a'",
    commandActions: [{ type: 'unknown', command: 'touch a' }],
    ...extra,
  });

/** Uma chamada à `delegate` do Verbo, como o Codex a mostra (um item de MCP), e o que ela respondeu. */
const DELEGATED = {
  type: 'mcpToolCall',
  id: 'v1',
  server: 'verbo',
  tool: 'delegate',
  arguments: { agent: 'revisor', task: 'Revise' },
};
const PASSED = [{ type: 'text', text: 'Passada' }];

const failure = (message: string) => ({ ok: false, error: { code: 'converse-failed', message } });

/** A configuração com que a thread começa numa pasta, no sandbox dado. */
async function configOf(cwd: string, sandbox: 'workspace-write' | 'read-only'): Promise<unknown> {
  const { server } = await converse(
    turnScript([ended('completed')]),
    turnOf({ cwd, runtime: { ...RUNTIME, sandbox } }),
  );
  return startedSchema.parse(server.written[2]).params.config;
}

describe('OpenaiSdkAdapter.converse (contract)', () => {
  test('[CODEX-CTR-U01] opens a thread with the model, permissions, MCPs and instructions of the chat, starts the turn with the effort and the images, and translates each item', async () => {
    const image = {
      path: '/chat/attachments/a.png',
      mediaType: 'image/png' as const,
      data: 'AA==',
    };
    const { outcome, emitted, server } = await converse(
      turnScript([
        begun({ ...LS, status: 'inProgress', aggregatedOutput: null }),
        done({ ...LS, status: 'completed', aggregatedOutput: 'a.txt\nb.txt\n', exitCode: 0 }),
        done({ type: 'agentMessage', id: 'm1', text: 'Dois arquivos.' }),
        ended('completed'),
      ]),
      turnOf({ images: [image], mcp: [DOCS, WEB], instructions: 'Ag.' }),
    );
    expect(outcome).toStrictEqual({ ok: true, value: { session: 'th-1', ok: true } });
    expect(server.started).toStrictEqual([['/bin/codex', ['app-server'], ISOLATED]]);
    const mcp = {
      docs: { command: 'npx', args: ['-y'], env: { TOKEN: 't' } },
      web: { url: 'https://mcp.example/mcp', http_headers: { A: 'b' } },
    };
    const thread = {
      cwd: '/work',
      model: 'gpt-6.2-sol',
      approvalPolicy: 'on-request',
      sandbox: 'read-only',
      developerInstructions: 'Ag.',
    };
    const input = [
      { type: 'text', text: 'Liste os arquivos' },
      { type: 'localImage', path: '/chat/attachments/a.png' },
    ];
    expect(server.written).toStrictEqual([
      HELLO,
      { method: 'initialized' },
      {
        method: 'thread/start',
        id: 2,
        params: { ...thread, config: { features: { unified_exec: false }, mcp_servers: mcp } },
      },
      { method: 'turn/start', id: 3, params: { threadId: 'th-1', input, effort: 'xhigh' } },
    ]);
    expect(emitted).toStrictEqual([
      { type: 'tool', call: 'c1', name: 'command', input: 'ls' },
      { type: 'result', call: 'c1', ok: true, summary: 'a.txt', output: 'a.txt\nb.txt\n' },
      { type: 'text', text: 'Dois arquivos.' },
    ]);
    expect(server.killed).toStrictEqual(['kill']);
  });

  test('[CODEX-CTR-U02] resumes the session with the API key, network and web search, and translates the other items', async () => {
    const command = { type: 'commandExecution', command: 'false', commandActions: [] };
    const changes = [
      { path: 'a.txt', kind: { type: 'update', move_path: null } },
      { path: 'b.txt', kind: { type: 'add' } },
    ];
    const heard: string[] = [];
    const { outcome, emitted, server } = await converse(
      turnScript([
        done({ type: 'reasoning', id: 'r1', summary: ['Resumo.'], content: ['Pensando.'] }),
        done({ type: 'reasoning', id: 'r2' }),
        done({ ...command, id: 'c2', status: 'failed', aggregatedOutput: '', exitCode: 1 }),
        done({ ...command, id: 'c3', status: 'declined', aggregatedOutput: null, exitCode: null }),
        done({ type: 'fileChange', id: 'p1', changes, status: 'completed' }),
        done({ type: 'webSearch', id: 'w1', query: 'verbo' }),
        done({ type: 'plan', id: 't1', text: 'passos' }),
        notice('item/started', { nothing: true }),
        ended('completed'),
      ]),
      turnOf({
        session: 'th-9',
        onSession: (id) => heard.push(id),
        runtime: {
          ...RUNTIME,
          approvalPolicy: 'on-failure',
          networkAccess: true,
          webSearch: 'live',
        },
      }),
      WITH_KEY,
    );
    expect(outcome).toStrictEqual({ ok: true, value: { session: 'th-9', ok: true } });
    expect(heard).toStrictEqual([]);
    const env = { ...ISOLATED, CODEX_HOME: '/accounts/key', CODEX_API_KEY: 'sk-own' };
    expect(server.started).toStrictEqual([['/bin/codex', ['app-server'], env]]);
    const config = {
      sandbox_workspace_write: { network_access: true },
      web_search: 'live',
      features: { unified_exec: false },
      mcp_servers: {},
    };
    const thread = {
      cwd: '/work',
      model: 'gpt-6.2-sol',
      approvalPolicy: 'on-request',
      sandbox: 'read-only',
    };
    expect(server.written.slice(2, 3)).toStrictEqual([
      { method: 'thread/resume', id: 2, params: { ...thread, config, threadId: 'th-9' } },
    ]);
    expect(emitted).toStrictEqual([
      { type: 'reasoning', text: 'Resumo.\n\nPensando.' },
      { type: 'result', call: 'c2', ok: false, summary: 'exit 1', output: '' },
      { type: 'result', call: 'c3', ok: false, summary: 'declined', output: '' },
      { type: 'tool', call: 'p1', name: 'patch', input: 'update a.txt\nadd b.txt' },
      { type: 'result', call: 'p1', ok: true, summary: 'ok', output: '' },
      { type: 'tool', call: 'w1', name: 'web_search', input: 'verbo' },
      { type: 'result', call: 'w1', ok: true, summary: 'ok', output: '' },
    ]);
  });

  test('[CODEX-CTR-U03] an MCP tool opens a call; its error, or its content as text (an image as a mark), is the result', async () => {
    const call = { type: 'mcpToolCall', server: 'docs', tool: 'search', arguments: { q: 'a' } };
    const content = [
      { type: 'text', text: 'achei' },
      { type: 'image', data: 'iVBORw0KGgo=', mimeType: 'image/png' },
      { type: 'resource', uri: 'docs://a' },
    ];
    const { emitted } = await converse(
      turnScript([
        begun({ ...call, id: 'x1', status: 'inProgress' }),
        done({ ...call, id: 'x1', status: 'failed', error: { message: 'sem rede' } }),
        done({ ...call, id: 'x2', status: 'completed', error: null, result: { content } }),
        ended('completed'),
      ]),
    );
    const found = 'achei\n[imagem]\n{"type":"resource","uri":"docs://a"}';
    expect(emitted).toStrictEqual([
      { type: 'tool', call: 'x1', name: 'docs.search', input: '{"q":"a"}' },
      { type: 'result', call: 'x1', ok: false, summary: 'sem rede', output: 'sem rede' },
      { type: 'result', call: 'x2', ok: true, summary: 'achei', output: found },
    ]);
  });

  test('[CODEX-CTR-U14] a call to an app tool comes back as an item of the Verbo MCP server, translated like any MCP call', async () => {
    const server = appServer(
      turnScript([
        begun({ ...DELEGATED, status: 'inProgress' }),
        done({ ...DELEGATED, status: 'completed', error: null, result: { content: PASSED } }),
        ended('completed'),
      ]),
    );
    const emitted: TurnEvent[] = [];
    const closes: string[] = [];
    const expose: NonNullable<OpenaiSdkOptions['expose']> = () =>
      Promise.resolve(
        ok({ url: 'http://127.0.0.1:4100/mcp/s', close: () => void closes.push('x') }),
      );
    const calls = { description: 'Passa tarefas.', start: () => Promise.resolve('Passada') };
    const outcome = await new OpenaiSdkAdapter({
      baseEnv: BASE_ENV,
      longWait: 86_400_000,
      runner: server.runner,
      codex: unusedSdk,
      binary: '/bin/codex',
      expose,
    }).converse(SUBSCRIPTION, turnOf({ calls }), (event) => emitted.push(event));
    expect(outcome).toStrictEqual({ ok: true, value: { session: 'th-1', ok: true } });
    const found = 'Passada';
    expect(emitted).toStrictEqual([
      {
        type: 'tool',
        call: 'v1',
        name: 'verbo.delegate',
        input: '{"agent":"revisor","task":"Revise"}',
      },
      { type: 'result', call: 'v1', ok: true, summary: found, output: found },
    ]);
    expect(closes).toStrictEqual(['x']);
  });

  test('[CODEX-CTR-U04] a failed turn or an error the Codex will not retry marks the turn as failed', async () => {
    const heard: string[] = [];
    const { outcome, emitted } = await converse(
      turnScript([
        notice('error', { error: { message: 'tentando de novo' }, willRetry: true }),
        notice('error', { error: { message: 'conexão caiu' }, willRetry: false }),
        ended('failed', { message: 'quota' }),
      ]),
      turnOf({ onSession: (id) => heard.push(id) }),
    );
    expect(outcome).toStrictEqual({ ok: true, value: { session: 'th-1', ok: false } });
    expect(heard).toStrictEqual(['th-1']);
    expect(emitted).toStrictEqual([
      { type: 'error', message: 'conexão caiu' },
      { type: 'error', message: 'quota' },
    ]);
  });

  test('[CODEX-CTR-U05] an app-server that does not start, a thread that does not open, one that ends before the turn, or a runtime of another provider, is a failure to converse', async () => {
    const broken: CommandRunner = {
      run: () => Promise.resolve(fail({ code: 'unscripted', message: 'Sem saída.' })),
      start: () => fail({ code: 'spawn-failed', message: 'binário sumiu' }),
    };
    expect(await adapter(broken).converse(SUBSCRIPTION, turnOf(), () => {})).toStrictEqual(
      failure('O Codex parou: binário sumiu'),
    );
    const rejected = await converse({
      initialize: [result(1, {})],
      'thread/start': [refusal(2, 'modelo?')],
    });
    expect(rejected.outcome).toStrictEqual(failure('O Codex parou: modelo?'));
    const gone = appServer(
      turnScript([]),
      Promise.resolve(ok({ code: 1, stdout: '', stderr: 'x' })),
    );
    expect(await adapter(gone.runner).converse(SUBSCRIPTION, turnOf(), () => {})).toStrictEqual(
      failure('O Codex parou antes do fim do turno.'),
    );
    const claude = {
      provider: 'claude-code' as const,
      model: 'sonnet',
      effort: 'low' as const,
      permissionMode: 'plan' as const,
      allowedTools: [],
      disallowedTools: [],
    };
    const other = await converse({}, turnOf({ runtime: claude }));
    expect(other.outcome).toStrictEqual({
      ok: false,
      error: { code: 'wrong-provider', message: 'Este chat roda no claude-code, não no Codex.' },
    });
  });

  test('[CODEX-CTR-U06] stopping interrupts the turn and ends it without being a failure', async () => {
    const stops: (() => void)[] = [];
    const server = appServer(turnScript([]));
    const running = adapter(server.runner).converse(SUBSCRIPTION, turnOf({}, stops), () => {});
    await vi.waitFor(() => expect(stops).toHaveLength(1));
    stops.forEach((stop) => stop());
    expect(await running).toStrictEqual({ ok: true, value: { session: 'th-1', ok: false } });
    expect(server.written.slice(4)).toStrictEqual([
      { method: 'turn/interrupt', id: 4, params: { threadId: 'th-1', turnId: 'tu-1' } },
    ]);
    expect(server.killed).toStrictEqual(['kill']);
  });

  test('[CODEX-CTR-U07] a message, a reasoning or an output still arriving grows piece by piece; the end of the turn tells the context of the last request, with the parts estimated', async () => {
    const delta = (kind: string, itemId: string, text: string): string =>
      notice(`item/${kind}`, { itemId, delta: text });
    const tokens = (totalTokens: number, modelContextWindow: number | null): string =>
      notice('thread/tokenUsage/updated', {
        tokenUsage: { last: { totalTokens }, modelContextWindow },
      });
    const { emitted } = await converse(
      turnScript([
        delta('reasoning/summaryTextDelta', 'r1', 'Pens'),
        delta('reasoning/textDelta', 'r1', 'ando'),
        delta('agentMessage/delta', 'm1', 'Um '),
        delta('agentMessage/delta', 'm1', 'arq'),
        delta('commandExecution/outputDelta', 'c1', 'a.txt\n'),
        notice('item/agentMessage/delta', { broken: true }),
        tokens(9000, null),
        done({ ...LS, status: 'completed', aggregatedOutput: null, exitCode: 0 }),
        done({ type: 'agentMessage', id: 'm1', text: 'Um arquivo.' }),
        tokens(5400, 258_400),
        notice('thread/tokenUsage/updated', { broken: true }),
        ended('completed'),
      ]),
    );
    expect(emitted).toStrictEqual([
      { type: 'partial', kind: 'reasoning', text: 'Pens' },
      { type: 'partial', kind: 'reasoning', text: 'Pensando' },
      { type: 'partial', kind: 'text', text: 'Um ' },
      { type: 'partial', kind: 'text', text: 'Um arq' },
      { type: 'result', call: 'c1', ok: true, summary: 'a.txt', output: 'a.txt\n' },
      { type: 'text', text: 'Um arquivo.' },
      {
        type: 'usage',
        used: 5400,
        limit: 258_400,
        parts: [
          { part: 'system', tokens: 5400 },
          { part: 'mcp', tokens: 0 },
          { part: 'messages', tokens: 0 },
        ],
      },
    ]);
  });

  test('[CODEX-CTR-U17] task metering reports the change in usage across requests without previous turns or duplicate notices', async () => {
    const measured: Tokens[] = [];
    const first = notice('thread/tokenUsage/updated', {
      tokenUsage: { total: tally(130, 40, 36), last: tally(30, 10, 6) },
    });
    const second = notice('thread/tokenUsage/updated', {
      tokenUsage: { total: tally(170, 55, 45), last: tally(40, 15, 9) },
    });
    await converse(
      turnScript([first, second, second, ended('completed')]),
      turnOf({ session: 'th-9', onTokens: (tokens) => measured.push(tokens) }),
    );
    expect(measured).toStrictEqual([
      { input: { total: 70, cacheRead: 25, cacheWrite: null }, output: 15 },
    ]);
  });

  test('[CODEX-CTR-U10] a command that needs approval asks the person; allow accepts, always takes the session or the proposed rule, and deny declines (or cancels when declining is not offered)', async () => {
    const offered = {
      availableDecisions: ['accept', { acceptWithExecpolicyAmendment: {} }, 'cancel'],
    };
    const decisions = ['allow', 'always', 'always', 'always', 'deny'] as const;
    const people = answering(...decisions.map(decide), { kind: 'questions', answers: {} });
    const { outcome, server } = await converse(
      turnScript(
        [
          approval(10, { reason: 'Precisa escrever.' }),
          approval(11),
          approval(12, { ...offered, proposedExecpolicyAmendment: ['touch', 'a'] }),
          approval(13, offered),
          approval(14, offered),
          approval(15),
        ],
        { 'reply:15': [ended('completed')] },
      ),
      turnOf({ ask: people.ask }),
    );
    expect(outcome).toStrictEqual({ ok: true, value: { session: 'th-1', ok: true } });
    expect(people.asked).toStrictEqual([
      { ...PERMISSION, reason: 'Precisa escrever.' },
      PERMISSION,
      PERMISSION,
      PERMISSION,
      PERMISSION,
      PERMISSION,
    ]);
    const amendment = { acceptWithExecpolicyAmendment: { execpolicy_amendment: ['touch', 'a'] } };
    expect(server.written.slice(4)).toStrictEqual([
      { id: 10, result: { decision: 'accept' } },
      { id: 11, result: { decision: 'acceptForSession' } },
      { id: 12, result: { decision: amendment } },
      { id: 13, result: { decision: 'accept' } },
      { id: 14, result: { decision: 'cancel' } },
      { id: 15, result: { decision: 'decline' } },
    ]);
  });

  test('[CODEX-CTR-U13] a request still waiting when the turn stops gets no answer', async () => {
    const stops: (() => void)[] = [];
    const late: Turn['ask'] = () => {
      stops.forEach((stop) => stop());
      return Promise.resolve(decide('allow'));
    };
    const { outcome, server } = await converse(
      turnScript([asking(40, 'item/fileChange/requestApproval', { itemId: 'p1' })]),
      turnOf({ ask: late }, stops),
    );
    expect(outcome).toStrictEqual({ ok: true, value: { session: 'th-1', ok: false } });
    expect(server.written.slice(4)).toStrictEqual([
      { method: 'turn/interrupt', id: 4, params: { threadId: 'th-1', turnId: 'tu-1' } },
    ]);
  });

  test('[CODEX-CTR-U08] reads the usage of the plan from the app-server: introduces itself, asks the limits and closes', async () => {
    const rateLimits = {
      primary: { usedPercent: 5, windowDurationMins: 300, resetsAt: 1_795_763_454 },
      secondary: { usedPercent: 91, windowDurationMins: 10_080, resetsAt: null },
      planType: 'plus',
      rateLimitReachedType: null,
    };
    const server = appServer({
      initialize: ['log solto', result(1, {})],
      'account/rateLimits/read': [result(2, { ordinaryUsageAllowed: true, rateLimits })],
    });
    expect(await adapter(server.runner).usage(SUBSCRIPTION)).toStrictEqual({
      ok: true,
      value: {
        status: 'warning',
        plan: 'plus',
        windows: [
          { kind: 'session', used: 5, resetsAt: '2026-11-27T07:10:54.000Z' },
          { kind: 'weekly', used: 91 },
        ],
      },
    });
    expect(server.started).toStrictEqual([['/bin/codex', ['app-server'], ISOLATED]]);
    expect(server.written).toStrictEqual([
      HELLO,
      { method: 'initialized' },
      { method: 'account/rateLimits/read', id: 2, params: { excludeResetCreditDetails: true } },
    ]);
    expect(server.killed).toStrictEqual(['kill']);
  });

  test('[CODEX-CTR-U09] an API key has no plan limits; a refused read is the failure; a reached limit is the limit', async () => {
    const quiet = appServer({});
    expect(await adapter(quiet.runner).usage(WITH_KEY)).toStrictEqual({
      ok: true,
      value: { status: 'ok', windows: [], detail: 'API key: sem limites de plano.' },
    });
    expect(quiet.started).toStrictEqual([]);
    const reading = (answer: string) =>
      adapter(
        appServer({ initialize: [result(1, {})], 'account/rateLimits/read': [answer] }).runner,
      ).usage(SUBSCRIPTION);
    expect(await reading(refusal(2, 'not logged in'))).toStrictEqual({
      ok: false,
      error: { code: 'usage-unavailable', message: 'O Codex não deu o uso: not logged in' },
    });
    const rateLimits = {
      primary: null,
      secondary: null,
      planType: null,
      rateLimitReachedType: 'primary',
    };
    expect(await reading(result(2, { ordinaryUsageAllowed: false, rateLimits }))).toStrictEqual({
      ok: true,
      value: { status: 'limited', windows: [] },
    });
  });

  test('[CODEX-CTR-U15] workspace-write in a linked worktree may write only what a commit writes in git, never hooks or config', async () => {
    const root = mkdtempSync(join(tmpdir(), 'verbo-codex-worktree-'));
    const common = join(root, 'repo/.git');
    const own = join(common, 'worktrees/tarefa');
    const copy = join(root, 'copia');
    mkdirSync(own, { recursive: true });
    mkdirSync(copy, { recursive: true });
    writeFileSync(join(own, 'commondir'), '../..\n');
    writeFileSync(join(copy, '.git'), `gitdir: ${own}\n`);
    expect(await configOf(copy, 'workspace-write')).toStrictEqual({
      sandbox_workspace_write: {
        writable_roots: [join(common, 'objects'), join(common, 'refs'), join(common, 'logs'), own],
      },
      features: { unified_exec: false },
      mcp_servers: {},
    });
    expect(await configOf(copy, 'read-only')).toStrictEqual({
      features: { unified_exec: false },
      mcp_servers: {},
    });
    expect(await configOf(join(root, 'repo'), 'workspace-write')).toStrictEqual({
      features: { unified_exec: false },
      mcp_servers: {},
    });
    rmSync(root, { recursive: true, force: true });
  });

  test('[CODEX-CTR-U18] declares itself as codex, in the shape of the harness schema, and its own default runtime fits it', () => {
    const { descriptor } = adapter(appServer({}).runner);
    expect(harnessDescriptorSchema.parse(descriptor)).toStrictEqual(descriptor);
    expect([descriptor.id, descriptor.label, descriptor.defaultModel]).toStrictEqual([
      'codex',
      'Codex',
      'gpt-6.2-sol',
    ]);
    expect([descriptor.shell, descriptor.crew, descriptor.rules]).toStrictEqual([
      ['command'],
      false,
      undefined,
    ]);
    const runtime = translate(descriptor, {
      model: 'gpt-6.2-sol',
      effort: 'low',
      autonomy: 'plan',
    });
    expect(unfit([descriptor], runtime)).toBe(undefined);
    expect(runtime).toStrictEqual({
      provider: 'codex',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'low',
      approvalPolicy: 'never',
      sandbox: 'read-only',
    });
  });
});

/** O `steer` antes de o turno dar o dele: aceita sem fazer nada. */
const UNSTEERED: Steer = () => Promise.resolve(ok(true));

/** Um turno em que a pessoa manda uma mensagem logo que a thread é conhecida, e de novo no fim. */
function steering(): { turn: Turn; sent: () => ReturnType<Steer>; again: () => ReturnType<Steer> } {
  let steer = UNSTEERED;
  let sent = UNSTEERED({ text: '', images: [] });
  const image = { path: '/c1/attachments/tela.png', mediaType: 'image/png' as const, data: 'x' };
  const turn = turnOf({
    onSteer: (given) => {
      steer = given;
    },
    onSession: () => {
      sent = steer({ text: 'e os testes', images: [image] });
    },
  });
  return { turn, sent: () => sent, again: () => steer({ text: 'tarde', images: [] }) };
}

describe('OpenaiSdkAdapter.converse (steer)', () => {
  test('[CODEX-CTR-U19] a message sent in the middle goes to the running turn by turn/steer, with the images by their path; after the end it is refused', async () => {
    const { turn, sent, again } = steering();
    const steered = [result(4, { turnId: 'tu-1' }), ended('completed')];
    const { server } = await converse(turnScript([], { 'turn/steer': steered }), turn);
    expect(await sent()).toStrictEqual({ ok: true, value: true });
    expect(server.written.slice(4)).toStrictEqual([
      {
        method: 'turn/steer',
        id: 4,
        params: {
          threadId: 'th-1',
          input: [
            { type: 'text', text: 'e os testes' },
            { type: 'localImage', path: '/c1/attachments/tela.png' },
          ],
          expectedTurnId: 'tu-1',
        },
      },
    ]);
    expect(await again()).toStrictEqual({
      ok: false,
      error: {
        code: 'not-steerable',
        message: 'O turno do Codex ainda não começou ou já terminou.',
      },
    });
  });

  test('[CODEX-CTR-U20] a message the Codex refuses comes back with its reason', async () => {
    const { turn, sent } = steering();
    const refused = [refusal(4, 'no active turn'), ended('completed')];
    await converse(turnScript([], { 'turn/steer': refused }), turn);
    expect(await sent()).toStrictEqual({
      ok: false,
      error: { code: 'not-steerable', message: 'O Codex recusou: no active turn' },
    });
  });
});

/**
 * A saída de verdade do `codex login --device-auth` 0.172.0, capturada por pipe (como o runner o
 * roda), com as cores do terminal: o link, a linha que pede o código e o código.
 */
const DEVICE_AUTH =
  "\nWelcome to Codex [v\u001b[90m0.172.0\u001b[0m]\n\u001b[90mOpenAI's command-line coding agent\u001b[0m\n\nFollow these steps to sign in with ChatGPT using device code authorization:\n\n1. Open this link in your browser and sign in to your account\n   \u001b[94mhttps://auth.openai.com/codex/device\u001b[0m\n\n2. Enter this one-time code \u001b[90m(expires in 15 minutes)\u001b[0m\n   \u001b[94m6YYM-NTJZ1\u001b[0m\n\n\u001b[90mContinue only if you started this login in Codex. If a website or another person gave you this code, cancel.\u001b[0m\n\n";
/** A página do login por dispositivo, a que a saída acima mostra. */
const DEVICE_PAGE = 'https://auth.openai.com/codex/device';
/** Como o 0.172.0 termina sem ninguém digitar o código em 15 minutos (`Error logging in: ` e o erro). */
const DEVICE_EXPIRED = 'Error logging in: device auth timed out after 15 minutes';

describe('OpenaiSdkAdapter.login by device (contract)', () => {
  test('[CODEX-CTR-U21] for an interface on another machine, runs `codex login --device-auth` in the isolated environment and reads the link and the one-time code of its output; cancel kills it', async () => {
    const cli = appServer({}, undefined, DEVICE_AUTH);
    const flow = await adapter(cli.runner, true).login(SUBSCRIPTION);
    assert(flow.ok);
    flow.value.cancel();
    const { url, needsCode, userCode } = flow.value;
    expect([url, needsCode, userCode]).toStrictEqual([DEVICE_PAGE, false, '6YYM-NTJZ1']);
    expect(cli.started).toStrictEqual([['/bin/codex', ['login', '--device-auth'], ISOLATED]]);
    expect(cli.killed).toStrictEqual(['kill']);
  });

  test('[CODEX-CTR-U22] a code nobody types before the CLI gives up fails the login with the reason of the CLI', async () => {
    const exit = Promise.withResolvers<Result<CommandOutput, AppError>>();
    const cli = appServer({}, exit.promise, DEVICE_AUTH);
    const flow = await adapter(cli.runner, true).login(SUBSCRIPTION);
    assert(flow.ok);
    exit.resolve(ok({ code: 1, stdout: DEVICE_AUTH, stderr: `${DEVICE_EXPIRED}\n` }));
    expect(await flow.value.done).toStrictEqual(
      fail({ code: 'login-failed', message: `O login não terminou: ${DEVICE_EXPIRED}` }),
    );
  });

  test('[CODEX-CTR-U23] an account with an API key has no device login, and nothing runs', async () => {
    const cli = appServer({}, undefined, DEVICE_AUTH);
    expect(await adapter(cli.runner, true).login(WITH_KEY)).toStrictEqual(
      fail({ code: 'login-not-needed', message: 'Esta conta usa uma API key: não há login.' }),
    );
    expect(cli.started).toStrictEqual([]);
  });

  test('[CODEX-CTR-U24] on this machine the login stays `codex login`, without a one-time code', async () => {
    const cli = appServer({}, undefined, 'Abra https://auth.openai.com/oauth/authorize?a=b\n');
    const flow = await adapter(cli.runner).login(SUBSCRIPTION);
    assert(flow.ok);
    expect(Object.keys(flow.value)).toStrictEqual(['url', 'needsCode', 'answer', 'cancel', 'done']);
    expect(cli.started).toStrictEqual([['/bin/codex', ['login'], ISOLATED]]);
  });
});
