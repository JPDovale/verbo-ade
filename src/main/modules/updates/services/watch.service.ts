import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { UpdateState } from '../../../../shared/schemas/update.schema';
import type { TimerProvider } from '../../../shared/providers/timer/timer.provider';
import type { UpdatesProvider } from '../../../shared/providers/updates/updates.provider';

/** De quanto em quanto tempo o app procura uma versão nova. */
const EVERY_MS = 30 * 60 * 1000;
/** Depois de uma procura que falhou (sem rede, por exemplo), quanto esperar para tentar de novo. */
const RETRY_MS = 5 * 60 * 1000;

/**
 * Uma rodada da vigia das atualizações: procura uma versão nova (achada, ela é baixada sozinha) e
 * espera até a próxima procura, mais cedo quando esta falhou. A montagem roda uma rodada atrás da
 * outra enquanto o app está aberto: a primeira, assim que ele abre.
 */
export class WatchService {
  constructor(
    private readonly updater: UpdatesProvider,
    private readonly timer: TimerProvider,
  ) {}

  async execute(): Promise<Result<UpdateState, AppError>> {
    const checked = await this.updater.check();
    const failed = !checked.ok || checked.value.status === 'failed';
    await this.timer.sleep(failed ? RETRY_MS : EVERY_MS);
    return checked;
  }
}
