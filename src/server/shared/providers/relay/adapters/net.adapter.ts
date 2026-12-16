import { lstatSync } from 'node:fs';
import { connect, type Socket } from 'node:net';
import type { Readable, Writable } from 'node:stream';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { RelayProvider } from '../relay.provider';

/** Quanto o servidor tem para fechar o lado dele depois que a entrada acaba (o cliente foi embora). */
const LINGER_MS = 2_000;

/** De onde vêm os bytes do cliente e para onde vão os do servidor (o stdin e o stdout do processo). */
interface Stdio {
  readonly input: Readable;
  readonly output: Writable;
  /** Quanto esperar o servidor fechar depois do fim da entrada (ms); sem ele, 2 segundos. */
  readonly linger?: number;
  /**
   * O id do usuário que roda o processo: o socket tem de ser dele. Sem ele (no Windows, onde o
   * caminho é um pipe nomeado e não há dono a conferir), nada é conferido.
   */
  readonly owner?: number | undefined;
}

/** Ninguém atende no socket: o servidor desta máquina está parado. */
function unavailable(local: string): AppError {
  return {
    code: 'unavailable',
    message: `O servidor do Verbo ADE não está rodando nesta máquina (ninguém atende em ${local}).`,
  };
}

/**
 * Por que o `pipe` não se liga ao que está no caminho do socket; nada, quando é um socket do
 * próprio usuário (ou quando não há dono a conferir). O socket mora na pasta privada, mas com um
 * caminho longo demais ele cai na pasta temporária, onde outro usuário da máquina pode pôr o dele
 * antes: um atalho, um arquivo ou um socket de outro dono não é o servidor desta pessoa. Com o bit
 * sticky da pasta temporária, o que já é dela ninguém troca entre a conferência e a conexão.
 */
function distrust(local: string, owner: number | undefined): AppError | undefined {
  if (owner === undefined) return undefined;
  try {
    const found = lstatSync(local, { throwIfNoEntry: false });
    if (found === undefined) return unavailable(local);
    if (found.uid !== owner)
      return {
        code: 'untrusted-socket',
        message: `${local} é de outro usuário desta máquina: o pipe não se liga a ele.`,
      };
    if (!found.isSocket())
      return {
        code: 'untrusted-socket',
        message: `${local} não é um socket: o pipe não se liga a ele.`,
      };
    return undefined;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { code: 'untrusted-socket', message: `${local} não pôde ser conferido: ${reason}` };
  }
}

/** Chama `done` quando a saída levou o que já recebeu: uma escrita vazia só volta depois da fila. */
function flush(output: Writable, done: () => void): void {
  if (output.destroyed || output.writableEnded) return done();
  output.write(Buffer.alloc(0), () => done());
}

/**
 * A ponte pelo `node:net`: confere de quem é o socket local, conecta nele e repassa os bytes nos
 * dois sentidos, sem olhar para eles (o protocolo é de quem está nas pontas). Nada além dos bytes do
 * servidor vai para a saída.
 */
export class NetAdapter extends RelayProvider {
  constructor(private readonly stdio: Stdio) {
    super();
  }

  override bridge(local: string): Promise<Result<boolean, AppError>> {
    const refusal = distrust(local, this.stdio.owner);
    if (refusal) return Promise.resolve(fail(refusal));
    return new Promise((resolve) => {
      const socket = connect(local);
      const refused = (): void => resolve(fail(unavailable(local)));
      socket.once('error', refused);
      socket.once('connect', () => {
        socket.off('error', refused);
        this.join(socket, () => resolve(ok(true)));
      });
    });
  }

  /** Repassa nos dois sentidos até o socket fechar; `done` só depois de a saída levar tudo. */
  private join(socket: Socket, done: () => void): void {
    const { input, output, linger = LINGER_MS } = this.stdio;
    // Um lado que quebra (o `ssh` caiu, o servidor reiniciou) é só o fim da conversa.
    const drop = (): void => {
      socket.destroy();
    };
    socket.on('error', drop);
    input.on('error', drop);
    output.on('error', drop);
    // O fim da entrada fecha o lado de cá do socket (o `pipe` abaixo); o servidor fecha o dele, e
    // a ponte acaba. Se ele não fechar, ela não fica presa a um cliente que já foi embora.
    const waiting: ReturnType<typeof setTimeout>[] = [];
    input.once('end', () => waiting.push(setTimeout(drop, linger).unref()));
    // Uma entrada que some sem chegar ao fim (o processo de quem chamou morreu) não fecha nada: cai.
    const vanished = (): void => {
      if (!input.readableEnded) drop();
    };
    input.once('close', vanished);
    if (input.destroyed) vanished();
    input.pipe(socket);
    // A saída do processo nunca é fechada daqui: ela acaba com o processo.
    socket.pipe(output, { end: false });
    socket.once('close', () => {
      waiting.forEach((timer) => clearTimeout(timer));
      input.unpipe(socket);
      flush(output, done);
    });
  }
}
