import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** A espera: o processo principal não lê timers direto (VERBO-S011). */
export abstract class TimerProvider {
  /** Espera `ms` milissegundos. */
  abstract sleep(ms: number): Promise<Result<true, AppError>>;
}
