import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** Os arquivos JSON da própria interface (na pasta de dados do app), por nome. */
export abstract class StoreProvider {
  /** Os dados do arquivo, ainda sem validar (`not-found` quando ele não existe). */
  abstract read(name: string): Result<unknown, AppError>;
  abstract write(name: string, data: unknown): Result<string, AppError>;
}
