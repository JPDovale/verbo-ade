import type { AppError } from '../../../../shared/kernel/error';
import type { Log, LogEntry } from '../../../../shared/kernel/log';
import type { Result } from '../../../../shared/kernel/result';

/**
 * O registro do servidor: o que ele fez e, sobretudo, o que deu errado (um handler que lançou, um
 * laço de fundo que caiu, uma rejeição solta). Cada linha ganha um id, que volta para quem escreveu.
 */
export abstract class LogProvider implements Log {
  /** Grava a linha; devolve o id dela. */
  abstract write(entry: LogEntry): Result<string, AppError>;
}
