import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { MachineOccupancy } from '../../../../shared/schemas/machine.schema';
import type { SandboxStatus } from '../../../../shared/schemas/sandbox.schema';
import type { ListService } from './list.service';

/** No ar: ocupam uma vaga do limite da máquina (a regra do `barrier` da fila). */
const UP: readonly SandboxStatus[] = ['preparing', 'starting', 'running'];

/**
 * Quanto o limite de sandboxes da máquina está ocupado, somando todos os projetos: os sandboxes (sem
 * as worktrees; as vagas dos testes nem entram na lista) no ar e os que esperam na fila.
 */
export class OccupancyService {
  constructor(private readonly list: ListService) {}

  execute(): Result<MachineOccupancy, AppError> {
    const listed = this.list.execute();
    if (!listed.ok) return listed;
    const counted = listed.value.sandboxes.filter((sandbox) => sandbox.kind !== 'worktree');
    return ok({
      running: counted.filter((sandbox) => UP.includes(sandbox.status)).length,
      queued: counted.filter((sandbox) => sandbox.status === 'queued').length,
    });
  }
}
