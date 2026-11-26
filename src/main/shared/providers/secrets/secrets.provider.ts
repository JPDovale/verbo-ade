import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** Segredos (API keys) guardados criptografados, por nome: nunca em texto nos arquivos. */
export abstract class SecretsProvider {
  abstract save(name: string, value: string): Result<string, AppError>;
  /** O segredo (`not-found` quando não há um com esse nome). */
  abstract read(name: string): Result<string, AppError>;
  abstract remove(name: string): Result<string, AppError>;
}
