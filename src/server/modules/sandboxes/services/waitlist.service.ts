import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';
import type { StartService } from './start.service';

/**
 * A fila do limite de sandboxes: sobe os que esperam nela, na ordem de chegada, enquanto houver vaga.
 * Sem limite da máquina, é a fila do projeto dado (sem um, a de cada projeto): o primeiro que passa
 * do limite volta para a fila, no mesmo lugar, e o projeto para por ali. Com ele, são as filas de
 * todos os projetos: quem está barrado no próprio projeto é pulado, e tudo para no primeiro barrado
 * pela máquina. No fim, o motivo de cada um que continua na fila é o de agora. O limite da máquina
 * é relido a cada volta (o que a pessoa muda à mão vale na hora).
 */
export class WaitlistService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly runs: RunsRepository,
    private readonly start: StartService,
  ) {}

  /** Devolve os que saíram da fila. */
  async execute(project?: string): Promise<Result<string[], AppError>> {
    const machine = this.runs.reread();
    const started: string[] = [];
    const barred = new Set<string>();
    for (const id of this.runs.waiting()) {
      const own = this.candidate(id, machine === null ? project : undefined, barred);
      if (own === undefined) continue;
      const begun = await this.start.execute(id);
      if (!begun.ok || begun.value.status !== 'queued') {
        started.push(id);
        continue;
      }
      if (this.runs.reason(id) === 'machine') break;
      barred.add(own);
    }
    this.remind(machine);
    return ok(started);
  }

  /**
   * O projeto de quem ainda espera e pode tentar subir agora: nem saiu da fila (a lista é de antes
   * das subidas, e quem a pessoa parou nesse meio tempo não sobe de novo), nem é de outro projeto
   * que o dado (`only`), nem de um já barrado no próprio limite nesta volta.
   */
  private candidate(
    id: string,
    only: string | undefined,
    barred: ReadonlySet<string>,
  ): string | undefined {
    if (this.runs.status(id) !== 'queued') return undefined;
    const record = this.records.get(id);
    if (!record.ok) return undefined;
    const own = record.value.project;
    const elsewhere = only !== undefined && own !== only;
    return elsewhere || barred.has(own) ? undefined : own;
  }

  /**
   * O motivo de cada um que continua na fila, o de agora (avisado quando muda): o projeto no limite
   * dele, ou só a máquina. Sem limite da máquina, nenhum.
   */
  private remind(machine: number | null): void {
    const all = this.records.all();
    const limits = this.records.limits();
    for (const id of this.runs.waiting()) {
      const record = all.ok ? all.value.find((one) => one.id === id) : undefined;
      if (machine === null || record === undefined || !all.ok) {
        this.runs.wait(id);
        continue;
      }
      const project = limits.ok ? (limits.value[record.project] ?? null) : null;
      const reason = this.runs.barrier(record, all.value, { project, machine });
      if (reason !== null) this.runs.wait(id, reason);
    }
  }
}
