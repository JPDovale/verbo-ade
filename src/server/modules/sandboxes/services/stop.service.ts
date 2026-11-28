import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Sandbox } from '../../../../shared/schemas/sandbox.schema';
import type { DockerProvider } from '../../../shared/providers/docker/docker.provider';
import type { RecordsRepository } from '../repositories/records.repository';
import type { RunsRepository } from '../repositories/runs.repository';
import type { ViewService } from './view.service';

/**
 * Para a aplicação de um sandbox (e tudo o que ela abriu) e os containers que ele subiu pelo compose
 * (com os dados). A cópia e as portas continuam dele: subir de novo volta às mesmas portas. Parado
 * ou caído, só os containers param.
 */
export class StopService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly runs: RunsRepository,
    private readonly view: ViewService,
    private readonly docker: DockerProvider,
  ) {}

  async execute(id: string): Promise<Result<Sandbox, AppError>> {
    const record = this.records.get(id);
    if (!record.ok) return record;
    const status = this.runs.status(id);
    if (status !== 'stopped' && status !== 'failed') {
      this.runs.set(id, 'stopping');
      await this.runs.current(id)?.stop();
    }
    // A pasta do docker do sandbox fica ao lado da cópia (veja o IsolateService).
    const containers = await this.docker.stop(`${record.value.path}.docker`);
    if (!containers.ok) this.runs.append(id, `▸ ${containers.error.message}\n`);
    return ok(this.view.execute(record.value));
  }
}
