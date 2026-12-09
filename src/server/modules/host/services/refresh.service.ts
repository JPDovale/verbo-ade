import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { LifecycleProvider } from '../../../shared/providers/lifecycle/lifecycle.provider';
import type { ServicesProvider } from '../../../shared/providers/services/services.provider';

/**
 * Ao subir, o serviço do sistema já instalado passa a ter a definição desta versão: uma versão nova
 * que muda o serviço chega pela atualização comum, sem reinstalar nada. Vale da próxima subida em
 * diante; o servidor que está rodando segue.
 */
export class RefreshService {
  constructor(
    private readonly services: ServicesProvider,
    private readonly lifecycle: LifecycleProvider,
  ) {}

  execute(): Result<boolean, AppError> {
    const command = this.lifecycle.command();
    if (!command.ok) return command;
    return this.services.refresh(command.value);
  }
}
