import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Handler } from '../../ipc/handler';

export interface Served {
  readonly channels: readonly string[];
}

/** O transporte do IPC: registra cada handler no canal da sua operação. */
export abstract class IpcProvider {
  abstract serve(handlers: readonly Handler[]): Result<Served, AppError>;
}
