import type { AppError } from './error';
import type { Result } from './result';

/**
 * Um trabalho de fundo do servidor: começa quando o servidor sobe (no boot, sem interface aberta) e
 * para quando ele sai. É aqui que as rotinas e os agendamentos vão entrar.
 */
export interface Job {
  readonly name: string;
  start(): Promise<Result<string, AppError>>;
  stop(): Promise<Result<string, AppError>>;
}
