import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { LinkState } from '../../../../shared/schemas/host.schema';
import type { ServerInfo } from '../../../../shared/schemas/wire.schema';

/** Um servidor a conectar: o desta máquina (sem endereço) ou um remoto, com o token do pareamento. */
export interface Target {
  readonly address: string | null;
  readonly token: string | null;
}

/** Como está a conexão com o servidor ativo. */
export interface Link {
  readonly state: LinkState;
  readonly server: ServerInfo | null;
  readonly error: string | null;
}

/**
 * A conexão da interface com um servidor (um de cada vez). Caiu, ela volta sozinha para o mesmo
 * servidor; as chamadas feitas enquanto ela volta esperam um pouco antes de falhar.
 */
export abstract class LinkProvider {
  /** Troca de servidor: conecta, espera as boas-vindas e devolve quem ele é. */
  abstract connect(target: Target): Promise<Result<ServerInfo, AppError>>;
  /** Pareia esta máquina com um servidor remoto (numa conexão à parte) e devolve o token dela. */
  abstract pair(
    address: string,
    code: string,
  ): Promise<Result<{ token: string; server: ServerInfo }, AppError>>;
  /** Chama uma operação no servidor ativo. */
  abstract call(channel: string, input: unknown): Promise<Result<unknown, AppError>>;
  abstract status(): Result<Link, AppError>;
}
