import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

export interface WindowState {
  readonly maximized: boolean;
}

/**
 * A janela do app, sem a moldura do sistema: minimizar, maximizar ou restaurar, fechar, e os
 * diálogos do sistema sobre ela.
 */
export abstract class WindowProvider {
  abstract minimize(): Result<WindowState, AppError>;
  /** Maximiza, ou restaura a janela já maximizada. */
  abstract toggleMaximize(): Result<WindowState, AppError>;
  abstract close(): Result<WindowState, AppError>;
  abstract state(): Result<WindowState, AppError>;
  /** O diálogo de escolher uma pasta: o caminho, ou `null` quando a pessoa cancela. */
  abstract chooseFolder(title: string): Promise<Result<string | null, AppError>>;
}
