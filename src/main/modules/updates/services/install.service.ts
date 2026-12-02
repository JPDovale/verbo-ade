import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { UpdatesProvider } from '../../../shared/providers/updates/updates.provider';

/** Reinicia o app para instalar a versão já baixada (sem uma pronta, falha). */
export class InstallService {
  constructor(private readonly updater: UpdatesProvider) {}

  execute(): Result<{ restarting: boolean }, AppError> {
    const installing = this.updater.install();
    return installing.ok ? ok({ restarting: installing.value }) : installing;
  }
}
