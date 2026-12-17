import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { LinkState } from '../../../../shared/schemas/host.schema';
import type { ServerInfo } from '../../../../shared/schemas/wire.schema';

/** Como está a conexão com o servidor de uma máquina. */
export interface Link {
  readonly state: LinkState;
  readonly server: ServerInfo | null;
  readonly error: string | null;
}

/**
 * A conexão da interface com o servidor de uma máquina: o desta, pelo socket local, ou o de uma
 * remota, pelo fio do túnel. Caiu, ela volta sozinha; as chamadas feitas enquanto ela volta esperam
 * um pouco antes de falhar.
 */
export abstract class LinkProvider {
  /** (Re)conecta: espera as boas-vindas e devolve quem é o servidor. */
  abstract connect(): Promise<Result<ServerInfo, AppError>>;
  /**
   * Chama uma operação no servidor. Sem a conexão, falha com `server-offline` enquanto ela tenta
   * voltar (passageiro: o `host:restored` vem quando ela volta), com a recusa do servidor (o código
   * dela) quando ela foi recusada, e com `server-unreachable` depois que ela desistiu de esperar
   * (`host:unreachable`): esses dois são o erro a mostrar.
   */
  abstract call(channel: string, input: unknown): Promise<Result<unknown, AppError>>;
  abstract status(): Result<Link, AppError>;
  /**
   * Espera a conexão de agora cair (o servidor que aceitou reiniciar sai): `true` quando ela caiu,
   * `false` na hora quando não há conexão. Vale só para a conexão do momento da chamada: a queda de
   * uma conexão antiga (de antes de um `connect`) não conta. Caída, ela volta sozinha.
   */
  abstract dropped(): Promise<Result<boolean, AppError>>;
  /**
   * Chama `listener` com cada evento que o servidor empurra (o canal e o que ele carrega) e, a cada
   * vez que a conexão entra (ou volta), com `host:restored`: o que se perdeu enquanto ela esteve
   * fora quem mostra relê.
   */
  abstract listen(listener: (channel: string, data: unknown) => void): Result<boolean, AppError>;
  /** Chama `listener` a cada mudança do estado da conexão (o `status()` diz como ela ficou). */
  abstract watch(listener: () => void): Result<boolean, AppError>;
  /** Fecha a conexão e para de tentar: as chamadas falham na hora, até um novo `connect()`. */
  abstract close(): Result<boolean, AppError>;
}
