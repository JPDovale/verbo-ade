import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { UpdateState } from '../../../../../shared/schemas/update.schema';
import { UpdatesProvider } from '../updates.provider';

/**
 * A atualização no modo web do renderer: parada. A página não é um app instalado, então nada é
 * procurado nem baixado, e instalar é recusado.
 */
export class DisabledAdapter extends UpdatesProvider {
  /** `version`: a versão do código que a página mostra (a do `package.json`). */
  constructor(private readonly version: string) {
    super();
  }

  override state(): Result<UpdateState, AppError> {
    return ok({
      status: 'disabled',
      current: this.version,
      version: null,
      progress: null,
      detail: null,
    });
  }

  override check(): Promise<Result<UpdateState, AppError>> {
    return Promise.resolve(this.state());
  }

  override install(): Result<boolean, AppError> {
    return fail({
      code: 'unavailable',
      message: 'A atualização do app está indisponível no modo web.',
    });
  }

  override watch(): Result<boolean, AppError> {
    return ok(true);
  }
}
