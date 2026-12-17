import { machineContract } from '../../../../shared/contracts/machine.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { tolerate } from '../../../../shared/kernel/tolerant';
import { machineUsageSchema, type MachineUsage } from '../../../../shared/schemas/machine.schema';
import type { MachineView } from '../../../../shared/schemas/remote.schema';
import type { FleetProvider, MachineState } from '../../../shared/providers/fleet/fleet.provider';
import type { TimerProvider } from '../../../shared/providers/timer/timer.provider';
import type { DetailsService } from './details.service';

/** Quanto cada máquina tem para dizer o uso dela: uma que demora não segura as outras. */
const USAGE_MS = 2_000;

/**
 * Todas as máquinas, a local primeiro, com a conexão e o uso de cada uma agora. O uso é perguntado a
 * cada máquina conectada, todas ao mesmo tempo e cada uma com o seu prazo: a que falha, demora ou
 * responde algo que não se lê fica sem uso (`null`), sem derrubar as outras. Uma máquina que ainda
 * não respondeu à pergunta de antes não recebe outra: as perguntas não se empilham numa que não
 * responde. Cada máquina conectada leva junto os limites e as contas dela, os que já foram lidos (a
 * amostra lê tudo de uma que ainda não tem nada); a desconectada vai sem eles.
 */
export class OverviewService {
  /** As máquinas com uma pergunta de uso ainda sem resposta. */
  private readonly asking = new Set<string>();

  constructor(
    private readonly fleet: FleetProvider,
    private readonly timer: TimerProvider,
    private readonly details: DetailsService,
  ) {}

  async execute(): Promise<Result<{ machines: MachineView[] }, AppError>> {
    const states = this.fleet.states();
    if (!states.ok) return states;
    const machines = await Promise.all(
      states.value.map(async (machine) => ({
        ...machine,
        ...(machine.state === 'connected'
          ? this.details.execute({ machine: machine.id, cause: 'sample' })
          : {}),
        usage: await this.usage(machine),
      })),
    );
    return ok({ machines });
  }

  private async usage(machine: MachineState): Promise<MachineUsage | null> {
    if (machine.state !== 'connected' || this.asking.has(machine.id)) return null;
    this.asking.add(machine.id);
    const asked = this.fleet.call(machine.id, machineContract.usage.channel, {});
    // A máquina volta a poder ser perguntada quando esta resposta chegar, mesmo depois do prazo.
    void asked.finally(() => this.asking.delete(machine.id));
    const answered = await Promise.race([asked, this.timer.sleep(USAGE_MS).then(() => null)]);
    if (answered === null || !answered.ok) return null;
    const usage = tolerate(machineUsageSchema, answered.value);
    return usage.success ? usage.data : null;
  }
}
