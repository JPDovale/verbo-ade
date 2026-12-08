import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/**
 * Onde mora a estrutura (os agentes, as salas, os gatilhos e as pessoas) de um projeto: na `.verbo`
 * dele ou, se ele é uma das pastas de um contexto, na do repositório principal.
 */
export abstract class HomeProvider {
  /** A raiz do repositório cuja `.verbo` guarda a estrutura do projeto dado (a dele, sem contexto). */
  abstract home(project: string): Result<string, AppError>;
}
