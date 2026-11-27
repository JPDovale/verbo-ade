import type { Operation } from './contract';
import type { AppError } from './error';
import type { Result } from './result';

/** O que todo handler é: a operação do contrato que atende e como atende (a entrada já validada). */
export interface Handler {
  readonly contract: Operation;
  handle(input: unknown): Promise<Result<unknown, AppError>>;
}
