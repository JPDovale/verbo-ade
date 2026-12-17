import { projectsContract } from '../../../../shared/contracts/projects.contract';
import type { OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { tolerate } from '../../../../shared/kernel/tolerant';
import type { FleetProvider } from '../../../shared/providers/fleet/fleet.provider';

/** Os estados em que vale perguntar: conectada, ou chegando (a chamada espera a conexão). */
const REACHABLE: ReadonlySet<string> = new Set(['connected', 'connecting']);

/**
 * Os projetos abertos numa máquina (os contextos dela na faixa), perguntados a ela sem trocar a
 * máquina em foco. Uma máquina fora do ar responde na hora, sem esperar por uma conexão que não vem.
 */
export class ProjectsService {
  constructor(private readonly fleet: FleetProvider) {}

  async execute(
    machine: string,
  ): Promise<Result<OutputOf<typeof projectsContract.list>, AppError>> {
    const states = this.fleet.states();
    if (!states.ok) return states;
    const found = states.value.find((item) => item.id === machine);
    if (!found)
      return fail({
        code: 'not-found',
        message: `A máquina ${machine} não está ligada a esta interface.`,
      });
    if (!REACHABLE.has(found.state))
      return fail({ code: 'server-offline', message: `A máquina ${found.name} está fora do ar.` });
    const listed = await this.fleet.call(machine, projectsContract.list.channel, {});
    if (!listed.ok) return listed;
    const projects = tolerate(projectsContract.list.output, listed.value);
    return projects.success
      ? ok(projects.data)
      : fail({ code: 'invalid-output', message: describeIssues(projects.error) });
  }
}
