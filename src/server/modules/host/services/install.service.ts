import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { LifecycleProvider } from '../../../shared/providers/lifecycle/lifecycle.provider';
import type { ServicesProvider } from '../../../shared/providers/services/services.provider';

/** Instala o serviço do sistema que sobe este servidor sozinho (no boot) e já o sobe. */
export class InstallService {
  constructor(
    private readonly services: ServicesProvider,
    private readonly lifecycle: LifecycleProvider,
  ) {}

  execute(): Result<string, AppError> {
    const command = this.lifecycle.command();
    if (!command.ok) return command;
    return this.services.install(command.value);
  }
}
