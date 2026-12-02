import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord, SandboxStatus } from '../../../../shared/schemas/sandbox.schema';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';
import type { LeaseService } from './lease.service';
import type { Plan, PlanService } from './plan.service';

/** Os estados de quem já está subindo, no ar ou parando: pedir de novo não muda nada. */
const BUSY: readonly SandboxStatus[] = ['preparing', 'starting', 'running', 'stopping'];

/** Os estados que ocupam uma vaga do limite do projeto: preparando, subindo ou no ar. */
const UP: readonly SandboxStatus[] = ['preparing', 'starting', 'running'];

/** Um sandbox pronto para subir (com as portas e o plano), ou um que já está ocupado (`null`). */
export interface Prepared {
  readonly record: SandboxRecord;
  readonly plan: Plan | null;
}

/**
 * Deixa um sandbox pronto para subir: faz o plano (a receita do projeto e as portas dos composes
 * dela) e reserva as portas dele (as que ele já tinha ficam, se ainda livres). Um sandbox que já
 * está subindo, no ar ou parando volta como está, sem plano. Com o projeto já no limite de sandboxes
 * no ar (o desta máquina), ele vai para a fila (ou fica nela, no mesmo lugar), sem plano: sobe quando
 * uma vaga abrir.
 * Pedir para subir conta como uso do sandbox.
 */
export class PrepareService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly plans: PlanService,
    private readonly lease: LeaseService,
    private readonly runs: RunsRepository,
  ) {}

  async execute(id: string): Promise<Result<Prepared, AppError>> {
    const record = this.records.get(id);
    if (!record.ok) return record;
    this.runs.touch(id);
    if (BUSY.includes(this.runs.status(id))) return ok({ record: record.value, plan: null });
    const full = this.full(record.value);
    if (!full.ok) return full;
    if (full.value) {
      this.runs.set(id, 'queued');
      return ok({ record: record.value, plan: null });
    }
    const plan = this.plans.execute(record.value);
    if (!plan.ok) {
      this.runs.set(id, 'failed', plan.error.message);
      return plan;
    }
    if (plan.value === null)
      return fail({
        code: 'no-recipe',
        message:
          'O projeto ainda não diz como a aplicação sobe: escreva a receita (.verbo/sandbox.yaml).',
      });
    const { wanted, open } = plan.value;
    this.runs.set(id, 'preparing');
    const leased = await this.lease.execute(
      id,
      wanted.map((port) => port.name),
      record.value.ports,
      (picked) => this.records.put({ ...record.value, ports: picked, open }),
    );
    if (!leased.ok) {
      this.runs.set(id, 'failed', leased.error.message);
      return leased;
    }
    return ok({ record: leased.value, plan: plan.value });
  }

  /** Se o projeto do sandbox já tem o limite de sandboxes no ar (as vagas de testes não contam). */
  private full(record: SandboxRecord): Result<boolean, AppError> {
    // As vagas da fila de testes têm o próprio limite (o `parallel` da receita).
    if (record.kind === 'slot') return ok(false);
    const limit = this.records.limit(record.project);
    if (!limit.ok || limit.value === null) return limit.ok ? ok(false) : limit;
    const all = this.records.all();
    if (!all.ok) return all;
    const up = all.value.filter(
      (other) =>
        other.id !== record.id &&
        other.project === record.project &&
        other.kind !== 'slot' &&
        UP.includes(this.runs.status(other.id)),
    );
    return ok(up.length >= limit.value);
  }
}
