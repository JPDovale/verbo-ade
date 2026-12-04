import { request } from 'node:http';
import { createConnection, createServer } from 'node:net';
import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { PortsProvider } from '../ports.provider';

/** De quanto em quanto tempo a porta é tentada enquanto a aplicação sobe. */
const POLL_MS = 500;
/** Quanto uma conferência espera a resposta: passou disso, a porta não respondeu. */
const PROBE_MS = 3000;
/** Os endereços do `localhost`: um servidor só em IPv6 (o Vite) também conta. */
const LOCAL = ['127.0.0.1', '::1'] as const;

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

/** Se alguém aceita a conexão na porta naquele endereço. */
function answers(port: number, host: string): Promise<boolean> {
  return new Promise((done) => {
    const socket = createConnection({ port, host, timeout: PROBE_MS });
    const end = (value: boolean): void => {
      socket.destroy();
      done(value);
    };
    socket.once('connect', () => end(true));
    socket.once('timeout', () => end(false));
    socket.once('error', () => end(false));
  });
}

/** Se um GET no caminho, naquele endereço, devolve 2xx ou 3xx (sem seguir o redirecionamento). */
function healthy(port: number, host: string, path: string): Promise<boolean> {
  return new Promise((done) => {
    const asked = request({ host, port, path, method: 'GET', timeout: PROBE_MS }, (response) => {
      response.resume();
      const code = response.statusCode ?? 0;
      done(code >= 200 && code < 400);
    });
    asked.once('timeout', () => asked.destroy());
    asked.once('error', () => done(false));
    asked.end();
  });
}

/**
 * As portas pelo `node:net` e pelo `node:http`: abrir para conferir que está livre, conectar (ou
 * pedir o caminho de saúde) para ver se responde.
 */
export class NetAdapter extends PortsProvider {
  override async free(port: number): Promise<Result<boolean, AppError>> {
    for (const host of ['0.0.0.0', '127.0.0.1', '::', '::1']) {
      if (!(await bindable(port, host))) return ok(false);
    }
    return ok(true);
  }

  override async probe(port: number, path: string | null): Promise<Result<boolean, AppError>> {
    const tried = await Promise.all(
      LOCAL.map((host) => (path === null ? answers(port, host) : healthy(port, host, path))),
    );
    return ok(tried.some(Boolean));
  }

  override async ready(
    port: number,
    path: string | null,
    gone: Promise<unknown>,
  ): Promise<Result<boolean, AppError>> {
    const over = { now: false };
    const ended = gone.then(
      () => (over.now = true),
      () => (over.now = true),
    );
    for (;;) {
      if (over.now) return ok(false);
      const probed = await this.probe(port, path);
      if (probed.ok && probed.value) return ok(true);
      await Promise.race([sleep(POLL_MS), ended]);
    }
  }
}
