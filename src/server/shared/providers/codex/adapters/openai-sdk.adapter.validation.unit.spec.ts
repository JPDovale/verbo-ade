import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import type { CommandRunner, RunningCommand } from '../../../../../shared/kernel/command';
import { fail, ok } from '../../../../../shared/kernel/result';
import { delegateJsonSchema, type Turn } from '../../../../../shared/schemas/chat.schema';
import { OpenaiSdkAdapter } from './openai-sdk.adapter';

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

const REFUSED = 'O Verbo ADE não tem a ferramenta outra, ou a entrada não serve.';
const BAD_INPUT = 'O Verbo ADE não tem a ferramenta delegate, ou a entrada não serve.';

/** O que o app responde ao modelo por uma ferramenta dele. */
const answer = (text: string, success: boolean) => ({
  contentItems: [{ type: 'inputText', text }],
  success,
});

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
  test('[CODEX-VAL-U01] the delegate tool goes to the thread; a valid call runs the delegation, an unknown tool or a bad input is refused to the model', async () => {
    const args = { agent: 'revisor', task: 'Revise' };
    const server = appServer({
      initialize: [result(1, {})],
      'thread/start': [result(2, { thread: { id: 'th-1' } })],
      'turn/start': [
        result(3, { turn: { id: 'tu-1' } }),
        asking(50, 'item/tool/call', { callId: 'd1', tool: 'delegate', arguments: args }),
        asking(51, 'item/tool/call', { callId: 'd2', tool: 'outra', arguments: {} }),
        asking(52, 'item/tool/call', { callId: 'd3', tool: 'delegate', arguments: { agent: 'x' } }),
      ],
      'reply:50': [ended],
    });
    const tasks: unknown[] = [];
    const emitted: unknown[] = [];
    await new OpenaiSdkAdapter({
      baseEnv: {},
      runner: server.runner,
      codex: () => ({ startThread: () => ({ run: () => Promise.reject(new Error('nunca')) }) }),
      binary: '/bin/codex',
    }).converse({ home: '/accounts/main', apiKey: undefined }, delegating(tasks), (event) =>
      emitted.push(event),
    );
    const thread = z.object({ params: z.object({ dynamicTools: z.unknown() }) });
    expect(thread.parse(server.written[2]).params.dynamicTools).toStrictEqual([
      {
        type: 'function',
        name: 'delegate',
        description: 'Passa tarefas.',
        inputSchema: delegateJsonSchema,
      },
    ]);
    expect(tasks).toStrictEqual([args]);
    expect(server.written.slice(4)).toStrictEqual([
      { id: 51, result: answer(REFUSED, false) },
      { id: 52, result: answer(BAD_INPUT, false) },
      { id: 50, result: answer('Passada: 1', true) },
    ]);
    expect(emitted).toStrictEqual([
      { type: 'tool', call: 'd1', name: 'verbo.delegate', input: JSON.stringify(args) },
      { type: 'tool', call: 'd2', name: 'verbo.outra', input: '{}' },
      { type: 'result', call: 'd2', ok: false, summary: REFUSED, output: REFUSED },
      { type: 'tool', call: 'd3', name: 'verbo.delegate', input: '{"agent":"x"}' },
      { type: 'result', call: 'd3', ok: false, summary: BAD_INPUT, output: BAD_INPUT },
      { type: 'result', call: 'd1', ok: true, summary: 'Passada: 1', output: 'Passada: 1' },
    ]);
  });
});
