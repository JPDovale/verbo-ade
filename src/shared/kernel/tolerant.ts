import type { z } from 'zod';
import type { Operation } from './contract';
import type { AppError } from './error';
import { fail, ok, type Result } from './result';

type Key = string | number | symbol;

/** O valor sem as `keys` no objeto do caminho `path` (cópia só do que muda). */
function without(value: unknown, path: readonly Key[], keys: readonly string[]): unknown {
  if (typeof value !== 'object' || value === null) return value;
  const [head, ...rest] = path;
  if (Array.isArray(value)) {
    return value.map((item: unknown, index) => (index === head ? without(item, rest, keys) : item));
  }
  const entries = Object.entries(value);
  if (head === undefined) return Object.fromEntries(entries.filter(([key]) => !keys.includes(key)));
  return Object.fromEntries(
    entries.map(([key, item]) => [key, key === head ? without(item, rest, keys) : item]),
  );
}

/** Como ler: `jitless` lê sem gerar código (onde `new Function` é proibido, como na janela). */
interface Reading {
  readonly jitless?: boolean;
}

/**
 * Lê `value` com o schema tolerando campos que ele não conhece: quem lê (o cliente, ou o servidor
 * lendo o cliente) pode ser mais velho que quem escreveu, e um campo novo não quebra a conversa.
 * Qualquer outro problema reprova como antes.
 */
export function tolerate<S extends z.ZodType>(
  schema: S,
  value: unknown,
  reading: Reading = {},
): z.ZodSafeParseResult<z.output<S>> {
  const first = schema.safeParse(value, reading);
  if (first.success) return first;
  const issues = first.error.issues;
  const unknown = issues.flatMap((issue) => (issue.code === 'unrecognized_keys' ? [issue] : []));
  if (unknown.length !== issues.length) return first;
  const stripped = unknown.reduce<unknown>(
    (current, issue) => without(current, issue.path, issue.keys),
    value,
  );
  return schema.safeParse(stripped, reading);
}

/**
 * A resposta de uma operação (`answered`, como veio de outra máquina) lida pelo contrato dela,
 * tolerando campos novos: um erro passa adiante, e uma resposta que não se lê é `invalid-output`.
 */
export function answerOf<T>(
  operation: Operation<z.ZodType, z.ZodType<T>>,
  answered: Result<unknown, AppError>,
): Result<T, AppError> {
  if (!answered.ok) return answered;
  const read = tolerate(operation.output, answered.value);
  if (read.success) return ok(read.data);
  return fail({ code: 'invalid-output', message: `${operation.channel}: a resposta não se lê.` });
}
