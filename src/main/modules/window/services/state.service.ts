import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { WindowProvider, WindowState } from '../../../shared/providers/window/window.provider';

/** Se a janela está maximizada (para a barra mostrar maximizar ou restaurar). */
export class StateService {
  constructor(private readonly window: WindowProvider) {}

  execute(): Result<WindowState, AppError> {
    return this.window.state();
  }
}
