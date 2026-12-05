import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { FilesRepository } from '../repositories/files.repository';
import type { StateRepository } from '../repositories/state.repository';
import type { PeoplePort, PersonPort } from '../../projects/public.port';

/**
 * Apaga um gatilho do projeto: o arquivo em `.verbo/triggers/`, a marca no arquivo da pessoa e o
 * estado dele nesta máquina. Os chats das execuções ficam.
 */
export class RemoveService {
  constructor(
    private readonly files: FilesRepository,
    private readonly person: PersonPort,
    private readonly people: PeoplePort,
    private readonly state: StateRepository,
  ) {}

  async execute(project: string, slug: string): Promise<Result<string, AppError>> {
    const removed = this.files.remove(project, slug);
    if (!removed.ok) return removed;
    const person = await this.person.execute(project);
    if (!person.ok) return person;
    const armed = person.value === null ? ok([]) : this.people.armed(project, person.value);
    if (!armed.ok) return armed;
    // Só mexe no arquivo da pessoa se o gatilho estava ligado para ela.
    if (person.value !== null && armed.value.includes(slug)) {
      const disarmed = this.people.arm(project, person.value, slug, false);
      if (!disarmed.ok) return disarmed;
    }
    const forgotten = this.state.forget(project, slug);
    return forgotten.ok ? ok(slug) : forgotten;
  }
}
