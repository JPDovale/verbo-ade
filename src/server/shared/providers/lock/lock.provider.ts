import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/**
 * O lock exclusivo da pasta de configuração: só um processo (o servidor, ou o CLI que grava) mexe
 * nos arquivos dela por vez. O dono é um processo vivo; o lock de um que morreu (ou de antes do
 * boot) é tomado por quem chega.
 */
export abstract class LockProvider {
  /** Toma o lock para este processo e devolve o PID dele (`locked`, com o PID do dono, quando outro o tem). */
  abstract acquire(): Result<number, AppError>;
  /** O PID de quem tem o lock agora (um processo vivo), ou nenhum. */
  abstract holder(): Result<number | null, AppError>;
  /** Solta o lock, se ele é deste processo (`false` quando não era). */
  abstract release(): Result<boolean, AppError>;
}
