import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Sandbox, SandboxStatus } from '../../../../shared/schemas/sandbox.schema';
import type { ListService } from './list.service';

/** Quantos sandboxes de um projeto rodam, estão a caminho e ocupam uma vaga do limite. */
export interface Tally {
  readonly running: number;
  readonly moving: number;
  readonly up: number;
}

/** A caminho: na fila, preparando, subindo ou parando. */
const MOVING: readonly SandboxStatus[] = ['queued', 'preparing', 'starting', 'stopping'];
/** No ar: o consumo aparece, e ocupam uma vaga do limite. */
const UP: readonly SandboxStatus[] = ['preparing', 'starting', 'running'];

/** Os sandboxes (sem as worktrees) de um projeto que estão no ar. */
function upOf(sandboxes: readonly Sandbox[], project: string): Sandbox[] {
  return sandboxes.filter(
    (sandbox) =>
      sandbox.project === project && sandbox.kind !== 'worktree' && UP.includes(sandbox.status),
  );
}

/**
 * As contagens dos sandboxes de um projeto, prontas para a interface: quantos rodam e quantos estão a
 * caminho (todos, worktrees inclusive), e quantos ocupam uma vaga do limite.
 */
export class TallyService {
  constructor(private readonly list: ListService) {}

  execute(project: string): Result<Tally, AppError> {
    const listed = this.list.execute();
    if (!listed.ok) return listed;
    const own = listed.value.sandboxes.filter((sandbox) => sandbox.project === project);
    return ok({
      running: own.filter((sandbox) => sandbox.status === 'running').length,
      moving: own.filter((sandbox) => MOVING.includes(sandbox.status)).length,
      up: upOf(own, project).length,
    });
  }
}
