import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { DesktopProvider } from '../desktop.provider';

/** Um sistema que responde o resultado dado e conta quantas vezes pediram o atalho. */
export class RecordedMock extends DesktopProvider {
  registered = 0;

  constructor(private readonly result: Result<boolean, AppError> = ok(true)) {
    super();
  }

  override register(): Result<boolean, AppError> {
    this.registered += 1;
    return this.result;
  }
}
