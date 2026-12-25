import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import type { CommandRunner, RunningCommand } from '../../../../../shared/kernel/command';
import { autonomyOf, translate } from '../../../../../shared/kernel/harness';
import { fail, ok } from '../../../../../shared/kernel/result';
import {
  delegateCallSchema,
  type AppTool,
  type Turn,
} from '../../../../../shared/schemas/chat.schema';
import {
  appToolsOf,
  codexPartsOf,
  commandHooksOf,
} from '../../../../../shared/schemas/codex.schema';
import { OpenaiSdkAdapter, type OpenaiSdkOptions } from './openai-sdk.adapter';

type Script = Readonly<Record<string, readonly string[]>>;

const keySchema = z.object({ id: z.unknown().optional(), method: z.string().optional() });

/**
 * Um app-server de mentira: cada mensagem escrita recebe as linhas do roteiro pela chave dela (o
 * método, ou `reply:<id>` para a resposta a um pedido dele); anota as mensagens escritas.
 */
function appServer(script: Script) {
  const written: unknown[] = [];
  const listeners: ((text: string) => void)[] = [];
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
    kill: () => {},
    exit: new Promise(() => {}),
  };
  const runner: CommandRunner = {
    run: () => Promise.resolve(fail({ code: 'unscripted', message: 'Sem saída.' })),
    start: () => ok(process),
  };
  return { runner, written };
}

const result = (id: number, value: unknown): string => JSON.stringify({ id, result: value });
const asking = (id: number, method: string, params: unknown): string =>
  JSON.stringify({ id, method, params });
const ended = JSON.stringify({
  method: 'turn/completed',
  params: { turn: { status: 'completed' } },
});

/** O que o app-server ouve quando pede uma ferramenta pelo caminho antigo (`item/tool/call`). */
const UNHANDLED = { code: -32601, message: 'O Verbo ADE não atende item/tool/call.' };

/** O endereço do servidor MCP do Verbo no turno. */
const URL = 'http://127.0.0.1:4100/mcp/segredo';

/** Expõe as ferramentas do app de mentira: anota as ferramentas de cada turno e cada fechamento. */
function exposing() {
  const exposed: AppTool[][] = [];
  const closes: string[] = [];
  const expose: NonNullable<OpenaiSdkOptions['expose']> = (tools) => {
    exposed.push([...tools]);
    return Promise.resolve(ok({ url: URL, close: () => void closes.push('close') }));
  };
  return { expose, exposed, closes };
}

/** A thread nova com só o servidor MCP do Verbo na configuração (nada de `dynamicTools`). */
const STARTED = {
  method: 'thread/start',
  id: 2,
  params: {
    cwd: '/work',
    model: 'gpt-6.2-sol',
    approvalPolicy: 'untrusted',
    sandbox: 'read-only',
    config: {
      features: { unified_exec: false },
      mcp_servers: {
        verbo: { url: URL, tool_timeout_sec: 86_400, default_tools_approval_mode: 'approve' },
      },
    },
  },
};

/** Um turno do Codex que pode delegar: anota cada tarefa e responde com a posição dela. */
function delegating(tasks: unknown[]): Turn {
  return {
    prompt: 'Faça',
    images: [],
    cwd: '/work',
    runtime: {
      provider: 'codex',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'low',
      approvalPolicy: 'untrusted',
      sandbox: 'read-only',
    },
    session: undefined,
    mcp: [],
    onStop: () => {},
    ask: () => Promise.resolve({ kind: 'permission', decision: 'deny' }),
    calls: {
      description: 'Passa tarefas.',
      start: (task) => Promise.resolve(`Passada: ${tasks.push(task)}`),
    },
  };
}

describe('OpenaiSdkAdapter.converse (validation)', () => {
  test('[CODEX-VAL-U01] the delegate tool goes to the Verbo MCP server, which checks its input and runs the delegation; a call the old way is refused', async () => {
    const args = { agent: 'revisor', task: 'Revise' };
    const server = appServer({
      initialize: [result(1, {})],
      'thread/start': [result(2, { thread: { id: 'th-1' } })],
      'turn/start': [
        result(3, { turn: { id: 'tu-1' } }),
        asking(50, 'item/tool/call', { callId: 'd1', tool: 'delegate', arguments: args }),
        asking(51, 'item/tool/call', { callId: 'd2', tool: 'outra', arguments: {} }),
        ended,
      ],
    });
    const tasks: unknown[] = [];
    const emitted: unknown[] = [];
    const host = exposing();
    expect(
      await new OpenaiSdkAdapter({
        baseEnv: {},
        longWait: 86_400_000,
        runner: server.runner,
        codex: () => ({ startThread: () => ({ run: () => Promise.reject(new Error('nunca')) }) }),
        binary: '/bin/codex',
        expose: host.expose,
      }).converse({ home: '/accounts/main', apiKey: undefined }, delegating(tasks), (event) =>
        emitted.push(event),
      ),
    ).toStrictEqual({ ok: true, value: { session: 'th-1', ok: true } });
    expect(server.written[2]).toStrictEqual(STARTED);
    expect(
      host.exposed.map((tools) => tools.map(({ name, description }) => [name, description])),
    ).toStrictEqual([[['delegate', 'Passa tarefas.']]]);
    const [delegate] = host.exposed[0] ?? [];
    expect(delegate?.input).toBe(delegateCallSchema);
    expect(delegate?.input.safeParse({ agent: 'x' }).success).toBe(false);
    expect(await delegate?.start(args)).toBe('Passada: 1');
    expect(tasks).toStrictEqual([args]);
    expect(server.written.slice(4)).toStrictEqual([
      { id: 50, error: UNHANDLED },
      { id: 51, error: UNHANDLED },
    ]);
    expect(emitted).toStrictEqual([]);
    expect(host.closes).toStrictEqual(['close']);
  });

  test('[CODEX-VAL-U02] the other tools of the app go to the Verbo MCP server after delegate, each with its own input; a call the old way is refused', async () => {
    const server = appServer({
      initialize: [result(1, {})],
      'thread/start': [result(2, { thread: { id: 'th-1' } })],
      'turn/start': [
        result(3, { turn: { id: 'tu-1' } }),
        asking(60, 'item/tool/call', {
          callId: 'r1',
          tool: 'run_tests',
          arguments: { suites: ['unit'] },
        }),
        ended,
      ],
    });
    const asked: unknown[] = [];
    const emitted: unknown[] = [];
    const input = z.object({ suites: z.array(z.string()).optional() });
    const tools = [
      {
        name: 'run_tests',
        description: 'Roda os testes.',
        input,
        start: (wanted: Record<string, unknown>) =>
          Promise.resolve(`Na fila: ${asked.push(wanted)}`),
      },
    ];
    const host = exposing();
    await new OpenaiSdkAdapter({
      baseEnv: {},
      longWait: 86_400_000,
      runner: server.runner,
      codex: () => ({ startThread: () => ({ run: () => Promise.reject(new Error('nunca')) }) }),
      binary: '/bin/codex',
      expose: host.expose,
    }).converse(
      { home: '/accounts/main', apiKey: undefined },
      { ...delegating([]), tools },
      (event) => emitted.push(event),
    );
    expect(server.written[2]).toStrictEqual(STARTED);
    expect(host.exposed.map((exposed) => exposed.map((tool) => tool.name))).toStrictEqual([
      ['delegate', 'run_tests'],
    ]);
    const [, runTests] = host.exposed[0] ?? [];
    expect(runTests).toBe(tools[0]);
    expect(runTests?.input.safeParse({ suites: 'unit' }).success).toBe(false);
    expect(await runTests?.start({ suites: ['unit'] })).toBe('Na fila: 1');
    expect(asked).toStrictEqual([{ suites: ['unit'] }]);
    expect(server.written.slice(4)).toStrictEqual([{ id: 60, error: UNHANDLED }]);
    expect(emitted).toStrictEqual([]);
    expect(host.closes).toStrictEqual(['close']);
  });
});

/** A fila de comandos que anota o que entrou e o que saiu. */
function gate() {
  const seen: string[] = [];
  return {
    seen,
    commands: {
      before: (entry: { id: string; command: string }) => {
        seen.push(`antes ${entry.id} ${entry.command}`);
        return Promise.resolve();
      },
      after: (id: string) => {
        seen.push(`depois ${id}`);
      },
    },
  };
}

describe('OpenaiSdkAdapter app tools', () => {
  test('[CODEX-VAL-U03] the hook that waits for the command queue holds the turn for the long wait', () => {
    const hooks = commandHooksOf(7200);
    expect(hooks.hooks.PreToolUse[0]?.hooks[0]?.timeout).toBe(7200);
    expect(hooks.hooks.PostToolUse[0]?.hooks[0]?.tool).toBe('command_after');
  });

  test('[CODEX-VAL-U04] the queue tools pass the command through, and an entry out of the schema is refused without running', async () => {
    const queue = gate();
    const [before, after] = appToolsOf({ commands: queue.commands });
    expect(await before?.start({ id: 'b1', command: 'ls', cwd: '/tmp' })).toBe('{}');
    expect(await after?.start({ id: 'b1' })).toBe('{}');
    expect(await before?.start({ id: 'b2' })).toBe(
      'Entrada inválida: ✖ Invalid input: expected string, received undefined\n  → at command\n✖ Invalid input: expected string, received undefined\n  → at cwd',
    );
    expect(queue.seen).toStrictEqual(['antes b1 ls', 'depois b1']);
  });

  test('[CODEX-VAL-U05] a delegate call out of the schema is refused, the valid one reaches the chat', async () => {
    const calls: unknown[] = [];
    const [delegate] = appToolsOf({
      calls: {
        description: 'Delega',
        start: (call) => {
          calls.push(call);
          return Promise.resolve('feito');
        },
      },
    });
    expect(await delegate?.start({ agent: '' })).toBe(
      'Entrada inválida: ✖ Too small: expected string to have >=1 characters\n  → at agent\n✖ Invalid input: expected string, received undefined\n  → at task',
    );
    expect(await delegate?.start({ agent: 'escritor', task: 'Um conto' })).toBe('feito');
    expect(calls).toStrictEqual([{ agent: 'escritor', task: 'Um conto' }]);
  });
});

describe('codexPartsOf', () => {
  test('[CODEX-VAL-U06] the total of Codex splits into an estimated system prompt (its own and the instructions), the app tools and the messages, none past the total', () => {
    const tool = {
      name: 'sandbox_start',
      description: 'Sobe a aplicação.',
      input: z.object({ path: z.string().optional() }),
      start: () => Promise.resolve(''),
    };
    const [system, mcp, messages] = codexPartsOf(50_000, {
      instructions: 'x'.repeat(4000),
      tools: [tool],
    });
    expect([system, mcp?.part, messages?.part]).toStrictEqual([
      { part: 'system', tokens: 11_000 },
      'mcp',
      'messages',
    ]);
    expect((mcp?.tokens ?? 0) > 0 && 50_000 - 11_000 - (mcp?.tokens ?? 0)).toBe(messages?.tokens);
    expect(codexPartsOf(3000, { tools: [] })).toStrictEqual([
      { part: 'system', tokens: 3000 },
      { part: 'mcp', tokens: 0 },
      { part: 'messages', tokens: 0 },
    ]);
  });
});

describe('OpenaiSdkAdapter.descriptor', () => {
  test('[CODEX-VAL-U07] each autonomy translated to Codex reads back as itself; the default runtime reads as ask, and never on read-only as plan', () => {
    const { descriptor } = new OpenaiSdkAdapter({
      baseEnv: {},
      longWait: 86_400_000,
      runner: appServer({}).runner,
      codex: () => ({ startThread: () => ({ run: () => Promise.reject(new Error('nunca')) }) }),
      binary: '/bin/codex',
    });
    const chat = { model: 'gpt-6.2-sol', effort: 'low' } as const;
    const plan = translate(descriptor, { ...chat, autonomy: 'plan' });
    const ask = translate(descriptor, { ...chat, autonomy: 'ask' });
    const auto = translate(descriptor, { ...chat, autonomy: 'auto' });
    const full = translate(descriptor, { ...chat, autonomy: 'full' });
    expect(autonomyOf(descriptor, plan)).toBe('plan');
    expect(autonomyOf(descriptor, ask)).toBe('ask');
    expect(autonomyOf(descriptor, auto)).toBe('auto');
    expect(autonomyOf(descriptor, full)).toBe('full');
    const runtime = {
      provider: 'codex',
      model: 'gpt-6.2-sol',
      approvalPolicy: 'on-request',
      sandbox: 'workspace-write',
    };
    expect(autonomyOf(descriptor, runtime)).toBe('ask');
    expect(
      autonomyOf(descriptor, { ...runtime, approvalPolicy: 'never', sandbox: 'read-only' }),
    ).toBe('plan');
  });
});

/** O Codex sobre o app-server de mentira dado. */
function codexOn(runner: CommandRunner): OpenaiSdkAdapter {
  return new OpenaiSdkAdapter({
    baseEnv: {},
    longWait: 86_400_000,
    runner,
    codex: () => ({ startThread: () => ({ run: () => Promise.reject(new Error('nunca')) }) }),
    binary: '/bin/codex',
  });
}

const ACCOUNT = { home: '/accounts/main', apiKey: undefined };

describe('OpenaiSdkAdapter.models', () => {
  test('[CODEX-VAL-U08] lists the models the app-server offers, without the hidden ones, and the descriptor declares them', async () => {
    const listed = {
      data: [
        { model: 'gpt-6.3-astra', displayName: 'GPT-6.3-Astra', hidden: false, isDefault: true },
        { model: 'gpt-6-old', displayName: 'GPT-6 Old', hidden: true, isDefault: false },
        { model: 'gpt-6.2-sol', displayName: 'GPT-6.2-Sol', hidden: false, isDefault: false },
      ],
      nextCursor: null,
    };
    const server = appServer({ initialize: [result(1, {})], 'model/list': [result(2, listed)] });
    const codex = codexOn(server.runner);
    const models = {
      models: [
        { id: 'gpt-6.3-astra', name: 'GPT-6.3-Astra' },
        { id: 'gpt-6.2-sol', name: 'GPT-6.2-Sol' },
      ],
      defaultModel: 'gpt-6.3-astra',
    };
    expect(await codex.models(ACCOUNT)).toStrictEqual({ ok: true, value: models });
    expect(server.written[2]).toStrictEqual({ method: 'model/list', id: 2, params: {} });
    expect([codex.descriptor.models, codex.descriptor.defaultModel]).toStrictEqual([
      models.models,
      models.defaultModel,
    ]);
  });

  test('[CODEX-VAL-U09] a refusal or an empty list fails, and the descriptor keeps the models it knew', async () => {
    const refused = JSON.stringify({ id: 2, error: { message: 'sem login' } });
    const codex = codexOn(
      appServer({ initialize: [result(1, {})], 'model/list': [refused] }).runner,
    );
    const known = codex.descriptor;
    expect(await codex.models(ACCOUNT)).toStrictEqual({
      ok: false,
      error: { code: 'models-unavailable', message: 'O Codex não listou os modelos: sem login' },
    });
    const empty = result(2, { data: [{ model: 'x', displayName: 'X', hidden: true }] });
    expect(
      await codexOn(
        appServer({ initialize: [result(1, {})], 'model/list': [empty] }).runner,
      ).models(ACCOUNT),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'models-unavailable',
        message: 'O Codex não listou os modelos: nenhum modelo',
      },
    });
    expect(codex.descriptor).toStrictEqual(known);
  });
});
