import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { BrowserReply, BrowserState } from '../../../../../shared/schemas/browser.schema';
import { BrowserProvider } from '../browser.provider';

/** Nenhuma aba: o navegador embutido não existe fora do Electron. */
const EMPTY: BrowserState = { tabs: [], active: null, driven: 0 };

function unavailable(): Result<never, AppError> {
  return fail({
    code: 'unavailable',
    message: 'O navegador embutido está indisponível no modo web: ele só existe no app.',
  });
}

/**
 * O navegador embutido no modo web do renderer, onde ele não existe (as abas são `WebContentsView`
 * do Electron): o estado é o de nenhuma aba, pôr uma aba na área da janela (ou escondê-la) não tem o que fazer, e
 * abrir, trocar, fechar ou navegar uma aba é recusado. Nenhum agente o pilota: o modo web não se
 * oferece ao servidor como piloto do navegador.
 */
export class AbsentAdapter extends BrowserProvider {
  override state(): Result<BrowserState, AppError> {
    return ok(EMPTY);
  }

  override open(): Result<BrowserState, AppError> {
    return unavailable();
  }

  override select(): Result<BrowserState, AppError> {
    return unavailable();
  }

  override close(): Result<BrowserState, AppError> {
    return unavailable();
  }

  override go(): Result<BrowserState, AppError> {
    return unavailable();
  }

  override place(): Result<BrowserState, AppError> {
    return ok(EMPTY);
  }

  override perform(): Promise<Result<BrowserReply, AppError>> {
    return Promise.resolve(unavailable());
  }

  override watch(): Result<boolean, AppError> {
    return ok(true);
  }
}
