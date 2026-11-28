import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** O relógio e o acaso: a hora de agora, um sufixo aleatório para nomes únicos e a espera. */
export abstract class ClockProvider {
  /** A hora de agora, em ISO 8601 (UTC). */
  abstract now(): Result<string, AppError>;
  /** Um sufixo curto e aleatório (hexadecimal minúsculo), para ids e nomes de arquivo. */
  abstract token(): Result<string, AppError>;
  /** Espera `ms` milissegundos (sem segurar o processo aberto só por isso). */
  abstract sleep(ms: number): Promise<Result<true, AppError>>;
}
