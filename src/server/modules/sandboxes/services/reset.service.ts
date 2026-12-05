import { sidecarOf } from '../../../../shared/kernel/sidecar';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { ContainersProvider } from '../../../shared/providers/containers/containers.provider';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { RecordsRepository } from '../repositories/records.repository';
import type { StopService } from './stop.service';

/**
 * Tira o ambiente de uma cópia sem tocar nos arquivos dela: para a aplicação, derruba os containers
 * com os volumes, apaga a pasta do `docker` e devolve as portas. A worktree (o trabalho de um agente)
 * e o registro ficam: ela volta a ser só uma cópia, e a próxima subida prepara tudo de novo (o
 * `setup` e o `seed`, já que o banco foi junto com os volumes).
 */
export class ResetService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly stop: StopService,
    private readonly containers: ContainersProvider,
    private readonly folders: DocumentsProvider,
  ) {}

  async execute(id: string): Promise<Result<SandboxRecord, AppError>> {
    const record = this.records.get(id);
    if (!record.ok) return record;
    const stopped = await this.stop.execute(id);
    if (!stopped.ok) return stopped;
    const downed = await this.containers.down(sidecarOf(record.value), record.value.path);
    if (!downed.ok) return downed;
    const cleaned = this.folders.remove(`${id}.docker`);
    if (!cleaned.ok) return cleaned;
    return this.records.put({ ...record.value, ports: {}, open: null, prepared: false });
  }
}
