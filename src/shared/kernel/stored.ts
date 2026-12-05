import type { z } from 'zod';
import type { AppError } from './error';
import { describeIssues } from './issues';
import { fail, ok, type Result } from './result';

/** Os dados de uma versão de um arquivo viram os da versão seguinte (a versão nova o despacho põe). */
export type Migration = (data: Readonly<Record<string, unknown>>) => Record<string, unknown>;

/** Quantas passadas tirando campos desconhecidos (um aninhado só aparece depois do de cima). */
const PASSES = 8;

/**
 * Um arquivo salvo com versão: o schema estrito (o da escrita) e as migrações, uma por versão de
 * origem (`{ 0: … }` leva a versão 0, a de antes do campo `version`, à 1). A leitura é tolerante:
 * migra da versão gravada até a atual, e um campo que esta versão não conhece (de uma versão mais
 * nova do app) é ignorado, nunca invalida o arquivo inteiro.
 */
export interface StoredFile<T> {
  /** A versão que o app grava agora. */
  readonly version: number;
  /** O schema estrito, o que a escrita respeita. */
  readonly schema: z.ZodType<T>;
  /** Os dados lidos do disco, migrados até a versão atual e sem os campos desconhecidos. */
  safeParse(raw: unknown): z.ZodSafeParseResult<T>;
  /**
   * Lê o arquivo pelo `read` e valida (o erro com o `code` dado). Com `backup`, quando o principal
   * não vale (YAML quebrado, dados inválidos), vale a cópia `<arquivo>.bak`; um erro de leitura
   * (`not-found`, `io-failed`…) passa direto.
   */
  load(
    read: (path: string) => Result<unknown, AppError>,
    path: string,
    code: string,
    backup?: boolean,
  ): Result<T, AppError>;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A versão gravada: a do campo `version`, ou 0 (um arquivo de antes do campo). */
function versionOf(data: Readonly<Record<string, unknown>>): number {
  return typeof data['version'] === 'number' ? data['version'] : 0;
}

/**
 * Leva os dados até a versão `current`, uma migração por vez. Sem a migração de uma versão, eles
 * ficam como estão (e o schema diz o que falta); um arquivo de versão mais nova é lido como da atual.
 */
export function migrate(
  raw: unknown,
  current: number,
  migrations: Readonly<Record<number, Migration>>,
): unknown {
  if (!isRecord(raw)) return raw;
  let data: Readonly<Record<string, unknown>> = raw;
  for (let version = versionOf(data); version < current; version += 1) {
    const step = migrations[version];
    if (step === undefined) return data;
    data = { ...step(data), version: version + 1 };
  }
  return versionOf(data) > current ? { ...data, version: current } : data;
}

/** Os dados sem as chaves dadas no caminho dado. */
function without(data: unknown, path: readonly PropertyKey[], keys: readonly string[]): unknown {
  const [head, ...rest] = path;
  if (head === undefined)
    return isRecord(data)
      ? Object.fromEntries(Object.entries(data).filter(([key]) => !keys.includes(key)))
      : data;
  if (Array.isArray(data))
    return data.map((item: unknown, index) => (index === head ? without(item, rest, keys) : item));
  if (isRecord(data) && typeof head === 'string')
    return { ...data, [head]: without(data[head], rest, keys) };
  return data;
}

/** Valida com o schema estrito, tirando antes os campos que ele não conhece. */
export function tolerant<T>(schema: z.ZodType<T>, raw: unknown): z.ZodSafeParseResult<T> {
  let data = raw;
  let parsed = schema.safeParse(data);
  for (let pass = 0; pass < PASSES && !parsed.success; pass += 1) {
    const unknown = parsed.error.issues.filter((issue) => issue.code === 'unrecognized_keys');
    if (unknown.length === 0) return parsed;
    data = unknown.reduce(
      (current, issue) => without(current, issue.path, 'keys' in issue ? issue.keys : []),
      data,
    );
    parsed = schema.safeParse(data);
  }
  return parsed;
}

/** Os erros de um arquivo que se leu, mas estragado: só neles a cópia `.bak` entra no lugar. */
const CORRUPT = new Set(['invalid-format']);

/** Registra um arquivo salvo: o schema estrito da versão atual e as migrações das anteriores. */
export function storedFile<T>(
  schema: z.ZodType<T>,
  version: number,
  migrations: Readonly<Record<number, Migration>>,
): StoredFile<T> {
  const safeParse = (raw: unknown) => tolerant(schema, migrate(raw, version, migrations));
  const attempt = (
    read: (path: string) => Result<unknown, AppError>,
    path: string,
    code: string,
  ): Result<T, AppError> => {
    const data = read(path);
    if (!data.ok) return data;
    const parsed = safeParse(data.value);
    return parsed.success
      ? ok(parsed.data)
      : fail({ code, message: `${path}: ${describeIssues(parsed.error)}` });
  };
  return {
    version,
    schema,
    safeParse,
    load: (read, path, code, backup = false) => {
      const main = attempt(read, path, code);
      if (main.ok || !backup) return main;
      const corrupt = CORRUPT.has(main.error.code) || main.error.code === code;
      if (!corrupt) return main;
      const copy = attempt(read, `${path}.bak`, code);
      return copy.ok ? copy : main;
    },
  };
}
