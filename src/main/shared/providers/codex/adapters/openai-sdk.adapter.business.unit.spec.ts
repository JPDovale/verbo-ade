import type { CodexOptions, ThreadOptions } from '@openai/codex-sdk';
import { existsSync } from 'node:fs';
import { assert, describe, expect, test } from 'vitest';
import { z } from 'zod';
import type {
  CommandOutput,
  CommandRunner,
  RunningCommand,
} from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { Answer, Ask, Turn } from '../../../../../shared/schemas/chat.schema';
import type { McpServer } from '../../../../../shared/schemas/mcp.schema';
import { OpenaiSdkAdapter, type OpenaiSdkOptions } from './openai-sdk.adapter';

interface Call {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

/** Um runner em que nada roda. */
const NOWHERE: CommandRunner = {
  run: () => Promise.resolve(fail({ code: 'unscripted', message: 'Sem saída.' })),
  start: () => fail({ code: 'unscripted', message: 'Sem programa.' }),
};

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
  });
  return {
    codex: (codex) => ({ startThread: (options) => thread(codex, options) }),
    seen,
  };
}

type CodexThread = ReturnType<ReturnType<OpenaiSdkOptions['codex']>['startThread']>;

const replying = (text: string) => () => Promise.resolve({ finalResponse: text });

const unstartable: OpenaiSdkOptions['codex'] = () => ({
  startThread: () => {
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

const unavailable = (why: string) => ({
  ok: false,
  error: { code: 'status-unavailable', message: `O Codex não disse a conta: ${why}` },
});

describe('OpenaiSdkAdapter.status', () => {
  test('[CODEX-BUS-U01] asks the app-server for the account in the isolated environment of the account: signed in, with the email', async () => {
    const server = appServer(
      accountScript([result(2, { account: { type: 'chatgpt', email: 'a@b.c' } })]),
    );
    expect(await adapter(server.runner).status(SUBSCRIPTION)).toStrictEqual({
      ok: true,
      value: { signedIn: true, detail: 'Conectada (a@b.c).', email: 'a@b.c' },
    });
    expect(server.started).toStrictEqual([['/bin/codex', ['app-server'], ISOLATED]]);
    expect(server.written.slice(2)).toStrictEqual([{ method: 'account/read', id: 2, params: {} }]);
    expect(server.killed).toStrictEqual(['kill']);
  });

  test('[CODEX-BUS-U02] no account is signed out', async () => {
    expect(await statusOf(accountScript([result(2, { account: null })]))).toStrictEqual({
      ok: true,
      value: { signedIn: false, detail: 'Não conectada: faça o login.' },
    });
  });

  test('[CODEX-BUS-U03] an account without an email is signed in, without saying who', async () => {
    const account = { account: { type: 'apiKey', email: null } };
    expect(await statusOf(accountScript([result(2, account)]))).toStrictEqual({
      ok: true,
      value: { signedIn: true, detail: 'Conectada.' },
    });
  });

  test('[CODEX-BUS-U04] a refused read, a refused handshake or an odd answer says the Codex did not tell the account', async () => {
    expect(await statusOf(accountScript([refusal(2, 'not logged in')]))).toStrictEqual(
      unavailable('not logged in'),
    );
    expect(await statusOf({ initialize: [refusal(1, 'velho demais')] })).toStrictEqual(
      unavailable('velho demais'),
    );
    expect(await statusOf(accountScript([result(2, { nada: true })]))).toStrictEqual(
      unavailable('resposta inesperada'),
    );
  });

  test('[CODEX-BUS-U05] an app-server that does not start is the failure of the runner', async () => {
    expect(await adapter(NOWHERE).status(SUBSCRIPTION)).toStrictEqual({
      ok: false,
      error: { code: 'unscripted', message: 'Sem programa.' },
    });
  });

  test('[CODEX-BUS-U06] an account with an API key is signed in without running the CLI', async () => {
    const { runner, calls } = starting([]);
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
    const { runner } = starting(
      [],
      Promise.resolve(ok({ code: 1, stdout: 'Login cancelado\n', stderr: '' })),
    );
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
    expect(await adapter(NOWHERE, codex).ask(SUBSCRIPTION, QUESTION)).toStrictEqual({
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
    await adapter(NOWHERE, codex).ask(WITH_KEY, QUESTION);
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
    expect(await adapter(NOWHERE, codex).ask(SUBSCRIPTION, QUESTION)).toStrictEqual({
      ok: false,
      error: { code: 'ask-failed', message: 'O Codex não respondeu: turn failed: quota' },
    });
  });

  test('[CODEX-BUS-U13] a failure that is not an Error is explained as text', async () => {
    const { codex } = answering(() => Promise.reject('encerrado'));
    expect(await adapter(NOWHERE, codex).ask(SUBSCRIPTION, QUESTION)).toStrictEqual({
      ok: false,
      error: { code: 'ask-failed', message: 'O Codex não respondeu: encerrado' },
    });
  });

  test('[CODEX-BUS-U14] a thread that does not start is explained', async () => {
    expect(await adapter(NOWHERE, unstartable).ask(SUBSCRIPTION, QUESTION)).toStrictEqual({
      ok: false,
      error: { code: 'ask-failed', message: 'O Codex não respondeu: sem binário' },
    });
  });
});

describe('OpenaiSdkAdapter binary', () => {
  test('[CODEX-BUS-U15] by default runs the native binary of the platform package', async () => {
    const server = appServer(accountScript([result(2, { account: null })]));
    const { codex, seen } = answering(replying('ok'));
    const adapterWithDefault = new OpenaiSdkAdapter({ baseEnv: {}, runner: server.runner, codex });
    await adapterWithDefault.status(SUBSCRIPTION);
    await adapterWithDefault.ask(SUBSCRIPTION, QUESTION);
    const binary = String(server.started[0]?.[0] ?? '');
    expect(binary.split('/node_modules/@openai/').at(-1)).toBe(
      'codex/vendor/x86_64-unknown-linux-musl/bin/codex',
    );
    expect(existsSync(binary)).toBe(true);
    expect(seen.map((call) => call.codex.codexPathOverride)).toStrictEqual([binary]);
  });
});

type Script = Readonly<Record<string, readonly string[]>>;

/**
 * Um app-server de mentira: cada mensagem escrita recebe as linhas do roteiro pela chave dela (o
 * método, ou `reply:<id>` para a resposta a um pedido dele); anota as mensagens e o encerramento.
 */
function appServer(script: Script) {
  const written: unknown[] = [];
  const killed: string[] = [];
  const listeners: ((text: string) => void)[] = [];
  const keySchema = z.object({ id: z.unknown().optional(), method: z.string().optional() });
  const reply = (line: string): void => {
    const message: unknown = JSON.parse(line);
    written.push(message);
    const { id, method } = keySchema.parse(message);
    const lines = script[method ?? `reply:${String(id)}`] ?? [];
    lines.forEach((out) => listeners.forEach((listener) => listener(`${out}\n`)));
  };
  const process: RunningCommand = {
    onOutput: (listener) => listeners.push(listener),
    write: (text) => text.split('\n').filter(Boolean).forEach(reply),
    kill: () => killed.push('kill'),
    exit: new Promise(() => {}),
  };
  const started: (readonly [string, readonly string[], Readonly<Record<string, string>>])[] = [];
  const runner: CommandRunner = {
    run: () => Promise.resolve(fail({ code: 'unscripted', message: 'Sem saída.' })),
    start: (command, args, env) => {
      started.push([command, args, env]);
      return ok(process);
    },
  };
  return { runner, written, killed, started };
}

const result = (id: number, value: unknown): string => JSON.stringify({ id, result: value });
const refusal = (id: number, message: string): string => JSON.stringify({ id, error: { message } });
const notice = (method: string, params: unknown): string => JSON.stringify({ method, params });
const asking = (id: number, method: string, params = {}) => JSON.stringify({ id, method, params });
const ended = (status: string): string => notice('turn/completed', { turn: { status } });

/** O começo de todo turno: apresentar-se, abrir a thread e começar o turno, que traz `events`. */
function turnScript(events: readonly string[], more: Script = {}): Script {
  return {
    initialize: [result(1, {})],
    'thread/start': [result(2, { thread: { id: 'th-1' } })],
    'turn/start': [result(3, { turn: { id: 'tu-1' } }), ...events],
    ...more,
  };
}

/** A conta pelo app-server: apresentar-se e o `account/read`, que responde `reply`. */
const accountScript = (reply: readonly string[]): Script => ({
  initialize: [result(1, {})],
  'account/read': reply,
});
const statusOf = (script: Script) => adapter(appServer(script).runner).status(SUBSCRIPTION);

const DENY: Answer = { kind: 'permission', decision: 'deny' };
type Decision = 'allow' | 'always' | 'deny';
const decide = (decision: Decision): Answer => ({ kind: 'permission', decision });

/** Quem responde os pedidos do turno: anota cada um e responde com `answers`, na ordem. */
function deciding(...answers: Answer[]): { asked: Ask[]; ask: Turn['ask'] } {
  const asked: Ask[] = [];
  const ask: Turn['ask'] = (request) => {
    asked.push(request);
    return Promise.resolve(answers.shift() ?? DENY);
  };
  return { asked, ask };
}

const RUNTIME = {
  provider: 'codex' as const,
  model: 'gpt-6.2-sol',
  reasoningEffort: 'low' as const,
  approvalPolicy: 'untrusted' as const,
  sandbox: 'read-only' as const,
};

/** Um turno de chat no Codex, com quem responde os pedidos dele. */
function turnOf({ ask }: Pick<Turn, 'ask'>): Turn {
  const base = { prompt: 'Faça', images: [], cwd: '/work', runtime: RUNTIME, mcp: [] };
  return { ...base, session: undefined, onStop: () => {}, ask };
}

/** Roda um turno no app-server de mentira: o servidor, com o que foi escrito. */
async function converse(script: Script, turn: Turn) {
  const server = appServer(script);
  await adapter(server.runner).converse(SUBSCRIPTION, turn, () => {});
  return { server };
}

const elicit = (id: number, mode: string): string =>
  asking(id, 'mcpServer/elicitation/request', { serverName: 'docs', message: 'Rodar?', mode });

const file = (id: number, extra: object): string =>
  asking(id, 'item/fileChange/requestApproval', extra);

const DOCS: McpServer = { name: 'docs', transport: 'stdio', command: 'x', args: [], env: {} };
const WEB: McpServer = { name: 'web', transport: 'http', url: 'https://m.dev/', headers: {} };
const named = (name: string): McpServer => ({ ...DOCS, name });
const OPENED: Script = {
  initialize: [result(1, {})],
  'thread/start': [result(2, { thread: { id: 'th-e' } })],
};
const unlisted = (message: string) => ({
  ok: false,
  error: { code: 'tools-unavailable', message: `O Codex não listou os MCPs: ${message}` },
});

describe('OpenaiSdkAdapter.tools', () => {
  test('[CODEX-BUS-U16] lists the MCP servers through an ephemeral thread with them in the config: the status and tools of each, in the order asked, only the ones asked', async () => {
    const data = [
      { name: 'codex_apps', runtimeStatus: 'connected', tools: {} },
      {
        name: 'docs',
        runtimeStatus: 'connected',
        authStatus: 'unsupported',
        toolsError: null,
        tools: {
          search: { name: 'search', description: 'Busca nos docs', inputSchema: {} },
          read: { name: 'read', description: null, inputSchema: {} },
        },
      },
      { name: 'web', runtimeStatus: 'failed', toolsError: 'MCP startup failed', tools: {} },
      { name: 'auth', runtimeStatus: 'authenticationRequired', tools: {} },
      { name: 'oauth', runtimeStatus: null, authStatus: 'notLoggedIn', tools: {} },
      { name: 'slow', runtimeStatus: 'starting', tools: {} },
    ];
    const server = appServer({ ...OPENED, 'mcpServerStatus/list': [result(3, { data })] });
    const others = ['auth', 'oauth', 'slow', 'gone'];
    expect(
      await adapter(server.runner).tools(SUBSCRIPTION, [WEB, DOCS, ...others.map(named)]),
    ).toStrictEqual({
      ok: true,
      value: [
        { server: 'web', status: 'failed', detail: 'MCP startup failed', tools: [] },
        {
          server: 'docs',
          status: 'connected',
          tools: [{ name: 'search', description: 'Busca nos docs' }, { name: 'read' }],
        },
        { server: 'auth', status: 'needs-auth', tools: [] },
        { server: 'oauth', status: 'needs-auth', tools: [] },
        { server: 'slow', status: 'pending', tools: [] },
        { server: 'gone', status: 'failed', detail: 'O Codex não listou o servidor.', tools: [] },
      ],
    });
    const stdio = { command: 'x', args: [], env: {} };
    const web = { url: 'https://m.dev/', http_headers: {} };
    const mcp = { web, docs: stdio, ...Object.fromEntries(others.map((name) => [name, stdio])) };
    expect(server.written.slice(2)).toStrictEqual([
      {
        method: 'thread/start',
        id: 2,
        params: { cwd: '/accounts/main', ephemeral: true, config: { mcp_servers: mcp } },
      },
      { method: 'mcpServerStatus/list', id: 3, params: { threadId: 'th-e' } },
    ]);
    expect(server.killed).toStrictEqual(['kill']);
  });

  test('[CODEX-BUS-U17] no servers asks nothing; an app-server that does not start, a refused step or an odd answer is the failure to list', async () => {
    const { runner, calls } = starting([]);
    expect(await adapter(runner).tools(SUBSCRIPTION, [])).toStrictEqual({ ok: true, value: [] });
    expect(calls).toStrictEqual([]);
    expect(await adapter(NOWHERE).tools(SUBSCRIPTION, [DOCS])).toStrictEqual({
      ok: false,
      error: { code: 'unscripted', message: 'Sem programa.' },
    });
    const listing = (script: Script) =>
      adapter(appServer(script).runner).tools(SUBSCRIPTION, [DOCS]);
    expect(await listing({ initialize: [refusal(1, 'velho demais')] })).toStrictEqual(
      unlisted('velho demais'),
    );
    expect(
      await listing({ initialize: [result(1, {})], 'thread/start': [result(2, {})] }),
    ).toStrictEqual(unlisted('a thread não abriu'));
    expect(
      await listing({ ...OPENED, 'mcpServerStatus/list': [result(3, { data: 'nada' })] }),
    ).toStrictEqual(unlisted('resposta inesperada'));
    expect(
      await listing({ ...OPENED, 'mcpServerStatus/list': [refusal(3, 'sem MCP')] }),
    ).toStrictEqual(unlisted('sem MCP'));
  });
});

describe('OpenaiSdkAdapter.converse (asks)', () => {
  test('[CODEX-BUS-U18] a file change asks with the summary of its changes; an MCP server asking for confirmation is accepted or declined', async () => {
    const people = deciding(decide('always'), decide('allow'), decide('allow'), decide('deny'));
    const changes = [{ path: 'a', kind: { type: 'add' } }];
    const change = { type: 'fileChange', id: 'p1', status: 'x', changes };
    const { server } = await converse(
      turnScript(
        [
          notice('item/started', { item: change }),
          file(20, { itemId: 'p1', reason: null }),
          elicit(21, 'form'),
          elicit(22, 'url'),
          elicit(23, 'form'),
          file(24, { itemId: 'p9', grantRoot: '/work' }),
          file(25, { broken: true }),
        ],
        { 'reply:24': [ended('completed')] },
      ),
      turnOf({ ask: people.ask }),
    );
    const mcp = { kind: 'permission', tool: 'mcp:docs', input: 'Rodar?' };
    expect(people.asked).toStrictEqual([
      { kind: 'permission', tool: 'patch', input: 'add a' },
      mcp,
      mcp,
      mcp,
      { kind: 'permission', tool: 'patch', input: '/work' },
    ]);
    const message = 'O Verbo ADE não atende item/fileChange/requestApproval.';
    expect(server.written.slice(4)).toStrictEqual([
      { id: 25, error: { code: -32601, message } },
      { id: 20, result: { decision: 'acceptForSession' } },
      { id: 21, result: { action: 'accept', content: {} } },
      { id: 22, result: { action: 'accept' } },
      { id: 23, result: { action: 'decline' } },
      { id: 24, result: { decision: 'decline' } },
    ]);
  });

  test('[CODEX-BUS-U19] questions for the person are asked with their options and answered by id; a request the chat does not handle is refused', async () => {
    const people = deciding({ kind: 'questions', answers: { 'Qual banco?': 'Postgres' } }, DENY);
    const options = [{ label: 'Postgres', description: 'Relacional' }];
    const questions = [
      { id: 'db', header: 'Banco', question: 'Qual banco?', options },
      { id: 'name', header: 'Nome', question: 'Que nome?', options: null },
    ];
    const input = (id: number, asked: unknown[]): string =>
      asking(id, 'item/tool/requestUserInput', { isBlocking: true, questions: asked });
    const { server } = await converse(
      turnScript(
        [
          asking(30, 'item/tool/call', { tool: 'x' }),
          input(31, questions),
          input(32, questions),
          input(33, []),
        ],
        { 'reply:32': [ended('completed')] },
      ),
      turnOf({ ask: people.ask }),
    );
    const listed = [
      { question: 'Qual banco?', header: 'Banco', options, multiSelect: false },
      { question: 'Que nome?', header: 'Nome', options: [], multiSelect: false },
    ];
    expect(people.asked).toStrictEqual([
      { kind: 'questions', questions: listed },
      { kind: 'questions', questions: listed },
    ]);
    expect(server.written.slice(4)).toStrictEqual([
      { id: 30, error: { code: -32601, message: 'O Verbo ADE não atende item/tool/call.' } },
      {
        id: 33,
        error: { code: -32601, message: 'O Verbo ADE não atende item/tool/requestUserInput.' },
      },
      { id: 31, result: { answers: { db: { answers: ['Postgres'] }, name: { answers: [''] } } } },
      { id: 32, result: { answers: { db: { answers: [''] }, name: { answers: [''] } } } },
    ]);
  });
});
