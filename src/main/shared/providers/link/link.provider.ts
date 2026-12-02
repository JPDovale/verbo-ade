import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { LinkState } from '../../../../shared/schemas/host.schema';
import type { ServerInfo } from '../../../../shared/schemas/wire.schema';

/** Como está a conexão com o servidor desta máquina. */
export interface Link {
  readonly state: LinkState;
  readonly server: ServerInfo | null;
  readonly error: string | null;
}

/**
 * A conexão da interface com o servidor desta máquina. Caiu, ela volta sozinha; as chamadas feitas
 * enquanto ela volta esperam um pouco antes de falhar.
 */
export abstract class LinkProvider {
  /** (Re)conecta: espera as boas-vindas e devolve quem é o servidor. */
  abstract connect(): Promise<Result<ServerInfo, AppError>>;
  /** Chama uma operação no servidor. */
  abstract call(channel: string, input: unknown): Promise<Result<unknown, AppError>>;
  abstract status(): Result<Link, AppError>;
}
