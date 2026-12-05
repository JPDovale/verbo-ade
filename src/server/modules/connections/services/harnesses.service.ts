import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { HarnessDescriptor } from '../../../../shared/schemas/harness.schema';
import type { RuntimeService } from './runtime.service';

/** O que cada harness registrado declara, na ordem da montagem: a interface monta tudo por eles. */
export class HarnessesService {
  constructor(private readonly runtimes: RuntimeService) {}

  execute(): Result<{ harnesses: HarnessDescriptor[] }, AppError> {
    return ok({ harnesses: [...this.runtimes.descriptors] });
  }
}
