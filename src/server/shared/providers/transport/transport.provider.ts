import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import type { Result } from '../../../../shared/kernel/result';
import type { Network, Tls } from '../../../../shared/schemas/host.schema';
import type { ServerInfo } from '../../../../shared/schemas/wire.schema';

/** O que o transporte pergunta ao servidor ao receber um cliente. */
export interface Gate {
  /** Quem é o servidor, para o quadro de boas-vindas. */
  info(): Result<ServerInfo, AppError>;
  /** O id da máquina dona do token (`unauthorized` quando ele não vale). */
  authorize(token: string): Result<string, AppError>;
  /** Troca um código de pareamento pelo token de uma máquina nova. */
  pair(code: string, device: string): Result<string, AppError>;
}

/**
 * Como os clientes chegam ao servidor: o socket local (só o dono da máquina abre, sem token) e,
 * ligado, o acesso pela rede (todo cliente de lá precisa de um token de máquina pareada). Cada
 * chamada vai ao handler do canal, validada pelo contrato.
 */
export abstract class TransportProvider {
  /** Atende os handlers no socket local (o caminho, ou o pipe no Windows). */
  abstract listen(
    handlers: readonly Handler[],
    gate: Gate,
    local: string,
  ): Promise<Result<string, AppError>>;
  /** Liga, troca ou desliga (`null`) o acesso pela rede; devolve o endereço (ou `off`). */
  abstract expose(network: Network | null, tls: Tls | null): Promise<Result<string, AppError>>;
  /** Avisa todos os clientes conectados; devolve quantos receberam. */
  abstract broadcast(name: string, data: unknown): Result<number, AppError>;
  /** Fecha tudo: os clientes, o socket local e a rede. */
  abstract close(): Promise<Result<boolean, AppError>>;
}
