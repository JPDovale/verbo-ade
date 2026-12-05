import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Accounts, PeopleRepository, Runtimes } from '../repositories/people.repository';
import type { PersonService } from './person.service';

export interface Mine {
  /** Quem é a pessoa no projeto (`null` sem `user.name` no git: ela não tem arquivo). */
  readonly person: string | null;
  /** Como cada agente roda para ela (só os que ela trocou). */
  readonly runtimes: Runtimes;
  /** Qual conta cada agente usa (só os em que ela escolheu uma). */
  readonly accounts: Accounts;
}

/** Como os agentes de um projeto rodam para a pessoa: o arquivo dela em `.verbo/people/`. */
export class MineService {
  constructor(
    private readonly person: PersonService,
    private readonly people: PeopleRepository,
  ) {}

  async execute(project: string): Promise<Result<Mine, AppError>> {
    const person = await this.person.execute(project);
    if (!person.ok) return person;
    if (person.value === null) return ok({ person: null, runtimes: {}, accounts: {} });
    const runtimes = this.people.read(project, person.value);
    if (!runtimes.ok) return runtimes;
    const accounts = this.people.accounts(project, person.value);
    if (!accounts.ok) return accounts;
    return ok({ person: person.value, runtimes: runtimes.value, accounts: accounts.value });
  }
}
