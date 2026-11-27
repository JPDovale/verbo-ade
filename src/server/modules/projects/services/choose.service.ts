import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { Runtime } from '../../../../shared/schemas/agent.schema';
import type { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import type { PeopleRepository, Runtimes } from '../repositories/people.repository';
import type { PersonService } from './person.service';

/**
 * Escolhe como um agente do projeto roda para a pessoa (outro provedor, modelo, esforço ou
 * permissões), ou volta ao padrão dele (`null`). Grava só no arquivo dela: o `agent.md` e os
 * arquivos dos outros ficam como estão.
 */
export class ChooseService {
  constructor(
    private readonly person: PersonService,
    private readonly people: PeopleRepository,
    private readonly definitions: DefinitionsRepository,
  ) {}

  execute(project: string, agent: string, runtime: Runtime | null): Result<Runtimes, AppError> {
    const person = this.person.execute(project);
    if (!person.ok) return person;
    if (person.value === null)
      return fail({
        code: 'no-person',
        message:
          'O git não diz quem você é neste projeto: configure o user.name (git config user.name "Seu Nome").',
      });
    const known = this.definitions.read(agent, project);
    if (!known.ok) return known;
    return this.people.choose(project, person.value, agent, runtime);
  }
}
