import type { AppError } from './error';
import type { Result } from './result';

/** Um processo da máquina, como o sistema o mostra agora. */
export interface ProcessRow {
  readonly pid: number;
  /** O processo que o abriu. */
  readonly parent: number;
  /** O grupo de processos dele (onde o sistema não tem grupos, o próprio pid). */
  readonly group: number;
  /** A CPU que ele gastou desde que nasceu, em ms (somados os núcleos). */
  readonly cpu: number;
  /** A memória que ele ocupa agora, em bytes. */
  readonly memory: number;
}

/**
 * Os processos da máquina, do jeito de cada sistema: a tabela deles e como parar um comando junto com
 * tudo o que ele abriu. Quem mede e quem supervisiona recebem isto da montagem, que escolhe o do
 * sistema da máquina.
 */
export interface ProcessTree {
  /** Todos os processos da máquina agora. */
  list(): Result<readonly ProcessRow[], AppError>;
  /** Para o líder e o que ele abriu: com educação, ou à força (`force`); `false` se já tinham saído. */
  stop(leader: number, force: boolean): Result<boolean, AppError>;
}
