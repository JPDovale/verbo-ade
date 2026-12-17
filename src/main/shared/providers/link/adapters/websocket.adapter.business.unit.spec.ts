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
  /** Os quadros que recebeu, em ordem. */
  readonly frames: ClientFrame[];
  /** As conexões que aceitou, em ordem. */
  readonly sockets: WebSocket[];
  /** Sai do ar: derruba as conexões e libera o socket. */
  readonly stop: () => Promise<void>;
}

const roots: string[] = [];
const servers: { http: Server; wss: WebSocketServer }[] = [];
const adapters: { link: WebsocketAdapter; socket: string }[] = [];

function tempFolder(): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-link-'));
  roots.push(root);
  return root;
}

function send(socket: WebSocket, frame: unknown): void {
  socket.send(JSON.stringify(frame));
}

async function fake(script: Script, path = join(tempFolder(), 's.sock')): Promise<Fake> {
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
  const stop = (): Promise<void> => {
    wss.clients.forEach((client) => client.terminate());
    wss.close();
    return new Promise<void>((resolve) => {
      http.close(() => resolve());
    });
  };
  return { path, frames, sockets, stop };
}

/** A espera entre as tentativas de voltar que só anota quanto seria e segue na hora. */
function instant(waits: number[]): (run: () => void, ms: number) => void {
  return (run, ms) => {
    waits.push(ms);
    run();
  };
}

const welcoming: Answer = (_frame, socket) =>
  send(socket, {
    type: 'welcome',
    protocol: 2,
    range: { min: 2, max: 2 },
    capabilities: ['events'],
    server: SERVER,
  });

/** Dá as boas-vindas e logo empurra um evento. */
const pushing: Answer = (frame, socket) => {
  welcoming(frame, socket);
  send(socket, { type: 'event', name: 'chats:changed', data: { id: 'c1' } });
};

/** Responde cada chamada com o canal e a entrada que recebeu. */
const echoing: Answer = (frame, socket) =>
  send(socket, { type: 'reply', id: idOf.parse(frame).id, result: { ok: true, value: frame } });

function adapter(
  socket: string,
  extra: {
    revive?: () => void;
    reviveAfter?: number;
    waitMs?: number;
    giveUpAfter?: number;
    later?: (run: () => void, ms: number) => void;
  } = {},
): WebsocketAdapter {
  const link = new WebsocketAdapter({ socket, ...extra });
  adapters.push({ link, socket });
  return link;
}

/** Recusa quem chega e desliga. */
const refusing: Answer = (_frame, socket) => {
  send(socket, { type: 'refused', error: { code: 'bye', message: 'fim' } });
  socket.close();
};

function closeServers(): void {
  servers.splice(0).forEach(({ http, wss }) => {
    wss.clients.forEach((client) => client.terminate());
    wss.close();
    http.close();
  });
}

afterEach(async () => {
  closeServers();
  // Uma recusa no socket de cada adapter encerra as tentativas dele de reconectar.
  await Promise.all(
    adapters.splice(0).map(async ({ link, socket }) => {
      rmSync(socket, { force: true });
      await fake({ hello: refusing }, socket);
      await link.connect();
    }),
  );
  closeServers();
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

describe('WebsocketAdapter', () => {
  test('[WEBSOC-BUS-U01] connects to this machine through the local socket, saying hello', async () => {
    const server = await fake({ hello: welcoming });
    const link = adapter(server.path);
    expect(link.status()).toStrictEqual({
      ok: true,
      value: { state: 'offline', server: null, error: null },
    });
    expect(await link.connect()).toStrictEqual({
      ok: true,
      value: SERVER,
    });
    expect(server.frames).toStrictEqual([{ type: 'hello', protocol: { min: 2, max: 2 } }]);
    expect(link.status()).toStrictEqual({
      ok: true,
      value: { state: 'connected', server: SERVER, error: null },
    });
  });

  test('[WEBSOC-BUS-U03] a call is answered by the reply with its id', async () => {
    const server = await fake({ hello: welcoming, call: echoing });
    const link = adapter(server.path);
    await link.connect();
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
    await link.connect();
    expect(await link.call('chats:get', {})).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'call' },
    });
  });

  test('[WEBSOC-BUS-U05] a refusal fails the connection and the calls with the refusal itself, not server-offline, without retrying', async () => {
    const server = await fake({
      hello: (_frame, socket) => {
        send(socket, { type: 'refused', error: { code: 'protocol-mismatch', message: 'velho' } });
        socket.close();
      },
    });
    const link = adapter(server.path);
    expect(await link.connect()).toStrictEqual({
      ok: false,
      error: { code: 'protocol-mismatch', message: 'velho' },
    });
    expect(link.status()).toStrictEqual({
      ok: true,
      value: { state: 'refused', server: null, error: 'velho' },
    });
    expect(await link.call('chats:list', {})).toStrictEqual({
      ok: false,
      error: { code: 'protocol-mismatch', message: 'velho' },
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
    expect(await adapter(path).connect()).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: `connect ENOENT ${path}` },
    });
  });

  test('[WEBSOC-BUS-U08] a call waits for the connection only up to waitMs', async () => {
    const server = await fake({});
    const link = adapter(server.path, { waitMs: 20 });
    void link.connect();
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
    await link.connect();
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
    expect(await adapter(server.path).connect()).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'O servidor do Verbo não está respondendo.' },
    });
  });

  test('[WEBSOC-BUS-U11] without this machine answering, revive is called after three tries', async () => {
    const waits: number[] = [];
    const revived = new Promise<readonly number[]>((resolve) => {
      void adapter(join(tempFolder(), 'none.sock'), {
        revive: () => resolve([...waits]),
        later: instant(waits),
      }).connect();
    });
    expect(await revived).toStrictEqual([250, 500]);
  });

  test('[WEBSOC-BUS-U18] the tries before revive can be set: with one, the first failure revives', async () => {
    const waits: number[] = [];
    const revived = new Promise<readonly number[]>((resolve) => {
      const link = adapter(join(tempFolder(), 'none.sock'), {
        revive: () => resolve([...waits]),
        reviveAfter: 1,
        later: instant(waits),
      });
      void link.connect();
    });
    expect(await revived).toStrictEqual([]);
  });

  test('[WEBSOC-BUS-U19] with the service, revive waits about 20 s: 21 tries, the waits between them growing up to 1 s', async () => {
    const waits: number[] = [];
    const revived = new Promise<readonly number[]>((resolve) => {
      void adapter(join(tempFolder(), 'none.sock'), {
        revive: () => resolve([...waits]),
        reviveAfter: 21,
        later: instant(waits),
      }).connect();
    });
    // 18,5 s de espera antes da 21ª tentativa (o `SERVICE_REVIVE_AFTER` da montagem).
    expect(await revived).toStrictEqual([
      250, 500, 750, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000,
      1000, 1000, 1000, 1000,
    ]);
  });

  test('[WEBSOC-BUS-U20] dropped resolves when the server closes the current connection', async () => {
    const server = await fake({ hello: welcoming });
    const link = adapter(server.path);
    await link.connect();
    const waiting = link.dropped();
    server.sockets[0]?.close();
    expect(await waiting).toStrictEqual({ ok: true, value: true });
  });

  test('[WEBSOC-BUS-U21] without a connection, dropped answers right away', async () => {
    const link = adapter(join(tempFolder(), 'none.sock'));
    expect(await link.dropped()).toStrictEqual({ ok: true, value: false });
  });

  test('[WEBSOC-BUS-U22] the drop of a connection replaced by connect does not end the wait on the new one', async () => {
    const server = await fake({ hello: welcoming });
    const link = adapter(server.path);
    await link.connect();
    const old = link.dropped();
    // A conexão antiga só termina de fechar quando o servidor volta a ler: depois da nova.
    server.sockets[0]?.pause();
    await link.connect();
    const current = link.dropped();
    server.sockets[0]?.resume();
    expect(await old).toStrictEqual({ ok: true, value: true });
    expect(await Promise.race([current, Promise.resolve('waiting')])).toBe('waiting');
    server.sockets[1]?.close();
    expect(await current).toStrictEqual({ ok: true, value: true });
  });

  test('[WEBSOC-BUS-U23] calls made while the connection comes back wait and are answered by the new server', async () => {
    const old = await fake({ hello: welcoming });
    const link = adapter(old.path);
    await link.connect();
    const dropped = link.dropped();
    await old.stop();
    expect(await dropped).toStrictEqual({ ok: true, value: true });
    const waiting = link.call('chats:list', { a: 1 });
    const fresh = await fake({ hello: welcoming, call: echoing }, old.path);
    expect(await waiting).toStrictEqual({
      ok: true,
      value: { type: 'call', id: 0, channel: 'chats:list', input: { a: 1 } },
    });
    expect(fresh.frames.map((frame) => frame.type)).toStrictEqual(['hello', 'call']);
  });

  test('[WEBSOC-BUS-U24] after a drop the connection tries again within the new interval', async () => {
    const waits: number[] = [];
    const script: Script = { hello: welcoming, call: (_frame, socket) => socket.close() };
    const server = await fake(script);
    const link = adapter(server.path, { later: instant(waits) });
    await link.connect();
    expect(await link.call('chats:list', {})).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'A conexão com o servidor caiu.' },
    });
    script.call = echoing;
    expect(await link.call('chats:get', null)).toStrictEqual({
      ok: true,
      value: { type: 'call', id: 1, channel: 'chats:get', input: null },
    });
    expect(waits).toStrictEqual([250]);
  });

  test('[WEBSOC-BUS-U25] a call during a reconnection that passes waitMs is still server-offline', async () => {
    const server = await fake({ hello: welcoming });
    const waits: number[] = [];
    // As tentativas de voltar só se anotam, nunca rodam: a conexão fica tentando.
    const link = adapter(server.path, { waitMs: 20, later: (_run, ms) => waits.push(ms) });
    await link.connect();
    const dropped = link.dropped();
    server.sockets[0]?.close();
    await dropped;
    expect(await link.call('chats:list', {})).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'O servidor do Verbo não está respondendo.' },
    });
    expect(link.status()).toStrictEqual({
      ok: true,
      value: { state: 'connecting', server: SERVER, error: null },
    });
    expect(waits).toStrictEqual([250]);
  });

  test('[WEBSOC-BUS-U16] connecting again fails the calls still waiting on the old connection', async () => {
    const silent = await fake({ hello: welcoming });
    const link = adapter(silent.path);
    await link.connect();
    const waiting = link.call('chats:send', { id: 'c1' });
    await link.connect();
    expect(await waiting).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'A conexão com o servidor foi refeita.' },
    });
  });

  test('[WEBSOC-BUS-U17] passes on each event the server pushes, after saying the connection is back', async () => {
    const heard: { readonly channel: string; readonly data: unknown }[] = [];
    const server = await fake({ hello: pushing });
    const link = adapter(server.path);
    expect(link.listen((channel, data) => heard.push({ channel, data }))).toStrictEqual({
      ok: true,
      value: true,
    });
    await link.connect();
    await expect.poll(() => heard.length).toBe(2);
    expect(heard).toStrictEqual([
      { channel: 'host:restored', data: {} },
      { channel: 'chats:changed', data: { id: 'c1' } },
    ]);
  });

  test('[WEBSOC-BUS-U26] a server that does not come back: after giveUpAfter tries the calls stop waiting and fail with server-unreachable, and a server that comes later is still found', async () => {
    const path = join(tempFolder(), 's.sock');
    const heard: string[] = [];
    // As tentativas de voltar se anotam e rodam quando a spec manda.
    const retries: (() => void)[] = [];
    const link = adapter(path, {
      giveUpAfter: 2,
      waitMs: 60_000,
      later: (run) => retries.push(run),
    });
    link.listen((channel) => heard.push(channel));
    void link.connect();
    const waiting = link.call('chats:list', {});
    await expect.poll(() => retries.length).toBe(1);
    expect(heard).toStrictEqual([]);
    retries[0]?.();
    const unreachable = {
      ok: false,
      error: { code: 'server-unreachable', message: `connect ENOENT ${path}` },
    };
    expect(await waiting).toStrictEqual(unreachable);
    expect(heard).toStrictEqual(['host:unreachable']);
    expect(await link.call('chats:get', {})).toStrictEqual(unreachable);
    expect(link.status()).toStrictEqual({
      ok: true,
      value: { state: 'connecting', server: null, error: `connect ENOENT ${path}` },
    });
    await expect.poll(() => retries.length).toBe(2);
    await fake({ hello: welcoming, call: echoing }, path);
    retries[1]?.();
    await expect.poll(() => heard.length).toBe(2);
    expect(heard).toStrictEqual(['host:unreachable', 'host:restored']);
    expect(await link.call('chats:list', { a: 1 })).toStrictEqual({
      ok: true,
      value: { type: 'call', id: 0, channel: 'chats:list', input: { a: 1 } },
    });
  });

  test('[WEBSOC-BUS-U27] by default the calls give up after 48 tries, the waits between them adding up to about 45 s', async () => {
    const waits: number[] = [];
    const link = adapter(join(tempFolder(), 'none.sock'), { later: instant(waits) });
    const gaveUp = new Promise<readonly unknown[]>((resolve) => {
      link.listen((channel) => resolve([channel, [...waits]]));
    });
    void link.connect();
    // 45,5 s de espera antes da 48ª tentativa: o teto da espera da interface pelo servidor.
    expect(await gaveUp).toStrictEqual([
      'host:unreachable',
      [250, 500, 750, ...Array<number>(44).fill(1000)],
    ]);
  });
});
