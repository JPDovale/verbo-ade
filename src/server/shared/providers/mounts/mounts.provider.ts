import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/**
 * As montagens que o app empacotado deixa no sistema: cada execução de um AppImage monta o arquivo
 * numa pasta de `/tmp`, e quando o serviço do sistema derruba o processo que a serve (num reinício),
 * ela fica morta, sem responder, até o boot.
 */
export abstract class MountsProvider {
  /** Desmonta as mortas e apaga a pasta delas; devolve quantas saíram. As vivas ficam. */
  abstract reap(): Result<number, AppError>;
}
