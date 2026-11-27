import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { KeychainProvider } from '../keychain.provider';

/**
 * Um chaveiro num mapa em memória. Cada operação pode ser roteirizada para falhar, por
 * `<operação>:<nome>` (`save:a`, `read:a`, `remove:a`) para um nome só.
 */
export class MemoryMock extends KeychainProvider {
  private readonly values: Map<string, string>;

  constructor(
    initial: Readonly<Record<string, string>> = {},
    private readonly failures: Readonly<Record<string, AppError>> = {},
  ) {
    super();
    this.values = new Map(Object.entries(initial));
  }

  /** O que está guardado agora, por nome. */
  contents(): Readonly<Record<string, string>> {
    return Object.fromEntries(this.values);
  }

  private failure(key: string): Result<never, AppError> | undefined {
    const error = this.failures[key];
    return error === undefined ? undefined : fail(error);
  }

  override save(name: string, value: string): Result<string, AppError> {
    const failure = this.failure(`save:${name}`);
    if (failure) return failure;
    this.values.set(name, value);
    return ok(name);
  }

  override read(name: string): Result<string, AppError> {
    const failure = this.failure(`read:${name}`);
    if (failure) return failure;
    const value = this.values.get(name);
    return value === undefined
      ? fail({ code: 'not-found', message: `Não há segredo "${name}".` })
      : ok(value);
  }

  override remove(name: string): Result<string, AppError> {
    const failure = this.failure(`remove:${name}`);
    if (failure) return failure;
    this.values.delete(name);
    return ok(name);
  }
}
