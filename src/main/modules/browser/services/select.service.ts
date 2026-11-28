import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { BrowserState, TabId } from '../../../../shared/schemas/browser.schema';
import type { BrowserProvider } from '../../../shared/providers/browser/browser.provider';

/** Põe uma aba à mostra. */
export class SelectService {
  constructor(private readonly browser: BrowserProvider) {}

  execute(tab: TabId): Result<BrowserState, AppError> {
    return this.browser.select(tab);
  }
}
