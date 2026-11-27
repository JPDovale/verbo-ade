import { describe, expect, test } from 'vitest';
import type { CommandOutput, RunningCommand } from './command';
import type { AppError } from './error';
import { JsonRpc, type JsonRpcMessage } from './json-rpc';
import { ok, type Result } from './result';

/**
 * Um programa de mentira: anota o que foi escrito, e `say` faz a saída dele chegar (em pedaços, como
 * chega de verdade); `end` o encerra.
 */
function program() {
  const written: string[] = [];
  const listeners: ((text: string) => void)[] = [];
  const ends: ((output: Result<CommandOutput, AppError>) => void)[] = [];
  const running: RunningCommand = {
    onOutput: (listener) => listeners.push(listener),
    write: (text) => written.push(text),
    kill: () => {},
    exit: new Promise((resolve) => {
      ends.push(resolve);
    }),
  };
  const say = (text: string): void => listeners.forEach((listener) => listener(text));
  return {
    running,
    written,
    say,
    end: () => ends.forEach((end) => end(ok({ code: 0, stdout: '', stderr: '' }))),
  };
}

/** Uma conversa com o programa, com as mensagens que não são respostas anotadas. */
function talking() {
  const fake = program();
  const received: JsonRpcMessage[] = [];
  const timers: (() => void)[] = [];
  const rpc = new JsonRpc(
    fake.running,
    (message) => received.push(message),
    (_ms, run) => timers.push(run),
  );
  return { ...fake, rpc, received, timers };
}

describe('JsonRpc', () => {
  test('[JSONRP-BUS-U01] each request gets the next id and is answered by the reply with its id, even when the reply comes in pieces among logs', async () => {
    const { rpc, written, say, received } = talking();
    const first = rpc.request('thread/start', { cwd: '/w' });
    const second = rpc.request('turn/start', { text: 'oi' });
    say('carregando…\n{"id":2,"result":{"turn"');
    say(':"t1"}}\n{"id":1,"error":{"message":"não"}}\n');
    expect(await second).toStrictEqual({ id: 2, result: { turn: 't1' } });
    expect(await first).toStrictEqual({ id: 1, error: { message: 'não' } });
    expect(written).toStrictEqual([
      '{"method":"thread/start","id":1,"params":{"cwd":"/w"}}\n',
      '{"method":"turn/start","id":2,"params":{"text":"oi"}}\n',
    ]);
    expect(received).toStrictEqual([]);
  });

  test('[JSONRP-BUS-U02] notifications, requests of the program and replies nobody waits for go to whoever listens; the program is answered or refused', () => {
    const { rpc, written, say, received } = talking();
    say('{"method":"turn/started","params":{"id":"t1"}}\n');
    say('{"id":0,"method":"approve","params":{"command":"ls"}}\n{"id":9,"result":{}}\n');
    rpc.answer(0, { decision: 'accept' });
    rpc.refuse('x', 'não atendo');
    rpc.notify('initialized');
    expect(received).toStrictEqual([
      { method: 'turn/started', params: { id: 't1' } },
      { id: 0, method: 'approve', params: { command: 'ls' } },
      { id: 9, result: {} },
    ]);
    expect(written).toStrictEqual([
      '{"id":0,"result":{"decision":"accept"}}\n',
      '{"id":"x","error":{"code":-32601,"message":"não atendo"}}\n',
      '{"method":"initialized"}\n',
    ]);
  });

  test('[JSONRP-BUS-U03] a request without reply in time, or when the program ends, is answered with the error', async () => {
    const { rpc, end, timers } = talking();
    const late = rpc.request('slow', {}, 1);
    timers.forEach((run) => run());
    expect(await late).toStrictEqual({ error: { message: 'sem resposta a tempo' } });
    const waiting = rpc.request('never', {});
    end();
    expect(await waiting).toStrictEqual({ error: { message: 'o programa terminou' } });
  });

  test('[JSONRP-BUS-U04] the handshake introduces itself and, accepted, says it is ready; refused, says nothing more', async () => {
    const accepted = talking();
    const hello = accepted.rpc.handshake({ clientInfo: { name: 'imago' } });
    accepted.say('{"id":1,"result":{"userAgent":"codex"}}\n');
    expect(await hello).toStrictEqual({ id: 1, result: { userAgent: 'codex' } });
    expect(accepted.written).toStrictEqual([
      '{"method":"initialize","id":1,"params":{"clientInfo":{"name":"imago"}}}\n',
      '{"method":"initialized"}\n',
    ]);
    const refused = talking();
    const no = refused.rpc.handshake({}, 50);
    refused.say('{"id":1,"error":{"message":"velho demais"}}\n');
    expect(await no).toStrictEqual({ id: 1, error: { message: 'velho demais' } });
    expect(refused.written).toStrictEqual(['{"method":"initialize","id":1,"params":{}}\n']);
  });
});
