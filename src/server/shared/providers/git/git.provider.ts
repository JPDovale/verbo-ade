import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** O git de um projeto: onde o repositório começa e quem é a pessoa nele. */
export abstract class GitProvider {
  /** A raiz do repositório que contém a pasta (`not-a-repository` quando ela não está num). */
  abstract root(folder: string): Result<string, AppError>;
  /** O `user.name` que o git usa na pasta (o do repositório, senão o global); `null` sem ele. */
  abstract author(folder: string): Result<string | null, AppError>;
}
