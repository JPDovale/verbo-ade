import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/**
 * O chaveiro do sistema, pelo Electron: os tokens dos servidores remotos que esta interface pareou.
 */
export abstract class KeychainProvider {
  abstract save(name: string, value: string): Result<string, AppError>;
  /** O segredo (`not-found` quando não há um com esse nome). */
  abstract read(name: string): Result<string, AppError>;
  abstract remove(name: string): Result<string, AppError>;
}
