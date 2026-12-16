import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type Server, type Socket } from 'node:net';
import { tmpdir, userInfo } from 'node:os';
import { dirname, join } from 'node:path';
import { Duplex, PassThrough, type Readable } from 'node:stream';
import { afterEach, describe, expect, test } from 'vitest';
import { WebSocket } from 'ws';
import { ok } from '../../../../../shared/kernel/result';
import { MemoryMock } from '../../log/mocks/memory.mock';
import { WebsocketAdapter } from '../../transport/adapters/websocket.adapter';
import { NetAdapter } from './net.adapter';

const roots: string[] = [];
const servers: Server[] = [];
const sockets: Socket[] = [];
const transports: WebsocketAdapter[] = [];
const streams: PassThrough[] = [];

function tempSocket(): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-relay-'));
  roots.push(root);
  return join(root, 'server.sock');
}

/** Um servidor de bytes no socket local: `serve` recebe cada conexão. */
function listening(serve: (socket: Socket) => void, halfOpen = false): Promise<string> {
  const path = tempSocket();
  const server = createServer({ allowHalfOpen: halfOpen }, (socket) => {
    sockets.push(socket);
    serve(socket);
  });
  servers.push(server);
  return new Promise((resolve) => {
    server.listen(path, () => resolve(path));
  });
}

/** A entrada e a saída de um processo de mentira (o stdin e o stdout do `pipe`). */
function stdio(): { input: PassThrough; output: PassThrough } {
  const input = new PassThrough();
  const output = new PassThrough();
  streams.push(input, output);
  return { input, output };
}

/** Tudo o que o stream entregou até acabar, byte a byte. */
function bytesOf(stream: Readable): Promise<number[]> {
  const chunks: Buffer[] = [];
  stream.on('data', (chunk: Buffer) => chunks.push(chunk));
  return new Promise((resolve) => {
    stream.once('end', () => resolve(Array.from(Buffer.concat(chunks))));
  });
}

/** O primeiro pedaço que o stream entrega. */
function firstOf(stream: Readable): Promise<number[]> {
  return new Promise((resolve) => {
    stream.once('data', (chunk: Buffer) => resolve(Array.from(chunk)));
  });
}

/** O servidor parou de escutar. */
function closed(server: Server): Promise<void> {
  return new Promise((resolve) => {
    server.close(() => resolve());
  });
}

afterEach(async () => {
  streams.splice(0).forEach((stream) => stream.destroy());
  sockets.splice(0).forEach((socket) => socket.destroy());
  await Promise.all(transports.splice(0).map((transport) => transport.close()));
  await Promise.all(servers.splice(0).map(closed));
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

/** O `hello` de um cliente desta versão. */
const HELLO = { type: 'hello', protocol: { min: 2, max: 2 } };

const server = { id: 's1', name: 'casa', version: '1.0.0', build: '1.0.0-1-1' };

/** Os quadros que um cliente `ws` recebe, em ordem, um por `next()`. */
function framesOf(client: WebSocket): { next: () => Promise<unknown> } {
  const frames: unknown[] = [];
  const waiting: ((frame: unknown) => void)[] = [];
  const flush = (): void => {
    const count = Math.min(frames.length, waiting.length);
    const ready = frames.splice(0, count);
    waiting.splice(0, count).forEach((resolve, index) => resolve(ready[index]));
  };
  client.on('message', (raw) => {
    frames.push(JSON.parse(String(raw)));
    flush();
  });
  return {
    next: () =>
      new Promise((resolve) => {
        waiting.push(resolve);
        flush();
      }),
  };
}

describe('NetAdapter (relay)', () => {
  test('[NET0-BUS-U01] carries the bytes of the input to the server and the ones of the server to the output, as they are', async () => {
    const arrived: Promise<number[]>[] = [];
    const path = await listening((socket) => {
      arrived.push(bytesOf(socket));
      socket.write(Buffer.from([0x00, 0xff, 0x80, 0x0a]));
    });
    const { input, output } = stdio();
    const left = bytesOf(output);
    const bridged = new NetAdapter({ input, output }).bridge(path);
    input.end(Buffer.from([0x01, 0x02, 0xfe, 0xff, 0x0d, 0x0a]));
    expect(await bridged).toStrictEqual({ ok: true, value: true });
    output.end();
    expect(await left).toStrictEqual([0x00, 0xff, 0x80, 0x0a]);
    expect(await arrived[0]).toStrictEqual([0x01, 0x02, 0xfe, 0xff, 0x0d, 0x0a]);
  });

  test('[NET0-BUS-U02] ends when the server closes its side, only after the output took everything it sent', async () => {
    const sent = Buffer.alloc(1024 * 1024, 0xab);
    const path = await listening((socket) => socket.end(sent));
    const { input, output } = stdio();
    const left = bytesOf(output);
    expect(await new NetAdapter({ input, output }).bridge(path)).toStrictEqual({
      ok: true,
      value: true,
    });
    output.end();
    expect(Buffer.from(await left).equals(sent)).toBe(true);
    expect(input.readableEnded).toBe(false);
  });

  test('[NET0-BUS-U03] the output is never closed by the bridge', async () => {
    const path = await listening((socket) => socket.end('fim'));
    const { input, output } = stdio();
    await new NetAdapter({ input, output }).bridge(path);
    expect([output.writableEnded, output.destroyed]).toStrictEqual([false, false]);
  });

  test('[NET0-BUS-U04] a server that does not close after the end of the input is dropped after the linger', async () => {
    const ended: Promise<void>[] = [];
    const path = await listening((socket) => {
      ended.push(
        new Promise((resolve) => {
          socket.once('end', () => resolve());
        }),
      );
      socket.resume();
    }, true);
    const { input, output } = stdio();
    const bridged = new NetAdapter({ input, output, linger: 1 }).bridge(path);
    input.end();
    expect(await bridged).toStrictEqual({ ok: true, value: true });
    expect(await ended[0]).toBe(undefined);
  });

  test('[NET0-BUS-U05] an input that vanishes without ending drops the bridge', async () => {
    const path = await listening((socket) => socket.write('a'), true);
    const { input, output } = stdio();
    const bridged = new NetAdapter({ input, output }).bridge(path);
    expect(await firstOf(output)).toStrictEqual([0x61]);
    input.destroy();
    expect(await bridged).toStrictEqual({ ok: true, value: true });
  });

  test('[NET0-BUS-U06] an input already gone when the server answers drops the bridge too', async () => {
    const path = await listening((socket) => socket.resume(), true);
    const { input, output } = stdio();
    const bridged = new NetAdapter({ input, output }).bridge(path);
    input.destroy();
    expect(await bridged).toStrictEqual({ ok: true, value: true });
  });

  test('[NET0-BUS-U07] with nobody answering on the socket it is unavailable, and nothing goes to the output', async () => {
    const path = tempSocket();
    const { input, output } = stdio();
    expect(await new NetAdapter({ input, output }).bridge(path)).toStrictEqual({
      ok: false,
      error: {
        code: 'unavailable',
        message: `O servidor do Verbo ADE não está rodando nesta máquina (ninguém atende em ${path}).`,
      },
    });
    expect(output.readableLength).toBe(0);
  });

  test('[NET0-BUS-U08] a file left where the socket was, with no server behind it, is unavailable too', async () => {
    const path = tempSocket();
    writeFileSync(path, '');
    const { input, output } = stdio();
    expect(await new NetAdapter({ input, output }).bridge(path)).toStrictEqual({
      ok: false,
      error: {
        code: 'unavailable',
        message: `O servidor do Verbo ADE não está rodando nesta máquina (ninguém atende em ${path}).`,
      },
    });
  });

  test('[NET0-BUS-U09] the protocol of the server goes through the bridge: a hello is welcomed and a call is answered', async () => {
    const path = tempSocket();
    const transport = new WebsocketAdapter(new MemoryMock());
    transports.push(transport);
    await transport.listen([], { info: () => ok(server) }, path);
    const { input, output } = stdio();
    const bridged = new NetAdapter({ input, output }).bridge(path);
    const client = new WebSocket('ws://verbo/', {
      createConnection: () => Duplex.from({ writable: input, readable: output }),
    });
    const frames = framesOf(client);
    await new Promise((resolve) => {
      client.once('open', resolve);
    });
    client.send(JSON.stringify(HELLO));
    expect(await frames.next()).toStrictEqual({
      type: 'welcome',
      protocol: 2,
      range: { min: 2, max: 2 },
      capabilities: ['events'],
      server,
    });
    client.send(JSON.stringify({ type: 'call', id: 1, channel: 'transcription:list', input: {} }));
    expect(await frames.next()).toStrictEqual({
      type: 'reply',
      id: 1,
      result: {
        ok: false,
        error: { code: 'unknown-channel', message: 'O servidor não atende transcription:list.' },
      },
    });
    client.close();
    expect(await bridged).toStrictEqual({ ok: true, value: true });
    client.terminate();
  });

  test('[NET0-BUS-U10] with the owner to check, a socket of the own user is bridged as before', async () => {
    const path = await listening((socket) => socket.end(Buffer.from([0x6f, 0x6b])));
    const { input, output } = stdio();
    const left = bytesOf(output);
    expect(
      await new NetAdapter({ input, output, owner: userInfo().uid }).bridge(path),
    ).toStrictEqual({ ok: true, value: true });
    output.end();
    expect(await left).toStrictEqual([0x6f, 0x6b]);
  });

  test('[NET0-BUS-U11] a socket of another user is refused: nothing connects and nothing goes to the output', async () => {
    const connections: string[] = [];
    const path = await listening((socket) => {
      connections.push('connection');
      socket.end('servidor de outro usuário');
    });
    const { input, output } = stdio();
    expect(
      await new NetAdapter({ input, output, owner: userInfo().uid + 1 }).bridge(path),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'untrusted-socket',
        message: `${path} é de outro usuário desta máquina: o pipe não se liga a ele.`,
      },
    });
    expect(connections).toStrictEqual([]);
    expect(output.readableLength).toBe(0);
  });

  test('[NET0-BUS-U12] what is at the path but is not a socket is refused, even a link to a socket of the own user', async () => {
    const real = await listening((socket) => socket.end('servidor'));
    const file = tempSocket();
    writeFileSync(file, '');
    const link = tempSocket();
    symlinkSync(real, link);
    const { input, output } = stdio();
    const adapter = new NetAdapter({ input, output, owner: userInfo().uid });
    expect(await adapter.bridge(file)).toStrictEqual({
      ok: false,
      error: {
        code: 'untrusted-socket',
        message: `${file} não é um socket: o pipe não se liga a ele.`,
      },
    });
    expect(await adapter.bridge(link)).toStrictEqual({
      ok: false,
      error: {
        code: 'untrusted-socket',
        message: `${link} não é um socket: o pipe não se liga a ele.`,
      },
    });
    expect(output.readableLength).toBe(0);
  });

  test('[NET0-BUS-U13] with the owner to check and nothing at the path, the server is just stopped', async () => {
    const path = tempSocket();
    const { input, output } = stdio();
    expect(
      await new NetAdapter({ input, output, owner: userInfo().uid }).bridge(path),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'unavailable',
        message: `O servidor do Verbo ADE não está rodando nesta máquina (ninguém atende em ${path}).`,
      },
    });
  });

  test('[NET0-BUS-U14] a path that cannot be checked is refused with what the system said', async () => {
    const path = join(dirname(tempSocket()), 'a'.repeat(300));
    const { input, output } = stdio();
    expect(
      await new NetAdapter({ input, output, owner: userInfo().uid }).bridge(path),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'untrusted-socket',
        message: `${path} não pôde ser conferido: ENAMETOOLONG: name too long, lstat '${path}'`,
      },
    });
  });
});
