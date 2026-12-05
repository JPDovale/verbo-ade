import { sidecarOf } from '../../../../shared/kernel/sidecar';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Sandbox } from '../../../../shared/schemas/sandbox.schema';
import type { ContainersProvider } from '../../../shared/providers/containers/containers.provider';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';
import type { ViewService } from './view.service';

/**
 * Para a aplicação de um sandbox (e tudo o que ela abriu) e os containers que ele subiu pelo compose
 * (com os dados). A cópia e as portas continuam dele: subir de novo volta às mesmas portas. Parado
 * ou caído, só os containers param; na fila, ele só sai dela.
 */
export class StopService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly runs: RunsRepository,
    private readonly view: ViewService,
    private readonly containers: ContainersProvider,
  ) {}

  async execute(id: string): Promise<Result<Sandbox, AppError>> {
    const record = this.records.get(id);
    if (!record.ok) return record;
    const status = this.runs.status(id);
    if (status === 'queued') {
      this.runs.set(id, 'stopped');
      return ok(this.view.execute(record.value));
    }
    if (status !== 'stopped' && status !== 'failed') {
      this.runs.set(id, 'stopping');
      await this.runs.current(id)?.stop();
    }
    const containers = await this.containers.stop(sidecarOf(record.value));
    if (!containers.ok) this.runs.append(id, `▸ ${containers.error.message}\n`);
    return ok(this.view.execute(record.value));
  }
}
