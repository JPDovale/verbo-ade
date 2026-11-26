import type { Operation } from '../../../shared/kernel/contract';
import type { AppError } from '../../../shared/kernel/error';
import type { Result } from '../../../shared/kernel/result';

/** O que todo handler é: a operação do contrato que atende e como atende (a entrada já validada). */
export interface Handler {
  readonly contract: Operation;
  handle(input: unknown): Promise<Result<unknown, AppError>>;
}
