import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type {
  RuntimeProvider,
  RuntimeVersions,
} from '../../../shared/providers/runtime/runtime.provider';

/** As versões do Electron, do Chromium e do Node em que o app roda. */
export class VersionsService {
  constructor(private readonly runtime: RuntimeProvider) {}

  execute(): Result<RuntimeVersions, AppError> {
    return this.runtime.versions();
  }
}
