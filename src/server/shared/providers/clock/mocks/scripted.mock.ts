import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { ClockProvider } from '../clock.provider';

/** Um relógio parado numa hora que entrega os tokens dados, em ordem; cada um pode falhar. */
export class ScriptedMock extends ClockProvider {
  private issued = 0;

  constructor(
    private readonly instant: string,
    private readonly tokens: readonly string[],
    private readonly failures: { readonly now?: AppError; readonly token?: AppError } = {},
  ) {
    super();
  }

  override now(): Result<string, AppError> {
    return this.failures.now ? fail(this.failures.now) : ok(this.instant);
  }

  override token(): Result<string, AppError> {
    if (this.failures.token) return fail(this.failures.token);
    const token = this.tokens[this.issued];
    this.issued += 1;
    return token === undefined
      ? fail({ code: 'no-token', message: 'O relógio de mentira não tem mais tokens.' })
      : ok(token);
  }

  /** As esperas acabam na hora. */
  override sleep(): Promise<Result<true, AppError>> {
    return Promise.resolve(ok(true));
  }
}
