import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { WindowProvider, type WindowState } from '../window.provider';

/** A parte de uma `BrowserWindow` do Electron que o adapter usa. */
export interface ControllableWindow {
  minimize(): void;
  maximize(): void;
  unmaximize(): void;
  close(): void;
  isMaximized(): boolean;
}

/** De onde vem a janela (a que está em foco, ou a principal). */
export interface WindowSource {
  current(): ControllableWindow | undefined;
}

/** A janela do Electron, controlada pela barra de título do app. */
export class BrowserAdapter extends WindowProvider {
  constructor(private readonly windows: WindowSource) {
    super();
  }

  private with(act: (window: ControllableWindow) => void): Result<WindowState, AppError> {
    const window = this.windows.current();
    if (!window) return fail({ code: 'no-window', message: 'Não há janela aberta.' });
    act(window);
    return ok({ maximized: window.isMaximized() });
  }

  override minimize(): Result<WindowState, AppError> {
    return this.with((window) => window.minimize());
  }

  override toggleMaximize(): Result<WindowState, AppError> {
    return this.with((window) => (window.isMaximized() ? window.unmaximize() : window.maximize()));
  }

  override close(): Result<WindowState, AppError> {
    return this.with((window) => window.close());
  }

  override state(): Result<WindowState, AppError> {
    return this.with(() => {});
  }
}
