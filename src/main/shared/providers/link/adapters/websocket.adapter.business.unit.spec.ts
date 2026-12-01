import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { WebSocketServer, type WebSocket } from 'ws';
import { z } from 'zod';
import { clientFrameSchema, type ClientFrame } from '../../../../../shared/schemas/wire.schema';
import { WebsocketAdapter } from './websocket.adapter';

const idOf = z.object({ id: z.number() });

const SERVER = { id: 'srv-1', name: 'aqui', version: '1.0.0', build: 'b1' };

type Answer = (frame: ClientFrame, socket: WebSocket) => void;

/** O roteiro do servidor de mentira: o que ele faz com cada tipo de quadro. */
type Script = Partial<Record<ClientFrame['type'], Answer>>;

interface Fake {
  /** O socket do Unix onde ele escuta. */
  readonly path: string;
  /** O endereço `ws+unix:` do mesmo socket, para alcançá-lo como um remoto. */
  readonly address: string;
  /** Os quadros que recebeu, em ordem. */
  readonly frames: ClientFrame[];
  /** As conexões que aceitou, em ordem. */
  readonly sockets: WebSocket[];
}

const roots: string[] = [];
const servers: { http: Server; wss: WebSocketServer }[] = [];
const adapters: WebsocketAdapter[] = [];

function tempFolder(): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-link-'));
  roots.push(root);
  return root;
}

function send(socket: WebSocket, frame: unknown): void {
  socket.send(JSON.stringify(frame));
}

async function fake(script: Script): Promise<Fake> {
  const path = join(tempFolder(), 's.sock');
  const http = createServer();
  const wss = new WebSocketServer({ server: http });
  servers.push({ http, wss });
  const frames: ClientFrame[] = [];
  const sockets: WebSocket[] = [];
  wss.on('connection', (socket) => {
    sockets.push(socket);
    socket.on('message', (raw) => {
      const frame = clientFrameSchema.parse(JSON.parse(raw.toString()));
      frames.push(frame);
      script[frame.type]?.(frame, socket);
    });
  });
  await new Promise<void>((resolve) => {
    http.listen(path, resolve);
  });
  return { path, address: `ws+unix:${path}:/`, frames, sockets };
}

const welcoming: Answer = (_frame, socket) =>
  send(socket, { type: 'welcome', protocol: 1, server: SERVER });

/** Responde cada chamada com o canal e a entrada que recebeu. */
const echoing: Answer = (frame, socket) =>
  send(socket, { type: 'reply', id: idOf.parse(frame).id, result: { ok: true, value: frame } });

function adapter(
  socket: string,
  extra: { revive?: () => void; waitMs?: number } = {},
): WebsocketAdapter {
  const link = new WebsocketAdapter({ socket, device: 'notebook', ...extra });
  adapters.push(link);
  return link;
}

afterEach(async () => {
  // Uma recusa encerra as tentativas de reconectar de cada adapter.
  const refuser = await fake({
    hello: (_frame, socket) => {
      send(socket, { type: 'refused', error: { code: 'bye', message: 'fim' } });
      socket.close();
    },
  });
  await Promise.all(
    adapters.splice(0).map((link) => link.connect({ address: refuser.address, token: null })),
  );
  servers.splice(0).forEach(({ http, wss }) => {
    wss.clients.forEach((client) => client.terminate());
    wss.close();
    http.close();
  });
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

describe('WebsocketAdapter', () => {
  test('[WEBSOC-BUS-U01] connects to this machine through the local socket, saying hello without a token', async () => {
    const server = await fake({ hello: welcoming });
    const link = adapter(server.path);
    expect(link.status()).toStrictEqual({
      ok: true,
      value: { state: 'offline', server: null, error: null },
    });
    expect(await link.connect({ address: null, token: null })).toStrictEqual({
      ok: true,
      value: SERVER,
    });
    expect(server.frames).toStrictEqual([{ type: 'hello', protocol: 1 }]);
    expect(link.status()).toStrictEqual({
      ok: true,
      value: { state: 'connected', server: SERVER, error: null },
    });
  });

  test('[WEBSOC-BUS-U02] a remote server is reached by its address, with the token', async () => {
    const server = await fake({ hello: welcoming });
    const link = adapter(join(tempFolder(), 'none.sock'));
    expect(await link.connect({ address: server.address, token: 'tok-1' })).toStrictEqual({
      ok: true,
      value: SERVER,
    });
    expect(server.frames).toStrictEqual([{ type: 'hello', protocol: 1, token: 'tok-1' }]);
  });

  test('[WEBSOC-BUS-U03] a call is answered by the reply with its id', async () => {
    const server = await fake({ hello: welcoming, call: echoing });
    const link = adapter(server.path);
    await link.connect({ address: null, token: null });
    expect(await link.call('chats:list', { a: 1 })).toStrictEqual({
      ok: true,
      value: { type: 'call', id: 0, channel: 'chats:list', input: { a: 1 } },
    });
    expect(await link.call('chats:get', null)).toStrictEqual({
      ok: true,
      value: { type: 'call', id: 1, channel: 'chats:get', input: null },
    });
  });

  test('[WEBSOC-BUS-U04] a failed reply comes back as the failure', async () => {
    const server = await fake({
      hello: welcoming,
      call: (frame, socket) =>
        send(socket, {
          type: 'reply',
          id: 0,
          result: { ok: false, error: { code: 'not-found', message: String(frame.type) } },
        }),
    });
    const link = adapter(server.path);
    await link.connect({ address: null, token: null });
    expect(await link.call('chats:get', {})).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'call' },
    });
  });

  test('[WEBSOC-BUS-U05] a refusal fails the connection and the calls, without retrying', async () => {
    const server = await fake({
      hello: (_frame, socket) => {
        send(socket, { type: 'refused', error: { code: 'protocol-mismatch', message: 'velho' } });
        socket.close();
      },
    });
    const link = adapter(server.path);
    expect(await link.connect({ address: null, token: null })).toStrictEqual({
      ok: false,
      error: { code: 'protocol-mismatch', message: 'velho' },
    });
    expect(link.status()).toStrictEqual({
      ok: true,
      value: { state: 'refused', server: null, error: 'velho' },
    });
    expect(await link.call('chats:list', {})).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'velho' },
    });
  });

  test('[WEBSOC-BUS-U06] calling before any connection is server-offline', async () => {
    expect(await adapter(join(tempFolder(), 'none.sock')).call('chats:list', {})).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'O servidor do Verbo não está respondendo.' },
    });
  });

  test('[WEBSOC-BUS-U07] a server that is not there is server-offline with the error of the socket', async () => {
    const path = join(tempFolder(), 'none.sock');
    expect(await adapter(path).connect({ address: null, token: null })).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: `connect ENOENT ${path}` },
    });
  });

  test('[WEBSOC-BUS-U08] a call waits for the connection only up to waitMs', async () => {
    const server = await fake({});
    const link = adapter(server.path, { waitMs: 20 });
    void link.connect({ address: null, token: null });
    expect(await link.call('chats:list', {})).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'O servidor do Verbo não está respondendo.' },
    });
    expect(link.status()).toStrictEqual({
      ok: true,
      value: { state: 'connecting', server: null, error: null },
    });
  });

  test('[WEBSOC-BUS-U09] a dropped connection fails the calls in flight and comes back by itself', async () => {
    const script: Script = { hello: welcoming, call: (_frame, socket) => socket.close() };
    const server = await fake(script);
    const link = adapter(server.path);
    await link.connect({ address: null, token: null });
    expect(await link.call('chats:list', {})).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'A conexão com o servidor caiu.' },
    });
    script.call = echoing;
    const waiting = link.call('chats:get', { id: 'c1' });
    expect(link.status()).toStrictEqual({
      ok: true,
      value: { state: 'connecting', server: SERVER, error: null },
    });
    expect(await waiting).toStrictEqual({
      ok: true,
      value: { type: 'call', id: 1, channel: 'chats:get', input: { id: 'c1' } },
    });
    expect(server.frames.map((frame) => frame.type)).toStrictEqual([
      'hello',
      'call',
      'hello',
      'call',
    ]);
    expect(server.sockets.length).toBe(2);
  });

  test('[WEBSOC-BUS-U10] a frame out of the protocol closes the connection', async () => {
    const server = await fake({ hello: (_frame, socket) => socket.send('{"type":"welcome"}') });
    expect(await adapter(server.path).connect({ address: null, token: null })).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'O servidor do Verbo não está respondendo.' },
    });
  });

  test('[WEBSOC-BUS-U11] without this machine answering, revive is called after three tries', async () => {
    const revived = new Promise<string>((resolve) => {
      void adapter(join(tempFolder(), 'none.sock'), { revive: () => resolve('revive') }).connect({
        address: null,
        token: null,
      });
    });
    expect(await revived).toBe('revive');
  });

  test('[WEBSOC-BUS-U12] pairs on a connection apart and answers the token', async () => {
    const server = await fake({
      pair: (_frame, socket) =>
        send(socket, { type: 'paired', protocol: 1, server: SERVER, token: 'tok-9' }),
    });
    const link = adapter(join(tempFolder(), 'none.sock'));
    expect(await link.pair(server.address, '123456')).toStrictEqual({
      ok: true,
      value: { token: 'tok-9', server: SERVER },
    });
    expect(server.frames).toStrictEqual([
      { type: 'pair', protocol: 1, code: '123456', device: 'notebook' },
    ]);
    expect(link.status()).toStrictEqual({
      ok: true,
      value: { state: 'offline', server: null, error: null },
    });
  });

  test('[WEBSOC-BUS-U13] a refused pairing comes back as the failure', async () => {
    const server = await fake({
      pair: (_frame, socket) =>
        send(socket, { type: 'refused', error: { code: 'invalid-code', message: 'errado' } }),
    });
    expect(await adapter(server.path).pair(server.address, '1')).toStrictEqual({
      ok: false,
      error: { code: 'invalid-code', message: 'errado' },
    });
  });

  test('[WEBSOC-BUS-U14] pairing with a server that is not there is server-offline', async () => {
    const path = join(tempFolder(), 'none.sock');
    expect(await adapter(path).pair(`ws+unix:${path}:/`, '1')).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: `connect ENOENT ${path}` },
    });
  });

  test('[WEBSOC-BUS-U15] a server that closes during the pairing is server-offline', async () => {
    const server = await fake({ pair: (_frame, socket) => socket.close() });
    expect(await adapter(server.path).pair(server.address, '1')).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'O servidor do Verbo não está respondendo.' },
    });
  });

  test('[WEBSOC-BUS-U16] connecting again fails the calls still waiting on the old connection', async () => {
    const silent = await fake({ hello: welcoming });
    const other = await fake({ hello: welcoming });
    const link = adapter(silent.path);
    await link.connect({ address: null, token: null });
    const waiting = link.call('chats:send', { id: 'c1' });
    await link.connect({ address: other.address, token: null });
    expect(await waiting).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'A conexão com o servidor foi refeita.' },
    });
  });
});
