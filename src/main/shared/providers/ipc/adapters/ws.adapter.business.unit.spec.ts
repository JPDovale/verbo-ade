import { createServer, type Server } from 'node:http';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { WebSocket, type ClientOptions } from 'ws';
import { z } from 'zod';
import { defineContract } from '../../../../../shared/kernel/contract';
import { defineEvents } from '../../../../../shared/kernel/events';
import { ok } from '../../../../../shared/kernel/result';
import { WsAdapter, type Gate } from './ws.adapter';

const notes = defineContract('notes', {
  read: { input: z.strictObject({ id: z.string() }), output: z.string() },
  list: { input: z.strictObject({}), output: z.array(z.strictObject({ id: z.string() })) },
});
const notesEvents = defineEvents('notes', { changed: z.strictObject({ id: z.string().min(3) }) });

const TOKEN = 'token-desta-execucao';

const servers: Server[] = [];
const sockets: WebSocket[] = [];

afterEach(async () => {
  sockets.splice(0).forEach((socket) => socket.terminate());
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise((resolve) => {
          server.close(resolve);
        }),
    ),
  );
});

/** O servidor de desenvolvimento de mentira, em 127.0.0.1, com o gateway no caminho `/__verbo`. */
async function gateway(): Promise<{ adapter: WsAdapter; gate: Gate; url: string }> {
  const http = createServer();
  servers.push(http);
  await new Promise<void>((resolve) => {
    http.listen(0, '127.0.0.1', resolve);
  });
  const { port } = z.object({ port: z.number() }).parse(http.address());
  const gate = {
    origin: `http://127.0.0.1:${String(port)}`,
    host: `127.0.0.1:${String(port)}`,
    path: '/__verbo',
    token: TOKEN,
  };
  return { adapter: new WsAdapter(http, gate), gate, url: `ws://127.0.0.1:${String(port)}` };
}

/** O status da resposta ao upgrade: 101 quando o socket abre. */
function attempt(url: string, options: ClientOptions): Promise<number> {
  return new Promise((resolve) => {
    const socket = new WebSocket(url, options);
    sockets.push(socket);
    // Recusado, ele fica sem abrir: o `terminate` do fim reclama, e a reclamação não importa aqui.
    socket.on('error', () => {});
    socket.once('open', () => resolve(101));
    socket.once('unexpected-response', (_request, response) => resolve(response.statusCode ?? 0));
  });
}

/** Uma página aberta, com os quadros que chegaram a ela. */
async function page(url: string, gate: Gate): Promise<{ socket: WebSocket; frames: unknown[] }> {
  const socket = new WebSocket(`${url}${gate.path}?token=${TOKEN}`, { origin: gate.origin });
  sockets.push(socket);
  const frames: unknown[] = [];
  socket.on('message', (raw) => frames.push(JSON.parse(raw.toString())));
  await new Promise((resolve) => {
    socket.once('open', resolve);
  });
  return { socket, frames };
}

const call = (id: number, channel: string, input: unknown): string =>
  JSON.stringify({ type: 'call', id, channel, input });

describe('WsAdapter', () => {
  test('[WS-BUS-U01] a call of the page is answered by its handler, and an operation of the server is relayed', async () => {
    const { adapter, gate, url } = await gateway();
    const forwarded: unknown[] = [];
    expect(
      adapter.serve([{ contract: notes.read, handle: () => Promise.resolve(ok('a nota')) }], {
        operations: [notes.list],
        forward: (channel, input) => {
          forwarded.push([channel, input]);
          return Promise.resolve(ok([{ id: 'n1', extra: true }]));
        },
      }),
    ).toStrictEqual({ ok: true, value: { channels: ['notes:read', 'notes:list'] } });
    const { socket, frames } = await page(url, gate);
    socket.send(call(1, 'notes:read', { id: 'n1' }));
    socket.send(call(2, 'notes:list', {}));
    await vi.waitFor(() => expect(frames.length).toBe(2));
    expect(frames).toStrictEqual([
      { type: 'reply', id: 1, result: { ok: true, value: 'a nota' } },
      { type: 'reply', id: 2, result: { ok: true, value: [{ id: 'n1' }] } },
    ]);
    expect(forwarded).toStrictEqual([['notes:list', {}]]);
  });

  test('[WS-BUS-U02] an input the contract refuses never reaches the handler nor the server', async () => {
    const { adapter, gate, url } = await gateway();
    const forwarded: unknown[] = [];
    adapter.serve([], {
      operations: [notes.read],
      forward: (channel, input) => {
        forwarded.push([channel, input]);
        return Promise.resolve(ok('x'));
      },
    });
    const { socket, frames } = await page(url, gate);
    socket.send(call(7, 'notes:read', { id: 3 }));
    await vi.waitFor(() => expect(frames.length).toBe(1));
    expect(frames).toStrictEqual([
      {
        type: 'reply',
        id: 7,
        result: {
          ok: false,
          error: {
            code: 'invalid-input',
            message: 'id: Invalid input: expected string, received number',
          },
        },
      },
    ]);
    expect(forwarded).toStrictEqual([]);
  });

  test('[WS-BUS-U03] a channel nobody serves is unknown-channel; what is not a call is ignored', async () => {
    const { adapter, gate, url } = await gateway();
    adapter.serve([]);
    const { socket, frames } = await page(url, gate);
    socket.send('não é JSON');
    socket.send(JSON.stringify({ type: 'hello', protocol: 2 }));
    socket.send(call(3, 'host:restart', {}));
    await vi.waitFor(() => expect(frames.length).toBe(1));
    expect(frames).toStrictEqual([
      {
        type: 'reply',
        id: 3,
        result: {
          ok: false,
          error: {
            code: 'unknown-channel',
            message: 'O canal host:restart não é atendido no modo web.',
          },
        },
      },
    ]);
  });

  test('[WS-BUS-U04] only the page itself opens the socket: origin, host and token of this run', async () => {
    const { gate, url } = await gateway();
    const path = `${url}${gate.path}`;
    expect(await attempt(`${path}?token=${TOKEN}`, { origin: gate.origin })).toBe(101);
    expect(await attempt(path, { origin: gate.origin })).toBe(403);
    expect(await attempt(`${path}?token=outro`, { origin: gate.origin })).toBe(403);
    expect(await attempt(`${path}?token=${TOKEN}`, { origin: 'http://localhost:5173' })).toBe(403);
    expect(await attempt(`${path}?token=${TOKEN}`, {})).toBe(403);
    expect(
      await attempt(`${path}?token=${TOKEN}`, {
        origin: gate.origin,
        headers: { host: 'verbo.example:80' },
      }),
    ).toBe(403);
  });

  test('[WS-BUS-U05] the events go to every open page, and one that does not fit its schema goes to none', async () => {
    const { adapter, gate, url } = await gateway();
    const first = await page(url, gate);
    const second = await page(url, gate);
    expect(adapter.forward('host:restored', {})).toStrictEqual({ ok: true, value: 2 });
    expect(adapter.publish(notesEvents.changed, { id: 'n1' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-event',
        message: 'notes:changed: id: Too small: expected string to have >=3 characters',
      },
    });
    expect(adapter.publish(notesEvents.changed, { id: 'n10' })).toStrictEqual({
      ok: true,
      value: 2,
    });
    await vi.waitFor(() => expect(second.frames.length).toBe(2));
    expect(first.frames).toStrictEqual([
      { type: 'event', name: 'host:restored', data: {} },
      { type: 'event', name: 'notes:changed', data: { id: 'n10' } },
    ]);
    expect(second.frames).toStrictEqual(first.frames);
  });

  test('[WS-BUS-U06] a channel with two handlers is refused', async () => {
    const { adapter } = await gateway();
    expect(
      adapter.serve([{ contract: notes.read, handle: () => Promise.resolve(ok('a')) }], {
        operations: [notes.read],
        forward: () => Promise.resolve(ok('b')),
      }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'repeated-channel', message: 'O canal notes:read tem mais de um handler.' },
    });
  });
});
