import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { StoreProvider } from '../store.provider';

/** Os arquivos num mapa em memória; ler e gravar podem ser roteirizados para falhar. */
export class MemoryMock extends StoreProvider {
  private readonly files: Map<string, unknown>;

  constructor(
    initial: Readonly<Record<string, unknown>> = {},
    private readonly failures: { readonly read?: AppError; readonly write?: AppError } = {},
  ) {
    super();
    this.files = new Map(Object.entries(initial));
  }

  /** O que está gravado agora, por nome. */
  contents(): Readonly<Record<string, unknown>> {
    return Object.fromEntries(this.files);
  }

  override read(name: string): Result<unknown, AppError> {
    if (this.failures.read) return fail(this.failures.read);
    return this.files.has(name)
      ? ok(this.files.get(name))
      : fail({ code: 'not-found', message: `Não há ${name}.` });
  }

  override write(name: string, data: unknown): Result<string, AppError> {
    if (this.failures.write) return fail(this.failures.write);
    this.files.set(name, data);
    return ok(name);
  }
}
