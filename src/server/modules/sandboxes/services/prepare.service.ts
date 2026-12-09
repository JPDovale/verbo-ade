import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { WaitsFor } from '../../../../shared/schemas/machine.schema';
import type { SandboxRecord, SandboxStatus } from '../../../../shared/schemas/sandbox.schema';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';
import type { LeaseService } from './lease.service';
import type { Plan, PlanService } from './plan.service';

/** Os estados de quem já está subindo, no ar ou parando: pedir de novo não muda nada. */
const BUSY: readonly SandboxStatus[] = ['preparing', 'starting', 'running', 'stopping'];

/** Um sandbox pronto para subir (com as portas e o plano), ou um que já está ocupado (`null`). */
export interface Prepared {
  readonly record: SandboxRecord;
  readonly plan: Plan | null;
}

/**
 * Deixa um sandbox pronto para subir: faz o plano (a receita do projeto e as portas dos composes
 * dela) e reserva as portas dele (as que ele já tinha ficam, se ainda livres). Um sandbox que já
 * está subindo, no ar ou parando volta como está, sem plano. Com o projeto já no limite de sandboxes
 * no ar (o desta máquina), ou com a máquina no limite dela (somando todos os projetos), ele vai para
 * a fila (ou fica nela, no mesmo lugar), sem plano, com o motivo: sobe quando uma vaga abrir.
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
    const queued = this.queued(record.value);
    if (!queued.ok) return queued;
    if (queued.value) return ok({ record: record.value, plan: null });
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

  /**
   * Põe na fila o sandbox que o limite do projeto ou o da máquina barra (ou o deixa nela, no mesmo
   * lugar), com o motivo quando há limite da máquina. Diz se ele ficou na fila.
   */
  private queued(record: SandboxRecord): Result<boolean, AppError> {
    const machine = this.runs.machine();
    const barred = this.barrier(record, machine);
    if (!barred.ok) return barred;
    if (barred.value === null) return ok(false);
    this.runs.set(record.id, 'queued');
    this.runs.wait(record.id, machine === null ? undefined : barred.value);
    return ok(true);
  }

  /**
   * O que barra o sandbox de subir agora: o limite do projeto ou o da máquina (as vagas de testes não
   * contam: têm o próprio limite, o `parallel` da receita); `null`, ele cabe.
   */
  private barrier(
    record: SandboxRecord,
    machine: number | null,
  ): Result<WaitsFor | null, AppError> {
    if (record.kind === 'slot') return ok(null);
    const project = this.records.limit(record.project);
    if (!project.ok) return project;
    if (project.value === null && machine === null) return ok(null);
    const all = this.records.all();
    if (!all.ok) return all;
    return ok(this.runs.barrier(record, all.value, { project: project.value, machine }));
  }
}
