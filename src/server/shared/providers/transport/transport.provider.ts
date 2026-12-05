import type { AppError } from '../../../../shared/kernel/error';
import type { DataOf, Event } from '../../../../shared/kernel/events';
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
 * vai ao handler do canal, validada pelo contrato; os eventos vão do servidor a todos os clientes.
 */
export abstract class TransportProvider {
  /** Atende os handlers no socket local (o caminho, ou o pipe no Windows). */
  abstract listen(
    handlers: readonly Handler[],
    gate: Gate,
    local: string,
  ): Promise<Result<string, AppError>>;
  /**
   * Avisa todos os clientes de um evento do contrato (validado pelo schema dele); devolve quantos
   * receberam agora. Com `key`, os avisos do mesmo evento e da mesma chave em sequência rápida
   * viram um só, mais o último no fim (o evento só diz que algo mudou, e quem ouve relê).
   */
  abstract publish<E extends Event>(
    event: E,
    data: DataOf<E>,
    key?: string,
  ): Result<number, AppError>;
  /** Os clientes conectados que disseram ter a capacidade, do que entrou antes ao mais novo. */
  abstract audience(capability: string): Result<string[], AppError>;
  /** Chama `listener` com o id de cada cliente que entra com a capacidade. */
  abstract arrivals(
    capability: string,
    listener: (client: string) => void,
  ): Result<boolean, AppError>;
  /** Fecha tudo: os clientes e o socket local. */
  abstract close(): Promise<Result<boolean, AppError>>;
}
