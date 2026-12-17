import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { RemoteProbe } from '../../../../../shared/schemas/remote.schema';
import { TunnelProvider, type Trust, type TunnelDiagnosis } from '../tunnel.provider';

function unavailable(): Result<never, AppError> {
  return fail({
    code: 'unavailable',
    message:
      'As máquinas remotas estão indisponíveis no modo web: o túnel de ssh só existe no app.',
  });
}

/**
 * O túnel no modo web do renderer, onde ele não existe (só o app roda o `ssh`): testar um endereço e
 * confiar numa chave são recusados, e nenhum fio é aberto, então não há diagnóstico nem nova
 * tentativa a dizer.
 */
export class AbsentAdapter extends TunnelProvider {
  override probe(): Promise<Result<RemoteProbe, AppError>> {
    return Promise.resolve(unavailable());
  }

  override trust(): Promise<Result<Trust, AppError>> {
    return Promise.resolve(unavailable());
  }

  override diagnosis(): Result<TunnelDiagnosis | null, AppError> {
    return ok(null);
  }

  override backoff(): Result<number | null, AppError> {
    return ok(null);
  }

  override forget(): Result<boolean, AppError> {
    return ok(false);
  }

  override stop(): Result<number, AppError> {
    return ok(0);
  }
}
