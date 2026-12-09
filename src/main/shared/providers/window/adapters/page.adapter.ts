import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { WindowProvider, type WindowState } from '../window.provider';

/** A janela, que no modo web é uma aba do navegador: o app não a mexe, e ela nunca está maximizada. */
const NEUTRAL: WindowState = { maximized: false };

/**
 * A janela no modo web do renderer: a página aberta num navegador comum, que o app não controla. Os
 * botões da barra de título não fazem nada (o estado é sempre o neutro), e o diálogo de pasta, que é
 * do sistema, não existe: ele é recusado.
 */
export class PageAdapter extends WindowProvider {
  override minimize(): Result<WindowState, AppError> {
    return ok(NEUTRAL);
  }

  override toggleMaximize(): Result<WindowState, AppError> {
    return ok(NEUTRAL);
  }

  override close(): Result<WindowState, AppError> {
    return ok(NEUTRAL);
  }

  override state(): Result<WindowState, AppError> {
    return ok(NEUTRAL);
  }

  override chooseFolder(): Promise<Result<string | null, AppError>> {
    return Promise.resolve(
      fail({
        code: 'unavailable',
        message: 'O diálogo de pasta do sistema está indisponível no modo web: digite o caminho.',
      }),
    );
  }
}
