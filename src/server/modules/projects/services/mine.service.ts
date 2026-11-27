import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { PeopleRepository, Runtimes } from '../repositories/people.repository';
import type { PersonService } from './person.service';

export interface Mine {
  /** Quem é a pessoa no projeto (`null` sem `user.name` no git: ela não tem arquivo). */
  readonly person: string | null;
  /** Como cada agente roda para ela (só os que ela trocou). */
  readonly runtimes: Runtimes;
}

/** Como os agentes de um projeto rodam para a pessoa: o arquivo dela em `.verbo/people/`. */
export class MineService {
  constructor(
    private readonly person: PersonService,
    private readonly people: PeopleRepository,
  ) {}

  execute(project: string): Result<Mine, AppError> {
    const person = this.person.execute(project);
    if (!person.ok) return person;
    if (person.value === null) return ok({ person: null, runtimes: {} });
    const runtimes = this.people.read(project, person.value);
    return runtimes.ok ? ok({ person: person.value, runtimes: runtimes.value }) : runtimes;
  }
}
