import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { WindowProvider, WindowState } from '../../../shared/providers/window/window.provider';

export type WindowAction = 'minimize' | 'maximize' | 'close';

/** O que os botões da barra de título fazem com a janela. */
export class ControlService {
  constructor(private readonly window: WindowProvider) {}

  execute(action: WindowAction): Result<WindowState, AppError> {
    const actions = {
      minimize: () => this.window.minimize(),
      maximize: () => this.window.toggleMaximize(),
      close: () => this.window.close(),
    };
    return actions[action]();
  }
}
