import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { UpdateState } from '../../../../shared/schemas/update.schema';

/**
 * A atualização do próprio app: procurar uma versão nova (achada, ela é baixada sozinha), saber em
 * que pé isso está e reiniciar para instalar a que já foi baixada.
 */
export abstract class UpdatesProvider {
  abstract state(): Result<UpdateState, AppError>;
  /** Procura uma versão (nada a fazer num app que não se atualiza, ou com uma a caminho). */
  abstract check(): Promise<Result<UpdateState, AppError>>;
  /** Fecha o app, instala a versão baixada e o abre de novo. */
  abstract install(): Result<boolean, AppError>;
  /** Chama `listener` a cada passo da atualização (procurando, baixando, pronta, falhou). */
  abstract watch(listener: () => void): Result<boolean, AppError>;
}
