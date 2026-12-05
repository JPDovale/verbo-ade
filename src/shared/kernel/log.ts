import type { AppError } from './error';
import type { Result } from './result';

/** O peso de uma linha do registro. */
export type LogLevel = 'info' | 'warn' | 'error';

/** Uma linha do registro: de onde ela vem (`scope`), o que houve e, se houve, o erro que foi pego. */
export interface LogEntry {
  readonly level: LogLevel;
  readonly scope: string;
  readonly message: string;
  /** O que foi lançado ou rejeitado (uma exceção, um `AppError`, qualquer valor). */
  readonly error?: unknown;
}

/**
 * O registro do servidor: cada linha ganha um id, que volta para quem escreveu (e pode ir na
 * mensagem de erro, para achar a linha depois). Quem registra recebe isto da montagem.
 */
export interface Log {
  write(entry: LogEntry): Result<string, AppError>;
}

/** O que foi lançado, em texto: a pilha de uma exceção, a frase de um `AppError`, ou o próprio valor. */
export function thrown(error: unknown): string {
  if (error instanceof Error) return error.stack ?? `${error.name}: ${error.message}`;
  const text = described(error);
  if (text !== undefined) return text;
  return typeof error === 'string' ? error : (JSON.stringify(error) ?? String(error));
}

/** Um objeto com `message` (um `AppError`, por exemplo): `código: mensagem`. */
function described(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('message' in error)) return undefined;
  const { message } = error;
  const code = 'code' in error && typeof error.code === 'string' ? `${error.code}: ` : '';
  return typeof message === 'string' ? `${code}${message}` : undefined;
}
