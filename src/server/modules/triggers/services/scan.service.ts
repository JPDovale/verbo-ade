import { isoOf } from '../../../../shared/kernel/calendar';
import { nextRun, parseCron } from '../../../../shared/kernel/cron';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import {
  isScheduled,
  type BrokenTrigger,
  type Trigger,
} from '../../../../shared/schemas/trigger.schema';
import type { Found, FilesRepository } from '../repositories/files.repository';
import type { RunsService } from './runs.service';
import type { PeoplePort, PersonPort } from '../../projects/public.port';

/** Os gatilhos e os arquivos com problema. */
export interface Listing {
  readonly triggers: readonly Trigger[];
  readonly invalid: readonly BrokenTrigger[];
}

/** O próximo horário do cron depois de agora, em ISO 8601 (`null` se não há outro, ou sem cron). */
function nextOf(found: Found, now: number): string | null {
  if (!isScheduled(found)) return null;
  const cron = parseCron(found.cron);
  const next = cron.ok ? nextRun(cron.value, now, found.timezone) : null;
  return next === null ? null : isoOf(next);
}

/**
 * Os gatilhos de um projeto, no instante dado: cada um com o que o arquivo diz, se ele dispara nesta
 * máquina, se está ligado para a pessoa, o próximo horário e as últimas execuções daqui.
 *
 * É o único ponto da interseção das duas portas: `armed` = ligado para a pessoa (o arquivo dela em
 * `.verbo/people/`) ∧ ligado nesta máquina (o flag do estado, que vem com as execuções daqui). Quem
 * decide se um gatilho dispara (o agendador, a fila dos pull requests) lê só `Trigger.armed`, nunca
 * as portas.
 */
export class ScanService {
  constructor(
    private readonly files: FilesRepository,
    private readonly person: PersonPort,
    private readonly people: PeoplePort,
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
      const person = armed.value.includes(found.slug);
      triggers.push({
        project,
        ...found,
        armed: person && runs.value.machine,
        person,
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
