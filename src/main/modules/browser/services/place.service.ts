import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Bounds, BrowserState } from '../../../../shared/schemas/browser.schema';
import type { BrowserProvider } from '../../../shared/providers/browser/browser.provider';

/** Onde a aba à mostra aparece na janela do app (a área da janela do navegador); `null` a esconde. */
export class PlaceService {
  constructor(private readonly browser: BrowserProvider) {}

  execute(bounds: Bounds | null): Result<BrowserState, AppError> {
    return this.browser.place(bounds);
  }
}
