import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import { z } from 'zod';
import { defineContract } from '../../../../../shared/kernel/contract';
import type { Handler } from '../../../../../shared/kernel/handler';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Gate } from '../transport.provider';
import { WebsocketAdapter } from './websocket.adapter';

const contract = defineContract('notes', {
  read: {
    input: z.strictObject({ id: z.string() }),
    output: z.strictObject({ title: z.string() }),
  },
});

const reader: Handler = {
  contract: contract.read,
  handle: (input) => Promise.resolve(ok({ title: `nota ${JSON.stringify(input)}` })),
};

const server = { id: 's1', name: 'casa', version: '1.0.0', build: '1.0.0-1-1' };

/** Um porteiro com os tokens válidos (dá para revogar no meio) e os códigos de pareamento. */
function gate(tokens: Set<string>, codes: Readonly<Record<string, string>> = {}): Gate {
  return {
    info: () => ok(server),
    authorize: (token) =>
      (tokens.has(token) && ok(`device-${token}`)) ||
      fail({ code: 'unauthorized', message: 'Token revogado.' }),
    pair: (code, device) =>
      (code in codes && ok(`${codes[code] ?? ''}-${device}`)) ||
      fail({ code: 'invalid-code', message: 'Código inválido.' }),
  };
}

const roots: string[] = [];
const adapters: WebsocketAdapter[] = [];

function tempSocket(): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-ws-'));
  roots.push(root);
  return join(root, 'server.sock');
}

function adapter(): WebsocketAdapter {
  const created = new WebsocketAdapter();
  adapters.push(created);
  return created;
}

afterEach(async () => {
  await Promise.all(adapters.splice(0).map((item) => item.close()));
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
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
async function welcomed(path: string): Promise<Peer> {
  const peer = Peer.local(path);
  await peer.opened;
  peer.send({ type: 'hello', protocol: 1 });
  await peer.next();
  return peer;
}

const network = { enabled: true, host: '127.0.0.1', port: 48_731 };

describe('WebsocketAdapter', () => {
  test('[WEBS0-BUS-U01] listens on the local socket, only for the owner', async () => {
    const path = tempSocket();
    expect(await adapter().listen([reader], gate(new Set()), path)).toStrictEqual({
      ok: true,
      value: path,
    });
    expect(statSync(path).mode & 0o777).toBe(0o600);
  });

  test('[WEBS0-BUS-U02] over the local socket a hello without token is welcomed', async () => {
    const path = tempSocket();
    await adapter().listen([reader], gate(new Set()), path);
    const peer = Peer.local(path);
    await peer.opened;
    peer.send({ type: 'hello', protocol: 1 });
    expect(await peer.next()).toStrictEqual({ type: 'welcome', protocol: 1, server });
  });

  test('[WEBS0-BUS-U03] a call reaches the handler and the reply carries its id', async () => {
    const path = tempSocket();
    await adapter().listen([reader], gate(new Set()), path);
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
    await adapter().listen([reader], gate(new Set()), path);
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
    await adapter().listen([reader], gate(new Set()), path);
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

  test('[WEBS0-BUS-U06] a client of another protocol is refused and disconnected', async () => {
    const path = tempSocket();
    await adapter().listen([reader], gate(new Set()), path);
    const peer = Peer.local(path);
    await peer.opened;
    peer.send({ type: 'hello', protocol: 2 });
    expect(await peer.next()).toStrictEqual({
      type: 'refused',
      error: {
        code: 'protocol-mismatch',
        message: 'O servidor fala o protocolo 1; o cliente, o 2.',
      },
    });
    expect(await peer.closed).toStrictEqual({ code: 1008, reason: 'protocol-mismatch' });
  });

  test('[WEBS0-BUS-U07] a call before the hello is refused', async () => {
    const path = tempSocket();
    await adapter().listen([reader], gate(new Set()), path);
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
    await adapter().listen([reader], gate(new Set()), path);
    const stranger = Peer.local(path);
    await stranger.opened;
    stranger.socket.send('not json');
    const repeated = await welcomed(path);
    repeated.send({ type: 'hello', protocol: 1 });
    expect([await stranger.next(), await repeated.next()]).toStrictEqual([
      { type: 'refused', error: { code: 'invalid-frame', message: 'Quadro fora do protocolo.' } },
      {
        type: 'refused',
        error: { code: 'invalid-frame', message: 'Só chamadas depois do hello.' },
      },
    ]);
  });

  test('[WEBS0-BUS-U09] two handlers on the same channel are refused', async () => {
    expect(await adapter().listen([reader, reader], gate(new Set()), tempSocket())).toStrictEqual({
      ok: false,
      error: { code: 'repeated-channel', message: 'O canal notes:read tem mais de um handler.' },
    });
  });

  test('[WEBS0-BUS-U10] a socket where another server answers is already-running', async () => {
    const path = tempSocket();
    await adapter().listen([reader], gate(new Set()), path);
    expect(await adapter().listen([reader], gate(new Set()), path)).toStrictEqual({
      ok: false,
      error: { code: 'already-running', message: `Já há um servidor atendendo em ${path}.` },
    });
  });

  test('[WEBS0-BUS-U11] broadcast sends the event to every client and counts them', async () => {
    const path = tempSocket();
    const transport = adapter();
    await transport.listen([reader], gate(new Set()), path);
    const first = await welcomed(path);
    const second = await welcomed(path);
    expect(transport.broadcast('chats:changed', { id: 'c1' })).toStrictEqual({
      ok: true,
      value: 2,
    });
    expect([await first.next(), await second.next()]).toStrictEqual([
      { type: 'event', name: 'chats:changed', data: { id: 'c1' } },
      { type: 'event', name: 'chats:changed', data: { id: 'c1' } },
    ]);
  });

  test('[WEBS0-BUS-U12] closing disconnects the clients with going-away', async () => {
    const path = tempSocket();
    const transport = adapter();
    await transport.listen([reader], gate(new Set()), path);
    const peer = await welcomed(path);
    expect(await transport.close()).toStrictEqual({ ok: true, value: true });
    expect(await peer.closed).toStrictEqual({ code: 1001, reason: 'O servidor está parando.' });
  });

  test('[WEBS0-BUS-U13] the network is off unless enabled', async () => {
    const transport = adapter();
    expect(await transport.expose(null, null)).toStrictEqual({ ok: true, value: 'off' });
    expect(await transport.expose({ ...network, enabled: false }, null)).toStrictEqual({
      ok: true,
      value: 'off',
    });
  });

  test('[WEBS0-BUS-U14] over the network a hello without a valid token is unauthorized', async () => {
    const transport = adapter();
    await transport.listen([reader], gate(new Set(['good'])), tempSocket());
    expect(await transport.expose(network, null)).toStrictEqual({
      ok: true,
      value: 'ws://127.0.0.1:48731',
    });
    const bare = new Peer(new WebSocket('ws://127.0.0.1:48731'));
    const wrong = new Peer(new WebSocket('ws://127.0.0.1:48731'));
    await Promise.all([bare.opened, wrong.opened]);
    bare.send({ type: 'hello', protocol: 1 });
    wrong.send({ type: 'hello', protocol: 1, token: 'bad' });
    expect([await bare.next(), await wrong.next()]).toStrictEqual([
      {
        type: 'refused',
        error: { code: 'unauthorized', message: 'Esta máquina não está pareada.' },
      },
      { type: 'refused', error: { code: 'unauthorized', message: 'Token revogado.' } },
    ]);
    expect(await bare.closed).toStrictEqual({ code: 1008, reason: 'unauthorized' });
  });

  test('[WEBS0-BUS-U15] a token revoked mid-session refuses the next call and disconnects', async () => {
    const tokens = new Set(['good']);
    const transport = adapter();
    await transport.listen([reader], gate(tokens), tempSocket());
    await transport.expose({ ...network, port: 48_732 }, null);
    const peer = new Peer(new WebSocket('ws://127.0.0.1:48732'));
    await peer.opened;
    peer.send({ type: 'hello', protocol: 1, token: 'good' });
    expect(await peer.next()).toStrictEqual({ type: 'welcome', protocol: 1, server });
    peer.send({ type: 'call', id: 1, channel: 'notes:read', input: { id: 'n1' } });
    expect(await peer.next()).toStrictEqual({
      type: 'reply',
      id: 1,
      result: { ok: true, value: { title: 'nota {"id":"n1"}' } },
    });
    tokens.delete('good');
    peer.send({ type: 'call', id: 2, channel: 'notes:read', input: { id: 'n1' } });
    expect([await peer.next(), await peer.next()]).toStrictEqual([
      {
        type: 'reply',
        id: 2,
        result: { ok: false, error: { code: 'unauthorized', message: 'Token revogado.' } },
      },
      { type: 'refused', error: { code: 'unauthorized', message: 'Token revogado.' } },
    ]);
    expect(await peer.closed).toStrictEqual({ code: 1008, reason: 'unauthorized' });
  });

  test('[WEBS0-BUS-U16] a pair with a valid code gets the new token; a wrong code is refused', async () => {
    const transport = adapter();
    await transport.listen([reader], gate(new Set(), { '123456': 'tk' }), tempSocket());
    await transport.expose({ ...network, port: 48_733 }, null);
    const fresh = new Peer(new WebSocket('ws://127.0.0.1:48733'));
    const wrong = new Peer(new WebSocket('ws://127.0.0.1:48733'));
    await Promise.all([fresh.opened, wrong.opened]);
    fresh.send({ type: 'pair', protocol: 1, code: '123456', device: 'notebook' });
    wrong.send({ type: 'pair', protocol: 1, code: '000000', device: 'notebook' });
    expect([await fresh.next(), await wrong.next()]).toStrictEqual([
      { type: 'paired', protocol: 1, server, token: 'tk-notebook' },
      { type: 'refused', error: { code: 'invalid-code', message: 'Código inválido.' } },
    ]);
  });

  test('[WEBS0-BUS-U17] a port already taken is listen-failed', async () => {
    const first = adapter();
    const second = adapter();
    await first.expose({ ...network, port: 48_734 }, null);
    expect(await second.expose({ ...network, port: 48_734 }, null)).toStrictEqual({
      ok: false,
      error: {
        code: 'listen-failed',
        message: 'listen EADDRINUSE: address already in use 127.0.0.1:48734',
      },
    });
  });
});
