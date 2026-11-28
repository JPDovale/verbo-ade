import { createConnection, createServer } from 'node:net';
import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { PortsProvider } from '../ports.provider';

/** De quanto em quanto tempo a porta é tentada enquanto a aplicação sobe. */
const POLL_MS = 500;

/** Espera o tempo dado. */
function sleep(ms: number): Promise<void> {
  return new Promise((done) => {
    setTimeout(done, ms);
  });
}

/** Se a porta abre num endereço (com `ipv6Only`, o `::` não cobre o IPv4, que é conferido à parte). */
function bindable(port: number, host: string): Promise<boolean> {
  return new Promise((done) => {
    const server = createServer();
    server.once('error', (error: NodeJS.ErrnoException) => {
      // Sem IPv6 na máquina, o `::` não existe: ninguém pode estar nele.
      done(error.code === 'EADDRNOTAVAIL' || error.code === 'EAFNOSUPPORT');
    });
    server.listen({ port, host, ipv6Only: host === '::', exclusive: true }, () => {
      server.close(() => done(true));
    });
  });
}

/** Se alguém atende a porta naquele endereço. */
function answers(port: number, host: string): Promise<boolean> {
  return new Promise((done) => {
    const socket = createConnection({ port, host });
    socket.once('connect', () => {
      socket.destroy();
      done(true);
    });
    socket.once('error', () => {
      socket.destroy();
      done(false);
    });
  });
}

/** As portas pelo `node:net`: abrir para conferir que está livre, conectar para ver se responde. */
export class NetAdapter extends PortsProvider {
  override async free(port: number): Promise<Result<boolean, AppError>> {
    for (const host of ['0.0.0.0', '127.0.0.1', '::', '::1']) {
      if (!(await bindable(port, host))) return ok(false);
    }
    return ok(true);
  }

  override async ready(port: number, gone: Promise<unknown>): Promise<Result<boolean, AppError>> {
    const over = { now: false };
    const ended = gone.then(
      () => (over.now = true),
      () => (over.now = true),
    );
    for (;;) {
      if (over.now) return ok(false);
      const [four, six] = await Promise.all([answers(port, '127.0.0.1'), answers(port, '::1')]);
      if (four || six) return ok(true);
      await Promise.race([sleep(POLL_MS), ended]);
    }
  }
}
