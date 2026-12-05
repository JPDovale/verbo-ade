import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { RegistryRepository } from '../../connections/repositories/registry.repository';
import type { Accounts, PeopleRepository } from '../repositories/people.repository';
import type { CastService } from './cast.service';
import type { PersonService } from './person.service';

/**
 * Escolhe a conta com que um agente do projeto roda para a pessoa (quando ela tem mais de uma do
 * provedor dele), ou desfaz a escolha (`null`). A conta precisa existir nesta máquina e ser do
 * provedor com que o agente roda para ela. Grava só no arquivo dela, em `.verbo/people/`.
 */
export class PickService {
  constructor(
    private readonly person: PersonService,
    private readonly people: PeopleRepository,
    private readonly cast: CastService,
    private readonly registry: RegistryRepository,
  ) {}

  async execute(
    project: string,
    agent: string,
    connection: string | null,
  ): Promise<Result<Accounts, AppError>> {
    const person = await this.person.execute(project);
    if (!person.ok) return person;
    if (person.value === null)
      return fail({
        code: 'no-person',
        message:
          'O git não diz quem você é neste projeto: configure o user.name (git config user.name "Seu Nome").',
      });
    const fits = await this.fits(project, agent, connection);
    return fits.ok ? this.people.pick(project, person.value, agent, connection) : fits;
  }

  /** O agente existe e a conta (se há uma) é do provedor com que ele roda para a pessoa. */
  private async fits(
    project: string,
    agent: string,
    connection: string | null,
  ): Promise<Result<true, AppError>> {
    const cast = await this.cast.execute(agent, project);
    if (!cast.ok) return cast;
    if (connection === null) return ok(true);
    const account = this.registry.find(connection);
    if (!account.ok) return account;
    const { provider } = cast.value.runtime;
    if (account.value.provider === provider) return ok(true);
    return fail({
      code: 'provider-mismatch',
      message: `${cast.value.name} roda no ${provider}, e a conta ${connection} é do ${account.value.provider}.`,
    });
  }
}
