import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { BrokenTrigger, Trigger } from '../../../../shared/schemas/trigger.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { OpenedRepository } from '../../projects/repositories/opened.repository';
import type { Listing, ScanService } from './scan.service';

/**
 * Os gatilhos de um projeto (sem projeto, os de todos os abertos nesta máquina), cada um com o que o
 * arquivo diz, se ele dispara para a pessoa, o próximo horário e as últimas execuções daqui.
 */
export class ListService {
  constructor(
    private readonly opened: OpenedRepository,
    private readonly scan: ScanService,
    private readonly clock: ClockProvider,
  ) {}

  async execute(project?: string): Promise<Result<Listing, AppError>> {
    const projects = project === undefined ? this.opened.all() : ok([project]);
    if (!projects.ok) return projects;
    const now = this.clock.now();
    if (!now.ok) return now;
    const triggers: Trigger[] = [];
    const invalid: BrokenTrigger[] = [];
    for (const path of projects.value) {
      const listed = await this.scan.execute(path, Date.parse(now.value));
      // Um projeto que não se lê (a pasta sumiu, o git falhou) não esconde os outros.
      if (!listed.ok) {
        invalid.push({ project: path, path: '.verbo/triggers', message: listed.error.message });
        continue;
      }
      triggers.push(...listed.value.triggers);
      invalid.push(...listed.value.invalid);
    }
    return ok({ triggers, invalid });
  }
}
