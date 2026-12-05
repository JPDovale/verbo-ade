import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { seatOf } from '../../../../shared/kernel/seat';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { BindingsRepository } from '../../connections/repositories/bindings.repository';
import type { RegistryRepository } from '../../connections/repositories/registry.repository';
import type { MineService } from '../../projects/services/mine.service';

/**
 * A conta com que um agente roda: a escolhida (se ainda é do provedor dele), senão a única do
 * provedor. Fora de um projeto, a escolha é a desta máquina (`bindings.yaml`) e, com mais de uma
 * conta e nenhuma escolhida, vai a primeira. Num projeto, a escolha é a da pessoa (em
 * `.verbo/people/`) e, com mais de uma e nenhuma escolhida, o agente fica pendente e não roda.
 */
export class SeatService {
  constructor(
    private readonly bindings: BindingsRepository,
    private readonly registry: RegistryRepository,
    private readonly mine: MineService,
  ) {}

  /**
   * A conta escolhida para o agente (se ainda é do provedor dele), senão a única do provedor. Com
   * mais de uma e nenhuma escolhida, fora de um projeto vai a primeira; num projeto, fica pendente.
   */
  async execute(agent: Agent, project?: string): Promise<Result<string, AppError>> {
    const { provider } = agent.runtime;
    const chosen = await this.chosenOf(agent.slug, project);
    if (!chosen.ok) return chosen;
    const connections = this.registry.list();
    if (!connections.ok) return connections;
    const seat = seatOf(provider, connections.value, chosen.value);
    if (seat.status === 'ready') return ok(seat.connection);
    if (seat.status === 'missing')
      return fail({
        code: 'no-account',
        message: `Nenhuma conta do ${provider} para conversar com ${agent.name}: conecte uma nas configurações.`,
      });
    const [first] = seat.options;
    if (project === undefined && first !== undefined) return ok(first);
    return fail({
      code: 'account-pending',
      message: `${agent.name} está pendente: você tem mais de uma conta do ${provider}. Escolha qual ele usa em Configurações do projeto (botão direito no projeto).`,
    });
  }

  /** A escolha de conta do agente: a da pessoa, num projeto; a desta máquina, fora dele. */
  private async chosenOf(
    agent: string,
    project: string | undefined,
  ): Promise<Result<string | undefined, AppError>> {
    if (project === undefined) {
      const bindings = this.bindings.all();
      return bindings.ok ? ok(bindings.value[agent]) : bindings;
    }
    const mine = await this.mine.execute(project);
    return mine.ok ? ok(mine.value.accounts[agent]) : mine;
  }
}
