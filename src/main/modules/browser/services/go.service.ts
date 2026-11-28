import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { BrowserState, Destination, TabId } from '../../../../shared/schemas/browser.schema';
import type { BrowserProvider } from '../../../shared/providers/browser/browser.provider';

/** Leva uma aba a um endereço, ou anda no histórico dela. */
export class GoService {
  constructor(private readonly browser: BrowserProvider) {}

  execute(tab: TabId, to: Destination): Result<BrowserState, AppError> {
    return this.browser.go(tab, to);
  }
}
