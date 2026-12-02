import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { UpdateState } from '../../../../shared/schemas/update.schema';
import type { UpdatesProvider } from '../../../shared/providers/updates/updates.provider';

/** Em que pé está a atualização do app: a versão que roda e a nova, se há uma. */
export class StateService {
  constructor(private readonly updater: UpdatesProvider) {}

  execute(): Result<UpdateState, AppError> {
    return this.updater.state();
  }
}
