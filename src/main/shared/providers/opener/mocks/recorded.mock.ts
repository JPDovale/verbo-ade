import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { OpenerProvider } from '../opener.provider';

/** Um sistema que só anota os endereços que mandaram abrir (ou falha com o erro dado). */
export class RecordedMock extends OpenerProvider {
  readonly opened: string[] = [];

  constructor(private readonly failure?: AppError) {
    super();
  }

  override open(url: string): Promise<Result<true, AppError>> {
    if (this.failure) return Promise.resolve(fail(this.failure));
    this.opened.push(url);
    return Promise.resolve(ok(true));
  }
}
