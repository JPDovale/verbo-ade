import { createServer, type Server } from 'node:net';
import { afterEach, assert, describe, expect, test } from 'vitest';
import { NetAdapter } from './net.adapter';

const servers: Server[] = [];

/** Um servidor TCP escutando numa porta qualquer do endereço dado (todos, sem endereço). */
async function listening(host?: string): Promise<{ server: Server; port: number }> {
  const server = createServer();
  servers.push(server);
  await new Promise<void>((resolve) => {
    server.listen({ port: 0, host }, resolve);
  });
  const address = server.address();
  assert(typeof address === 'object' && address !== null);
  return { server, port: address.port };
}

/** Fecha o servidor e espera ele soltar a porta. */
function closed(server: Server): Promise<unknown> {
  return new Promise((resolve) => {
    server.close(resolve);
  });
}

/** Uma porta que acabou de ser solta: ninguém escuta nela. */
async function unused(): Promise<number> {
  const { server, port } = await listening();
  await closed(server);
  return port;
}

/** Uma promessa que nunca termina: a aplicação não cai. */
const never = new Promise<unknown>(() => {});

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => closed(server)));
});

describe('NetAdapter.free', () => {
  test('[NET-BUS-U01] a port nobody listens on is free', async () => {
    const port = await unused();
    expect(await new NetAdapter().free(port)).toStrictEqual({ ok: true, value: true });
  });

  test('[NET-BUS-U02] a port with a server listening on every address is not free', async () => {
    const { port } = await listening();
    expect(await new NetAdapter().free(port)).toStrictEqual({ ok: true, value: false });
  });

  test('[NET-BUS-U03] a port with a server listening only on 127.0.0.1 is not free', async () => {
    const { port } = await listening('127.0.0.1');
    expect(await new NetAdapter().free(port)).toStrictEqual({ ok: true, value: false });
  });

  test('[NET-BUS-U04] checking a port leaves it free again', async () => {
    const port = await unused();
    const adapter = new NetAdapter();
    expect([await adapter.free(port), await adapter.free(port)]).toStrictEqual([
      { ok: true, value: true },
      { ok: true, value: true },
    ]);
  });
});

describe('NetAdapter.ready', () => {
  test('[NET-BUS-U05] a port that already answers is ready', async () => {
    const { port } = await listening('127.0.0.1');
    expect(await new NetAdapter().ready(port, never)).toStrictEqual({ ok: true, value: true });
  });

  test('[NET-BUS-U06] a port that starts answering while the wait is on is ready', async () => {
    const port = await unused();
    const waiting = new NetAdapter().ready(port, never);
    const server = createServer();
    servers.push(server);
    server.listen({ port, host: '127.0.0.1' });
    expect(await waiting).toStrictEqual({ ok: true, value: true });
  });

  test('[NET-BUS-U07] when the application is gone before the port answers, it is not ready', async () => {
    const port = await unused();
    expect(await new NetAdapter().ready(port, Promise.resolve())).toStrictEqual({
      ok: true,
      value: false,
    });
  });

  test('[NET-BUS-U08] a gone that fails also ends the wait as not ready', async () => {
    const port = await unused();
    const gone = Promise.reject(new Error('caiu'));
    expect(await new NetAdapter().ready(port, gone)).toStrictEqual({ ok: true, value: false });
  });
});
