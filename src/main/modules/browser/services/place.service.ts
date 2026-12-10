import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Bounds, BrowserState, TabId } from '../../../../shared/schemas/browser.schema';
import type { BrowserProvider } from '../../../shared/providers/browser/browser.provider';

/**
 * Onde a aba dada aparece na janela do app (a área da janela do navegador de um contexto); sem área,
 * sem aba ou com uma aba que não existe, nada aparece.
 */
export class PlaceService {
  constructor(private readonly browser: BrowserProvider) {}

  execute(bounds: Bounds | null, tab: TabId | null): Result<BrowserState, AppError> {
    return this.browser.place(bounds, tab);
  }
}
