import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import { z } from 'zod';
import { defineContract } from '../../../../../shared/kernel/contract';
import { defineEvents } from '../../../../../shared/kernel/events';
import type { Handler } from '../../../../../shared/kernel/handler';
import { ok } from '../../../../../shared/kernel/result';
import { MemoryMock } from '../../log/mocks/memory.mock';
import type { Gate } from '../transport.provider';
import { WebsocketAdapter } from './websocket.adapter';

const contract = defineContract('notes', {
  read: {
    input: z.strictObject({ id: z.string() }),
    output: z.strictObject({ title: z.string() }),
  },
  erase: {
    input: z.strictObject({ id: z.string() }),
    output: z.strictObject({ erased: z.boolean() }),
  },
});

/** Um handler com defeito: lança em vez de devolver um `Result`. */
const broken: Handler = {
  contract: contract.erase,
  handle: () => Promise.reject(new Error('quebrou')),
};

const reader: Handler = {
  contract: contract.read,
  handle: (input) => Promise.resolve(ok({ title: `nota ${JSON.stringify(input)}` })),
};

const events = defineEvents('notes', { changed: z.strictObject({ id: z.string().min(1) }) });

const server = { id: 's1', name: 'casa', version: '1.0.0', build: '1.0.0-1-1' };

/** O `hello` de um cliente desta versão: a faixa que ele fala. */
const HELLO = { type: 'hello', protocol: { min: 2, max: 2 } };

/** O porteiro: diz quem é o servidor. */
const gate: Gate = { info: () => ok(server) };

const roots: string[] = [];
const adapters: WebsocketAdapter[] = [];
const logs: MemoryMock[] = [];

function tempSocket(): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-ws-'));
  roots.push(root);
  return join(root, 'server.sock');
}

function adapter(): WebsocketAdapter {
  const log = new MemoryMock();
  const created = new WebsocketAdapter(log);
  adapters.push(created);
  logs.push(log);
  return created;
}

afterEach(async () => {
  await Promise.all(adapters.splice(0).map((item) => item.close()));
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
  logs.splice(0);
});

/** Um cliente `ws`: os quadros chegam numa fila, lida em ordem com `next()`. */
class Peer {
  private readonly frames: unknown[] = [];
  private readonly waiting: ((frame: unknown) => void)[] = [];
  readonly opened: Promise<void>;
  readonly closed: Promise<{ code: number; reason: string }>;

  constructor(readonly socket: WebSocket) {
    socket.on('message', (raw) => {
      const frame: unknown = JSON.parse(String(raw));
      this.frames.push(frame);
      this.flush();
    });
    this.opened = new Promise((resolve) => {
      socket.once('open', () => resolve());
    });
    this.closed = new Promise((resolve) => {
      socket.once('close', (code, reason) => resolve({ code, reason: reason.toString() }));
    });
  }

  static local(path: string): Peer {
    return new Peer(new WebSocket(`ws+unix:${path}:/`));
  }

  send(frame: unknown): void {
    this.socket.send(JSON.stringify(frame));
  }

  next(): Promise<unknown> {
    return new Promise((resolve) => {
      this.waiting.push(resolve);
      this.flush();
    });
  }

  private flush(): void {
    const count = Math.min(this.frames.length, this.waiting.length);
    const frames = this.frames.splice(0, count);
    this.waiting.splice(0, count).forEach((resolve, index) => resolve(frames[index]));
  }
}

/** Um cliente do socket local já recebido (`hello` → `welcome`). */
async function welcomed(path: string, greeting: object = HELLO): Promise<Peer> {
  const peer = Peer.local(path);
  await peer.opened;
  peer.send(greeting);
  await peer.next();
  return peer;
}

describe('WebsocketAdapter', () => {
  test('[WEBS0-BUS-U01] listens on the local socket, only for the owner', async () => {
    const path = tempSocket();
    expect(await adapter().listen([reader], gate, path)).toStrictEqual({
      ok: true,
      value: path,
    });
    expect(statSync(path).mode & 0o777).toBe(0o600);
  });

  test('[WEBS0-BUS-U02] over the local socket a hello is welcomed with the version chosen', async () => {
    const path = tempSocket();
    await adapter().listen([reader], gate, path);
    const peer = Peer.local(path);
    await peer.opened;
    peer.send({ ...HELLO, protocol: { min: 1, max: 5 }, future: true });
    expect(await peer.next()).toStrictEqual({
      type: 'welcome',
      protocol: 2,
      range: { min: 2, max: 2 },
      capabilities: ['events'],
      server,
    });
  });

  test('[WEBS0-BUS-U03] a call reaches the handler and the reply carries its id', async () => {
    const path = tempSocket();
    await adapter().listen([reader], gate, path);
    const peer = await welcomed(path);
    peer.send({ type: 'call', id: 7, channel: 'notes:read', input: { id: 'n1' } });
    expect(await peer.next()).toStrictEqual({
      type: 'reply',
      id: 7,
      result: { ok: true, value: { title: 'nota {"id":"n1"}' } },
    });
  });

  test('[WEBS0-BUS-U04] the input of a call is validated by the contract', async () => {
    const path = tempSocket();
    await adapter().listen([reader], gate, path);
    const peer = await welcomed(path);
    peer.send({ type: 'call', id: 1, channel: 'notes:read', input: {} });
    expect(await peer.next()).toStrictEqual({
      type: 'reply',
      id: 1,
      result: {
        ok: false,
        error: {
          code: 'invalid-input',
          message: 'id: Invalid input: expected string, received undefined',
        },
      },
    });
  });

  test('[WEBS0-BUS-U05] a call to a channel nobody serves is unknown-channel', async () => {
    const path = tempSocket();
    await adapter().listen([reader], gate, path);
    const peer = await welcomed(path);
    peer.send({ type: 'call', id: 2, channel: 'notes:write', input: {} });
    expect(await peer.next()).toStrictEqual({
      type: 'reply',
      id: 2,
      result: {
        ok: false,
        error: { code: 'unknown-channel', message: 'O servidor não atende notes:write.' },
      },
    });
  });

  test('[WEBS0-BUS-U06] a client with no version in common is refused and disconnected', async () => {
    const path = tempSocket();
    await adapter().listen([reader], gate, path);
    const peer = Peer.local(path);
    await peer.opened;
    peer.send({ type: 'hello', protocol: 1 });
    expect(await peer.next()).toStrictEqual({
      type: 'refused',
      error: {
        code: 'protocol-mismatch',
        message: 'O servidor fala o protocolo 2; o cliente, 1.',
      },
    });
    expect(await peer.closed).toStrictEqual({ code: 1008, reason: 'protocol-mismatch' });
  });

  test('[WEBS0-BUS-U07] a call before the hello is refused', async () => {
    const path = tempSocket();
    await adapter().listen([reader], gate, path);
    const peer = Peer.local(path);
    await peer.opened;
    peer.send({ type: 'call', id: 1, channel: 'notes:read', input: { id: 'n1' } });
    expect(await peer.next()).toStrictEqual({
      type: 'refused',
      error: { code: 'hello-first', message: 'Apresente-se antes de chamar.' },
    });
    expect(await peer.closed).toStrictEqual({ code: 1008, reason: 'hello-first' });
  });

  test('[WEBS0-BUS-U08] a frame outside the protocol, or a second hello, is invalid-frame', async () => {
    const path = tempSocket();
    await adapter().listen([reader], gate, path);
    const stranger = Peer.local(path);
    await stranger.opened;
    stranger.socket.send('not json');
    const repeated = await welcomed(path);
    repeated.send(HELLO);
    expect([await stranger.next(), await repeated.next()]).toStrictEqual([
      { type: 'refused', error: { code: 'invalid-frame', message: 'Quadro fora do protocolo.' } },
      {
        type: 'refused',
        error: { code: 'invalid-frame', message: 'Só chamadas depois do hello.' },
      },
    ]);
  });

  test('[WEBS0-BUS-U09] two handlers on the same channel are refused', async () => {
    expect(await adapter().listen([reader, reader], gate, tempSocket())).toStrictEqual({
      ok: false,
      error: { code: 'repeated-channel', message: 'O canal notes:read tem mais de um handler.' },
    });
  });

  test('[WEBS0-BUS-U10] a socket where another server answers is already-running', async () => {
    const path = tempSocket();
    await adapter().listen([reader], gate, path);
    expect(await adapter().listen([reader], gate, path)).toStrictEqual({
      ok: false,
      error: { code: 'already-running', message: `Já há um servidor atendendo em ${path}.` },
    });
  });

  test('[WEBS0-BUS-U11] publish sends the event of the contract to every client and counts them', async () => {
    const path = tempSocket();
    const transport = adapter();
    await transport.listen([reader], gate, path);
    const first = await welcomed(path);
    const second = await welcomed(path);
    expect(transport.publish(events.changed, { id: 'c1' })).toStrictEqual({ ok: true, value: 2 });
    expect([await first.next(), await second.next()]).toStrictEqual([
      { type: 'event', name: 'notes:changed', data: { id: 'c1' } },
      { type: 'event', name: 'notes:changed', data: { id: 'c1' } },
    ]);
  });

  test('[WEBS0-BUS-U16] an event out of its schema is refused and goes to nobody', () => {
    expect(adapter().publish(events.changed, { id: '' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-event',
        message: 'notes:changed: id: Too small: expected string to have >=1 characters',
      },
    });
  });

  test('[WEBS0-BUS-U14] events with the same key in a quick row become the first and the last', async () => {
    const path = tempSocket();
    const transport = adapter();
    await transport.listen([reader], gate, path);
    const peer = await welcomed(path);
    expect([
      transport.publish(events.changed, { id: 'a' }, 'k'),
      transport.publish(events.changed, { id: 'b' }, 'k'),
      transport.publish(events.changed, { id: 'c' }, 'k'),
    ]).toStrictEqual([
      { ok: true, value: 1 },
      { ok: true, value: 0 },
      { ok: true, value: 0 },
    ]);
    expect([await peer.next(), await peer.next()]).toStrictEqual([
      { type: 'event', name: 'notes:changed', data: { id: 'a' } },
      { type: 'event', name: 'notes:changed', data: { id: 'c' } },
    ]);
  });

  test('[WEBS0-BUS-U15] the clients with a capability are its audience, and each arrival is told', async () => {
    const path = tempSocket();
    const transport = adapter();
    const arrived: string[] = [];
    transport.arrivals('browser.pilot', (client) => arrived.push(client));
    await transport.listen([reader], gate, path);
    await welcomed(path);
    await welcomed(path, { ...HELLO, client: { id: 'ui-1', capabilities: ['browser.pilot'] } });
    await welcomed(path, {
      ...HELLO,
      client: { id: 'ui-2', capabilities: ['events', 'browser.pilot'] },
    });
    expect(transport.audience('browser.pilot')).toStrictEqual({
      ok: true,
      value: ['ui-1', 'ui-2'],
    });
    expect(arrived).toStrictEqual(['ui-1', 'ui-2']);
  });

  test('[WEBS0-BUS-U12] closing disconnects the clients with going-away', async () => {
    const path = tempSocket();
    const transport = adapter();
    await transport.listen([reader], gate, path);
    const peer = await welcomed(path);
    expect(await transport.close()).toStrictEqual({ ok: true, value: true });
    expect(await peer.closed).toStrictEqual({ code: 1001, reason: 'O servidor está parando.' });
  });

  test('[WEBS0-BUS-U13] a handler that throws answers internal, keeps serving and is logged', async () => {
    const path = tempSocket();
    await adapter().listen([reader, broken], gate, path);
    const peer = await welcomed(path);
    peer.send({ type: 'call', id: 3, channel: 'notes:erase', input: { id: 'n1' } });
    expect(await peer.next()).toStrictEqual({
      type: 'reply',
      id: 3,
      result: {
        ok: false,
        error: { code: 'internal', message: 'Erro interno ao atender notes:erase (registro l1).' },
      },
    });
    peer.send({ type: 'call', id: 4, channel: 'notes:read', input: { id: 'n2' } });
    expect(await peer.next()).toStrictEqual({
      type: 'reply',
      id: 4,
      result: { ok: true, value: { title: 'nota {"id":"n2"}' } },
    });
    const [entry] = logs[0]?.entries ?? [];
    expect([entry?.id, entry?.level, entry?.scope, entry?.message]).toStrictEqual([
      'l1',
      'error',
      'notes:erase',
      'O handler lançou uma exceção.',
    ]);
  });
});
