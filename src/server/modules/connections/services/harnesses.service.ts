import { background } from '../../../../shared/kernel/background';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { HarnessDescriptor } from '../../../../shared/schemas/harness.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { ModelsService } from './models.service';
import type { RuntimeService } from './runtime.service';

/**
 * O que cada harness registrado declara, na ordem da montagem: a interface monta tudo por eles. A
 * resposta não espera os harnesses listarem os modelos: a lista que eles mandarem chega depois, com o
 * aviso `connections:harnesses`.
 */
export class HarnessesService {
  constructor(
    private readonly runtimes: RuntimeService,
    private readonly models: ModelsService,
    private readonly clock: ClockProvider,
  ) {}

  execute(): Result<{ harnesses: HarnessDescriptor[] }, AppError> {
    const declared = ok({ harnesses: [...this.runtimes.descriptors] });
    const now = this.clock.now();
    if (now.ok)
      background(
        () => this.models.execute(Date.parse(now.value)),
        () => {},
      );
    return declared;
  }
}
