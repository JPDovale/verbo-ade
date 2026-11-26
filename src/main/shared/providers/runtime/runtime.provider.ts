import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

export interface RuntimeVersions {
  readonly electron: string;
  readonly chrome: string;
  readonly node: string;
}

/** O runtime em que o app roda. */
export abstract class RuntimeProvider {
  abstract versions(): Result<RuntimeVersions, AppError>;
}
