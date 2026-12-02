import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';
import type { StartService } from './start.service';

/**
 * A fila do limite de sandboxes de um projeto: sobe os que esperam nela, na ordem de chegada,
 * enquanto houver vaga (quem passa do limite volta para a fila, no mesmo lugar, e para por ali).
 */
export class WaitlistService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly runs: RunsRepository,
    private readonly start: StartService,
  ) {}

  /** Devolve os que saíram da fila. */
  async execute(project: string): Promise<Result<string[], AppError>> {
    const started: string[] = [];
    for (const id of this.runs.waiting()) {
      const record = this.records.get(id);
      if (!record.ok || record.value.project !== project) continue;
      const begun = await this.start.execute(id);
      if (begun.ok && begun.value.status === 'queued') break;
      started.push(id);
    }
    return ok(started);
  }
}
