import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { BatteryService } from './battery.service';
import type { FinishService } from './finish.service';
import type { ProvisionService } from './provision.service';
import type { SlotService } from './slot.service';

/**
 * Roda uma execução na vaga que ela ganhou: a foto do código na cópia da vaga, a cópia pronta (as
 * portas, os arquivos, os containers e o setup), as baterias e o fim (passou, falhou, cancelada ou
 * erro, com a saída guardada e a foto solta).
 */
export class ExecuteService {
  constructor(
    private readonly slots: SlotService,
    private readonly provision: ProvisionService,
    private readonly battery: BatteryService,
    private readonly finish: FinishService,
  ) {}

  async execute(run: TestRun): Promise<void> {
    const slot = await this.slots.execute(run.project, run.slot ?? 1, run.commit);
    if (!slot.ok)
      return await this.finish.execute(run, null, { status: 'error', error: slot.error.message });
    const ready = await this.provision.execute(slot.value);
    if (!ready.ok)
      return await this.finish.execute(run, slot.value.id, {
        status: 'error',
        error: ready.error.message,
      });
    const outcome = await this.battery.execute(run, ready.value);
    await this.finish.execute(run, slot.value.id, outcome);
  }
}
