import type { AppError } from '../../../../shared/kernel/error';
import type { ProcessRow, ProcessTree } from '../../../../shared/kernel/process-tree';
import type { Result } from '../../../../shared/kernel/result';

/**
 * Os processos da máquina, um adapter por sistema (o `/proc` do Linux, o `ps` do macOS, o CIM do
 * Windows): a tabela deles e como parar um comando com tudo o que ele abriu.
 */
export abstract class ProcessTreeProvider implements ProcessTree {
  /** Todos os processos da máquina agora (o que saiu no meio da leitura fica de fora). */
  abstract list(): Result<readonly ProcessRow[], AppError>;

  /** Para o líder e o que ele abriu: com educação, ou à força (`force`); `false` se já tinham saído. */
  abstract stop(leader: number, force: boolean): Result<boolean, AppError>;

  /**
   * O que identifica o processo enquanto ele vive (o boot e a hora em que nasceu): outro processo que
   * depois ganhe o mesmo pid tem outra identidade. `null` quando ele não existe mais.
   */
  abstract identity(pid: number): Promise<Result<string | null, AppError>>;
}
