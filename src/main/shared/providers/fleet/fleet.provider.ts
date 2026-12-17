import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { MachineSync, MachineView, Remote } from '../../../../shared/schemas/remote.schema';

/** Uma máquina como a frota a conhece: a da interface, sem o uso (que se pergunta a ela). */
export type MachineState = Omit<MachineView, 'usage'>;

/**
 * A interface dona da frota: a versão dela (a que os servidores sem interface das remotas seguem) e
 * se ela é a de desenvolvimento (que não pede sincronização a ninguém).
 */
export interface Release {
  readonly version: string;
  readonly development: boolean;
}

/** O que uma reconciliação fez: as máquinas que passaram a ter conexão e as que deixaram de ter. */
export interface FleetSync {
  readonly opened: readonly string[];
  readonly closed: readonly string[];
}

/** O que mudou na frota: a máquina em foco (`focus`) ou a conexão ou o nome de alguma (`state`). */
export type FleetChange = 'focus' | 'state';

/**
 * A frota: as conexões da interface, uma com o servidor de cada máquina (a local e as remotas), e
 * qual delas está em foco, a do contexto escolhido, que recebe as chamadas da interface.
 */
export abstract class FleetProvider {
  /**
   * Reconcilia as conexões com a lista de máquinas remotas: abre as novas, fecha as que saíram e
   * reabre a que mudou de endereço. Se a que estava em foco saiu, o foco volta para a local.
   */
  abstract sync(remotes: readonly Remote[]): Result<FleetSync, AppError>;
  /**
   * Chama uma operação no servidor de uma máquina (`null`: a em foco). Uma remota fora do ar falha
   * logo, com `server-offline` e o nome dela; a local espera a conexão voltar, como sempre.
   */
  abstract call(
    machine: string | null,
    channel: string,
    input: unknown,
  ): Promise<Result<unknown, AppError>>;
  /** Põe uma máquina em foco; `not-found` quando ela não está na frota. */
  abstract focus(machine: string): Result<string, AppError>;
  /** A máquina em foco. */
  abstract focused(): Result<string, AppError>;
  /**
   * As máquinas, a local primeiro, com a conexão de cada uma agora e como o servidor dela está com a
   * versão da interface (`sync`: a local, sempre `current`; uma remota, o último marcado, ou
   * `current` antes de algum).
   */
  abstract states(): Result<readonly MachineState[], AppError>;
  /** A interface dona da frota: a versão dela e se é a de desenvolvimento. */
  abstract release(): Result<Release, AppError>;
  /**
   * Marca como o servidor de uma máquina remota está com a versão da interface, e avisa
   * (`watch('state')`); `not-found` quando ela não está na frota.
   */
  abstract mark(machine: string, sync: MachineSync): Result<MachineSync, AppError>;
  /**
   * Tenta de novo, agora, a conexão com uma máquina remota: o que se sabia da tentativa de antes é
   * esquecido, e ela aparece chegando.
   */
  abstract reconnect(machine: string): Result<string, AppError>;
  /** Fecha as conexões com as máquinas remotas (o app está fechando): quantas eram. */
  abstract close(): Result<number, AppError>;
  /**
   * Chama `listener` com cada evento que o servidor de uma máquina empurra (de quem veio, o canal e
   * o que ele carrega) e, a cada vez que a conexão dela entra (ou volta), com `host:restored`.
   */
  abstract listen(
    listener: (machine: string, channel: string, data: unknown) => void,
  ): Result<boolean, AppError>;
  /** Chama `listener` quando o foco muda e quando a conexão (ou o nome) de alguma máquina muda. */
  abstract watch(listener: (change: FleetChange) => void): Result<boolean, AppError>;
}
