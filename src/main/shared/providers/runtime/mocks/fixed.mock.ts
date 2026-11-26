import type { AppError } from '../../../../../shared/kernel/error';
import type { Result } from '../../../../../shared/kernel/result';
import { RuntimeProvider, type RuntimeVersions } from '../runtime.provider';

/** Um runtime que responde sempre o mesmo resultado. */
export class FixedMock extends RuntimeProvider {
  constructor(private readonly result: Result<RuntimeVersions, AppError>) {
    super();
  }

  override versions(): Result<RuntimeVersions, AppError> {
    return this.result;
  }
}
