import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { RuntimeProvider, type RuntimeVersions } from '../runtime.provider';

/** As versões que o processo informa (`process.versions`, injetado pela montagem). */
export class ProcessAdapter extends RuntimeProvider {
  constructor(private readonly reported: Readonly<Record<string, string | undefined>>) {
    super();
  }

  override versions(): Result<RuntimeVersions, AppError> {
    const { electron, chrome, node } = this.reported;
    if (electron === undefined || chrome === undefined || node === undefined)
      return fail({
        code: 'runtime-unknown',
        message: 'O processo não informa as versões do Electron, do Chromium e do Node.',
      });
    return ok({ electron, chrome, node });
  }
}
