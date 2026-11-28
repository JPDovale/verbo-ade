import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { BrowserState, TabId } from '../../../../shared/schemas/browser.schema';
import type { BrowserProvider } from '../../../shared/providers/browser/browser.provider';

/** Fecha uma aba. */
export class CloseService {
  constructor(private readonly browser: BrowserProvider) {}

  execute(tab: TabId): Result<BrowserState, AppError> {
    return this.browser.close(tab);
  }
}
