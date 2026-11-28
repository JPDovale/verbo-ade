import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { BrowserState } from '../../../../shared/schemas/browser.schema';
import type { BrowserProvider } from '../../../shared/providers/browser/browser.provider';

/** As abas do navegador embutido, a que está à mostra e quanto os agentes o mexeram. */
export class StateService {
  constructor(private readonly browser: BrowserProvider) {}

  execute(): Result<BrowserState, AppError> {
    return this.browser.state();
  }
}
