import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord, SandboxStatus } from '../../../../shared/schemas/sandbox.schema';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';
import type { RemoveService } from './remove.service';
import type { ResetService } from './reset.service';

/** Quanto tempo sem uso (em ms) até o sandbox ser apagado: 1 hora. */
const IDLE_MS = 60 * 60_000;

/** Os estados de quem está no meio de uma troca (na fila, subindo, parando): fica para a próxima. */
const MOVING: readonly SandboxStatus[] = ['queued', 'preparing', 'starting', 'stopping'];

/** O que a limpeza fez: os sandboxes apagados e os que deram erro (com o motivo). */
export interface Swept {
  readonly removed: readonly string[];
  readonly failed: readonly AppError[];
}

/**
 * Apaga os sandboxes que ninguém usa há 1 hora (no ar ou não): containers, volumes, portas e o
 * registro. Um sandbox na pasta de quem chamou (a raiz do projeto, uma worktree da pessoa) sai
 * inteiro, e a pasta fica; numa cópia (a de uma tarefa de agente), sai só o ambiente, e a worktree
 * continua, com o trabalho dela. As vagas de testes, as cópias que nunca subiram e quem está no meio
 * de uma troca ficam.
 */
export class SweepService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly runs: RunsRepository,
    private readonly remove: RemoveService,
    private readonly reset: ResetService,
  ) {}

  async execute(): Promise<Result<Swept, AppError>> {
    const all = this.records.all();
    if (!all.ok) return all;
    const removed: string[] = [];
    const failed: AppError[] = [];
    for (const record of all.value.filter((candidate) => this.idle(candidate))) {
      const done =
        record.sidecar === undefined
          ? await this.reset.execute(record.id)
          : await this.remove.execute(record.id);
      if (done.ok) removed.push(record.id);
      else failed.push(done.error);
    }
    return ok({ removed, failed });
  }

  /** Se o sandbox tem um ambiente (portas) e está há 1 hora sem uso, sem estar no meio de nada. */
  private idle(record: SandboxRecord): boolean {
    if (record.kind === 'slot' || Object.keys(record.ports).length === 0) return false;
    if (MOVING.includes(this.runs.status(record.id))) return false;
    return this.runs.idle(record.id) >= IDLE_MS;
  }
}
