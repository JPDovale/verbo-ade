import { isoOf } from '../../../../shared/kernel/calendar';
import { nextRun, parseCron } from '../../../../shared/kernel/cron';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { BrokenTrigger, Trigger } from '../../../../shared/schemas/trigger.schema';
import type { PeopleRepository } from '../../projects/repositories/people.repository';
import type { PersonService } from '../../projects/services/person.service';
import type { Found, FilesRepository } from '../repositories/files.repository';
import type { RunsService } from './runs.service';

/** Os gatilhos e os arquivos com problema. */
export interface Listing {
  readonly triggers: readonly Trigger[];
  readonly invalid: readonly BrokenTrigger[];
}

/** O próximo horário do cron depois de agora, em ISO 8601 (`null` se não há outro). */
function nextOf(found: Found, now: number): string | null {
  const cron = parseCron(found.cron);
  const next = cron.ok ? nextRun(cron.value, now, found.timezone) : null;
  return next === null ? null : isoOf(next);
}

/**
 * Os gatilhos de um projeto, no instante dado: cada um com o que o arquivo diz, se ele dispara para
 * a pessoa, o próximo horário e as últimas execuções daqui.
 */
export class ScanService {
  constructor(
    private readonly files: FilesRepository,
    private readonly person: PersonService,
    private readonly people: PeopleRepository,
    private readonly runs: RunsService,
  ) {}

  async execute(project: string, now: number): Promise<Result<Listing, AppError>> {
    const folder = this.files.list(project);
    if (!folder.ok) return folder;
    const armed = await this.armed(project);
    if (!armed.ok) return armed;
    const triggers: Trigger[] = [];
    for (const found of folder.value.triggers) {
      const runs = this.runs.execute(project, found.slug);
      if (!runs.ok) return runs;
      triggers.push({
        project,
        ...found,
        armed: armed.value.includes(found.slug),
        next: nextOf(found, now),
        running: runs.value.running,
        runs: runs.value.runs,
      });
    }
    return ok({ triggers, invalid: folder.value.invalid });
  }

  /** Os gatilhos que a pessoa ligou no projeto (sem `user.name` no git, nenhum). */
  private async armed(project: string): Promise<Result<readonly string[], AppError>> {
    const person = await this.person.execute(project);
    if (!person.ok) return person;
    return person.value === null ? ok([]) : this.people.armed(project, person.value);
  }
}
