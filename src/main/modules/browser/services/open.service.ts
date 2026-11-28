import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import type { BrowserProvider } from '../../../shared/providers/browser/browser.provider';

/** Uma aba nova da pessoa (num endereço, ou em branco), à mostra. */
export class OpenService {
  constructor(private readonly browser: BrowserProvider) {}

  execute(url?: string): Result<BrowserState, AppError> {
    return this.browser.open(url);
  }
}
