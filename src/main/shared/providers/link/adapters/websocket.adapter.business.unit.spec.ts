import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { connect as connectSocket } from 'node:net';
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

/** O que conta quantos fios foram abertos e o que a política de nova tentativa ouviu. */
interface Dialed {
  readonly link: WebsocketAdapter;
  /** Quantas vezes o fio foi aberto. */
  readonly wires: string[];
  /** As contagens de falhas seguidas que a política recebeu. */
  readonly asked: number[];
}

/**
 * Uma conexão por um fio que a montagem abre a cada tentativa (aqui, um socket até `path`), com a
 * política de nova tentativa dada: a espera de cada falha seguida, em ordem; acabadas (ou `null`),
 * ela para.
 */
function dialing(
  path: string,
  waits: readonly (number | null)[] = [],
  extra: { readonly steadyMs?: number; readonly giveUpAfter?: number } = {},
): Dialed {
  const wires: string[] = [];
  const asked: number[] = [];
  const link = new WebsocketAdapter({
    dial: () => {
      wires.push(path);
      return connectSocket(path);
    },
    retry: (attempts) => {
      asked.push(attempts);
      return waits[attempts - 1] ?? null;
    },
    ...extra,
  });
  adapters.push({ link, socket: path });
  return { link, wires, asked };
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

  test('[WEBSOC-BUS-U28] connects through a wire opened for each try, instead of the local socket', async () => {
    const server = await fake({ hello: welcoming, call: echoing });
    const { link, wires } = dialing(server.path);
    expect(await link.connect()).toStrictEqual({ ok: true, value: SERVER });
    expect(server.frames).toStrictEqual([{ type: 'hello', protocol: { min: 2, max: 2 } }]);
    expect(await link.call('chats:list', { a: 1 })).toStrictEqual({
      ok: true,
      value: { type: 'call', id: 0, channel: 'chats:list', input: { a: 1 } },
    });
    expect(wires).toStrictEqual([server.path]);
  });

  test('[WEBSOC-BUS-U29] a retry policy that says stop leaves the connection offline, and the calls fail at once', async () => {
    const path = join(tempFolder(), 'none.sock');
    const { link, wires, asked } = dialing(path);
    expect(await link.connect()).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: `connect ENOENT ${path}` },
    });
    expect(link.status()).toStrictEqual({
      ok: true,
      value: { state: 'offline', server: null, error: `connect ENOENT ${path}` },
    });
    expect(await link.call('chats:list', {})).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: `connect ENOENT ${path}` },
    });
    expect(asked).toStrictEqual([1]);
    expect(wires).toStrictEqual([path]);
  });

  test('[WEBSOC-BUS-U30] the retry policy says how long to wait before each new try, by the failures in a row', async () => {
    const path = join(tempFolder(), 'none.sock');
    const { link, wires, asked } = dialing(path, [0, 0]);
    await link.connect();
    await expect
      .poll(() => link.status())
      .toStrictEqual({
        ok: true,
        value: { state: 'offline', server: null, error: `connect ENOENT ${path}` },
      });
    expect(asked).toStrictEqual([1, 2, 3]);
    expect(wires).toStrictEqual([path, path, path]);
  });

  test('[WEBSOC-BUS-U31] connecting again after a stop tries from the start, and a call waits for it', async () => {
    const path = join(tempFolder(), 's.sock');
    const { link, asked } = dialing(path);
    await link.connect();
    await fake({ hello: welcoming, call: echoing }, path);
    void link.connect();
    expect(await link.call('chats:get', null)).toStrictEqual({
      ok: true,
      value: { type: 'call', id: 0, channel: 'chats:get', input: null },
    });
    expect(asked).toStrictEqual([1]);
  });

  test('[WEBSOC-BUS-U32] who watches hears each change of the state of the connection, once', async () => {
    const script: Script = { hello: welcoming, call: (_frame, socket) => socket.close() };
    const server = await fake(script);
    const { link } = dialing(server.path, [0]);
    const states: unknown[] = [];
    expect(link.watch(() => states.push(link.status()))).toStrictEqual({ ok: true, value: true });
    await link.connect();
    await link.call('chats:list', {});
    script.call = echoing;
    await link.call('chats:get', {});
    expect(states).toStrictEqual([
      { ok: true, value: { state: 'connecting', server: null, error: null } },
      { ok: true, value: { state: 'connected', server: SERVER, error: null } },
      { ok: true, value: { state: 'connecting', server: SERVER, error: null } },
      { ok: true, value: { state: 'connected', server: SERVER, error: null } },
    ]);
  });

  test('[WEBSOC-BUS-U33] closing fails the calls in flight, hangs up and does not come back', async () => {
    const server = await fake({ hello: welcoming });
    const link = adapter(server.path);
    const states: unknown[] = [];
    await link.connect();
    link.watch(() => states.push(link.status()));
    const waiting = link.call('chats:send', { id: 'c1' });
    expect(link.close()).toStrictEqual({ ok: true, value: true });
    expect(await waiting).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'A conexão com o servidor foi fechada.' },
    });
    expect(link.status()).toStrictEqual({
      ok: true,
      value: { state: 'offline', server: null, error: null },
    });
    expect(states).toStrictEqual([
      { ok: true, value: { state: 'offline', server: null, error: null } },
    ]);
    expect(await link.call('chats:list', {})).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'O servidor do Verbo não está respondendo.' },
    });
    await expect.poll(() => server.sockets.map((socket) => socket.readyState)).toStrictEqual([3]);
    expect(server.frames.map((frame) => frame.type)).toStrictEqual(['hello', 'call']);
  });

  test('[WEBSOC-BUS-U34] closing cuts a try still saying hello, and a call waiting for it fails', async () => {
    const server = await fake({});
    const link = adapter(server.path);
    void link.connect();
    await expect.poll(() => server.frames.length).toBe(1);
    const waiting = link.call('chats:list', {});
    link.close();
    expect(await waiting).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'O servidor do Verbo não está respondendo.' },
    });
    await expect.poll(() => server.sockets.map((socket) => socket.readyState)).toStrictEqual([3]);
  });

  test('[WEBSOC-BUS-U36] a server that welcomes and drops right away keeps the failures counting, until the connection stands long enough', async () => {
    const dropping: Script = { hello: welcoming, call: (_frame, socket) => socket.close() };
    const server = await fake(dropping);
    const brief = dialing(server.path, [0, 0, 0], { steadyMs: 600_000 });
    await brief.link.connect();
    await brief.link.call('chats:list', {});
    await brief.link.call('chats:list', {});
    await brief.link.call('chats:list', {});
    expect(brief.asked).toStrictEqual([1, 2, 3]);
    const steady = dialing(server.path, [0, 0, 0], { steadyMs: 0 });
    await steady.link.connect();
    await steady.link.call('chats:list', {});
    await steady.link.call('chats:list', {});
    await steady.link.call('chats:list', {});
    expect(steady.asked).toStrictEqual([1, 1, 1]);
  });

  test('[WEBSOC-BUS-U37] with a retry policy, a refusal that is not of the protocol is a failure to try again', async () => {
    const server = await fake({
      hello: (_frame, socket) => {
        send(socket, {
          type: 'refused',
          error: { code: 'hello-timeout', message: 'O cliente não se apresentou.' },
        });
        socket.close();
      },
    });
    const { link, asked, wires } = dialing(server.path, [0]);
    expect(await link.connect()).toStrictEqual({
      ok: false,
      error: { code: 'hello-timeout', message: 'O cliente não se apresentou.' },
    });
    await expect
      .poll(() => link.status())
      .toStrictEqual({
        ok: true,
        value: { state: 'offline', server: null, error: 'O cliente não se apresentou.' },
      });
    expect(asked).toStrictEqual([1, 2]);
    expect(wires).toStrictEqual([server.path, server.path]);
  });

  test('[WEBSOC-BUS-U38] with a retry policy, the refusal of another protocol still stops the connection, without asking the policy', async () => {
    const server = await fake({
      hello: (_frame, socket) => {
        send(socket, { type: 'refused', error: { code: 'protocol-mismatch', message: 'velho' } });
        socket.close();
      },
    });
    const { link, asked } = dialing(server.path, [0, 0]);
    expect(await link.connect()).toStrictEqual({
      ok: false,
      error: { code: 'protocol-mismatch', message: 'velho' },
    });
    await expect.poll(() => server.sockets.map((socket) => socket.readyState)).toStrictEqual([3]);
    expect(link.status()).toStrictEqual({
      ok: true,
      value: { state: 'refused', server: null, error: 'velho' },
    });
    expect(asked).toStrictEqual([]);
  });

  test('[WEBSOC-BUS-U39] a server that pushes the warning of the connection itself is not heard: only the connection says it is back', async () => {
    const heard: { readonly channel: string; readonly data: unknown }[] = [];
    const server = await fake({
      hello: (frame, socket) => {
        welcoming(frame, socket);
        send(socket, { type: 'event', name: 'host:restored', data: {} });
        send(socket, { type: 'event', name: 'chats:changed', data: { id: 'c1' } });
      },
    });
    const link = adapter(server.path);
    link.listen((channel, data) => heard.push({ channel, data }));
    await link.connect();
    await expect.poll(() => heard.length).toBe(2);
    expect(heard).toStrictEqual([
      { channel: 'host:restored', data: {} },
      { channel: 'chats:changed', data: { id: 'c1' } },
    ]);
  });

  test('[WEBSOC-BUS-U35] connecting again cuts the try that was still saying hello', async () => {
    const script: Script = {};
    const server = await fake(script);
    const link = adapter(server.path);
    void link.connect();
    await expect.poll(() => server.frames.length).toBe(1);
    script.hello = welcoming;
    expect(await link.connect()).toStrictEqual({ ok: true, value: SERVER });
    await expect.poll(() => server.sockets.at(0)?.readyState).toBe(3);
    expect(server.sockets.length).toBe(2);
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

  test('[WEBSOC-BUS-U40] a remote that gave up, came back briefly and dropped again gives up again', async () => {
    const dropping: Script = { hello: welcoming, call: (_frame, socket) => socket.close() };
    const server = await fake(dropping);
    const { link } = dialing(server.path, [0, 0, 0], { steadyMs: 600_000, giveUpAfter: 1 });
    const heard: string[] = [];
    link.listen((channel) => heard.push(channel));
    await link.connect();
    await link.call('chats:list', {});
    await expect
      .poll(() => heard)
      .toStrictEqual(['host:restored', 'host:unreachable', 'host:restored']);
    await link.call('chats:list', {});
    await expect
      .poll(() => heard)
      .toStrictEqual([
        'host:restored',
        'host:unreachable',
        'host:restored',
        'host:unreachable',
        'host:restored',
      ]);
    expect(link.status()).toStrictEqual({
      ok: true,
      value: { state: 'connected', server: SERVER, error: null },
    });
  });
});
