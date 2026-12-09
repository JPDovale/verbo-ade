import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** Como o servidor que não voltou foi subido de novo: pelo serviço do sistema ou solto. */
export type Revival = 'service' | 'loose';

/**
 * O servidor desta máquina visto pela interface: a impressão do código que ela traz (para saber se
 * o servidor rodando está desatualizado), instalar o serviço do sistema e, sem serviço, subir o
 * servidor solto (ele continua depois que a interface fecha).
 */
export abstract class LauncherProvider {
  abstract build(): Result<string, AppError>;
  /** Instala o serviço do sistema (que já sobe o servidor); `unmanaged` em desenvolvimento. */
  abstract install(): Promise<Result<string, AppError>>;
  /** Sobe o servidor como um processo solto, fora da interface. */
  abstract start(): Result<boolean, AppError>;
  /**
   * Sobe o servidor que não voltou: pelo serviço do sistema (instalado de novo, o que também o
   * reinicia) e, sem serviço, solto.
   */
  abstract revive(): Promise<Result<Revival, AppError>>;
  /**
   * Para os servidores que este processo subiu presos a ele (o modo web, que não deixa servidor para
   * trás): quantos ainda rodavam. Os soltos continuam.
   */
  abstract stop(): Result<number, AppError>;
}
