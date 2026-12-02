import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { ChooseAppsService } from './choose-apps.service';
import type { SelectService } from './select.service';

/**
 * Grava o que sobe na próxima subida de um sandbox: os serviços dos composes e as portas com comando
 * próprio (cada um `null`: todos; sem ele, como estava). Não liga nem desliga nada agora. Devolve o
 * sandbox como ficou.
 */
export class ChoiceService {
  constructor(
    private readonly services: SelectService,
    private readonly apps: ChooseAppsService,
  ) {}

  execute(
    id: string,
    wanted: {
      readonly services?: readonly string[] | null | undefined;
      readonly apps?: readonly string[] | null | undefined;
    },
  ): Result<SandboxRecord, AppError> {
    if (wanted.services !== undefined) {
      const chosen = this.services.execute(id, wanted.services);
      if (!chosen.ok) return chosen;
    }
    return this.apps.execute(id, wanted.apps);
  }
}
