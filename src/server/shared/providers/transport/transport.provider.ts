import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { ServerInfo } from '../../../../shared/schemas/wire.schema';

/** O que o transporte pergunta ao servidor ao receber um cliente. */
export interface Gate {
  /** Quem é o servidor, para o quadro de boas-vindas. */
  info(): Result<ServerInfo, AppError>;
}

/**
 * Como os clientes chegam ao servidor: o socket local, que só o dono da máquina abre. Cada chamada
 * vai ao handler do canal, validada pelo contrato.
 */
export abstract class TransportProvider {
  /** Atende os handlers no socket local (o caminho, ou o pipe no Windows). */
  abstract listen(
    handlers: readonly Handler[],
    gate: Gate,
    local: string,
  ): Promise<Result<string, AppError>>;
  /** Avisa todos os clientes conectados; devolve quantos receberam. */
  abstract broadcast(name: string, data: unknown): Result<number, AppError>;
  /** Fecha tudo: os clientes e o socket local. */
  abstract close(): Promise<Result<boolean, AppError>>;
}
