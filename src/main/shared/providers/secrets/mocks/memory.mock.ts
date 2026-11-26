import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { SecretsProvider } from '../secrets.provider';

/** Segredos num mapa em memória; cada operação pode ser roteirizada para falhar. */
export class MemoryMock extends SecretsProvider {
  private readonly values: Map<string, string>;

  constructor(
    initial: Readonly<Record<string, string>> = {},
    private readonly failures: {
      readonly save?: AppError;
      readonly read?: AppError;
      readonly remove?: AppError;
    } = {},
  ) {
    super();
    this.values = new Map(Object.entries(initial));
  }

  override save(name: string, value: string): Result<string, AppError> {
    if (this.failures.save) return fail(this.failures.save);
    this.values.set(name, value);
    return ok(name);
  }

  override read(name: string): Result<string, AppError> {
    if (this.failures.read) return fail(this.failures.read);
    const value = this.values.get(name);
    return value === undefined
      ? fail({ code: 'not-found', message: `Não há segredo "${name}".` })
      : ok(value);
  }

  override remove(name: string): Result<string, AppError> {
    if (this.failures.remove) return fail(this.failures.remove);
    this.values.delete(name);
    return ok(name);
  }
}
