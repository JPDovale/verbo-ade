import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { DeadlinesProvider, type Limits } from '../deadlines.provider';

/** Os prazos que a montagem leu da configuração (o ambiente, com os padrões dela). */
export class ConfiguredAdapter extends DeadlinesProvider {
  constructor(private readonly configured: Limits) {
    super();
  }

  override limits(): Result<Limits, AppError> {
    return ok(this.configured);
  }
}
